// Glasses mode (glasses.html). Two ways to play the same mission with your head:
//
// 1. HEAD mode, for Meta Ray-Ban Display (+ Neural Band), phones, anything with a browser and
//    DeviceOrientation. Head turns pan the scope; the Neural Band / touchpad arrive as standard
//    keys: Enter = fire (pinch), ArrowUp/Down = zoom, ArrowLeft/Right = swing 20° (so you can
//    cover 360° sitting down). Tap also fires. Head motion is scaled down and smoothed as you
//    zoom in, like a heavy rifle, otherwise 20× magnifies every heartbeat.
//
// 2. XR mode, for WebXR headsets and glasses (XREAL Aura / Android XR, Quest, Vision Pro).
//    The XR camera sits at the centre of the sphere, so the whole photo surrounds you. A scope
//    disc floats head-locked in front of you, showing a zoomed render of the same scene.
//    Right-hand pinch fires, left-hand pinch zooms in a step (hold to go back to 1×),
//    squeeze holds your breath.
//
// The game logic stays in main.js; this file only feeds it a look direction and button presses.
import * as THREE from 'three';
import { dirToLonLat } from './world.js';
import { opticsGLSL, opticsUniforms, shimmerFor } from './optics.js';

const wrap180 = (d) => ((d + 540) % 360) - 180;
const $ = (id) => document.getElementById(id);

export class Glasses {
  constructor({ renderer, scene, camera, controls, aim, game, hooks }) {
    Object.assign(this, { renderer, scene, camera, controls, aim, game, hooks });
    this.xrActive = false;
    this.viewPx = null;            // pixel height of whatever shows the zoomed view (null = the page)
    this.head = { on: false, lon: 0, lat: 0, pendX: 0, pendY: 0, n: 0 };
    this.initHead();
    this.initKeys();
    this.initXR();
    this.initInputLog();
    this.initFallbacks();
  }

  // one shot per gesture, however many event types the same tap produces
  fire(src = '') {
    const now = performance.now();
    if (now - (this.lastFire ?? 0) < 180) return;
    this.lastFire = now;
    this.log('FIRE ' + src);
    this.hooks.fire();
  }

