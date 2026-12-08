// All sound is synthesised with Web Audio, so there are no files to license or load.
// Music: a slow, slightly detuned music box playing the public-domain "Shchedryk"
// (Carol of the Bells) ostinato over a falling bass, with wind and a low drone.
// To use a real track later: new Audio('music.mp3') and skip startMusic().

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
// Bb4 A4 Bb4 G4 in 3/4: quarter, eighth, eighth, quarter (beats)
const OSTINATO = [[70, 0, 1], [69, 1, 0.5], [70, 1.5, 0.5], [67, 2, 1]];
const BASS = [43, 41, 39, 38]; // G2 F2 Eb2 D2

export class Sound {
  constructor() { this.ctx = null; this.on = true; }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = 0.8; this.master.connect(ctx.destination);
    this.music = ctx.createGain(); this.music.gain.value = 0.55; this.music.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.verb = ctx.createConvolver(); this.verb.buffer = this.impulse(4.5, 2.2);
    const wet = ctx.createGain(); wet.gain.value = 0.55; this.verb.connect(wet); wet.connect(this.music);
    this.noiseBuf = this.makeNoise(2);
    this.startAmbience();
    this.bar = 0; this.barLen = 2.1; this.nextBar = ctx.currentTime + 0.6; this.tension = 0;
    this.timer = setInterval(() => this.schedule(), 120);
  }

  setMuted(m) { this.on = !m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05); }
  pause(p) { if (this.ctx) p ? this.ctx.suspend() : this.ctx.resume(); }
  setTension(k) { this.tension = k; }

  impulse(sec, decay) {
    const ctx = this.ctx, len = ctx.sampleRate * sec, b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }
  makeNoise(sec) {
    const ctx = this.ctx, b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  noise(dest, t, dur, type, freq, q, gain, attack = 0.005) {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
    return f;
  }
  tone(dest, t, freq, dur, gain, type = 'sine', attack = 0.004) {
    const ctx = this.ctx, o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }

  startAmbience() {
    const ctx = this.ctx;
    // Wind: looping noise through a slowly wandering band-pass
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.value = this.ambience === 'dusk' ? 0.085 : 0.05;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 320; lfo.connect(lg); lg.connect(f.frequency);
    s.connect(f); f.connect(g); g.connect(this.music); s.start(); lfo.start();
    // Drone: two detuned low saws, heavily filtered
    const df = ctx.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = 220;
    const dg = ctx.createGain(); dg.gain.value = 0.045; df.connect(dg); dg.connect(this.music); dg.connect(this.verb);
    for (const fr of [NOTE(31), NOTE(31) * 1.006, NOTE(38) * 0.997]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(df); o.start(); }
    this.droneGain = dg;
    if (this.city) this.startCity();
  }

  // Rainy avenue eight floors down: rain hiss, traffic rumble, wet tyres, horns, a far siren
  startCity() {
    const ctx = this.ctx;
    this.street = ctx.createGain(); this.street.gain.value = 1; this.street.connect(this.master);
    const loop = (type, freq, q, gain) => {
      const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.playbackRate.value = 0.5 + Math.random();
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = gain; s.connect(f); f.connect(g); g.connect(this.street); s.start();
      return g;
    };
    const dry = this.ambience === 'dusk';       // rooftop at dusk: no rain, the city far below
    if (!dry) {
      loop('highpass', 3500, 0.4, 0.05);        // rain on the sill and glass
      loop('bandpass', 1400, 0.5, 0.025);       // rain on the street below
    } else {
      // gusts: a second, slower wind band that swells now and then
      const gust = loop('bandpass', 300, 0.9, 0.0);
      const gl = ctx.createOscillator(); gl.frequency.value = 0.031; const gg = ctx.createGain(); gg.gain.value = 0.06;
      gl.connect(gg); gg.connect(gust.gain); gl.start();
    }
    const rumble = loop('lowpass', 140, 0.8, dry ? 0.07 : 0.22);   // the city's traffic bed
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05; const lg = ctx.createGain(); lg.gain.value = 0.08;
    lfo.connect(lg); lg.connect(rumble.gain); lfo.start();
  }

  cityEvents(t, len) {
    if (!this.city) return;
    // a car passing on wet asphalt: band-passed noise sweeping up then down
    for (let i = 0; i < 2; i++) if (Math.random() < 0.6) {
      const t0 = t + Math.random() * len, d = 1.6 + Math.random() * 1.6;
      const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
      f.frequency.setValueAtTime(500, t0); f.frequency.linearRampToValueAtTime(1300, t0 + d * 0.5); f.frequency.linearRampToValueAtTime(450, t0 + d);
      const g = ctx.createGain(); const pk = 0.03 + Math.random() * 0.05;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(pk, t0 + d * 0.5); g.gain.linearRampToValueAtTime(0, t0 + d);
      s.connect(f); f.connect(g); g.connect(this.street); s.start(t0); s.stop(t0 + d + 0.05);
    }
    // a horn down the block, now and then
    if (Math.random() < 0.12) {
      const t0 = t + Math.random() * len, d = 0.18 + Math.random() * 0.5, base = 330 + Math.random() * 140;
      const out = this.ctx.createBiquadFilter(); out.type = 'lowpass'; out.frequency.value = 1400; out.connect(this.street); out.connect(this.verb);
      for (const m of [1, 1.26]) this.tone(out, t0, base * m, d, 0.018, 'square', 0.01);
      if (Math.random() < 0.4) for (const m of [1, 1.26]) this.tone(out, t0 + d + 0.12, base * m, d * 0.6, 0.015, 'square', 0.01);
    }
    // a siren many blocks away
    if (Math.random() < 0.025 && !(this.sirenUntil > t)) {
      const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 900; const d = 7;
      for (let k = 0; k < d / 1.4; k++) { o.frequency.setValueAtTime(620, t + k * 1.4); o.frequency.linearRampToValueAtTime(1150, t + k * 1.4 + 0.7); o.frequency.linearRampToValueAtTime(620, t + k * 1.4 + 1.4); }
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.012, t + 2); g.gain.linearRampToValueAtTime(0, t + d);
      o.connect(f); f.connect(g); g.connect(this.street); g.connect(this.verb); o.start(t); o.stop(t + d);
      this.sirenUntil = t + d + 20;
    }
  }

  musicBox(t, midi, gain) {
    const wob = 1 + (Math.random() - 0.5) * 0.006; // an old, slightly out-of-tune box
    const f = NOTE(midi) * wob;
    const out = this.ctx.createGain(); out.gain.value = 1; out.connect(this.music); out.connect(this.verb);
    this.tone(out, t, f, 2.2, gain);
    this.tone(out, t, f * 2.005, 0.9, gain * 0.25);
    this.tone(out, t, f * 4.2, 0.25, gain * 0.08);
  }

  schedule() {
    const ctx = this.ctx;
    while (this.nextBar < ctx.currentTime + 0.4) {
      const t = this.nextBar, beat = this.barLen / 3, bar = this.bar++;
      const section = Math.floor(bar / 4) % 4;
      // Occasionally the box skips a bar, which is what makes it unsettling
      if (!(section === 3 && bar % 4 === 2)) {
        const oct = section === 2 ? -12 : 0;
        for (const [n, b] of OSTINATO) this.musicBox(t + b * beat, n + oct, 0.11);
      }
      this.tone(this.music, t, NOTE(BASS[bar % 4]), this.barLen * 1.2, 0.07, 'triangle', 0.3);
      if (this.tension > 0.5) this.tone(this.music, t, 55, 0.35, 0.25 * this.tension, 'sine', 0.01); // heartbeat
      if (Math.random() < (this.city ? 0.06 : 0.18)) this.sleighBells(t + beat * 1.5);
      this.cityEvents(t, this.barLen);
      this.barLen = 2.1 - this.tension * 0.7;
      this.nextBar += this.barLen;
    }
  }

  sleighBells(t) {
    const g = this.ctx.createGain(); g.gain.value = 0.025; g.connect(this.music); g.connect(this.verb);
    for (let i = 0; i < 10; i++) for (const f of [2637, 3520, 4186]) this.tone(g, t + i * 0.07 + Math.random() * 0.02, f * (1 + Math.random() * 0.02), 0.15, 0.5);
  }

  // ---- SFX ----
  shot() {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.noise(this.sfx, t, 0.18, 'highpass', 1800, 0.7, 0.5);           // compressed-air puff
    this.noise(this.sfx, t, 0.06, 'bandpass', 4000, 3, 0.3);
    this.tone(this.sfx, t + 0.02, 140, 0.12, 0.3, 'triangle');           // mechanism
    this.noise(this.sfx, t + 0.35, 0.05, 'bandpass', 2500, 8, 0.15);     // bolt click
  }
  hit() {
    if (!this.ctx) return; const t = this.ctx.currentTime + 0.12;
    this.noise(this.sfx, t, 0.12, 'lowpass', 600, 1, 0.5);
    [79, 83, 86, 91].forEach((n, i) => this.tone(this.sfx, t + 0.05 + i * 0.06, NOTE(n), 0.9, 0.08));
  }
  miss() {
    if (!this.ctx) return; const t = this.ctx.currentTime + 0.12;
    this.noise(this.sfx, t, 0.25, 'lowpass', 1200, 0.5, 0.18, 0.01);
  }
  wrong() {
    if (!this.ctx) return; const t = this.ctx.currentTime + 0.12;
    for (const f of [110, 116.5, 155]) this.tone(this.sfx, t, f, 0.8, 0.12, 'sawtooth');
  }
  radio() {   // two squelch clicks around a burst of band-limited static
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.noise(this.sfx, t, 0.05, 'bandpass', 2200, 4, 0.12);
    this.noise(this.sfx, t + 0.05, 0.35, 'bandpass', 1600, 1.5, 0.035, 0.02);
    this.tone(this.sfx, t + 0.42, 1400, 0.04, 0.03, 'square');
  }
  // ---- counter-snipers ----
  glint() {     // a thin metallic "ting": light catching a scope lens across the street
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.tone(this.sfx, t, 3520, 0.5, 0.05, 'sine'); this.tone(this.sfx, t + 0.01, 5274, 0.3, 0.025, 'sine');
  }
  warn(k) {     // a rising heartbeat tick while an enemy scope is on you (k 0..1)
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.tone(this.sfx, t, 520 + 520 * k, 0.07, 0.06 + 0.05 * k, 'square');
  }
  incoming() {  // their round: supersonic crack, then the far-off report, then glass and concrete
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.noise(this.sfx, t, 0.09, 'highpass', 2500, 0.7, 0.9, 0.001);
    this.noise(this.sfx, t + 0.02, 0.35, 'bandpass', 900, 1.2, 0.4, 0.002);
    this.tone(this.sfx, t, 70, 0.4, 0.5, 'sine');
    this.noise(this.sfx, t + 0.55, 1.4, 'lowpass', 300, 0.7, 0.35, 0.01);
  }
  sniperDown() { // a heavier, lower chime than a target tag
    if (!this.ctx) return; const t = this.ctx.currentTime + 0.05;
    this.noise(this.sfx, t, 0.2, 'lowpass', 400, 1, 0.5);
    [55, 62, 67, 74, 79].forEach((n, i) => this.tone(this.sfx, t + 0.04 + i * 0.07, NOTE(n), 1.3, 0.09));
  }
  whoosh(dur) { // the dart cutting the air in the slow-motion dart cam
    if (!this.ctx) return; const t = this.ctx.currentTime;
    const f = this.noise(this.sfx, t, dur, 'bandpass', 600, 2, 0.12, dur * 0.4);
    f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(2400, t + dur);
  }
  tick() { if (this.ctx) this.tone(this.sfx, this.ctx.currentTime, 1800, 0.03, 0.05, 'square'); }
  breath(inhale) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.noise(this.sfx, t, inhale ? 0.6 : 0.9, 'bandpass', inhale ? 900 : 600, 0.8, 0.06, 0.25);
  }
  end(good) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    const seq = good ? [67, 70, 74, 79] : [70, 69, 67, 62];
    seq.forEach((n, i) => this.musicBox(t + i * 0.35, n, 0.15));
  }
}
