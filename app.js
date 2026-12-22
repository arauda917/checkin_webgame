(() => {
'use strict';

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const ANIMALS = ['🦊','🐼','🐨','🐸','🦉','🐙','🐧','🐯','🦁','🐮','🐷','🐵','🐰','🐻','🐹','🦄','🐢','🦔','🦦','🐥','🐳','🦒','🦋','🐝'];
const LEVEL_COLORS = ['#ef4444', '#f97316', '#facc15', '#84cc16', '#15803d'];
const LEVEL_TEXT = ['Fast leer 🪫', 'Eher müde', 'Geht so', 'Gut drauf', 'Voll geladen ⚡'];

/* ---------- Ton ---------- */
let audio = null, muted = store.get('muted', false);
function squeak(f0 = 600, f1 = 1100, dur = .12, vol = .05) {
  if (muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur + .05);
    o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + dur + .06);
  } catch {}
}
$('soundBtn').textContent = muted ? '🔇' : '🔊';
$('soundBtn').onclick = () => { muted = !muted; store.set('muted', muted); $('soundBtn').textContent = muted ? '🔇' : '🔊'; squeak(); };

/* ---------- Logo ---------- */
$('logo').innerHTML = [...'Check-In Arena'].map((c, i) =>
  `<span style="animation-delay:${i * 0.09}s;color:hsl(${(i * 28) % 360} 80% 60%)">${c === ' ' ? '&nbsp;' : c}</span>`).join('');

/* ---------- Zustand ---------- */
const arena = $('arena');
const players = [];
let nextId = 1, speaker = null, busy = false, started = false;

function addPlayer(name, guest) {
  name = name.trim().slice(0, 24);
  if (!name) return null;
  if (players.some(p => p.name.toLowerCase() === name.toLowerCase())) return null;
  const used = new Set(players.map(p => p.animal));
  const free = ANIMALS.filter(a => !used.has(a));
  const pool = free.length ? free : ANIMALS;
  const animal = pool[Math.floor(Math.random() * pool.length)];
  const W = arena.clientWidth || 600, H = arena.clientHeight || 400;
  const el = document.createElement('div');
  const hue = Math.floor(Math.random() * 360);
  el.className = 'bubble' + (guest ? ' guest' : '');
  el.style.setProperty('--h', hue);
  el.innerHTML = '<span class="emo"></span><span class="nm"></span><span class="badge"><i></i><i></i><i></i><i></i><i></i></span>';
  el.querySelector('.emo').textContent = animal;
  el.querySelector('.nm').textContent = name;
  const p = {
    id: nextId++, name, animal, guest, el, state: 'waiting', energy: null,
    x: W / 2 + (Math.random() - .5) * 160, y: H / 2 + (Math.random() - .5) * 120, vx: 0, vy: 0,
    r: 10, rt: 40, seed: Math.random() * 100,
    pop: { v: 0, vel: 0 }, wob: { v: 0, vel: 0 }, sx: { v: 1, vel: 0 }, sy: { v: 1, vel: 0 }
  };
  el.addEventListener('pointerdown', () => poke(p));
  arena.append(el);
  players.push(p);
  relayout(); renderPeople(); updateMain();
  squeak(500, 900);
  return p;
}

function poke(p) {
  p.vx += (Math.random() - .5) * 8; p.vy -= 5 + Math.random() * 3;
  p.wob.vel += .16;
  squeak(700 + Math.random() * 300, 1300 + Math.random() * 300);
}

function baseRadius() {
  const W = arena.clientWidth, H = arena.clientHeight, n = Math.max(players.length, 1);
  return clamp(Math.min(W, H * 1.3) / (Math.sqrt(n) * 3.6), 30, 74);
}
function relayout() {
  const b = baseRadius();
  players.forEach(p => { p.rt = p.state === 'speaking' ? b * 1.55 : b; });
}
addEventListener('resize', relayout);

