// 콕콕 — 픽셀 그림판 순수 로직
// DOM, window, localStorage, Date.now()에 의존하지 않습니다. 모든 함수는 입력을 바꾸지 않고
// 새 값을 돌려주며, 바뀐 것이 없으면 같은 배열을 그대로 돌려줍니다(=== 로 변화 판정).

export const SIZE = 16;
export const CELLS = SIZE * SIZE;
export const HISTORY_LIMIT = 50;
export const CUSTOM_MAX = 8;
export const SCALES = [1, 8, 16, 32];
export const TOOLS = ['pencil', 'eraser', 'fill', 'picker'];

export const PALETTE = Object.freeze([
  { name: '검정', value: '#000000' },
  { name: '짙은 회색', value: '#4b5563' },
  { name: '밝은 회색', value: '#9ca3af' },
  { name: '흰색', value: '#ffffff' },
  { name: '빨강', value: '#e53935' },
  { name: '주황', value: '#fb8c00' },
  { name: '노랑', value: '#fdd835' },
  { name: '연두', value: '#7cb342' },
  { name: '초록', value: '#2e7d32' },
  { name: '하늘', value: '#4fc3f7' },
  { name: '파랑', value: '#1e63d6' },
  { name: '남색', value: '#283593' },
  { name: '보라', value: '#8e24aa' },
  { name: '분홍', value: '#f48fb1' },
  { name: '갈색', value: '#795548' },
  { name: '살구', value: '#ffccbc' },
].map((c) => Object.freeze(c)));

export const DEFAULT_SETTINGS = Object.freeze({
  tool: 'pencil',
  color: '#000000',
  customColors: [],
  grid: true,
  scale: 16,
});

/* ───────────── 그림 ───────────── */

export function createPixels() {
  return new Array(CELLS).fill(null);
}

