// 콕콕 — 화면 그리기, 입력 처리, 자동 저장, PNG 내려받기, 테마
import {
  SIZE,
  CELLS,
  HISTORY_LIMIT,
  PALETTE,
  DEFAULT_SETTINGS,
  createPixels,
  normalizeColor,
  paintCells,
  lineCells,
  floodFill,
  pickColor,
  isEmpty,
  createHistory,
  commit,
  undo,
  redo,
  canUndo,
  canRedo,
  toRGBA,
  cellFromPoint,
  moveCursor,
  addCustomColor,
  contrastText,
  serializeDrawing,
  parseDrawing,
  serializeSettings,
  parseSettings,
  pngFileName,
} from './editor.js';

const THEME_KEY = 'theme';
const DRAWING_KEY = 'pixel-editor:drawing';
const SETTINGS_KEY = 'pixel-editor:settings';

const root = document.documentElement;
const $ = (id) => document.getElementById(id);

const els = {
  themeToggle: $('theme-toggle'),
  canvas: $('canvas'),
  cursorLive: $('cursor-live'),
  currentSwatch: $('current-swatch'),
  currentLabel: $('current-label'),
  toolButtons: [...document.querySelectorAll('.tool[data-tool]')],
  undo: $('undo'),
  redo: $('redo'),
  gridToggle: $('grid-toggle'),
  clear: $('clear'),
  palette: $('palette'),
  addColorWrap: document.querySelector('.add-color'),
  addColor: $('add-color'),
  customPalette: $('custom-palette'),
  customEmpty: $('custom-empty'),
  clearCustom: $('clear-custom'),
  scale: $('scale'),
  scaleSize: $('scale-size'),
  savePng: $('save-png'),
  status: $('status'),
  fallback: $('fallback'),
  fallbackImg: $('fallback-img'),
};

const TOOL_NAMES = { pencil: '연필', eraser: '지우개', fill: '채우기', picker: '스포이트' };

/* ───────────── 저장소 (실패해도 조용히 메모리에서만 동작) ───────────── */

let storageWarned = false;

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
    return true;
  } catch {
    if (!storageWarned) {
      storageWarned = true;
      showStatus('이 브라우저에서는 자동 저장이 되지 않아요');
    }
    return false;
  }
}

/* ───────────── 상태 문구 ───────────── */

function showStatus(text) {
  // 같은 문구가 이어져도 다시 읽히도록 한 번 비웠다가 채움
  els.status.textContent = '';
  requestAnimationFrame(() => {
    els.status.textContent = text;
  });
}

/* ───────────── 테마 ───────────── */

const colorScheme = window.matchMedia('(prefers-color-scheme: dark)');

function storedTheme() {
  const value = storageGet(THEME_KEY);
  return value === 'light' || value === 'dark' ? value : null;
}

function systemTheme() {
  return colorScheme.matches ? 'dark' : 'light';
}

function applyTheme(theme) {
  root.dataset.theme = theme;
  els.themeToggle.setAttribute('aria-label', theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환');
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

/* ───────────── 편집 상태 ───────────── */

let pixels = parseDrawing(storageGet(DRAWING_KEY)) ?? createPixels();
let history = createHistory(pixels, HISTORY_LIMIT);
const settings = parseSettings(storageGet(SETTINGS_KEY)) ?? { ...DEFAULT_SETTINGS, customColors: [] };
let cursor = 0;
// 진행 중인 한 획: { pointerId, tool, last } (키보드 획은 pointerId가 'key')
let stroke = null;

function saveDrawing() {
  storageSet(DRAWING_KEY, serializeDrawing(pixels));
}

function saveSettings() {
  storageSet(SETTINGS_KEY, serializeSettings(settings));
}

/* ───────────── 격자 그리기 ───────────── */

const cells = [];
const rendered = new Array(CELLS).fill(undefined);
const cursorEl = document.createElement('div');

function buildCanvas() {
  const frag = document.createDocumentFragment();
  for (let i = 0; i < CELLS; i++) {
    const cell = document.createElement('div');
    cell.className = 'canvas__cell';
    cell.setAttribute('aria-hidden', 'true');
    cells.push(cell);
    frag.append(cell);
  }
  cursorEl.className = 'canvas__cursor';
  cursorEl.setAttribute('aria-hidden', 'true');
  frag.append(cursorEl);
  els.canvas.append(frag);
}

// 바뀐 칸만 다시 칠함
function renderPixels() {
  for (let i = 0; i < CELLS; i++) {
    if (rendered[i] === pixels[i]) continue;
    rendered[i] = pixels[i];
    cells[i].style.backgroundColor = pixels[i] ?? '';
  }
}

function renderHistoryButtons() {
  els.undo.disabled = !canUndo(history);
  els.redo.disabled = !canRedo(history);
}

function renderCursor() {
  cursorEl.style.setProperty('--col', String(cursor % SIZE));
  cursorEl.style.setProperty('--row', String(Math.floor(cursor / SIZE)));
}

function colorName(value) {
  if (!value) return '빈 칸';
  const found = PALETTE.find((c) => c.value === value);
  return found ? found.name : `사용자 색 ${value}`;
}

function announceCursor() {
  const row = Math.floor(cursor / SIZE) + 1;
  const col = (cursor % SIZE) + 1;
  els.cursorLive.textContent = `${row}행 ${col}열, ${colorName(pixels[cursor])}`;
}

/* ───────────── 도구와 색 표시 ───────────── */

function renderTools() {
  for (const button of els.toolButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.tool === settings.tool));
  }
  const erasing = settings.tool === 'eraser';
  els.currentSwatch.classList.toggle('checker', erasing);
  els.currentSwatch.style.backgroundColor = erasing ? '' : settings.color;
  els.currentLabel.textContent = erasing ? '현재: 투명' : `현재 색 ${settings.color}`;
}

