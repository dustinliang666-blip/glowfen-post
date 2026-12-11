/* UI and input adapter for the M4-generated EchoCore. */
'use strict';

const {levels, trace, selfTest} = window.EchoCore;
window.echoGardenSelfTest = selfTest;
const canvas = document.querySelector('#garden');
const ctx = canvas.getContext('2d');
const mirrors = document.querySelector('#mirrors');
const levelButtons = document.querySelector('#levels');
const status = document.querySelector('#status');
const next = document.querySelector('#next');
const undo = document.querySelector('#undo');
const chapters = ['青苔门', '映月池', '金风廊'];
const accents = ['#86e0b7', '#8be5d3', '#f7d384'];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const cell = 72;
const origin = 54;
const wins = new Set();
let index = 0;
let orientation = [];
let history = [];
let result;
let animation;

const center = (x, y) => [origin + cell * (x + 0.5), origin + cell * (y + 0.5)];
const rounded = (x, y, w, h, r, color) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
};

function paint(now = 0) {
  const level = levels[index];
  const accent = accents[index];
  const mist = ctx.createRadialGradient(300, 210, 12, 270, 270, 375);
  mist.addColorStop(0, ['#325344', '#294e47', '#484938'][index]);
  mist.addColorStop(1, '#0b201b');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, 540, 540);
  rounded(43, 43, 454, 461, 21, '#081b15');
  rounded(47, 47, 446, 447, 16, '#76a589');
  rounded(50, 50, 440, 440, 14, '#15332a');
  for (let y = 0; y < level.h; y++) {
    for (let x = 0; x < level.w; x++) {
      const [cx, cy] = center(x, y);
      rounded(cx - 34, cy - 31, 68, 68, 9, '#0c241d');
      rounded(cx - 34, cy - 34, 68, 66, 9, (x + y + index) % 2 ? '#365647' : '#2b4b3e');
      ctx.strokeStyle = '#627b65';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 25, cy - 24); ctx.lineTo(cx - 17, cy - 24); ctx.lineTo(cx - 17, cy - 29);
      ctx.stroke();
    }
  }
  for (const [i, lamp] of level.lamps.entries()) {
    const [x, y] = center(lamp.x, lamp.y);
    const lit = result.lit.includes(i);
    if (lit) {
      const halo = ctx.createRadialGradient(x, y, 2, x, y, 42);
      halo.addColorStop(0, '#ffdd8ea0'); halo.addColorStop(1, '#ffdd8e00');
      ctx.fillStyle = halo; ctx.fillRect(x - 42, y - 42, 84, 84);
    }
    rounded(x - 12, y - 12, 24, 24, 6, lit ? '#fff1b4' : '#132d24');
    ctx.strokeStyle = lit ? '#ffe79c' : '#9ab8a4';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x - 14, y - 14, 28, 28, 7); ctx.stroke();
    ctx.strokeStyle = lit ? '#806534' : '#9ab8a4';
    ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y); ctx.moveTo(x, y - 5); ctx.lineTo(x, y + 5); ctx.stroke();
  }
  const [sx, sy] = center(level.source.x, level.source.y);
  rounded(sx - 42, sy - 12, 34, 24, 7, '#132a21');
  ctx.fillStyle = accent;
  ctx.beginPath(); ctx.moveTo(sx - 23, sy - 8); ctx.lineTo(sx - 11, sy); ctx.lineTo(sx - 23, sy + 8); ctx.fill();
  if (result.path.length) {
    ctx.save();
    ctx.beginPath(); ctx.rect(47, 47, 446, 446); ctx.clip();
    ctx.beginPath(); ctx.moveTo(sx - 12, sy);
    for (const point of result.path) ctx.lineTo(...center(point.x, point.y));
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = 10; ctx.strokeStyle = accent + '38'; ctx.stroke();
    ctx.shadowColor = accent; ctx.shadowBlur = 13;
    ctx.lineWidth = 3; ctx.strokeStyle = '#fff5c7'; ctx.stroke();
    ctx.shadowBlur = 0; ctx.setLineDash([6, 11]); ctx.lineDashOffset = -now / 42;
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#fffff2'; ctx.stroke();
    ctx.restore();
  }
  for (const [i, prism] of level.mirrors.entries()) {
    const [x, y] = center(prism.x, prism.y);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    rounded(-21, -19, 42, 42, 9, '#102720');
    rounded(-21, -21, 42, 41, 9, '#93bca2');
    rounded(-18, -18, 36, 35, 7, '#244c42');
    ctx.restore();
    const slash = orientation[i] === '/';
    ctx.strokeStyle = '#d6f3df'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 13, y + (slash ? 13 : -13)); ctx.lineTo(x + 13, y + (slash ? -13 : 13)); ctx.stroke();
  }
  ctx.strokeStyle = '#b7cf93';
  ctx.lineWidth = 1.5;
  for (const [x, y, dx, dy] of [[35, 35, 1, 1], [505, 35, -1, 1], [35, 505, 1, -1], [505, 505, -1, -1]]) {
    ctx.beginPath(); ctx.moveTo(x + 18 * dx, y); ctx.lineTo(x, y); ctx.lineTo(x, y + 18 * dy); ctx.stroke();
  }
}

