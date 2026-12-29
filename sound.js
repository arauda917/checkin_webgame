// Cartoon-Sounds, im Browser erzeugt. Eigene Dateien im Ordner sounds/ ersetzen den jeweiligen Klang.
// Leitlinie: tief, rund, kurz. Grundtöne bleiben unter ca. 700 Hz, ein Tiefpass nimmt alles Schrille weg.
window.CI = window.CI || {};
CI.createSound = function (muted) {
  'use strict';
  let ac = null, bus = null, noiseBuf = null, fileBus = null;
  const files = {}, playing = new Set();           // eigene Aufnahmen und was davon gerade läuft
  // Hintergrundmusik (sounds/music.mp3): eine Endlosschleife, die nur ein- und ausgeblendet wird
  const MUSIC_LOUDNESS = .019;                     // mittlere Lautstärke, bewusst leise
  let music = null, musicWanted = false, musicSrc = null, musicOut = null, duckUntil = 0, duckTimer = null;
  function prepareMusic(buf) {
    const x = buf.getChannelData(0); let e = 0, first = 0, last = x.length - 1;
    for (let i = 0; i < x.length; i++) e += x[i] * x[i];
    while (first < last && Math.abs(x[first]) < .003) first++;
    while (last > first && Math.abs(x[last]) < .003) last--;
    const rms = Math.sqrt(e / x.length);
    return rms < .0005 ? null : { buf, from: first / buf.sampleRate, to: (last + 1) / buf.sampleRate, gain: Math.min(1, MUSIC_LOUDNESS / rms) };
  }
  function syncMusic() {
    if (!music || !ac) return;
    const on = musicWanted && !muted && Date.now() >= duckUntil;
    if (!musicSrc) {
      if (!on) return;
      musicOut = ac.createGain(); musicOut.gain.value = 0; musicOut.connect(ac.destination);
      musicSrc = ac.createBufferSource(); musicSrc.buffer = music.buf; musicSrc.loop = true; musicSrc.loopStart = music.from; musicSrc.loopEnd = music.to;
      musicSrc.connect(musicOut); musicSrc.start(0, music.from);
    }
    const g = musicOut.gain, now = ac.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(on ? music.gain : 0, now + (on ? 1.5 : .8));
  }
  const MAX_SECONDS = { tick: .25, hover: .5, squish: .7, click: 1.5, finale: 20 };
  const LEVEL = { hover: .15, tick: .25, slide: .3, click: .35, squish: .5, poke: .65, grab: .5, fling: .6 };
  const POPS = ['squish', 'poke', 'grab', 'fling'];   // sounds/pop-1.wav usw. gilt für alles, was die Tiere miteinander und mit dir tun
  const lastPlayed = {};
  const rnd = (a, b) => a + Math.random() * (b - a);

  function setup(ctx) {
    ac = ctx;
    bus = ac.createGain(); bus.gain.value = 1.5;
    // sanfte Sättigung: gibt tiefen Tönen Obertöne, damit sie auch auf Handy-Lautsprechern zu hören sind
    const sat = ac.createWaveShaper(), curve = new Float32Array(1025);
    for (let i = 0; i <= 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(2.6 * x + .25) - Math.tanh(.25); }
    sat.curve = curve; sat.oversample = '2x';
    const out = ac.createGain(); out.gain.value = .8;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = .4;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .16;
    // kleiner, weicher Raum
    const len = Math.floor(ac.sampleRate * .5), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let y = 0;
      for (let i = 0; i < len; i++) { y += ((Math.random() * 2 - 1) - y) * .25; d[i] = y * Math.pow(1 - i / len, 3); }
    }
    const rev = ac.createConvolver(); rev.buffer = ir;
    const wet = ac.createGain(); wet.gain.value = .22;
    bus.connect(sat); sat.connect(lp); lp.connect(comp); lp.connect(rev); rev.connect(wet); wet.connect(comp); comp.connect(out); out.connect(ac.destination);
    // Eigene Dateien laufen an den Effekten vorbei, damit sie klingen wie aufgenommen
    fileBus = ac.createDynamicsCompressor(); fileBus.threshold.value = -4; fileBus.ratio.value = 12; fileBus.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const n = noiseBuf.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  }
  function env(g, t, dur, vol, attack = .006) {
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(vol, .0002), t + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  }
  // fn(x) liefert die Tonhöhe in Hz, x läuft von 0 bis 1
  function tone(t, dur, fn, vol, type = 'sine', attack, lowpass) {
    const o = ac.createOscillator(), g = ac.createGain(), n = Math.max(8, Math.ceil(dur * 220));
    const c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = Math.max(20, fn(i / (n - 1)));
    o.type = type; o.frequency.setValueCurveAtTime(c, t, dur);
    env(g, t, dur, vol, attack);
    let out = o;
    if (lowpass) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass; o.connect(f); out = f; }
    out.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + .02);
  }
  function noise(t, dur, fn, q, vol, attack) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), n = 32;
    const c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = fn(i / (n - 1));
    s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueCurveAtTime(c, t, dur);
    env(g, t, dur, vol, attack);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random() * .8); s.stop(t + dur + .02);
  }
  const wood = (t, f, vol = .3, dur = .34) => {           // Marimba
    tone(t, dur, () => f, vol, 'sine', .003); tone(t, dur * .3, () => f * 3.9, vol * .16, 'sine', .002);
  };
  const tuba = (t, f, dur, vol = .2, bend = 0) =>
    tone(t, dur, x => f * (1 + bend * x) * (1 + .012 * Math.sin(x * dur * 34)), vol, 'sawtooth', .03, 520);
  const boing = (t, f = 130, vol = .34, dur = .62) => {   // Maultrommel-Feder
    const w = x => f * (1 + .55 * Math.exp(-5 * x) * Math.sin(x * dur * 2 * Math.PI * 13) + .25 * x);
    tone(t, dur, w, vol, 'triangle', .004); tone(t, dur * .7, x => w(x) * 2.02, vol * .22, 'sine', .004);
  };
  const plop = (t, f = 170, vol = .34) => tone(t, .13, x => f * (1 + 1.5 * x * x), vol, 'sine', .004);
  const pop = (t, f = 300, vol = .36) => { tone(t, .11, x => f * Math.pow(.22, x), vol, 'sine', .002); noise(t, .03, () => 700, 1, vol * .3, .002); };

  const LIB = {
    click: t => pop(t, rnd(210, 250), .24),
    join: t => { plop(t, rnd(130, 190), .3); boing(t + .09, rnd(105, 150), .16, .4); },
    leave: t => { tone(t, .28, x => 260 - 170 * x, .2, 'triangle'); pop(t + .24, 220, .26); },
    poke: t => { noise(t, .12, x => 260 + 420 * Math.sin(x * Math.PI), 3.5, .3); boing(t + .02, rnd(110, 175), .3, .5); },
    grab: t => { noise(t, .16, x => 220 + 380 * x, 4, .24); tone(t, .16, x => 150 + 110 * x, .24, 'triangle'); },
    fling: (t, p = .5) => boing(t, 95 + 60 * p, .22 + .2 * p, .5 + .35 * p),
    squish: (t, p = .5) => {
      noise(t, .1 + .08 * p, x => 320 + 420 * Math.sin(x * Math.PI) + 110 * Math.sin(x * 21), 3.5, .16 + .26 * p);
      tone(t, .12, x => (210 - 40 * p) * (1 - .4 * x), .1 + .16 * p, 'triangle');
    },
    whoosh: t => noise(t, .42, x => 180 + 520 * Math.sin(x * Math.PI), 1.4, .22, .09),
    slide: (t, up = 1) => tone(t, .2, x => up ? 170 + 170 * x : 340 - 170 * x, .2, 'triangle', .02),
    tick: (t, p = .5) => { tone(t, .05, x => (300 + 130 * p) * (1 - .4 * x), .26, 'triangle', .001); noise(t, .02, () => 900, 2, .14, .001); },
    windup: t => { for (let i = 0; i < 5; i++) tone(t + i * .075, .06, x => 150 + i * 24 + 40 * x, .24, 'triangle', .004); },
    winner: t => {                                       // Ta-daaa
      [174.6, 220, 261.6].forEach(f => tuba(t, f, .13, .11));
      [174.6, 220, 261.6, 349.2].forEach(f => tuba(t + .17, f, .85, .11));
      tuba(t + .17, 87.3, .85, .2); noise(t + .17, .5, () => 900, .5, .07, .01);
      boing(t + .3, 120, .2, .7);
    },
    myTurn: t => { wood(t, 196, .3); wood(t + .12, 261.6, .3); wood(t + .24, 392, .34, .5); plop(t + .42, 180, .2); },
    wah: t => {                                          // müde Posaune
      tuba(t, 185, .24, .2); tuba(t + .26, 174.6, .24, .2); tuba(t + .52, 164.8, .75, .22, -.12);
    },
    glug: (t, p = 1) => { plop(t, 95 + 30 * p, .36); noise(t, .06, () => 320 + 60 * p, 5, .12); },
    hover: (t, p = 1) => tone(t, .07, x => (105 + 28 * p) * (1 + .25 * x), .13, 'sine', .004),
    energy1: t => {                                      // Luft raus und Gähnen
      tone(t, .95, x => 250 * Math.pow(.3, x) * (1 + .05 * Math.sin(x * 60)), .24, 'triangle', .03);
      noise(t, .8, x => 520 - 340 * x, 1.2, .1, .05); tone(t + .95, .16, x => 85 - 25 * x, .28, 'sine');
    },
    energy2: t => { tuba(t, 146.8, .22, .2); tuba(t + .25, 130.8, .45, .2, -.05); },
    energy3: t => { tuba(t, 130.8, .14, .18); wood(t + .16, 196, .28); tuba(t + .32, 130.8, .14, .18); wood(t + .46, 196, .28); },
    energy4: t => { [196, 246.9, 293.7, 392].forEach((f, i) => wood(t + i * .1, f, .3, .4)); boing(t + .42, 140, .2, .45); },
    energy5: t => {
      tone(t, .55, x => 90 + 260 * x * x, .24, 'triangle', .02);
      [196, 261.6, 329.6, 392, 523.3].forEach((f, i) => wood(t + .42 + i * .075, f, .28, .45));
      [196, 261.6, 329.6].forEach(f => tuba(t + .82, f, .6, .1)); boing(t + .85, 110, .26, .8);
    },
    finale: t => {                                       // Umpta-Tanz, passt zum Hüpfen der Tiere (120 bpm)
      const b = .25, bass = [98, 98, 130.8, 98, 87.3, 98, 130.8, 98];
      bass.forEach((f, i) => { tuba(t + i * 2 * b, f, .2, .22); if (i < 7) { wood(t + (i * 2 + 1) * b, 196, .13, .16); wood(t + (i * 2 + 1) * b, 246.9, .13, .16); } });
      [[0, 392], [1, 392], [2, 440], [3, 392], [4, 329.6], [6, 392], [8, 349.2], [9, 349.2], [10, 392], [11, 349.2], [12, 293.7], [13, 329.6], [14, 392]]
        .forEach(([i, f]) => wood(t + i * b, f, .24, .36));
      [196, 246.9, 293.7, 392].forEach(f => tuba(t + 16 * b, f, .7, .09)); tuba(t + 16 * b, 98, .7, .22); boing(t + 16.6 * b, 120, .26, .8);
    }
  };
  const MIN_GAP = { squish: .085, tick: .028, hover: .05, join: .06, fling: .08 };

  // Lautstärke angleichen und Stille am Anfang überspringen
  function prepare(name, buf) {
    let peak = 0, first = -1;
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i])); }
    if (peak < .001) return null;
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > peak * .03) { if (first < 0 || i < first) first = i; break; } }
    return { buf, start: Math.max(0, first / buf.sampleRate - .005), gain: Math.min(6, (LEVEL[name] || .75) / peak) };
  }
  function playFile(name, arg, t) {
    const list = files[name], f = list[Math.floor(Math.random() * list.length)];
    let rate = 1, vol = f.gain;
    if (name === 'glug' || name === 'hover') rate = .82 + .09 * (arg || 1);              // höher je voller
    else if (name === 'tick') rate = .9 + .2 * (arg ?? .5);
    else if (name === 'squish') { rate = rnd(.9, 1.12); vol *= .45 + .55 * (arg ?? .5); }
    else if (name === 'poke' || name === 'grab' || name === 'fling') rate = rnd(.92, 1.08);
    else if (name === 'slide' && arg === 0) rate = .85;
    const dur = Math.min(MAX_SECONDS[name] || 4, (f.buf.duration - f.start) / rate);
    const s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = f.buf; s.playbackRate.value = rate;
    g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(vol, t + Math.max(0, dur - .04)); g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(g); g.connect(fileBus); s.start(t, f.start); s.stop(t + dur + .01);
    const entry = { name, s }; playing.add(entry); s.onended = () => playing.delete(entry);
  }

  const api = {
    get muted() { return muted; },
    set muted(v) { muted = v; if (v) api.stop(); syncMusic(); },
    get hasMusic() { return !!music; },
    music(on) { if (on !== musicWanted) { musicWanted = on; syncMusic(); } },
    // Musik kurz zurücknehmen, z. B. während der Schlussmelodie
    duck(seconds) { clearTimeout(duckTimer); duckUntil = seconds ? Date.now() + seconds * 1000 : 0; syncMusic(); if (seconds) duckTimer = setTimeout(syncMusic, seconds * 1000 + 30); },
    musicState: () => ({ loaded: !!music, wanted: musicWanted, running: !!musicSrc, gain: musicOut ? +musicOut.gain.value.toFixed(3) : 0, from: music && +music.from.toFixed(2), to: music && +music.to.toFixed(2) }),
    stop(name) { for (const p of playing) if (!name || p.name === name) { try { p.s.stop(); } catch {} playing.delete(p); } },
    // sounds/list.json entsteht beim Veröffentlichen und nennt alle eigenen Dateien
    async load(dir = 'sounds/') {
      try {
        const res = await fetch(dir + 'list.json', { cache: 'no-cache' }); if (!res.ok) return [];
        const decoder = new OfflineAudioContext(1, 1, 44100), loaded = [];
        await Promise.all((await res.json()).map(async file => {
          const stem = file.replace(/\.[^.]+$/, '').trim().toLowerCase();        // "poke.mp3", "poke-2.mp3"
          const name = Object.keys(LIB).find(n => stem === n.toLowerCase() || new RegExp('^' + n + '[-_ ]\\d+$', 'i').test(stem));
          const isMusic = /^(music|musik)$/.test(stem);
          const isPop = /^pop([-_ ]\d+)?$/.test(stem);
          if (!name && !isMusic && !isPop) return;
          try {
            const data = await (await fetch(dir + encodeURIComponent(file), { cache: 'no-cache' })).arrayBuffer();
            const buf = await decoder.decodeAudioData(data);
            if (isMusic) { music = prepareMusic(buf); if (music) { loaded.push(file); syncMusic(); } return; }
            let used = false;
            for (const n of isPop ? POPS : [name]) { const f = prepare(n, buf); if (f) { (files[n] ||= []).push(f); used = true; } }
            if (used) loaded.push(file);
          } catch {}                                        // defekte Datei: der erzeugte Klang bleibt
        }));
        return loaded;
      } catch { return []; }
    },
    names: Object.keys(LIB),
    // Weitere Klänge aus denselben Bausteinen ergänzen, siehe sound-variants.js
    extend(make) { Object.assign(LIB, make({ tone, noise, wood, tuba, boing, plop, pop, env, rnd, ctx: () => ac, out: () => bus })); },
    // Browser erlauben Ton erst nach einer Berührung oder Taste
    unlock() {
      try {
        if (!ac) setup(new (window.AudioContext || window.webkitAudioContext)());
        if (ac.state !== 'running') ac.resume();
        syncMusic();
      } catch {}
    },
    play(name, arg) {
      if (muted || !ac || ac.state !== 'running') return;
      const now = ac.currentTime;
      if (now - (lastPlayed[name] ?? -9) < (MIN_GAP[name] || .03)) return;
      lastPlayed[name] = now;
      try { files[name] ? playFile(name, arg, now + .005) : LIB[name](now + .005, arg); } catch {}
    },
    // Für Tests: einen Klang ohne Lautsprecher berechnen
    async render(name, arg, seconds = 2) {
      const keep = [ac, bus, noiseBuf, fileBus];
      const off = new OfflineAudioContext(1, 44100 * seconds, 44100);
      setup(off); LIB[name](.01, arg); [ac, bus, noiseBuf, fileBus] = keep;
      return (await off.startRendering()).getChannelData(0);
    }
  };
  return api;
};
