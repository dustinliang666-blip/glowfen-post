import { EMPTY, STAMPS, placeStamp, previewMove, replayLevel, startLevel } from './src/engine.mjs';
import { LEVELS } from './src/levels.mjs';

const COLORS = { R: 'coral', T: 'jade', G: 'gold' };
const DIRECTIONS = { 'row:1': ['right', 0], 'row:-1': ['left', 180], 'col:1': ['down', 90], 'col:-1': ['up', -90] };
const $ = (id) => document.getElementById(id);
const board = $('board');
const target = $('target');
const press = $('press');
const next = $('next');
const undo = $('undo');
const shell = board.closest('.plate');
const indicator = shell.querySelector('.card-top > .glyph');
const completed = new Set();

let state = startLevel();
let stamp = 'R';
let anchor = null;
let focused = 0;
let cueSeen = false;
let boardCells = [];

function makeButton(parent, label, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.addEventListener('click', action);
  parent.append(button);
  return button;
}

const roundButtons = LEVELS.map((entry, i) => {
  const button = makeButton($('rounds'), `Puzzle ${i + 1}`, () => chooseLevel(entry.id));
  button.append(document.createElement('span'));
  return button;
});

const stampButtons = Object.entries(STAMPS).map(([key, data]) => {
  const button = makeButton($('stamps'), `${COLORS[key]} stamp`, () => {
    stamp = key;
    update();
  });
  button.dataset.stamp = key;
  const shape = document.createElement('span');
  shape.className = 'stamp-map';
  shape.style.setProperty('--mark', `var(--${COLORS[key]})`);
  const footprint = new Set(data.offsets.map(([row, col]) => row * 2 + col));
  for (let i = 0; i < 4; i++) {
    const spot = document.createElement('i');
    if (footprint.has(i)) spot.className = 'on';
    shape.append(spot);
  }
  shape.setAttribute('aria-hidden', 'true');
  button.append(shape);
  return button;
});

const tideMarks = Array.from({ length: 3 }, () => {
  const mark = document.createElement('span');
  const arrow = document.createElement('i');
  arrow.className = 'glyph arrow-icon';
  arrow.setAttribute('aria-hidden', 'true');
  mark.append(arrow);
  $('tides').append(mark);
  return { mark, arrow };
});

const scoreMarks = Array.from({ length: 5 }, () => {
  const marker = document.createElement('i');
  marker.setAttribute('aria-hidden', 'true');
  $('matches').append(marker);
  return marker;
});

function useLevelGrids() {
  board.replaceChildren();
  target.replaceChildren();
  board.style.setProperty('--size', state.level.size);
  target.style.setProperty('--size', state.level.size);
  boardCells = state.board.map((_, index) => {
    const cell = makeButton(board, '', () => selectAnchor(index));
    cell.className = 'square';
    cell.dataset.index = index;
    cell.addEventListener('keydown', navigatePlate);
    return cell;
  });
  state.level.target.forEach((ink, index) => {
    const cell = document.createElement('span');
    cell.className = 'square';
    cell.dataset.ink = ink;
    cell.setAttribute('aria-label', squareLabel(index, ink));
    target.append(cell);
  });
}

function squareLabel(index, ink) {
  const size = state.level.size;
  return `Row ${Math.floor(index / size) + 1}, column ${index % size + 1}: ${COLORS[ink] || 'empty'}`;
}

function navigatePlate(event) {
  const size = state.level.size;
  let index = Number(event.currentTarget.dataset.index);
  if (event.key === 'ArrowLeft' && index % size > 0) index--;
  else if (event.key === 'ArrowRight' && index % size < size - 1) index++;
  else if (event.key === 'ArrowUp' && index >= size) index -= size;
  else if (event.key === 'ArrowDown' && index < boardCells.length - size) index += size;
  else return;
  event.preventDefault();
  focused = index;
  update();
  boardCells[index].focus();
}

function selectAnchor(index) {
  if (state.status !== 'playing') return;
  anchor = index;
  focused = index;
  update();
}

function choice() {
  if (anchor === null || !stamp) return null;
  const size = state.level.size;
  return { stamp, row: Math.floor(anchor / size), col: anchor % size };
}

function chooseLevel(id, moveFocus = false) {
  state = startLevel(id);
  stamp = 'R';
  anchor = null;
  focused = 0;
  useLevelGrids();
  update();
  $('voice').textContent = 'Puzzle ready.';
  if (moveFocus) boardCells[focused].focus();
}

