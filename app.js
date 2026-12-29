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

const LEVEL_COLORS = CI.LEVEL_COLORS;
const LEVEL_TEXT = ['Fast leer', 'Eher müde', 'Geht so', 'Gut drauf', 'Voll geladen'];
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

/* ---------- Ton ---------- */
const sound = CI.createSound(store.get('muted', false));
const play = (name, arg) => sound.play(name, arg);
['pointerdown', 'touchend', 'click', 'keydown'].forEach(ev => addEventListener(ev, () => sound.unlock(), { capture: true, passive: true }));
const paintSound = () => { $('soundBtn').classList.toggle('muted', sound.muted); $('soundBtn').setAttribute('aria-pressed', String(!sound.muted)); };
paintSound();
CI.sound = sound;

/* ---------- Musik ---------- */
let musicPref = store.get('music', null);          // null = noch nie angefasst
// Ohne eigene Wahl spielt sie nur bei der Person, die den Raum erstellt hat, damit nicht alle Geräte gleichzeitig dudeln
const musicOn = () => musicPref ?? !!isCreator();
function paintMusic() {
  const b = $('musicBtn'), audible = musicOn() && !sound.muted;
  b.hidden = !(sound.hasMusic && snap);
  b.classList.toggle('muted', !audible); b.setAttribute('aria-pressed', String(audible));
  b.title = audible ? 'Musik ausblenden' : 'Musik einblenden';
  sound.music(!!snap && musicOn());
}
sound.load().then(paintMusic);
$('musicBtn').onclick = () => {
  const turnOn = !(musicOn() && !sound.muted);
  if (turnOn && sound.muted) { sound.muted = false; store.set('muted', false); paintSound(); }
  musicPref = turnOn; store.set('music', turnOn); paintMusic();
};
$('soundBtn').onclick = () => { sound.muted = !sound.muted; store.set('muted', sound.muted); paintSound(); paintMusic(); play('poke'); };

/* ---------- Handy: kein versehentliches Zoomen oder Verrutschen ---------- */
// iOS ignoriert "user-scalable=no", deshalb werden Zoom-Gesten hier zusätzlich abgefangen.
document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener('dblclick', e => e.preventDefault());
// Nach dem Schließen der Tastatur die Seite wieder gerade rücken
document.addEventListener('focusout', () => setTimeout(() => { if (!/^INPUT$/.test(document.activeElement?.tagName || '')) scrollTo(0, 0); }, 80));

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
const players = [];            // Figuren auf der Bühne (pro Person ein Eintrag)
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
  paintMusic();
}

/* ---------- Bühne und Figuren ---------- */
const world = CI.world = new CI.World(); world.calm = reduce;
const cv = $('world'), scene = new CI.Scene(cv, $('fx'), world, reduce);
const portraits = new Set();   // zusätzliche Figuren in Karten
let decor = [], danceUntil = 0, nextBeat = 0;
world.onImpact = p => play('squish', p);       // auch sanfte Stöße sollen hörbar ploppen

function makeBubble(row) {
  const { l, r, t, b } = world.bounds;
  const p = world.add({
    id: row.id, name: row.name, key: row.animal, guest: row.user_id == null, state: 'waiting', energy: null,
    x: (l + r) / 2 + (Math.random() - .5) * 160, y: (t + b) / 2 + (Math.random() - .5) * 120
  });
  players.push(p);
  if (!firstSnapshot) { play('join'); scene.burst(p.x, p.y, 9, { kind: 'puff', color: CI.tint(CI.animalColor(row.animal), .3), g: 0, speed: 260, size: 2.4, life: .7 }); }
  return p;
}
function reconcile(list, hold) {
  const ids = new Set(list.map(r => r.id));
  for (let i = players.length - 1; i >= 0; i--) if (!ids.has(players[i].id)) {
    const p = players[i]; world.remove(p); players.splice(i, 1);
    play('leave'); scene.burst(p.x, p.y, 12, { kind: 'puff', color: CI.tint(CI.animalColor(p.key), .2), g: 0, speed: 300, size: 2.6, life: .7 });
  }
  for (const row of list) {
    let p = byId(row.id);
    if (!p) p = makeBubble(row);
    else if (!hold) applyRow(p, row);
    if (!p.initialized) { applyRow(p, row, true); p.initialized = true; }
  }
  relayout();
}
function applyRow(p, row, quiet) {
  p.state = row.state; p.lead = row.state === 'speaking';
  if (p.energy !== row.energy) {
    p.energy = p.mood = row.energy;
    if (row.energy != null && !quiet) {
      play('energy' + row.energy); p.hop(.35 + row.energy * .17);
      scene.burst(p.x, p.y - p.R * .5, 5 + row.energy * 5, { kind: row.energy > 3 ? 'star' : 'puff', color: LEVEL_COLORS[row.energy - 1], up: true, speed: 260 + row.energy * 70, g: row.energy > 3 ? 700 : 60 });
    }
  }
}
function applyOnline() {
  if (!snap) return;
  for (const row of snap.list) {
    const p = byId(row.id); if (!p) continue;
    const away = row.user_id != null && row.user_id !== myUid && online.size > 0 && !online.has(row.user_id);
    p.asleep = away || row.state === 'absent';
    p.alpha = p.asleep ? .55 : 1;
  }
}

