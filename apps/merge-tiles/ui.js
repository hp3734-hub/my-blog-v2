// 포개기 화면: 그리기, 키보드·스와이프 입력, 저장, 테마 토글, aria-live 알림

import { SIZE, TARGET, move, spawnTile, newGame, continueGame, serialize, deserialize } from './game.js';

const BEST_KEY = 'merge-tiles:best';
const STATE_KEY = 'merge-tiles:state';
const THEME_KEY = 'theme';
const MOVE_MS = 100; // style.css의 이동 transition과 맞춤
const SWIPE_MIN = 30;

const root = document.documentElement;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const colorScheme = window.matchMedia('(prefers-color-scheme: dark)');

const $ = (id) => document.getElementById(id);
const els = {
  board: $('board'),
  tiles: $('tiles'),
  score: $('score'),
  best: $('best'),
  undo: $('undo'),
  newGame: $('new-game'),
  continue: $('continue'),
  overlayWin: $('overlay-win'),
  overlayOver: $('overlay-over'),
  finalScore: $('final-score'),
  boardDesc: $('board-desc'),
  liveScore: $('live-score'),
  liveStatus: $('live-status'),
  themeToggle: $('theme-toggle'),
};

/* ───────────── 저장소 (쓸 수 없으면 조용히 메모리에만) ───────────── */

function storageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 사생활 보호 모드 등에서는 저장하지 않음
  }
}

/* ───────────── 테마 ───────────── */

function storedTheme() {
  const value = storageGet(THEME_KEY);
  return value === 'light' || value === 'dark' ? value : null;
}

function applyTheme(theme) {
  root.dataset.theme = theme;
  els.themeToggle.setAttribute('aria-label', theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환');
}

function systemTheme() {
  return colorScheme.matches ? 'dark' : 'light';
}

applyTheme(storedTheme() ?? systemTheme());

els.themeToggle.addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  storageSet(THEME_KEY, next);
});

colorScheme.addEventListener('change', () => {
  if (!storedTheme()) applyTheme(systemTheme());
});

// 블로그(같은 출처의 다른 창이나 iframe 바깥)에서 테마를 바꾸면 따라감
window.addEventListener('storage', (event) => {
  if (event.key === THEME_KEY || event.key === null) applyTheme(storedTheme() ?? systemTheme());
});

/* ───────────── 게임 상태 ───────────── */

const rng = () => Math.random();

let state = deserialize(storageGet(STATE_KEY)) ?? newGame(rng);
let previous = null; // 되돌리기용 직전 상태 (한 단계)
let best = Math.max(0, Number.parseInt(storageGet(BEST_KEY) ?? '0', 10) || 0);
let bestAtStart = best; // 이번 판 시작 때의 최고 점수 (갱신 알림 한 번용)
let bestAnnounced = false;
let pending = null; // 진행 중인 애니메이션 { timer, finish }

const tileEls = new Map(); // 타일 id → 요소
const numberFormat = (n) => n.toLocaleString('ko-KR');

/* ───────────── 타일 그리기 ───────────── */

function setTilePosition(el, row, col) {
  el.style.setProperty('--row', row);
  el.style.setProperty('--col', col);
}

function setTileValue(el, value) {
  el.dataset.value = value > TARGET ? 'super' : String(value);
  el.dataset.digits = String(Math.min(5, String(value).length));
  el.firstChild.textContent = String(value);
}

function createTileEl(tile, animate) {
  const el = document.createElement('div');
  el.className = 'tile';
  const inner = document.createElement('span');
  inner.className = 'tile__inner';
  el.append(inner);
  setTileValue(el, tile.value);
  setTilePosition(el, tile.row, tile.col);
  if (animate && tile.isNew) el.classList.add('tile--new');
  if (animate && tile.mergedFrom) el.classList.add('tile--merged');
  return el;
}

/** 요소들을 state.tiles와 똑같이 맞춥니다 */
function reconcile(animate) {
  const alive = new Set();
  for (const tile of state.tiles) {
    alive.add(tile.id);
    let el = tileEls.get(tile.id);
    if (!el) {
      el = createTileEl(tile, animate);
      tileEls.set(tile.id, el);
      els.tiles.append(el);
    } else {
      el.classList.remove('tile--new', 'tile--merged');
      setTileValue(el, tile.value);
      setTilePosition(el, tile.row, tile.col);
    }
  }
  for (const [id, el] of tileEls) {
    if (!alive.has(id)) {
      el.remove();
      tileEls.delete(id);
    }
  }
}

