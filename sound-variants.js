// Alternative Klänge zur Auswahl. Wird nur von der Sound-Demo geladen, nicht vom Spiel.
// Gefällt eine Variante, wandert ihre Zeile nach sound.js. Name = Klang + "_B" oder "_C".
CI.soundVariants = ({ tone, noise, wood, tuba, boing, plop, pop, env, rnd, ctx, out }) => {
  // Stimme: Sägezahn durch einen wandernden Vokal-Filter ("wau", "oh", "mja")
  const voice = (t, dur, pitch, vowel, vol = .5, q = 3) => {
    const ac = ctx(), o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), n = 64, P = new Float32Array(n), V = new Float32Array(n);
    for (let i = 0; i < n; i++) { P[i] = pitch(i / (n - 1)); V[i] = vowel(i / (n - 1)); }
    o.type = 'sawtooth'; o.frequency.setValueCurveAtTime(P, t, dur); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueCurveAtTime(V, t, dur);
    env(g, t, dur, vol, .03); o.connect(f); f.connect(g); g.connect(out()); o.start(t); o.stop(t + dur + .02);
  };
  const kazoo = (t, f, dur, vol = .16) => tone(t, dur, x => f * (1 + .03 * Math.sin(x * dur * 40)), vol, 'square', .02, 900);
  const pizz = (t, f, vol = .34) => { tone(t, .22, x => f * (1 - .02 * x), vol, 'triangle', .003, 1100); noise(t, .02, () => 500, 1, vol * .3, .002); };
  const drum = (t, f = 130, vol = .4) => tone(t, .2, x => f * (1 - .45 * Math.sqrt(x)), vol, 'sine', .003);
  const pfft = (t, dur, vol = .3) => { let j = 1; tone(t, dur, x => { if (Math.random() < .3) j = rnd(.75, 1.25); return (95 - 35 * x) * j; }, vol, 'sawtooth', .01, 480); noise(t, dur, () => 420, 1.5, vol * .3, .02); };
  const bubble = (t, f, vol = .32) => tone(t, .09, x => f * (1 + 1.1 * x), vol, 'sine', .006);
  const seq = (t, step, list, play) => list.forEach((f, i) => f && play(t + i * step, f));
  return {
    click_B: t => pizz(t, 220, .3), click_C: t => drum(t, 190, .34),
    join_B: t => seq(t, .07, [180, 240, 320], bubble), join_C: t => voice(t, .3, x => 170 + 90 * Math.sin(x * 3), x => 420 + 700 * Math.sin(x * 3), .55),
    leave_B: t => { pfft(t, .3, .26); pop(t + .3, 200, .3); }, leave_C: t => seq(t, .08, [320, 240, 170], bubble),
    poke_B: t => voice(t, .2, x => 260 - 80 * x, x => 900 - 400 * x, .6), poke_C: t => { drum(t, 210, .4); bubble(t + .07, 260, .26); },
    grab_B: t => { noise(t, .22, x => 420 + 260 * Math.sin(x * 25), 2.2, 1.6, .02); }, grab_C: t => voice(t, .22, x => 190 + 120 * x, x => 380 + 300 * x, .5),
    fling_B: t => { noise(t, .3, x => 220 + 560 * Math.sin(x * 3.1), 1.6, .3, .06); plop(t + .24, 150, .26); }, fling_C: t => voice(t, .5, x => 330 - 170 * x + 14 * Math.sin(x * 40), x => 760 - 340 * x, .5),
    squish_B: t => bubble(t, rnd(150, 210), .26), squish_C: t => { drum(t, 150, .26); noise(t, .05, () => 300, 2, .12); },
    slide_B: (t, up = 1) => { pizz(t, up ? 196 : 262, .26); pizz(t + .08, up ? 262 : 196, .26); }, slide_C: t => noise(t, .24, x => 260 + 380 * Math.sin(x * 3), 1.2, .3, .06),
    tick_B: t => tone(t, .07, x => 250 * (1 + .8 * x), .3, 'sine', .003), tick_C: t => pizz(t, 180, .28),
    windup_B: t => tone(t, .42, x => 110 + 130 * x + 10 * Math.sin(x * 70), .26, 'triangle', .02), windup_C: t => { for (let i = 0; i < 9; i++) drum(t + i * .048, 120 + i * 9, .14 + i * .025); },
    winner_B: t => { seq(t, .11, [196, 247, 294, 392], (a, f) => wood(a, f, .32, .4)); boing(t + .46, 130, .28, .8); }, winner_C: t => { seq(t, .13, [196, 196, 262], (a, f) => kazoo(a, f, .11)); kazoo(t + .42, 330, .55, .2); drum(t + .42, 110, .4); },
    myTurn_B: t => { voice(t, .16, () => 220, () => 600, .5); voice(t + .2, .34, x => 262 + 50 * Math.sin(x * 3), x => 500 + 400 * Math.sin(x * 3), .55); }, myTurn_C: t => { drum(t, 160); drum(t + .14, 160); boing(t + .3, 140, .34, .6); },
    wah_B: t => { pfft(t, .55, .34); drum(t + .56, 100, .36); }, wah_C: t => voice(t, .7, x => 230 * (1 - .4 * x), x => 820 - 480 * x, .6),
    glug_B: (t, p = 1) => wood(t, [131, 165, 196, 247, 294][p - 1], .36, .3), glug_C: (t, p = 1) => { boing(t, 90 + 22 * p, .3, .3); },
    hover_B: (t, p = 1) => pizz(t, 120 + 26 * p, .16), hover_C: (t, p = 1) => bubble(t, 130 + 30 * p, .15),
    energy1_B: t => { voice(t, 1.1, x => 150 + 60 * Math.sin(x * 3) - 50 * x, x => 380 + 480 * Math.sin(x * 3), .6, 2); }, energy1_C: t => { for (let i = 0; i < 2; i++) { voice(t + i * .75, .38, x => 82 + 8 * Math.sin(x * 60), () => 260, .6, 2); noise(t + .4 + i * .75, .28, x => 520 - 200 * x, 2, .16, .08); } },
    energy2_B: t => voice(t, .6, x => 175 - 45 * x, x => 520 - 180 * x, .6, 2), energy2_C: t => seq(t, .2, [165, 147, 123], (a, f) => pizz(a, f, .34)),
    energy3_B: t => { voice(t, .2, () => 175, () => 420, .5); voice(t + .24, .3, x => 160 + 30 * x, x => 420 + 160 * x, .5); }, energy3_C: t => { boing(t, 120, .28, .3); boing(t + .28, 120, .28, .4); },
    energy4_B: t => { seq(t, .1, [196, 247, 294], pizz); drum(t + .3, 140); voice(t + .3, .3, x => 260 + 80 * x, x => 520 + 420 * x, .5); }, energy4_C: t => seq(t, .12, [196, 262, 330], (a, f) => kazoo(a, f, .15)),
    energy5_B: t => { voice(t, .75, x => 170 + 230 * Math.sin(x * 2.6), x => 420 + 800 * Math.sin(x * 2.6), .7); seq(t + .65, .08, [262, 330, 392, 523], (a, f) => wood(a, f, .28, .4)); }, energy5_C: t => { for (let i = 0; i < 6; i++) drum(t + i * .07, 110 + i * 18, .32); seq(t + .45, .11, [196, 262, 330, 392], (a, f) => kazoo(a, f, .12, .14)); boing(t + .9, 120, .32, .8); },
    finale_B: t => { const b = .25; seq(t, b, [196, 0, 247, 247, 294, 0, 247, 0, 262, 0, 220, 220, 294, 0, 0, 0, 392], (a, f) => kazoo(a, f, .19, .13)); for (let i = 0; i < 16; i++) i % 2 ? pop(t + i * b, 330, .16) : drum(t + i * b, 105, .4); boing(t + 16 * b, 130, .32, .8); },
    finale_C: t => { const b = .25; seq(t, b, [262, 330, 392, 330, 294, 349, 440, 349, 262, 330, 392, 523, 392, 294, 262, 0, 262], (a, f) => pizz(a, f, .3)); for (let i = 0; i < 8; i++) drum(t + i * 2 * b, i % 2 ? 98 : 131, .32); wood(t + 16 * b, 392, .34, .6); }
  };
};