function makeSwatch(value, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'swatch';
  button.dataset.color = value;
  button.style.backgroundColor = value;
  button.style.setProperty('--check', contrastText(value));
  button.setAttribute('aria-label', label);
  button.title = label;
  return button;
}

function buildPalette() {
  const frag = document.createDocumentFragment();
  for (const { name, value } of PALETTE) frag.append(makeSwatch(value, `${name} ${value}`));
  els.palette.insertBefore(frag, els.addColorWrap);
}

function renderCustomPalette() {
  els.customPalette.replaceChildren(
    ...settings.customColors.map((value) => makeSwatch(value, `사용자 색 ${value}`)),
  );
  const none = settings.customColors.length === 0;
  els.customEmpty.hidden = !none;
  els.customPalette.hidden = none;
  els.clearCustom.hidden = none;
}

function renderSwatchSelection() {
  const selected = settings.tool === 'eraser' ? null : settings.color;
  for (const button of document.querySelectorAll('.swatch')) {
    button.setAttribute('aria-pressed', String(button.dataset.color === selected));
  }
}

function renderGrid() {
  els.canvas.classList.toggle('canvas--no-grid', !settings.grid);
  els.gridToggle.setAttribute('aria-pressed', String(settings.grid));
  els.gridToggle.textContent = settings.grid ? '격자선 켜짐' : '격자선 꺼짐';
}

function renderScale() {
  els.scale.value = String(settings.scale);
  const px = SIZE * settings.scale;
  els.scaleSize.textContent = `${px}×${px}px`;
}

function renderSettings() {
  renderTools();
  renderSwatchSelection();
  renderGrid();
  renderScale();
}

function setTool(tool) {
  if (!TOOL_NAMES[tool]) return;
  settings.tool = tool;
  renderTools();
  renderSwatchSelection();
  saveSettings();
}

function selectColor(value) {
  const color = normalizeColor(value);
  if (!color) return;
  settings.color = color;
  // 지우개·스포이트 중에 색을 고르면 바로 칠할 수 있게 연필로
  if (settings.tool === 'eraser' || settings.tool === 'picker') settings.tool = 'pencil';
  renderTools();
  renderSwatchSelection();
  saveSettings();
}

// 팔레트에 없는 색이면 내 색에 넣고 선택
function useColor(value) {
  const color = normalizeColor(value);
  if (!color) return;
  const next = addCustomColor(settings.customColors, color);
  if (next !== settings.customColors) {
    settings.customColors = next;
    renderCustomPalette();
  }
  selectColor(color);
}

/* ───────────── 그리기 동작 ───────────── */

function setPixels(next) {
  if (next === pixels) return false;
  pixels = next;
  renderPixels();
  return true;
}

function commitChange() {
  const before = history;
  history = commit(history, pixels);
  if (history !== before) {
    renderHistoryButtons();
    saveDrawing();
  }
}

function strokeColor(tool) {
  return tool === 'eraser' ? null : settings.color;
}

function beginStroke(id, tool, index) {
  stroke = { pointerId: id, tool, last: index };
  if (index >= 0) setPixels(paintCells(pixels, [index], strokeColor(tool)));
}

function continueStroke(index) {
  if (!stroke) return;
  if (index < 0) {
    // 격자 밖 구간은 칠하지 않고, 다시 들어오면 그 칸부터 이어 칠함
    stroke.last = -1;
    return;
  }
  if (index === stroke.last) return;
  const indices = stroke.last < 0 ? [index] : lineCells(stroke.last, index);
  setPixels(paintCells(pixels, indices, strokeColor(stroke.tool)));
  stroke.last = index;
}

