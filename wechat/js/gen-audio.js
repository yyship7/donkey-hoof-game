// 由 build-wechat.js 从 src/audio.js 生成，不要直接改
module.exports = function (window, document) {
/* 修驴蹄 — audio.js : window.Sfx
 * Every sound is synthesized with Web Audio (noise buffers, filters, waveshapers, oscillators, envelopes).
 * Safe no-op when AudioContext is missing. Call Sfx.unlock() from a touchstart/pointerdown (every tap is fine).
 */
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : {};
  var AC = W.AudioContext || W.webkitAudioContext;
  var ctx = null, master = null, sfxBus = null, loopBus = null;
  var white = null, crackle = null, crunchCurve = null;
  var muted = false, MASTER = 0.75, EPS = 0.0001;
  var loops = {}, lastHit = {}, watchdog = null;

  function ok() { return !!ctx && !muted; }
  function now() { return ctx.currentTime + 0.006; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp01(v) { v = +v; return v > 0 ? (v < 1 ? v : 1) : 0; }
  function lerp(r, s) { return r[0] + (r[1] - r[0]) * s; }
  // true if the key fired less than `sec` ago (rate limiter for spammable one-shots)
  function limited(key, sec) {
    var t = ctx.currentTime, l = lastHit[key];
    if (l !== undefined && t - l < sec && t >= l) return true;
    lastHit[key] = t; return false;
  }

  /* ---------- building blocks ---------- */
  function gain(v) { var g = ctx.createGain(); g.gain.value = v; return g; }
  function filt(type, f, Q) {
    var b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f;
    if (Q !== undefined) b.Q.value = Q; return b;
  }
  function wire(list) { for (var i = 0; i < list.length - 1; i++) list[i].connect(list[i + 1]); }
  // attack/hold/decay envelope on an AudioParam; returns end time
  function env(p, t, a, peak, d, hold) {
    hold = hold || 0;
    p.setValueAtTime(EPS, t);
    p.linearRampToValueAtTime(peak, t + a);
    if (hold) p.setValueAtTime(peak, t + a + hold);
    p.exponentialRampToValueAtTime(EPS, t + a + hold + d);
    return t + a + hold + d;
  }
  // disconnect a one-shot's nodes once its source has finished
  function cleanup(src, nodes) {
    src.onended = function () { for (var i = 0; i < nodes.length; i++) { try { nodes[i].disconnect(); } catch (e) { } } };
  }
  /* noise burst: o = {t, buf, rate, f:[{type,f,Q,to}], g, a, d, hold, shape, dest} */
  function burst(o) {
    var t = o.t, buf = o.buf || white, s = ctx.createBufferSource();
    s.buffer = buf; s.playbackRate.value = o.rate || 1;
    var chain = [s];
    if (o.shape) { var ws = ctx.createWaveShaper(); ws.curve = crunchCurve; ws.oversample = '2x'; chain.push(ws); }
    var end = t + (o.a || 0.002) + (o.hold || 0) + o.d;
    (o.f || []).forEach(function (fd) {
      var b = filt(fd.type, fd.f, fd.Q);
      if (fd.to) { b.frequency.setValueAtTime(fd.f, t); b.frequency.exponentialRampToValueAtTime(fd.to, fd.at ? t + fd.at : end); }
      chain.push(b);
    });
    var g = gain(0); chain.push(g, o.dest || sfxBus);
    wire(chain);
    env(g.gain, t, o.a || 0.002, o.g, o.d, o.hold);
    s.start(t, Math.random() * (buf.duration - 1.2));
    s.stop(end + 0.03);
    cleanup(s, chain.slice(0, -1));
    return g;
  }
  /* tone: o = {t, type, f, to, at, g, a, d, hold, detune, lp, dest} */
  function tone(o) {
    var t = o.t, osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.at || ((o.a || 0.003) + o.d)));
    if (o.detune) osc.detune.value = o.detune;
    var chain = [osc];
    if (o.lp) chain.push(filt('lowpass', o.lp, 0.7));
    var g = gain(0); chain.push(g, o.dest || sfxBus);
    wire(chain);
    var end = env(g.gain, t, o.a || 0.003, o.g, o.d, o.hold);
    osc.start(t); osc.stop(end + 0.03);
    cleanup(osc, chain.slice(0, -1));
    return osc;
  }

  /* ---------- buffers ---------- */
  function makeNoise(sec) {
    var sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * 0.9;
    return b;
  }
  // sparse fibrous ticks: random-amplitude micro bursts (the "grain" of scraping horn / mud crackle)
  function makeCrackle(sec, density) {
    var sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    var i = 0, k, peak = 0;
    for (k = 0; k < n; k++) d[k] = (Math.random() * 2 - 1) * 0.025;
    while (true) {
      i += 1 + Math.floor(-Math.log(1 - Math.random()) * sr / density);
      if (i >= n) break;
      var a = Math.pow(Math.random(), 1.6) * (Math.random() < 0.5 ? -1 : 1);
      var len = 2 + Math.random() * 22;
      for (k = 0; k < len * 3 && i + k < n; k++) d[i + k] += a * (Math.random() * 2 - 1) * Math.exp(-k / len);
    }
    for (k = 0; k < n; k++) if (Math.abs(d[k]) > peak) peak = Math.abs(d[k]);
    for (k = 0; k < n; k++) d[k] *= 0.95 / peak;
    return b;
  }
  function makeCurve(k) {
    var n = 1024, c = new Float32Array(n), norm = Math.tanh(k);
    for (var i = 0; i < n; i++) { var x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(k * x) / norm; }
    return c;
  }

  /* ---------- context ---------- */
  function init() {
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new AC(); } catch (e2) { ctx = null; return; } }
    try {
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3.5;
      comp.attack.value = 0.004; comp.release.value = 0.2;
      var hp = filt('highpass', 35, 0.7);
      master = gain(muted ? 0 : MASTER);
      sfxBus = gain(1); loopBus = gain(1);
      sfxBus.connect(master); loopBus.connect(master);
      wire([master, hp, comp, ctx.destination]);
      white = makeNoise(3);
      crackle = makeCrackle(3, 900);
      crunchCurve = makeCurve(3);
      watchdog = setInterval(function () { // fade loops the game forgot to stop
        var t = Date.now();
        for (var n in loops) if (loops[n].on && t - loops[n].last > 220) stopLoop(n);
      }, 120);
      if (W.document && W.document.addEventListener) {
        W.document.addEventListener('visibilitychange', function () {
          if (!ctx) return;
          if (W.document.hidden) { for (var n in loops) stopLoop(n); try { ctx.suspend(); } catch (e) { } }
          else resume();
        });
      }
    } catch (e) { ctx = null; }
  }
  function resume() {
    if (ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted') && ctx.resume) {
      try { var p = ctx.resume(); if (p && p.catch) p.catch(function () { }); } catch (e) { }
    }
  }
  var unlockedOnce = false;
  function unlock() {
    if (!AC) return;
    if (!ctx) init();
    if (!ctx) return;
    resume();
    if (!unlockedOnce) { // iOS: play a silent buffer inside the gesture
      unlockedOnce = true;
      try { var s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); } catch (e) { }
    }
  }

  /* ---------- continuous loops ---------- */
  // layer: buf w|c, rate range, filters [{type, f range, Q}], g, spike (random grain bursts), shape (crunch saturation)
  var LOOPS = {
    knife: { max: 0.55, jit: 0.45, layers: [
      { buf: 'w', rate: [0.9, 1.15], f: [{ type: 'highpass', f: [700, 1300], Q: 0.7 }, { type: 'bandpass', f: [2200, 4800], Q: 1.1 }], g: 0.5 },
      { buf: 'c', rate: [0.55, 1.8], shape: 1, spike: 1, f: [{ type: 'bandpass', f: [1600, 3800], Q: 0.9 }], g: 1.1 },
      { buf: 'c', rate: [0.5, 1.2], spike: 1, f: [{ type: 'bandpass', f: [480, 950], Q: 1.3 }], g: 1.05 }
    ] },
    brush: { max: 0.5, jit: 0.4, layers: [
      { buf: 'w', rate: [0.85, 1.1], f: [{ type: 'bandpass', f: [1300, 3400], Q: 0.7 }], g: 0.55 },
      { buf: 'w', rate: [1, 1], f: [{ type: 'highpass', f: [5000, 7500], Q: 0.5 }], g: 0.12 },
      { buf: 'c', rate: [0.35, 0.9], spike: 1, f: [{ type: 'lowpass', f: [450, 1100], Q: 9 }], g: 1.3 }
    ] },
    rasp: { max: 0.6, jit: 0.25, am: { type: 'sawtooth', rate: [32, 120], depth: 0.85 }, layers: [
      { buf: 'w', rate: [0.9, 1.2], f: [{ type: 'highpass', f: [900, 1400], Q: 0.7 }, { type: 'bandpass', f: [1800, 3900], Q: 1.5 }], g: 0.8 },
      { buf: 'c', rate: [0.8, 1.7], shape: 1, spike: 1, f: [{ type: 'bandpass', f: [2600, 5200], Q: 1.1 }], g: 0.8 }
    ] },
    pick: { max: 0.55, jit: 0.5, layers: [
      { buf: 'w', rate: [0.9, 1.1], f: [{ type: 'bandpass', f: [1100, 2300], Q: 3 }], g: 0.7 },
      { buf: 'c', rate: [0.4, 0.95], spike: 1, f: [{ type: 'lowpass', f: [650, 1300], Q: 9 }], g: 1.3 }
    ] }
  };
  function buildLoop(name) {
    var def = LOOPS[name], L = { def: def, on: false, last: 0, sp: 0, layers: [] };
    L.out = gain(0);
    L.am = gain(1);
    L.am.connect(L.out); L.out.connect(loopBus);
    if (def.am) { // periodic amplitude modulation (rasp teeth)
      L.lfo = ctx.createOscillator(); L.lfo.type = def.am.type; L.lfo.frequency.value = def.am.rate[0];
      L.am.gain.value = 1 - def.am.depth / 2;
      var depth = gain(def.am.depth / 2); L.lfo.connect(depth); depth.connect(L.am.gain); L.lfo.start();
    }
    def.layers.forEach(function (ld) {
      var s = ctx.createBufferSource(), buf = ld.buf === 'c' ? crackle : white;
      s.buffer = buf; s.loop = true; s.playbackRate.value = ld.rate[0];
      var chain = [s], fl = [];
      if (ld.shape) { var ws = ctx.createWaveShaper(); ws.curve = crunchCurve; chain.push(ws); }
      ld.f.forEach(function (fd) { var b = filt(fd.type, fd.f[0], fd.Q); fl.push(b); chain.push(b); });
      var g = gain(ld.g); chain.push(g, L.am);
      wire(chain);
      s.start(0, Math.random() * (buf.duration - 0.1));
      L.layers.push({ d: ld, src: s, fl: fl, g: g });
    });
    loops[name] = L;
    return L;
  }
  function loop(name, speed) {
    if (!ctx || !LOOPS[name]) return;
    var L = loops[name] || buildLoop(name), def = L.def, t = ctx.currentTime;
    speed = clamp01(speed);
    L.sp += (speed - L.sp) * 0.35; // smooth frame-to-frame drag noise
    var s = L.sp;
    L.last = Date.now(); L.on = true;
    var target = muted || s < 0.01 ? 0 : def.max * Math.pow(s, 0.6) * (1 - def.jit * Math.random());
    L.out.gain.setTargetAtTime(target, t, 0.022);
    if (L.lfo) L.lfo.frequency.setTargetAtTime(lerp(def.am.rate, s) * rnd(0.9, 1.1), t, 0.05);
    for (var i = 0; i < L.layers.length; i++) {
      var ly = L.layers[i], d = ly.d;
      ly.src.playbackRate.setTargetAtTime(lerp(d.rate, s), t, 0.06);
      for (var j = 0; j < ly.fl.length; j++) ly.fl[j].frequency.setTargetAtTime(lerp(d.f[j].f, s) * rnd(0.93, 1.07), t, 0.05);
      if (d.spike) { // grain bursts: occasional loud crunchy flecks, more often when fast
        var spike = Math.random() < 0.05 + 0.25 * s;
        ly.g.gain.setTargetAtTime(d.g * (spike ? rnd(1.6, 2.3) : rnd(0.55, 1)), t, spike ? 0.006 : 0.02);
      }
    }
  }
  function stopLoop(name) {
    var L = loops[name];
    if (!ctx || !L) return;
    L.on = false; L.sp = 0;
    L.out.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  }

  /* ---------- one-shots ---------- */
  function nip(size) {
    if (!ok() || limited('nip', 0.055)) return;
    var s = clamp01(size === undefined ? 0.5 : size), t = now(), v = rnd(0.92, 1.08);
    burst({ t: t, f: [{ type: 'highpass', f: 3500, Q: 0.7 }], g: 0.38, a: 0.001, d: 0.014 });               // blade contact tick
    burst({ t: t, buf: crackle, rate: 2, shape: 1, f: [{ type: 'bandpass', f: 2400 * (1.15 - 0.4 * s) * v, Q: 0.8 }], g: 0.75, a: 0.002, hold: 0.015 + 0.03 * s, d: 0.05 + 0.06 * s }); // horn crunch
    burst({ t: t + 0.004, shape: 1, f: [{ type: 'bandpass', f: 1250 * v, Q: 1.2 }], g: 0.5, a: 0.001, d: 0.045 }); // snap body
    tone({ t: t, f: (150 - 40 * s) * v, to: 55, g: 0.32 + 0.22 * s, a: 0.002, d: 0.09 + 0.07 * s });       // jaw thump
  }
  function chunkDrop(size) {
    if (!ok() || limited('drop', 0.05)) return;
    var s = clamp01(size === undefined ? 0.5 : size), t = now() + rnd(0, 0.01);
    function hit(t0, k) {
      tone({ t: t0, f: (125 - 50 * s) * rnd(0.9, 1.1), to: 48, g: (0.3 + 0.3 * s) * k, a: 0.002, d: 0.1 + 0.1 * s });
      burst({ t: t0, f: [{ type: 'lowpass', f: 600, Q: 0.7 }], g: 0.35 * k, a: 0.001, d: 0.05 });
      tone({ t: t0, type: 'triangle', f: rnd(950, 1400) * (1.2 - 0.4 * s), to: 650, g: 0.11 * k * (1.2 - 0.5 * s), a: 0.001, d: 0.035 }); // little horn clack
      burst({ t: t0, f: [{ type: 'bandpass', f: rnd(1500, 2400), Q: 3 }], g: 0.5 * k, a: 0.001, d: 0.025 });
    }
    hit(t, 1);
    if (Math.random() < 0.75) hit(t + rnd(0.08, 0.13), 0.35); // small bounce
  }
  function curlRelease() {
    if (!ok() || limited('curl', 0.08)) return;
    var t = now(), s = ctx.createBufferSource(), hp = filt('highpass', 1200, 0.7), bp = filt('bandpass', rnd(2800, 3600), 0.9), g = gain(0);
    s.buffer = white; wire([s, hp, bp, g, sfxBus]);
    var tk = t, n = 7 + Math.floor(Math.random() * 3);
    g.gain.setValueAtTime(EPS, t);
    for (var k = 0; k < n; k++) { // irregular papery flutter
      var amp = 0.7 * (1 - k / (n + 1)) * rnd(0.5, 1);
      g.gain.linearRampToValueAtTime(amp, tk + 0.007);
      g.gain.linearRampToValueAtTime(amp * 0.05, tk + 0.03);
      tk += rnd(0.035, 0.06);
    }
    g.gain.linearRampToValueAtTime(EPS, tk + 0.03);
    bp.frequency.setValueAtTime(bp.frequency.value, t); bp.frequency.linearRampToValueAtTime(1900, tk);
    s.start(t, Math.random()); s.stop(tk + 0.06); cleanup(s, [s, hp, bp, g]);
    burst({ t: t, f: [{ type: 'lowpass', f: 900, Q: 0.7 }], g: 0.12, a: 0.06, d: 0.25 }); // soft air
  }
  function stonePop() {
    if (!ok() || limited('pop', 0.06)) return;
    var t = now(), v = rnd(0.92, 1.1);
    tone({ t: t, f: 210 * v, to: 760 * v, at: 0.045, g: 0.5, a: 0.002, d: 0.085 });              // juicy rising "bloop"
    burst({ t: t, f: [{ type: 'bandpass', f: 500, to: 2100, at: 0.05, Q: 4 }], g: 1.4, a: 0.002, d: 0.06 }); // wet suction
    tone({ t: t, f: 110, to: 60, g: 0.3, a: 0.002, d: 0.08 });                                      // body
    var tc = t + rnd(0.05, 0.07);
    burst({ t: tc, f: [{ type: 'highpass', f: 5000, Q: 0.7 }], g: 0.35, a: 0.0005, d: 0.006 });   // click
    tone({ t: tc, f: 3400 * v, g: 0.07, a: 0.001, d: 0.04 });                                       // stone tick
    tone({ t: tc + 0.014, f: 4700 * v, g: 0.04, a: 0.001, d: 0.03 });
  }
  function stoneTug(amount) {
    if (!ok() || limited('tug', 0.09)) return;
    var a = clamp01(amount === undefined ? 0.5 : amount), t = now();
    burst({ t: t, buf: crackle, rate: 0.6 + 0.6 * a, f: [{ type: 'bandpass', f: 500 + 900 * a, Q: 2.2 }], g: 1.6 + 2 * a, a: 0.01, hold: 0.04, d: 0.06 }); // grind
    var o = ctx.createOscillator(), bp = filt('bandpass', (950 + 700 * a) * rnd(0.9, 1.1), 8), g = gain(0);
    o.type = 'sawtooth'; o.frequency.setValueAtTime((30 + 50 * a) * rnd(0.85, 1.15), t);
    o.frequency.linearRampToValueAtTime((34 + 60 * a) * rnd(0.85, 1.15), t + 0.11);
    wire([o, bp, g, sfxBus]);
    var end = env(g.gain, t, 0.015, 0.8 * (0.4 + 0.6 * a), 0.07, 0.03);                         // creak (pulse train ringing a resonance)
    o.start(t); o.stop(end + 0.02); cleanup(o, [o, bp, g]);
  }
  function squelch() {
    if (!ok() || limited('squelch', 0.07)) return;
    var t = now(), v = rnd(0.85, 1.15);
    var s = ctx.createBufferSource(), bp = filt('bandpass', 350 * v, 6), g = gain(0);
    s.buffer = white; wire([s, bp, g, sfxBus]);
    bp.frequency.setValueAtTime(350 * v, t);
    bp.frequency.exponentialRampToValueAtTime(1300 * v, t + 0.08);
    bp.frequency.exponentialRampToValueAtTime(480 * v, t + 0.22);
    var end = env(g.gain, t, 0.012, 2.6, 0.17, 0.05);
    s.start(t, Math.random()); s.stop(end + 0.02); cleanup(s, [s, bp, g]);
    burst({ t: t, buf: crackle, rate: 0.5, f: [{ type: 'lowpass', f: 700, Q: 8 }], g: 1.1, a: 0.01, hold: 0.06, d: 0.14 }); // gooey grit
    for (var k = 0; k < 3; k++) { var tb = t + rnd(0.02, 0.2), fb = rnd(220, 380); tone({ t: tb, f: fb, to: fb * 2.1, g: 0.14, a: 0.002, d: 0.04 }); } // bubbles
  }
  function flinch() {
    if (!ok() || limited('flinch', 0.35)) return;
    var t = now(), v = rnd(0.92, 1.08);
    // snort: nasal noise burst with lip/nostril flutter
    var s = ctx.createBufferSource(), bp = filt('bandpass', 850 * v, 1.4), lp = filt('lowpass', 2600, 0.7), g = gain(0), am = gain(0.6);
    var fl = ctx.createOscillator(), fd = gain(0.4);
    fl.type = 'square'; fl.frequency.value = rnd(24, 34);
    s.buffer = white; wire([s, bp, lp, am, g, sfxBus]); fl.connect(fd); fd.connect(am.gain);
    bp.frequency.setValueAtTime(950 * v, t); bp.frequency.exponentialRampToValueAtTime(600 * v, t + 0.3);
    var end = env(g.gain, t, 0.015, 0.75, 0.22, 0.07);
    s.start(t, Math.random()); s.stop(end + 0.02); fl.start(t); fl.stop(end + 0.02);
    cleanup(s, [s, bp, lp, am, g, fd]); cleanup(fl, [fl]);
    if (Math.random() < 0.6) { // tiny voiced "hn!" squeak
      var o = ctx.createOscillator(), f1 = filt('bandpass', 900, 4), f2 = filt('bandpass', 2100, 6), og = gain(0);
      o.type = 'sawtooth'; o.frequency.setValueAtTime(560 * v, t + 0.04); o.frequency.exponentialRampToValueAtTime(430 * v, t + 0.2);
      wire([o, f1, og]); o.connect(f2); f2.connect(og); og.connect(sfxBus);
      var e2 = env(og.gain, t + 0.04, 0.015, 0.5, 0.11, 0.03);
      o.start(t + 0.04); o.stop(e2 + 0.02); cleanup(o, [o, f1, f2, og]);
    }
  }
  function bray() {
    if (!ok() || limited('bray', 1.2)) return;
    var t = now(), p = rnd(0.94, 1.06);
    var osc = ctx.createOscillator(), vib = ctx.createOscillator(), vg = gain(9 * p);
    osc.type = 'sawtooth'; vib.frequency.value = 6.5; vib.connect(vg); vg.connect(osc.frequency);
    var voice = gain(0), breath = gain(0), ns = ctx.createBufferSource(), nhp = filt('highpass', 900, 0.7);
    ns.buffer = white; wire([ns, nhp, breath]); osc.connect(voice);
    var sum = gain(1), lp = filt('lowpass', 3800, 0.7), out = gain(0.85);
    var Fq = [5, 7, 8], Fg = [1, 0.6, 0.3], F = [];
    for (var i = 0; i < 3; i++) {
      var b = filt('bandpass', 420 * p, Fq[i]), bg = gain(Fg[i]);
      voice.connect(b); breath.connect(b); wire([b, bg, sum]); F.push(b);
    }
    wire([sum, lp, out, sfxBus]);
    // hee (high, "ee" formants) <-> haw (low, "aw" formants), twice
    var syl = [
      { f: [560, 650], F: [420, 2050, 2950], d: 0.24, g: 0.7, n: 0.25 },
      { f: [330, 285], F: [760, 1150, 2600], d: 0.34, g: 1.0, n: 0.08 },
      { f: [580, 660], F: [420, 2050, 2950], d: 0.22, g: 0.65, n: 0.25 },
      { f: [320, 270], F: [740, 1120, 2550], d: 0.42, g: 0.95, n: 0.08 }
    ];
    var tt = t;
    for (i = 0; i < 3; i++) F[i].frequency.value = syl[0].F[i] * p;
    osc.frequency.setValueAtTime(syl[0].f[0] * p, t);
    voice.gain.setValueAtTime(EPS, t); breath.gain.setValueAtTime(EPS, t);
    syl.forEach(function (y) {
      osc.frequency.setTargetAtTime(y.f[0] * p, tt, 0.018);
      osc.frequency.setTargetAtTime(y.f[1] * p, tt + 0.05, y.d * 0.4);
      for (var j = 0; j < 3; j++) F[j].frequency.setTargetAtTime(y.F[j] * p, tt, 0.025);
      voice.gain.linearRampToValueAtTime(y.g, tt + 0.03);
      voice.gain.setValueAtTime(y.g, tt + y.d - 0.06);
      voice.gain.exponentialRampToValueAtTime(0.05, tt + y.d);
      breath.gain.linearRampToValueAtTime(y.n, tt + 0.03);
      breath.gain.linearRampToValueAtTime(0.01, tt + y.d);
      tt += y.d + 0.025;
    });
    voice.gain.exponentialRampToValueAtTime(EPS, tt + 0.05);
    breath.gain.linearRampToValueAtTime(0, tt + 0.05);
    osc.start(t); vib.start(t); ns.start(t, Math.random());
    var end = tt + 0.1; osc.stop(end); vib.stop(end); ns.stop(end);
    cleanup(osc, [osc, vib, vg, voice, breath, ns, nhp, sum, lp, out].concat(F));
  }
  var SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // pentatonic ladder from C5
  function ding(step) {
    if (!ok() || limited('ding', 0.07)) return;
    var i = Math.max(0, Math.min(10, Math.round(+step || 0))), f = 523.25 * Math.pow(2, SCALE[i] / 12), t = now();
    tone({ t: t, f: f, g: 0.17, a: 0.004, d: 0.9 });
    tone({ t: t, f: f * 1.004, g: 0.05, a: 0.004, d: 0.6 });
    tone({ t: t, f: f * 2, g: 0.045, a: 0.002, d: 0.35 });
    tone({ t: t, f: f * 4.2, g: 0.015, a: 0.001, d: 0.12 });
  }
  function sparkle(t, k) {
    var notes = [1318.5, 1568, 1760, 2093, 2637, 3136];
    notes.forEach(function (f, j) {
      var tj = t + j * 0.048 + rnd(0, 0.01);
      tone({ t: tj, f: f, g: 0.085 * k, a: 0.002, d: 0.35 });
      tone({ t: tj, f: f * 2.01, g: 0.02 * k, a: 0.001, d: 0.12 });
    });
    burst({ t: t, f: [{ type: 'highpass', f: 7000, Q: 0.7 }], g: 0.12 * k, a: 0.05, d: 0.45 });
  }
  function layerDone() {
    if (!ok() || limited('layer', 0.2)) return;
    var t = now();
    tone({ t: t, type: 'triangle', f: 659.25, g: 0.1, a: 0.005, d: 0.6 });
    sparkle(t, 1);
  }
  function complete() {
    if (!ok() || limited('complete', 1)) return;
    var t = now(), notes = [261.63, 329.63, 392, 523.25, 659.25], starts = [0, 0.11, 0.22, 0.33, 0.33];
    notes.forEach(function (f, i) { // warm detuned triangle+saw pad, arpeggiated into a held chord
      var ts = t + starts[i], hold = 0.95 - starts[i];
      tone({ t: ts, type: 'triangle', f: f, detune: -4, g: 0.085, a: 0.015, hold: hold, d: 0.6, lp: 2400 });
      tone({ t: ts, type: 'sawtooth', f: f, detune: 5, g: 0.03, a: 0.02, hold: hold, d: 0.5, lp: 1800 });
    });
    tone({ t: t + 0.33, f: 130.81, g: 0.2, a: 0.01, hold: 0.5, d: 0.8 });
    sparkle(t + 0.45, 0.6);
  }
  function ui() {
    if (!ok() || limited('ui', 0.03)) return;
    var t = now();
    tone({ t: t, f: 1250, to: 800, g: 0.12, a: 0.001, d: 0.05 });
    burst({ t: t, f: [{ type: 'highpass', f: 4000, Q: 0.7 }], g: 0.12, a: 0.0005, d: 0.006 });
  }
  function toolSelect() {
    if (!ok() || limited('tool', 0.05)) return;
    var t = now();
    tone({ t: t, type: 'triangle', f: 520, g: 0.12, a: 0.001, d: 0.045 });          // woody tok of the handle
    [2350, 3520, 5110].forEach(function (f, i) {                                     // metallic shing of the blade
      tone({ t: t + 0.012, f: f * rnd(0.98, 1.02), g: [0.05, 0.035, 0.02][i], a: 0.002, d: [0.2, 0.13, 0.08][i] });
    });
    burst({ t: t + 0.01, f: [{ type: 'bandpass', f: 6000, Q: 1.5 }], g: 0.25, a: 0.002, d: 0.06 });
  }
  function setMuted(m) {
    muted = !!m;
    if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : MASTER, ctx.currentTime, 0.03);
  }

  function guard(fn) { return function (a) { try { fn(a); } catch (e) { if (W.__SFX_STRICT) throw e; } }; }
  W.Sfx = {
    unlock: guard(unlock),
    setMuted: guard(setMuted),
    get muted() { return muted; },
    set muted(v) { setMuted(v); },
    loop: function (name, speed) { try { loop(name, speed); } catch (e) { if (W.__SFX_STRICT) throw e; } },
    stopLoop: guard(stopLoop),
    nip: guard(nip), chunkDrop: guard(chunkDrop), curlRelease: guard(curlRelease),
    stonePop: guard(stonePop), stoneTug: guard(stoneTug), squelch: guard(squelch),
    flinch: guard(flinch), bray: guard(bray), ding: guard(ding), layerDone: guard(layerDone),
    complete: guard(complete), ui: guard(ui), toolSelect: guard(toolSelect),
    _ctx: function () { return ctx; }
  };
})();

};
