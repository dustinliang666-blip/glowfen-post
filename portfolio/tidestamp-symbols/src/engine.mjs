import { LEVELS } from './levels.mjs';

export const EMPTY = '.';

function stamp(name, offsets) {
  return Object.freeze({ name, offsets: Object.freeze(offsets.map(Object.freeze)) });
}

export const STAMPS = Object.freeze({
  R: stamp('鱼梁', [[0, 0], [0, 1]]),
  T: stamp('苇角', [[0, 0], [1, 0], [1, 1]]),
  G: stamp('星砂', [[0, 0], [1, 1]]),
});

export function startLevel(id = LEVELS[0].id) {
  const level = LEVELS.find((entry) => entry.id === id);
  if (!level) throw new RangeError('Unknown level');
  return Object.freeze({ level, board: level.initial, moves: Object.freeze([]), status: 'playing' });
}

export function resetLevel(state) {
  return startLevel(state.level.id);
}

export function nextTide(state) {
  return state.status === 'playing' ? state.level.tides[state.moves.length] : null;
}

// Move all ink in the anchored line, including ink just stamped. The edge wraps.
function shiftLine(board, size, { axis, delta, line }) {
  const indexAt = (slot) => axis === 'row' ? line * size + slot : slot * size + line;
  const inks = Array.from({ length: size }, (_, slot) => board[indexAt(slot)]);
  inks.forEach((ink, slot) => {
    board[indexAt((slot + delta + size) % size)] = ink;
  });
}

export function previewMove(state, move) {
  if (state.status !== 'playing') return { ok: false, reason: 'finished' };
  if (!move || typeof move.stamp !== 'string' || !Object.hasOwn(STAMPS, move.stamp)) {
    return { ok: false, reason: 'stamp' };
  }

  const { stamp: key, row, col } = move;
  if (state.moves.some((past) => past.stamp === key)) return { ok: false, reason: 'used' };

  const { size } = state.level;
  if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0) {
    return { ok: false, reason: 'bounds' };
  }
  const cells = STAMPS[key].offsets.map(([dr, dc]) => [row + dr, col + dc]);
  if (cells.some(([r, c]) => r >= size || c >= size)) return { ok: false, reason: 'bounds' };

  const footprint = cells.map(([r, c]) => r * size + c);
  if (footprint.some((index) => state.board[index] !== EMPTY)) return { ok: false, reason: 'overlap' };

  const board = state.board.slice();
  footprint.forEach((index) => { board[index] = key; });
  const direction = nextTide(state);
  const tide = { ...direction, line: direction.axis === 'row' ? row : col };
  shiftLine(board, size, tide);
  return { ok: true, board, footprint, tide };
}

export function placeStamp(state, move) {
  const preview = previewMove(state, move);
  if (!preview.ok) return { ...preview, state };

  const { stamp: key, row, col } = move;
  const moves = Object.freeze([...state.moves, Object.freeze({ stamp: key, row, col })]);
  const board = Object.freeze(preview.board);
  const matches = board.every((ink, index) => ink === state.level.target[index]);
  const exhausted = moves.length === state.level.moveLimit;
  const status = matches ? 'won' : exhausted ? 'lost' : 'playing';
  return { ok: true, state: Object.freeze({ level: state.level, board, moves, status }) };
}

// With no explicit moves, replay the authored reference. Frame zero is the blank/seeded plate.
export function replayLevel(id, moves) {
  let state = startLevel(id);
  const sequence = moves === undefined ? state.level.solution : moves;
  if (!Array.isArray(sequence)) throw new TypeError('Replay requires an array of moves');

  const frames = [state];
  for (const [index, move] of sequence.entries()) {
    const result = placeStamp(state, move);
    if (!result.ok) throw new RangeError(`Invalid replay move ${index + 1}: ${result.reason}`);
    state = result.state;
    frames.push(state);
  }
  return Object.freeze(frames);
}