function endStroke() {
  if (!stroke) return;
  stroke = null;
  commitChange();
}

function fillAt(index) {
  if (setPixels(floodFill(pixels, index, settings.color))) commitChange();
}

function pickAt(index) {
  const color = pickColor(pixels, index);
  if (!color) {
    showStatus('빈 칸이에요');
    return;
  }
  useColor(color);
  setTool('pencil');
  showStatus(`색을 골랐어요: ${colorName(color)}`);
}

// 한 번 누를 때의 동작 (키보드 Space/Enter)
function applyToolAt(index, tool = settings.tool) {
  if (tool === 'fill') fillAt(index);
  else if (tool === 'picker') pickAt(index);
  else {
    beginStroke('tap', tool, index);
    endStroke();
  }
}

function doUndo() {
  endStroke();
  if (!canUndo(history)) {
    showStatus('되돌릴 것이 없어요');
    return;
  }
  history = undo(history);
  setPixels(history.present);
  renderHistoryButtons();
  saveDrawing();
}

function doRedo() {
  endStroke();
  if (!canRedo(history)) {
    showStatus('다시 할 것이 없어요');
    return;
  }
  history = redo(history);
  setPixels(history.present);
  renderHistoryButtons();
  saveDrawing();
}

function clearAll() {
  endStroke();
  if (isEmpty(pixels)) return;
  setPixels(createPixels());
  commitChange();
  showStatus('전체 지웠어요. 되돌리기로 되살릴 수 있어요');
}

function toggleGrid() {
  settings.grid = !settings.grid;
  renderGrid();
  saveSettings();
}

/* ───────────── 포인터 입력 ───────────── */

function indexFromEvent(event) {
  const rect = els.canvas.getBoundingClientRect();
  return cellFromPoint(event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height);
}

els.canvas.addEventListener('pointerdown', (event) => {
  // 두 번째 손가락 등 추가 포인터는 무시
  if (stroke) return;
  if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 2) return;
  const index = indexFromEvent(event);
  if (index < 0) return;
  event.preventDefault();
  els.canvas.classList.remove('canvas--keyboard');
  els.canvas.focus({ preventScroll: true });
  cursor = index;
  renderCursor();

  // 오른쪽 버튼은 도구와 상관없이 지우개
  const tool = event.button === 2 ? 'eraser' : settings.tool;
  if (tool === 'fill') {
    fillAt(index);
    return;
  }
  if (tool === 'picker') {
    pickAt(index);
    return;
  }
  try {
    els.canvas.setPointerCapture(event.pointerId);
  } catch {
    // 캡처를 못 해도 그리기는 계속
  }
  beginStroke(event.pointerId, tool, index);
});

els.canvas.addEventListener('pointermove', (event) => {
  if (!stroke || stroke.pointerId !== event.pointerId) return;
  const events = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [];
  for (const e of events.length > 0 ? events : [event]) continueStroke(indexFromEvent(e));
});

function onPointerEnd(event) {
  if (!stroke || stroke.pointerId !== event.pointerId) return;
  endStroke();
}

els.canvas.addEventListener('pointerup', onPointerEnd);
els.canvas.addEventListener('pointercancel', onPointerEnd);
els.canvas.addEventListener('lostpointercapture', onPointerEnd);

// 격자 위에서만 오른쪽 클릭 메뉴를 막음 (오른쪽 버튼 = 지우개)
els.canvas.addEventListener('contextmenu', (event) => event.preventDefault());

/* ───────────── 격자 키보드 탐색 ───────────── */

const MOVE_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);

els.canvas.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const key = event.key;

  if (MOVE_KEYS.has(key)) {
    event.preventDefault();
    els.canvas.classList.add('canvas--keyboard');
    const next = moveCursor(cursor, key);
    const painting = event.shiftKey && (settings.tool === 'pencil' || settings.tool === 'eraser');
    if (painting && !stroke) beginStroke('key', settings.tool, cursor);
    if (painting && next !== cursor) continueStroke(next);
    cursor = next;
    renderCursor();
    announceCursor();
    return;
  }

  if (key === ' ' || key === 'Enter' || event.code === 'Space') {
    event.preventDefault();
    if (event.repeat) return;
    els.canvas.classList.add('canvas--keyboard');
    endStroke();
    applyToolAt(cursor);
    announceCursor();
  }
});

els.canvas.addEventListener('keyup', (event) => {
  if (event.key === 'Shift' && stroke && stroke.pointerId === 'key') endStroke();
});

els.canvas.addEventListener('focus', () => {
  renderCursor();
});

