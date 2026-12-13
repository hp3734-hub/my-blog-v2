// game.js 단위 테스트 (Node 기본 모듈만 사용)
// 실행: node apps/merge-tiles/game.test.mjs

import assert from 'node:assert/strict';
import {
  SIZE,
  slideLine,
  move,
  spawnTile,
  newGame,
  canMove,
  hasValue,
  createState,
  continueGame,
  serialize,
  deserialize,
} from './game.js';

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

/** 정해진 값을 차례로 돌려주는 rng */
function seq(...values) {
  let i = 0;
  return () => values[i++ % values.length];
}

// spec 2.3 표
const CASES = [
  { before: [2, 2, 2, 2], after: [4, 4, 0, 0], gained: 8 },
  { before: [2, 2, 2, 0], after: [4, 2, 0, 0], gained: 4 },
  { before: [2, 2, 4, 0], after: [4, 4, 0, 0], gained: 4 },
  { before: [4, 4, 8, 8], after: [8, 16, 0, 0], gained: 24 },
  { before: [2, 0, 2, 4], after: [4, 4, 0, 0], gained: 4 },
  { before: [8, 0, 0, 8], after: [16, 0, 0, 0], gained: 16 },
  { before: [2, 4, 8, 16], after: [2, 4, 8, 16], gained: 0 },
];

/** 한 줄을 방향에 맞게 격자의 0번째 행/열에 놓습니다 (벽 쪽이 line[0]) */
function gridWithLine(direction, line) {
  const grid = new Array(SIZE * SIZE).fill(0);
  for (let k = 0; k < SIZE; k++) {
    let r;
    let c;
    if (direction === 'left') [r, c] = [0, k];
    else if (direction === 'right') [r, c] = [0, SIZE - 1 - k];
    else if (direction === 'up') [r, c] = [k, 0];
    else [r, c] = [SIZE - 1 - k, 0];
    grid[r * SIZE + c] = line[k];
  }
  return grid;
}

console.log('slideLine');
for (const { before, after, gained } of CASES) {
  test(`[${before}] → [${after}], ${gained}점`, () => {
    const result = slideLine(before);
    assert.deepEqual(result.line, after);
    assert.equal(result.gained, gained);
    assert.equal(result.moved, gained > 0 || before.some((v, i) => v !== after[i]));
  });
}
test('원래 배열을 바꾸지 않음', () => {
  const line = [2, 2, 0, 0];
  slideLine(line);
  assert.deepEqual(line, [2, 2, 0, 0]);
});

console.log('move — 네 방향');
for (const direction of ['left', 'right', 'up', 'down']) {
  for (const { before, after, gained } of CASES) {
    test(`${direction}: [${before}] → [${after}]`, () => {
      const state = createState(gridWithLine(direction, before));
      const result = move(state, direction);
      assert.deepEqual(result.state.grid, gridWithLine(direction, after));
      assert.equal(result.gained, gained);
      assert.equal(result.state.score, gained);
      const changed = before.some((v, i) => v !== after[i]);
      assert.equal(result.moved, changed);
      if (!changed) assert.equal(result.state, state, '움직임이 없으면 같은 상태 객체');
    });
  }
}
test('오른쪽: [2,2,2,0] → [0,0,2,4] (spec 예시)', () => {
  const grid = [2, 2, 2, 0, ...new Array(12).fill(0)];
  const { state } = move(createState(grid), 'right');
  assert.deepEqual(state.grid.slice(0, 4), [0, 0, 2, 4]);
});

