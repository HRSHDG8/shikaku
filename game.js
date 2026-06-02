/* ──────────────────────────────────────────────────────────────
   shikaku — pure html/css/js puzzle game
   ────────────────────────────────────────────────────────────── */

const PALETTE = [
  'var(--r1)', 'var(--r2)', 'var(--r3)', 'var(--r4)', 'var(--r5)',
  'var(--r6)', 'var(--r7)', 'var(--r8)', 'var(--r9)', 'var(--r10)'
];

/* puzzle generation ────────────────────────────────────────── */

function pickWeighted(max) {
  if (max <= 1) return 1;
  const weights = [];
  for (let i = 1; i <= max; i++) {
    if (i === 1)      weights.push(1);
    else if (i <= 3)  weights.push(5);
    else if (i <= 5)  weights.push(3);
    else              weights.push(1);
  }
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i + 1;
  }
  return max;
}

function generatePuzzle(N) {
  const maxDim = N >= 10 ? 6 : N >= 7 ? 5 : 4;
  const grid = Array.from({ length: N }, () => Array(N).fill(-1));
  const rects = [];
  let nextId = 0;

  function findEmpty() {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (grid[y][x] === -1) return [x, y];
      }
    }
    return null;
  }
  function maxWidthAt(x, y) {
    let w = 0;
    while (x + w < N && grid[y][x + w] === -1) w++;
    return w;
  }
  function maxHeightAt(x, y, w) {
    let h = 0;
    outer: while (y + h < N) {
      for (let xi = x; xi < x + w; xi++) {
        if (grid[y + h][xi] !== -1) break outer;
      }
      h++;
    }
    return h;
  }

  let safety = 0;
  while (safety++ < 5000) {
    const start = findEmpty();
    if (!start) break;
    const [sx, sy] = start;

    const mw = Math.min(maxWidthAt(sx, sy), maxDim);
    let w = pickWeighted(mw);
    let mh = Math.min(maxHeightAt(sx, sy, w), maxDim);
    let h = pickWeighted(mh);

    // discourage 1×1 when possible
    if (w === 1 && h === 1) {
      if (mw > 1) w = 2;
      else if (mh > 1) h = 2;
    }
    // light reroll if extreme line (e.g. 1×6)
    if ((w === 1 && h >= 4) || (h === 1 && w >= 4)) {
      if (mw > 1 && mh > 1) {
        if (Math.random() < 0.5) w = Math.min(2, mw);
        else h = Math.min(2, mh);
      }
    }

    for (let yi = sy; yi < sy + h; yi++) {
      for (let xi = sx; xi < sx + w; xi++) {
        grid[yi][xi] = nextId;
      }
    }
    const cx = sx + Math.floor(Math.random() * w);
    const cy = sy + Math.floor(Math.random() * h);
    rects.push({ id: nextId, x: sx, y: sy, w, h, clueX: cx, clueY: cy, value: w * h });
    nextId++;
  }

  return {
    clues: rects.map((r, i) => ({
      x: r.clueX, y: r.clueY, value: r.value, id: r.id, colorIndex: i % PALETTE.length
    })),
    solution: grid,
    rects
  };
}

/* game state ───────────────────────────────────────────────── */

class Game {
  constructor(size) {
    this.size = size;
    this.userRects = new Map();
    this.nextRectId = 1;
    this.moves = 0;
    this.won = false;

    const puzzle = generatePuzzle(size);
    this.clues = puzzle.clues;
    this.clueMap = new Map();
    this.clues.forEach(c => this.clueMap.set(`${c.x},${c.y}`, c));
  }
  rectArea(r)  { return (r.x2 - r.x1 + 1) * (r.y2 - r.y1 + 1); }
  cluesInRect(r) {
    return this.clues.filter(c =>
      c.x >= r.x1 && c.x <= r.x2 && c.y >= r.y1 && c.y <= r.y2
    );
  }
  rectAt(x, y) {
    for (const [id, r] of this.userRects) {
      if (x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2) return [id, r];
    }
    return null;
  }
  addRect(x1, y1, x2, y2) {
    const r = {
      x1: Math.min(x1, x2), y1: Math.min(y1, y2),
      x2: Math.max(x1, x2), y2: Math.max(y1, y2)
    };
    for (const [id, ex] of [...this.userRects]) {
      if (!(r.x2 < ex.x1 || ex.x2 < r.x1 || r.y2 < ex.y1 || ex.y2 < r.y1)) {
        this.userRects.delete(id);
      }
    }
    const id = this.nextRectId++;
    this.userRects.set(id, r);
    this.moves++;
    return id;
  }
  removeRectAt(x, y) {
    const f = this.rectAt(x, y);
    if (f) { this.userRects.delete(f[0]); this.moves++; return true; }
    return false;
  }
  clear() {
    if (this.userRects.size === 0) return;
    this.userRects.clear();
    this.moves++;
  }
  filledCount() {
    let n = 0;
    for (const [, r] of this.userRects) n += this.rectArea(r);
    return n;
  }
  isWin() {
    const filled = new Set();
    for (const [, r] of this.userRects) {
      const cluesIn = this.cluesInRect(r);
      if (cluesIn.length !== 1) return false;
      if (cluesIn[0].value !== this.rectArea(r)) return false;
      for (let y = r.y1; y <= r.y2; y++) {
        for (let x = r.x1; x <= r.x2; x++) {
          const k = `${x},${y}`;
          if (filled.has(k)) return false;
          filled.add(k);
        }
      }
    }
    return filled.size === this.size * this.size;
  }
}

