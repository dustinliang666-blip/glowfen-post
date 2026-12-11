import { STAMPS, nextTide, placeStamp, previewMove, replayLevel, resetLevel, startLevel } from './src/engine.mjs';
import { LEVELS } from './src/levels.mjs';
import { format, locales } from './src/locale.mjs';

const byId = (id) => document.getElementById(id);
const board = byId('board');
const target = byId('target');
const feedback = byId('feedback');
const confirm = byId('confirm');
const cancel = byId('cancel');
const undo = byId('undo');
const nextLevel = byId('next-level');
const roundReplay = byId('round-replay');
const alignment = byId('alignment');
const tideForecast = byId('tide-forecast');
const plateWell = byId('plate-well');
const soundToggle = byId('sound-toggle');
const languageToggle = byId('language-toggle');
const stampKeys = Object.keys(STAMPS);
let locale = locales[/^zh(?:-|$)/i.test(navigator.language) ? 'zh-CN' : 'en'];

let game = startLevel();
let selectedStamp = stampKeys[0];
let pending = null;
let message = null;
let replay = null;
let cells = [];
let forecastItems = [];
let pressTimer = 0;
let soundEnabled = false;
let audioCtx = null;

function button(text, action) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = text;
  element.addEventListener('click', action);
  return element;
}

function describeInk(ink) {
  return locale.inks[ink];
}

function getNextLevel(level) {
  const index = LEVELS.indexOf(level);
  return index >= 0 && index < LEVELS.length - 1 ? LEVELS[index + 1] : null;
}

function reducedMotion() {
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

function clearPressTransition() {
  if (pressTimer) {
    window.clearTimeout(pressTimer);
    pressTimer = 0;
  }
  plateWell.classList.remove('pressing');
  cells.forEach((cell) => cell.classList.remove('stamped'));
}

function triggerPressTransition(changedIndices) {
  if (reducedMotion()) return;
  clearPressTransition();
  void plateWell.offsetWidth;
  plateWell.classList.add('pressing');
  changedIndices.forEach((index) => {
    if (cells[index]) cells[index].classList.add('stamped');
  });
  pressTimer = window.setTimeout(() => {
    clearPressTransition();
  }, 240);
}

function ensureAudio() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  audioCtx = new AudioCtor();
  return audioCtx;
}

function scheduleNote(ctx, { type, startFreq, endFreq, startTime, duration, peakGain }) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, startTime);
  if (endFreq !== startFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
  }
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.01);
}

function playTone(kind) {
  if (!soundEnabled) return;
  try {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (kind === 'press') {
      scheduleNote(ctx, { type: 'triangle', startFreq: 195, endFreq: 86, startTime: now, duration: 0.095, peakGain: 0.16 });
      scheduleNote(ctx, { type: 'sine', startFreq: 390, endFreq: 520, startTime: now + 0.03, duration: 0.08, peakGain: 0.05 });
    } else if (kind === 'preview') {
      scheduleNote(ctx, { type: 'triangle', startFreq: 480, endFreq: 360, startTime: now, duration: 0.038, peakGain: 0.055 });
    } else if (kind === 'undo') {
      scheduleNote(ctx, { type: 'sine', startFreq: 350, endFreq: 230, startTime: now, duration: 0.06, peakGain: 0.07 });
    } else if (kind === 'win') {
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        scheduleNote(ctx, {
          type: 'sine',
          startFreq: freq,
          endFreq: freq,
          startTime: now + idx * 0.08,
          duration: 0.22,
          peakGain: 0.085,
        });
      });
    } else if (kind === 'toggle') {
      scheduleNote(ctx, { type: 'sine', startFreq: 440, endFreq: 540, startTime: now, duration: 0.045, peakGain: 0.055 });
    }
  } catch {
    // Ignore audio errors in restricted environments.
  }
}

const levelButtons = LEVELS.map((level) => button('', () => {
  if (level.id !== game.level.id) begin(startLevel(level.id));
}));
byId('levels').replaceChildren(...levelButtons);