/** '#abc' 또는 '#aabbcc'를 소문자 6자리로. 그 밖에는 null */
export function normalizeColor(value) {
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  if (/^#[0-9a-f]{3}$/.test(v)) return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  return null;
}

function isIndex(i) {
  return Number.isInteger(i) && i >= 0 && i < CELLS;
}

/** 연필(color)·지우개(null) 공용. 바뀐 칸이 없으면 원본 그대로 */
export function paintCells(pixels, indices, color) {
  let next = pixels;
  for (const i of indices) {
    if (!isIndex(i) || next[i] === color) continue;
    if (next === pixels) next = pixels.slice();
    next[i] = color;
  }
  return next;
}

/** 두 칸 사이 브레즌햄 직선 (양 끝 포함) */
export function lineCells(from, to) {
  let x0 = from % SIZE;
  let y0 = Math.floor(from / SIZE);
  const x1 = to % SIZE;
  const y1 = Math.floor(to / SIZE);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  const out = [];
  for (;;) {
    out.push(y0 * SIZE + x0);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
  return out;
}

/** 4방향 채우기. 시작 칸이 이미 color면 원본 그대로 */
export function floodFill(pixels, index, color) {
  if (!isIndex(index)) return pixels;
  const target = pixels[index];
  if (target === color) return pixels;
  const next = pixels.slice();
  const stack = [index];
  next[index] = color;
  while (stack.length > 0) {
    const i = stack.pop();
    const x = i % SIZE;
    const neighbors = [];
    if (x > 0) neighbors.push(i - 1);
    if (x < SIZE - 1) neighbors.push(i + 1);
    if (i >= SIZE) neighbors.push(i - SIZE);
    if (i < CELLS - SIZE) neighbors.push(i + SIZE);
    for (const n of neighbors) {
      if (next[n] === target) {
        next[n] = color;
        stack.push(n);
      }
    }
  }
  return next;
}

export function pickColor(pixels, index) {
  return isIndex(index) ? pixels[index] ?? null : null;
}

export function isEmpty(pixels) {
  return pixels.every((p) => p === null);
}

/* ───────────── 기록 (되돌리기/다시 하기) ───────────── */

export function createHistory(pixels, limit = HISTORY_LIMIT) {
  return { past: [], present: pixels, future: [], limit };
}

export function commit(history, pixels) {
  if (pixels === history.present) return history;
  const past = [...history.past, history.present];
  while (past.length > history.limit) past.shift();
  return { past, present: pixels, future: [], limit: history.limit };
}

export function canUndo(history) {
  return history.past.length > 0;
}

export function canRedo(history) {
  return history.future.length > 0;
}

export function undo(history) {
  if (!canUndo(history)) return history;
  const past = history.past.slice(0, -1);
  const present = history.past[history.past.length - 1];
  return { past, present, future: [history.present, ...history.future], limit: history.limit };
}

export function redo(history) {
  if (!canRedo(history)) return history;
  const [present, ...future] = history.future;
  return { past: [...history.past, history.present], present, future, limit: history.limit };
}

/* ───────────── PNG 바이트 ───────────── */

/** 최종 크기의 RGBA 바이트를 직접 만듦 (보간 없음) */
export function toRGBA(pixels, scale) {
  const width = SIZE * scale;
  const height = SIZE * scale;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < CELLS; i++) {
    const color = pixels[i];
    if (!color) continue;
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    const cx = (i % SIZE) * scale;
    const cy = Math.floor(i / SIZE) * scale;
    for (let y = cy; y < cy + scale; y++) {
      for (let x = cx; x < cx + scale; x++) {
        const o = (y * width + x) * 4;
        data[o] = r;
        data[o + 1] = g;
        data[o + 2] = b;
        data[o + 3] = 255;
      }
    }
  }
  return { width, height, data };
}

/* ───────────── 좌표와 커서 ───────────── */

/** 격자 요소 안 좌표 → 칸 번호. 격자 밖(오른쪽·아래 경계 포함)은 -1 */
export function cellFromPoint(x, y, width, height) {
  if (!(width > 0) || !(height > 0)) return -1;
  if (!(x >= 0) || !(y >= 0) || x >= width || y >= height) return -1;
  const col = Math.min(SIZE - 1, Math.floor((x / width) * SIZE));
  const row = Math.min(SIZE - 1, Math.floor((y / height) * SIZE));
  return row * SIZE + col;
}

export function moveCursor(index, key) {
  const col = index % SIZE;
  const row = Math.floor(index / SIZE);
  switch (key) {
    case 'ArrowLeft': return col > 0 ? index - 1 : index;
    case 'ArrowRight': return col < SIZE - 1 ? index + 1 : index;
    case 'ArrowUp': return row > 0 ? index - SIZE : index;
    case 'ArrowDown': return row < SIZE - 1 ? index + SIZE : index;
    case 'Home': return row * SIZE;
    case 'End': return row * SIZE + SIZE - 1;
    default: return index;
  }
}

/* ───────────── 색 ───────────── */

/** 내 색에 추가. 이미 있거나 기본 팔레트 색이면 원본 그대로, 넘치면 오래된 것부터 버림 */
export function addCustomColor(list, color, palette = PALETTE, max = CUSTOM_MAX) {
  const c = normalizeColor(color);
  if (!c) return list;
  if (list.includes(c)) return list;
  if (palette.some((p) => p.value === c)) return list;
  const next = [...list, c];
  while (next.length > max) next.shift();
  return next;
}

function luminance(hex) {
  const ch = [1, 3, 5].map((o) => {
    const v = parseInt(hex.slice(o, o + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** 견본 위 글자·체크 표시 색: 대비가 높은 쪽 */
export function contrastText(hex) {
  const c = normalizeColor(hex) ?? '#000000';
  const l = luminance(c);
  const withBlack = (l + 0.05) / 0.05;
  const withWhite = 1.05 / (l + 0.05);
  return withBlack >= withWhite ? '#000000' : '#ffffff';
}

/* ───────────── 저장 형식 ───────────── */

export function serializeDrawing(pixels) {
  return JSON.stringify({ v: 1, size: SIZE, pixels });
}

export function parseDrawing(text) {
  if (typeof text !== 'string') return null;
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || data.v !== 1 || data.size !== SIZE) return null;
  if (!Array.isArray(data.pixels) || data.pixels.length !== CELLS) return null;
  const out = [];
  for (const p of data.pixels) {
    if (p === null) {
      out.push(null);
      continue;
    }
    if (typeof p !== 'string' || !/^#[0-9a-f]{6}$/.test(p)) return null;
    out.push(p);
  }
  return out;
}

export function serializeSettings(settings) {
  const { tool, color, customColors, grid, scale } = settings;
  return JSON.stringify({ v: 1, tool, color, customColors, grid, scale });
}

/** 설정 읽기. 형식이 아예 틀리면 null, 항목별로 잘못된 값은 기본값으로 보정 */
export function parseSettings(text) {
  if (typeof text !== 'string') return null;
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.v !== 1) return null;
  const d = DEFAULT_SETTINGS;
  const customColors = [];
  if (Array.isArray(data.customColors)) {
    for (const c of data.customColors) {
      const n = normalizeColor(c);
      if (n && !customColors.includes(n)) customColors.push(n);
    }
  }
  return {
    tool: TOOLS.includes(data.tool) ? data.tool : d.tool,
    color: normalizeColor(data.color) ?? d.color,
    customColors: customColors.slice(-CUSTOM_MAX),
    grid: typeof data.grid === 'boolean' ? data.grid : d.grid,
    scale: SCALES.includes(data.scale) ? data.scale : d.scale,
  };
}

/* ───────────── 파일명 ───────────── */

export function pngFileName(date) {
  const p = (n) => String(n).padStart(2, '0');
  const ymd = `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}`;
  const hms = `${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
  return `pixel-art-${ymd}-${hms}.png`;
}