/* dom refs ─────────────────────────────────────────────────── */
const boardEl       = document.getElementById('board');
const rectsEl       = document.getElementById('rects');
const previewEl     = document.getElementById('preview');
const timerEl       = document.getElementById('timer');
const movesEl       = document.getElementById('moves');
const filledEl      = document.getElementById('filled');
const totalEl       = document.getElementById('total');
const puzzleNumEl   = document.getElementById('puzzle-number');
const clueCountEl   = document.getElementById('clue-count');
const dimLabelEl    = document.getElementById('dim-label');
const winOverlay    = document.getElementById('win-overlay');
const winTimeEl     = document.getElementById('win-time');
const winMovesEl    = document.getElementById('win-moves');
const winGridEl     = document.getElementById('win-grid');
const winNumberEl   = document.getElementById('win-number');

/* state ────────────────────────────────────────────────────── */
let game;
let cellSize = 56;
let currentSize = 7;
let puzzleNumber = parseInt(localStorage.getItem('shikaku.num') || '0', 10);
let dragStart = null;
let dragCurrent = null;
let elapsedSeconds = 0;
let timerInterval = null;
let timerRunning = false;

/* lifecycle ────────────────────────────────────────────────── */

function init() {
  document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      currentSize = parseInt(btn.dataset.size, 10);
      newGame();
    });
  });

  document.getElementById('new-game').addEventListener('click', newGame);
  document.getElementById('check').addEventListener('click', checkProgress);
  document.getElementById('clear').addEventListener('click', () => {
    if (winOverlay.classList.contains('is-open')) return;
    game.clear();
    game.won = false;
    render();
  });
  document.getElementById('win-next').addEventListener('click', () => {
    winOverlay.classList.remove('is-open');
    newGame();
  });

  document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); newGame(); }
    if (e.key === 'c' || e.key === 'C') { e.preventDefault(); checkProgress(); }
    if (e.key === 'Escape') winOverlay.classList.remove('is-open');
  });

  window.addEventListener('resize', () => {
    if (!game) return;
    const prevSize = cellSize;
    updateCellSize();
    if (prevSize !== cellSize) render();
  });

  setupBoardEvents();
  startTimer();
  newGame();
}

function newGame() {
  puzzleNumber++;
  localStorage.setItem('shikaku.num', String(puzzleNumber));

  game = new Game(currentSize);
  buildBoard();
  render();
  resetTimer();

  puzzleNumEl.textContent = String(puzzleNumber).padStart(3, '0');
  dimLabelEl.textContent  = `${currentSize} × ${currentSize}`;
  clueCountEl.textContent = String(game.clues.length);
  totalEl.textContent     = String(currentSize * currentSize);
  winOverlay.classList.remove('is-open');
}

/* sizing ───────────────────────────────────────────────────── */

function updateCellSize() {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const isPhone   = W < 480;
  const isTablet  = W < 760;
  const isStacked = W < 1020;

  const bodyPad   = isPhone ? 20 : isTablet ? 28 : 48;
  const framePad  = isPhone ? 20 : isTablet ? 28 : 36;
  const sidePanels = isStacked ? 0 : 560;
  const verticalPad = isStacked
    ? (isPhone ? 460 : 480)
    : 360;

  const availW = Math.max(220, W - bodyPad - framePad - sidePanels);
  const availH = Math.max(220, H - verticalPad);
  let s = Math.min(availW, availH) / currentSize;

  if      (currentSize <= 5)  s = Math.min(s, 80);
  else if (currentSize <= 7)  s = Math.min(s, 66);
  else if (currentSize <= 10) s = Math.min(s, 54);
  else                        s = Math.min(s, 44);

  const minCell = isPhone
    ? (currentSize > 10 ? 20 : currentSize > 7 ? 24 : 28)
    : 26;
  s = Math.max(minCell, s);

  cellSize = Math.floor(s);
  boardEl.style.setProperty('--cell-size', `${cellSize}px`);
}