  // ------------------------------------------------------------------ input log
  // Toggle with the "Input test" button, #inputs in the URL, or the I key. Shows every raw
  // event the page gets, so we can see what a controller (XREAL puck...) really sends.
  initInputLog() {
    this.logOn = location.hash.includes('inputs');
    const box = this.logBox = document.createElement('pre');
    box.id = 'inputlog';
    box.style.cssText = 'position:fixed;left:6px;top:6px;z-index:50;margin:0;max-width:min(560px,96vw);padding:6px 8px;font:12px/1.35 ui-monospace,monospace;color:#9fe;background:rgba(0,0,0,.78);border-radius:6px;pointer-events:none;white-space:pre-wrap';
    box.hidden = !this.logOn;
    document.body.appendChild(box);
    this.lines = [];
    const btn = $('inputbtn');
    btn?.addEventListener('click', (e) => { e.stopPropagation(); this.toggleLog(); });
    const fmt = (e) => {
      let s = e.type;
      if (e.pointerType !== undefined) s += ` ${e.pointerType} id${e.pointerId} btn${e.button}/${e.buttons} xy${Math.round(e.clientX)},${Math.round(e.clientY)} mv${e.movementX},${e.movementY}`;
      else if (e.touches) s += ` n${e.touches.length}` + [...e.changedTouches].map((t) => ` ${Math.round(t.clientX)},${Math.round(t.clientY)}`).join('');
      else if (e.deltaY !== undefined) s += ` dx${e.deltaX.toFixed(1)} dy${e.deltaY.toFixed(1)} mode${e.deltaMode}`;
      else if (e.key !== undefined) s += ` key="${e.key}" code=${e.code}${e.repeat ? ' rep' : ''}`;
      else if (e.clientX !== undefined) s += ` btn${e.button} xy${Math.round(e.clientX)},${Math.round(e.clientY)}`;
      if (e.target?.id) s += ` @${e.target.id}`; else if (e.target?.tagName) s += ` @${e.target.tagName.toLowerCase()}`;
      return s;
    };
    const quiet = new Set(['pointermove', 'mousemove', 'touchmove', 'pointerrawupdate']);
    const lastQuiet = {};
    for (const t of ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'touchcancel',
      'mousedown', 'mouseup', 'mousemove', 'click', 'dblclick', 'contextmenu', 'auxclick', 'wheel', 'keydown', 'keyup']) {
      addEventListener(t, (e) => {
        if (!this.logOn) return;
        if (quiet.has(t)) { const n = performance.now(); if (n - (lastQuiet[t] ?? 0) < 120) return; lastQuiet[t] = n; }
        this.log(fmt(e));
      }, { capture: true, passive: true });
    }
    for (const t of ['blur', 'focus', 'gamepadconnected', 'gamepaddisconnected', 'fullscreenchange']) addEventListener(t, (e) => this.log(t + (e.gamepad ? ` "${e.gamepad.id}" map=${e.gamepad.mapping}` : '')));
    document.addEventListener('pointerlockchange', () => this.log('pointerlock ' + (document.pointerLockElement ? 'on' : 'off')));
    document.addEventListener('pointerlockerror', () => this.log('pointerlock error'));
    this.log(`ua ${navigator.userAgent.slice(0, 120)}`);
    this.log(`xr ${!!navigator.xr} touch ${navigator.maxTouchPoints} coarse ${matchMedia('(pointer:coarse)').matches} hover ${matchMedia('(hover:hover)').matches} screen ${screen.width}x${screen.height}`);
  }
  toggleLog() { this.logOn = !this.logOn; this.logBox.hidden = !this.logOn; this.log('input log ' + (this.logOn ? 'on' : 'off')); }
  log(line) {
    const t = (performance.now() / 1000).toFixed(2);
    this.lines.push(`${t} ${line}`); if (this.lines.length > 16) this.lines.shift();
    if (this.logOn && this.logBox) this.logBox.textContent = this.lines.join('\n');
    this.hudT = 0;
  }

  // ------------------------------------------------------------------ fallbacks
  // Whatever the controller turns out to send: wheel / volume / page / +- keys zoom,
  // click / mousedown fire, and any gamepad the browser sees gets polled.
  initFallbacks() {
    const c = this.controls, playing = () => this.game.state === 'playing' && !this.xrActive;
    addEventListener('keydown', (e) => {
      if (!playing()) return;
      const k = e.key;
      if (k === 'AudioVolumeUp' || k === 'VolumeUp' || k === 'PageUp' || k === '+' || k === '=' || k === 'ZoomIn') { e.preventDefault(); c.zoomBy(1 / 1.6); }
      else if (k === 'AudioVolumeDown' || k === 'VolumeDown' || k === 'PageDown' || k === '-' || k === '_' || k === 'ZoomOut') { e.preventDefault(); c.zoomBy(1.6); }
      else if (k === 'MediaPlayPause' || k === 'Select') { e.preventDefault(); this.fire('key ' + k); }
    }, true);
    addEventListener('keydown', (e) => { if (e.key === 'i' || e.key === 'I') this.toggleLog(); });
    // A click with no pointer events before it (some devices only send click): fire.
    // When pointer events do arrive, the tap-vs-slide logic above decides instead.
    addEventListener('click', (e) => {
      if (!playing() || e.target.closest?.('button, input, label')) return;
      if (performance.now() - (this.lastPointerUp ?? -1e9) < 400) return;   // pointer logic had it
      this.fire('click');
    }, true);
    // Gamepads outside XR: button 0 (or any face button) fires, a vertical stick/pad zooms
    const prev = {};
    const poll = () => {
      requestAnimationFrame(poll);
      if (this.xrActive || !navigator.getGamepads) return;
      for (const gp of navigator.getGamepads()) {
        if (!gp) continue;
        const p = prev[gp.index] ??= { b: [], a: [] };
        gp.buttons.forEach((b, i) => {
          if (b.pressed !== p.b[i]) { this.log(`gamepad${gp.index} b${i} ${b.pressed ? 'down' : 'up'}`); if (b.pressed && i <= 3 && playing()) this.fire('gamepad b' + i); }
          p.b[i] = b.pressed;
        });
        gp.axes.forEach((v, i) => {
          if (Math.abs(v - (p.a[i] ?? 0)) > 0.15) { this.log(`gamepad${gp.index} axis${i} ${v.toFixed(2)}`); p.a[i] = v; }
        });
        const y = gp.axes[3] ?? gp.axes[1] ?? 0;
        if (playing() && Math.abs(y) > 0.2) c.zoomBy(Math.exp(y * 0.04));
      }
    };
    poll();
  }

  // ------------------------------------------------------------------ head mode
  initHead() {
    const q = new THREE.Quaternion(), e = new THREE.Euler(), z = new THREE.Vector3(0, 0, 1);
    const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
    const f = new THREE.Vector3(), D = Math.PI / 180;
    const so = () => (screen.orientation?.angle ?? window.orientation ?? 0) * D;
    // forward direction (three.js, Y up) -> accumulate the head turn since the last reading
    const feed = (src) => {
      const { lon, lat } = dirToLonLat(f), h = this.head;
      if (h.on && Math.abs(lat) < 82) { h.pendX += wrap180(lon - h.lon); h.pendY += lat - h.lat; }
      h.lon = lon; h.lat = lat; h.on = true; h.n++; h.src = src;
    };
    this.onOrient = (ev) => {
      if (ev.alpha == null || this.xrActive || this.head.src === 'sensor') return;
      // W3C device frame -> a camera looking out of the back of the device (or through the lens)
      e.set(ev.beta * D, ev.alpha * D, -ev.gamma * D, 'YXZ');
      q.setFromEuler(e).multiply(q1);
      q.multiply(q0.setFromAxisAngle(z, -so()));
      f.set(0, 0, -1).applyQuaternion(q);
      feed('orientation');
    };
    addEventListener('deviceorientation', this.onOrient);
    // Generic Sensor API (Chrome, Meta's glasses runtime): a 60 Hz quaternion, often smoother and
    // faster than deviceorientation. World frame is Z-up, so turn it -90° about X into Y-up.
    const zUpToYUp = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    this.startSensor = () => {
      if (this.sensor || !('RelativeOrientationSensor' in window)) return;
      try {
        const s = this.sensor = new RelativeOrientationSensor({ frequency: 60, referenceFrame: 'screen' });
        s.addEventListener('reading', () => {
          if (this.xrActive || !s.quaternion) return;
          const [x, y, zz, w] = s.quaternion;
          q.set(x, y, zz, w).premultiply(zUpToYUp);
          f.set(0, 0, -1).applyQuaternion(q);
          feed('sensor');
        });
        s.addEventListener('error', () => { this.sensor = null; if (this.head.src === 'sensor') this.head.src = null; });
        s.start();
      } catch { this.sensor = null; }
    };
    this.startSensor();
    // readings per second, shown on the briefing card so you can see head tracking is alive
    setInterval(() => {
      const h = this.head; h.hz = h.n - (h.n0 ?? 0); h.n0 = h.n;
      const el = $('headstat'); if (!el) return;
      el.textContent = this.xrMode ? 'WebXR available: Start puts the city all around you.'
        : h.hz > 0 ? `Head tracking on (${h.src === 'sensor' ? 'orientation sensor' : 'device orientation'}, ${h.hz} Hz). Turn your head to look.`
        : 'No head-tracking data yet. Press Start; if it stays at 0 the browser is not sharing motion sensors.';
    }, 1000);
  }
  // Must run inside a user gesture (iOS, Ray-Ban Display). Safe to call more than once.
  async askMotion() {
    try {
      const C = window.DeviceOrientationEvent;
      if (C && typeof C.requestPermission === 'function') await C.requestPermission();
    } catch { /* denied: tap/drag still work */ }
    this.startSensor();
  }
  // How strongly a head turn moves the scope. The game draws 60° across a display that covers
  // only ~20-30° of your eye, so 1:1 in degrees feels tiny: sens (default 2.5) makes the city
  // move with your sight. Damped as you zoom so 20× doesn't magnify every heartbeat.
  get sens() { return this._sens ??= (+localStorage.getItem('ww-head-sens') || 2.5); }
  set sens(v) { this._sens = v; try { localStorage.setItem('ww-head-sens', v); } catch {} }
  gain() { return this.sens * THREE.MathUtils.clamp(this.controls.fov / 60, 0.12, 1); }
  update(dt) {
    const h = this.head, c = this.controls;
    if (!h.on || this.xrActive) return;
    if (!c.enabled) { h.pendX = h.pendY = 0; return; }
    const k = 1 - Math.exp(-dt * THREE.MathUtils.lerp(22, 7, c.zoom01)), g = this.gain();
    const dx = h.pendX * k, dy = h.pendY * k;
    h.pendX -= dx; h.pendY -= dy;
    c.yaw += dx * g; c.pitch += dy * g; c.clamp();
  }

  // ------------------------------------------------------------------ keys (Neural Band, touchpad, keyboard)
  initKeys() {
    addEventListener('keydown', (e) => {
      const c = this.controls, playing = this.game.state === 'playing';
      if (e.key === 'Enter' || e.code === 'Space') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.repeat) return;
        this.askMotion();
        if (playing) this.fire(); else this.advance();
      } else if (!playing) {
        return;
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (playing) c.zoomBy(e.key === 'ArrowUp' ? 1 / 1.8 : 1.8);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (playing) this.head.pendX += (e.key === 'ArrowRight' ? 20 : -20) / this.gain();
        if (playing && !this.head.on) c.yaw += e.key === 'ArrowRight' ? 20 : -20;
      }
    }, true);
    // Touchpad (XREAL puck, phone screen, laptop trackpad): your head aims, so the pad only
    // zooms and fires. Slide up = zoom in, slide down = zoom out, tap = fire. The puck may
    // arrive as touch, as a pressed drag, or as a mouse cursor that just moves, so all count.
    const c = this.controls;
    c.dragPan = false; c.clickFire = false;
    const cv = $('view'); let t = null;
    const ZOOM_PER_PX = 0.012;                        // a full-height slide is about 10x
    const slide = (dy) => { if (this.game.state === 'playing' && !this.xrActive) c.zoomBy(Math.exp(dy * ZOOM_PER_PX)); };
    let lastY = null;
    addEventListener('pointerdown', (e) => {
      if (e.target.closest?.('button, input, label, .card')) return;
      t = { x: e.clientX, y: e.clientY, t: performance.now(), travel: 0 };
    }, true);
    addEventListener('pointermove', (e) => {
      // pointer lock gives relative motion; otherwise use the change in cursor position
      const dy = document.pointerLockElement ? e.movementY : lastY == null ? 0 : e.clientY - lastY;
      lastY = e.clientY;
      if (t) t.travel += Math.abs(dy) + Math.abs(e.movementX || 0);
      if (dy && Math.abs(dy) < 200) slide(dy);
    }, true);
    addEventListener('pointerup', (e) => {
      if (!t) return;
      this.lastPointerUp = performance.now();
      const quick = performance.now() - t.t < 800, still = t.travel < 14 && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 14;
      if (quick && still && this.game.state === 'playing') this.fire();
      t = null;
    }, true);
    // Lock the cursor on Start so a puck in cursor mode can slide forever without hitting an edge
    this.lockPointer = () => { try { const p = cv.requestPointerLock?.(); p?.catch?.(() => {}); } catch {} };
    // Start must be a user gesture: that's the only moment a page may go fullscreen or enter XR
    $('start').addEventListener('click', (e) => {
      this.askMotion();
      if (this.xrMode) { e.stopImmediatePropagation(); this.enterXR(); return; }
      this.goFullscreen(); this.lockPointer();
    }, true);
    const sl = $('sens');
    if (sl) {
      sl.value = this.sens; $('sensval').textContent = (+sl.value).toFixed(1) + '×';
      sl.addEventListener('input', () => { this.sens = +sl.value; $('sensval').textContent = this.sens.toFixed(1) + '×'; });
    }
  }
  goFullscreen() {
    if (this.xrActive) return;
    const d = document.documentElement;
    const req = d.requestFullscreen || d.webkitRequestFullscreen;
    if (req && !(document.fullscreenElement || document.webkitFullscreenElement)) {
      try { const p = req.call(d, { navigationUI: 'hide' }); p?.catch?.(() => {}); } catch {}
    }
    try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch {}
  }
  // Enter/pinch on a card presses its button
  advance() {
    const s = this.game.state;
    this.askMotion();
    if (s === 'briefing' && this.xrMode) { this.enterXR(); return; }
    if (s === 'briefing' || s === 'ended') { this.goFullscreen(); this.lockPointer(); }
    if (s === 'briefing') this.hooks.startGame();
    else if (s === 'ended') this.hooks.startGame();
    else if (s === 'paused') this.hooks.setPaused(false);
  }

  // ------------------------------------------------------------------ XR mode
  async initXR() {
    const btn = $('xrbtn');
    if (!btn || !navigator.xr) return;
    for (const mode of ['immersive-vr', 'immersive-ar']) {
      try { if (await navigator.xr.isSessionSupported(mode)) { this.xrMode = mode; break; } } catch {}
    }
    if (!this.xrMode) return;
    $('start').textContent = 'Start in XR';
    btn.hidden = false; btn.textContent = 'Play flat instead';
    btn.addEventListener('click', () => { this.xrMode = null; this.askMotion(); this.goFullscreen(); this.lockPointer(); this.hooks.startGame(); });
  }

  buildScope() {
    if (this.scope) return;
    const S = 24;                                    // scope disc diameter in degrees of your view
    this.scopeDeg = S;
    const rt = this.rt = new THREE.WebGLRenderTarget(1024, 1024, { samples: 4 });
    this.scopeCam = new THREE.PerspectiveCamera(S, 1, 0.1, 2000);
    const g = this.scope = new THREE.Group();
    const R = Math.tan((S / 2) * Math.PI / 180);      // at 1 m
    // the disc shows the zoomed render through the same lens model as the flat game (optics.js)
    this.optU = opticsUniforms(); this.optU.tScene.value = rt.texture;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 96), new THREE.ShaderMaterial({
      uniforms: this.optU, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vUv;\n${opticsGLSL}\nvoid main(){ gl_FragColor = vec4(scopeOptics(vUv, (vUv - 0.5) * 2.0, vec2(0.5)), 1.0);\n#include <colorspace_fragment>\n}`,
    }));
    disc.position.z = -1; disc.renderOrder = 1000; this.disc = disc;
    const ret = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.3, R * 2.3),
      new THREE.MeshBasicMaterial({ map: this.reticleTexture(), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    ret.position.z = -0.999; ret.renderOrder = 1001; this.ret = ret;
    this.hudCanvas = document.createElement('canvas'); this.hudCanvas.width = 1024; this.hudCanvas.height = 256;
    this.hudTex = new THREE.CanvasTexture(this.hudCanvas); this.hudTex.colorSpace = THREE.SRGBColorSpace;
    const hud = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.155),
      new THREE.MeshBasicMaterial({ map: this.hudTex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    hud.position.set(0, R + 0.11, -1); hud.renderOrder = 1002;
    // a dark veil around you while the fly-in plays in the scope
    this.veil = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16),
      new THREE.MeshBasicMaterial({ color: 0x020306, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    this.veil.renderOrder = 950; this.veil.visible = false;
    g.add(disc, ret, hud, this.buildRifle(R), this.veil);
    this.scene.add(new THREE.HemisphereLight(0xffe2c0, 0x202838, 2.2));
    g.visible = false;
    this.camera.add(g);
    // XR moves the camera inside this rig; turning the rig turns the photo's start bearing to face you
    this.rig = new THREE.Group();
    this.scene.add(this.rig); this.rig.add(this.camera);
    this.scopeQ = new THREE.Quaternion();
  }
  // A rifle you're holding: scope tube to your eye, receiver and stock below, barrel ahead.
  // It hangs off the scope group, so it follows your sight with the same heavy lag.
  buildRifle(R) {
    // transparent (at opacity 1) so it sorts after the window overlays, which are transparent too
    const metal = new THREE.MeshStandardMaterial({ color: 0x5b616b, metalness: 0.35, roughness: 0.45, transparent: true });
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a4e30, metalness: 0.0, roughness: 0.7, transparent: true });
    const rifle = new THREE.Group();
    const cyl = (r0, r1, len, mat) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 24), mat); m.rotation.x = Math.PI / 2; return m; };
    const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    // Only what you'd see past the scope: the tube's far end, rings, receiver, fore-end, barrel.
    // Nothing closer than 35 cm, so it never fills your view.
    const tube = cyl(0.02, 0.02, 0.3, metal); tube.position.set(0, 0, -0.55);
    const obj = cyl(0.028, 0.02, 0.07, metal); obj.position.set(0, 0, -0.73);
    const ring1 = box(0.018, 0.04, 0.016, metal); ring1.position.set(0, -0.035, -0.45);
    const ring2 = box(0.018, 0.04, 0.016, metal); ring2.position.set(0, -0.035, -0.64);
    const recv = box(0.05, 0.055, 0.36, metal); recv.position.set(0, -0.075, -0.55);
    const fore = box(0.056, 0.05, 0.34, wood); fore.position.set(0, -0.1, -0.86);
    const barrel = cyl(0.01, 0.012, 0.6, metal); barrel.position.set(0, -0.065, -1.2);
    rifle.add(tube, obj, ring1, ring2, recv, fore, barrel);
    // held low, under your line of sight
    rifle.position.set(0, -0.11, 0);
    rifle.traverse((m) => { if (m.isMesh) m.renderOrder = 900; });
    this.rifle = rifle;
    return rifle;
  }
  reticleTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const x = c.getContext('2d'), m = 512, r = 512 / 1.15;
    x.strokeStyle = 'rgba(10,12,20,0.95)'; x.lineWidth = 34; x.beginPath(); x.arc(m, m, r + 17, 0, 7); x.stroke();
    x.strokeStyle = 'rgba(120,160,255,0.35)'; x.lineWidth = 3; x.beginPath(); x.arc(m, m, r - 2, 0, 7); x.stroke();
    x.fillStyle = '#05060a';
    x.fillRect(m - r, m - 5, r * 0.55, 10); x.fillRect(m + r * 0.45, m - 5, r * 0.55, 10); x.fillRect(m - 5, m + r * 0.45, 10, r * 0.55);
    x.strokeStyle = 'rgba(5,6,10,0.92)'; x.lineWidth = 2.5; x.beginPath();
    x.moveTo(m - r * 0.45, m); x.lineTo(m - 10, m); x.moveTo(m + 10, m); x.lineTo(m + r * 0.45, m);
    x.moveTo(m, m - r); x.lineTo(m, m - 10); x.moveTo(m, m + 10); x.lineTo(m, m + r * 0.45); x.stroke();
    for (let i = 1; i <= 4; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { x.beginPath(); x.arc(m + dx * i * 40, m + dy * i * 40, 3.5, 0, 7); x.fill(); }
    x.shadowColor = '#ff2a3a'; x.shadowBlur = 16; x.fillStyle = '#ff3045'; x.beginPath(); x.arc(m, m, 5, 0, 7); x.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  async enterXR() {
    if (this.xrActive) return;
    this.buildScope();
    let session;
    try {
      session = await navigator.xr.requestSession(this.xrMode, { optionalFeatures: ['local-floor', 'hand-tracking'] });
    } catch (err) { this.hooks.flash?.('Could not start XR: ' + err.message, 'bad'); return; }
    const r = this.renderer, c = this.controls;
    r.xr.enabled = true;
    r.xr.setReferenceSpaceType('local');
    await r.xr.setSession(session);
    this.session = session; this.xrActive = true;
    this.saved = { maxFov: c.maxFov };
    c.maxFov = this.scopeDeg; c.fov = c.fovTarget = this.scopeDeg;
    this.viewPx = this.rt.height;
    this.scope.visible = true;
    this.scopeQ.identity(); this.firstFrame = true;
    // The photo's start bearing should be in front of you when you put the glasses on
    this.yawOffset = null;
    const press = {};
    session.addEventListener('selectstart', (e) => { press[e.inputSource.handedness] = performance.now(); this.slid = 0; });
    session.addEventListener('selectend', (e) => {
      const h = e.inputSource.handedness, held = performance.now() - (press[h] ?? performance.now());
      if (this.game.state !== 'playing') { this.advance(); return; }
      if (this.slid > 0.08) return;          // that press was a zoom slide on the pad, not a shot
      if (h === 'left') {
        if (held > 450) c.fovTarget = c.maxFov;                                // hold: back to 1×
        else if (c.fovTarget <= c.minFov * 1.05) c.fovTarget = c.maxFov;      // past max: wrap
        else c.zoomBy(0.5);
      } else this.fire();
    });
    session.addEventListener('squeezestart', () => this.hooks.setBreath(true));
    session.addEventListener('squeezeend', () => this.hooks.setBreath(false));
    session.addEventListener('visibilitychange', () => { if (session.visibilityState !== 'visible') this.hooks.setPaused(true); });
    session.addEventListener('end', () => this.exitXR());
    const desc = (s) => `${s.handedness}/${s.targetRayMode}${s.hand ? ' hand' : ''}${s.gamepad ? ` pad(${s.gamepad.buttons.length}b ${s.gamepad.axes.length}a ${s.gamepad.mapping || '-'})` : ''} ${(s.profiles || []).slice(0, 2).join(',')}`;
    session.addEventListener('inputsourceschange', (e) => {
      for (const s of e.added) this.log('xr + ' + desc(s));
      for (const s of e.removed) this.log('xr - ' + desc(s));
    });
    for (const t of ['selectstart', 'select', 'selectend', 'squeezestart', 'squeeze', 'squeezeend']) session.addEventListener(t, (e) => this.log(`xr ${t} ${desc(e.inputSource)}`));
    for (const s of session.inputSources) this.log('xr has ' + desc(s));
    if (this.game.state === 'briefing' || this.game.state === 'ended') this.hooks.startGame();
    c.fov = c.fovTarget = this.scopeDeg;            // the fly-in lands at the scope's 1x
  }
  exitXR() {
    if (!this.xrActive) return;
    this.xrActive = false; this.session = null; this.viewPx = null;
    this.renderer.xr.enabled = false;
    this.scope.visible = false;
    const c = this.controls; c.maxFov = this.saved.maxFov;
    this.camera.position.set(0, 0, 0);
    this.rig.rotation.set(0, 0, 0); this.rig.updateMatrixWorld(true);
    this.hooks.setPaused(true);
    this.hooks.resize();
  }

  // Called every frame while presenting, before the main render.
  xrFrame(dt) {
    const r = this.renderer, c = this.controls, cam = this.camera;
    r.xr.updateCamera(cam);                     // camera now holds this frame's head pose
    this.padZoom();
    if (this.game.state === 'playing' && this.veil.visible) { this.veil.visible = false; this.rifle.visible = true; this.disc.scale.setScalar(1); this.ret.visible = true; }
    // Turn the rig once so mission.start.lon is in front of you when you enter.
    // Rotating about +Y by t maps lon to lon - t (lon = atan2(z, x)).
    if (this.yawOffset === null) {
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      this.yawOffset = dirToLonLat(f).lon - this.hooks.startLon;
      this.rig.rotation.y = this.yawOffset * Math.PI / 180;
      this.rig.updateMatrixWorld(true);
    }
    const head = this._hq ??= new THREE.Quaternion();
    head.copy(this.rig.quaternion).multiply(cam.quaternion);      // head in world (photo) space
    // Scope lags the head a little (more when zoomed): a heavy rifle, and it kills jitter
    if (this.firstFrame) { this.scopeQ.copy(head); this.firstFrame = false; }
    this.scopeQ.slerp(head, 1 - Math.exp(-dt * THREE.MathUtils.lerp(28, 6, c.zoom01)));
    const sc = this.scopeCam;
    sc.quaternion.copy(this.scopeQ);
    // breathing sway and recoil, in degrees, like the flat game
    const D = Math.PI / 180, a = this.aim;
    sc.rotateY(-a.swayX * D); sc.rotateX((a.swayY + a.recoil * a.recoil * 0.6) * D);
    cam.getWorldPosition(sc.position);
    sc.fov = c.fov; sc.updateProjectionMatrix(); sc.updateMatrixWorld();
    // keep the head-locked disc pointing where the scope looks, relative to the head
    this.scope.quaternion.copy(head).invert().multiply(sc.quaternion);
    // eye box: when the heavy scope lags your head, your eye is off its axis for a moment
    const rel = (this._rel ??= new THREE.Vector3()).set(0, 0, -1).applyQuaternion(this.scope.quaternion);
    const half = Math.tan(this.scopeDeg / 2 * D);
    this.optU.uEye.value.set(THREE.MathUtils.clamp(rel.x / half * 0.8, -0.2, 0.2), THREE.MathUtils.clamp(rel.y / half * 0.8 + a.recoil * a.recoil * 0.2, -0.2, 0.25));
    this.optU.uTime.value = this.game.clock; this.optU.uShimmer.value = shimmerFor(60 / c.fov, 512);
    // what the rest of the game reads (compass, spotter, range): the scope's bearing in photo space
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(sc.quaternion);
    const ll = dirToLonLat(f);
    c.yaw = ll.lon; c.pitch = ll.lat;
    // zoomed render into the disc
    this.scope.visible = false;
    r.xr.enabled = false;
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.rt); r.render(this.scene, sc); r.setRenderTarget(prev);
    r.xr.enabled = true;
    this.scope.visible = true;
    this.drawHud(dt);
  }
  // XR touchpads (XREAL puck, Quest touch): the xr-standard gamepad reports the finger's
  // position on the pad as axes. Sliding up zooms in.
  padZoom() {
    const c = this.controls;
    for (const src of this.session?.inputSources ?? []) {
      const gp = src.gamepad; if (!gp) continue;
      const pk = (this.padPrev ??= new Map()), pv = pk.get(src) ?? { b: [], a: [] }; pk.set(src, pv);
      gp.buttons.forEach((b, i) => { const st = b.pressed ? 2 : b.touched ? 1 : 0; if (st !== (pv.b[i] ?? 0)) { this.log(`xr pad b${i} ${['up', 'touch', 'press'][st]}`); pv.b[i] = st; } });
      gp.axes.forEach((v, i) => { if (Math.abs(v - (pv.a[i] ?? 0)) > 0.2) { this.log(`xr pad axis${i} ${v.toFixed(2)}`); pv.a[i] = v; } });
      if (gp.axes.length < 2) continue;
      const y = gp.axes.length >= 4 && (gp.axes[3] || gp.axes[2]) ? gp.axes[3] : gp.axes[1];
      const touching = gp.buttons.some((b) => b.touched || b.pressed) || Math.abs(y) > 0.02;
      const k = src.handedness + src.targetRayMode;
      const last = (this.padY ??= {})[k];
      if (touching && last != null) {
        const dy = y - last;
        if (Math.abs(dy) < 0.5 && this.game.state === 'playing') { c.zoomBy(Math.exp(dy * 1.6)); this.slid = (this.slid ?? 0) + Math.abs(dy); }
      }
      this.padY[k] = touching ? y : null;
    }
  }
  // Fly-in for XR: draw the planet dive into the scope disc; k = 0..1 through the dive
  renderIntro(k, draw) {
    const r = this.renderer;
    r.xr.enabled = false; draw(this.rt); r.xr.enabled = true;
    const fade = Math.min(1, Math.max(0, (k - 0.8) / 0.2));
    this.veil.visible = fade < 1; this.veil.material.opacity = 1 - fade;
    this.rifle.visible = k >= 0.9;
    // the planet starts big around you and shrinks into the scope as you land
    const e = k * k * (3 - 2 * k), big = 1 + 1.8 * (1 - e);
    this.disc.scale.setScalar(big); this.ret.visible = k > 0.8;
    this.introing = k < 1;
  }
  // Aim straight down the scope, in world (= photo) space
  aimDir(out) { return this.scopeCam.getWorldDirection(out); }

  drawHud(dt) {
    this.hudT = (this.hudT ?? 0) - dt; if (this.hudT > 0) return; this.hudT = 0.2;
    const x = this.hudCanvas.getContext('2d'), W = 1024, H = 256, s = this.game.state;
    x.clearRect(0, 0, W, H);
    x.fillStyle = 'rgba(5,7,15,0.72)'; x.beginPath(); x.roundRect(0, 0, W, H, 36); x.fill();
    x.textBaseline = 'middle'; x.fillStyle = '#e6eefc';
    if (s === 'playing' || s === 'ending') {
      x.font = '700 76px "Barlow Condensed", sans-serif';
      x.textAlign = 'left'; x.fillText($('score').textContent, 40, 80);
      x.textAlign = 'center'; x.fillStyle = this.game.time <= 60 ? '#ff3045' : '#e6eefc'; x.fillText($('timer').textContent, W / 2, 80);
      x.textAlign = 'right'; x.fillStyle = '#e6eefc'; x.fillText((this.scopeDeg / this.controls.fov).toFixed(1) + '×', W - 40, 80);
      x.font = '44px "Barlow Condensed", sans-serif';
      const msg = $('msg'), spot = $('spot');
      const line = msg.classList.contains('show') ? msg.textContent : spot.classList.contains('show') ? spot.textContent : `Asleep ${$('left').textContent} · tap fires · slide up/down zooms`;
      x.textAlign = 'center'; x.fillStyle = msg.classList.contains('bad') ? '#ff6b78' : msg.classList.contains('good') ? '#ffd36b' : '#cfd8ee';
      x.fillText(line.slice(0, 60), W / 2, 185);
    } else {
      x.textAlign = 'center'; x.font = '60px "IM Fell English SC", serif'; x.fillStyle = '#ffd36b';
      x.fillText(s === 'ended' ? `${$('rank').textContent}` : s === 'paused' ? 'Paused' : 'Window Watch', W / 2, 80);
      x.font = '44px "Barlow Condensed", sans-serif'; x.fillStyle = '#e6eefc';
      x.fillText(s === 'ended' ? 'Tap to play again' : s === 'diving' ? 'Flying in…' : 'Tap to continue', W / 2, 180);
    }
    if (this.logOn) {
      x.fillStyle = 'rgba(0,0,0,0.85)'; x.fillRect(0, 0, W, H);
      x.font = '26px ui-monospace, monospace'; x.fillStyle = '#9fe'; x.textAlign = 'left';
      this.lines.slice(-7).forEach((l, i) => x.fillText(l.slice(0, 70), 12, 22 + i * 34));
    }
    this.hudTex.needsUpdate = true;
  }
}