/** 움직임 없이 바로 끝 상태로 그립니다 (되돌리기, 새 게임, 연타 등) */
function drawInstant() {
  els.board.classList.add('board--instant');
  reconcile(false);
  void els.board.offsetWidth; // 강제 리플로로 transition 없이 적용
  els.board.classList.remove('board--instant');
}

/** 진행 중인 애니메이션을 끝 상태로 건너뜁니다 */
function finishPending() {
  if (!pending) return;
  clearTimeout(pending.timer);
  const { finish } = pending;
  pending = null;
  finish();
}

/** 이동 애니메이션: 기존 타일을 새 칸으로 미끄러뜨린 뒤, 합친 타일·새 타일을 붙입니다 */
function drawMove(events) {
  if (reducedMotion.matches) {
    reconcile(false);
    return;
  }
  for (const event of events) {
    if (event.type !== 'move') continue;
    const el = tileEls.get(event.id);
    if (el) setTilePosition(el, event.to.row, event.to.col);
  }
  pending = {
    timer: setTimeout(() => {
      pending = null;
      reconcile(true);
    }, MOVE_MS),
    finish: () => {
      els.board.classList.add('board--instant');
      reconcile(false);
      void els.board.offsetWidth;
      els.board.classList.remove('board--instant');
    },
  };
}

/* ───────────── 점수·버튼·안내 창 ───────────── */

function showPlus(gained) {
  if (reducedMotion.matches || gained <= 0) return;
  const box = els.score.parentElement;
  const plus = document.createElement('span');
  plus.className = 'score__plus';
  plus.setAttribute('aria-hidden', 'true');
  plus.textContent = `+${numberFormat(gained)}`;
  plus.addEventListener('animationend', () => plus.remove());
  box.append(plus);
  setTimeout(() => plus.remove(), 1000); // 애니메이션이 꺼져 있어도 남지 않게
}

function updateBoardDescription() {
  const rows = [];
  for (let r = 0; r < SIZE; r++) {
    const cells = state.grid.slice(r * SIZE, r * SIZE + SIZE).map((v) => (v ? String(v) : '빈칸'));
    rows.push(`${r + 1}행: ${cells.join(', ')}`);
  }
  els.boardDesc.textContent = `${rows.join('. ')}.`;
}

function winOpen() {
  return state.won && !state.keepPlaying;
}

/** 점수판, 버튼, 안내 창, 숨김 설명을 갱신합니다 */
function updateChrome({ focusOverlay = false } = {}) {
  els.score.textContent = numberFormat(state.score);
  els.best.textContent = numberFormat(best);
  els.undo.disabled = previous === null;
  els.overlayOver.querySelector('[data-action="undo"]').disabled = previous === null;
  els.finalScore.textContent = numberFormat(state.score);

  const showWin = winOpen();
  const showOver = !showWin && state.over;
  const wasOpen = !els.overlayWin.hidden || !els.overlayOver.hidden;
  els.overlayWin.hidden = !showWin;
  els.overlayOver.hidden = !showOver;

  if (focusOverlay && showWin) els.continue.focus();
  else if (focusOverlay && showOver) els.overlayOver.querySelector('[data-action="new-game"]').focus();
  else if (wasOpen && !showWin && !showOver && els.board.contains(document.activeElement)) {
    els.board.focus();
  }

  updateBoardDescription();
}

function save() {
  storageSet(STATE_KEY, serialize(state));
}

function updateBest() {
  if (state.score <= best) return false;
  best = state.score;
  storageSet(BEST_KEY, String(best));
  if (!bestAnnounced && bestAtStart > 0) {
    bestAnnounced = true;
    return true;
  }
  return false;
}

/* ───────────── 동작 ───────────── */

