function isWon(board, player) {
    const result = {
        isWon: false,
        coordinates: null
    };

    for (let i = 0; i < 3; i++) {
        if (board[i][0] === player && board[i][1] === player && board[i][2] === player) {
            result.isWon = true;
            result.coordinates = [[i, 0], [i, 1], [i, 2]];
            return result;
        }
        if (board[0][i] === player && board[1][i] === player && board[2][i] === player) {
            result.isWon = true;
            result.coordinates = [[0, i], [1, i], [2, i]];
            return result;
        }
    }
    if (board[0][0] === player && board[1][1] === player && board[2][2] === player) {
        result.isWon = true;
        result.coordinates = [[0, 0], [1, 1], [2, 2]];
        return result;
    }
    if (board[0][2] === player && board[1][1] === player && board[2][0] === player) {
        result.isWon = true;
        result.coordinates = [[0, 2], [1, 1], [2, 0]];
        return result;
    }

    return result;
}

const AI_PLAYER = 'O';
const HUMAN_PLAYER = 'X';
const PLAYER_O = 'O';
const THINK_MS = 2000;
const MODE_KEY = 'ttt-mode';
const AI_SOFT_MISTAKE_CHANCE = 0.28;

function minMax(board, isMaximizing) {
    const aiWinScore = 10;
    const humanWinScore = -10;

    const aiResult = isWon(board, AI_PLAYER);
    const humanResult = isWon(board, HUMAN_PLAYER);

    if (aiResult.isWon) {
        return aiWinScore;
    } else if (humanResult.isWon) {
        return humanWinScore;
    } else if (isBoardFull(board)) {
        return 0;
    }

    if (isMaximizing) {
        let bestScore = -Infinity;
        for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) {
                if (board[i][j] === '') {
                    board[i][j] = AI_PLAYER;
                    const score = minMax(board, false);
                    board[i][j] = '';
                    bestScore = Math.max(bestScore, score);
                }
            }
        }
        return bestScore;
    } else {
        let bestScore = Infinity;
        for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) {
                if (board[i][j] === '') {
                    board[i][j] = HUMAN_PLAYER;
                    const score = minMax(board, true);
                    board[i][j] = '';
                    bestScore = Math.min(bestScore, score);
                }
            }
        }
        return bestScore;
    }
}

function isBoardFull(board) {
    for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
            if (board[i][j] === '') {
                return false;
            }
        }
    }
    return true;
}

function countFilled(board) {
    let n = 0;
    for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
            if (board[i][j] !== '') n += 1;
        }
    }
    return n;
}

function isEdgeCell(i, j) {
    return (i === 1 && j !== 1) || (j === 1 && i !== 1);
}

function pickRandom(moves) {
    return moves[Math.floor(Math.random() * moves.length)];
}

function cellsWherePlayerWinsNow(board, player) {
    const wins = [];
    for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
            if (board[i][j] !== '') continue;
            board[i][j] = player;
            const won = isWon(board, player).isWon;
            board[i][j] = '';
            if (won) wins.push({ i, j });
        }
    }
    return wins;
}

function leavesImmediateHumanWin(board, move) {
    board[move.i][move.j] = AI_PLAYER;
    const humanWins = cellsWherePlayerWinsNow(board, HUMAN_PLAYER);
    board[move.i][move.j] = '';
    return humanWins.length > 0;
}