/* build / render ───────────────────────────────────────────── */

function buildBoard() {
  updateCellSize();
  boardEl.style.setProperty('--cols', currentSize);
  boardEl.style.setProperty('--rows', currentSize);

  // wipe just cell elements (preserve overlay siblings if any)
  [...boardEl.querySelectorAll('.cell')].forEach(c => c.remove());

  const frag = document.createDocumentFragment();
  for (let y = 0; y < currentSize; y++) {
    for (let x = 0; x < currentSize; x++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.x = x;
      cell.dataset.y = y;
      if (x === currentSize - 1) cell.dataset.col = 'last';
      if (y === currentSize - 1) cell.dataset.row = 'last';

      const clue = game.clueMap.get(`${x},${y}`);
      if (clue) {
        cell.classList.add('clue');
        cell.style.setProperty('--cc', PALETTE[clue.colorIndex]);
        const span = document.createElement('span');
        span.textContent = clue.value;
        cell.appendChild(span);
      }
      frag.appendChild(cell);
    }
  }
  // insert before overlays
  boardEl.insertBefore(frag, rectsEl);
}

function render() {
  rectsEl.innerHTML = '';
  for (const [id, r] of game.userRects) {
    const div = document.createElement('div');
    div.className = 'rect';
    div.dataset.id = id;

    const cluesIn = game.cluesInRect(r);
    const area = game.rectArea(r);

    if (cluesIn.length === 0) {
      div.classList.add('is-empty');
    } else if (cluesIn.length > 1) {
      div.classList.add('is-error');
    } else {
      const clue = cluesIn[0];
      div.style.setProperty('--rc', PALETTE[clue.colorIndex]);
      if (clue.value !== area) div.classList.add('is-mismatch');
    }

    div.style.left   = `${r.x1 * cellSize}px`;
    div.style.top    = `${r.y1 * cellSize}px`;
    div.style.width  = `${(r.x2 - r.x1 + 1) * cellSize}px`;
    div.style.height = `${(r.y2 - r.y1 + 1) * cellSize}px`;
    rectsEl.appendChild(div);
  }

  updateClueStates();
  filledEl.textContent = String(game.filledCount());
  movesEl.textContent  = String(game.moves);
}

function updateClueStates() {
  for (const clue of game.clues) {
    const cell = boardEl.querySelector(`.cell[data-x="${clue.x}"][data-y="${clue.y}"]`);
    if (!cell) continue;
    const found = game.rectAt(clue.x, clue.y);
    let solved = false;
    if (found) {
      const r = found[1];
      const cluesIn = game.cluesInRect(r);
      if (cluesIn.length === 1 && cluesIn[0].value === game.rectArea(r)) solved = true;
    }
    cell.classList.toggle('is-solved', solved);
  }
}

/* drag / pointer ───────────────────────────────────────────── */

function getCellAt(e) {
  const rect = boardEl.getBoundingClientRect();
  const border = 1.5;
  const localX = e.clientX - rect.left - border;
  const localY = e.clientY - rect.top  - border;
  if (localX < 0 || localY < 0) return null;
  const x = Math.floor(localX / cellSize);
  const y = Math.floor(localY / cellSize);
  if (x < 0 || y < 0 || x >= currentSize || y >= currentSize) return null;
  return { x, y };
}

