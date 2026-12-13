// 포개기 게임 로직 (DOM, window, localStorage, Math.random에 의존하지 않는 순수 모듈)
// 모든 함수는 받은 상태를 바꾸지 않고 새 객체를 돌려줍니다.

export const SIZE = 4;
export const TARGET = 2048;
export const DIRECTIONS = ['up', 'down', 'left', 'right'];

const CELLS = SIZE * SIZE;

/**
 * 한 줄을 왼쪽으로 밉니다.
 * @param {number[]} line 빈 칸은 0
 * @returns {{ line: number[], gained: number, moved: boolean }}
 */
export function slideLine(line) {
  const values = line.filter((v) => v !== 0);
  const out = [];
  let gained = 0;
  for (let i = 0; i < values.length; i++) {
    // 벽 쪽부터 이웃한 같은 수를 한 번만 합칩니다
    if (i + 1 < values.length && values[i] === values[i + 1]) {
      const merged = values[i] * 2;
      out.push(merged);
      gained += merged;
      i++;
    } else {
      out.push(values[i]);
    }
  }
  while (out.length < line.length) out.push(0);
  const moved = out.some((v, i) => v !== line[i]);
  return { line: out, gained, moved };
}

/** 격자에 빈 칸이 있거나 이웃한 같은 수가 있으면 true */
export function canMove(grid) {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const v = grid[r * SIZE + c];
      if (v === 0) return true;
      if (c + 1 < SIZE && grid[r * SIZE + c + 1] === v) return true;
      if (r + 1 < SIZE && grid[(r + 1) * SIZE + c] === v) return true;
    }
  }
  return false;
}

/** 격자에 value 이상의 타일이 있으면 true */
export function hasValue(grid, value) {
  return grid.some((v) => v >= value);
}

/** 타일 목록으로 격자 배열을 만듭니다 */
function gridFromTiles(tiles) {
  const grid = new Array(CELLS).fill(0);
  for (const t of tiles) grid[t.row * SIZE + t.col] = t.value;
  return grid;
}

/**
 * 격자 배열로 상태를 만듭니다. 테스트나 저장된 판 복원에 씁니다.
 * @param {number[]} grid 길이 16
 * @param {object} [extra] score, won, over, keepPlaying
 */
export function createState(grid, extra = {}) {
  let nextId = 1;
  const tiles = [];
  grid.forEach((value, index) => {
    if (value !== 0) {
      tiles.push({ id: nextId++, value, row: Math.floor(index / SIZE), col: index % SIZE });
    }
  });
  return {
    grid: grid.slice(),
    score: extra.score ?? 0,
    won: extra.won ?? hasValue(grid, TARGET),
    over: extra.over ?? !canMove(grid),
    keepPlaying: extra.keepPlaying ?? false,
    tiles,
    nextId,
  };
}

/** 빈 판 */
function emptyState() {
  return createState(new Array(CELLS).fill(0), { won: false, over: false });
}

/**
 * 빈 칸 하나에 새 타일을 놓습니다. rng는 두 번 부릅니다(1: 위치, 2: 값).
 * 새 타일은 90% 확률로 2, 10% 확률로 4입니다. 놓은 뒤 게임 끝 여부도 다시 판정합니다.
 * @param {object} state
 * @param {() => number} rng 0 이상 1 미만
 */
export function spawnTile(state, rng) {
  const empties = [];
  state.grid.forEach((v, i) => {
    if (v === 0) empties.push(i);
  });
  if (empties.length === 0) return state;

  const index = empties[Math.min(empties.length - 1, Math.floor(rng() * empties.length))];
  const value = rng() < 0.9 ? 2 : 4;
  const tile = {
    id: state.nextId,
    value,
    row: Math.floor(index / SIZE),
    col: index % SIZE,
    isNew: true,
  };
  const grid = state.grid.slice();
  grid[index] = value;
  return {
    ...state,
    grid,
    tiles: [...state.tiles, tile],
    nextId: state.nextId + 1,
    over: !canMove(grid),
  };
}

/** 새 게임: 빈 판에 타일 두 개 */
export function newGame(rng) {
  return spawnTile(spawnTile(emptyState(), rng), rng);
}

/** 목표 달성 후 같은 판을 이어 갑니다 */
export function continueGame(state) {
  return { ...state, keepPlaying: true };
}