const stampButtons = stampKeys.map((key) => {
  const stamp = STAMPS[key];
  const element = button('', () => {
    selectedStamp = key;
    clearPreview();
    render();
  });
  const icon = document.createElement('span');
  icon.className = 'stamp-icon';
  icon.setAttribute('aria-hidden', 'true');
  const filled = new Set(stamp.offsets.map(([row, col]) => row * 2 + col));
  for (let index = 0; index < 4; index += 1) {
    const tile = document.createElement('span');
    if (filled.has(index)) tile.dataset.ink = key;
    icon.append(tile);
  }
  const label = document.createElement('span');
  label.className = 'stamp-label';
  element.append(icon, label);
  return element;
});
byId('stamps').replaceChildren(...stampButtons);

function buildForecast(level) {
  forecastItems = level.tides.map((step, index) => {
    const [arrow, , unit] = locale.directions[step.axis][step.delta];
    const item = document.createElement('li');
    item.className = 'tide-step';
    const badge = document.createElement('span');
    badge.className = 'tide-step-index';
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = String(index + 1);
    const label = document.createElement('span');
    label.className = 'tide-step-label';
    label.textContent = `${unit} ${arrow}`;
    item.append(badge, label);
    return { item, badge, step, index };
  });
  tideForecast.replaceChildren(...forecastItems.map(({ item }) => item));
}

function buildPlates() {
  const level = game.level;
  const { size } = level;
  const [name, hint] = locale.levels?.[level.id] ?? [level.name, level.hint];
  byId('level-name').textContent = name;
  byId('level-hint').textContent = hint;
  levelButtons.forEach((element, index) => {
    if (LEVELS[index] === level) element.setAttribute('aria-current', 'true');
    else element.removeAttribute('aria-current');
  });
  board.dataset.size = size;
  target.dataset.size = size;
  cells = level.target.map((_, index) => {
    const row = Math.floor(index / size);
    const col = index % size;
    const element = button('', () => inspect(row, col));
    element.className = 'cell';
    return element;
  });
  board.replaceChildren(...cells);
  buildForecast(level);
  target.replaceChildren(...level.target.map((ink) => {
    const element = document.createElement('span');
    element.className = 'cell';
    element.dataset.ink = ink;
    element.setAttribute('aria-hidden', 'true');
    return element;
  }));
  const rows = Array.from({ length: size }, (_, row) => {
    const inks = level.target.slice(row * size, (row + 1) * size);
    return format(locale.sampleRow, row + 1, inks.map(describeInk).join(locale.inkSeparator));
  });
  target.setAttribute('aria-label', format(locale.sampleLabel, rows.join(locale.rowSeparator)));
}

function clearPreview() {
  pending = null;
  message = null;
}

function begin(state) {
  const changed = game.level !== state.level;
  game = state;
  selectedStamp = stampKeys[0];
  replay = null;
  clearPreview();
  clearPressTransition();
  if (changed) buildPlates();
  render();
}

function inspect(row, col) {
  const move = { stamp: selectedStamp, row, col };
  const preview = previewMove(game, move);
  if (preview.ok) {
    pending = { move, preview };
    const matched = preview.board.reduce((count, ink, idx) => count + (ink === game.level.target[idx] ? 1 : 0), 0);
    message = { key: matched === game.level.target.length ? 'previewMatch' : 'previewMismatch' };
    playTone('preview');
  } else {
    pending = null;
    message = { key: preview.reason };
  }
  render();
}

function commitMove() {
  if (!pending) return;
  const previousBoard = game.board;
  const result = placeStamp(game, pending.move);
  if (!result.ok) return;
  game = result.state;
  const changedIndices = [];
  for (let index = 0; index < game.board.length; index += 1) {
    if (game.board[index] !== previousBoard[index]) changedIndices.push(index);
  }
  selectedStamp = stampKeys.find((key) => game.moves.every((move) => move.stamp !== key));
  clearPreview();
  render();
  triggerPressTransition(changedIndices);
  playTone(game.status === 'won' ? 'win' : 'press');
  if (game.status !== 'playing') {
    const focusTarget = game.status === 'won' && getNextLevel(game.level) ? nextLevel : roundReplay;
    focusTarget.focus({ preventScroll: true });
  }
}