function setupBoardEvents() {
  boardEl.addEventListener('pointerdown', e => {
    if (winOverlay.classList.contains('is-open')) return;
    if (e.button === 2) return; // right-click handled via contextmenu
    e.preventDefault();
    const cell = getCellAt(e);
    if (!cell) return;
    dragStart = cell;
    dragCurrent = cell;
    try { boardEl.setPointerCapture(e.pointerId); } catch (_) {}
    showPreview();
  });

  boardEl.addEventListener('pointermove', e => {
    if (!dragStart) return;
    const cell = getCellAt(e);
    if (!cell) return;
    if (cell.x !== dragCurrent.x || cell.y !== dragCurrent.y) {
      dragCurrent = cell;
      showPreview();
    }
  });

  const finish = () => {
    if (!dragStart) return;
    const { x: sx, y: sy } = dragStart;
    const { x: ex, y: ey } = dragCurrent;

    if (sx === ex && sy === ey) {
      const existing = game.rectAt(sx, sy);
      if (existing) { game.userRects.delete(existing[0]); game.moves++; }
      else { game.addRect(sx, sy, sx, sy); }
    } else {
      game.addRect(sx, sy, ex, ey);
    }

    dragStart = null;
    dragCurrent = null;
    hidePreview();
    render();

    const wonNow = game.isWin();
    if (wonNow && !game.won) onWin();
    game.won = wonNow;
  };

  boardEl.addEventListener('pointerup', finish);
  boardEl.addEventListener('pointercancel', () => {
    dragStart = null;
    dragCurrent = null;
    hidePreview();
  });

  boardEl.addEventListener('contextmenu', e => {
    e.preventDefault();
    const cell = getCellAt(e);
    if (!cell) return;
    if (game.removeRectAt(cell.x, cell.y)) render();
  });
}

function showPreview() {
  if (!dragStart || !dragCurrent) return;
  const x1 = Math.min(dragStart.x, dragCurrent.x);
  const y1 = Math.min(dragStart.y, dragCurrent.y);
  const x2 = Math.max(dragStart.x, dragCurrent.x);
  const y2 = Math.max(dragStart.y, dragCurrent.y);

  previewEl.innerHTML = '';
  const div = document.createElement('div');
  div.className = 'preview-rect';
  div.style.left   = `${x1 * cellSize}px`;
  div.style.top    = `${y1 * cellSize}px`;
  div.style.width  = `${(x2 - x1 + 1) * cellSize}px`;
  div.style.height = `${(y2 - y1 + 1) * cellSize}px`;

  const w = x2 - x1 + 1;
  const h = y2 - y1 + 1;
  const area = w * h;
  const cluesIn = game.clues.filter(c =>
    c.x >= x1 && c.x <= x2 && c.y >= y1 && c.y <= y2
  );

  let txt = `${w}×${h} = ${area}`;
  if (cluesIn.length === 1) {
    txt += area === cluesIn[0].value ? '  ✓' : `  ≠ ${cluesIn[0].value}`;
  } else if (cluesIn.length > 1) {
    txt += '  · two clues';
    div.classList.add('is-invalid');
  }

  const label = document.createElement('div');
  label.className = 'preview-area';
  label.textContent = txt;
  if (y1 === 0) {
    label.style.top = 'auto';
    label.style.bottom = `${(y2 - y1 + 1) * cellSize - 22}px`;
  }
  div.appendChild(label);
  previewEl.appendChild(div);
}

function hidePreview() {
  previewEl.innerHTML = '';
}

/* check & win ──────────────────────────────────────────────── */

function checkProgress() {
  if (!game) return;
  const nodes = [...rectsEl.children];
  let i = 0;
  for (const [, r] of game.userRects) {
    const cluesIn = game.cluesInRect(r);
    const area = game.rectArea(r);
    const bad = cluesIn.length !== 1 || cluesIn[0].value !== area;
    const el = nodes[i++];
    if (!el) continue;
    el.classList.remove('is-flag');
    if (bad) {
      void el.offsetWidth;
      el.classList.add('is-flag');
    }
  }
}

function onWin() {
  timerRunning = false;
  const nodes = [...rectsEl.children];
  nodes.forEach((el, i) => {
    setTimeout(() => {
      el.classList.add('is-celebrate');
      setTimeout(() => el.classList.remove('is-celebrate'), 700);
    }, i * 35);
  });
  const settle = 200 + nodes.length * 35;
  setTimeout(() => {
    winNumberEl.textContent = String(puzzleNumber).padStart(3, '0');
    winTimeEl.textContent   = timerEl.textContent;
    winMovesEl.textContent  = String(game.moves);
    winGridEl.textContent   = `${currentSize}×${currentSize}`;
    winOverlay.classList.add('is-open');
  }, settle);
}

/* timer ────────────────────────────────────────────────────── */

function startTimer() {
  if (timerInterval) return;
  timerInterval = setInterval(() => {
    if (!timerRunning) return;
    if (game && game.won) return;
    elapsedSeconds++;
    const m = Math.floor(elapsedSeconds / 60);
    const s = elapsedSeconds % 60;
    timerEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, 1000);
}
function resetTimer() {
  elapsedSeconds = 0;
  timerEl.textContent = '00:00';
  timerRunning = true;
}

/* boot ─────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', init);