console.log('move — 세부 규칙');
test('한 번만 합치기: 4,4,8 왼쪽 → 8,8 (16이 되지 않음)', () => {
  const grid = [4, 4, 8, 0, ...new Array(12).fill(0)];
  const { state } = move(createState(grid), 'left');
  assert.deepEqual(state.grid.slice(0, 4), [8, 8, 0, 0]);
});
test('여러 줄 점수 합계', () => {
  const grid = [
    2, 2, 0, 0,
    4, 4, 4, 4,
    0, 0, 0, 0,
    8, 0, 8, 2,
  ];
  const { state, gained } = move(createState(grid, { score: 10 }), 'left');
  assert.equal(gained, 4 + 16 + 16);
  assert.equal(state.score, 10 + 36);
  assert.deepEqual(state.grid, [
    4, 0, 0, 0,
    8, 8, 0, 0,
    0, 0, 0, 0,
    16, 2, 0, 0,
  ]);
});
test('원래 상태를 바꾸지 않음 (불변)', () => {
  const state = createState([2, 2, 0, 0, ...new Array(12).fill(0)]);
  const snapshot = JSON.stringify(state);
  move(state, 'left');
  assert.equal(JSON.stringify(state), snapshot);
});
test('tiles가 격자와 일치하고 합친 타일에 mergedFrom이 있음', () => {
  const state = createState([2, 2, 0, 4, ...new Array(12).fill(0)]);
  const [a, b] = state.tiles;
  const result = move(state, 'left');
  const merged = result.state.tiles.find((t) => t.mergedFrom);
  assert.deepEqual(merged.mergedFrom, [a.id, b.id]);
  assert.equal(merged.value, 4);
  assert.equal(new Set(result.state.tiles.map((t) => t.id)).size, result.state.tiles.length);
  for (const t of result.state.tiles) assert.equal(result.state.grid[t.row * SIZE + t.col], t.value);
  assert.equal(result.state.tiles.length, result.state.grid.filter((v) => v).length);
  assert.ok(result.events.some((e) => e.type === 'merge' && e.id === merged.id));
});
test('알 수 없는 방향은 무시', () => {
  const state = createState([2, 2, 0, 0, ...new Array(12).fill(0)]);
  assert.equal(move(state, 'diagonal').moved, false);
});

console.log('새 타일');
test('움직임이 없으면 새 타일 없음 (상태 그대로)', () => {
  const state = createState([2, 4, 8, 16, ...new Array(12).fill(0)]);
  const result = move(state, 'left');
  assert.equal(result.moved, false);
  assert.equal(result.state.tiles.length, 4);
  assert.equal(result.state.score, 0);
});
test('고정 rng: 첫 번째 빈 칸에 2', () => {
  const state = createState([0, 2, ...new Array(14).fill(0)]);
  const next = spawnTile(state, seq(0, 0.5));
  assert.equal(next.grid[0], 2);
  assert.equal(next.tiles.at(-1).isNew, true);
  assert.equal(state.grid[0], 0, '원래 상태는 그대로');
});
test('고정 rng: 마지막 빈 칸에 4 (값 rng ≥ 0.9)', () => {
  const state = createState(new Array(16).fill(0));
  const next = spawnTile(state, seq(0.999, 0.95));
  assert.equal(next.grid[15], 4);
  assert.equal(next.grid.filter((v) => v).length, 1);
});
test('rng 0.9 미만이면 2, 0.9 이상이면 4', () => {
  const empty = createState(new Array(16).fill(0));
  assert.equal(spawnTile(empty, seq(0, 0.8999)).grid[0], 2);
  assert.equal(spawnTile(empty, seq(0, 0.9)).grid[0], 4);
});
test('빈 칸이 없으면 그대로', () => {
  const full = createState([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2]);
  assert.equal(spawnTile(full, seq(0)), full);
});
test('newGame: 타일 두 개, 점수 0', () => {
  const state = newGame(seq(0, 0, 0, 0.95));
  assert.equal(state.grid.filter((v) => v).length, 2);
  assert.equal(state.tiles.length, 2);
  assert.equal(state.score, 0);
  assert.equal(state.over, false);
  assert.equal(state.won, false);
  assert.deepEqual(state.grid.slice(0, 2), [2, 4]);
});
test('newGame: Math.random으로도 항상 타일 두 개', () => {
  for (let i = 0; i < 200; i++) {
    const state = newGame(Math.random);
    assert.equal(state.grid.filter((v) => v === 2 || v === 4).length, 2);
  }
});

