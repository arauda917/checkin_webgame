(() => {
'use strict';

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

const WEATHER = [
  { e: '☀️', t: 'Sonnig – ich strahle!' },
  { e: '🌤️', t: 'Heiter – läuft ganz gut' },
  { e: '⛅', t: 'Wolkig – so la la' },
  { e: '🌧️', t: 'Regnerisch – etwas trüb' },
  { e: '⛈️', t: 'Gewitter – Vorsicht, geladen' },
  { e: '🌪️', t: 'Sturm – alles wirbelt' },
  { e: '🌈', t: 'Regenbogen – Hoffnung nach dem Regen' },
  { e: '🌫️', t: 'Nebel – noch nicht ganz wach' }
];

const CATEGORIES = {
  'Leicht': [
    'Welches Lied wäre heute dein Soundtrack?',
    'Kaffee, Tee oder etwas ganz anderes – was treibt dich an?',
    'Was war das Beste an deinem Wochenende / deinem gestrigen Abend?',
    'Welche App hast du heute zuerst geöffnet?',
    'Wenn dein Tag ein Filmgenre wäre – welches?',
    'Was hast du zuletzt gegessen, das du empfehlen würdest?',
    'Ein Wort, das deinen Morgen beschreibt?',
    'Welches Tier wärst du heute und warum?'
  ],
  'Persönlich': [
    'Worüber hast du dich in letzter Zeit richtig gefreut?',
    'Was gibt dir gerade Energie, was zieht sie?',
    'Wofür bist du heute dankbar?',
    'Was würdest du gern öfter tun?',
    'Welche kleine Sache hat dir diese Woche den Tag gerettet?',
    'Was hast du zuletzt Neues gelernt?',
    'Wie würde dich ein enger Freund heute beschreiben?',
    'Was brauchst du heute vom Team?'
  ],
  'Arbeit': [
    'Was ist heute dein wichtigstes Ziel?',
    'Woran hast du zuletzt Spaß gehabt im Job?',
    'Was blockiert dich gerade – und wie können wir helfen?',
    'Welchen Erfolg (auch winzig!) willst du feiern?',
    'Auf einer Skala 1–10: Wie voll ist dein Kalender heute?',
    'Welches Meeting-Format würdest du sofort abschaffen?',
    'Was würdest du dem Team gern danken?',
    'Welche Aufgabe schiebst du gerade vor dir her?'
  ],
  'Quatsch': [
    'Du darfst ein Superpower für einen Tag haben – welche?',
    'Welches Küchengerät bist du im Moment?',
    'Wenn du ein Emoji wärst: welches, und warum?',
    'Was würdest du auf eine einsame Insel mitnehmen (außer Handy)?',
    'Welcher Promi sollte dein Meeting moderieren?',
    'Pizza mit Ananas: Ja oder Nein – und wie laut ist deine Meinung?',
    'Welchen Titel hätte die Autobiografie deines Tages?',
    'Welches Fabelwesen wäre am besten im Homeoffice?'
  ]
};
CATEGORIES['Mix'] = Object.values(CATEGORIES).flat();

const TIMERS = [30, 60, 90, 0]; // 0 = ohne Timer
const COLORS = ['#7c4dff','#ff6b9d','#ffb347','#4fc3f7','#66bb6a','#ef5350','#ab47bc','#26a69a'];

const state = {
  players: [],            // {name, done, mood, energy}
  category: store.get('category', 'Mix'),
  seconds: store.get('seconds', 60),
  current: null,
  usedQuestions: new Set(),
  rotation: 0,
  spinning: false,
  timer: null, timeLeft: 0, timeTotal: 0
};
state.players = store.get('names', []).map(n => ({ name: n, done: false, mood: null, energy: 3 }));

function show(id) {
  ['setup', 'wheelScreen', 'turn', 'summary'].forEach(s => $(s).hidden = s !== id);
  $('restartBtn').hidden = id === 'setup';
}

/* ---------- Setup ---------- */
function renderChips() {
  const ul = $('chips'); ul.textContent = '';
  state.players.forEach((p, i) => {
    const li = document.createElement('li');
    li.append(p.name);
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = '×'; b.setAttribute('aria-label', p.name + ' entfernen');
    b.onclick = () => { state.players.splice(i, 1); persistNames(); renderChips(); };
    li.append(b); ul.append(li);
  });
  $('startBtn').disabled = state.players.length < 1;
}
function persistNames() { store.set('names', state.players.map(p => p.name)); }

function renderPills(containerId, items, selected, label, onPick) {
  const c = $(containerId); c.textContent = '';
  items.forEach(it => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label(it);
    b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', it === selected);
    b.onclick = () => { onPick(it); renderPills(containerId, items, it, label, onPick); };
    c.append(b);
  });
}

$('nameForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('nameInput').value.trim();
  if (!name) return;
  if (state.players.some(p => p.name.toLowerCase() === name.toLowerCase())) { $('nameInput').select(); return; }
  state.players.push({ name, done: false, mood: null, energy: 3 });
  $('nameInput').value = '';
  persistNames(); renderChips();
});

