(() => {
  "use strict";

  const level = ReservoirLevel;
  const view = document.querySelector("#view");
  const ctx = view.getContext("2d", { alpha: false });
  const { width, height } = view;
  const horizon = height * .46;
  const focal = width * .72;
  const near = .085;
  const eyeOffset = 1.46;
  const held = new Set();
  const faces = [];
  const gate = [];
  const objects = [];
  const floorColors = {
    "Intake landing": [61, 87, 85],
    "Central spillway": [55, 75, 76],
    "Beacon chamber": [74, 90, 77],
    "Amber stair": [104, 81, 53],
    "Wheel platform": [85, 78, 55],
    "Blue gallery": [48, 83, 96]
  };

  let player, eye, powered, completed, surveyOpen, began, previous, frame, drag, clock;
  const readout = document.querySelector("#location");
  const timer = document.querySelector("#timer");
  const objective = document.querySelector("#objective");
  const finish = document.querySelector("#finish");
  const result = document.querySelector("#result");
  const survey = document.querySelector("#survey");

  function surface(list, vertices, color) {
    list.push({ vertices, color });
  }

  function side(list, a, b, bottom, top, color) {
    surface(list, [[a[0], a[1], bottom], [b[0], b[1], bottom], [b[0], b[1], top], [a[0], a[1], top]], color);
  }

  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      const current = level.cell(x, y);
      if (!current) continue;
      const h = current.elevation;
      const floor = floorColors[current.region].map(value => value + ((x + y) % 2 ? 5 : 0));
      const corners = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
      surface(faces, corners.map(point => [...point, h]), floor);
      const neighbors = [[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]];
      corners.forEach((a, index) => {
        const b = corners[(index + 1) % 4];
        const neighbor = level.cell(...neighbors[index]);
        if (!neighbor) {
          const wall = index % 2 ? [45, 65, 65] : [56, 79, 76];
          side(faces, a, b, h, 2.88, wall);
          side(faces, a, b, 2.78, 2.89, [94, 122, 111]);
        } else if (neighbor.elevation < h) {
          side(faces, a, b, neighbor.elevation, h, floor.map(value => value - 16));
        }
      });
    }
  }

  for (let i = 0; i < 11; i++) {
    const x = 7.06 + i * .28;
    side(gate, [x, 7.2], [x + .055, 7.2], .48, 2.76, [148, 150, 125]);
  }
  side(gate, [7, 7.2], [10, 7.2], 2.62, 2.79, [119, 129, 109]);

  function object(x, y, h, type, text) {
    objects.push({ position: [x, y, h], type, text });
  }
  object(level.wheel.x, level.wheel.y, 2.05, "wheel");
  object(level.beacon.x, level.beacon.y, 2.74, "beacon");
  object(5.17, 12.24, 1.25, "west", "AMBER STAIR");
  object(11.8, 12.24, 1.25, "east", "BLUE GALLERY");
  object(3.5, 6.15, 2.16, "west", "WHEEL ↑");
  object(13.58, 6.1, 2.18, "east", "GALLERY ↑");
  object(6.22, 4.26, 2.03, "west", "WHEEL ←");

  function local(vertex, cosine, sine) {
    const [x, y, h] = vertex;
    const dx = x - player.x;
    const dy = y - player.y;
    return [dx * cosine + dy * sine, h - eye, dx * sine - dy * cosine];
  }

  function clipped(points) {
    const visible = [];
    for (let index = 0; index < points.length; index++) {
      const from = points[index];
      const to = points[(index + 1) % points.length];
      if (from[2] >= near) visible.push(from);
      if ((from[2] >= near) !== (to[2] >= near)) {
        const t = (near - from[2]) / (to[2] - from[2]);
        visible.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, near]);
      }
    }
    return visible;
  }

  function screen([x, y, depth]) {
    return [width / 2 + x * focal / depth, horizon - y * focal / depth];
  }

  function scene() {
    const cosine = Math.cos(player.angle);
    const sine = Math.sin(player.angle);
    const visible = [];
    function queueFace(face) {
      const points = face.vertices.map(vertex => local(vertex, cosine, sine));
      const polygon = clipped(points);
      if (polygon.length < 3) return;
      const pixels = polygon.map(screen);
      if (pixels.every(([x]) => x < 0) || pixels.every(([x]) => x > width) ||
          pixels.every(([, y]) => y < 0) || pixels.every(([, y]) => y > height)) return;
      const depth = points.reduce((total, point) => total + point[2], 0) / points.length;
      visible.push({ depth, pixels, color: face.color });
    }
    for (const face of faces) queueFace(face);
    if (!powered) for (const face of gate) queueFace(face);
    for (const thing of objects) {
      const coordinates = local(thing.position, cosine, sine);
      if (coordinates[2] <= .15) continue;
      const center = screen(coordinates);
      if (center[0] < -120 || center[0] > width + 120) continue;
      visible.push({ ...thing, center, depth: coordinates[2] });
    }
    return visible.sort((a, b) => b.depth - a.depth);
  }

  function drawFace(item) {
    const fog = Math.min(.69, Math.max(0, (item.depth - 1) / 25));
    const tint = item.color.map((value, index) => Math.round(value * (1 - fog) + [18, 30, 32][index] * fog));
    ctx.beginPath();
    item.pixels.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fillStyle = ctx.strokeStyle = "rgb(" + tint.join(",") + ")";
    ctx.fill();
    ctx.lineWidth = .65;
    ctx.stroke();
  }

  function drawObject(item) {
    const [x, y] = item.center;
    const size = Math.max(3, Math.min(160, .33 * focal / item.depth));
    ctx.save();
    ctx.translate(x, y);
    const color = item.type === "east" ? "#a2e8ef" : item.type === "beacon" && completed ? "#f9f8ce" : "#f2ba73";
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1.2, size * .12);
    if (item.type === "beacon") {
      const glow = ctx.createRadialGradient(0, 0, size * .12, 0, 0, size * 1.85);
      glow.addColorStop(0, completed ? "#f9f1a277" : "#ffc47077");
      glow.addColorStop(1, "#ffc47000");
      ctx.fillStyle = glow;
      ctx.fillRect(-size * 1.85, -size * 1.85, size * 3.7, size * 3.7);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.lineTo(size * .45, 0);
      ctx.lineTo(0, size);
      ctx.lineTo(-size * .45, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeRect(-size * .71, -size * 1.14, size * 1.42, size * 2.28);
    } else if (item.type === "wheel") {
      ctx.beginPath();
      ctx.arc(0, 0, size * .65, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 2 * i + (powered ? .4 : 0);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * size * .65, Math.sin(a) * size * .65);
        ctx.stroke();
      }
    } else if (size > 9) {
      ctx.font = "600 " + Math.round(Math.min(24, size * .47)) + "px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const w = ctx.measureText(item.text).width + 13;
      const h = Math.min(29, size * .75);
      ctx.fillStyle = "#101a1be8";
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = color;
      ctx.fillText(item.text, 0, 0);
    }
    ctx.restore();
  }

  function drawSurvey() {
    const unit = 8;
    const left = width - level.width * unit - 16;
    const top = 47;
    ctx.fillStyle = "#101b1cea";
    ctx.fillRect(left - 7, top - 7, level.width * unit + 14, level.height * unit + 14);
    level.levels.forEach((row, y) => row.forEach((tile, x) => {
      if (!tile) return;
      const color = floorColors[tile.region];
      ctx.fillStyle = !powered && level.gateTile(x, y) ? "#9a9972" : "rgb(" + color.join(",") + ")";
      ctx.fillRect(left + x * unit, top + y * unit, unit, unit);
    }));
    for (const marker of [level.wheel, level.beacon]) {
      ctx.fillStyle = "#f2ba73";
      ctx.fillRect(left + marker.x * unit - 2, top + marker.y * unit - 2, 4, 4);
    }
    const x = left + player.x * unit;
    const y = top + player.y * unit;
    ctx.fillStyle = "#f1f8ee";
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f1f8ee";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(player.angle) * 8, y - Math.cos(player.angle) * 8);
    ctx.stroke();
  }

  const background = ctx.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, "#172b30");
  background.addColorStop(.48, "#557879");
  background.addColorStop(.49, "#263c3b");
  background.addColorStop(1, "#152425");

  function draw() {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    for (const item of scene()) item.pixels ? drawFace(item) : drawObject(item);
    if (surveyOpen) drawSurvey();
  }

  function formatTime(ms) {
    const seconds = Math.floor(ms / 1000);
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }

  function hud() {
    readout.textContent = level.cell(player.x, player.y).region;
    const target = level.interaction(player.x, player.y, powered);
    let prompt = powered ? "Gate raised. Return to the beacon." : "Turn the amber wheel, then light the beacon.";
    if (target === "wheel") prompt = "E or Use · Turn the sluice wheel";
    if (target === "beacon") prompt = "E or Use · Light the beacon";
    if (target === "unpowered") prompt = "The beacon needs power from the amber wheel.";
    if (objective.textContent !== prompt) objective.textContent = prompt;
  }

  function occupy(x, y) {
    const base = level.cell(player.x, player.y).elevation;
    const radius = .17;
    return [-radius, radius].every(dx => [-radius, radius].every(dy =>
      level.canEnter(x + dx, y + dy, base, powered)));
  }

  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function tick(now) {
    frame = 0;
    const elapsed = Math.min(.035, previous ? (now - previous) / 1000 : .016);
    previous = now;
    if (!completed) {
      const turn = Number(held.has("ArrowRight")) - Number(held.has("ArrowLeft"));
      const walk = Number(held.has("KeyW") || held.has("ArrowUp")) - Number(held.has("KeyS") || held.has("ArrowDown"));
      const strafe = Number(held.has("KeyD")) - Number(held.has("KeyA"));
      if (walk || strafe || turn) {
        if (!began) startClock(now);
        player.angle += turn * elapsed * 2;
        const speed = elapsed * 2.65 / (Math.hypot(walk, strafe) || 1);
        const dx = (Math.sin(player.angle) * walk + Math.cos(player.angle) * strafe) * speed;
        const dy = (-Math.cos(player.angle) * walk + Math.sin(player.angle) * strafe) * speed;
        if (occupy(player.x + dx, player.y)) player.x += dx;
        if (occupy(player.x, player.y + dy)) player.y += dy;
      }
      const goal = level.cell(player.x, player.y).elevation + eyeOffset;
      eye += (goal - eye) * Math.min(1, elapsed * 12);
      if (held.size || Math.abs(goal - eye) > .006) requestDraw();
      else previous = 0;
      hud();
    }
    draw();
  }

  function startClock(now) {
    began = now;
    clearInterval(clock);
    clock = setInterval(() => { timer.textContent = formatTime(performance.now() - began); }, 1000);
  }

  function use() {
    if (completed) return;
    const target = level.interaction(player.x, player.y, powered);
    if (target === "wheel") powered = true;
    else if (target === "beacon") {
      completed = true;
      held.clear();
      clearInterval(clock);
      const time = began ? formatTime(performance.now() - began) : "0:00";
      timer.textContent = time;
      result.textContent = "Beacon relit in " + time + ".";
      finish.hidden = false;
      document.querySelector("#again").focus();
    }
    hud();
    requestDraw();
  }

  function reset() {
    player = { ...level.start };
    eye = level.cell(player.x, player.y).elevation + eyeOffset;
    powered = completed = false;
    finish.hidden = true;
    held.clear();
    clearInterval(clock);
    began = previous = 0;
    timer.textContent = "0:00";
    hud();
    requestDraw();
  }

  function toggleSurvey() {
    surveyOpen = !surveyOpen;
    survey.setAttribute("aria-pressed", String(surveyOpen));
    requestDraw();
  }

  const movement = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
  addEventListener("keydown", event => {
    if (movement.has(event.code) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      if (!completed) held.add(event.code);
      requestDraw();
    } else if (!event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (event.code === "KeyE") use();
      if (event.code === "KeyR") reset();
      if (event.code === "KeyM") toggleSurvey();
    }
  });
  addEventListener("keyup", event => { held.delete(event.code); });
  addEventListener("blur", () => { held.clear(); });
  view.addEventListener("pointerdown", event => {
    drag = event.clientX;
    view.setPointerCapture(event.pointerId);
  });
  view.addEventListener("pointermove", event => {
    if (drag === undefined || completed) return;
    player.angle += (event.clientX - drag) * .008;
    drag = event.clientX;
    requestDraw();
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
    view.addEventListener(event, () => { drag = undefined; });
  }
  for (const button of document.querySelectorAll("[data-hold]")) {
    button.addEventListener("pointerdown", event => {
      button.setPointerCapture(event.pointerId);
      if (!completed) held.add(button.dataset.hold);
      requestDraw();
    });
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
      button.addEventListener(event, () => { held.delete(button.dataset.hold); });
    }
  }
  document.querySelector("#reset").addEventListener("click", reset);
  document.querySelector("#again").addEventListener("click", () => {
    reset();
    document.querySelector("#reset").focus();
  });
  document.querySelector("#use").addEventListener("click", use);
  survey.addEventListener("click", toggleSurvey);
  reset();
})();
