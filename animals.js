// 24 gezeichnete Tiere: flache Farben, kräftige braune Kontur, Punktaugen, rosa Bäckchen.
// Der Körper ist die weiche Kontur aus jelly.js. Ohren & Co. sitzen darauf und wackeln mit.
window.CI = window.CI || {};
(() => {
'use strict';
const PI = Math.PI, TAU = PI * 2, UP = -PI / 2, N = 36;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const memo = new Map();
const tint = (c, t) => { const k = c + t; if (!memo.has(k)) memo.set(k, t >= 0 ? mix(c, '#fffaf0', t) : mix(c, '#5c3a36', -t)); return memo.get(k); };
CI.ink = '#5c3a36';
const PINK = '#f4b3a0', BLUSH = '#ffb4a8', NOSE = '#8a6550', SHADE = 'rgba(128,62,30,.2)';

let c, LW = .05;                          // Zeichenkontext und Strichstärke (1 = Radius der Figur)
const e = (x, y, rx, ry = rx, rot = 0) => { c.moveTo(x + Math.cos(rot) * rx, y + Math.sin(rot) * rx); c.ellipse(x, y, rx, ry, rot, 0, TAU); };
const fill = (path, col) => { c.beginPath(); path(); c.fillStyle = col; c.fill(); };
const ink = (path, w = LW) => { c.beginPath(); path(); c.lineWidth = w; c.strokeStyle = CI.ink; c.lineCap = c.lineJoin = 'round'; c.stroke(); };
const dot = (x, y, rx, ry, col, rot = 0) => fill(() => e(x, y, rx, ry, rot), col);
const two = (x, y, rx, ry, col, rot = 0) => { dot(-x, y, rx, ry, col, rot); dot(x, y, rx, ry, col, -rot); };
// Teil mit Kontur und seitlicher Schattenkante
function part(path, col, sx = 0, sy = -.07) {
  fill(path, col);
  c.save(); c.beginPath(); path(); c.clip(); c.beginPath(); c.rect(-4, -4, 8, 8); c.translate(sx, sy); path(); c.fillStyle = SHADE; c.fill('evenodd'); c.restore();
  ink(path);
}
// Ursprung auf der Kontur, a = Winkel ab "oben", -y zeigt nach außen
function on(b, a, fn, flop = 1, sink = .08) {
  const th = UP + a + b.rot, r = b.rad(th) / b.R - sink;
  c.save(); c.translate(Math.cos(th) * r, Math.sin(th) * r); c.rotate(a + b.rot + b.flop * flop); fn(Math.sign(a) || 1); c.restore();
}
const both = (b, a, fn, flop, sink) => { on(b, -a, fn, flop, sink); on(b, a, fn, flop, sink); };

/* ---- Bausteine ---- */
const earRound = (col, s = .3, inner = PINK) => k => { part(() => e(0, -s * .55, s, s * 1.02), col, -k * .06, 0); c.save(); c.beginPath(); e(0, -s * .55, s, s); c.clip(); fill(() => e(-k * s * .12, -s * .22, s * .55, s * .62), inner); ink(() => e(-k * s * .12, -s * .22, s * .55, s * .62), LW * .85); c.restore(); };
const tri = (w, h) => { c.moveTo(-w, .12); c.quadraticCurveTo(-w * .85, -h * .7, -w * .1, -h); c.quadraticCurveTo(w * .08, -h * 1.05, w * .2, -h * .9); c.quadraticCurveTo(w * .95, -h * .5, w, .12); c.closePath(); };
const earPoint = (col, w = .27, h = .52, inner = PINK) => k => { c.scale(k, 1); part(() => tri(w, h), col, -.07, 0); c.save(); c.translate(0, .06); fill(() => tri(w * .56, h * .66), inner); ink(() => tri(w * .56, h * .66), LW * .85); c.restore(); };
const longPath = (w, h) => { c.moveTo(-w * .62, .15); c.bezierCurveTo(-w * .9, -h * .4, -w * 1.25, -h, 0, -h); c.bezierCurveTo(w * 1.25, -h, w * .9, -h * .4, w * .62, .15); c.closePath(); };
const earLong = (col, inner = '#f7cdbf') => k => { part(() => longPath(.23, 1.05), col, -k * .07, 0); fill(() => longPath(.12, .7), inner); ink(() => longPath(.12, .7), LW * .85); };
const leafPath = (w, h) => { c.moveTo(-w * .4, .1); c.bezierCurveTo(-w * 1.3, -h * .3, -w * .9, -h * .9, 0, -h); c.bezierCurveTo(w * .9, -h * .9, w * 1.3, -h * .3, w * .4, .1); c.closePath(); };
const earSide = (col, w = .17, h = .46, turn = .1) => k => { c.rotate(k * turn); part(() => leafPath(w, h), col, 0, k * .05); fill(() => leafPath(w * .52, h * .66), PINK); ink(() => leafPath(w * .52, h * .66), LW * .8); };
const antenna = (ball, h = .42) => k => { ink(() => { c.moveTo(0, .1); c.quadraticCurveTo(0, -h * .7, k * .14, -h); }); part(() => e(k * .15, -h - .03, .085), ball); };
const wing = (col, w = .19, h = .42, turn = .75) => k => { c.rotate(k * turn); part(() => leafPath(w, h), col, -k * .05, 0); };
// Kranz aus Stacheln oder Locken rund um den Körper
function wreath(b, n, from, to, len, col, slim = .12) {
  const P = (a, k) => { const th = UP + a + b.rot, r = b.rad(th) / b.R + k; return [Math.cos(th) * r, Math.sin(th) * r]; }, d = (to - from) / n;
  part(() => {
    c.moveTo(...P(from, .03));
    for (let i = 0; i < n; i++) { const a = from + i * d, s = b.flop * .3; c.bezierCurveTo(...P(a + d * slim + s, len * 1.32), ...P(a + d * (1 - slim) + s, len * 1.32), ...P(a + d, .03)); }
    c.closePath();
  }, col, 0, -.06);
}
// Glatter Panzer als Kuppel über dem Körper, mit Rand und Platten
function shell(b) {
  const P = (a, k) => { const th = UP + a + b.rot, r = b.rad(th) / b.R + k; return [Math.cos(th) * r, Math.sin(th) * r]; }, M = 2.05;
  const arc = (k, m) => { for (let i = 0; i <= 28; i++) { const a = -m + i / 14 * m, q = P(a, k * (.25 + .75 * Math.cos(a / m * PI / 2))); i ? c.lineTo(...q) : c.moveTo(...q); } };
  part(() => { arc(.5, M); c.closePath(); }, '#b98a55', 0, .1); ink(() => arc(.24, M));
  for (const a of [-1.2, -.72, -.24, .24, .72, 1.2]) { const q = .25 + .75 * Math.cos(a / M * PI / 2); ink(() => { c.moveTo(...P(a, .24 * q)); c.lineTo(...P(a * .97, .5 * q)); }); }
}
// Haarschopf, wird mit der Körperkontur verschmolzen
const tuft = b => on(b, 0, () => { e(-.13, -.035, .06, .085, .5); e(-.03, -.07, .06, .1, .35); e(.08, -.06, .055, .09, .3); e(.16, -.02, .045, .07, .4); }, .8, .02);
const hair = () => { for (const [x, y] of [[-.05, 0], [.06, .025]]) ink(() => { c.moveTo(x, -.8 + y); c.lineTo(x + .045, -.74 + y); }, LW * .9); };
const dashes = pts => { for (const [x, y, dx = .05, dy = 0] of pts) ink(() => { c.moveTo(x, y); c.lineTo(x + dx, y + dy); }, LW * .85); };
const bib = (col, y = .02, w = .36) => () => fill(() => { c.moveTo(-w, 1.3); c.bezierCurveTo(-w * 1.05, y + .1, -w * .5, y - .06, 0, y - .06); c.bezierCurveTo(w * .5, y - .06, w * 1.05, y + .1, w, 1.3); c.closePath(); }, col);
const belly = (col, y = 1.02, w = .55, h = .5) => dot(0, y, w, h, col);

const nose = (col = NOSE, w = .125, h = .095) => y => { const p = () => { c.moveTo(-w, y - h * .55); c.quadraticCurveTo(0, y - h * 1.15, w, y - h * .55); c.quadraticCurveTo(w * .95, y + h * .35, 0, y + h); c.quadraticCurveTo(-w * .95, y + h * .35, -w, y - h * .55); c.closePath(); }; fill(p, col); ink(p); };
const noseY = y => { fill(() => { c.moveTo(-.1, y - .06); c.lineTo(.1, y - .06); c.lineTo(0, y + .05); c.closePath(); }, PINK); ink(() => { c.moveTo(-.12, y - .07); c.lineTo(0, y + .05); c.lineTo(.12, y - .07); }); };
const beak = (col = '#f6a04d') => y => { const p = () => { c.moveTo(-.15, y - .02); c.quadraticCurveTo(0, y - .15, .15, y - .02); c.quadraticCurveTo(.06, y + .13, 0, y + .15); c.quadraticCurveTo(-.06, y + .13, -.15, y - .02); c.closePath(); }; fill(p, col); ink(p); };

/* Körperform: w = halbe Breite, h/hb = Höhe oben/unten, n = Eckigkeit, t = unten breiter
   merge = Teile, die mit der Kontur verschmelzen; back = hinter dem Körper; marks = Musterung; front = auf dem Gesicht */
const A = {
  '🦊': { body: '#fb9d55', shape: { w: 1.24, h: .84, hb: .88, n: 1.72 }, tuft: 1, merge: [['#ffeedd', b => { for (const a of [1.62, 1.78, 1.94]) for (const s of [-1, 1]) on(b, a * s, () => e(0, -.015, .07, .1), .3, .03); }]], back: b => both(b, .72, earPoint('#fb9d55', .3, .56)), marks: () => fill(() => { c.moveTo(-1.6, .1); c.quadraticCurveTo(-.8, -.1, -.3, 0); c.quadraticCurveTo(0, .06, .3, 0); c.quadraticCurveTo(.8, -.1, 1.6, .1); c.lineTo(1.6, 1.4); c.lineTo(-1.6, 1.4); }, '#ffeedd'), nose: nose(), eye: { x: .5, y: -.06 }, blush: [.6, .17] },
  '🐼': { body: '#f6eee3', shape: { w: 1.06, h: .92, hb: .9, n: 2.5, t: .1 }, tuft: 1, back: b => both(b, .74, earRound('#8b7b72', .3, '#b09c90')), marks: () => two(.44, -.03, .19, .23, '#a39187', .5), nose: nose('#8b7b72'), eye: { x: .43, y: -.04 }, blush: [.68, .25] },
  '🐨': { dash: [1.35, .62], body: '#c3bcb6', shape: { w: 1.02, h: .9, hb: .9, n: 2.4, t: .08 }, tuft: 1, back: b => both(b, .98, earRound('#c3bcb6', .42), 1.2, .14), marks: () => belly('#e2dcd5'), nose: y => { fill(() => e(0, y - .05, .13, .19), NOSE); ink(() => e(0, y - .05, .13, .19)); dot(-.04, y - .13, .03, .05, '#b18f79'); }, mouthY: .3 },
  '🐸': { body: '#cdb948', shape: { w: 1.14, h: .84, hb: .86, n: 3.6, t: .06 }, merge: [['#cdb948', b => both(b, .84, () => e(0, .02, .19, .21), .35, .14)]], marks: () => { for (const [x, y, r] of [[-.98, -.1, .06], [-1, .2, .08], [-.88, .5, .05], [.99, -.2, .07], [.93, .15, .05], [1, .42, .08], [-.4, -.8, .09], [-.1, -.76, .05], [.12, -.84, .08], [.45, -.8, .08]]) dot(x, y, r, r * .85, '#ac9a35'); belly('#ecdb7c', .98, .58, .52); }, nose: null, mouth: 'w', mouthY: -.32, eye: { x: .75, y: -.7 }, blush: [.75, -.42] },
  '🦉': { body: '#c18d63', shape: { w: 1.02, h: .92, hb: .94, n: 2.5, t: .06 }, merge: [['#c18d63', b => both(b, .72, k => { c.rotate(k * .15); tri(.18, .32); }, .8)]], back: b => both(b, 1.72, wing('#a87450', .2, .46), 1.8), marks: () => { belly('#f3d3ad', .98, .62, .62); two(.38, -.08, .34, .36, '#fbe6cd'); for (let j = 0; j < 2; j++) for (let i = -1; i < 2; i++) ink(() => { const x = i * .24 + (j ? .12 : 0), y = .58 + j * .16; c.moveTo(x - .06, y); c.quadraticCurveTo(x, y + .08, x + .06, y); }, LW * .8); }, nose: beak(), mouth: null, eye: { x: .38, y: -.08, s: 1.35 }, blush: [.68, .27] },
  '🐙': { body: '#ec8d80', shape: { w: 1, h: .98, hb: .8, n: 2.3 }, merge: [['#ec8d80', (b, t) => { for (let i = -2; i <= 2; i++) on(b, PI + i * .42, () => e(Math.sin(t * 2.4 + i) * .03, -.06, .185, .25), 1.2, .02); }]], marks: () => { for (const [x, y, r] of [[-.5, -.6, .09], [-.28, -.74, .06], [.55, -.55, .08], [.7, -.32, .05]]) dot(x, y, r, r * .85, '#d87468'); }, nose: null, mouthY: .12 },
  '🐧': { body: '#8a94a0', shape: { w: 1, h: .94, hb: .94, n: 2.5, t: .08 }, tuft: 1, back: b => both(b, 1.68, wing('#76808c', .19, .48), 2), marks: () => { two(.36, .1, .42, .44, '#fdf1e2'); dot(0, .85, .72, .68, '#fdf1e2'); }, nose: beak(), mouth: null, eye: { x: .4, y: .0 }, blush: [.58, .25] },
  '🐯': { body: '#f6a855', shape: { w: 1.08, h: .92, hb: .9, n: 2.5, t: .1 }, tuft: 1, back: b => both(b, .78, earRound('#f6a855', .29)), marks: () => { c.lineCap = 'round'; for (const s of [-1, 1]) for (const [y, l] of [[-.12, .34], [.14, .28], [.4, .3]]) { c.beginPath(); c.moveTo(s * 1.25, y - .05); c.lineTo(s * (1.18 - l), y + .02); c.lineWidth = .1; c.strokeStyle = '#a8683f'; c.stroke(); } for (const x of [-.3, .3]) { c.beginPath(); c.moveTo(x, -1); c.lineTo(x * .85, -.62); c.lineWidth = .1; c.stroke(); } dot(0, .3, .34, .29, '#ffeedd'); }, nose: nose('#e58c7d'), blush: [.58, .22] },
  '🦁': { dash: [1.12, .44], body: '#f7c873', shape: { w: .94, h: .84, hb: .84, n: 2.4, t: .08 }, back: b => { wreath(b, 15, 0, TAU, .32, '#c97f47', .04); both(b, .74, earRound('#f7c873', .2)); }, tuft: 1, marks: () => dot(0, .3, .33, .28, '#ffeedd'), nose: nose(), blush: [.55, .2] },
  '🐮': { dash: [1.3, .5], body: '#f6eadc', shape: { w: 1, h: .9, hb: .94, n: 2.6, t: .04 }, tuft: 1, back: b => { both(b, .48, k => part(() => { c.moveTo(-.13, .1); c.quadraticCurveTo(-.12 * k - .02, -.2, k * .1, -.34); c.quadraticCurveTo(.16, -.1, .13, .1); c.closePath(); }, '#e9cd9b'), .4); both(b, 1.08, earSide('#b98662'), 1.4); }, marks: () => { dot(-.62, -.42, .46, .5, '#b98662', .3); dot(.98, .42, .3, .36, '#b98662'); dot(0, .56, .66, .42, '#f7bcae'); }, nose: () => two(.2, .36, .05, .07, '#b96f62'), mouthY: .52, eye: { y: -.14 }, blush: [.66, .1] },
  '🐷': { body: '#f9b9ac', shape: { w: 1.08, h: .9, hb: .9, n: 2.5, t: .1 }, tuft: 1, back: b => both(b, .72, earPoint('#f9b9ac', .27, .4, '#e98f82')), marks: () => {}, nose: y => { const p = () => e(0, y + .03, .24, .165); fill(p, '#f39c8d'); ink(p); two(.085, y + .03, .035, .06, CI.ink); }, mouthY: .33, blushCol: '#f58f84' },
  '🐵': { dash: [1, .34], body: '#b47e58', shape: { w: 1, h: .92, hb: .9, n: 2.4, t: .06 }, tuft: 1, back: b => both(b, 1.4, earRound('#b47e58', .28), 1, .04), marks: () => { two(.36, -.02, .42, .42, '#f6d2a8'); dot(0, .45, .72, .52, '#f6d2a8'); }, nose: y => two(.05, y, .022, .022, CI.ink), mouthY: .22 },
  '🐰': { body: '#ebe1d6', shape: { w: 1.02, h: .86, hb: .88, n: 2.35, t: .06 }, tuft: 1, back: b => both(b, .48, earLong('#ebe1d6'), 1.8, .06), marks: () => {}, nose: noseY, dash: [.95, .42] },
  '🐻': { dash: [1.12, .4], body: '#e2a06a', shape: { w: 1.08, h: .92, hb: .88, n: 2.55, t: .16 }, tuft: 1, back: b => both(b, .82, earRound('#e2a06a', .3)), marks: bib('#f8ceab'), nose: nose() },
  '🐹': { body: '#efb06f', shape: { w: 1.12, h: .84, hb: .9, n: 2.6, t: .14 }, tuft: 1, back: b => both(b, .72, earRound('#efb06f', .21)), marks: () => { two(.62, .42, .46, .4, '#fff0de'); dot(0, .6, .5, .46, '#fff0de'); }, nose: nose('#e58c7d', .085, .07), teeth: true },
  '🦄': { body: '#f8ece6', shape: { w: 1, h: .9, hb: .92, n: 2.5, t: .05 }, back: b => { ['#f3a99b', '#f8cd85', '#cfd083', '#a9c9bd'].forEach((k, i) => on(b, 1.75 - i * .36, () => part(() => e(.02, -.08, .24, .25), k), 1.4)); both(b, .62, earPoint('#f8ece6', .18, .36)); on(b, 0, () => { const p = () => { c.moveTo(-.14, .1); c.lineTo(-.03, -.56); c.quadraticCurveTo(0, -.62, .03, -.56); c.lineTo(.14, .1); c.closePath(); }; part(p, '#f8cd6b', -.05, 0); for (const y of [-.06, -.24, -.4]) ink(() => { const w = .12 * (1 + y * 1.45); c.moveTo(-w, y + .04); c.lineTo(w, y - .04); }, LW * .8); }, .4); }, marks: () => dot(0, .48, .5, .38, '#fbd6cb'), nose: () => two(.12, .28, .028, .036, CI.ink), mouthY: .42, blush: [.62, .14] },
  '🐢': { dash: [1.12, .55], body: '#b6c46a', shape: { w: .94, h: .82, hb: .84, n: 2.5, t: .06 }, back: shell, marks: () => belly('#e2e09a'), nose: y => two(.045, y, .02, .02, CI.ink), mouthY: .18 },
  '🦔': { dash: [1.12, .48], body: '#f8cfa3', shape: { w: .96, h: .82, hb: .84, n: 2.4, t: .12 }, tuft: 1, back: b => { wreath(b, 25, -2.2, 2.2, .37, '#b27a51', .16); for (let i = -4; i <= 4; i++) if (i) on(b, i * .38, () => ink(() => { c.moveTo(0, .0); c.lineTo(.02, -.1); }, LW * .8), .4, -.04); both(b, .92, earRound('#f8cfa3', .19), 1, .02); }, marks: () => dot(0, .24, .31, .27, '#fff0de'), nose: nose(), blush: [.56, .16] },
  '🦦': { body: '#b98a66', shape: { w: 1.08, h: .88, hb: .9, n: 2.7, t: .06 }, tuft: 1, back: b => both(b, .95, earRound('#b98a66', .17)), marks: () => { two(.24, .32, .34, .28, '#f3d9ba'); belly('#f3d9ba', .95, .56, .5); }, nose: nose(NOSE, .15, .1), whisk: true },
  '🐥': { body: '#fbd368', shape: { w: 1.02, h: .9, hb: .9, n: 2.4, t: .1 }, merge: [['#fbd368', b => on(b, 0, () => { e(-.1, -.1, .06, .15, -.4); e(.01, -.15, .065, .18); e(.12, -.09, .06, .14, .45); }, 2, .02)]], back: b => both(b, 1.7, wing('#f3bd4b', .19, .38), 2.4), marks: () => belly('#fdeaa9'), nose: beak(), mouth: null },
  '🐳': { body: '#8fb9c4', shape: { w: 1.16, h: .84, hb: .84, n: 2.7, t: .06 }, back: (b, t) => { on(b, 0, () => { for (const s of [-1, 1]) { const h = .3 + .03 * Math.sin(t * 5 + s); ink(() => { c.moveTo(0, .05); c.quadraticCurveTo(0, -h, s * .16, -h); }); part(() => { c.moveTo(s * .16, -h - .12); c.quadraticCurveTo(s * .16 + .11, -h + .04, s * .16, -h + .07); c.quadraticCurveTo(s * .16 - .11, -h + .04, s * .16, -h - .12); }, '#cfe5e6', 0, 0); } }, 1.4); both(b, 1.9, wing('#79a5b1', .18, .4, .55), 1.8); }, marks: () => { dot(0, 1.02, 1.05, .66, '#fdf1e2'); for (const x of [-.5, -.25, 0, .25, .5]) ink(() => { c.moveTo(x, .62 + x * x * .25); c.lineTo(x * 1.05, .78); }, LW * .75); }, nose: null, mouth: 'w', mouthY: .1, eye: { x: .55, y: -.02 }, blush: [.72, .18] },
  '🦒': { dash: [1.3, .5], body: '#f9cf80', shape: { w: .96, h: .9, hb: .94, n: 2.6, t: -.02 }, tuft: 1, back: b => { both(b, .34, () => { part(() => { c.moveTo(-.055, .1); c.lineTo(-.05, -.3); c.lineTo(.05, -.3); c.lineTo(.055, .1); c.closePath(); }, '#f9cf80'); part(() => e(0, -.34, .11, .1), '#a56c47'); }, 1.2); both(b, 1.02, earSide('#f9cf80'), 1.5); }, marks: () => { for (const [x, y, r] of [[-.8, -.5, .2], [.72, -.62, .22], [-.98, .12, .16], [.98, .05, .17], [-.85, .72, .2], [.86, .68, .19], [-.28, -.86, .14]]) fill(() => { c.moveTo(x + r, y); c.quadraticCurveTo(x + r * .8, y + r, x, y + r * .9); c.quadraticCurveTo(x - r * 1.1, y + r * .6, x - r * .9, y - r * .2); c.quadraticCurveTo(x - r * .4, y - r * 1.1, x + r * .5, y - r * .8); c.closePath(); }, '#d79655'); dot(0, .52, .56, .42, '#ffeac6'); }, nose: () => two(.14, .3, .032, .042, CI.ink), mouthY: .44, blush: [.62, .16] },
  '🦋': { dash: [1.5, .75], body: '#c4a3bd', shape: { w: .92, h: .86, hb: .9, n: 2.3 }, tuft: 1, back: (b, t) => { const f = .85 + .15 * Math.sin(t * 5); both(b, 2.02, () => { c.scale(1, f); part(() => e(0, -.24, .34, .38), '#f6ab93'); dot(0, -.28, .16, .18, '#ffd9c6'); }, 1, .18); both(b, 1.14, () => { c.scale(1, f); part(() => e(0, -.38, .46, .52), '#fbb765'); dot(0, -.44, .25, .28, '#ffdf9f'); dot(0, -.44, .1, .11, '#f08d62'); }, 1, .18); both(b, .3, antenna('#fbb765'), 2.4); }, marks: () => belly('#e5cfe0'), nose: null, mouthY: .1 },
  '🐝': { dash: [1.25, .5], body: '#fbca55', shape: { w: 1.06, h: .88, hb: .92, n: 2.5, t: .06 }, back: (b, t) => { both(b, .82, () => { c.rotate(Math.sin(t * 26) * .08); part(() => leafPath(.3, .72), '#fdf6ea'); }, 1, .03); both(b, .28, antenna('#a8683f'), 2.4); }, marks: () => { c.lineCap = 'butt'; c.strokeStyle = '#8f6148'; c.lineWidth = .19; for (const y of [.52, .92]) { c.beginPath(); c.moveTo(-1.4, y - .1); c.quadraticCurveTo(0, y + .14, 1.4, y - .1); c.stroke(); } }, nose: null, mouthY: .06, eye: { y: -.14 }, blush: [.6, .1] }
};
const FALLBACK = { body: '#d9c7b0', shape: { w: 1, h: .9, hb: .9, n: 2.4 }, marks: () => {}, nose: nose() };
const get = key => A[key] || FALLBACK;

// Ruheform als Radien, passend zu den Hautpunkten in jelly.js
const shapes = new Map();
CI.shapeOf = key => {
  if (shapes.has(key)) return shapes.get(key);
  const { w, h, hb, n, t = 0 } = get(key).shape, out = new Float64Array(N), best = new Float64Array(N).fill(9), p = 2 / n;
  for (let k = 0; k < 7200; k++) {
    const a = k / 7200 * TAU, cs = Math.cos(a), sn = Math.sin(a), y = Math.sign(sn) * Math.abs(sn) ** p * (sn > 0 ? hb : h), x = Math.sign(cs) * Math.abs(cs) ** p * w * (1 + t * y);
    const q = (Math.atan2(y, x) / TAU + 1) % 1 * N, i = Math.round(q) % N, d = Math.abs(q - Math.round(q));
    if (d < best[i]) { best[i] = d; out[i] = Math.hypot(x, y); }
  }
  shapes.set(key, out); return out;
};

function eyes(sp, f) {
  const { x = .46, y = -.08, s = 1 } = sp.eye || {}, big = LW > .055 ? 1.2 : 1, rx = .062 * s * big, ry = .085 * s * big;
  for (const k of [-1, 1]) {
    const X = k * x;
    if (f.squint) ink(() => { c.moveTo(X + k * .1, y - .08); c.lineTo(X - k * .07, y); c.lineTo(X + k * .1, y + .08); }, LW * 1.1);
    else if (f.asleep) ink(() => { c.moveTo(X - .1, y); c.quadraticCurveTo(X, y + .1, X + .1, y); }, LW * 1.1);
    else if (f.wide) { dot(X, y, rx * 1.55, ry * 1.45, CI.ink); dot(X - rx * .45, y - ry * .5, rx * .5, ry * .45, '#fff'); }
    else if (f.mood === 5) ink(() => { c.moveTo(X - .1, y + .05); c.quadraticCurveTo(X, y - .13, X + .1, y + .05); }, LW * 1.15);
    else {
      const low = f.mood === 1 ? .5 : f.mood === 2 ? .75 : 1;
      dot(X, y + ry * (1 - low), rx, Math.max(ry * low * (1 - f.blink), .018), CI.ink);
      if (low < 1) ink(() => { c.moveTo(X - .1, y - .02 + (k < 0 ? .03 : -.01)); c.lineTo(X + .1, y - .02 + (k < 0 ? -.01 : .03)); }, LW);
    }
  }
}
function mouth(sp, f, ny) {
  if (sp.mouth === null) return;
  const y = sp.mouthY ?? ny + .2, m = f.mood, stem = sp.nose && sp.mouthY == null;
  if (stem) ink(() => { c.moveTo(0, ny + .06); c.lineTo(0, y); });
  if (f.wide) { const p = () => e(0, y + .07, .07, .09); fill(p, '#c9574c'); ink(p); return; }
  if (m >= 4) {
    const w = m === 5 ? .19 : .15, h = m === 5 ? .24 : .16, p = () => { c.moveTo(-w, y); c.quadraticCurveTo(0, y + .05, w, y); c.quadraticCurveTo(w * .9, y + h, 0, y + h); c.quadraticCurveTo(-w * .9, y + h, -w, y); c.closePath(); };
    fill(p, '#c9574c'); c.save(); c.beginPath(); p(); c.clip(); dot(0, y + h, w * .65, h * .42, '#f79a8c'); c.restore(); ink(p); return;
  }
  if (m === 1) ink(() => { c.moveTo(-.11, y + .07); c.quadraticCurveTo(0, y - .03, .11, y + .07); });
  else if (m === 2) ink(() => { c.moveTo(-.11, y + .03); c.quadraticCurveTo(-.05, y - .02, 0, y + .03); c.quadraticCurveTo(.05, y + .08, .11, y + .03); });
  else if (sp.mouth === 'w') ink(() => { c.moveTo(-.3, y); c.quadraticCurveTo(-.13, y + .1, 0, y - .04); c.quadraticCurveTo(.13, y + .1, .3, y); });
  else ink(() => { c.moveTo(-.12, y); c.quadraticCurveTo(0, y + .09, .12, y); });
  if (sp.teeth) { const p = () => c.rect(-.045, y + .055, .09, .08); fill(p, '#fff'); ink(p, LW * .7); }
}

/* b: { R, rad(θ), trace(ctx), rot, flop, m, ox, oy, wig }, f: Gesichtsausdruck */
CI.drawAnimal = function (ctx, key, b, f, t) {
  c = ctx;
  const sp = get(key), R = b.R, [m0, m1, m2, m3] = b.m, ox = b.ox / R, oy = b.oy / R;
  LW = Math.max(.05, 1.7 / R);
  const body = () => { c.save(); c.scale(1 / R, 1 / R); b.trace(c); c.restore(); };
  const merge = [...(sp.merge || []), ...(sp.tuft ? [[sp.body, tuft]] : [])];
  c.save(); c.scale(R, R);
  if (sp.back) sp.back(b, t);
  // Gemeinsame Kontur: erst alles kräftig umranden, dann die Flächen darüberlegen
  ink(() => { body(); }, LW * 2); for (const [, p] of merge) ink(() => p(b, t), LW * 2);
  for (const [col, p] of merge) fill(() => p(b, t), col);
  fill(body, sp.body);
  c.save(); c.beginPath(); body(); c.clip();
  c.save(); c.translate(ox * .6, oy * .6); c.rotate(b.rot); c.transform(m0, m1, m2, m3, 0, 0); sp.marks(); if (sp.tuft) hair(); c.restore();
  c.beginPath(); c.rect(-3, -3, 6, 6); c.save(); c.translate(-.02, -.15); body(); c.restore(); c.fillStyle = SHADE; c.fill('evenodd');
  c.restore();
  // Gesicht
  c.save(); c.translate(ox, oy); c.rotate(b.rot); c.transform(m0, m1, m2, m3, 0, 0);
  const [bx, by] = sp.blush || [.62, .2], ny = .1;
  two(bx, by, .135, .115, sp.blushCol || BLUSH);
  if (sp.whisk) for (const s of [-1, 1]) for (const d of [0, .1]) ink(() => { c.moveTo(s * .42, .3 + d); c.lineTo(s * .62, .27 + d * 1.5); }, LW * .75);
  mouth(sp, f, ny); if (sp.nose) sp.nose(ny); eyes(sp, f);
  c.restore();
  c.restore();
};

// Kleine Wackelstriche neben den Ohren, bei Bewegung länger. Liegen hinter allen Figuren.
CI.drawWiggle = function (ctx, b) {
  if (b.R < 26) return;
  c = ctx; LW = Math.max(.05, 1.7 / b.R);
  const [a, d] = get(b.key).dash || [1.12, .34], w = .5 + .5 * Math.min(1, b.wig || 0);
  c.save(); c.translate(b.x, b.y); c.scale(b.R, b.R);
  for (const s of [-1, 1]) on(b, a * s, k => { ink(() => { c.moveTo(-.13 * w, -d - .02); c.quadraticCurveTo(0, -d - .08, .13 * w, -d - .02); }, LW * .8); ink(() => { c.moveTo(k * (.13 * w + .1), -d + .03); c.lineTo(k * (.13 * w + .12), -d + .045); }, LW * .8); }, 1.6, 0);
  c.restore();
};

/* ---- Blätter, Beeren und Kringel ---- */
const leaf = (col, dark) => { const p = () => { c.moveTo(-.9, -.15); c.bezierCurveTo(-.5, -.75, .45, -.7, .6, .3); c.bezierCurveTo(-.1, .6, -.75, .4, -.9, -.15); c.closePath(); }; fill(p, col); c.save(); c.beginPath(); p(); c.clip(); fill(() => { c.moveTo(-.9, -.15); c.quadraticCurveTo(0, -.1, .6, .3); c.lineTo(.4, 1); c.lineTo(-1, .8); }, dark); c.restore(); ink(p, .085); ink(() => { c.moveTo(-.3, -.08); c.quadraticCurveTo(.4, .1, .95, .85); }, .085); };
const oak = (col, dark) => { const p = () => { c.moveTo(-.75, 0); c.bezierCurveTo(-.7, -.4, -.4, -.45, -.3, -.28); c.bezierCurveTo(-.2, -.62, .2, -.58, .2, -.3); c.bezierCurveTo(.4, -.5, .95, -.4, .95, 0); c.bezierCurveTo(.95, .4, .4, .5, .2, .3); c.bezierCurveTo(.2, .58, -.2, .62, -.3, .28); c.bezierCurveTo(-.4, .45, -.7, .4, -.75, 0); c.closePath(); }; fill(p, col); c.save(); c.beginPath(); p(); c.clip(); c.fillStyle = dark; c.fillRect(-1, 0, 2, 1); c.restore(); ink(p, .085); ink(() => { c.moveTo(-1.15, .05); c.quadraticCurveTo(-.6, -.04, .5, 0); }, .085); };
const DOODLES = [
  () => leaf('#f0ab45', '#e0912f'), () => oak('#fbb84e', '#ef9645'), () => oak('#c0c94e', '#a3ab3a'), () => leaf('#e5a95c', '#d29143'),
  () => { ink(() => { c.moveTo(-.9, .6); c.quadraticCurveTo(.1, .5, .25, -.55); c.moveTo(-.25, .38); c.quadraticCurveTo(.2, .25, .6, .1); }, .085); for (const [x, y] of [[.27, -.62], [.72, .06]]) { fill(() => e(x, y, .24), '#dd5a43'); dot(x - .07, y - .07, .07, .06, '#f39a80'); ink(() => e(x, y, .24), .085); } },
  () => { ink(() => { c.moveTo(-.2, -.1); c.quadraticCurveTo(.4, .05, .95, .55); }, .085); for (const [x, y, r] of [[-.5, -.15, .1], [.3, -.42, 1.05], [.1, .4, -.35]]) { fill(() => e(x, y, .4, .2, r), '#b7b843'); ink(() => e(x, y, .4, .2, r), .085); } },
  () => { ink(() => e(0, 0, .34), .1); }, () => { ink(() => e(0, 0, .2), .1); }
];
CI.doodleCount = DOODLES.length;
CI.drawDoodle = (ctx, i, x, y, s, rot) => { c = ctx; c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); DOODLES[i % DOODLES.length](); c.restore(); };
CI.animalKeys = Object.keys(A);
CI.animalColor = key => get(key).body;
CI.tint = tint;
})();