function findBestMove(board) {
    const live = board;
    board = JSON.parse(JSON.stringify(board));

    // 1) Always finish if we can win now.
    const instantWins = cellsWherePlayerWinsNow(board, AI_PLAYER);
    if (instantWins.length) return pickRandom(instantWins);

    // 2) Always block if human can win next.
    const mustBlock = cellsWherePlayerWinsNow(board, HUMAN_PLAYER);
    if (mustBlock.length) return pickRandom(mustBlock);

    const scored = [];
    for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
            if (board[i][j] === '') {
                board[i][j] = AI_PLAYER;
                const score = minMax(board, false);
                board[i][j] = '';
                scored.push({ i, j, score });
            }
        }
    }

    if (!scored.length) return null;

    scored.sort((a, b) => b.score - a.score);
    const bestScore = scored[0].score;
    const bestMoves = scored.filter((m) => m.score === bestScore);
    const filled = countFilled(live);

    // Soft slip: never hang an instant loss, but allow moves that a sharp
    // human can punish (forks / bad shape). Previously slips often no-oped
    // because every opening scores a draw under perfect play.
    if (filled <= 7 && Math.random() < AI_SOFT_MISTAKE_CHANCE) {
        const safe = scored.filter((m) => !leavesImmediateHumanWin(board, m));
        const worse = safe.filter((m) => m.score < bestScore);
        if (worse.length) {
            return pickRandom(worse);
        }

        // All moves "equal" on paper — still play awkward shape (edges),
        // which opens real chances if you keep the pressure.
        const edges = safe.filter((m) => isEdgeCell(m.i, m.j));
        if (edges.length) return pickRandom(edges);

        const nonCenter = safe.filter((m) => !(m.i === 1 && m.j === 1));
        if (nonCenter.length) return pickRandom(nonCenter);
    }

    return pickRandom(bestMoves);
}

function emptyBoard() {
    return [
        ['', '', ''],
        ['', '', ''],
        ['', '', ''],
    ];
}

let board = emptyBoard();
let gameOver = false;
let thinking = false;
let humanStarts = true;
let mode = localStorage.getItem(MODE_KEY) === 'pvp' ? 'pvp' : 'cpu';
let currentPlayer = HUMAN_PLAYER;

const boardEl = document.getElementById('board');
const statusEl = document.getElementById('status');
const hourglassEl = document.getElementById('hourglass');
const restartBtn = document.getElementById('restart');
const themeToggle = document.getElementById('theme-toggle');
const modeCpuBtn = document.getElementById('mode-cpu');
const modePvpBtn = document.getElementById('mode-pvp');
const THEME_KEY = 'ttt-theme';

function getPreferredTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const next = theme === 'dark' ? 'light' : 'dark';
    themeToggle.setAttribute('aria-label', `Switch to ${next} mode`);
    themeToggle.setAttribute('title', `Switch to ${next} mode`);
}

function initTheme() {
    applyTheme(getPreferredTheme());
    themeToggle.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        const next = current === 'dark' ? 'light' : 'dark';
        localStorage.setItem(THEME_KEY, next);
        applyTheme(next);
    });
}

function syncModeButtons() {
    modeCpuBtn.classList.toggle('is-active', mode === 'cpu');
    modePvpBtn.classList.toggle('is-active', mode === 'pvp');
    modeCpuBtn.setAttribute('aria-pressed', mode === 'cpu' ? 'true' : 'false');
    modePvpBtn.setAttribute('aria-pressed', mode === 'pvp' ? 'true' : 'false');
}

function setMode(nextMode) {
    if (nextMode !== 'cpu' && nextMode !== 'pvp') return;
    if (mode === nextMode) return;
    mode = nextMode;
    localStorage.setItem(MODE_KEY, mode);
    humanStarts = true;
    syncModeButtons();
    startMatch();
}

function initMode() {
    syncModeButtons();
    modeCpuBtn.addEventListener('click', () => setMode('cpu'));
    modePvpBtn.addEventListener('click', () => setMode('pvp'));
}

function setStatus(text, tone = '') {
    statusEl.textContent = text;
    statusEl.className = 'status pop' + (tone ? ` ${tone}` : '');
}

function turnStatus() {
    if (mode === 'pvp') {
        const tone = currentPlayer === HUMAN_PLAYER ? 'is-win' : 'is-thinking';
        setStatus(`Player ${currentPlayer}'s turn`, tone);
        return;
    }
    setStatus('Your turn — place an X');
}

