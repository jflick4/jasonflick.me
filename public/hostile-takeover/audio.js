// Hostile Takeover: all sound is synthesised on the fly. Starts on the first tap.
(function () {
  let C = null, out = null, noise = null, on = true, last = {};
  const now = () => C.currentTime;
  function init() {
    if (C || !on) return; try { C = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const comp = C.createDynamicsCompressor(); out = C.createGain(); out.gain.value = .5; out.connect(comp).connect(C.destination);
    noise = C.createBuffer(1, C.sampleRate, C.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const env = (v, a, d, t = now()) => { const g = C.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(out); return g; };
  function tone(f0, f1, d, v = .2, type = 'sine', delay = 0) { const t = now() + delay, o = C.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); o.connect(env(v, .005, d, t)); o.start(t); o.stop(t + d + .05); }
  function hiss(f, d, v = .2, q = 1, type = 'bandpass') { const t = now(), s = C.createBufferSource(), b = C.createBiquadFilter(); s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(env(v, .003, d)); s.start(t, Math.random() * .5, d + .1); }
  // Office mumbling: a buzzy voice through two moving formants.
  function yell(pitch = 1, v = .16) { const t = now(), o = C.createOscillator(), n = 2 + Math.floor(Math.random() * 3), d = n * .11; o.type = 'sawtooth'; const f = 150 * pitch * (.85 + Math.random() * .4); o.frequency.setValueAtTime(f, t); for (let i = 1; i <= n; i++) o.frequency.linearRampToValueAtTime(f * (.8 + Math.random() * .6), t + i * .11); const g = env(v, .02, d); for (const [a, b] of [[420, 900], [1100, 2100]]) { const q = C.createBiquadFilter(); q.type = 'bandpass'; q.Q.value = 7; q.frequency.setValueAtTime(a, t); for (let i = 1; i <= n; i++) q.frequency.linearRampToValueAtTime(a + Math.random() * (b - a), t + i * .11); o.connect(q).connect(g); } o.start(t); o.stop(t + d + .1); }
  const FX = {
    hit: p => { tone(170 * p, 50, .13, .32, 'triangle'); hiss(900 * p, .06, .22); }, big: () => { tone(120, 32, .32, .5, 'triangle'); hiss(500, .16, .3); }, swing: () => hiss(700 + Math.random() * 500, .12, .05, 2),
    turn: () => { tone(60, 34, 1.1, .6); hiss(300, .9, .35, .7, 'lowpass'); [196, 233, 294].forEach(f => tone(f, f, .9, .15, 'sawtooth', .12)); },
    boom: () => { tone(100, 26, .5, .55); hiss(260, .4, .5, .6, 'lowpass'); }, squeak: () => { tone(700, 1500, .07, .16, 'square'); tone(1400, 800, .09, .13, 'square', .08); }, throw: () => hiss(1400, .1, .07, 1.5), cash: () => { hiss(3200, .035, .09, 2); }, staple: () => { hiss(2600, .025, .13, 3); tone(900, 300, .03, .06, 'square'); },
    thunk: () => { tone(90, 60, .2, .35, 'sine'); hiss(400, .15, .25, .7, 'lowpass'); }, block: () => { tone(320, 210, .07, .22, 'square'); hiss(1800, .05, .15); }, ring: () => { for (let i = 0; i < 4; i++) tone(i % 2 ? 1050 : 880, i % 2 ? 1050 : 880, .05, .09, 'square', i * .055); },
    flash: () => tone(2400, 5200, .25, .1), zzz: () => { tone(150, 80, .7, .2, 'sawtooth'); }, heal: () => [523, 659, 784].forEach((f, i) => tone(f, f, .14, .1, 'triangle', i * .06)), fired: () => { tone(300, 1500, .7, .2, 'sawtooth'); }, stamp: () => { tone(140, 60, .1, .45, 'square'); }, slip: () => tone(1200, 300, .28, .12, 'sine'), poof: () => hiss(900, .25, .2, .6),
    slam: () => { tone(80, 22, .7, .7); hiss(180, .6, .6, .5, 'lowpass'); }, ko: () => { yell(.8 + Math.random() * .7, .2); }, yell: () => yell(.8 + Math.random() * .6, .1), fall: () => tone(900, 120, 1.1, .16, 'triangle'),
    place: () => { tone(420, 620, .06, .16, 'triangle'); }, erase: () => tone(500, 220, .08, .14, 'triangle'), no: () => { tone(190, 150, .13, .16, 'square'); }, tap: () => tone(800, 700, .03, .08, 'triangle'),
    go: () => { [392, 392, 523].forEach((f, i) => { tone(f, f, i === 2 ? .4 : .12, .2, 'sawtooth', i * .15); tone(f * 1.5, f * 1.5, i === 2 ? .4 : .12, .12, 'square', i * .15); }); }, win: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) => { tone(f, f, .22, .17, 'triangle', i * .13); tone(f / 2, f / 2, .22, .12, 'sawtooth', i * .13); }), lose: () => [392, 370, 349, 262].forEach((f, i) => tone(f, i === 3 ? 180 : f * .97, i === 3 ? .8 : .28, .18, 'sawtooth', i * .3)),
  };
  window.SFX = {
    unlock() { init(); if (C && C.state === 'suspended') C.resume().catch(() => {}); },
    play(k, p = 1) { if (!C || !on || C.state !== 'running') return; const t = now(), gap = k === 'ko' ? .12 : k === 'yell' ? .5 : .035; if (last[k] && t - last[k] < gap) return; last[k] = t; try { FX[k](p); } catch (e) { } },
    set on(v) { on = v; if (out) out.gain.value = v ? .5 : 0; }, get on() { return on; },
  };
})();
