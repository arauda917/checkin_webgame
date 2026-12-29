// Weichkörper-Physik: Jede Figur hat eine elastische Haut aus 36 Punkten.
// Berühren sich zwei Figuren, plattet die Haut an der Kontaktfläche ab und wölbt sich woanders aus.
window.CI = window.CI || {};
(() => {
'use strict';
const N = 36, TAU = Math.PI * 2, STEP = 1 / 120;
const CT = new Float64Array(N), ST = new Float64Array(N);
for (let i = 0; i < N; i++) { CT[i] = Math.cos(i / N * TAU); ST[i] = Math.sin(i / N * TAU); }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

class Blob {
  constructor(o) {
    Object.assign(this, { x: 0, y: 0, vx: 0, vy: 0, R: 4, vR: 0, Rt: 60, key: '🦊', home: null, mood: null, asleep: false, alpha: 1 }, o);
    this.u = new Float64Array(N); this.v = new Float64Array(N); this.lim = new Float64Array(N); this.r = new Float64Array(N).fill(this.R);
    this.rot = 0; this.vrot = 0; this.flop = 0; this.vflop = 0; this.fx = 0; this.fy = 0; this.vfx = 0; this.vfy = 0;
    this.ax = 0; this.ay = 0; this.press = 0; this.grab = null; this.blinkAt = 1 + Math.random() * 4; this.seed = Math.random() * 100; this.surprise = 0;
    this.ox = 0; this.oy = 0; this.m = [1, 0, 0, 1]; this.look = { x: 0, y: 0 };
    this.path = this.path.bind(this); this.rad = this.rad.bind(this);
  }
  rad(th) { let k = (th / TAU % 1 + 1) % 1 * N; const i = Math.floor(k); k -= i; return this.r[i % N] * (1 - k) + this.r[(i + 1) % N] * k; }
  get rest() { return CI.shapeOf(this.key); }                         // Ruheform des Tiers
  ext(nx, ny) { let k = (Math.atan2(ny, nx) / TAU + 1) % 1 * N; const i = Math.floor(k), s = this.rest; k -= i; return this.R * (s[i % N] * (1 - k) + s[(i + 1) % N] * k); }
  path(c) { c.beginPath(); this.trace(c); }
  trace(c) {
    const r = this.r;
    for (let i = 0; i <= N; i++) {
      const a = i % N, b = (i + 1) % N, x = CT[a] * r[a], y = ST[a] * r[a], mx = (x + CT[b] * r[b]) / 2, my = (y + ST[b] * r[b]) / 2;
      i ? c.quadraticCurveTo(x, y, mx, my) : c.moveTo(mx, my);
    }
    c.closePath();
  }
  // Stupser: Delle an der Trefferstelle, Welle läuft um den Körper
  hit(dx, dy, power) {
    const a = Math.atan2(dy, dx), nx = Math.cos(a), ny = Math.sin(a);
    for (let i = 0; i < N; i++) { const c = CT[i] * nx + ST[i] * ny; this.v[i] += -power * this.R * Math.exp((c - 1) * 7) + power * this.R * .22; }
    this.vflop += (Math.random() - .5) * power * 1.6;
  }
  hop(p = 1) { this.vy -= 300 * p; for (let i = 0; i < N; i++) this.v[i] += p * this.R * 3.2 * (ST[i] * ST[i] - .5); this.vflop += (Math.random() - .5) * 5 * p; }
}

class World {
  constructor() { this.blobs = []; this.bounds = { l: 0, t: 0, r: 400, b: 400 }; this.pointer = { x: -999, y: -999, on: false }; this.onImpact = null; this.calm = false; this.acc = 0; this.t = 0; this.touching = new Set(); this.focus = null; }
  add(o) { const b = new Blob(o); this.blobs.push(b); return b; }
  remove(b) { const i = this.blobs.indexOf(b); if (i >= 0) this.blobs.splice(i, 1); }
  at(x, y) { for (let i = this.blobs.length - 1; i >= 0; i--) { const b = this.blobs[i], dx = x - b.x, dy = y - b.y; if (Math.hypot(dx, dy) < b.rad(Math.atan2(dy, dx)) * 1.08) return b; } return null; }
  update(dt) { this.acc = Math.min(this.acc + dt, .06); while (this.acc >= STEP) { this.step(STEP); this.acc -= STEP; } }

  step(h) {
    const B = this.blobs, W = this.bounds, cx = (W.l + W.r) / 2, cy = (W.t + W.b) / 2, w = Math.max(W.r - W.l, 50), ht = Math.max(W.b - W.t, 50);
    this.t += h;
    // Anziehung zur Mitte, in der engeren Richtung stärker, damit die Gruppe den Platz ausfüllt
    const kx = 2.6 * clamp(ht / w, .4, 1.5), ky = 2.6 * clamp(w / ht, .4, 1.5);
    for (const b of B) {
      b.lim.fill(1e9); b.sq = 0; b.gx = 0; b.gy = 0;
      const ph = b.seed + this.t;
      if (b.home) { b.ax = (b.home.x - b.x) * 32; b.ay = (b.home.y - b.y) * 32; }
      else if (b.lead) { b.ax = (cx - b.x) * 9; b.ay = (cy - b.y) * 9; }
      else { b.ax = (cx - b.x) * kx; b.ay = (cy - b.y) * ky; }
      if (!this.calm) { b.ax += Math.sin(ph * .9) * 26; b.ay += Math.cos(ph * .7 + 2) * 26; }
      if (b.grab) { const d = 170; b.ax += clamp((this.pointer.x - b.grab.x - b.x) * d, -16000, 16000); b.ay += clamp((this.pointer.y - b.grab.y - b.y) * d, -16000, 16000); }
    }
    const seen = new Set();
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d > (a.R + b.R) * 1.65) continue;
      if (d < 1) { dx = Math.cos(a.seed); dy = Math.sin(a.seed); d = 1; }
      const nx = dx / d, ny = dy / d, ea = a.ext(nx, ny), sum = ea + b.ext(-nx, -ny), reach = sum * 1.3;
      if (d > reach) continue;
      const ma = a.R * a.R, mb = b.R * b.R, wa = 2 * mb / (ma + mb), wb = 2 * ma / (ma + mb);
      const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      // weiches Kissen schon vor der Berührung, dann zunehmend fester Gegendruck
      const near = (reach - d) / (reach - sum + sum * .3), over = sum - d;
      let f = 70 * near * near;
      if (over > 0) f += 34 * over * (1 + Math.pow(over / (sum * .16), 2)) - rv * 7;
      else f -= rv * 1.2 * near;
      f = Math.max(f, 0);
      a.ax -= nx * f * wa; a.ay -= ny * f * wa; b.ax += nx * f * wb; b.ay += ny * f * wb;
      const ha = d * ea / sum, hb = d - ha; this.limit(a, nx, ny, ha); this.limit(b, -nx, -ny, hb);
      if (over > 0) {
        a.sq += over / sum; b.sq += over / sum;
        const key = a.seed + '|' + b.seed; seen.add(key);
        if (!this.touching.has(key) && rv < -40) {
          const p = clamp(-rv / 520, 0, 1); a.vflop += (Math.random() - .5) * 9 * p; b.vflop += (Math.random() - .5) * 9 * p;
          if (this.onImpact) this.onImpact(p, a.x + nx * ha, a.y + ny * ha);
        }
      }
    }
    this.touching = seen;

    for (const b of B) {
      // Wände drücken genauso platt wie Nachbarn
      for (const [nx, ny, d] of [[-1, 0, b.x - W.l], [1, 0, W.r - b.x], [0, -1, b.y - W.t], [0, 1, W.b - b.y]]) if (d < b.ext(nx, ny)) {
        const o = b.ext(nx, ny) - d; b.ax -= nx * (90 * o + (b.vx * nx + b.vy * ny > 0 ? 9 * (b.vx * nx + b.vy * ny) : 0)); b.ay -= ny * (90 * o + (b.vx * nx + b.vy * ny > 0 ? 9 * (b.vx * nx + b.vy * ny) : 0));
        this.limit(b, nx, ny, Math.max(d, b.R * .45)); b.sq += o / b.R * .6;
      }
      // Der Mauszeiger ist ein weicher Finger: er drückt eine Delle und schiebt sanft
      const P = this.pointer;
      if (P.on && !b.grab && !P.holding) {
        const dx = P.x - b.x, dy = P.y - b.y, d = Math.hypot(dx, dy) || 1, tip = 16, o = b.R + tip - d;
        if (o > 0) { const q = Math.min(o, b.R * .5); b.ax -= dx / d * q * 16; b.ay -= dy / d * q * 16; b.gx = dx / d; b.gy = dy / d; b.dent = q * .62; } else b.dent = 0;
      } else b.dent = 0;

      const drag = b.grab ? 13 : 2.3;
      b.ax -= b.vx * drag; b.ay -= b.vy * drag;
      b.vx += b.ax * h; b.vy += b.ay * h;
      const sp0 = Math.hypot(b.vx, b.vy); if (sp0 > 2600) { b.vx *= 2600 / sp0; b.vy *= 2600 / sp0; }
      b.x += b.vx * h; b.y += b.vy * h;
      b.vR += ((b.Rt - b.R) * 95 - b.vR * (this.calm ? 19 : 9.5)) * h; b.R = Math.max(2, b.R + b.vR * h);
      b.press += (Math.min(b.sq, 1) - b.press) * h * 9;

      // Haut
      const R = b.R, S = b.rest, u = b.u, v = b.v, sp = Math.min(Math.hypot(b.vx, b.vy) / 2400, .24) * (this.calm ? .3 : 1), va = Math.atan2(b.vy, b.vx), c2 = Math.cos(2 * va), s2 = Math.sin(2 * va);
      let mean = 0; for (let i = 0; i < N; i++) mean += u[i]; mean /= N;
      let pull = 0, px = 0, py = 0;
      if (b.grab) { const dx = P.x - b.x, dy = P.y - b.y, d = Math.hypot(dx, dy); if (d > 1) { pull = clamp(d / R - .3, 0, 1) * .34; px = dx / d; py = dy / d; } }
      const ks = 240, cs = this.calm ? 22 : 5.2, kt = 760, iner = .55, breathe = this.calm ? 0 : Math.sin(this.t * 1.9 + b.seed) * .014 * R;
      let pu = u[N - 1]; const first = u[0];
      for (let i = 0; i < N; i++) {
        const cur = u[i], nx = i < N - 1 ? u[i + 1] : first;
        let tgt = R * sp * ((CT[i] * CT[i] - ST[i] * ST[i]) * c2 + 2 * CT[i] * ST[i] * s2) + breathe * (ST[i] * ST[i] * 2 - 1);
        if (pull) { const q = CT[i] * px + ST[i] * py; tgt += R * pull * (q > 0 ? q * q * q * 1.25 : 0) - R * pull * .22; }
        if (b.dent) { const q = CT[i] * b.gx + ST[i] * b.gy; if (q > 0) tgt -= b.dent * Math.exp((q - 1) * 9); }
        let a = -ks * (cur - tgt) - cs * v[i] + kt * (pu + nx - 2 * cur) - 900 * mean - iner * (b.ax * CT[i] + b.ay * ST[i]) * .35;
        const o = R * S[i] + cur - b.lim[i]; if (o > 0) a -= 2400 * o + 26 * v[i];
        v[i] += a * h; pu = cur; u[i] = clamp(cur + v[i] * h, -R * .6, R * .75);
      }
      // Gesicht und Ohren schwingen träge nach
      b.vfx += (-b.fx * 150 - b.vfx * 11 - b.ax * .32) * h; b.vfy += (-b.fy * 150 - b.vfy * 11 - b.ay * .32) * h;
      b.fx = clamp(b.fx + b.vfx * h, -R * .2, R * .2); b.fy = clamp(b.fy + b.vfy * h, -R * .2, R * .2);
      b.vflop += (-b.flop * 130 - b.vflop * (this.calm ? 20 : 5) - b.ax * .006) * h; b.flop = clamp(b.flop + b.vflop * h, -.5, .5);
      b.vrot += ((clamp(b.vx / 2600, -.24, .24) - b.rot) * 60 - b.vrot * 7) * h; b.rot += b.vrot * h;
      b.surprise = Math.max(0, b.surprise - h * 1.6);
    }
  }
  limit(b, nx, ny, d) { for (let i = 0; i < N; i++) { const q = CT[i] * nx + ST[i] * ny; if (q > .2) { const l = d / q; if (l < b.lim[i]) b.lim[i] = l; } } }

  // Kontur und Gesichtsform für das nächste Bild berechnen
  shape(b, dt) {
    const s = 2.4, S = b.rest; let c1 = 0, s1 = 0, c2 = 0, s2 = 0;
    for (let i = 0; i < N; i++) {
      let r = Math.max(b.R * S[i] + b.u[i], b.R * .3); const l = b.lim[i];
      if (l < r + 14) { const m = Math.min(r, l); r = m - s * Math.log(Math.exp(-(r - m) / s) + Math.exp(-(l - m) / s)); }
      b.r[i] = Math.max(r, 1); const e = (b.r[i] - b.R * S[i]) / b.R;
      c1 += e * CT[i]; s1 += e * ST[i]; c2 += e * (CT[i] * CT[i] - ST[i] * ST[i]); s2 += e * 2 * CT[i] * ST[i];
    }
    const k = 2 / N; c2 = clamp(c2 * k * .9, -.35, .35); s2 = clamp(s2 * k * .9, -.3, .3);
    b.m[0] = 1 + c2; b.m[3] = 1 - c2; b.m[1] = b.m[2] = s2;
    let lx = 0, ly = 0; const T = b.grab ? this.pointer : this.focus && this.focus !== b ? this.focus : this.pointer.on ? this.pointer : null;
    if (T) { const dx = T.x - b.x, dy = T.y - b.y, d = Math.hypot(dx, dy) || 1, q = Math.min(1, d / 120); lx = dx / d * q; ly = dy / d * q; }
    else { lx = Math.sin(this.t * .5 + b.seed) * .7; ly = Math.sin(this.t * .37 + b.seed * 2) * .4; }
    const e = 1 - Math.exp(-dt * 9); b.look.x += (lx - b.look.x) * e; b.look.y += (ly - b.look.y) * e;
    b.ox = clamp(c1 * k * b.R * .8 + b.fx + b.look.x * b.R * .12, -b.R * .3, b.R * .3);
    b.oy = clamp(s1 * k * b.R * .8 + b.fy + b.look.y * b.R * .08, -b.R * .3, b.R * .3);
    const wig = Math.min(1, Math.hypot(b.vx, b.vy) / 160 + Math.abs(b.vflop) * .35); b.wig = Math.max(wig, (b.wig || 0) - dt * 1.4);
    b.blinkAt -= dt; if (b.blinkAt < -.16) b.blinkAt = 1.6 + Math.random() * 4.5;
  }
  drawBlob(c, b, dt) {
    this.shape(b, dt);
    const blink = b.blinkAt < 0 ? Math.sin(Math.min(1, -b.blinkAt / .16) * Math.PI) : 0;
    c.save(); c.translate(b.x, b.y); c.globalAlpha *= b.alpha;
    CI.drawAnimal(c, b.key, b, { look: b.look, blink, mood: b.mood, asleep: b.asleep && !b.grab, wide: b.grab || b.surprise > .3 ? 1 : 0, squint: !b.grab && b.surprise <= .3 && (b.press > .34) ? 1 : 0 }, this.t + b.seed);
    c.restore();
  }
}
// Einzelne Figur auf eigener kleiner Leinwand (Karte "Du bist dran", Startbild, Liste)
CI.Portrait = class {
  constructor(canvas, size, R) {
    this.cv = canvas; this.size = size; const d = this.d = Math.min(devicePixelRatio || 1, 2);
    canvas.width = canvas.height = size * d; canvas.style.width = canvas.style.height = size + 'px'; this.c = canvas.getContext('2d');
    this.w = new World(); this.w.bounds = { l: -500, t: -500, r: 500 + size, b: 500 + size };
    this.b = this.w.add({ home: { x: size / 2, y: size * .56 }, x: size / 2, y: size * .56, Rt: R || size * .3 });
  }
  frame(dt) {
    this.w.update(dt); const c = this.c, d = this.d; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, this.size, this.size);
    CI.drawWiggle(c, this.b); this.w.drawBlob(c, this.b, dt);
  }
};
// Standbild, z. B. für das Glücksrad
CI.sticker = (key, px, mood = null) => {
  const cv = document.createElement('canvas'); cv.width = cv.height = px; const c = cv.getContext('2d'), w = new World(); w.calm = true;
  const b = w.add({ key, x: px / 2, y: px * .55, R: px * .29, Rt: px * .29, seed: 1, mood, blinkAt: 3 }); b.lim.fill(1e9); w.drawBlob(c, b, .001); return cv;
};
CI.World = World;
})();
