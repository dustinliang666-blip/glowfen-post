"use strict";

const palette = {
  water: "#1c3d4f", ripple: "#2a5667", foam: "#386b70", bank: "#294842",
  moss: "#39665a", reed: "#6a9a72", shadow: "#16282d", stone: "#355359",
  plank: "#786952", cut: "#4f4839", edge: "#a18b60",
  jacket: "#ae4a3c", red: "#d47455", boot: "#593b42", cream: "#f3d9a0",
  ember: "#f5a053", amber: "#ffe389", mint: "#a4d0a6",
};

const map = [
  "~~~~~~~~~~~~~~",
  "~##.....#...L~",
  "~#...#..#....~",
  "~...#..~~~~..~",
  "~.....=~~~~..~",
  "~L...~======.~",
  "~....~~~.....~",
  "~P.H...=...L.~",
  "~~~~~~~~~~~~~~",
];
const markers = new Set();
let start;
map.forEach((row, y) => [...row].forEach((tile, x) => {
  if (tile === "L") markers.add(`${x},${y}`);
  if (tile === "P") start = {x, y};
}));

const tileSize = 16;
const context = document.getElementById("world").getContext("2d");
const atlas = document.getElementById("atlas").getContext("2d");
const status = document.getElementById("status");
const directions = {
  left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1],
};
let player;
let lit;
let step;
let facing;

function rect(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function terrain(ctx, tile, x, y, salt) {
  const p = palette;
  if (tile === "~") {
    rect(ctx, p.water, x, y, 16, 16);
    rect(ctx, p.ripple, x + (salt * 3) % 7, y + 4, 8, 1);
    rect(ctx, p.ripple, x + (salt + 4) % 10, y + 11, 5, 1);
    rect(ctx, p.foam, x + (salt * 5) % 14, y + 7, 2, 1);
    return;
  }
  rect(ctx, p.bank, x, y, 16, 16);
  rect(ctx, p.moss, x + (salt * 7) % 12, y + 3, 3, 1);
  rect(ctx, p.moss, x + (salt * 5 + 3) % 13, y + 12, 2, 1);
  if (tile === "#") {
    rect(ctx, p.shadow, x + 3, y + 11, 11, 3);
    rect(ctx, p.moss, x + 4, y + 6, 8, 6);
    rect(ctx, p.reed, x + 5, y + 2, 2, 9);
    rect(ctx, p.reed, x + 9, y + 4, 2, 7);
    rect(ctx, p.mint, x + 5, y + 2, 1, 3);
  }
  if (tile === "=") {
    rect(ctx, p.shadow, x, y + 3, 16, 12);
    rect(ctx, p.plank, x, y + 2, 16, 11);
    rect(ctx, p.edge, x, y + 2, 16, 2);
    rect(ctx, p.cut, x + 3, y + 3, 1, 9);
    rect(ctx, p.cut, x + 11, y + 3, 1, 9);
  }
}

function waymarker(ctx, x, y, on) {
  const p = palette;
  if (on) {
    rect(ctx, "#8e694240", x - 4, y - 3, 24, 21);
    rect(ctx, "#d48e4a48", x, y, 16, 16);
  }
  rect(ctx, p.shadow, x + 4, y + 12, 9, 3);
  rect(ctx, p.edge, x + 7, y + 6, 2, 7);
  rect(ctx, p.stone, x + 4, y + 3, 8, 6);
  rect(ctx, on ? p.ember : p.moss, x + 5, y + 3, 6, 4);
  rect(ctx, on ? p.amber : p.stone, x + 7, y + 2, 2, 4);
  rect(ctx, p.shadow, x + 6, y + 1, 4, 1);
}

function hut(ctx, x, y) {
  const p = palette;
  rect(ctx, p.shadow, x + 1, y + 12, 14, 3);
  rect(ctx, p.plank, x + 3, y + 6, 10, 7);
  rect(ctx, p.red, x + 1, y + 5, 14, 3);
  rect(ctx, p.jacket, x + 3, y + 3, 10, 2);
  rect(ctx, p.ember, x + 5, y + 1, 6, 2);
  rect(ctx, p.amber, x + 4, y + 8, 3, 3);
  rect(ctx, p.shadow, x + 9, y + 8, 3, 5);
}

function courier(ctx, x, y, face, stride) {
  const p = palette;
  rect(ctx, p.shadow, x + 3, y + 13, 10, 2);
  rect(ctx, p.boot, x + 5, y + 11 + stride, 2, 2);
  rect(ctx, p.boot, x + 9, y + 12 - stride, 2, 2);
  rect(ctx, p.jacket, x + 4, y + 7, 8, 5);
  rect(ctx, p.red, x + 5, y + 7, 5, 2);
  rect(ctx, p.cream, x + 6, y + 4, 5, 3);
  rect(ctx, p.boot, x + (face < 0 ? 6 : 10), y + 5, 1, 1);
  rect(ctx, p.ember, x + 4, y + 3, 8, 1);
  rect(ctx, p.amber, x + 6, y + 1, 4, 2);
  rect(ctx, p.cream, x + (face < 0 ? 10 : 4), y + 9, 2, 2);
}

function drawBoard() {
  map.forEach((row, y) => [...row].forEach((tile, x) => {
    const left = x * tileSize;
    const top = y * tileSize;
    terrain(context, tile, left, top, x + y * 9);
    if (tile === "H") hut(context, left, top);
  }));
  for (const marker of markers) {
    const [x, y] = marker.split(",").map(Number);
    waymarker(context, x * tileSize, y * tileSize, lit.has(marker));
  }
  courier(context, player.x * tileSize, player.y * tileSize, facing, step);
}

function drawAtlas() {
  courier(atlas, 4, 4, 1, 0);
  terrain(atlas, "#", 28, 4, 4);
  terrain(atlas, "=", 52, 4, 7);
  waymarker(atlas, 76, 4, false);
  waymarker(atlas, 100, 4, true);
  hut(atlas, 124, 4);
}

function updateStatus() {
  status.textContent = lit.size === markers.size
    ? "All three waymarkers are lit. The mail can come through."
    : `${lit.size} of ${markers.size} lanterns lit`;
}

function reset() {
  player = {...start};
  lit = new Set();
  step = 0;
  facing = 1;
  updateStatus();
  drawBoard();
}

function move(direction) {
  const [dx, dy] = directions[direction];
  const x = player.x + dx;
  const y = player.y + dy;
  if (![".", "P", "L", "="].includes(map[y]?.[x])) return;
  player = {x, y};
  if (dx) facing = dx;
  step = 1 - step;
  const marker = `${x},${y}`;
  if (markers.has(marker) && !lit.has(marker)) {
    lit.add(marker);
    updateStatus();
  }
  drawBoard();
}

const keys = {
  ArrowLeft:"left", ArrowRight:"right", ArrowUp:"up", ArrowDown:"down",
  a:"left", d:"right", w:"up", s:"down",
};
document.addEventListener("keydown", (event) => {
  const direction = keys[event.key];
  if (!direction || event.altKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  move(direction);
});
document.querySelectorAll("[data-dir]").forEach((button) => {
  button.addEventListener("click", () => move(button.dataset.dir));
});
document.getElementById("reset").addEventListener("click", reset);
drawAtlas();
reset();
