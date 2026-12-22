(() => {
'use strict';

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = ms => new Promise(r => setTimeout(r, ms));

const LEVEL_COLORS = ['#d0584f', '#dd8a4b', '#e2bf52', '#8fae55', '#3f8654'];
const LEVEL_TEXT = ['Fast leer 🪫', 'Eher müde', 'Geht so', 'Gut drauf', 'Voll geladen ⚡'];
const ERRORS = {
  name_taken: 'Dieser Name ist in dem Raum schon vergeben.',
  invalid_name: 'Bitte einen Namen mit 1 bis 24 Zeichen eingeben.',
  room_not_found: 'Raum nicht gefunden oder abgelaufen.',
  room_finished: 'Dieser Check-in ist schon vorbei.',
  room_full: 'Der Raum ist voll (höchstens 24 Personen).',
  forbidden: 'Das darfst du hier nicht.',
  is_speaking: 'Wer gerade dran ist, kann nicht entfernt werden.',
  already_answered: 'Die Person hat ihre Energie schon angegeben.',
  not_your_turn: 'Du bist gerade nicht dran.',
  not_member: 'Du bist in diesem Raum nicht angemeldet.',
  stale_turn: null
};
const hueOf = id => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; };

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

let toastTimer = null;
function toast(msg) {
  if (!msg) return;
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 4200);
}

/* ---------- Logo ---------- */
$('logo').innerHTML = [...'Check-In by Andy R'].map((c, i) =>
  `<span style="animation-delay:${i * 0.09}s">${c === ' ' ? '&nbsp;' : c}</span>`).join('');

/* ---------- Backend (Supabase) ---------- */
const cfg = window.CHECKIN_CONFIG || {};
const configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
let sb = null, myUid = null;

async function initBackend() {
  sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true }
  });
  let { data: { session } } = await sb.auth.getSession();
  if (!session) {
    const { data, error } = await sb.auth.signInAnonymously();
    if (error) throw error;
    session = data.session;
  }
  myUid = session.user.id;
}
async function rpc(name, args) {
  const { data, error } = await sb.rpc(name, args);
  if (error) throw error;
  return data;
}
function errText(e) {
  const key = String(e && e.message || '').trim();
  if (key in ERRORS) return ERRORS[key];
  return 'Das hat nicht geklappt. Bitte versuch es noch einmal.';
}

/* ---------- Raum-Zustand ---------- */
const arena = $('arena');
const players = [];            // Bubbles samt Physik (pro Person ein Eintrag)
let code = null;               // Raumcode
let snap = null;               // letzter Serverstand { room, list }
let pending = null, locked = false, fetchSeq = 0, channel = null, online = new Set();
let answering = false, overlayFor = null, summaryShown = false, summaryDismissed = false, firstSnapshot = true;

const byId = id => players.find(p => p.id === id);
const speakerRow = () => snap && snap.room.current_id ? snap.list.find(p => p.id === snap.room.current_id) : null;
const iControl = row => row && (row.user_id === myUid || (row.user_id == null && row.added_by === myUid));
const isCreator = () => snap && snap.room.created_by === myUid;

async function fetchAll() {
  const seq = ++fetchSeq;
  const [r, p] = await Promise.all([
    sb.from('rooms').select('*').eq('id', code).maybeSingle(),
    sb.from('players').select('*').eq('room_id', code).neq('state', 'removed').order('joined_at')
  ]);
  if (seq !== fetchSeq) return;            // ein neuerer Abruf ist schon unterwegs
  if (r.error || p.error) return;
  if (!r.data) { toast(ERRORS.room_not_found); return; }
  await onData(r.data, p.data || []);
}
let refreshTimer = null;
function refreshSoon() { clearTimeout(refreshTimer); refreshTimer = setTimeout(fetchAll, 60); }