// Figuren rund um eine Karte verteilen, damit sie nicht dahinter verschwinden
function ringLayout(list, card, top, bottom) {
  const W = scene.W, H = scene.H, cw = card.offsetWidth, ch = card.offsetHeight, r = card.getBoundingClientRect(), cy = r.top + r.height / 2;
  const x0 = (W - cw) / 2, x1 = (W + cw) / 2, y0 = cy - ch / 2, y1 = cy + ch / 2;
  const strips = [
    { x: 0, y: top, w: x0, h: bottom - top }, { x: x1, y: top, w: W - x1, h: bottom - top },
    { x: Math.max(x0, 0), y: top, w: cw, h: y0 - top }, { x: Math.max(x0, 0), y: y1, w: cw, h: bottom - y1 }
  ].filter(s => Math.min(s.w, s.h) > 58).filter((s, i, all) => Math.min(s.w, s.h) > .55 * Math.max(...all.map(k => Math.min(k.w, k.h))));
  if (!strips.length) return false;
  const area = strips.reduce((s, k) => s + k.w * k.h, 0), R0 = Math.sqrt(area / Math.max(list.length, 1) / 5.2);
  let i = 0;
  strips.forEach((s, k) => {
    const n = k === strips.length - 1 ? list.length - i : Math.min(list.length - i, Math.round(list.length * s.w * s.h / area));
    const R = clamp(Math.min(R0, Math.min(s.w, s.h) / 2.7), 20, 74), long = s.w > s.h, len = long ? s.w : s.h, thick = long ? s.h : s.w;
    const lanes = clamp(Math.ceil(n * R * 2.3 / len), 1, Math.max(1, Math.floor(thick / (R * 2.1)))), per = Math.ceil(n / lanes);
    for (let j = 0; j < n; j++, i++) {
      const lane = Math.floor(j / per), inLane = Math.min(per, n - lane * per), a = (j % per + .5) / inLane * len, c = (lane + .5) / lanes * thick;
      list[i].home = long ? { x: s.x + a, y: s.y + c } : { x: s.x + c, y: s.y + a }; list[i].Rt = R;
    }
  });
  return true;
}
function relayout() {
  const W = scene.W, H = scene.H, login = !$('login').hidden;
  const top = 62 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0);
  if (login) { world.bounds = { l: 6, t: 46, r: W - 6, b: H - 6 }; ringLayout(decor, $('loginForm'), top - 12, H - 10); return; }
  const panel = panelOpen() && W > 700 ? 306 : 0, dockTop = $('dock').getBoundingClientRect().top;
  const banner = $('turnBanner').hidden && W > 700 ? 0 : 46;      // am Handy liegt hier auch der Knopf "＋ Person"
  const B = world.bounds = { l: 8, t: top + banner, r: W - 8 - panel, b: Math.max(top + 160, Math.min(H - 24, dockTop - 24)) };
  const sum = $('summaryOverlay');
  if (!sum.hidden && ringLayout(players, sum.querySelector('.card'), top - 6, H - 26)) { world.bounds = { l: 6, t: top - 6, r: W - 6, b: H - 24 }; return; }
  const n = Math.max(players.length, 1), w = B.r - B.l, h = B.b - B.t, lead = players.some(p => p.lead);
  const base = clamp(Math.min(Math.sqrt(w * h * .5 / ((n + (lead ? 1.4 : 0)) * Math.PI)), Math.min(w, h) / 3.4), 20, 92);
  for (const p of players) { p.home = null; p.Rt = p.lead ? base * 1.5 : base; }
}

