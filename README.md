# Tic-Tac-Toe

Local tic-tac-toe with vs Computer / 2 Players, dark mode, and daily trendy computer taunts.

## Daily trendy taunts (free)

Every day a GitHub Action:

1. Pulls free **tech** trend snippets (no paid API):
   - Hacker News top + best
   - Dev.to top articles
   - Google News tech RSS (AI, chips, startups, OSS, etc.)
2. Builds win / lose / draw lines with tech-flavored templates (always free)
3. Optionally upgrades lines with [Groq](https://console.groq.com/) if `GROQ_API_KEY` is set
4. Commits `taunts.json`

The game loads `./taunts.json` at startup and falls back to built-in lines offline.

### Setup

1. `git init` (if needed), push this repo to GitHub
2. Actions → **Daily trendy taunts** → **Run workflow** (or wait for the 06:00 UTC cron)
3. *(Optional)* Repo **Settings → Secrets and variables → Actions** → add `GROQ_API_KEY` from a free Groq account

### Local regenerate

```bash
npm run taunts
# or with Groq:
GROQ_API_KEY=your_key npm run taunts
```

Serve over HTTP so `fetch('./taunts.json')` works (opening `index.html` as `file://` uses fallbacks only):

```bash
npx --yes serve .
```