/** 방향에 따라 i번째 줄의 칸 위치를 벽 쪽부터 돌려줍니다 */
function lineCells(direction, i) {
  const cells = [];
  for (let k = 0; k < SIZE; k++) {
    let row;
    let col;
    if (direction === 'left') [row, col] = [i, k];
    else if (direction === 'right') [row, col] = [i, SIZE - 1 - k];
    else if (direction === 'up') [row, col] = [k, i];
    else [row, col] = [SIZE - 1 - k, i];
    cells.push({ row, col });
  }
  return cells;
}

/**
 * 한 방향으로 밉니다.
 * @param {object} state
 * @param {'up'|'down'|'left'|'right'} direction
 * @returns {{ state: object, moved: boolean, gained: number, events: object[] }}
 *   events: { type: 'move', id, from: {row, col}, to: {row, col} }
 *           { type: 'merge', id, from: [id, id], value, row, col }
 */
export function move(state, direction) {
  if (!DIRECTIONS.includes(direction)) {
    return { state, moved: false, gained: 0, events: [] };
  }

  // 위치로 타일 찾기
  const byCell = new Map();
  for (const t of state.tiles) byCell.set(t.row * SIZE + t.col, t);

  let nextId = state.nextId;
  let gained = 0;
  let moved = false;
  const tiles = [];
  const events = [];

  for (let i = 0; i < SIZE; i++) {
    const cells = lineCells(direction, i);
    const lineTiles = cells.map((p) => byCell.get(p.row * SIZE + p.col)).filter(Boolean);

    let pos = 0;
    let last = null; // 직전에 놓았고 아직 합쳐지지 않은 타일 { tile, original }
    for (const t of lineTiles) {
      if (last && last.tile.value === t.value) {
        // 합치기: 두 타일이 같은 칸으로 모이고 새 타일이 생깁니다
        const target = { row: last.tile.row, col: last.tile.col };
        events.push({ type: 'move', id: t.id, from: { row: t.row, col: t.col }, to: target });
        const merged = {
          id: nextId++,
          value: t.value * 2,
          row: target.row,
          col: target.col,
          mergedFrom: [last.original.id, t.id],
        };
        tiles[tiles.indexOf(last.tile)] = merged;
        events.push({ type: 'merge', id: merged.id, from: merged.mergedFrom, value: merged.value, ...target });
        gained += merged.value;
        moved = true;
        last = null;
      } else {
        const to = cells[pos++];
        const placed = { id: t.id, value: t.value, row: to.row, col: to.col };
        if (to.row !== t.row || to.col !== t.col) {
          moved = true;
          events.push({ type: 'move', id: t.id, from: { row: t.row, col: t.col }, to: { ...to } });
        }
        tiles.push(placed);
        last = { tile: placed, original: t };
      }
    }
  }

  if (!moved) return { state, moved: false, gained: 0, events: [] };

  const grid = gridFromTiles(tiles);
  const next = {
    ...state,
    grid,
    tiles,
    nextId,
    score: state.score + gained,
    won: state.won || hasValue(grid, TARGET),
    over: !canMove(grid),
  };
  return { state: next, moved: true, gained, events };
}

/** 저장용 문자열 */
export function serialize(state) {
  return JSON.stringify({
    grid: state.grid,
    score: state.score,
    won: state.won,
    over: state.over,
    keepPlaying: state.keepPlaying,
  });
}

function isTileValue(v) {
  // 0(빈 칸) 또는 2 이상의 2의 거듭제곱
  return Number.isInteger(v) && (v === 0 || (v >= 2 && (v & (v - 1)) === 0 && v <= 2 ** 30));
}

/** 저장된 문자열을 상태로 되돌립니다. 잘못된 값이면 null */
export function deserialize(text) {
  if (typeof text !== 'string') return null;
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const { grid, score, won, keepPlaying } = data;
  if (!Array.isArray(grid) || grid.length !== CELLS || !grid.every(isTileValue)) return null;
  if (!Number.isSafeInteger(score) || score < 0) return null;
  if (typeof won !== 'boolean' || typeof keepPlaying !== 'boolean') return null;
  if (grid.every((v) => v === 0)) return null;
  // won과 over는 저장값을 믿지 않고 격자로 다시 판정합니다.
  // 타일은 커지기만 하므로, 목표 이상인 타일이 있으면 한 번은 목표를 달성한 판입니다.
  const reached = grid.some((v) => v >= TARGET);
  return createState(grid, { score, won: reached, keepPlaying, over: !canMove(grid) });
}