// Anfassen, ziehen, werfen, stupsen
let held = null;
const at = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
function moveTo(e) { const q = at(e); world.pointer.x = q.x; world.pointer.y = q.y; world.pointer.on = true; }
cv.addEventListener('pointerdown', e => {
  if (held) return;
  if (panelOpen()) togglePanel(false);
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  moveTo(e);
  const b = world.at(world.pointer.x, world.pointer.y); if (!b) return;
  held = { b, id: e.pointerId, t: performance.now(), x: e.clientX, y: e.clientY, far: false };
  b.grab = { x: world.pointer.x - b.x, y: world.pointer.y - b.y }; world.pointer.holding = true; cv.classList.add('hold');
  b.hit(b.grab.x, b.grab.y, 3.2);
  try { cv.setPointerCapture(e.pointerId); } catch {}
});
cv.addEventListener('pointermove', e => {
  if (held && e.pointerId !== held.id) return;
  moveTo(e);
  if (held && !held.far && Math.hypot(e.clientX - held.x, e.clientY - held.y) > 12) { held.far = true; play('grab'); }
});
function letGo(e) {
  if (held && e.pointerId === held.id) {
    const { b, far, t } = held; const g = b.grab; b.grab = null; world.pointer.holding = false; cv.classList.remove('hold'); held = null;
    if (far) { const s = Math.hypot(b.vx, b.vy); if (s > 220) play('fling', clamp(s / 1600, 0, 1)); }
    else if (performance.now() - t < 600) { b.hit(g.x, g.y, 5); b.hop(.8); b.surprise = 1; play('poke'); }
  }
  if (e.pointerType !== 'mouse') world.pointer.on = false;
}
cv.addEventListener('pointerup', letGo); cv.addEventListener('pointercancel', letGo);
cv.addEventListener('pointerleave', () => { if (!held) world.pointer.on = false; });

let last = performance.now(), layoutIn = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, .001, .05); last = now;
  if ((layoutIn -= dt) < 0) { layoutIn = .2; relayout(); }
  if (now < danceUntil && now > nextBeat) { nextBeat = now + 500; world.blobs.forEach((b, i) => { if (!b.asleep) setTimeout(() => b.hop(.4), i % 2 * 250); }); }
  world.focus = world.blobs.find(b => b.lead) || null;
  world.update(dt); scene.frame(dt);
  for (const p of portraits) p.frame(dt);
}
requestAnimationFrame(frame);
addEventListener('resize', relayout);

function showDecor() {
  const n = scene.W < 700 ? 6 : 8, keys = [...CI.animalKeys].sort(() => Math.random() - .5).slice(0, n);
  decor = keys.map(key => world.add({ key, x: Math.random() * scene.W, y: Math.random() * scene.H, mood: Math.random() < .5 ? 5 : 4 }));
  relayout(); decor.forEach(b => { b.x = b.home ? b.home.x : b.x; b.y = b.home ? b.home.y : b.y; });
}

/* ---------- Batterie ---------- */
function buildBattery(container, onPick) {
  const cells = container.querySelector('.cells'); cells.textContent = '';
  for (let l = 5; l >= 1; l--) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'cell'; b.dataset.l = l;
    b.setAttribute('aria-label', `${l} von 5: ${LEVEL_TEXT[l - 1]}`);
    if (onPick) {
      b.onclick = () => onPick(l);
      b.onpointerenter = e => { if (e.pointerType === 'mouse') { paintBattery(container, l, true); play('hover', l); } };
      b.onfocus = () => { if (b.matches(':focus-visible')) paintBattery(container, l, true); };
    } else {
      b.disabled = true;
    }
    cells.append(b);
  }
  cells.onpointerleave = onPick ? e => { if (e.pointerType === 'mouse') paintBattery(container, 0); } : null;
}
function paintBattery(container, level, preview) {
  container.querySelectorAll('.cell').forEach(c => {
    c.classList.toggle('on', +c.dataset.l <= level);
    c.style.setProperty('--c', LEVEL_COLORS[Math.max(level, 1) - 1]);
  });
  if (preview) { $('levelText').textContent = LEVEL_TEXT[level - 1]; if (hero) hero.b.mood = level; }
  else if (!level) { $('levelText').textContent = 'Tippe auf die Batterie'; if (hero) hero.b.mood = null; }
}
let hero = null;               // Figur in der Karte "Du bist dran"
async function fillAnimated(container, level) {
  for (let l = 1; l <= level; l++) {
    paintBattery(container, l);
    const c = container.querySelector(`.cell[data-l="${l}"]`);
    c.classList.remove('pulse'); void c.offsetWidth; c.classList.add('pulse');
    play('glug', l);
    if (hero) { hero.b.mood = l; hero.b.hit(0, 1, 1 + l * .5); }
    await sleep(150);
  }
}