function showHourglass(show) {
    if (show) {
        hourglassEl.removeAttribute('hidden');
        hourglassEl.classList.remove('is-visible');
        void hourglassEl.offsetWidth;
        hourglassEl.classList.add('is-visible');
        boardEl.classList.add('is-thinking', 'is-locked');
    } else {
        hourglassEl.classList.remove('is-visible');
        hourglassEl.setAttribute('hidden', '');
        boardEl.classList.remove('is-thinking');
        if (!gameOver) {
            boardEl.classList.remove('is-locked');
        }
    }
}

function createMark(player, animate) {
    const mark = document.createElement('span');
    const kind = player === HUMAN_PLAYER ? 'x' : 'o';
    mark.className = `mark mark--${kind}${animate ? ' is-new' : ''}`;
    mark.setAttribute('aria-hidden', 'true');
    return mark;
}

function renderBoard(boardState, { winCoords = null, fresh = null } = {}) {
    boardEl.innerHTML = '';
    const winSet = new Set(
        (winCoords || []).map(([r, c]) => `${r},${c}`)
    );

    for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = 'tile';
            tile.dataset.i = i;
            tile.dataset.j = j;
            tile.setAttribute('aria-label', `Row ${i + 1}, column ${j + 1}`);

            const cell = boardState[i][j];
            if (cell) {
                const isFresh = fresh && fresh.i === i && fresh.j === j;
                tile.classList.add('filled');
                tile.appendChild(createMark(cell, isFresh));
                tile.setAttribute('aria-label', `${cell} at row ${i + 1}, column ${j + 1}`);
            }

            if (winSet.has(`${i},${j}`)) {
                tile.classList.add('win');
            }

            tile.addEventListener('click', onTileClick);
            boardEl.appendChild(tile);
        }
    }
}

function highlightWin(winCoords) {
    if (!winCoords) return;
    const winSet = new Set(winCoords.map(([r, c]) => `${r},${c}`));
    boardEl.querySelectorAll('.tile').forEach((tile) => {
        const key = `${tile.dataset.i},${tile.dataset.j}`;
        if (winSet.has(key)) {
            tile.classList.add('win');
        }
    });
}

// Fallback lines; refreshed from taunts.json (daily GitHub Action).
const FALLBACK_WIN = [
    'Got mogged by a grid. Play like a baby!',
    'You’re cooked. That was an L with extra nibbles.',
    'Minus a thousand aura for that move.',
    'Clock it: you just lost to ones and zeros.',
    'Main quest failed. Try locking in next time.',
    'That strategy was so mid it hurt.',
    'Stop aura farming empty tiles and actually play.',
    'Huss next time — I barely broke a sweat.',
    'Six seven… and you still can’t beat me.',
    'It’s giving tutorial-bot energy. Rematch?',
];

const FALLBACK_LOSE = [
    'Okay you ate that. Awesome — you actually beat me!',
    'You mogged me. No cap, that was clean.',
    'Everything Hallelujah… you really won.',
    'I got cooked. Respect, that was a massive W.',
    'Clock it: you left no crumbs.',
    'Alright, you winmaxxed that board. Rematch?',
    'Plus a thousand aura. Don’t let it go to your head.',
    'I was delulu thinking I’d win that one.',
    'You locked in and I folded. Fair play.',
    'Stop, I’m not even glazing — that was elite.',
];

const FALLBACK_DRAW = [
    'Draw? Mid ending. We’re both stuck in the side quest.',
    'Stalemate. Nobody got mogged… yet.',
    'Tied up. Aura remains unchanged. Rematch?',
    'It’s giving friendslop finale — fun, no winner.',
    'Six seven energy. Neither of us cooked.',
    'Push to overtime. Lock in for round two.',
];

let cpuWinLines = FALLBACK_WIN;
let cpuLoseLines = FALLBACK_LOSE;
let cpuDrawLines = FALLBACK_DRAW;

function pickLine(lines) {
    return lines[Math.floor(Math.random() * lines.length)];
}