/* ---------- Physik: weich abstoßend, elastisch ---------- */
const pointer = { x: 0, y: 0, active: false };
arena.addEventListener('pointermove', e => {
  const r = arena.getBoundingClientRect();
  pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.active = true;
});
arena.addEventListener('pointerleave', () => pointer.active = false);

function spring(s, target, k, c, dt) {
  s.vel += (-(s.v - target) * k - s.vel * c) * dt;
  s.v += s.vel * dt;
}

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 16.667, .2, 2.5); last = now;
  if (!$('stage').hidden) step(dt, now);
  requestAnimationFrame(frame);
}
function step(dt, now) {
  const fullW = arena.clientWidth, H = arena.clientHeight;
  const W = $('panel').classList.contains('open') && fullW > 700 ? fullW - 310 : fullW;
  const cx = W / 2, cy = H * .48;
  const gap = 30;
  for (const p of players) p.r += (p.rt - p.r) * Math.min(1, .14 * dt);

  for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) {
    const a = players[i], b = players[j];
    let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d < .01) { dx = Math.random() - .5; dy = Math.random() - .5; d = Math.hypot(dx, dy); }
    const nx = dx / d, ny = dy / d, min = a.r + b.r + gap, range = min * 1.35;
    if (d < range) {
      let f = (range - d) * .0045;
      if (d < min) {
        f += (min - d) * .02;
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rv < -.5 && !reduce) {
          const k = clamp(-rv * .012, 0, .08);
          a.wob.vel += k; b.wob.vel += k;
          if (rv < -2.2) squeak(900, 1500, .06, .018);
        }
      }
      a.vx -= nx * f * dt; a.vy -= ny * f * dt;
      b.vx += nx * f * dt; b.vy += ny * f * dt;
    }
  }

  for (const p of players) {
    const sp = p.state === 'speaking';
    const tx = cx, ty = sp ? H * .38 : cy, k = sp ? .004 : .0008;
    p.vx += (tx - p.x) * k * dt; p.vy += (ty - p.y) * k * dt;
    if (!reduce) {
      p.vx += Math.sin(now * .0008 + p.seed) * .004 * dt;
      p.vy += Math.cos(now * .0007 + p.seed * 1.7) * .004 * dt;
    }
    if (pointer.active) {
      const dx = p.x - pointer.x, dy = p.y - pointer.y, d = Math.hypot(dx, dy), R = p.r + 90;
      if (d < R && d > .1) { const f = (R - d) * .006; p.vx += dx / d * f * dt; p.vy += dy / d * f * dt; }
    }
    const m = 8;
    if (p.x < p.r + m) p.vx += (p.r + m - p.x) * .02 * dt;
    if (p.x > W - p.r - m) p.vx -= (p.x - (W - p.r - m)) * .02 * dt;
    if (p.y < p.r + m) p.vy += (p.r + m - p.y) * .02 * dt;
    if (p.y > H - p.r - 40) p.vy -= (p.y - (H - p.r - 40)) * .02 * dt;
    const damp = Math.pow(.93, dt);
    p.vx *= damp; p.vy *= damp;
    p.x += p.vx * dt; p.y += p.vy * dt;

    // Federn für Pop-in, Wackeln und Squash/Stretch
    spring(p.pop, 1, .12, .1, dt);
    spring(p.wob, 0, .16, .1, dt);
    const q = reduce ? 0 : 1;
    spring(p.sx, 1 + clamp(Math.abs(p.vx) * .035 - Math.abs(p.vy) * .02, -.2, .35) * q, .2, .16, dt);
    spring(p.sy, 1 + clamp(Math.abs(p.vy) * .035 - Math.abs(p.vx) * .02, -.2, .35) * q, .2, .16, dt);

    const w = p.wob.v * q, s = Math.max(0, p.pop.v);
    const sx = p.sx.v * (1 + w) * s, sy = p.sy.v * (1 - w * .8) * s;
    const rot = clamp(p.vx * .9, -10, 10) * q + w * 40;
    const el = p.el, d = p.r * 2;
    el.style.width = el.style.height = d + 'px';
    el.style.transform = `translate(${p.x - p.r}px,${p.y - p.r}px) rotate(${rot}deg) scale(${sx},${sy})`;
    el.querySelector('.emo').style.fontSize = p.r * 1.05 + 'px';
    el.querySelector('.nm').style.fontSize = clamp(p.r * .3, 12, 20) + 'px';
  }
}
requestAnimationFrame(frame);