function doMove(direction) {
  if (winOpen()) return; // 목표 달성 안내 중에는 선택을 기다림
  finishPending();

  const wasWon = state.won;
  const result = move(state, direction);
  if (!result.moved) return; // 움직임 없음: 새 타일·점수·되돌리기 기록 모두 없음

  previous = state;
  state = spawnTile(result.state, rng);

  const newBest = updateBest();
  drawMove(result.events);
  showPlus(result.gained);

  if (result.gained > 0) {
    let message = `${numberFormat(result.gained)}점 추가, 현재 ${numberFormat(state.score)}점`;
    if (newBest) message += '. 최고 점수 갱신';
    els.liveScore.textContent = message;
  }

  const justWon = !wasWon && state.won;
  if (justWon) {
    els.liveStatus.textContent = `목표 달성! ${String(TARGET)} 타일을 만들었습니다`;
  } else if (state.over) {
    els.liveStatus.textContent = `게임 끝. 최종 점수 ${numberFormat(state.score)}점`;
  }

  updateChrome({ focusOverlay: justWon || state.over });
  save();
}

function doUndo() {
  if (!previous) return;
  finishPending();
  state = previous;
  previous = null;
  drawInstant();
  els.liveStatus.textContent = '';
  els.liveScore.textContent = `한 수 되돌렸습니다. 현재 ${numberFormat(state.score)}점`;
  updateChrome();
  if (!winOpen() && !state.over) els.board.focus();
  save();
}

function doNewGame() {
  finishPending();
  state = newGame(rng);
  previous = null;
  bestAtStart = best;
  bestAnnounced = false;
  drawInstant();
  els.liveStatus.textContent = '';
  els.liveScore.textContent = '새 게임을 시작했습니다';
  updateChrome();
  els.board.focus();
  save();
}

function doContinue() {
  state = continueGame(state);
  updateChrome();
  els.board.focus();
  save();
}

els.undo.addEventListener('click', doUndo);
els.newGame.addEventListener('click', doNewGame);
els.continue.addEventListener('click', doContinue);
document.querySelectorAll('[data-action="new-game"]').forEach((b) => b.addEventListener('click', doNewGame));
document.querySelectorAll('[data-action="undo"]').forEach((b) => b.addEventListener('click', doUndo));

/* ───────────── 키보드 ───────────── */

const KEY_DIRECTIONS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  a: 'left',
  s: 'down',
  d: 'right',
};

// 한글 입력 상태에서도 동작하도록 물리 키 위치(event.code)도 확인
const CODE_KEYS = {
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
  KeyW: 'w',
  KeyA: 'a',
  KeyS: 's',
  KeyD: 'd',
  KeyU: 'u',
  KeyZ: 'z',
};

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.altKey || event.metaKey) return;
  const typed = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const key = CODE_KEYS[event.code] ?? typed;

  if (event.ctrlKey) {
    // Ctrl 조합은 Ctrl+Z(되돌리기)만 처리
    if (key === 'z' && !event.shiftKey) {
      event.preventDefault();
      doUndo();
    }
    return;
  }

  if (key === 'u') {
    event.preventDefault();
    doUndo();
    return;
  }

  const direction = KEY_DIRECTIONS[key];
  if (!direction) return; // Enter·Space 등은 버튼이 처리
  event.preventDefault(); // 방향키로 페이지가 스크롤되지 않게
  doMove(direction);
});

/* ───────────── 스와이프 (Pointer Events) ───────────── */

let swipe = null;

els.board.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  if (event.target.closest('.overlay')) return; // 안내 창의 버튼은 그대로 클릭
  swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
  try {
    // 격자 밖에서 손을 떼도 pointerup을 받도록
    els.board.setPointerCapture(event.pointerId);
  } catch {
    // 캡처할 수 없는 환경에서는 격자 안에서 뗀 경우만 처리
  }
});

els.board.addEventListener('pointerup', (event) => {
  if (!swipe || event.pointerId !== swipe.id) return;
  const dx = event.clientX - swipe.x;
  const dy = event.clientY - swipe.y;
  swipe = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return;
  if (Math.abs(dx) > Math.abs(dy)) doMove(dx > 0 ? 'right' : 'left');
  else doMove(dy > 0 ? 'down' : 'up');
});

els.board.addEventListener('pointercancel', () => {
  swipe = null;
});

/* ───────────── 시작 ───────────── */

reconcile(false);
updateChrome();
save();