/* ---------- Glücksrad (das Ergebnis kommt vom Server) ---------- */
const wheel = $('wheel'), wctx = wheel.getContext('2d');
const TAU = Math.PI * 2, INK = '#5c3a36', SEG = ['#ffe0b8', '#dfe0a0', '#fbc9bb', '#fbdc92', '#cfe0dc'];
let rotation = 0, disc = null, flap = 0, vflap = 0;
function buildDisc(list) {
  const n = list.length, W = wheel.width, R = W / 2 - 46, seg = TAU / n;
  disc = document.createElement('canvas'); disc.width = disc.height = W;
  const c = disc.getContext('2d'); c.translate(W / 2, W / 2);
  list.forEach((p, i) => {
    const col = SEG[i % SEG.length === 0 && i === n - 1 && n > 1 ? 2 : i % SEG.length];
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, i * seg, (i + 1) * seg); c.closePath(); c.fillStyle = col; c.fill();
    if (n > 1) { c.strokeStyle = INK; c.lineWidth = 7; c.lineJoin = 'round'; c.stroke(); }
    c.save(); c.rotate(i * seg + seg / 2);
    const size = clamp(2 * R * .76 * Math.sin(Math.min(seg, Math.PI * .5) / 2) * 1.5, 84, 270);
    c.save(); c.translate(R - size * .46, 0); c.rotate(Math.PI / 2); c.drawImage(CI.sticker(p.animal, Math.round(size)), -size / 2, -size / 2); c.restore();
    const fs = clamp(size * .26, 26, 46), room = R - size * .86 - 68;
    c.font = `700 ${fs * 1.12}px ${CI.FONT}`; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillStyle = INK;
    let t = p.name; for (let k = p.name.length - 1; k > 1 && c.measureText(t).width > room; k--) t = p.name.slice(0, k).trimEnd() + '…';
    c.fillText(t, R - size * .86, 0); c.restore();
  });
}
function drawWheel(now, win) {
  const c = wctx, W = wheel.width, R = W / 2 - 46;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, W); c.translate(W / 2, W / 2);
  // Rand mit Lämpchen
  c.fillStyle = '#fb9d55'; c.strokeStyle = INK; c.lineWidth = 8; c.beginPath(); c.arc(0, 0, W / 2 - 6, 0, TAU); c.fill(); c.stroke();
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * TAU, on = win ? Math.floor(now / 130) % 2 === i % 2 : (i + Math.floor(now / 90)) % 4 === 0;
    c.fillStyle = on ? '#fffaf0' : '#e07f3c'; c.beginPath(); c.arc(Math.cos(a) * (W / 2 - 27), Math.sin(a) * (W / 2 - 27), on ? 11 : 9, 0, TAU); c.fill();
  }
  c.save(); c.rotate(rotation); c.drawImage(disc, -W / 2, -W / 2); c.restore();
  c.strokeStyle = INK; c.lineWidth = 8; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.stroke();
  c.fillStyle = '#fffaf0'; c.lineWidth = 7; c.beginPath(); c.arc(0, 0, 56, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = '#f7c650'; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 24, 0, TAU); c.fill(); c.stroke();
}
function segAtPointer(n) {
  const seg = TAU / n, a = ((-Math.PI / 2 - rotation) % TAU + TAU) % TAU;
  return Math.floor(a / seg);
}
async function spinWheel(list, winnerId) {
  buildDisc(list); $('reveal').hidden = true; $('pointer').toggleAttribute('hidden', false); $('wheelTitle').textContent = 'Wer ist als Nächstes dran?';
  drawWheel(0); $('wheelOverlay').hidden = false; play('windup');
  const n = list.length, seg = TAU / n, win = Math.max(0, list.findIndex(p => p.id === winnerId));
  const jitter = (Math.random() - .5) * seg * .55;
  const target = -Math.PI / 2 - (win * seg + seg / 2) + jitter, start = rotation;
  let delta = (target - start) % TAU; if (delta < 0) delta += TAU;
  delta += TAU * (4 + Math.floor(Math.random() * 3));
  const back = reduce ? 0 : .22, dur = reduce ? 1 : 3900, settle = reduce ? 0 : 650, swing = Math.min(seg * .16, .09);
  await new Promise(res => {
    let t0 = null, prevT = 0, lastSeg = segAtPointer(n), lastRot = rotation;
    const finish = () => { rotation = (start + delta) % TAU; res(); };
    const guard = setTimeout(finish, dur + settle + 1500);      // falls der Tab im Hintergrund ist
    (function f(now) {
      if (t0 === null) { t0 = prevT = now; }
      const ms = now - t0, dt = Math.min(.04, (now - prevT) / 1000); prevT = now;
      if (ms < 420 && !reduce) rotation = start - back * Math.sin(ms / 420 * Math.PI / 2);   // ausholen
      else {
        const t = Math.min(1, (ms - (reduce ? 0 : 420)) / dur), q = 1 - Math.pow(1 - t, 3.6);
        rotation = start - back * (1 - q) + delta * q;
        const e = ms - 420 - dur; if (e > 0 && settle) rotation += swing * Math.sin(e / settle * Math.PI * 3) * Math.pow(1 - Math.min(1, e / settle), 2);
      }
      const speed = Math.abs(rotation - lastRot) / Math.max(dt, .001); lastRot = rotation;
      const s = segAtPointer(n); if (s !== lastSeg) { lastSeg = s; vflap -= 9 + Math.min(speed, 12); play('tick', clamp(speed / 14, 0, 1)); }
      vflap += (-flap * 420 - vflap * 13) * dt; flap = clamp(flap + vflap * dt, -.6, .35);
      $('pointer').style.transform = `rotate(${reduce ? 0 : flap}rad)`;
      drawWheel(now);
      if (ms < dur + settle + 420) requestAnimationFrame(f); else { clearTimeout(guard); finish(); }
    })(performance.now());
  });
  // Auflösung: Das Tier springt groß aus dem Rad
  const w = list[win]; play('winner'); drawWheel(0, true);
  $('pointer').toggleAttribute('hidden', true); $('wheelTitle').textContent = 'Und dran ist …'; $('revealName').textContent = w.name; $('reveal').hidden = false;
  const box = $('reveal').getBoundingClientRect(), wrap = $('reveal').offsetWidth;
  const star = new CI.Portrait($('revealCv'), Math.round(wrap * .62)); star.b.key = w.animal; star.b.mood = 5; portraits.add(star);
  setTimeout(() => star.b.hop(.9), 260); setTimeout(() => star.b.hop(.7), 900);
  scene.burst(box.left + box.width / 2, box.top + box.height / 2, 70, { speed: 900, life: 1.8 }); scene.shake = .7;
  await sleep(1900);
  portraits.delete(star); $('wheelOverlay').hidden = true; $('reveal').hidden = true;
}

