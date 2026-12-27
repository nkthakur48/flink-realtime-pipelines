// All sound is synthesised. Nothing plays until the first key press or click.
const sound = (() => {
  let ac, master, band, station = 0, rhythm, lead, filter, engine, engineGain, noise, next = 0, step = 0;
  const remember = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } }; // storage can be blocked
  let muted = remember('muted') === 'true';
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  function tone(f, t, len, vol, type = 'triangle', out = filter, slide) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + .02);
  }
  function hiss(t, len, vol, freq) {
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    s.buffer = noise; f.type = 'highpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    s.connect(f).connect(g).connect(filter); s.start(t, Math.random()); s.stop(t + len);
  }
  // one note through a filter that sweeps from one pitch to another
  function pluck(f, t, len, vol, wave, type, from, to, q, out = filter) {
    const o = ac.createOscillator(), w = ac.createBiquadFilter(), g = ac.createGain();
    o.type = wave; o.frequency.value = f; w.type = type; w.Q.value = q;
    w.frequency.setValueAtTime(from, t); w.frequency.exponentialRampToValueAtTime(to, t + len * .7);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .005); g.gain.setValueAtTime(vol, t + len * .6); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(w).connect(g).connect(out); o.start(t); o.stop(t + len + .02);
  }
  function amp(push, cab, vol) { // a guitar amp: overdrive, then a speaker that rolls off the fizz
    const a = ac.createWaveShaper(), c = ac.createBiquadFilter(), g = ac.createGain();
    a.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * push)); a.oversample = '4x'; c.type = 'lowpass'; c.frequency.value = cab; g.gain.value = vol;
    a.connect(c).connect(g).connect(filter); return a;
  }
  const kick = (t, v = .75) => { tone(170, t, .16, v, 'sine', filter, 45); hiss(t, .012, .15, 3000); };
  const snare = (t, v = .3) => { hiss(t, .15, v, 1400); tone(220, t, .1, v * .8, 'triangle', filter, 140); };
  const power = (t, len, n, v) => [n, n + 7, n + 12].forEach(k => pluck(hz(k), t, len, v, 'sawtooth', 'lowpass', len > .2 ? 5000 : 1600, len > .2 ? 3000 : 500, 1, rhythm));

  // Rock, 164 bpm in E minor. Eighth-note chug, then open chords, then a lead riff.
  const ROCK = [[40, 40], [43, 45], [40, 40], [36, 38]], RIFF = [{ 0: 76, 3: 79, 6: 81, 8: 83, 11: 81, 14: 79 }, { 0: 79, 4: 81, 6: 79, 8: 76, 12: 74, 14: 71 }, { 0: 76, 3: 79, 6: 81, 8: 86, 11: 83, 14: 81 }, { 0: 79, 4: 83, 8: 81, 10: 83, 12: 86, 14: 88 }];
  function rock(t, bar, s, layers, S) {
    const root = ROCK[bar][s >> 3];
    if (s % 2 === 0) { pluck(hz(root), t, S * 1.8, .3, 'sawtooth', 'lowpass', 1400, 400, 2); hiss(t, .05, s % 4 ? .07 : .11, 7000); if (layers < 1 || (s % 8 && s !== 6)) power(t, S * 1.2, root, .12); }
    if ([0, 6, 8, 10].includes(s)) kick(t); if (s === 4 || s === 12) snare(t, .36); if (bar === 3 && s > 12) snare(t, .24);
    if (layers > 0 && s % 8 === 0) power(t, S * 5, root, .2);
    if (s === 0 && bar % 2 === 0) hiss(t, .9, .13, 4500); // crash cymbal
    const n = RIFF[bar][s]; if (layers > 1 && n) pluck(hz(n), t, S * 2.6, .3, 'sawtooth', 'lowpass', 5000, 2500, 1, lead);
  }
  // Pop, 132 bpm: Am, F, C, G over four on the floor.
  const POP = [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]], HOOK = [{ 0: 76, 3: 76, 6: 79, 10: 76, 12: 74 }, { 0: 72, 3: 72, 6: 76, 10: 74, 12: 72 }, { 0: 76, 3: 76, 6: 79, 10: 84, 12: 79 }, { 0: 74, 3: 74, 6: 79, 10: 74, 14: 71 }];
  function pop(t, bar, s, layers, S) {
    const [root, ...chord] = POP[bar];
    if (s % 4 === 0) kick(t); if (s === 4 || s === 12) snare(t, .26);
    hiss(t, s % 4 === 2 ? .12 : .03, s % 4 === 2 ? .14 : .05, 8000);
    if (s % 4) pluck(hz(root - (s % 4 === 3 ? 0 : 12)), t, S * .9, .34, 'sawtooth', 'lowpass', 1800, 300, 4); // bass ducks out of the kick's way
    if (layers > 0 && [0, 3, 6, 8, 11, 14].includes(s)) chord.forEach(n => [-.07, .07].forEach(d => pluck(hz(n + 12 + d), t, S * 1.7, .06, 'sawtooth', 'lowpass', 5000, 900, 1)));
    const n = HOOK[bar][s]; if (layers > 1 && n) { pluck(hz(n + 12), t, S * 2.4, .1, 'square', 'lowpass', 6000, 1800, 1); tone(hz(n), t, S * 2.4, .1); }
  }
  // Hip hop, 148 bpm: half-time snare, sliding 808 and rolling hats.
  const SUB = [{ 0: [33, 5], 6: [33, 3], 11: [36, 4, 33] }, { 0: [33, 5], 6: [40, 3, 33], 12: [31, 4] }, { 0: [29, 5], 6: [29, 3], 11: [32, 4, 29] }, { 0: [28, 5], 6: [28, 3], 10: [40, 5, 28] }], BELL = [{ 0: 81, 3: 84, 6: 88, 10: 87, 12: 84 }, { 0: 81, 3: 84, 6: 88, 12: 91 }, { 0: 89, 3: 84, 6: 81, 10: 84, 12: 81 }, { 0: 80, 3: 83, 6: 88, 12: 86 }];
  function hiphop(t, bar, s, layers, S) {
    const low = SUB[bar][s], b = BELL[bar][s];
    if (low) { const f = hz(low[0] + 12); kick(t, .6); tone(f, t, low[1] * S, .5, 'sine', filter, low[2] && hz(low[2] + 12)); pluck(f, t, low[1] * S, .14, 'sawtooth', 'lowpass', 900, 200, 2); }
    if (s === 8) snare(t, .42);
    for (let k = 0, n = (bar === 1 && s === 14) || (bar === 3 && s > 11) ? 3 : 1; k < n; k++) hiss(t + k * S / n, .03, s % 4 ? .07 : .12, 8500);
    if (layers > 0 && b) { tone(hz(b), t, S * 4, .1, 'triangle'); tone(hz(b + 12), t, S * 3, .04, 'sine'); }
    if (layers > 1) { if (s === 0 || s === 6 || (bar % 2 && s === 12)) [0, 7, 12].forEach(d => pluck(hz([45, 45, 41, 40][bar] + 12 + d), t, S * 2, .1, 'sawtooth', 'lowpass', 3800, 900, 1)); if (s === 4 || s === 14) hiss(t, .06, .09, 2500); } // brass, rimshots
  }
  const STATIONS = [{ name: 'Rock', play: rock, bpm: 164 }, { name: 'Pop', play: pop, bpm: 132 }, { name: 'Hip hop', play: hiphop, bpm: 148 }];
  station = clamp(+remember('station') || 0, 0, STATIONS.length - 1);
  const FX = {
    pick: t => [69, 76, 81].forEach((n, i) => tone(hz(n), t + i * .07, .3, .16, 'square', master)),
    win: t => [69, 73, 76, 81, 85].forEach((n, i) => tone(hz(n), t + i * .1, .7, .15, 'triangle', master)),
    fail: t => [57, 53, 48].forEach((n, i) => tone(hz(n), t + i * .2, .6, .16, 'sawtooth', master)),
    wrong: t => tone(150, t, .4, .2, 'square', master, 80),
    bump: t => { tone(110, t, .22, .4, 'sine', master, 40); hiss(t, .15, .25, 900); },
    drop: t => tone(1100, t, .16, .035, 'sine', master, 700),
    shut: t => { tone(90, t, 1.2, .5, 'sine', master, 30); hiss(t, .5, .2, 400); },
    siren: t => { for (let i = 0; i < 6; i++) tone(i % 2 ? 660 : 880, t + i * .22, .24, .1, 'square', master); },
    save: t => { hiss(t, .06, .3, 3000); hiss(t + .1, .08, .25, 2000); tone(hz(81), t + .05, .5, .12, 'triangle', master); },
    crash: t => { tone(420, t, 1.8, .22, 'sawtooth', master, 24); hiss(t, .9, .3, 300); },
    whoosh: t => tone(200, t, 1.6, .1, 'sine', master, 1400),
  };
  return {
    start() {
      if (ac) return;
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = muted ? 0 : .55; const limit = ac.createDynamicsCompressor(); limit.threshold.value = -10; limit.ratio.value = 8; limit.attack.value = .003; limit.release.value = .12; master.connect(limit).connect(ac.destination);
      filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 9000; rhythm = amp(9, 3600, .2); lead = amp(6, 4800, .13); band = ac.createGain(); filter.connect(band).connect(master);
      noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      noise.getChannelData(0).forEach((_, i, a) => a[i] = Math.random() * 2 - 1);
      engine = ac.createOscillator(); engine.type = 'sawtooth'; engineGain = ac.createGain(); engineGain.gain.value = 0;
      const ef = ac.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 420;
      engine.connect(ef).connect(engineGain).connect(master); engine.start();
      next = ac.currentTime + .1;
    },
    fx(name) { if (ac) FX[name](ac.currentTime); },
    names: STATIONS.map(s => s.name), station: () => station, muted: () => muted,
    tune(i = station + 1) { station = i % STATIONS.length; step = 0; remember('station', station); if (ac) next = ac.currentTime + .1; },
    mute() { muted = !muted; remember('muted', muted); if (ac) master.gain.value = muted ? 0 : .55; },
    // layers: -1 silence, 0 bass and drums, 1 adds chords, 2 adds the tune
    frame(speed, inTunnel, layers, running) {
      if (!ac) return;
      const t = ac.currentTime;
      engine.frequency.setTargetAtTime(42 + speed * 2.6, t, .05);
      engineGain.gain.setTargetAtTime(running ? .035 + speed * .0012 : 0, t, .1);
      filter.frequency.setTargetAtTime(inTunnel ? 420 : 9000, t, .15);
      band.gain.setTargetAtTime(layers < 0 ? 0 : 1, t, .04); // a power cut stops held notes too
      if (next < t) next = t + .05; // the tab was asleep
      if (layers < 0) next = t + .2;
      while (next < t + .15) {
        const { play, bpm } = STATIONS[station], S = 60 / bpm / 4; play(next, (step >> 4) % 4, step % 16, layers, S); step++; next += S;
      }
    },
  };
})();