function subscribe() {
  channel = sb.channel('room:' + code, { config: { presence: { key: myUid } } })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'players', filter: `room_id=eq.${code}` }, refreshSoon)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${code}` }, refreshSoon)
    .on('presence', { event: 'sync' }, () => {
      online = new Set(Object.keys(channel.presenceState()));
      if (snap) applyOnline();
    })
    .subscribe(status => {
      if (status === 'SUBSCRIBED') { channel.track({ at: Date.now() }); fetchAll(); }
    });
  // Sicherheitsnetz, falls ein Live-Ereignis verloren geht
  setInterval(() => { if (!document.hidden && !locked) fetchAll(); }, 8000);
}

/* ---------- Neuer Serverstand ---------- */
async function onData(room, list) {
  if (locked) { pending = { room, list }; return; }
  const prev = snap;
  snap = { room, list };
  const turned = prev && room.turn_no > prev.room.turn_no;
  const winner = room.current_id ? list.find(p => p.id === room.current_id) : null;
  reconcile(list, true);
  if (turned && room.status === 'running' && winner && !firstSnapshot) {
    locked = true;
    const cands = list.filter(p => p.state === 'waiting' || p.id === winner.id).sort((a, b) => a.id < b.id ? -1 : 1);
    try { await spinWheel(cands, winner.id); } catch {}
    locked = false;
  }
  firstSnapshot = false;
  render(prev);
  if (pending) { const q = pending; pending = null; onData(q.room, q.list); }
}

function render(prev) {
  const { room, list } = snap;
  reconcile(list, false);
  applyOnline();
  renderPeople();
  renderDock();
  renderSpeaker();
  renderSummary(prev);
}

/* ---------- Bubbles ---------- */
function makeBubble(row) {
  const W = arena.clientWidth || 600, H = arena.clientHeight || 400;
  const el = document.createElement('div');
  el.className = 'bubble' + (row.user_id == null ? ' guest' : '');
  el.style.setProperty('--h', hueOf(row.id));
  el.innerHTML = '<span class="emo"></span><span class="nm"></span><span class="badge"><i></i><i></i><i></i><i></i><i></i></span>';
  el.querySelector('.emo').textContent = row.animal;
  el.querySelector('.nm').textContent = row.name;
  const p = {
    id: row.id, name: row.name, animal: row.animal, hue: hueOf(row.id), el, state: 'waiting', energy: null, shownEnergy: null,
    x: W / 2 + (Math.random() - .5) * 160, y: H / 2 + (Math.random() - .5) * 120, vx: 0, vy: 0,
    r: 10, rt: 40, seed: Math.random() * 100,
    pop: { v: 0, vel: 0 }, wob: { v: 0, vel: 0 }, sx: { v: 1, vel: 0 }, sy: { v: 1, vel: 0 }
  };
  el.addEventListener('pointerdown', () => poke(p));
  arena.append(el); players.push(p);
  squeak(500, 900, .1, .03);
  return p;
}
function reconcile(list, hold) {
  const ids = new Set(list.map(r => r.id));
  for (let i = players.length - 1; i >= 0; i--) if (!ids.has(players[i].id)) { players[i].el.remove(); players.splice(i, 1); }
  for (const row of list) {
    let p = byId(row.id);
    if (!p) p = makeBubble(row);
    else if (!hold) applyRow(p, row);
    if (!p.initialized) { applyRow(p, row); p.initialized = true; }
  }
  relayout();
}
function applyRow(p, row) {
  p.state = row.state; p.energy = row.energy;
  p.el.classList.toggle('speaking', row.state === 'speaking');
  p.el.classList.toggle('done', row.state === 'done');
  p.el.classList.toggle('absent', row.state === 'absent');
  if (p.shownEnergy !== row.energy) { p.shownEnergy = row.energy; setBadge(p); if (row.energy != null) p.wob.vel += .2; }
}
function applyOnline() {
  if (!snap) return;
  for (const row of snap.list) {
    const p = byId(row.id); if (!p) continue;
    const away = row.user_id != null && row.user_id !== myUid && online.size > 0 && !online.has(row.user_id);
    p.el.classList.toggle('away', away);
  }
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

function setBadge(p) {
  const badge = p.el.querySelector('.badge');
  if (p.energy == null) { badge.classList.remove('show'); p.el.style.removeProperty('border-color'); return; }
  badge.querySelectorAll('i').forEach((i, idx) => { i.style.background = idx < p.energy ? LEVEL_COLORS[p.energy - 1] : ''; });
  badge.classList.remove('show'); void badge.offsetWidth; badge.classList.add('show');
  p.el.style.borderColor = LEVEL_COLORS[p.energy - 1];
}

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
  const cx = W / 2, cy = H * .48, gap = 30;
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
  cells.onmouseleave = onPick ? () => paintBattery(container, 0) : null;
}
function paintBattery(container, level, preview) {
  container.querySelectorAll('.cell').forEach(c => {
    c.classList.toggle('on', +c.dataset.l <= level);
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

/* ---------- Glücksrad (das Ergebnis kommt vom Server) ---------- */
const wheel = $('wheel'), wctx = wheel.getContext('2d');
let wheelList = [], rotation = 0;
function drawWheel() {
  const n = wheelList.length, W = wheel.width, R = W / 2 - 10, seg = 2 * Math.PI / n;
  wctx.clearRect(0, 0, W, W);
  wctx.save(); wctx.translate(W / 2, W / 2); wctx.rotate(rotation);
  wheelList.forEach((p, i) => {
    wctx.beginPath(); wctx.moveTo(0, 0); wctx.arc(0, 0, R, i * seg, (i + 1) * seg); wctx.closePath();
    wctx.fillStyle = `hsl(${hueOf(p.id)} 40% 80%)`; wctx.fill();
    wctx.strokeStyle = '#fff'; wctx.lineWidth = 6; wctx.stroke();
    wctx.save(); wctx.rotate(i * seg + seg / 2);
    wctx.textAlign = 'right'; wctx.textBaseline = 'middle';
    wctx.font = '64px serif'; wctx.fillText(p.animal, R - 24, 0);
    wctx.fillStyle = '#2f3a3d'; wctx.font = 'bold 40px ui-rounded, system-ui, sans-serif';
    wctx.fillText(p.name.length > 9 ? p.name.slice(0, 8) + '…' : p.name, R - 110, 0);
    wctx.restore();
  });
  wctx.restore();
  wctx.beginPath(); wctx.arc(W / 2, W / 2, 44, 0, 7); wctx.fillStyle = '#fff'; wctx.fill();
  wctx.lineWidth = 8; wctx.strokeStyle = '#4a7c78'; wctx.stroke();
}
function segAtPointer(n) {
  const seg = 2 * Math.PI / n;
  const a = ((-Math.PI / 2 - rotation) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  return Math.floor(a / seg);
}
function flapPointer() {
  if (reduce) return;
  $('pointer').animate([{ transform: 'rotate(-26deg)' }, { transform: 'rotate(0)' }],
    { duration: 170, easing: 'cubic-bezier(.3,2,.5,1)' });
}
async function spinWheel(list, winnerId) {
  wheelList = list; drawWheel();
  $('wheelOverlay').hidden = false;
  await sleep(400);
  const n = list.length, seg = 2 * Math.PI / n;
  const win = Math.max(0, list.findIndex(p => p.id === winnerId));
  const jitter = (Math.random() - .5) * seg * .6;
  const target = -Math.PI / 2 - (win * seg + seg / 2) + jitter;
  const start = rotation;
  let delta = (target - start) % (2 * Math.PI); if (delta < 0) delta += 2 * Math.PI;
  delta += 2 * Math.PI * (4 + Math.floor(Math.random() * 3));
  const dur = reduce ? 1 : 3800, t0 = performance.now();
  let lastSeg = segAtPointer(n);
  await new Promise(res => {
    (function f(now) {
      const t = Math.min(1, (now - t0) / dur);
      rotation = start + delta * (1 - Math.pow(1 - t, 4));
      drawWheel();
      const s = segAtPointer(n);
      if (s !== lastSeg) { lastSeg = s; flapPointer(); squeak(900, 1200, .04, .025); }
      if (t < 1) requestAnimationFrame(f); else res();
    })(t0);
  });
  rotation %= 2 * Math.PI;
  squeak(500, 1500, .25, .07);
  await sleep(800);
  $('wheelOverlay').hidden = true;
}

/* ---------- Anzeige je nach Serverstand ---------- */
function renderDock() {
  const { room } = snap, sp = speakerRow();
  const b = $('mainBtn'), extra = $('dockExtra');
  extra.hidden = true;
  if (room.status === 'finished') {
    b.hidden = !summaryDismissed; b.textContent = 'Auswertung 🎉'; b.disabled = false;
    $('turnBanner').hidden = true; return;
  }
  b.hidden = false;
  if (!sp) {
    b.textContent = 'Los – wer fängt an? 🎡'; b.disabled = !snap.list.some(p => p.state === 'waiting');
    $('turnBanner').hidden = true;
  } else if (sp.energy != null) {
    b.textContent = 'Fertig – wer ist als Nächstes? 🎡'; b.disabled = false;
    $('turnBanner').hidden = true;
  } else {
    b.textContent = `Warte auf ${sp.name} …`; b.disabled = true;
    $('turnBanner').textContent = `${sp.animal} ${sp.name} ist dran`; $('turnBanner').hidden = false;
    extra.hidden = iControl(sp);                       // wer dran ist, hat Neu-Drehen in der eigenen Karte
  }
}

function renderSpeaker() {
  const { room } = snap, sp = speakerRow();
  const mine = room.status === 'running' && sp && sp.energy == null && iControl(sp);
  if (answering) return;
  if (!mine) { $('speakOverlay').hidden = true; overlayFor = null; return; }
  if (overlayFor !== sp.id) {
    overlayFor = sp.id;
    $('speakEmoji').textContent = sp.animal;
    $('speakTitle').textContent = sp.user_id === myUid ? `${sp.name}, du bist dran!` : `${sp.name} ist dran (Gast)`;
    buildBattery($('bigBattery'), pickLevel);
    paintBattery($('bigBattery'), 0);
    squeak(600, 1400, .2);
  }
  $('speakOverlay').hidden = false;
}
async function pickLevel(level) {
  const sp = speakerRow(); if (!sp || answering) return;
  answering = true;
  buildBattery($('bigBattery'), null);
  $('levelText').textContent = LEVEL_TEXT[level - 1];
  try {
    await Promise.all([fillAnimated($('bigBattery'), level), rpc('set_energy', { p_id: sp.id, p_level: level })]);
    await sleep(600);
  } catch (e) {
    toast(errText(e));
    overlayFor = null;
  }
  answering = false;
  $('speakOverlay').hidden = true;
  await fetchAll();
}

function renderSummary(prev) {
  const { room, list } = snap;
  if (room.status !== 'finished') { summaryShown = false; summaryDismissed = false; $('summaryOverlay').hidden = true; return; }
  if (summaryShown) return;
  summaryShown = true;
  const rated = list.filter(p => p.energy != null);
  const avg = rated.length ? rated.reduce((s, p) => s + p.energy, 0) / rated.length : 0;
  const lvl = clamp(Math.round(avg), 1, 5);
  buildBattery($('sumBattery'), null); paintBattery($('sumBattery'), lvl);
  $('sumText').textContent = rated.length ? `Ø ${avg.toFixed(1)} von 5 – ${LEVEL_TEXT[lvl - 1]}` : 'Niemand hat eine Energie angegeben.';
  $('againBtn').hidden = !isCreator();
  const show = () => { if (snap && snap.room.status === 'finished') { $('summaryOverlay').hidden = false; squeak(500, 1800, .3, .07); } };
  prev && prev.room.status === 'running' ? setTimeout(show, 1400) : show();   // Batterie des Letzten kurz sichtbar lassen
}

/* ---------- Aktionen ---------- */
async function act(fn) {
  try { await fn(); }
  catch (e) { const m = errText(e); if (m) toast(m); }
  await fetchAll();
}
$('mainBtn').onclick = () => {
  if (snap.room.status === 'finished') { $('summaryOverlay').hidden = false; return; }
  squeak();
  act(() => rpc('pick_next', { p_code: code, p_expected_turn: snap.room.turn_no }));
};
const doReroll = () => act(async () => {
  $('speakOverlay').hidden = true; overlayFor = null;
  await rpc('reroll', { p_code: code, p_expected_turn: snap.room.turn_no });
});
$('rerollBtn').onclick = doReroll;
$('dockReroll').onclick = doReroll;
$('dockSkip').onclick = () => act(() => rpc('skip_current', { p_code: code, p_expected_turn: snap.room.turn_no }));
$('closeSum').onclick = () => { $('summaryOverlay').hidden = true; summaryDismissed = true; renderDock(); };
$('againBtn').onclick = () => act(async () => { await rpc('restart_room', { p_code: code }); $('summaryOverlay').hidden = true; });

/* ---------- Seitenfeld ---------- */
function canRemove(row) {
  if (row.id === snap.list.find(p => p.user_id === myUid)?.id) return false;     // sich selbst nicht
  if (row.state === 'speaking') return false;
  return isCreator() || row.added_by === myUid;
}
function renderPeople() {
  const ul = $('people'); ul.textContent = '';
  snap.list.forEach(row => {
    const li = document.createElement('li');
    const em = document.createElement('span'); em.textContent = row.animal;
    const nm = document.createElement('span'); nm.className = 'nm';
    nm.textContent = row.name + (row.user_id == null ? ' (Gast)' : row.user_id === myUid ? ' (du)' : '');
    li.append(em, nm);
    if (canRemove(row)) {
      const x = document.createElement('button');
      x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', row.name + ' entfernen');
      x.onclick = () => act(() => rpc('remove_player', { p_id: row.id }));
      li.append(x);
    }
    ul.append(li);
  });
}
const PANEL_AUTO_CLOSE_MS = 10000;
let panelTimer = null;
const panelOpen = () => $('panel').classList.contains('open');
function armPanelTimer() { clearTimeout(panelTimer); panelTimer = setTimeout(() => togglePanel(false), PANEL_AUTO_CLOSE_MS); }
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
arena.addEventListener('pointerdown', () => { if (panelOpen()) togglePanel(false); });
['pointerdown', 'keydown', 'focusin'].forEach(ev =>
  $('panel').addEventListener(ev, () => { if (panelOpen()) armPanelTimer(); }));

$('addForm').onsubmit = e => {
  e.preventDefault();
  const name = $('addName').value;
  if (!name.trim()) return;
  act(async () => { await rpc('add_guest', { p_code: code, p_name: name }); $('addName').value = ''; });
};
$('demoBtn').onclick = () => act(async () => {
  for (const n of ['Mia', 'Jonas', 'Lea', 'Tom', 'Sara']) {
    try { await rpc('add_guest', { p_code: code, p_name: n }); } catch {}
  }
});

/* ---------- Einstieg ---------- */
const urlCode = () => (new URLSearchParams(location.search).get('room') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

function updateLoginButton() {
  $('loginBtn').textContent = $('loginRoom').value.trim() ? 'Beitreten' : 'Neuen Raum starten';
}
$('loginRoom').oninput = updateLoginButton;

async function enter(name, roomCode) {
  const c = roomCode ? roomCode : await rpc('create_room', { p_name: name });
  if (roomCode) await rpc('join_room', { p_code: roomCode, p_name: name });
  store.set('name', name);
  code = c;
  history.replaceState(null, '', '?room=' + code);
  $('login').hidden = true; $('stage').hidden = false;
  $('roomCode').textContent = code; $('shareBtn').hidden = false;
  subscribe();
  await fetchAll();
  if (innerWidth > 900) togglePanel(true);
}

$('loginForm').onsubmit = async e => {
  e.preventDefault();
  const name = $('loginName').value.trim();
  const roomCode = $('loginRoom').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!name) return;
  $('loginBtn').disabled = true; $('loginMsg').textContent = '';
  try { await enter(name, roomCode); }
  catch (err) { $('loginMsg').textContent = errText(err); $('loginBtn').disabled = false; }
};

$('shareBtn').onclick = async () => {
  const link = location.origin + location.pathname + '?room=' + code;
  try { await navigator.clipboard.writeText(link); toast('Einladungslink kopiert'); }
  catch { toast('Link zum Teilen: ' + link); }
};

async function boot() {
  $('loginName').value = store.get('name', '');
  $('loginRoom').value = urlCode();
  updateLoginButton();
  if (!configured) {
    $('loginBtn').disabled = true;
    $('loginMsg').textContent = 'Supabase ist noch nicht verbunden. Trage URL und Schlüssel in config.js ein.';
    return;
  }
  $('loginBtn').disabled = true; $('loginMsg').textContent = 'Verbinde …';
  try { await initBackend(); }
  catch { $('loginMsg').textContent = 'Anmeldung fehlgeschlagen. Sind anonyme Anmeldungen in Supabase aktiviert?'; return; }
  $('loginBtn').disabled = false; $('loginMsg').textContent = '';
  // Wer mit gespeichertem Namen einen Raumlink öffnet oder neu lädt, steigt direkt wieder ein.
  const name = $('loginName').value.trim(), rc = urlCode();
  if (name && rc) {
    $('loginBtn').disabled = true;
    try { await enter(name, rc); }
    catch (err) { $('loginMsg').textContent = errText(err); $('loginBtn').disabled = false; }
  }
}
boot();
})();