console.log('게임 끝 판정');
test('꽉 찼지만 합칠 수 있는 판은 끝나지 않음', () => {
  const grid = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 4];
  assert.equal(canMove(grid), true);
  assert.equal(createState(grid).over, false);
});
test('꽉 차고 합칠 수 없는 판은 끝', () => {
  const grid = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
  assert.equal(canMove(grid), false);
  assert.equal(createState(grid).over, true);
});
test('세로로만 합칠 수 있는 판도 끝나지 않음', () => {
  const grid = [2, 4, 2, 4, 2, 8, 4, 2, 8, 4, 2, 4, 4, 2, 4, 2];
  assert.equal(canMove(grid), true);
});
test('빈 칸이 있으면 움직일 수 있음', () => {
  assert.equal(canMove([0, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2]), true);
});
test('새 타일로 판이 막히면 over', () => {
  const grid = [0, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
  const next = spawnTile(createState(grid), seq(0, 0)); // 0번 칸에 2 → 막힘
  assert.equal(next.over, true);
});

console.log('목표 달성');
test('1024+1024 → 2048이면 won', () => {
  const state = createState([1024, 1024, 0, 0, ...new Array(12).fill(0)]);
  assert.equal(state.won, false);
  const { state: next, gained } = move(state, 'left');
  assert.equal(next.grid[0], 2048);
  assert.equal(gained, 2048);
  assert.equal(next.won, true);
  assert.equal(next.keepPlaying, false);
  assert.equal(hasValue(next.grid, 2048), true);
});
test('계속하기 후에도 won 유지, keepPlaying true', () => {
  const state = continueGame(createState([2048, 2, 2, 0, ...new Array(12).fill(0)]));
  const { state: next } = move(state, 'left');
  assert.equal(next.won, true);
  assert.equal(next.keepPlaying, true);
});

console.log('저장과 복원');
test('serialize → deserialize 왕복', () => {
  const state = createState([2, 0, 4, 0, 0, 8, 0, 0, 0, 0, 16, 0, 0, 0, 0, 2048], {
    score: 1234,
    keepPlaying: true,
  });
  const restored = deserialize(serialize(state));
  assert.deepEqual(restored.grid, state.grid);
  assert.equal(restored.score, 1234);
  assert.equal(restored.won, true);
  assert.equal(restored.keepPlaying, true);
  assert.equal(restored.tiles.length, 5);
});
test('잘못된 값이면 null', () => {
  const ok = JSON.parse(serialize(createState([2, ...new Array(15).fill(0)])));
  assert.equal(deserialize('not json'), null);
  assert.equal(deserialize(null), null);
  assert.equal(deserialize('null'), null);
  assert.equal(deserialize(JSON.stringify({ ...ok, grid: [2, 2] })), null);
  assert.equal(deserialize(JSON.stringify({ ...ok, grid: [3, ...new Array(15).fill(0)] })), null);
  assert.equal(deserialize(JSON.stringify({ ...ok, score: -1 })), null);
  assert.equal(deserialize(JSON.stringify({ ...ok, won: 'yes' })), null);
  assert.equal(deserialize(JSON.stringify({ ...ok, grid: new Array(16).fill(0) })), null);
  assert.equal(deserialize(JSON.stringify({ ...ok, score: 1e100 })), null);
});
test('저장된 won은 격자로 다시 판정', () => {
  const small = JSON.parse(serialize(createState([2, 4, ...new Array(14).fill(0)])));
  assert.equal(deserialize(JSON.stringify({ ...small, won: true })).won, false);
  const big = JSON.parse(serialize(createState([4096, 2, ...new Array(14).fill(0)], { keepPlaying: true })));
  assert.equal(deserialize(JSON.stringify({ ...big, won: false })).won, true);
});

console.log(`\n결과: ${passed}개 통과, ${failed}개 실패`);
if (failed > 0) process.exitCode = 1;