function update() {
  const move = choice();
  const forecast = move && previewMove(state, move);
  const shown = forecast?.ok ? forecast.board : state.board;
  const tip = !cueSeen && state.level.id === LEVELS[0].id && state.moves.length === 0 && stamp === 'R';
  const firstMove = LEVELS[0].solution[0];
  const cueIndex = firstMove.row * state.level.size + firstMove.col;

  for (const [index, cell] of boardCells.entries()) {
    cell.dataset.ink = shown[index];
    cell.tabIndex = index === focused ? 0 : -1;
    cell.setAttribute('aria-label', squareLabel(index, shown[index]));
    const difference = shown[index] !== state.board[index];
    cell.classList.toggle('forecast', difference);
    cell.classList.toggle('selected', index === anchor && !!forecast?.ok);
    cell.classList.toggle('invalid', index === anchor && !!forecast && !forecast.ok);
    cell.classList.toggle('cue', tip && anchor === null && index === cueIndex);
  }

  roundButtons.forEach((button, i) => {
    const id = LEVELS[i].id;
    button.setAttribute('aria-current', id === state.level.id ? 'true' : 'false');
    button.classList.toggle('completed', completed.has(id));
  });
  const spent = new Set(state.moves.map((move) => move.stamp));
  stampButtons.forEach((button) => {
    const key = button.dataset.stamp;
    button.disabled = spent.has(key) || state.status !== 'playing';
    button.setAttribute('aria-pressed', key === stamp ? 'true' : 'false');
  });
  tideMarks.forEach(({ mark, arrow }, i) => {
    const { axis, delta } = state.level.tides[i];
    const [name, angle] = DIRECTIONS[`${axis}:${delta}`];
    mark.setAttribute('aria-label', `Tide ${i + 1}: ${name}`);
    mark.classList.toggle('upcoming', i === state.moves.length);
    mark.classList.toggle('done', i < state.moves.length);
    arrow.style.transform = `rotate(${angle}deg)`;
  });

  const goal = state.level.target;
  const relevant = shown.filter((ink, i) => ink !== EMPTY || goal[i] !== EMPTY).length;
  const correct = shown.filter((ink, i) => ink !== EMPTY && ink === goal[i]).length;
  const markCount = Math.floor(scoreMarks.length * correct / Math.max(1, relevant));
  scoreMarks.forEach((marker, i) => marker.classList.toggle('on', i < markCount));
  $('matches').setAttribute('aria-label', `${correct} of ${relevant} relevant squares match`);
  shell.classList.toggle('won', state.status === 'won');
  shell.classList.toggle('lost', state.status === 'lost');
  indicator.className = 'glyph ' + {
    playing: 'press-icon', won: 'check-icon', lost: 'cross-icon',
  }[state.status];

  const successor = LEVELS.findIndex((level) => level.id === state.level.id) + 1;
  next.hidden = state.status !== 'won' || successor >= LEVELS.length;
  press.hidden = !next.hidden;
  press.disabled = !forecast?.ok;
  press.classList.toggle('cue', tip && !!forecast?.ok);
  undo.disabled = !state.moves.length;
}

press.addEventListener('click', () => {
  const move = choice();
  if (!move) return;
  const result = placeStamp(state, move);
  if (!result.ok) return;
  state = result.state;
  cueSeen = true;
  anchor = null;
  const spent = new Set(state.moves.map((entry) => entry.stamp));
  stamp = Object.keys(STAMPS).find((key) => !spent.has(key)) || null;
  if (state.status === 'won') completed.add(state.level.id);
  update();
  if (state.status === 'won') {
    $('voice').textContent = 'The print matches.';
    (next.hidden ? $('reset') : next).focus();
  } else if (state.status === 'lost') {
    $('voice').textContent = 'The print does not match. Undo or start again.';
    undo.focus();
  } else {
    $('voice').textContent = 'Stamp placed and tide applied.';
    boardCells[focused].focus();
  }
});

undo.addEventListener('click', () => {
  const previousStamp = state.moves.at(-1)?.stamp;
  if (!previousStamp) return;
  state = replayLevel(state.level.id, state.moves.slice(0, -1)).at(-1);
  stamp = previousStamp;
  anchor = null;
  update();
  $('voice').textContent = 'Last stamp undone.';
  boardCells[focused].focus();
});

$('reset').addEventListener('click', () => chooseLevel(state.level.id, true));
next.addEventListener('click', () => {
  const index = LEVELS.findIndex((entry) => entry.id === state.level.id);
  if (LEVELS[index + 1]) chooseLevel(LEVELS[index + 1].id, true);
});

useLevelGrids();
update();
