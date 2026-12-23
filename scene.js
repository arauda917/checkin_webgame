// Bühne: Landschaft, Licht, Figuren, Namensschilder, Mini-Batterien und Partikel.
window.CI = window.CI || {};
(() => {
'use strict';
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);
CI.LEVEL_COLORS = ['#d0584f', '#dd8a4b', '#e2bf52', '#8fae55', '#3f8654'];
const CONFETTI = ['#4a7c78', '#6479a6', '#df8a54', '#e2bf52', '#cf8490', '#86b574', '#8d7cab'];
const FONT = 'ui-rounded,"SF Pro Rounded","Nunito","Segoe UI",system-ui,sans-serif';
const LIGHT = { sky: ['#dfe9ea', '#f1efe4', '#f7ecd9'], sun: '255,244,214', hills: ['#cdddd6', '#b6cdc3', '#9cbab0', '#82a69c'], mote: '255,255,255', shadow: '45,70,72', pill: '#ffffff', ink: '#2f3a3d', cell: '#dcd8ce', star: 0 };
const NIGHT = { sky: ['#17212c', '#213240', '#2f4650'], sun: '214,226,240', hills: ['#2b414a', '#263a42', '#20323a', '#1a2a31'], mote: '190,215,225', shadow: '4,10,14', pill: '#2b383c', ink: '#eef1ef', cell: '#48575b', star: 90 };

CI.Scene = class {
  constructor(back, front, world, calm) {
    Object.assign(this, { back, front, world, calm, c: back.getContext('2d', { alpha: false }), f: front.getContext('2d'), parts: [], motes: [], t: 0, shake: 0, glow: 0, q: 1, slow: 0, px: 0, py: 0 });
    const mq = matchMedia('(prefers-color-scheme: dark)'); this.dark = mq.matches;
    mq.addEventListener && mq.addEventListener('change', e => { this.dark = e.matches; this.resize(); });
    for (let i = 0; i < 22; i++) this.motes.push({ x: Math.random(), y: Math.random(), r: rnd(3, 26), s: rnd(.004, .016), p: rnd(0, 9) });
    this.shadow = document.createElement('canvas'); this.shadow.width = this.shadow.height = 128;
    this.resize(); addEventListener('resize', () => this.resize());
  }
  get P() { return this.dark ? NIGHT : LIGHT; }
  resize() {
    const W = this.W = this.back.clientWidth || innerWidth, H = this.H = this.back.clientHeight || innerHeight, d = this.d = Math.min(devicePixelRatio || 1, 2) * this.q, P = this.P;
    for (const cv of [this.back, this.front]) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const s = this.shadow.getContext('2d'), sg = s.createRadialGradient(64, 64, 20, 64, 64, 64); s.clearRect(0, 0, 128, 128);
    sg.addColorStop(0, `rgba(${P.shadow},.42)`); sg.addColorStop(.6, `rgba(${P.shadow},.2)`); sg.addColorStop(1, `rgba(${P.shadow},0)`); s.fillStyle = sg; s.fillRect(0, 0, 128, 128);
    const bg = this.bg = document.createElement('canvas'); bg.width = Math.round(W * d); bg.height = Math.round(H * d);
    const c = bg.getContext('2d'); c.scale(d, d);
    let g = c.createLinearGradient(0, 0, 0, H); P.sky.forEach((k, i) => g.addColorStop(i / 2, k)); c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (let i = 0; i < P.star; i++) { c.fillStyle = `rgba(235,242,250,${rnd(.15, .7)})`; c.beginPath(); c.arc(Math.random() * W, Math.random() * H * .65, rnd(.5, 1.5), 0, TAU); c.fill(); }
    const sx = W * .76, sy = H * .24, m = Math.max(W, H);
    g = c.createRadialGradient(sx, sy, 0, sx, sy, m * .55); g.addColorStop(0, `rgba(${P.sun},${this.dark ? .3 : .95})`); g.addColorStop(.25, `rgba(${P.sun},${this.dark ? .1 : .5})`); g.addColorStop(1, `rgba(${P.sun},0)`);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = `rgba(${P.sun},${this.dark ? .85 : .9})`; c.beginPath(); c.arc(sx, sy, clamp(m * .035, 18, 46), 0, TAU); c.fill();
    this.hills = P.hills.map((col, i) => {
      const h = document.createElement('canvas'), ex = 60, hh = H * (.5 - i * .095); h.width = Math.round((W + ex * 2) * d * .5); h.height = Math.round(hh * d * .5);
      const k = h.getContext('2d'); k.scale(d * .5, d * .5); const y = x => hh * .3 + Math.sin(x / W * (3.2 + i * 1.3) + i * 2.1) * hh * .17 + Math.sin(x / W * (7 + i * 2) + i) * hh * .06;
      k.beginPath(); k.moveTo(0, hh); for (let x = 0; x <= W + ex * 2; x += 8) k.lineTo(x, y(x)); k.lineTo(W + ex * 2, hh); k.closePath();
      const lg = k.createLinearGradient(0, 0, 0, hh); lg.addColorStop(0, CI.tint(col, this.dark ? .06 : .16)); lg.addColorStop(1, col); k.fillStyle = lg; k.fill();
      return { cv: h, y: H - hh, w: W + ex * 2, h: hh, ex, k: (i + 1) * 5 };
    });
  }
  burst(x, y, n, o = {}) {
    if (this.calm) return;
    for (let i = 0; i < n; i++) {
      const a = o.up ? rnd(-Math.PI * .85, -Math.PI * .15) : rnd(0, TAU), s = rnd(.35, 1) * (o.speed || 420);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: rnd(3, 7) * (o.size || 1), a: rnd(0, TAU), va: rnd(-9, 9), l: 1, d: rnd(.5, 1) / (o.life || 1.3), k: o.kind || 'confetti', col: o.color || CONFETTI[i % CONFETTI.length], g: o.g ?? 760 });
    }
    if (this.parts.length > 420) this.parts.splice(0, this.parts.length - 420);
  }
  rain(n = 90) { if (this.calm) return; for (let i = 0; i < n; i++) this.parts.push({ x: rnd(0, this.W), y: rnd(-this.H * .7, -10), vx: rnd(-40, 40), vy: rnd(120, 260), r: rnd(4, 8), a: rnd(0, TAU), va: rnd(-6, 6), l: 1, d: .16, k: 'confetti', col: CONFETTI[i % CONFETTI.length], g: 40 }); }

  frame(dt) {
    // Auf langsamen Geräten die Auflösung einmalig senken statt zu ruckeln
    this.slow += ((dt > .03 ? 1 : 0) - this.slow) * .02; if (this.slow > .6 && this.q === 1) { this.q = .6; this.resize(); }
    this.t += dt; const { c, W, H, d, world, P } = this;
    const mx = world.pointer.on ? world.pointer.x / W - .5 : 0, my = world.pointer.on ? world.pointer.y / H - .5 : 0, e = 1 - Math.exp(-dt * 3);
    this.px += (mx - this.px) * e; this.py += (my - this.py) * e; this.shake = Math.max(0, this.shake - dt * 2.4);
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.bg, 0, 0);
    const q = this.calm ? 0 : this.shake * this.shake * 9; c.setTransform(d, 0, 0, d, d * Math.sin(this.t * 61) * q, d * Math.cos(this.t * 47) * q);
    for (const h of this.hills) c.drawImage(h.cv, -h.ex - this.px * h.k * 2, h.y + 6 - this.py * h.k + Math.sin(this.t * .4 + h.k) * 2, h.w, h.h + 12);
    for (const m of this.motes) {
      if (!this.calm) m.y -= m.s * dt; if (m.y < -.06) { m.y = 1.06; m.x = Math.random(); }
      c.fillStyle = `rgba(${P.mote},${this.dark ? .06 : .3})`; c.beginPath(); c.arc(m.x * W + Math.sin(this.t * .5 + m.p) * 16, m.y * H, m.r, 0, TAU); c.fill();
    }
    const lead = world.blobs.find(b => b.lead); this.glow += ((lead ? 1 : 0) - this.glow) * (1 - Math.exp(-dt * 4)); if (lead) this.gp = lead;
    if (this.glow > .02 && this.gp) this.rays(this.gp, this.glow);
    const order = [...world.blobs].sort((a, b) => (a.lead ? 1 : 0) - (b.lead ? 1 : 0) || (a.grab ? 1 : 0) - (b.grab ? 1 : 0) || a.y - b.y);
    for (const b of order) { const s = b.R * 2.75; c.globalAlpha = b.alpha; c.drawImage(this.shadow, b.x - s / 2, b.y - s / 2 + b.R * .3, s, s); }
    c.globalAlpha = 1;
    for (const b of order) world.drawBlob(c, b, dt);
    for (const b of order) if (b.name) this.battery(b, dt);
    for (const b of order) if (b.name) this.tag(b);
    this.particles(dt);
  }
  rays(b, k) {
    const c = this.c, R = Math.max(b.R, 20) * 3.1; c.save(); c.translate(b.x, b.y);
    const g = c.createRadialGradient(0, 0, b.R * .6, 0, 0, R); g.addColorStop(0, `rgba(255,246,214,${(this.dark ? .3 : .85) * k})`); g.addColorStop(1, 'rgba(255,246,214,0)');
    c.fillStyle = g; c.rotate(this.t * .18); c.beginPath();
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; c.moveTo(0, 0); c.arc(0, 0, R, a, a + TAU / 24); }
    c.fill(); c.globalAlpha = .55; c.beginPath(); c.arc(0, 0, R * .8, 0, TAU); c.fill(); c.restore();
  }
  tag(b) {
    const c = this.c, P = this.P, fs = clamp(b.R * .25, 12, 24) * clamp(b.R / b.Rt, .2, 1.1), x = b.x, y = b.y + Math.min(b.rad(Math.PI / 2), b.R * 1.15) * .93;
    c.save(); c.globalAlpha = Math.max(b.alpha, .6); c.translate(x, y); c.rotate(b.rot * .5); c.font = `800 ${fs}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(b.name).width + fs * 1.3, h = fs * 1.65;
    c.fillStyle = `rgba(${P.shadow},.22)`; c.beginPath(); c.roundRect(-w / 2, -h / 2 + 3, w, h, h / 2); c.fill();
    c.fillStyle = P.pill; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, h / 2); c.fill();
    if (b.guest) { c.setLineDash([4, 4]); c.lineWidth = 1.5; c.strokeStyle = '#8fa3a3'; c.stroke(); c.setLineDash([]); }
    c.fillStyle = P.ink; c.fillText(b.name, 0, fs * .05); c.restore();
  }
  // Mini-Batterie: federt beim Erscheinen auf
  battery(b, dt) {
    const c = this.c, P = this.P;
    const on = b.energy != null ? 1 : 0; b.bp = b.bp || 0; b.bv = b.bv || 0;
    for (let i = 0; i < 2; i++) { const h = dt / 2; b.bv += ((on - b.bp) * 190 - b.bv * 10) * h; b.bp += b.bv * h; }
    if (b.energy) b.lastEnergy = b.energy;
    if (b.bp < .03 || !b.lastEnergy) return;
    const a = -.62, r = b.rad(a) * .96, z = clamp(b.R / 62, .62, 1.7) * b.bp, col = CI.LEVEL_COLORS[b.lastEnergy - 1];
    c.save(); c.globalAlpha = b.alpha; c.translate(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r); c.rotate(b.flop * .8 + .1); c.scale(z, z);
    c.fillStyle = `rgba(${P.shadow},.25)`; c.beginPath(); c.roundRect(-24, -11, 48, 28, 9); c.fill();
    c.fillStyle = P.pill; c.strokeStyle = CI.tint(col, -.15); c.lineWidth = 3; c.beginPath(); c.roundRect(-24, -14, 48, 28, 9); c.fill(); c.stroke();
    c.fillStyle = CI.tint(col, -.15); c.beginPath(); c.roundRect(25.5, -5, 5, 10, 2); c.fill();
    for (let i = 0; i < 5; i++) { c.fillStyle = i < b.lastEnergy ? col : P.cell; c.beginPath(); c.roundRect(-19 + i * 7.8, -9, 6.2, 18, 2.6); c.fill(); }
    c.restore();
  }
  particles(dt) {
    const f = this.f, cv = this.front; if (!this.parts.length) { if (this.dirty) { f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, cv.width, cv.height); this.dirty = false; } return; }
    this.dirty = true; f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, cv.width, cv.height); f.setTransform(this.d, 0, 0, this.d, 0, 0);
    this.parts = this.parts.filter(p => (p.l -= p.d * dt) > 0 && p.y < this.H + 30);
    for (const p of this.parts) {
      const dr = Math.exp(-dt * (p.k === 'puff' ? 5 : 1.5)); p.vx *= dr; p.vy = p.vy * dr + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
      f.save(); f.translate(p.x, p.y); f.rotate(p.a); f.globalAlpha = Math.min(1, p.l * 2.5); f.fillStyle = p.col;
      if (p.k === 'puff') { f.globalAlpha *= .5; f.beginPath(); f.arc(0, 0, p.r * (1.9 - p.l), 0, TAU); f.fill(); }
      else if (p.k === 'star') { f.beginPath(); for (let i = 0; i < 10; i++) { const r = p.r * (i % 2 ? .5 : 1.25), a = i / 10 * TAU; f.lineTo(Math.cos(a) * r, Math.sin(a) * r); } f.closePath(); f.lineJoin = 'round'; f.fill(); }
      else { f.scale(1, Math.cos(p.a * 2.3)); f.beginPath(); f.roundRect(-p.r, -p.r * .6, p.r * 2, p.r * 1.2, p.r * .4); f.fill(); }
      f.restore();
    }
  }
};
})();