/* ---------- Batterie ---------- */
function buildBattery(container, onPick) {
  const cells = container.querySelector('.cells'); cells.textContent = '';
  for (let l = 5; l >= 1; l--) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'cell'; b.dataset.l = l;
    b.setAttribute('role', 'radio'); b.setAttribute('aria-label', `${l} von 5: ${LEVEL_TEXT[l - 1]}`);
    if (onPick) {
      b.onclick = () => onPick(l);
      b.onmouseenter = () => paintBattery(container, l, true);
      b.onfocus = () => paintBattery(container, l, true);
    }
    cells.append(b);
  }
  if (onPick) cells.onmouseleave = () => paintBattery(container, 0);
}
function paintBattery(container, level, preview) {
  container.querySelectorAll('.cell').forEach(c => {
    const on = +c.dataset.l <= level;
    c.classList.toggle('on', on);
    c.style.setProperty('--c', LEVEL_COLORS[Math.max(level, 1) - 1]);
  });
  if (preview) $('levelText').textContent = LEVEL_TEXT[level - 1];
  else if (!level) $('levelText').textContent = 'Tippe auf die Batterie';
}
async function fillAnimated(container, level) {
  for (let l = 1; l <= level; l++) {
    paintBattery(container, l);
    const c = container.querySelector(`.cell[data-l="${l}"]`);
    c.classList.remove('pulse'); void c.offsetWidth; c.classList.add('pulse');
    squeak(400 + l * 120, 520 + l * 140, .08, .04);
    await sleep(110);
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

function setBadge(p) {
  const badge = p.el.querySelector('.badge');
  if (p.energy == null) { badge.classList.remove('show'); p.el.style.removeProperty('border-color'); return; }
  badge.querySelectorAll('i').forEach((i, idx) => { i.style.background = idx < p.energy ? LEVEL_COLORS[p.energy - 1] : ''; });
  badge.classList.remove('show'); void badge.offsetWidth; badge.classList.add('show');
  p.el.style.borderColor = LEVEL_COLORS[p.energy - 1];
}

/* ---------- Glücksrad ---------- */
const wheel = $('wheel'), wctx = wheel.getContext('2d');
let wheelList = [], rotation = 0;
function drawWheel() {
  const n = wheelList.length, W = wheel.width, R = W / 2 - 10, seg = 2 * Math.PI / n;
  wctx.clearRect(0, 0, W, W);
  wctx.save(); wctx.translate(W / 2, W / 2); wctx.rotate(rotation);
  wheelList.forEach((p, i) => {
    const hue = +p.el.style.getPropertyValue('--h');
    wctx.beginPath(); wctx.moveTo(0, 0); wctx.arc(0, 0, R, i * seg, (i + 1) * seg); wctx.closePath();
    wctx.fillStyle = `hsl(${hue} 85% 78%)`; wctx.fill();
    wctx.strokeStyle = '#fff'; wctx.lineWidth = 6; wctx.stroke();
    wctx.save(); wctx.rotate(i * seg + seg / 2);
    wctx.textAlign = 'right'; wctx.textBaseline = 'middle';
    wctx.font = '64px serif'; wctx.fillText(p.animal, R - 24, 0);
    wctx.fillStyle = '#2d2a45'; wctx.font = 'bold 40px ui-rounded, system-ui, sans-serif';
    const label = p.name.length > 9 ? p.name.slice(0, 8) + '…' : p.name;
    wctx.fillText(label, R - 110, 0);
    wctx.restore();
  });
  wctx.restore();
  wctx.beginPath(); wctx.arc(W / 2, W / 2, 44, 0, 7); wctx.fillStyle = '#fff'; wctx.fill();
  wctx.lineWidth = 8; wctx.strokeStyle = '#ff6b8b'; wctx.stroke();
}
function segAtPointer(n) {
  const seg = 2 * Math.PI / n;
  const a = ((-Math.PI / 2 - rotation) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  return Math.floor(a / seg);
}
function flapPointer() {
  if (reduce) return;
  $('pointer').animate(
    [{ transform: 'rotate(-26deg)' }, { transform: 'rotate(0)' }],
    { duration: 170, easing: 'cubic-bezier(.3,2,.5,1)' });
}
async function spinWheel(list) {
  wheelList = list; drawWheel();
  $('wheelOverlay').hidden = false;
  await sleep(500);
  const n = list.length, seg = 2 * Math.PI / n, win = Math.floor(Math.random() * n);
  const jitter = (Math.random() - .5) * seg * .6;
  const target = -Math.PI / 2 - (win * seg + seg / 2) + jitter;
  const start = rotation;
  let delta = (target - start) % (2 * Math.PI); if (delta < 0) delta += 2 * Math.PI;
  delta += 2 * Math.PI * (5 + Math.floor(Math.random() * 3));
  const dur = reduce ? 1 : 4300, t0 = performance.now();
  let lastSeg = segAtPointer(n);
  await new Promise(res => {
    (function f(now) {
      const t = Math.min(1, (now - t0) / dur);
      // leichtes Überschwingen am Ende: elastisch
      const e = 1 - Math.pow(1 - t, 4);
      rotation = start + delta * e;
      drawWheel();
      const s = segAtPointer(n);
      if (s !== lastSeg) { lastSeg = s; flapPointer(); squeak(900, 1200, .04, .025); }
      if (t < 1) requestAnimationFrame(f); else res();
    })(t0);
  });
  rotation %= 2 * Math.PI;
  squeak(500, 1500, .25, .07);
  await sleep(900);
  $('wheelOverlay').hidden = true;
  return list[win];
}

/* ---------- Ablauf ---------- */
function updateMain() {
  const b = $('mainBtn');
  const waiting = players.filter(p => p.state === 'waiting').length;
  if (speaker) b.textContent = 'Fertig – wer ist als Nächstes? 🎡';
  else if (!started) b.textContent = 'Los – wer fängt an? 🎡';
  else b.textContent = 'Auswertung 🎉';
  b.disabled = busy || (!speaker && !waiting && !started);
}

async function pickNext() {
  if (busy) return; busy = true; updateMain();
  squeak();
  if (speaker) { speaker.state = 'done'; speaker.el.classList.remove('speaking'); speaker.el.classList.add('done'); speaker = null; relayout(); }
  const cands = players.filter(p => p.state === 'waiting');
  if (!cands.length) { busy = false; started = true; updateMain(); return showSummary(); }
  started = true;
  const chosen = await spinWheel(cands);
  await beginTurn(chosen);
}

async function beginTurn(p) {
  speaker = p; p.state = 'speaking'; p.el.classList.add('speaking'); relayout();
  $('speakEmoji').textContent = p.animal;
  $('speakTitle').textContent = `${p.name}, du bist dran!`;
  buildBattery($('bigBattery'), async level => {
    if (!busy) return; busy = false;
    buildBattery($('bigBattery'), null);
    $('levelText').textContent = LEVEL_TEXT[level - 1];
    await fillAnimated($('bigBattery'), level);
    await sleep(700);
    $('speakOverlay').hidden = true;
    p.energy = level; setBadge(p); p.wob.vel += .2; squeak(700, 1600, .2, .06);
    updateMain();
  });
  paintBattery($('bigBattery'), 0);
  $('speakOverlay').hidden = false;
  busy = true; updateMain();
  squeak(600, 1400, .2);
}

$('rerollBtn').onclick = async () => {
  if (!speaker) return;
  const p = speaker; p.state = 'waiting'; p.el.classList.remove('speaking'); speaker = null; relayout();
  $('speakOverlay').hidden = true;
  const others = players.filter(q => q.state === 'waiting' && q !== p);
  const list = others.length ? others : [p];
  const chosen = await spinWheel(list);
  await beginTurn(chosen);
};

$('mainBtn').onclick = pickNext;

function showSummary() {
  const done = players.filter(p => p.energy != null);
  const avg = done.length ? done.reduce((s, p) => s + p.energy, 0) / done.length : 0;
  const lvl = clamp(Math.round(avg), 1, 5);
  buildBattery($('sumBattery'), null); paintBattery($('sumBattery'), lvl);
  $('sumText').textContent = `Ø ${avg.toFixed(1)} von 5 – ${LEVEL_TEXT[lvl - 1]}`;
  $('summaryOverlay').hidden = false;
  squeak(500, 1800, .3, .07);
}
$('closeSum').onclick = () => $('summaryOverlay').hidden = true;
$('againBtn').onclick = () => {
  players.forEach(p => { p.state = 'waiting'; p.energy = null; p.el.classList.remove('done', 'speaking'); setBadge(p); });
  speaker = null; started = false; busy = false; relayout(); updateMain();
  $('summaryOverlay').hidden = true;
};

/* ---------- Seitenfeld ---------- */
function renderPeople() {
  const ul = $('people'); ul.textContent = '';
  players.forEach(p => {
    const li = document.createElement('li');
    const em = document.createElement('span'); em.textContent = p.animal;
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = p.name + (p.guest ? ' (Gast)' : '');
    li.append(em, nm);
    if (p.guest) {
      const x = document.createElement('button');
      x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', p.name + ' entfernen');
      x.onclick = () => removePlayer(p);
      li.append(x);
    }
    ul.append(li);
  });
}
function removePlayer(p) {
  if (p === speaker) return;
  p.el.remove(); players.splice(players.indexOf(p), 1);
  relayout(); renderPeople(); updateMain();
}
const PANEL_AUTO_CLOSE_MS = 10000;
let panelTimer = null;
const panelOpen = () => $('panel').classList.contains('open');
function armPanelTimer() {
  clearTimeout(panelTimer);
  panelTimer = setTimeout(() => togglePanel(false), PANEL_AUTO_CLOSE_MS);
}
function togglePanel(open) {
  const panel = $('panel');
  const o = open ?? !panelOpen();
  clearTimeout(panelTimer);
  if (o === panelOpen()) { if (o) armPanelTimer(); return; }
  panel.classList.toggle('open', o);
  $('sideTab').setAttribute('aria-expanded', o);
  if (o) armPanelTimer();
  squeak(o ? 700 : 500, o ? 1100 : 400, .1);
}
$('sideTab').onclick = () => togglePanel();
$('panelClose').onclick = () => togglePanel(false);
// Klick auf die Arena schließt das Seitenfeld; Eingaben im Feld verlängern die 10 Sekunden
arena.addEventListener('pointerdown', () => { if (panelOpen()) togglePanel(false); });
['pointerdown', 'keydown', 'focusin'].forEach(ev =>
  $('panel').addEventListener(ev, () => { if (panelOpen()) armPanelTimer(); }));
$('addForm').onsubmit = e => {
  e.preventDefault();
  if (addPlayer($('addName').value, true)) $('addName').value = '';
  else $('addName').select();
};
$('demoBtn').onclick = () => ['Mia', 'Jonas', 'Lea', 'Tom', 'Sara'].forEach((n, i) => setTimeout(() => addPlayer(n, true), i * 160));

/* ---------- Login ---------- */
$('loginName').value = store.get('name', '');
$('loginForm').onsubmit = e => {
  e.preventDefault();
  const name = $('loginName').value.trim();
  if (!name) return;
  store.set('name', name);
  $('login').hidden = true; $('stage').hidden = false;
  addPlayer(name, false);
  updateMain();
  if (innerWidth > 900) togglePanel(true);
};
updateMain();
})();
