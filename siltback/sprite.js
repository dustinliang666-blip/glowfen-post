"use strict";

const palette = {
  o: "#142a30", s: "#233e43", m: "#42685b", g: "#638963", G: "#87a66b",
  a: "#a7b875", y: "#d1cf83", l: "#d9e3a5", c: "#f2d17c", e: "#ed9b52",
  w: "#ffefd0",
};

const shell = [
  ".......oo.oo........",
  ".....ooggoggoo......",
  "...oogGgygGgayoo....",
  "..ogGayyyGgyyyaGo...",
  ".ogGyyaagGayyGGGGo..",
  "ogGgyGagaGggagGggGo.",
  "ogGGgGaggaGgmgGggmmo",
  ".ommgggmgmgmmmmmsso.",
  "..osmmmmmsmsmsssoo..",
  "......ooooooo.......",
];

const face = [
  "...oooo......",
  "..ogGGgoo....",
  ".ogGlGgGgoo..",
  "ogGlGwogGgGo.",
  "ogGgggGgyGGo.",
  ".ogGGGggaGGgo",
  ".ogmmmGgggGgo",
  "..ommmgggmoo.",
  "....ooooo....",
];

const hindFoot = [
  ".ooo.",
  "oGsso",
  "ommo.",
  "ooo..",
];
const foreFoot = [
  ".oooo.",
  "ogGgso",
  "ommooo",
  "ooo...",
];

const idle = [
  {lift:0, tail:0, duration:360},
  {lift:1, tail:-1, duration:360},
  {lift:1, tail:0, blink:true, duration:130},
  {lift:0, tail:1, duration:400},
];
const cast = [
  {lift:-1, tail:1, glow:1, duration:260},
  {lift:1, tail:-1, glow:2, duration:260},
  {lift:2, tail:-2, glow:3, spores:1, duration:200},
  {lift:0, tail:1, glow:1, spores:2, duration:500},
];
const modes = {idle, cast};

function ink(ctx, color, x, y, width=1, height=1) {
  ctx.fillStyle = palette[color] || color;
  ctx.fillRect(x, y, width, height);
}

function pixels(ctx, art, x, y, substitutions={}) {
  art.forEach((row, dy) => [...row].forEach((color, dx) => {
    if (color !== ".") ink(ctx, substitutions[color] || color, x + dx, y + dy);
  }));
}

function render(ctx, frame, offset=0, stage=false) {
  if (stage) {
    ink(ctx, "#28453f", offset + 9, 27, 25, 2);
    ink(ctx, "#28453f", offset + 14, 29, 17);
  }
  pixels(ctx, hindFoot, offset + 13, 23);
  pixels(ctx, foreFoot, offset + 27, 23);
  pixels(ctx, ["..oo....", ".oggoo..", "oggGggoo", ".oosssoo", "...ooo.."],
    offset + 6, 19 + frame.tail);
  const shellColors = frame.glow >= 2 ? {a:"c", y:"e", l:"c"} : {};
  pixels(ctx, shell, offset + 11, 9 - frame.lift, shellColors);
  pixels(ctx, ["..ooooooo.", ".omgggsso.", "ogGggaGmso", "omgGGGmmso", ".ommmmsoo.", "..ooooo..."],
    offset + 14, 18);
  const faceColors = frame.blink ? {w:"m"} : {};
  pixels(ctx, face, offset + 22, 14 - frame.lift, faceColors);
  if (frame.glow > 0) {
    ink(ctx, frame.glow > 1 ? "w" : "c", offset + 20, 13 - frame.lift, 2);
    ink(ctx, "e", offset + 24, 12 - frame.lift);
  }
  if (frame.spores) {
    const spread = frame.spores * 2;
    ink(ctx, "c", offset + 34 + spread, 12, 2);
    ink(ctx, "e", offset + 37 + spread, 16, 2);
    ink(ctx, "w", offset + 35 + spread, 9);
    ink(ctx, "c", offset + 34 + spread, 20);
    ink(ctx, "e", offset + 40 + spread, 12);
  }
}

const preview = document.getElementById("preview");
const context = preview.getContext("2d");
const caption = document.getElementById("caption");
const pauseButton = document.getElementById("pause");
const modeButtons = document.querySelectorAll("[data-mode]");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let mode = "idle";
let paused = reducedMotion;
let elapsed = 0;
let lastTime;

function renderPreview() {
  const frames = modes[mode];
  const duration = frames.reduce((sum, frame) => sum + frame.duration, 0);
  let position = elapsed % duration;
  const frame = frames.find((item) => {
    if (position < item.duration) return true;
    position -= item.duration;
    return false;
  });
  context.clearRect(0, 0, preview.width, preview.height);
  render(context, frame, 0, true);
}

function tick(time) {
  if (lastTime !== undefined && !paused) elapsed += time - lastTime;
  lastTime = time;
  if (!paused) renderPreview();
  requestAnimationFrame(tick);
}

function showMode(name) {
  mode = name;
  elapsed = 0;
  modeButtons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.mode === mode)));
  caption.textContent = mode === "idle"
    ? "Idle · shoulder frills lift as the creature breathes"
    : "Spore cast · the warm crest lights before release";
  renderPreview();
}

function showPause() {
  pauseButton.setAttribute("aria-pressed", String(paused));
  pauseButton.textContent = paused ? "Play" : "Pause";
}

const sheet = document.createElement("canvas");
sheet.width = 192;
sheet.height = 64;
const sheetContext = sheet.getContext("2d");
for (const [row, [name, frames]] of Object.entries(modes).entries()) {
  const strip = document.getElementById(name).getContext("2d");
  frames.forEach((frame, index) => render(strip, frame, index * 48));
  sheetContext.drawImage(strip.canvas, 0, row * 32);
}
document.getElementById("sheet-download").href = sheet.toDataURL("image/png");
modeButtons.forEach((button) => button.addEventListener("click", () => showMode(button.dataset.mode)));
pauseButton.addEventListener("click", () => { paused = !paused; showPause(); });
showMode("idle");
showPause();
requestAnimationFrame(tick);
