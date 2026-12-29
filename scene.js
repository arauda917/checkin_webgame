// Bühne: Cremefarbener Grund mit Herbstblättern, Figuren, Namensschilder, Mini-Batterien und Partikel.
window.CI = window.CI || {};
(() => {
'use strict';
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);
CI.LEVEL_COLORS = ['#e0604a', '#f59350', '#f7c650', '#b7bf49', '#5f9147'];
CI.FONT = '"Baloo 2",ui-rounded,"SF Pro Rounded","Segoe UI",system-ui,sans-serif';
const CONFETTI = ['#fb9d55', '#f7c650', '#b7bf49', '#e0604a', '#f9b9ac', '#c4a3bd', '#8fb9c4'];
const LIGHT = { bg: '#fff4e1', ray: '#ffe4b5', disc: '#ffebc8', ink: '#5c3a36', pill: '#fffaf0', text: '#5c3a36', cell: '#ecdcc4', doodle: 1 };
const NIGHT = { bg: '#4b3835', ray: '#604840', disc: '#584239', ink: '#2b1b1a', pill: '#fff1dc', text: '#5c3a36', cell: '#dccbb2', doodle: .62 };

CI.Scene = class {
  constructor(back, front, world, calm) {
    Object.assign(this, { back, front, world, calm, c: back.getContext('2d', { alpha: false }), f: front.getContext('2d'), parts: [], doodles: [], t: 0, shake: 0, glow: 0, q: 1, slow: 0, px: 0, py: 0 });
    const mq = matchMedia('(prefers-color-scheme: dark)'); this.dark = mq.matches; CI.ink = this.P.ink;
    mq.addEventListener && mq.addEventListener('change', e => { this.dark = e.matches; CI.ink = this.P.ink; this.resize(); });
    this.resize(); addEventListener('resize', () => this.resize());
  }
  get P() { return this.dark ? NIGHT : LIGHT; }
  resize() {
    const W = this.W = this.back.clientWidth || innerWidth, H = this.H = this.back.clientHeight || innerHeight, d = this.d = Math.min(devicePixelRatio || 1, 2) * this.q;
    for (const cv of [this.back, this.front]) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    if (this.dw === W && Math.abs(this.dh - H) < 120) return;     // Adressleiste am Handy: Muster nicht neu würfeln
    this.dw = W; this.dh = H; this.doodles = [];
    const cell = W < 700 ? 118 : 165, nx = Math.ceil(W / cell), ny = Math.ceil(H / cell); let last = -1;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (j === 0 && i * W / nx < 250) continue;                  // Platz für den Titel
      let k; do k = Math.floor(Math.random() * CI.doodleCount); while (k === last); last = k;
      this.doodles.push({ k, x: (i + .5 + (j % 2 ? .25 : -.25) + rnd(-.16, .16)) * W / nx, y: (j + .5 + rnd(-.2, .2)) * H / ny, s: (W < 700 ? 15 : 21) * rnd(.85, 1.15), a: rnd(-.9, .9), p: rnd(0, 9), ox: 0, oy: 0, vx: 0, vy: 0 });
    }
  }
  burst(x, y, n, o = {}) {
    if (this.calm) return;
    for (let i = 0; i < n; i++) {
      const a = o.up ? rnd(-Math.PI * .85, -Math.PI * .15) : rnd(0, TAU), s = rnd(.35, 1) * (o.speed || 420);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: rnd(3, 7) * (o.size || 1), a: rnd(0, TAU), va: rnd(-9, 9), l: 1, d: rnd(.5, 1) / (o.life || 1.3), k: o.kind || (i % 3 ? 'confetti' : 'leaf'), n: i, col: o.color || CONFETTI[i % CONFETTI.length], g: o.g ?? 760 });
    }
    if (this.parts.length > 320) this.parts.splice(0, this.parts.length - 320);
  }
  rain(n = 90) { if (this.calm) return; for (let i = 0; i < n; i++) this.parts.push({ x: rnd(0, this.W), y: rnd(-this.H * .7, -10), vx: rnd(-40, 40), vy: rnd(120, 260), r: rnd(4, 8), a: rnd(0, TAU), va: rnd(-4, 4), l: 1, d: .16, k: i % 2 ? 'leaf' : 'confetti', n: i, col: CONFETTI[i % CONFETTI.length], g: 40 }); }

  frame(dt) {
    // Auf langsamen Geräten die Auflösung einmalig senken statt zu ruckeln
    this.slow += ((dt > .03 ? 1 : 0) - this.slow) * .02; if (this.slow > .6 && this.q === 1) { this.q = .7; this.resize(); }
    this.t += dt; const { c, W, H, d, world, P } = this;
    const mx = world.pointer.on ? world.pointer.x / W - .5 : 0, my = world.pointer.on ? world.pointer.y / H - .5 : 0, e = 1 - Math.exp(-dt * 3);
    this.px += (mx - this.px) * e; this.py += (my - this.py) * e; this.shake = Math.max(0, this.shake - dt * 2.4);
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = P.bg; c.fillRect(0, 0, this.back.width, this.back.height);
    const q = this.calm ? 0 : this.shake * this.shake * 9; c.setTransform(d, 0, 0, d, d * Math.sin(this.t * 61) * q, d * Math.cos(this.t * 47) * q);
    const lead = world.blobs.find(b => b.lead); this.glow += ((lead ? 1 : 0) - this.glow) * (1 - Math.exp(-dt * 5)); if (lead) this.gp = lead;
    if (this.glow > .02 && this.gp) this.rays(this.gp, this.glow);
    // Blätter weichen den Tieren aus und federn zurück
    c.globalAlpha = P.doodle;
    for (const o of this.doodles) {
      let ax = -o.ox * 22 - o.vx * 5, ay = -o.oy * 22 - o.vy * 5;
      for (const b of world.blobs) { const dx = o.x + o.ox - b.x, dy = o.y + o.oy - b.y, r = b.R * 1.35 + o.s, D = Math.hypot(dx, dy) || 1; if (D < r) { const k = (r - D) * 34 / D; ax += dx * k; ay += dy * k; } }
      o.vx += ax * dt; o.vy += ay * dt; o.ox = clamp(o.ox + o.vx * dt, -70, 70); o.oy = clamp(o.oy + o.vy * dt, -70, 70);
      const sway = this.calm ? 0 : Math.sin(this.t * .8 + o.p) * .16;
      CI.drawDoodle(c, o.k, o.x + o.ox - this.px * o.s, o.y + o.oy - this.py * o.s, o.s, o.a + sway + o.vx * .004);
    }
    c.globalAlpha = 1;
    const order = [...world.blobs].sort((a, b) => (a.lead ? 1 : 0) - (b.lead ? 1 : 0) || (a.grab ? 1 : 0) - (b.grab ? 1 : 0) || a.y - b.y);
    for (const b of order) if (!b.asleep) CI.drawWiggle(c, b);
    for (const b of order) world.drawBlob(c, b, dt);
    for (const b of order) if (b.name) this.battery(b, dt);
    for (const b of order) if (b.name) this.tag(b);
    this.particles(dt);
  }
  // Flacher Sonnenkranz hinter der Person, die dran ist
  rays(b, k) {
    const c = this.c, P = this.P, R = Math.max(b.R, 20) * 2.5 * k; c.save(); c.translate(b.x, b.y); c.rotate(this.calm ? 0 : this.t * .14);
    c.fillStyle = P.ray; c.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; c.moveTo(0, 0); c.lineTo(Math.cos(a) * R, Math.sin(a) * R); c.quadraticCurveTo(Math.cos(a + TAU / 56) * R * 1.09, Math.sin(a + TAU / 56) * R * 1.09, Math.cos(a + TAU / 28) * R, Math.sin(a + TAU / 28) * R); } c.fill();
    c.fillStyle = P.disc; c.beginPath(); c.arc(0, 0, R * .68, 0, TAU); c.fill(); c.restore();
  }
  tag(b) {
    const c = this.c, P = this.P, fs = clamp(b.R * .27, 13, 26) * clamp(b.R / b.Rt, .2, 1.1), x = b.x, y = b.y + b.rad(Math.PI / 2) + fs * .25;
    c.save(); c.globalAlpha = Math.max(b.alpha, .7); c.translate(x, y); c.rotate(b.rot * .5); c.font = `700 ${fs}px ${CI.FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(b.name).width + fs * 1.2, h = fs * 1.5;
    c.fillStyle = P.pill; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, h / 2); c.fill();
    c.lineWidth = 2.4; c.strokeStyle = P.ink; if (b.guest) c.setLineDash([5, 4.5]); c.stroke(); c.setLineDash([]);
    c.fillStyle = P.text; c.fillText(b.name, 0, fs * .09); c.restore();
  }
  // Mini-Batterie: federt beim Erscheinen auf
  battery(b, dt) {
    const c = this.c, P = this.P, on = b.energy != null ? 1 : 0; b.bp = b.bp || 0; b.bv = b.bv || 0;
    for (let i = 0; i < 2; i++) { const h = dt / 2; b.bv += ((on - b.bp) * 190 - b.bv * 10) * h; b.bp += b.bv * h; }
    if (b.energy) b.lastEnergy = b.energy;
    if (b.bp < .03 || !b.lastEnergy) return;
    const a = .42, r = b.rad(a) * .98, z = clamp(b.R / 66, .6, 1.6) * b.bp, col = CI.LEVEL_COLORS[b.lastEnergy - 1];
    c.save(); c.globalAlpha = b.alpha; c.translate(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r); c.rotate(b.flop * .8 - .12); c.scale(z, z);
    c.lineWidth = 2.8; c.strokeStyle = P.ink; c.lineJoin = 'round';
    c.fillStyle = col; c.beginPath(); c.roundRect(22, -5, 7, 10, 2.5); c.fill(); c.stroke();
    c.fillStyle = P.pill; c.beginPath(); c.roundRect(-24, -13, 48, 26, 8); c.fill(); c.stroke();
    for (let i = 0; i < 5; i++) { c.fillStyle = i < b.lastEnergy ? col : P.cell; c.beginPath(); c.roundRect(-19 + i * 7.8, -8.2, 6.4, 16.4, 2.4); c.fill(); }
    c.restore();
  }
  particles(dt) {
    const f = this.f, cv = this.front; if (!this.parts.length) { if (this.dirty) { f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, cv.width, cv.height); this.dirty = false; } return; }
    this.dirty = true; f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, cv.width, cv.height); f.setTransform(this.d, 0, 0, this.d, 0, 0);
    this.parts = this.parts.filter(p => (p.l -= p.d * dt) > 0 && p.y < this.H + 30);
    for (const p of this.parts) {
      const dr = Math.exp(-dt * (p.k === 'puff' ? 5 : 1.5)); p.vx *= dr; p.vy = p.vy * dr + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
      const z = Math.min(1, p.l * 4);
      if (p.k === 'leaf') { CI.drawDoodle(f, p.n % 6, p.x, p.y, p.r * 2 * z, p.a); continue; }
      f.save(); f.translate(p.x, p.y); f.rotate(p.a); f.scale(z, z); f.fillStyle = p.col; f.strokeStyle = this.P.ink; f.lineWidth = 1.8; f.lineJoin = 'round'; f.beginPath();
      if (p.k === 'puff') f.arc(0, 0, p.r * (1.5 - p.l * .6), 0, TAU);
      else if (p.k === 'star') { for (let i = 0; i < 10; i++) { const r = p.r * (i % 2 ? .75 : 1.6), a = i / 10 * TAU; f.lineTo(Math.cos(a) * r, Math.sin(a) * r); } f.closePath(); }
      else { f.scale(1, Math.max(.25, Math.abs(Math.cos(p.a * 1.7)))); f.arc(0, 0, p.r * .9, 0, TAU); }
      f.fill(); f.stroke(); f.restore();
    }
  }
};
})();