function undoMove() {
  if (replay || game.moves.length === 0 || game.status === 'won') return;
  const undone = game.moves.at(-1);
  game = replayLevel(game.level.id, game.moves.slice(0, -1)).at(-1);
  selectedStamp = undone.stamp;
  clearPreview();
  clearPressTransition();
  message = { key: 'undone', stamp: undone.stamp };
  playTone('undo');
  render();
}

function enterReplay(reference) {
  clearPressTransition();
  replay = {
    title: reference ? 'referenceTitle' : 'roundTitle',
    frames: replayLevel(game.level.id, reference ? undefined : game.moves),
    index: 0,
  };
  render();
  byId('next').focus({ preventScroll: true });
}

function renderForecast(view) {
  const activeStep = replay && replay.index > 0
    ? replay.index - 1
    : view.status === 'playing' ? view.moves.length : -1;
  const doneBefore = activeStep >= 0 ? activeStep : view.moves.length;

  forecastItems.forEach(({ item, badge, step, index }) => {
    const state = index < doneBefore ? 'done' : index === activeStep ? 'current' : 'upcoming';
    item.dataset.state = state;
    badge.textContent = state === 'done' ? '✓' : String(index + 1);
    if (state === 'current') item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
    const [, direction, unit] = locale.directions[step.axis][step.delta];
    item.setAttribute('aria-label', format(locale.stepLabel, index + 1, unit, direction, locale.stepStatus[state]));
  });
}

function render() {
  const view = replay ? replay.frames[replay.index] : game;
  const playing = !replay && game.status === 'playing';
  const lastMove = replay && replay.index > 0 ? view.moves.at(-1) : null;
  const projection = lastMove ? previewMove(replay.frames[replay.index - 1], lastMove) : pending?.preview;
  const tide = projection?.tide ?? nextTide(view);
  const inks = playing && pending ? projection.board : view.board;
  const { size, moveLimit, target: goal } = view.level;
  const used = new Set(view.moves.map(({ stamp }) => stamp));
  const showAlign = Boolean((playing && pending) || (!replay && view.status === 'lost'));

  let alignedCount = 0;
  for (let index = 0; index < goal.length; index += 1) {
    if (inks[index] === goal[index]) alignedCount += 1;
  }

  byId('moves-left').textContent = format(locale.movesLeft, moveLimit - view.moves.length, moveLimit);
  alignment.textContent = format(locale.alignment, alignedCount, goal.length);
  alignment.dataset.complete = String(alignedCount === goal.length);
  alignment.dataset.state = showAlign ? (alignedCount === goal.length ? 'match' : 'mismatch') : 'idle';

  renderForecast(view);

  board.dataset.preview = String(Boolean(playing && pending));
  cells.forEach((element, index) => {
    const row = Math.floor(index / size);
    const col = index % size;
    const ink = inks[index];
    const isMatch = ink === goal[index];
    element.dataset.ink = ink;
    element.disabled = !playing;
    element.classList.toggle('footprint', projection?.footprint.includes(index) ?? false);
    element.classList.toggle('current', tide?.line === (tide?.axis === 'row' ? row : col));
    element.classList.toggle('align-match', showAlign && isMatch);
    element.classList.toggle('align-mismatch', showAlign && !isMatch);
    if (showAlign) element.dataset.align = isMatch ? 'match' : 'mismatch';
    else delete element.dataset.align;
    const alignText = showAlign ? (isMatch ? locale.cellMatch : locale.cellMismatch) : '';
    element.setAttribute('aria-label', format(locale.cell, row + 1, col + 1, describeInk(ink), alignText));
  });
  stampButtons.forEach((element, index) => {
    const key = stampKeys[index];
    const spent = used.has(key);
    element.disabled = !playing || spent;
    element.classList.toggle('spent', spent);
    element.setAttribute('aria-pressed', String(playing && key === selectedStamp));
    const name = describeInk(key);
    element.querySelector('.stamp-label').textContent = name;
    element.setAttribute('aria-label', spent ? format(locale.usedStamp, name) : name);
  });

  const tideLabel = byId('tide');
  tideLabel.hidden = !tide;
  if (tide) {
    const [arrow, direction] = locale.directions[tide.axis][tide.delta];
    const where = projection ? format(locale[tide.axis], tide.line + 1) : locale.nextTide;
    tideLabel.textContent = `${where} ${arrow} ${direction}`;
  }

  const upcomingLevel = !replay && view.status === 'won' ? getNextLevel(view.level) : null;
  byId('placement').hidden = !playing;
  byId('end-actions').hidden = playing || Boolean(replay);
  nextLevel.hidden = !upcomingLevel;
  roundReplay.classList.toggle('primary', !upcomingLevel);
  undo.hidden = Boolean(replay) || view.status === 'won';
  undo.disabled = game.moves.length === 0;
  byId('replay-controls').hidden = !replay;
  confirm.disabled = !pending;
  cancel.hidden = !pending;
  feedback.dataset.status = view.status;
  if (replay) {
    feedback.textContent = lastMove
      ? format(locale.replayMove, describeInk(lastMove.stamp), lastMove.row + 1, lastMove.col + 1) + (view.status === 'won' ? locale.replayMatch : '')
      : locale.replayStart;
    byId('replay-position').textContent = format(locale.replayPosition, locale[replay.title], replay.index, replay.frames.length - 1);
    byId('previous').disabled = replay.index === 0;
    byId('next').disabled = replay.index === replay.frames.length - 1;
  } else if (view.status === 'won') {
    feedback.textContent = locale.won;
  } else if (view.status === 'lost') {
    feedback.textContent = locale.lost;
  } else {
    const notice = message ? locale[message.key] : '';
    feedback.textContent = notice
      ? (message.stamp ? format(notice, describeInk(message.stamp)) : notice)
      : format(locale.prompt, describeInk(selectedStamp));
  }
}