function render() {
  result = trace(levels[index], orientation);
  if (result.won) wins.add(index);
  status.textContent = result.won
    ? (wins.size === levels.length ? '三座庭院全部点亮' : '本关全部点亮')
    : `已点亮 ${result.lit.length}／${levels[index].lamps.length} 盏`;
  next.hidden = !result.won;
  next.textContent = wins.size === levels.length ? '从第一关重玩' : '下一关';
  undo.disabled = history.length === 0;
  for (const [i, btn] of Array.from(mirrors.children).entries()) {
    const {x, y} = levels[index].mirrors[i];
    btn.ariaLabel = `转动第 ${y + 1} 行第 ${x + 1} 列棱镜，当前 ${orientation[i] === '/' ? '正斜杠' : '反斜杠'}`;
  }
  cancelAnimationFrame(animation);
  const started = performance.now();
  const redraw = (time) => {
    paint(time - started);
    if (!reducedMotion.matches && time - started < 900) animation = requestAnimationFrame(redraw);
  };
  redraw(started);
}

function loadLevel(i) {
  index = i;
  const level = levels[index];
  document.querySelector('#level-name').textContent = chapters[index];
  Array.from(levelButtons.children).forEach((btn, n) => btn.setAttribute('aria-current', String(n === index)));
  orientation = level.mirrors.map(prism => prism.initial);
  history = [];
  mirrors.replaceChildren(...level.mirrors.map((mirror, n) => {
    const button = document.createElement('button');
    button.className = 'mirror';
    button.type = 'button';
    const [cx, cy] = center(mirror.x, mirror.y);
    button.style.left = `${cx / 5.4}%`;
    button.style.top = `${cy / 5.4}%`;
    button.addEventListener('click', () => {
      history.push(orientation.slice());
      orientation[n] = orientation[n] === '/' ? '\\' : '/';
      render();
    });
    return button;
  }));
  render();
}

for (let i = 0; i < levels.length; i++) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = chapters[i];
  button.addEventListener('click', () => loadLevel(i));
  levelButtons.append(button);
}
undo.addEventListener('click', () => {
  if (history.length) {
    orientation = history.pop();
    render();
  }
});
document.querySelector('#reset').addEventListener('click', () => loadLevel(index));
next.addEventListener('click', () => {
  if (wins.size === levels.length) {
    wins.clear();
    loadLevel(0);
  } else {
    const remaining = levels.findIndex((_, i) => i > index && !wins.has(i));
    loadLevel(remaining < 0 ? levels.findIndex((_, i) => !wins.has(i)) : remaining);
  }
  mirrors.firstElementChild.focus();
});
loadLevel(0);