/* ---------- Anzeige je nach Serverstand ---------- */
function renderDock() {
  const { room } = snap, sp = speakerRow();
  const b = $('mainBtn'), extra = $('dockExtra');
  extra.hidden = true; $('sideTab').hidden = room.status === 'finished';
  if (room.status === 'finished') {
    b.hidden = !summaryDismissed; b.textContent = 'Auswertung'; b.disabled = false;
    $('turnBanner').hidden = true; return;
  }
  b.hidden = false;
  if (!sp) {
    b.textContent = 'Los – wer fängt an?'; b.disabled = !snap.list.some(p => p.state === 'waiting');
    $('turnBanner').hidden = true;
  } else if (sp.energy != null) {
    b.textContent = 'Fertig – wer ist als Nächstes?'; b.disabled = false;
    $('turnBanner').hidden = true;
  } else {
    b.textContent = `Warte auf ${sp.name} …`; b.disabled = true;
    $('turnBanner').textContent = `${sp.name} ist dran`; $('turnBanner').hidden = false;
    extra.hidden = iControl(sp);                       // wer dran ist, hat Neu-Drehen in der eigenen Karte
  }
}

function closeSpeak() { $('speakOverlay').hidden = true; if (hero) { portraits.delete(hero); hero = null; } }
function renderSpeaker() {
  const { room } = snap, sp = speakerRow();
  const mine = room.status === 'running' && sp && sp.energy == null && iControl(sp);
  if (answering) return;
  if (!mine) { closeSpeak(); overlayFor = null; return; }
  if (overlayFor !== sp.id) {
    overlayFor = sp.id;
    if (hero) portraits.delete(hero);
    hero = new CI.Portrait($('speakCv'), 150); hero.b.key = sp.animal; portraits.add(hero);
    $('speakTitle').textContent = sp.user_id === myUid ? `${sp.name}, du bist dran!` : `${sp.name} ist dran (Gast)`;
    buildBattery($('bigBattery'), pickLevel);
    paintBattery($('bigBattery'), 0);
    play('myTurn'); setTimeout(() => hero && hero.b.hop(.7), 350);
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
  closeSpeak();
  await fetchAll();
}

function renderSummary(prev) {
  const { room, list } = snap;
  if (room.status !== 'finished') { summaryShown = false; summaryDismissed = false; $('summaryOverlay').hidden = true; danceUntil = 0; sound.stop('finale'); sound.duck(0); return; }
  if (summaryShown) return;
  summaryShown = true;
  const rated = list.filter(p => p.energy != null);
  const avg = rated.length ? rated.reduce((s, p) => s + p.energy, 0) / rated.length : 0;
  const lvl = clamp(Math.round(avg), 1, 5);
  buildBattery($('sumBattery'), null); paintBattery($('sumBattery'), lvl);
  $('sumText').textContent = rated.length ? `Ø ${avg.toFixed(1)} von 5 – ${LEVEL_TEXT[lvl - 1]}` : 'Niemand hat eine Energie angegeben.';
  $('againBtn').hidden = !isCreator();
  const show = () => {
    if (!snap || snap.room.status !== 'finished') return;
    $('summaryOverlay').hidden = false; relayout(); sound.duck(7); play('finale'); scene.rain(110);
    if (!reduce) { nextBeat = performance.now(); danceUntil = nextBeat + 4600; }
  };
  prev && prev.room.status === 'running' ? setTimeout(show, 2200) : show();   // Batterie des Letzten kurz sichtbar lassen
}

/* ---------- Aktionen ---------- */
async function act(fn) {
  try { await fn(); }
  catch (e) { const m = errText(e); if (m) toast(m); }
  await fetchAll();
}
$('mainBtn').onclick = () => {
  if (snap.room.status === 'finished') { $('summaryOverlay').hidden = false; play('click'); return; }
  play('click');
  act(() => rpc('pick_next', { p_code: code, p_expected_turn: snap.room.turn_no }));
};
const doReroll = () => act(async () => {
  closeSpeak(); overlayFor = null; play('wah');
  await rpc('reroll', { p_code: code, p_expected_turn: snap.room.turn_no });
});
$('rerollBtn').onclick = doReroll;
$('dockReroll').onclick = doReroll;
$('dockSkip').onclick = () => { play('wah'); return act(() => rpc('skip_current', { p_code: code, p_expected_turn: snap.room.turn_no })); };
$('closeSum').onclick = () => { sound.stop('finale'); sound.duck(0); play('click'); $('summaryOverlay').hidden = true; summaryDismissed = true; renderDock(); };
$('againBtn').onclick = () => act(async () => { await rpc('restart_room', { p_code: code }); $('summaryOverlay').hidden = true; });

/* ---------- Seitenfeld ---------- */
function canRemove(row) {
  if (row.id === snap.list.find(p => p.user_id === myUid)?.id) return false;     // sich selbst nicht
  if (row.state === 'speaking') return false;
  return isCreator() || row.added_by === myUid;
}
let peopleSig = '';
function renderPeople() {
  const sig = JSON.stringify(snap.list.map(r => [r.id, r.name, r.animal, canRemove(r)]));
  if (sig === peopleSig) return; peopleSig = sig;
  const ul = $('people'); ul.textContent = '';
  snap.list.forEach(row => {
    const li = document.createElement('li');
    const em = CI.sticker(row.animal, 80); em.setAttribute('aria-hidden', 'true');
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
  panel.inert = !o;
  $('sideTab').setAttribute('aria-expanded', o);
  if (o) armPanelTimer();
  play('slide', o ? 1 : 0); relayout();
}
$('sideTab').onclick = () => togglePanel();
$('panelClose').onclick = () => togglePanel(false);
['pointerdown', 'keydown', 'input', 'focusin'].forEach(ev =>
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
  document.activeElement?.blur?.();              // Handy-Tastatur schließen
  $('login').hidden = true; $('stage').hidden = false;
  decor.forEach(b => world.remove(b)); decor = [];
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
  updateLoginButton(); showDecor();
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
document.fonts?.load?.('700 20px "Baloo 2"');
boot();
})();
