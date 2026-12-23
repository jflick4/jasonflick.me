// Every sound is made here, there are no audio files.
let ac, out, music, on = true, timer, step = 0;
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
function note(f, t, d, type, v, to = out) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(to); o.start(t); o.stop(t + d + 0.02); return o; }
function hiss(t, d, v, f) { const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * d), ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length); const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; q.type = "highpass"; q.frequency.value = f; g.gain.value = v; s.connect(q); q.connect(g); g.connect(music); s.start(t); }
const CH = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 59, 64], [55, 59, 62, 66]];
function beat() {
  if (!on || !ac || ac.state !== "running" || document.hidden) return; const t = ac.currentTime + 0.03, bar = Math.floor(step / 8) % 4, k = step % 8, c = CH[bar];
  if (k === 0) c.forEach((n, i) => note(hz(n), t + i * 0.02, 2.4, "triangle", 0.05, music)); if (k === 0 || k === 5) note(hz(c[0] - 24), t, 0.5, "sine", 0.22, music);
  if (k === 0 || k === 4) { const o = note(110, t, 0.18, "sine", 0.3, music); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); } if (k % 2) hiss(t, 0.05, 0.05, 7000); if (k === 4) hiss(t, 0.14, 0.09, 1800);
  if (Math.random() < 0.32) note(hz(c[Math.floor(Math.random() * 4)] + 12), t, 0.6, "sine", 0.06, music); step++;
}
export const sound = {
  wake() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = on ? 0.5 : 0; out.connect(ac.destination); music = ac.createGain(); music.gain.value = 0.55; music.connect(out); timer = setInterval(beat, 330); } if (ac.state === "suspended") ac.resume(); } catch (e) { /* no audio here, the game plays silent */ } },
  set(v) { on = v; if (out) out.gain.value = v ? 0.5 : 0; }, get on() { return on; },
  play(k) {
    if (!ac || !on) return; const t = ac.currentTime;
    ({ tap: () => note(520 + Math.random() * 160, t, 0.09, "triangle", 0.2), buy: () => [0, 4, 7].forEach((n, i) => note(hz(72 + n), t + i * 0.05, 0.18, "triangle", 0.2)), open: () => [0, 4, 7, 12, 16].forEach((n, i) => note(hz(64 + n), t + i * 0.08, 0.5, "triangle", 0.22)), no: () => note(150, t, 0.14, "square", 0.07), gold: () => [12, 16, 19, 24].forEach((n, i) => note(hz(64 + n), t + i * 0.06, 0.3, "square", 0.07)), turn: () => note(880, t, 0.12, "square", 0.08), jump: () => { const o = note(300, t, 0.2, "triangle", 0.2); o.frequency.exponentialRampToValueAtTime(720, t + 0.16); }, bag: () => [19, 24].forEach((n, i) => note(hz(64 + n), t + i * 0.06, 0.18, "square", 0.06)), cans: () => { for (let i = 0; i < 6; i++) { note(900 + Math.random() * 1600, t + i * 0.06, 0.12, "square", 0.06); hiss(t + i * 0.06, 0.05, 0.12, 3000); } }, bark: () => [0, 0.2].forEach((d) => { const o = note(420, t + d, 0.13, "sawtooth", 0.14); o.frequency.exponentialRampToValueAtTime(140, t + d + 0.12); }), coin: () => [0, 7, 12, 19].forEach((n, i) => note(hz(76 + n), t + i * 0.07, 0.4, "sine", 0.14)), caught: () => { const o = note(400, t, 0.7, "sawtooth", 0.13); o.frequency.exponentialRampToValueAtTime(70, t + 0.65); } })[k]?.();
  },
};