/* ---------- Wheel ---------- */
const wheel = $('wheel'), wctx = wheel.getContext('2d');

function remaining() { return state.players.filter(p => !p.done); }

function drawWheel() {
  const list = remaining(), n = list.length, W = wheel.width, R = W / 2 - 6;
  wctx.clearRect(0, 0, W, W);
  wctx.save();
  wctx.translate(W / 2, W / 2);
  wctx.rotate(state.rotation);
  const seg = 2 * Math.PI / n;
  list.forEach((p, i) => {
    wctx.beginPath(); wctx.moveTo(0, 0);
    wctx.arc(0, 0, R, i * seg, (i + 1) * seg); wctx.closePath();
    wctx.fillStyle = COLORS[i % COLORS.length]; wctx.fill();
    wctx.strokeStyle = '#fff'; wctx.lineWidth = 3; wctx.stroke();
    wctx.save();
    wctx.rotate(i * seg + seg / 2);
    wctx.fillStyle = '#fff'; wctx.textAlign = 'right'; wctx.textBaseline = 'middle';
    wctx.font = 'bold ' + Math.max(16, Math.min(28, 200 / Math.max(n, 4) + 12)) + 'px system-ui, sans-serif';
    wctx.shadowColor = 'rgba(0,0,0,.35)'; wctx.shadowBlur = 4;
    wctx.fillText(p.name.length > 14 ? p.name.slice(0, 13) + '…' : p.name, R - 18, 0);
    wctx.restore();
  });
  wctx.restore();
  wctx.beginPath(); wctx.arc(W / 2, W / 2, 26, 0, 7);
  wctx.fillStyle = '#fff'; wctx.fill();
}

function openWheel() {
  const list = remaining();
  if (!list.length) return showSummary();
  show('wheelScreen');
  const done = state.players.length - list.length;
  $('progress').textContent = `${done} von ${state.players.length} haben eingecheckt`;
  $('spinBtn').disabled = false;
  $('spinBtn').textContent = list.length === 1 ? 'Letzte Person aufdecken 🎯' : 'Drehen 🎲';
  drawWheel();
}

