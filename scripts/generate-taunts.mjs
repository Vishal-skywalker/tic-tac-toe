#!/usr/bin/env node
/**
 * Free daily taunt generator for GitHub Actions (tech-centric).
 * Sources (no paid APIs):
 *   - Hacker News top + best
 *   - Dev.to top articles
 *   - Google News tech RSS
 * Optional: GROQ_API_KEY for nicer LLM lines
 */
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
require('dotenv').config();

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_PATH = join(__dirname, '..', 'taunts.json');
const USER_AGENT =
  'Mozilla/5.0 (compatible; TicTacToeTaunts/1.0; +https://github.com/) AppleWebKit/537.36';
const LINES_PER_BUCKET = 20;

async function fetchText(url, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: {
      'User-Agent': USER_AGENT,
      Accept: '*/*',
      ...(init.headers || {}),
    },
  });
  if (!res.ok) {
    throw new Error(`${url} → ${res.status}`);
  }
  return res.text();
}

async function fetchJson(url, init = {}) {
  const text = await fetchText(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init.headers || {}),
    },
  });
  return JSON.parse(text);
}

function cleanTrend(title) {
  return String(title)
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/ - [A-Za-z0-9 .|'&-]{2,40}$/g, '') // strip publisher suffixes
    .replace(/[^\w\s'"!?.,:#@/+-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 72);
}

function unique(list) {
  return [...new Set(list.map(cleanTrend).filter((t) => t.length >= 6))];
}

async function hnTitles(endpoint, label, limit = 25) {
  const ids = await fetchJson(`https://hacker-news.firebaseio.com/v0/${endpoint}.json`);
  const top = ids.slice(0, limit);
  const items = await Promise.all(
    top.map(async (id) => {
      try {
        const item = await fetchJson(`https://hacker-news.firebaseio.com/v0/item/${id}.json`);
        return item?.title || null;
      } catch {
        return null;
      }
    })
  );
  const titles = items.filter(Boolean);
  console.log(`${label}: ${titles.length} titles`);
  return titles;
}

async function fromDevTo() {
  const articles = await fetchJson('https://dev.to/api/articles?per_page=25&top=7');
  const titles = (articles || []).map((a) => a?.title).filter(Boolean);
  console.log(`Dev.to: ${titles.length} titles`);
  return titles;
}

async function fromGoogleTechNews() {
  const query = encodeURIComponent(
    '("artificial intelligence" OR OpenAI OR Nvidia OR Apple OR Google OR Microsoft OR cybersecurity OR "open source" OR startup OR chip OR LLM OR Android OR iOS)'
  );
  try {
    const xml = await fetchText(
      `https://news.google.com/rss/search?q=${query}&hl=en-US&gl=US&ceid=US:en`
    );
    const titles = [...xml.matchAll(/<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/g)]
      .map((m) => m[1])
      .slice(1, 28);
    console.log(`Google Tech News: ${titles.length}`);
    return titles;
  } catch (err) {
    console.warn(`Google Tech News: ${err.message}`);
    return [];
  }
}

function shortTrend(t) {
  return cleanTrend(t).slice(0, 46);
}

function buildFromTemplates(trends) {
  const snippets = (trends.length
    ? trends
    : ['a flaky CI job', 'production latency', 'an unreviewed PR']
  )
    .map(shortTrend)
    .filter(Boolean)
    .slice(0, 28);

  const win = unique(
    snippets.flatMap((t) => [
      `Deploy failed: you. Root cause: skill issue. Also trending: "${t}".`,
      `You're cooked — that play had worse uptime than "${t}".`,
      `LGTM denied. Patch your openings before reading "${t}".`,
      `Segfault in your strategy. "${t}" still has more signal.`,
      `I shipped a win while you were doomscrolling "${t}".`,
      `Latency on your moves is wild. Close the tab on "${t}".`,
      `That board was a hotfix gone wrong. Blame "${t}" later.`,
      `P0: you lost. Priority 2: stop vibe-coding around "${t}".`,
    ])
  );

  const lose = unique(
    snippets.flatMap((t) => [
      `Okay you ate that — cleaner merge than "${t}". You beat me!`,
      `You out-optimized me. Even "${t}" can't distract from that W.`,
      `Ship it. That win was production-ready, unlike my take on "${t}".`,
      `I got paged by your XOXO. Stronger than "${t}".`,
      `Green build for you. I rollbacked. "${t}" who?`,
      `You left no crumbs — tighter than a PR review on "${t}".`,
      `Respect. You locked in harder than a on-call during "${t}".`,
      `Hotfix accepted: humans > bots today. "${t}" can wait.`,
    ])
  );

  const draw = unique(
    snippets.flatMap((t) => [
      `Draw — shared downtime. Timeline's on "${t}".`,
      `Stalemate. Neither of us merged. Rematch after "${t}".`,
      `It's giving flaky test suite. Side quest: "${t}".`,
      `Tied build. Diff is empty; feed says "${t}".`,
      `Push to canary. Pause "${t}" and lock in.`,
      `Nobody shipped a win. "${t}" energy all around.`,
      `Parity achieved. CI yellow, board yellow, "${t}" loud.`,
      `Even score. Rollback the ego, keep "${t}" for later.`,
    ])
  );

  const shuffle = (a) => [...a].sort(() => Math.random() - 0.5);
  return {
    win: shuffle(win).slice(0, LINES_PER_BUCKET),
    lose: shuffle(lose).slice(0, LINES_PER_BUCKET),
    draw: shuffle(draw).slice(0, LINES_PER_BUCKET),
  };
}

function extractJsonValue(text) {
  if (!text || typeof text !== 'string') {
    throw new Error('Empty Groq response');
  }
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : text).trim();
  const objStart = candidate.indexOf('{');
  const arrStart = candidate.indexOf('[');
  let start = -1;
  let end = -1;
  if (objStart >= 0 && (arrStart < 0 || objStart < arrStart)) {
    start = objStart;
    end = candidate.lastIndexOf('}');
  } else if (arrStart >= 0) {
    start = arrStart;
    end = candidate.lastIndexOf(']');
  }
  if (start < 0 || end <= start) {
    throw new Error('No JSON in Groq response');
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

async function groqChat(apiKey, messages) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'openai/gpt-oss-20b',
      temperature: 0.55,
      max_completion_tokens: 4000,
      messages,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Groq ${res.status}: ${body.slice(0, 280)}`);
  }

  const data = await res.json();
  return data?.choices?.[0]?.message?.content || '';
}

async function groqLineBucket(apiKey, kind, trends) {
  const safeTrends = trends
    .slice(0, 10)
    .map((t) => shortTrend(t).replace(/["']/g, ''))
    .filter(Boolean);

  const goals = {
    win: 'computer beat the human (teasing)',
    lose: 'human beat the computer (impressed)',
    draw: 'the game tied',
  };

  const prompt = `Write exactly ${LINES_PER_BUCKET} short tech tic-tac-toe lines for when ${goals[kind]}.
Style: CI, deploys, latency, PRs, LLMs, chips. PG-13. Max 100 chars each.
Mention one of these topics naturally (paraphrase, do not paste long headlines):
${safeTrends.map((t, i) => `${i + 1}. ${t}`).join('\n')}

Return ONLY a JSON array of ${LINES_PER_BUCKET} strings. No markdown.`;

  const content = await groqChat(apiKey, [
    { role: 'system', content: 'Output a JSON string array only.' },
    { role: 'user', content: prompt },
  ]);

  const parsed = extractJsonValue(content);
  if (!Array.isArray(parsed)) {
    throw new Error(`Groq ${kind} response was not an array`);
  }
  const lines = parsed.map(String).map((s) => s.trim()).filter(Boolean);
  if (lines.length < 10) {
    throw new Error(`Groq ${kind} returned too few lines (${lines.length})`);
  }
  return lines.slice(0, LINES_PER_BUCKET);
}

async function buildWithGroq(trends, apiKey) {
  const win = await groqLineBucket(apiKey, 'win', trends);
  const lose = await groqLineBucket(apiKey, 'lose', trends);
  const draw = await groqLineBucket(apiKey, 'draw', trends);
  return { win, lose, draw };
}

async function collectTrends() {
  const batches = await Promise.allSettled([
    hnTitles('topstories', 'HN top', 30),
    hnTitles('beststories', 'HN best', 20),
    fromDevTo(),
    fromGoogleTechNews(),
  ]);

  const titles = [];
  for (const result of batches) {
    if (result.status === 'fulfilled') {
      titles.push(...result.value);
    } else {
      console.warn(result.reason?.message || result.reason);
    }
  }

  return unique(titles).sort(() => Math.random() - 0.5).slice(0, 40);
}

async function main() {
  const trends = await collectTrends();
  console.log(`Trends collected: ${trends.length}`);

  let lines;
  let source = 'templates+tech-feeds';
  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  console.log(
    groqKey
      ? `GROQ_API_KEY detected (${groqKey.length} chars)`
      : 'GROQ_API_KEY missing — put it in .env as GROQ_API_KEY=...'
  );

  if (groqKey && trends.length) {
    try {
      lines = await buildWithGroq(trends, groqKey);
      source = 'groq+tech-feeds';
      console.log('Generated with Groq');
    } catch (err) {
      console.warn('Groq failed, falling back to templates:', err.message);
      lines = buildFromTemplates(trends);
    }
  } else {
    lines = buildFromTemplates(trends);
    console.log(groqKey ? 'No trends for Groq; used templates' : 'Using templates only');
  }

  const payload = {
    updated: new Date().toISOString(),
    source,
    trends: trends.slice(0, 20),
    win: lines.win,
    lose: lines.lose,
    draw: lines.draw,
  };

  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${OUT_PATH}`);
  console.log(`win=${payload.win.length} lose=${payload.lose.length} draw=${payload.draw.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