els.canvas.addEventListener('blur', () => {
  if (stroke && stroke.pointerId === 'key') endStroke();
});

/* ───────────── 전역 단축키 ───────────── */

function shortcutKey(event) {
  // 한글 입력 상태에서도 동작하도록 물리 키(code)를 먼저 봄
  if (typeof event.code === 'string' && /^Key[A-Z]$/.test(event.code)) return event.code.slice(3).toLowerCase();
  return typeof event.key === 'string' ? event.key.toLowerCase() : '';
}

document.addEventListener('keydown', (event) => {
  const target = event.target;
  if (target instanceof Element && target.closest('input, select, textarea, [contenteditable="true"]')) return;
  if (event.altKey) return;
  const k = shortcutKey(event);

  if (event.ctrlKey || event.metaKey) {
    if (k === 'z' && !event.shiftKey) {
      event.preventDefault();
      doUndo();
    } else if ((k === 'z' && event.shiftKey) || k === 'y') {
      event.preventDefault();
      doRedo();
    } else if (k === 's') {
      event.preventDefault();
      exportPng();
    }
    return;
  }

  if (event.repeat) return;
  const tools = { b: 'pencil', e: 'eraser', f: 'fill', i: 'picker' };
  if (tools[k]) {
    event.preventDefault();
    endStroke();
    setTool(tools[k]);
  } else if (k === 'g') {
    event.preventDefault();
    toggleGrid();
  }
});

/* ───────────── 버튼과 입력 ───────────── */

for (const button of els.toolButtons) {
  button.addEventListener('click', () => setTool(button.dataset.tool));
}

els.undo.addEventListener('click', doUndo);
els.redo.addEventListener('click', doRedo);
els.clear.addEventListener('click', clearAll);
els.gridToggle.addEventListener('click', toggleGrid);

function onSwatchClick(event) {
  const button = event.target instanceof Element ? event.target.closest('.swatch') : null;
  if (button) selectColor(button.dataset.color);
}

els.palette.addEventListener('click', onSwatchClick);
els.customPalette.addEventListener('click', onSwatchClick);

els.addColor.addEventListener('change', () => {
  useColor(els.addColor.value);
});

els.clearCustom.addEventListener('click', () => {
  settings.customColors = [];
  renderCustomPalette();
  renderSwatchSelection();
  saveSettings();
  showStatus('내 색을 비웠어요');
});

els.scale.addEventListener('change', () => {
  const value = Number.parseInt(els.scale.value, 10);
  if (![1, 8, 16, 32].includes(value)) return;
  settings.scale = value;
  renderScale();
  saveSettings();
});

/* ───────────── PNG 저장 ───────────── */

function showFallback(canvas) {
  try {
    els.fallbackImg.src = canvas.toDataURL('image/png');
    els.fallbackImg.width = Math.min(canvas.width, 256);
    els.fallback.hidden = false;
    showStatus('이 브라우저에서는 바로 내려받을 수 없어요. 아래 이미지를 길게 눌러 저장하세요');
  } catch {
    showStatus('이미지를 만들지 못했어요');
  }
}

function triggerDownload(url, name) {
  const a = document.createElement('a');
  if (!('download' in a)) return false;
  a.href = url;
  a.download = name;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  return true;
}

function reportSaved(name, empty) {
  showStatus(empty ? '그림이 비어 있어요. 투명한 이미지로 저장했어요' : `${name}를 저장했어요`);
}

function exportPng() {
  endStroke();
  els.fallback.hidden = true;
  const { width, height, data } = toRGBA(pixels, settings.scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    showStatus('이미지를 만들지 못했어요');
    return;
  }
  ctx.putImageData(new ImageData(data, width, height), 0, 0);
  const name = pngFileName(new Date());
  const empty = isEmpty(pixels);

  try {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (!blob) {
          showFallback(canvas);
          return;
        }
        try {
          const url = URL.createObjectURL(blob);
          if (triggerDownload(url, name)) reportSaved(name, empty);
          else showFallback(canvas);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch {
          showFallback(canvas);
        }
      }, 'image/png');
    } else if (triggerDownload(canvas.toDataURL('image/png'), name)) {
      reportSaved(name, empty);
    } else {
      showFallback(canvas);
    }
  } catch {
    showFallback(canvas);
  }
}

els.savePng.addEventListener('click', exportPng);

/* ───────────── 시작 ───────────── */

// 끄는 중에도 남도록 한 번 더 저장
window.addEventListener('pagehide', () => {
  endStroke();
  saveDrawing();
  saveSettings();
});

buildCanvas();
buildPalette();
renderCustomPalette();
renderPixels();
renderHistoryButtons();
renderCursor();
renderSettings();
