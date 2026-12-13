// editor.js 단위 테스트 (Node 기본 모듈만 사용)
// 실행: node apps/pixel-editor/editor.test.mjs

import assert from 'node:assert/strict';
import {
  SIZE,
  CELLS,
  PALETTE,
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

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  통과  ${name}`);
  } catch (error) {
    failed++;
    console.log(`  실패  ${name}`);
    console.log(`        ${error.message.split('\n').join('\n        ')}`);
  }
}

const idx = (row, col) => row * SIZE + col;
const RED = '#e53935';
const BLUE = '#1e63d6';

// 두 칸이 상하좌우 또는 대각선으로 이웃인지
function adjacent(a, b) {
  const dx = Math.abs((a % SIZE) - (b % SIZE));
  const dy = Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE));
  return dx <= 1 && dy <= 1 && dx + dy > 0;
}

console.log('그림 만들기와 색 값');
test('createPixels는 길이 256, 모두 null', () => {
  const p = createPixels();
  assert.equal(p.length, 256);
  assert.equal(CELLS, 256);
  assert.ok(p.every((v) => v === null));
});
test('normalizeColor', () => {
  assert.equal(normalizeColor('#ABC'), '#aabbcc');
  assert.equal(normalizeColor('#E53935'), '#e53935');
  assert.equal(normalizeColor('red'), null);
  assert.equal(normalizeColor('#12345'), null);
  assert.equal(normalizeColor('#gggggg'), null);
  assert.equal(normalizeColor(null), null);
});

console.log('칠하기');
test('paintCells: 한 칸 칠하기, 원본 불변', () => {
  const p = createPixels();
  const q = paintCells(p, [5], RED);
  assert.notEqual(q, p);
  assert.equal(q[5], RED);
  assert.equal(p[5], null);
});
test('paintCells: 같은 색이면 원본 그대로', () => {
  const p = paintCells(createPixels(), [5], RED);
  assert.equal(paintCells(p, [5], RED), p);
});
test('paintCells: null로 지우기', () => {
  const p = paintCells(createPixels(), [5], RED);
  assert.equal(paintCells(p, [5], null)[5], null);
});
test('paintCells: 범위 밖 무시', () => {
  const p = createPixels();
  assert.equal(paintCells(p, [-1, 256], RED), p);
});

console.log('직선 보간');
test('같은 칸이면 [i]', () => {
  assert.deepEqual(lineCells(17, 17), [17]);
});
test('가로·세로·대각선', () => {
  assert.deepEqual(lineCells(idx(0, 0), idx(0, 3)), [0, 1, 2, 3]);
  assert.deepEqual(lineCells(idx(0, 2), idx(3, 2)), [2, 18, 34, 50]);
  assert.deepEqual(lineCells(idx(0, 0), idx(3, 3)), [0, 17, 34, 51]);
});
test('완만한 기울기 (0,0)→(3,1)도 끊김 없음', () => {
  const cells = lineCells(idx(0, 0), idx(1, 3));
  assert.equal(cells[0], idx(0, 0));
  assert.equal(cells[cells.length - 1], idx(1, 3));
  for (let i = 1; i < cells.length; i++) assert.ok(adjacent(cells[i - 1], cells[i]));
});
test('역방향도 같은 칸 집합', () => {
  const a = new Set(lineCells(idx(0, 0), idx(1, 3)));
  const b = new Set(lineCells(idx(1, 3), idx(0, 0)));
  assert.deepEqual([...a].sort((x, y) => x - y), [...b].sort((x, y) => x - y));
});

console.log('채우기');
test('빈 그림 전체 채우기', () => {
  const q = floodFill(createPixels(), 0, RED);
  assert.equal(q.filter((v) => v === RED).length, 256);
});
test('닫힌 테두리 안만 채워짐', () => {
  // (1,1)~(3,3) 테두리, 안쪽은 (2,2) 한 칸
  const border = [];
  for (let r = 1; r <= 3; r++) for (let c = 1; c <= 3; c++) if (r !== 2 || c !== 2) border.push(idx(r, c));
  const p = paintCells(createPixels(), border, BLUE);
  const q = floodFill(p, idx(2, 2), RED);
  assert.equal(q[idx(2, 2)], RED);
  assert.equal(q.filter((v) => v === RED).length, 1);
  assert.equal(q[0], null);
});
test('대각선으로만 닿은 칸은 채우지 않음', () => {
  // (0,1)과 (1,0)을 막으면 (0,0)은 (1,1)과 대각선으로만 닿음
  const p = paintCells(createPixels(), [idx(0, 1), idx(1, 0)], BLUE);
  const q = floodFill(p, idx(1, 1), RED);
  assert.equal(q[idx(0, 0)], null);
  assert.equal(q[idx(15, 15)], RED);
});
test('이미 같은 색이면 원본 그대로', () => {
  const p = floodFill(createPixels(), 0, RED);
  assert.equal(floodFill(p, 3, RED), p);
});
test('색 칸에서 시작하면 그 색 영역만 바뀜', () => {
  const p = paintCells(createPixels(), [0, 1, 2], BLUE);
  const q = floodFill(p, 1, RED);
  assert.deepEqual(q.slice(0, 4), [RED, RED, RED, null]);
  assert.equal(q.filter((v) => v === RED).length, 3);
});

console.log('스포이트와 빈 그림');
test('pickColor', () => {
  const p = paintCells(createPixels(), [7], RED);
  assert.equal(pickColor(p, 7), RED);
  assert.equal(pickColor(p, 8), null);
});
test('isEmpty', () => {
  assert.equal(isEmpty(createPixels()), true);
  assert.equal(isEmpty(paintCells(createPixels(), [0], RED)), false);
});

console.log('되돌리기/다시 하기');
test('commit 3번 → undo 2번 → redo 1번', () => {
  const p0 = createPixels();
  const p1 = paintCells(p0, [0], RED);
  const p2 = paintCells(p1, [1], RED);
  const p3 = paintCells(p2, [2], RED);
  let h = createHistory(p0);
  h = commit(commit(commit(h, p1), p2), p3);
  h = undo(undo(h));
  assert.equal(h.present, p1);
  assert.equal(canRedo(h), true);
  h = redo(h);
  assert.equal(h.present, p2);
  assert.equal(canUndo(h), true);
});
test('undo 후 commit하면 future 비워짐', () => {
  const p0 = createPixels();
  const p1 = paintCells(p0, [0], RED);
  const p2 = paintCells(p0, [1], BLUE);
  let h = undo(commit(createHistory(p0), p1));
  h = commit(h, p2);
  assert.equal(canRedo(h), false);
  assert.equal(h.present, p2);
});
test('변화 없는 commit 무시', () => {
  const h = createHistory(createPixels());
  assert.equal(commit(h, h.present), h);
});
test('limit 넘으면 가장 오래된 것 버림', () => {
  let h = createHistory(createPixels(), 3);
  const first = h.present;
  let p = first;
  for (let i = 0; i < 5; i++) {
    p = paintCells(p, [i], RED);
    h = commit(h, p);
  }
  assert.equal(h.past.length, 3);
  assert.ok(!h.past.includes(first));
});
test('비었을 때 undo/redo는 그대로', () => {
  const h = createHistory(createPixels());
  assert.equal(undo(h), h);
  assert.equal(redo(h), h);
});

console.log('PNG 바이트');
test('scale 1: 16×16, 길이 1024, 색과 투명', () => {
  const p = paintCells(createPixels(), [idx(0, 1)], RED);
  const { width, height, data } = toRGBA(p, 1);
  assert.equal(width, 16);
  assert.equal(height, 16);
  assert.equal(data.length, 1024);
  assert.deepEqual([...data.slice(4, 8)], [0xe5, 0x39, 0x35, 255]);
  assert.deepEqual([...data.slice(0, 4)], [0, 0, 0, 0]);
});
test('scale 2: 블록 경계', () => {
  const p = paintCells(paintCells(createPixels(), [0], RED), [1], BLUE);
  const { width, height, data } = toRGBA(p, 2);
  assert.equal(width, 32);
  assert.equal(height, 32);
  const at = (x, y) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];
  assert.deepEqual(at(1, 1), [0xe5, 0x39, 0x35, 255]);
  assert.deepEqual(at(2, 0), [0x1e, 0x63, 0xd6, 255]);
  assert.deepEqual(at(0, 2), [0, 0, 0, 0]);
});
test('scale 16: 256×256', () => {
  const p = paintCells(createPixels(), [0], RED);
  const { width, height, data } = toRGBA(p, 16);
  assert.equal(width, 256);
  assert.equal(height, 256);
  assert.equal(data.length, 256 * 256 * 4);
  assert.equal(data[(15 * 256 + 15) * 4 + 3], 255);
  assert.equal(data[(0 * 256 + 16) * 4 + 3], 0);
});

console.log('좌표와 커서');
test('cellFromPoint', () => {
  assert.equal(cellFromPoint(0, 0, 320, 320), 0);
  assert.equal(cellFromPoint(319.9, 319.9, 320, 320), 255);
  assert.equal(cellFromPoint(320, 0, 320, 320), -1);
  assert.equal(cellFromPoint(-1, 5, 320, 320), -1);
  assert.equal(cellFromPoint(5, 400, 320, 320), -1);
  assert.equal(cellFromPoint(20.5, 39.99, 320, 320), idx(1, 1));
});
test('moveCursor: 가장자리에서 멈춤, Home/End', () => {
  assert.equal(moveCursor(0, 'ArrowLeft'), 0);
  assert.equal(moveCursor(0, 'ArrowUp'), 0);
  assert.equal(moveCursor(255, 'ArrowRight'), 255);
  assert.equal(moveCursor(255, 'ArrowDown'), 255);
  assert.equal(moveCursor(idx(2, 15), 'ArrowRight'), idx(2, 15));
  assert.equal(moveCursor(idx(2, 5), 'ArrowDown'), idx(3, 5));
  assert.equal(moveCursor(idx(2, 5), 'Home'), idx(2, 0));
  assert.equal(moveCursor(idx(2, 5), 'End'), idx(2, 15));
});

console.log('내 색과 대비');
test('addCustomColor', () => {
  const a = addCustomColor([], '#123456', PALETTE, 3);
  assert.deepEqual(a, ['#123456']);
  assert.equal(addCustomColor(a, '#123456', PALETTE, 3), a);
  assert.equal(addCustomColor(a, '#E53935', PALETTE, 3), a);
  const full = ['#111111', '#222222', '#333333'];
  assert.deepEqual(addCustomColor(full, '#444444', PALETTE, 3), ['#222222', '#333333', '#444444']);
});
test('contrastText', () => {
  assert.equal(contrastText('#ffffff'), '#000000');
  assert.equal(contrastText('#000000'), '#ffffff');
  assert.equal(contrastText('#fdd835'), '#000000');
  assert.equal(contrastText('#283593'), '#ffffff');
});

console.log('저장 형식');
test('그림 왕복', () => {
  const p = paintCells(createPixels(), [0, 100, 255], RED);
  assert.deepEqual(parseDrawing(serializeDrawing(p)), p);
});
test('잘못된 그림은 null', () => {
  const ok = JSON.parse(serializeDrawing(createPixels()));
  assert.equal(parseDrawing('not json'), null);
  assert.equal(parseDrawing(null), null);
  assert.equal(parseDrawing(JSON.stringify({ ...ok, pixels: [null] })), null);
  assert.equal(parseDrawing(JSON.stringify({ ...ok, pixels: ['red', ...ok.pixels.slice(1)] })), null);
  assert.equal(parseDrawing(JSON.stringify({ ...ok, v: 2 })), null);
});
test('설정 왕복과 보정', () => {
  const s = { tool: 'fill', color: '#123456', customColors: ['#abcdef'], grid: false, scale: 32 };
  assert.deepEqual(parseSettings(serializeSettings(s)), s);
  assert.equal(parseSettings('{'), null);
  assert.equal(parseSettings(JSON.stringify({ ...s, v: 9 })), null);
  const fixed = parseSettings(JSON.stringify({ v: 1, tool: 'x', color: 'red', grid: 1, scale: 3 }));
  assert.deepEqual(fixed, { tool: 'pencil', color: '#000000', customColors: [], grid: true, scale: 16 });
});

console.log('파일명과 팔레트');
test('pngFileName', () => {
  assert.equal(pngFileName(new Date(2026, 11, 13, 15, 30, 45)), 'pixel-art-20261213-153045.png');
  assert.equal(pngFileName(new Date(2027, 0, 2, 3, 4, 5)), 'pixel-art-20270102-030405.png');
});
test('PALETTE: 16개, 형식, 중복 없음', () => {
  assert.equal(PALETTE.length, 16);
  for (const c of PALETTE) assert.equal(normalizeColor(c.value), c.value);
  assert.equal(new Set(PALETTE.map((c) => c.value)).size, 16);
});

console.log(`\n결과: ${passed}개 통과, ${failed}개 실패`);
if (failed > 0) process.exitCode = 1;