function spin() {
  if (state.spinning) return;
  const list = remaining(), n = list.length, seg = 2 * Math.PI / n;
  const winner = Math.floor(Math.random() * n);
  // Pointer sitzt oben (-90°). Segment-Mitte muss dort landen.
  const jitter = (Math.random() - .5) * seg * .7;
  const target = -Math.PI / 2 - (winner * seg + seg / 2) + jitter;
  const start = state.rotation;
  let delta = (target - start) % (2 * Math.PI);
  if (delta < 0) delta += 2 * Math.PI;
  delta += 2 * Math.PI * (5 + Math.floor(Math.random() * 3));
  const dur = 4200, t0 = performance.now();
  state.spinning = true; $('spinBtn').disabled = true;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  (function frame(now) {
    const t = reduce ? 1 : Math.min(1, (now - t0) / dur);
    const ease = 1 - Math.pow(1 - t, 4);
    state.rotation = start + delta * ease;
    drawWheel();
    if (t < 1) return requestAnimationFrame(frame);
    state.spinning = false;
    state.rotation = ((state.rotation % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    confetti(60);
    setTimeout(() => startTurn(list[winner]), 900);
  })(t0);
}

/* ---------- Turn ---------- */
function pickQuestion() {
  const pool = CATEGORIES[state.category];
  let fresh = pool.filter(q => !state.usedQuestions.has(q));
  if (!fresh.length) { state.usedQuestions.clear(); fresh = pool; }
  const q = fresh[Math.floor(Math.random() * fresh.length)];
  state.usedQuestions.add(q);
  return q;
}

function startTurn(p) {
  state.current = p;
  show('turn');
  $('turnName').textContent = p.name;
  $('question').textContent = pickQuestion();
  $('rerollBtn').disabled = false;
  $('energy').value = 3; updateEnergy();
  p.mood = null; $('weatherLabel').innerHTML = '&nbsp;';
  $('doneBtn').disabled = true;
  const w = $('weather'); w.textContent = '';
  WEATHER.forEach((x, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = x.e; b.title = x.t;
    b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false'); b.setAttribute('aria-label', x.t);
    b.onclick = () => {
      p.mood = i;
      [...w.children].forEach((c, j) => c.setAttribute('aria-checked', j === i));
      $('weatherLabel').textContent = x.t;
      $('doneBtn').disabled = false;
    };
    w.append(b);
  });
  resetTimer();
}

function updateEnergy() {
  const v = +$('energy').value;
  $('energyVal').textContent = v;
  $('energyIcon').textContent = ['🪫', '🪫', '🔋', '🔋', '⚡'][v - 1];
}

function fmt(s) { return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

function resetTimer() {
  clearInterval(state.timer); state.timer = null;
  state.timeTotal = state.timeLeft = state.seconds;
  $('timerBtn').textContent = '▶ Timer starten';
  $('timerBtn').hidden = !state.seconds;
  document.querySelector('.timer .bar').hidden = !state.seconds;
  renderTime();
}
function renderTime() {
  const t = $('timeText');
  t.textContent = state.seconds ? fmt(state.timeLeft) : '∞';
  t.classList.toggle('low', state.seconds && state.timeLeft <= 10 && state.timer !== null);
  $('bar').style.width = state.seconds ? (state.timeLeft / state.timeTotal * 100) + '%' : '100%';
}
function toggleTimer() {
  if (state.timer) {
    clearInterval(state.timer); state.timer = null;
    $('timerBtn').textContent = '▶ Weiter'; renderTime(); return;
  }
  if (state.timeLeft <= 0) state.timeLeft = state.timeTotal;
  $('timerBtn').textContent = '⏸ Pause';
  state.timer = setInterval(() => {
    state.timeLeft--;
    if (state.timeLeft <= 0) {
      clearInterval(state.timer); state.timer = null;
      $('timerBtn').textContent = '⏰ Zeit um!'; beep();
    }
    renderTime();
  }, 1000);
  renderTime();
}
function beep() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(), g = ac.createGain();
    o.connect(g); g.connect(ac.destination); o.frequency.value = 660; g.gain.value = .15;
    o.start(); o.stop(ac.currentTime + .35);
  } catch {}
}

function finishTurn() {
  clearInterval(state.timer); state.timer = null;
  const p = state.current;
  p.energy = +$('energy').value; p.done = true;
  confetti(40);
  openWheel();
}

/* ---------- Summary ---------- */
function showSummary() {
  show('summary');
  const ps = state.players, counts = WEATHER.map(() => 0);
  ps.forEach(p => { if (p.mood !== null) counts[p.mood]++; });
  const top = counts.indexOf(Math.max(...counts));
  $('forecast').textContent = WEATHER[top].e;
  const avg = ps.reduce((s, p) => s + p.energy, 0) / ps.length;
  $('forecastText').textContent = forecastText(top, avg);
  const bars = $('bars'); bars.textContent = '';
  const max = Math.max(...counts, 1);
  WEATHER.forEach((w, i) => {
    if (!counts[i]) return;
    const r = document.createElement('div'); r.className = 'barRow';
    r.innerHTML = `<span>${w.e}</span><div class="track"><div class="fill"></div></div><b>${counts[i]}</b>`;
    bars.append(r);
    requestAnimationFrame(() => requestAnimationFrame(() => r.querySelector('.fill').style.width = (counts[i] / max * 100) + '%'));
  });
  $('energyAvg').textContent = `Durchschnittliche Energie: ${avg.toFixed(1)} / 5`;
  const ro = $('roster'); ro.textContent = '';
  ps.forEach(p => { const li = document.createElement('li'); li.textContent = `${p.name} ${WEATHER[p.mood ?? 2].e}`; ro.append(li); });
  confetti(140);
}
function forecastText(top, avg) {
  const mood = [
    'Strahlender Sonnenschein – nutzt die Gunst der Stunde!',
    'Überwiegend heiter mit einzelnen Wolken.',
    'Wechselhaft bewölkt – Pausen einplanen.',
    'Leichter Regen – seid nett zueinander.',
    'Gewitterwarnung! Blitzableiter (und Kaffee) bereithalten.',
    'Sturmböen – haltet euch an der Agenda fest.',
    'Regenbogen in Sicht – nach dem Schauer wird’s gut.',
    'Nebelbänke – erst mal langsam starten.'
  ][top];
  const en = avg >= 4 ? 'Energie: Hochspannung ⚡' : avg >= 2.5 ? 'Energie: solide 🔋' : 'Energie: Sparmodus 🪫';
  return `${mood} ${en}`;
}
function copySummary() {
  const lines = ['Check-In Team-Wetter:', ...state.players.map(p => `${WEATHER[p.mood ?? 2].e} ${p.name} (Energie ${p.energy}/5)`), $('forecastText').textContent];
  const text = lines.join('\n');
  (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject())
    .then(() => flash('✔ Kopiert'), () => flash('Kopieren nicht möglich'));
}
function flash(t) { const b = $('copyBtn'); const o = '📋 Als Text kopieren'; b.textContent = t; setTimeout(() => b.textContent = o, 1500); }

/* ---------- Confetti ---------- */
const cv = $('confetti'), cx = cv.getContext('2d');
let parts = [], raf = null;
function sizeCv() { cv.width = innerWidth; cv.height = innerHeight; }
addEventListener('resize', sizeCv); sizeCv();
function confetti(n) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < n; i++) parts.push({
    x: cv.width / 2 + (Math.random() - .5) * 200, y: cv.height * .4,
    vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4,
    s: 5 + Math.random() * 6, c: COLORS[i % COLORS.length], r: Math.random() * 6, vr: (Math.random() - .5) * .4, life: 120 + Math.random() * 60
  });
  if (!raf) raf = requestAnimationFrame(tick);
}
function tick() {
  cx.clearRect(0, 0, cv.width, cv.height);
  parts = parts.filter(p => p.life-- > 0 && p.y < cv.height + 20);
  parts.forEach(p => {
    p.vy += .35; p.x += p.vx; p.y += p.vy; p.r += p.vr;
    cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r);
    cx.fillStyle = p.c; cx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); cx.restore();
  });
  raf = parts.length ? requestAnimationFrame(tick) : null;
}

/* ---------- Wiring ---------- */
function reset() {
  clearInterval(state.timer); state.timer = null;
  state.players.forEach(p => { p.done = false; p.mood = null; p.energy = 3; });
  state.usedQuestions.clear(); state.current = null;
  show('setup');
}
$('startBtn').onclick = () => {
  state.players.forEach(p => { p.done = false; p.mood = null; p.energy = 3; });
  openWheel();
};
$('spinBtn').onclick = spin;
$('rerollBtn').onclick = () => { $('question').textContent = pickQuestion(); $('rerollBtn').disabled = true; };
$('timerBtn').onclick = toggleTimer;
$('energy').oninput = updateEnergy;
$('doneBtn').onclick = finishTurn;
$('copyBtn').onclick = copySummary;
$('againBtn').onclick = reset;
$('restartBtn').onclick = () => { if (confirm('Check-In wirklich abbrechen?')) reset(); };

renderChips();
renderPills('categories', Object.keys(CATEGORIES), state.category, c => c, c => { state.category = c; store.set('category', c); });
renderPills('timers', TIMERS, state.seconds, s => s ? s + ' s' : 'Ohne Timer', s => { state.seconds = s; store.set('seconds', s); });
show('setup');
})();
