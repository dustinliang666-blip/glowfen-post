(() => {
  "use strict";

  const width = 17;
  const height = 15;
  const levels = Array.from({ length: height }, () => Array(width).fill(null));
  const step = .24;
  const start = { x: 8.5, y: 12.18, angle: 0 };
  const wheel = { x: 4.45, y: 4.46 };
  const beacon = { x: 8.5, y: 2.60 };

  function tile(x, y, level, region = "Hall") {
    levels[y][x] = { elevation: level * step, region };
  }

  for (let y = 2; y <= 13; y++) {
    for (let x = 7; x <= 9; x++) {
      const elevation = Math.min(5, Math.max(0, 9 - y));
      tile(x, y, elevation, y <= 4 ? "Beacon chamber" : "Central spillway");
    }
  }
  for (let y = 11; y <= 13; y++) {
    for (let x = 5; x <= 11; x++) tile(x, y, 0, "Intake landing");
  }
  for (let y = 12; y <= 13; y++) {
    for (let x = 3; x <= 5; x++) tile(x, y, 0, "Amber stair");
    for (let x = 12; x <= 14; x++) tile(x, y, 0, "Blue gallery");
  }
  for (let y = 5; y <= 11; y++) tile(3, y, Math.min(5, 11 - y), "Amber stair");
  for (let y = 4; y <= 5; y++) {
    for (let x = 3; x <= 6; x++) tile(x, y, 5, "Wheel platform");
  }
  for (let y = 4; y <= 11; y++) {
    for (let x = 13; x <= 14; x++) tile(x, y, Math.min(5, Math.floor((13 - y) * .57)), "Blue gallery");
  }
  for (let y = 3; y <= 4; y++) {
    for (let x = 10; x <= 14; x++) tile(x, y, 5, "Blue gallery");
  }
  for (let y = 2; y <= 3; y++) {
    for (let x = 6; x <= 9; x++) tile(x, y, 5, "Beacon chamber");
  }

  const cell = (x, y) => levels[Math.floor(y)]?.[Math.floor(x)] ?? null;
  const gateTile = (x, y) => Math.floor(y) === 7 && Math.floor(x) >= 7 && Math.floor(x) <= 9;

  function canEnter(x, y, base, powered) {
    const next = cell(x, y);
    return next !== null && (powered || !gateTile(x, y)) && Math.abs(next.elevation - base) <= step + .01;
  }

  function interaction(x, y, powered) {
    if (!powered && Math.hypot(x - wheel.x, y - wheel.y) < 1.22) return "wheel";
    if (Math.hypot(x - beacon.x, y - beacon.y) < 1.22) return powered ? "beacon" : "unpowered";
    return null;
  }

  const model = { width, height, levels, cell, step, start, wheel, beacon, gateTile, canEnter, interaction };
  if (typeof module !== "undefined" && module.exports) module.exports = model;
  else globalThis.ReservoirLevel = model;
})();
