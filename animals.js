// 24 gezeichnete Tiere. Der Körper ist die weiche Kontur aus jelly.js, Ohren & Co. sitzen auf dieser Kontur und wackeln mit.
window.CI = window.CI || {};
(() => {
'use strict';
const PI = Math.PI, TAU = PI * 2, UP = -PI / 2, DARK = '#2c3138';
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const memo = new Map();
const tint = (c, t) => { const k = c + t; if (!memo.has(k)) memo.set(k, t >= 0 ? mix(c, '#ffffff', t) : mix(c, '#2a3040', -t)); return memo.get(k); };

let c;                                     // aktueller Zeichenkontext
const ell = (x, y, rx, ry, fill, rot = 0) => { c.beginPath(); c.ellipse(x, y, Math.max(rx, .001), Math.max(ry, .001), rot, 0, TAU); c.fillStyle = fill; c.fill(); };
const pair = (x, y, rx, ry, fill, rot = 0) => { ell(-x, y, rx, ry, fill, rot); ell(x, y, rx, ry, fill, -rot); };
const line = (pts, w, col) => { c.beginPath(); c.moveTo(pts[0], pts[1]); pts.length === 4 ? c.lineTo(pts[2], pts[3]) : c.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); c.lineWidth = w; c.strokeStyle = col; c.lineCap = 'round'; c.stroke(); };
const ol = (col, w = .045) => { c.lineWidth = w; c.strokeStyle = tint(col, -.42); c.lineJoin = 'round'; c.stroke(); };

// Teil auf der Kontur: a = Winkel ab "oben", Ursprung am Rand, -y zeigt nach außen
function on(b, a, fn, flop = 1, sink = .1) {
  const th = UP + a + b.rot, r = b.rad(th) - b.R * sink;
  c.save(); c.translate(Math.cos(th) * r, Math.sin(th) * r); c.rotate(a + b.rot + b.flop * flop); c.scale(b.R, b.R); fn(Math.sign(a) || 1); c.restore();
}
const both = (b, a, fn, flop, sink) => { on(b, -a, fn, flop, sink); on(b, a, fn, flop, sink); };
const earRound = (col, inner, s = .3) => () => { ell(0, -s * .45, s, s, col); ol(col); ell(0, -s * .4, s * .58, s * .58, inner); };
const earPoint = (col, inner, w = .28, h = .55, tip) => () => {
  const p = k => { c.beginPath(); c.moveTo(-w * k, .06); c.quadraticCurveTo(-w * .75 * k, -h * .6 * k, 0, -h * k); c.quadraticCurveTo(w * .75 * k, -h * .6 * k, w * k, .06); c.closePath(); };
  p(1); c.fillStyle = col; c.fill(); ol(col);
  if (tip) { c.save(); p(1); c.clip(); ell(0, -h, w * .8, h * .42, tip); c.restore(); }
  p(.58); c.fillStyle = inner; c.fill();
};
const earLong = (col, inner) => () => { ell(0, -.42, .19, .56, col); ol(col); ell(0, -.42, .1, .42, inner); };
const earSide = (col, inner, w = .17, h = .32) => () => { ell(0, -h * .7, w, h, col); ol(col); ell(0, -h * .66, w * .5, h * .62, inner); };
const antenna = (col, ball) => s => { line([0, .08, s * .02, -.3, s * .16, -.42], .05, col); ell(s * .16, -.44, .075, .075, ball); };
const wing = (col, w, h, a) => s => { c.rotate(s * .75); ell(0, -h * .8, w, h, col, a); ol(col, .035); };

const muzzle = (col, y = .3, w = .4, h = .28) => () => ell(0, y, w, h, col);
const stripes = col => () => { for (const s of [-1, 1]) for (const y of [-.12, .14, .38]) line([s * 1.05, y - .06, s * .8, y + .03, s * .62, y], .1, col); for (const x of [-.2, 0, .2]) line([x, -1.05, x * .9, -.8, x * .8, x ? -.62 : -.55], .1, col); };
const nose = (col = DARK, y = .16, w = .105, h = .075) => () => { ell(0, y, w, h, col); ell(-w * .3, y - h * .35, w * .28, h * .25, 'rgba(255,255,255,.55)'); };
const beak = (col, y = .16, w = .16, h = .15) => () => { c.beginPath(); c.moveTo(-w, y - h * .4); c.quadraticCurveTo(0, y - h * 1.1, w, y - h * .4); c.quadraticCurveTo(w * .4, y + h * .7, 0, y + h); c.quadraticCurveTo(-w * .4, y + h * .7, -w, y - h * .4); c.fillStyle = col; c.fill(); ol(col, .03); };
const whisk = () => { for (const s of [-1, 1]) for (const d of [-.05, .06]) line([s * .3, .27 + d, s * .66, .24 + d * 2.4], .022, 'rgba(44,49,56,.45)'); };

// body = Grundfarbe, back(b,t) = hinter dem Körper, marks = auf dem Körper (abgeschnitten), front = Nase u. ä.
const A = {
  '🦊': { body: '#df8a54', back: b => both(b, .62, earPoint('#df8a54', '#f6dcc4', .3, .58, '#5b4038')), marks: () => { pair(.52, .5, .56, .5, '#fbeee0', .35); }, front: nose() },
  '🐼': { body: '#f2efe9', back: b => both(b, .72, earRound('#474c55', '#5d636e', .29)), marks: () => pair(.35, -.02, .2, .26, '#474c55', .45), front: nose(), eyes: { r: .115 } },
  '🐨': { body: '#a7b2bb', back: b => both(b, .95, earRound('#a7b2bb', '#e3cfd0', .42), 1.3, .16), marks: () => ell(0, .85, .55, .4, '#d6dde1'), front: nose('#4b525c', .13, .15, .21), mouthY: .43 },
  '🐸': { body: '#86b574', back: b => both(b, .46, () => { ell(0, -.1, .27, .27, '#86b574'); ol('#86b574'); }, .3), marks: () => ell(0, .72, .72, .46, '#d5e6b8'), front: () => pair(.07, .1, .02, .015, '#4c6b43'), eyes: { x: .42, y: -.86, r: .15 }, mouthY: .28, mouthW: .34 },
  '🦉': { body: '#a3846a', back: b => { both(b, .56, earPoint('#8a6c55', '#a3846a', .2, .42)); both(b, 1.75, wing('#8a6c55', .2, .4, 0), 2); }, marks: () => { ell(0, .72, .6, .52, '#dcc7ac'); for (let i = -2; i < 3; i++) for (let j = 0; j < 2; j++) line([i * .2 - .06 + j * .1, .55 + j * .2, i * .2 + j * .1, .62 + j * .2, i * .2 + .06 + j * .1, .55 + j * .2], .035, '#a3846a'); pair(.31, -.08, .33, .35, '#f2e6d2'); }, front: beak('#e0a350', .13, .11, .16), eyes: { x: .3, r: .17 }, mouth: false },
  '🐙': { body: '#cf8490', back: (b, t) => { for (let i = 0; i < 6; i++) { const a = PI + (i - 2.5) * .36; on(b, a, () => { const w = Math.sin(t * 3 + i) * .14; line([0, .1, w * .4, -.26, w + .06, -.4], .23, tint('#cf8490', -.42)); line([0, .1, w * .4, -.26, w + .06, -.4], .16, '#cf8490'); }, 1.4, .12); } }, marks: () => { ell(-.5, -.55, .09, .07, '#e3aab2'); ell(-.3, -.72, .06, .05, '#e3aab2'); ell(.55, -.5, .07, .06, '#e3aab2'); } },
  '🐧': { body: '#4d5f73', back: b => both(b, 1.65, wing('#435364', .17, .42, 0), 2.4), marks: () => { pair(.3, .04, .4, .44, '#f6f3ec'); ell(0, .62, .62, .62, '#f6f3ec'); }, front: beak('#e6a04b', .16, .15, .13), mouth: false },
  '🐯': { body: '#e4a04e', back: b => both(b, .68, earRound('#e4a04e', '#f7dfc0', .27)), marks: () => { stripes('#6b4c3a')(); pair(.17, .34, .26, .22, '#fbf0e0'); }, front: nose('#b5646a') },
  '🦁': { body: '#e4b864', back: (b, t) => { for (let i = 0; i < 16; i++) on(b, i / 16 * TAU, () => { ell(0, -.12, .24, .3 + .02 * Math.sin(t * 2 + i), '#ae7040'); }, .6, .12); for (let i = 0; i < 16; i++) on(b, (i + .5) / 16 * TAU, () => ell(0, -.04, .17, .2, '#c48549'), .5, .12); both(b, .68, earRound('#e4b864', '#f5dcaa', .22)); }, marks: () => pair(.17, .34, .26, .22, '#faeccd'), front: nose('#7a5140', .16, .13, .085) },
  '🐮': { body: '#f1ece4', back: b => { both(b, .42, () => { c.beginPath(); c.moveTo(-.12, .08); c.quadraticCurveTo(-.1, -.25, .04, -.32); c.quadraticCurveTo(.12, -.1, .12, .08); c.fillStyle = '#d9c49c'; c.fill(); ol('#d9c49c'); }, .3); both(b, 1.08, earSide('#8d6b57', '#e5b9b0', .17, .3), 1.6); }, marks: () => { ell(-.55, -.35, .42, .46, '#8d6b57', .4); ell(.85, .3, .3, .4, '#8d6b57'); ell(0, .5, .56, .36, '#eabfb6'); }, front: () => pair(.17, .42, .05, .065, '#a86f6c'), mouthY: .62 },
  '🐷': { body: '#ecb0b0', back: b => both(b, .62, earPoint('#e39d9f', '#d48789', .25, .4)), marks: () => {}, front: () => { ell(0, .2, .27, .19, '#dd9396'); ol('#dd9396', .035); pair(.095, .2, .045, .075, '#a8626a'); }, mouthY: .47 },
  '🐵': { body: '#946b51', back: b => both(b, 1.45, earRound('#946b51', '#e2bd97', .28), 1.2, .06), marks: () => { pair(.28, -.05, .38, .38, '#e8c7a2'); ell(0, .36, .58, .42, '#e8c7a2'); }, front: () => pair(.055, .14, .025, .02, '#7a5140') },
  '🐰': { body: '#e9e0da', back: b => both(b, .3, earLong('#e9e0da', '#e8b9bb'), 2.4, .06), marks: () => pair(.14, .33, .2, .17, '#fbf7f3'), front: nose('#d98d92', .17, .085, .06), teeth: true },
  '🐻': { body: '#a27a59', back: b => both(b, .7, earRound('#a27a59', '#d3ab86', .28)), marks: muzzle('#ddbd99', .3, .38, .29), front: nose(DARK, .16, .12, .085) },
  '🐹': { body: '#dfa873', back: b => both(b, .66, earRound('#dfa873', '#eec1b5', .2)), marks: () => { pair(.52, .36, .42, .36, '#fbf1e2'); ell(0, .45, .4, .34, '#fbf1e2'); line([0, -1, 0, -.6], .2, '#fbf1e2'); }, front: nose('#c97f80', .15, .07, .055), teeth: true },
  '🦄': { body: '#efe7f1', back: (b, t) => { ['#a9b9dc', '#c5aedb', '#e2b3c6', '#efcfa6', '#b4d5bd'].forEach((k, i) => on(b, .35 + i * .33, () => { ell(.02, -.06, .22, .25 + .02 * Math.sin(t * 2 + i), k); ol(k, .03); }, 1.6)); both(b, .52, earPoint('#efe7f1', '#e2b9cb', .15, .34)); on(b, 0, () => { c.beginPath(); c.moveTo(-.12, .08); c.lineTo(0, -.58); c.lineTo(.12, .08); c.fillStyle = '#e8c674'; c.fill(); ol('#e8c674', .035); for (const y of [-.05, -.2, -.35]) line([-.1 * (1 + y * 1.6), y + .03, .1 * (1 + y * 1.6), y - .04], .03, '#c79e4c'); }, .4); }, marks: muzzle('#fbf6fb', .4, .42, .26), front: () => pair(.09, .28, .025, .03, '#b892ae'), mouthY: .42 },
  '🐢': { body: '#94bd8a', back: () => {}, marks: () => { ell(0, -.98, 1.12, .72, '#6d8d5d'); ell(0, -1.02, 1.1, .66, '#7fa06b'); for (const x of [-.6, 0, .6]) { c.beginPath(); for (let i = 0; i < 6; i++) c.lineTo(x + Math.cos(i / 6 * TAU) * .24, -.76 + Math.sin(i / 6 * TAU) * .17); c.closePath(); c.fillStyle = '#93b47c'; c.fill(); ol('#7fa06b', .035); } ell(0, .85, .6, .36, '#cbe0b4'); }, front: () => pair(.05, .15, .018, .018, '#57774f'), eyes: { y: .02 }, mouthY: .32 },
  '🦔': { body: '#ead3b6', back: (b, t) => { for (let ring = 0; ring < 2; ring++) for (let i = -8; i <= 8; i++) on(b, (i + ring * .5) * .245, () => { const h = (ring ? .24 : .36) + .015 * Math.sin(t * 4 + i); c.beginPath(); c.moveTo(-.15, .14); c.lineTo(0, -h); c.lineTo(.15, .14); c.fillStyle = ring ? '#8c7160' : '#6f5748'; c.fill(); }, .7); }, marks: () => { c.beginPath(); c.moveTo(-1.3, -1.3); c.lineTo(1.3, -1.3); c.lineTo(1.3, -.1); for (let i = 0; i <= 8; i++) c.lineTo(1.1 - i * .275, (i % 2 ? -.62 : -.42) + Math.abs(i - 4) * .06); c.lineTo(-1.3, -.1); c.fillStyle = '#7d6452'; c.fill(); }, front: nose(DARK, .15, .11, .09) },
  '🦦': { body: '#967258', back: b => both(b, .92, earRound('#967258', '#c9a486', .16)), marks: () => { pair(.2, .34, .34, .28, '#e6cfb2'); ell(0, .7, .5, .4, '#e6cfb2'); }, front: () => { nose('#4a3a34', .14, .13, .09)(); whisk(); } },
  '🐥': { body: '#ecca67', back: b => { for (const a of [-.18, 0, .18]) on(b, a, () => { ell(0, -.12, .07, .2, '#ecca67'); ol('#ecca67', .035); }, 2.4); both(b, 1.62, wing('#e0b74e', .2, .3, 0), 3); }, marks: () => ell(0, .8, .6, .42, '#f7e4a4'), front: beak('#de8f45', .15, .15, .12), mouth: false },
  '🐳': { body: '#7ba4c4', back: (b, t) => { on(b, 0, () => { for (const s of [-1, 1]) { const h = .34 + .05 * Math.sin(t * 5 + s); line([0, .05, 0, -h, s * .24, -h * .9], .09, '#b9d8e8'); ell(s * .26, -h * .72 + .06 * Math.sin(t * 5), .055, .07, '#b9d8e8'); } }, 1.5); both(b, 1.85, wing('#6890b0', .17, .3, 0), 2.2); }, marks: () => { ell(0, .82, .95, .56, '#dfeaf0'); for (const x of [-.4, -.2, 0, .2, .4]) line([x, .52 + x * x * .3, x * 1.05, .98], .025, '#b5cbd8'); }, eyes: { x: .46, y: .02 }, mouthY: .26, mouthW: .26 },
  '🦒': { body: '#e8c67d', back: b => { both(b, .26, () => { line([0, .1, 0, -.3], .1, tint('#e8c67d', -.42)); line([0, .1, 0, -.3], .065, '#e8c67d'); ell(0, -.33, .095, .095, '#8f6644'); }, 1.2); both(b, 1, earSide('#e8c67d', '#efc9b4', .14, .3), 1.8); }, marks: () => { [[-.72, -.5, .24], [.66, -.62, .26], [-.9, .2, .2], [.92, .1, .22], [0, -.86, .18], [-.78, .75, .2], [.76, .72, .22]].forEach(([x, y, r], i) => { c.beginPath(); for (let k = 0; k < 6; k++) { const q = r * (k % 2 ? 1 : .82), a = k / 6 * TAU + i; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); c.fillStyle = '#b98352'; c.lineJoin = 'round'; c.fill(); }); ell(0, .46, .5, .34, '#f8e8c4'); }, front: () => pair(.13, .34, .035, .045, '#8f6644'), mouthY: .52 },
  '🦋': { body: '#8d7cab', back: (b, t) => { const f = .78 + .22 * Math.sin(t * 5); both(b, 1.12, s => { c.scale(1, f); ell(0, -.42, .46, .55, '#6f97c2'); ol('#6f97c2'); ell(0, -.44, .28, .35, '#a9c6de'); ell(s * .05, -.62, .1, .1, '#f2e2b4'); }, 1, .22); both(b, 2.0, () => { c.scale(1, f); ell(0, -.26, .33, .4, '#d59a86'); ol('#d59a86'); ell(0, -.27, .18, .23, '#efc9b4'); }, 1, .22); both(b, .26, antenna('#5a4d73', '#efc9b4'), 2.6); }, marks: () => ell(0, .8, .55, .4, '#b7a9cf') },
  '🐝': { body: '#e6bc55', back: (b, t) => { both(b, .72, () => { c.rotate(Math.sin(t * 26) * .1); ell(0, -.34, .25, .42, 'rgba(222,235,240,.88)'); ol('#9fb6c0', .035); }, 1, .05); both(b, .2, antenna('#4d4238', '#4d4238'), 2.6); }, marks: () => { for (const y of [.5, .86]) { c.beginPath(); c.moveTo(-1.3, y - .1); c.quadraticCurveTo(0, y + .16, 1.3, y - .1); c.lineWidth = .17; c.strokeStyle = '#4d4238'; c.lineCap = 'butt'; c.stroke(); } c.beginPath(); c.moveTo(-1.3, -.78); c.quadraticCurveTo(0, -.6, 1.3, -.78); c.lineWidth = .17; c.stroke(); } }
};
const FALLBACK = { body: '#a9b7b0', back: () => {}, marks: () => {}, front: nose() };

function eyes(sp, f) {
  const e = Object.assign({ x: .33, y: -.06, r: .125 }, sp.eyes);
  const lx = f.look.x * e.r * .32, ly = f.look.y * e.r * .32;
  const sleepy = f.mood != null && f.mood <= 2 ? (f.mood <= 1 ? .62 : .38) : 0;
  const open = Math.max(.04, (1 - f.blink) * (1 - sleepy * .55));
  for (const s of [-1, 1]) {
    const x = s * e.x, y = e.y;
    if (f.squint > .5) {                                    // zusammengekniffen: > <
      const q = e.r * .95; c.beginPath(); c.moveTo(x + s * q, y - q * .75); c.lineTo(x - s * q * .7, y); c.lineTo(x + s * q, y + q * .75);
      c.lineWidth = .062; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = sp.body === '#4d5f73' || f.darkPatch ? DARK : DARK; c.stroke(); continue;
    }
    if (f.asleep) { line([x - e.r, y, x, y + e.r * .9, x + e.r, y], .055, DARK); continue; }
    const R = e.r * (1.22 + f.wide * .28);
    ell(x, y, R * 1.12, R * 1.18 * open, '#ffffff');
    c.save(); c.beginPath(); c.ellipse(x, y, R * 1.12, R * 1.18 * open, 0, 0, TAU); c.clip();
    ell(x + lx, y + ly, R * .86, R * .92, DARK);
    ell(x + lx - R * .28, y + ly - R * .34, R * .3, R * .32, '#ffffff'); ell(x + lx + R * .3, y + ly + R * .32, R * .14, R * .14, 'rgba(255,255,255,.75)');
    if (sleepy) { c.fillStyle = tint(sp.body, -.12); c.fillRect(x - R * 1.4, y - R * 1.4, R * 2.8, R * (1.4 + sleepy * 1.1 - .75)); }
    c.restore();
    c.beginPath(); c.ellipse(x, y, R * 1.12, R * 1.18 * open, 0, 0, TAU); c.lineWidth = .028; c.strokeStyle = 'rgba(44,49,56,.55)'; c.stroke();
  }
}
function mouth(sp, f) {
  if (sp.mouth === false) return;
  const y = sp.mouthY || .33, w = sp.mouthW || .17, m = f.mood;
  if (f.wide > .5) { ell(0, y + .06, .085, .11, '#6b3a40'); return; }
  const happy = m == null ? .55 : [-.5, -.1, .4, .85, 1.1][m - 1];
  if (happy > .8) {
    const lips = () => { c.beginPath(); c.moveTo(-w * 1.15, y); c.quadraticCurveTo(0, y + .06, w * 1.15, y); c.quadraticCurveTo(w * .95, y + .3 * happy, 0, y + .3 * happy); c.quadraticCurveTo(-w * .95, y + .3 * happy, -w * 1.15, y); }; lips();
    c.fillStyle = '#6b3a40'; c.fill(); c.save(); c.clip(); ell(0, y + .3 * happy, w * .7, .11, '#d98a8d'); c.restore(); lips(); c.lineWidth = .035; c.strokeStyle = DARK; c.lineJoin = 'round'; c.stroke();
  } else line([-w, y, 0, y + .22 * happy, w, y], .042, DARK);
  if (sp.teeth && happy > 0) { c.beginPath(); c.roundRect(-.055, y + .05, .11, .1, .025); c.fillStyle = '#fff'; c.fill(); c.lineWidth = .018; c.strokeStyle = 'rgba(44,49,56,.5)'; c.stroke(); }
}

/* b: { R, rad(θ), path(ctx), rot, flop, m:[a,b,d,e], ox, oy }, f: Gesichtsausdruck */
CI.drawAnimal = function (ctx, key, b, f, t) {
  c = ctx;
  const sp = A[key] || FALLBACK, R = b.R;
  c.save();
  sp.back(b, t);
  // Körper: Grundverlauf, Musterung, Kantenschatten, Durchleuchten, Glanz
  b.path(c);
  let g = c.createRadialGradient(-R * .3, -R * .42, R * .08, 0, 0, R * 1.25);
  g.addColorStop(0, tint(sp.body, .34)); g.addColorStop(.5, sp.body); g.addColorStop(1, tint(sp.body, -.22));
  c.fillStyle = g; c.fill();
  c.save(); b.path(c); c.clip();
  c.save(); c.translate(b.ox * .6, b.oy * .6); c.rotate(b.rot); c.transform(b.m[0] * R, b.m[1] * R, b.m[2] * R, b.m[3] * R, 0, 0); sp.marks(); c.restore();
  g = c.createRadialGradient(-R * .12, -R * .2, R * .55, 0, 0, R * 1.18);
  g.addColorStop(0, 'rgba(35,42,60,0)'); g.addColorStop(.72, 'rgba(35,42,60,.05)'); g.addColorStop(1, 'rgba(35,42,60,.36)');
  c.fillStyle = g; c.fillRect(-R * 1.8, -R * 1.8, R * 3.6, R * 3.6);
  g = c.createRadialGradient(R * .25, R * .78, 0, R * .25, R * .78, R * .75);
  g.addColorStop(0, 'rgba(255,240,215,.34)'); g.addColorStop(1, 'rgba(255,240,215,0)');
  c.fillStyle = g; c.fillRect(-R * 1.8, -R * 1.8, R * 3.6, R * 3.6);
  c.restore();
  b.path(c); c.lineWidth = Math.max(2, R * .045); c.strokeStyle = tint(sp.body, -.42); c.lineJoin = 'round'; c.stroke();
  // Gesicht
  c.save(); c.translate(b.ox, b.oy); c.rotate(b.rot); c.transform(b.m[0] * R, b.m[1] * R, b.m[2] * R, b.m[3] * R, 0, 0);
  pair(.56, .2, .13, .085, 'rgba(226,120,120,.34)');
  if (sp.front) sp.front();
  mouth(sp, f); eyes(sp, f);
  c.restore();
  // Glanzlicht sitzt auf der Oberfläche und wandert mit der Kontur
  const a1 = -2.25, r1 = b.rad(a1) * .74;
  c.save(); c.translate(Math.cos(a1) * r1, Math.sin(a1) * r1); c.rotate(a1 + PI / 2);
  g = c.createLinearGradient(0, -R * .13, 0, R * .13); g.addColorStop(0, 'rgba(255,255,255,.72)'); g.addColorStop(1, 'rgba(255,255,255,.08)');
  ell(0, 0, R * .27, R * .115, g); ell(R * .37, R * .05, R * .055, R * .045, 'rgba(255,255,255,.6)');
  c.restore();
  c.restore();
};
CI.animalKeys = Object.keys(A);
CI.animalColor = key => (A[key] || FALLBACK).body;
CI.tint = tint;
})();