function asLineList(value, fallback) {
    if (!Array.isArray(value)) return fallback;
    const cleaned = value.map((line) => String(line).trim()).filter(Boolean);
    return cleaned.length ? cleaned : fallback;
}

async function loadDailyTaunts() {
    try {
        const res = await fetch(`./taunts.json?v=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        cpuWinLines = asLineList(data.win, FALLBACK_WIN);
        cpuLoseLines = asLineList(data.lose, FALLBACK_LOSE);
        cpuDrawLines = asLineList(data.draw, FALLBACK_DRAW);
    } catch {
        // file:// or offline — keep fallbacks
    }
}

function endGame(message, tone, winCoords = null) {
    gameOver = true;
    thinking = false;
    showHourglass(false);
    boardEl.classList.add('is-locked');
    setStatus(message, tone);
    highlightWin(winCoords);
    restartBtn.classList.add('is-shown');
}

function checkOutcomeAfter(player) {
    const result = isWon(board, player);
    if (result.isWon) {
        if (mode === 'pvp') {
            const tone = player === HUMAN_PLAYER ? 'is-win' : 'is-thinking';
            endGame(`Player ${player} wins!`, tone, result.coordinates);
        } else if (player === HUMAN_PLAYER) {
            endGame(pickLine(cpuLoseLines), 'is-win', result.coordinates);
        } else {
            endGame(pickLine(cpuWinLines), 'is-lose', result.coordinates);
        }
        return true;
    }
    if (isBoardFull(board)) {
        if (mode === 'cpu') {
            endGame(pickLine(cpuDrawLines), 'is-draw');
        } else {
            endGame("It's a draw", 'is-draw');
        }
        return true;
    }
    return false;
}

function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function playComputerMove() {
    if (mode !== 'cpu') return;

    thinking = true;
    setStatus('Computer is thinking…', 'is-thinking');
    showHourglass(true);

    const move = findBestMove(board);
    await wait(THINK_MS);

    showHourglass(false);
    thinking = false;

    if (!move || gameOver || mode !== 'cpu') {
        return;
    }

    board[move.i][move.j] = AI_PLAYER;
    renderBoard(board, { fresh: move });

    if (!checkOutcomeAfter(AI_PLAYER)) {
        currentPlayer = HUMAN_PLAYER;
        turnStatus();
    }
}

function onTileClick(event) {
    if (gameOver || thinking) return;

    const tile = event.currentTarget;
    let { i, j } = tile.dataset;
    i = parseInt(i, 10);
    j = parseInt(j, 10);

    if (board[i][j] !== '') return;

    if (mode === 'pvp') {
        const player = currentPlayer;
        board[i][j] = player;
        renderBoard(board, { fresh: { i, j } });

        if (checkOutcomeAfter(player)) {
            return;
        }

        currentPlayer = player === HUMAN_PLAYER ? PLAYER_O : HUMAN_PLAYER;
        turnStatus();
        return;
    }

    board[i][j] = HUMAN_PLAYER;
    renderBoard(board, { fresh: { i, j } });

    if (checkOutcomeAfter(HUMAN_PLAYER)) {
        return;
    }

    playComputerMove();
}

function startMatch() {
    board = emptyBoard();
    gameOver = false;
    thinking = false;
    showHourglass(false);
    boardEl.classList.remove('is-locked', 'is-thinking');
    restartBtn.classList.remove('is-shown');
    renderBoard(board);

    if (mode === 'pvp') {
        currentPlayer = humanStarts ? HUMAN_PLAYER : PLAYER_O;
        turnStatus();
        return;
    }

    currentPlayer = HUMAN_PLAYER;
    if (humanStarts) {
        turnStatus();
    } else {
        setStatus('Computer goes first…', 'is-thinking');
        playComputerMove();
    }
}

function resetGame() {
    humanStarts = !humanStarts;
    startMatch();
}

restartBtn.addEventListener('click', resetGame);

initTheme();
initMode();
loadDailyTaunts().finally(() => {
    startMatch();
});