confirm.addEventListener('click', commitMove);
cancel.addEventListener('click', () => {
  const { row, col } = pending.move;
  clearPreview();
  render();
  cells[row * game.level.size + col].focus({ preventScroll: true });
});
undo.addEventListener('click', undoMove);
nextLevel.addEventListener('click', () => {
  const upcoming = getNextLevel(game.level);
  if (upcoming) begin(startLevel(upcoming.id));
});
soundToggle.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  soundToggle.setAttribute('aria-pressed', String(soundEnabled));
  soundToggle.textContent = soundEnabled ? locale.soundOn : locale.soundOff;
  if (soundEnabled) playTone('toggle');
});
byId('retry').addEventListener('click', () => begin(resetLevel(game)));
roundReplay.addEventListener('click', () => enterReplay(false));
byId('solution-replay').addEventListener('click', () => enterReplay(true));
byId('previous').addEventListener('click', () => {
  replay.index -= 1;
  render();
  if (replay.index === 0) byId('next').focus({ preventScroll: true });
});
byId('next').addEventListener('click', () => {
  replay.index += 1;
  render();
  if (replay.index === replay.frames.length - 1) byId('previous').focus({ preventScroll: true });
});
byId('exit-replay').addEventListener('click', () => {
  replay = null;
  render();
  const focusTarget = game.status === 'won' && getNextLevel(game.level) ? nextLevel : roundReplay;
  focusTarget.focus({ preventScroll: true });
});

function applyLanguage() {
  document.documentElement.lang = locale.lang;
  document.title = locale.copy.title;
  document.querySelectorAll('[data-copy]').forEach((element) => {
    element.textContent = locale.copy[element.dataset.copy];
  });
  document.querySelectorAll('[data-aria]').forEach((element) => {
    element.setAttribute('aria-label', locale.aria[element.dataset.aria]);
  });
  byId('alternate-title').textContent = locales[locale.otherLang].copy.title;
  byId('alternate-title').lang = locale.otherLang;
  languageToggle.textContent = locale.other;
  languageToggle.lang = locale.otherLang;
  languageToggle.title = locale.switchLabel;
  soundToggle.textContent = soundEnabled ? locale.soundOn : locale.soundOff;
  levelButtons.forEach((element, index) => {
    element.textContent = format(locale.levelButton, index + 1);
  });
  clearPressTransition();
  buildPlates();
  render();
}

languageToggle.addEventListener('click', () => {
  locale = locales[locale.otherLang];
  applyLanguage();
});

applyLanguage();
