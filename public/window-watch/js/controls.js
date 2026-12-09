// Look and zoom. Drag (mouse or one finger) pans so the city follows your finger at any zoom,
// wheel / pinch / slider / Q-E zoom, mouse click (without dragging) fires.
import * as THREE from 'three';

export class Controls {
  constructor(el, { minFov = 1.2, maxFov = 70 } = {}) {
    this.el = el;
    this.yaw = 0; this.pitch = 0; this.fov = 60; this.fovTarget = 60;
    this.minFov = minFov; this.maxFov = maxFov;
    this.vel = { x: 0, y: 0 };
    this.ptrs = new Map();
    this.keys = new Set();
    this.enabled = false;
    this.onFire = () => {};
    this.onBreath = () => {};
    this.onZoomStep = () => {};

    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => this.ptrs.delete(e.pointerId));
    el.addEventListener('wheel', (e) => { e.preventDefault(); if (this.enabled) this.zoomBy(Math.exp(e.deltaY * (this.fov < 0.5 ? 0.004 : 0.0015))); }, { passive: false });
    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) this.onFire(); }
      if ((e.key === 'Shift') && !e.repeat) this.onBreath(true);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.key === 'Shift') this.onBreath(false); });
    addEventListener('blur', () => { this.keys.clear(); this.onBreath(false); });
  }

  degPerPx() { return this.fov / this.el.clientHeight; }
  zoomBy(f) {
    const before = this.fovTarget;
    this.fovTarget = THREE.MathUtils.clamp(this.fovTarget * f, this.minFov, this.maxFov);
    if (Math.abs(Math.log(before) - Math.log(this.fovTarget)) > 0.01) this.onZoomStep();
  }
  // 0..1 slider position, logarithmic so each bit of travel feels like the same zoom step
  get zoom01() { return Math.log(this.maxFov / this.fovTarget) / Math.log(this.maxFov / this.minFov); }
  set zoom01(k) { this.fovTarget = this.maxFov / Math.pow(this.maxFov / this.minFov, THREE.MathUtils.clamp(k, 0, 1)); }

  down(e) {
    if (!this.enabled) return;
    this.el.setPointerCapture(e.pointerId);
    this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), type: e.pointerType });
    this.vel.x = this.vel.y = 0;
    if (this.ptrs.size === 2) this.pinch = this.pinchDist();
  }
  pinchDist() { const [a, b] = [...this.ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }
  move(e) {
    const p = this.ptrs.get(e.pointerId);
    if (!p || !this.enabled) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (this.ptrs.size === 1 && this.dragPan !== false) {
      const k = this.degPerPx();
      this.yaw -= dx * k; this.pitch += dy * k;
      this.vel.x = -dx * k * 60; this.vel.y = dy * k * 60;
      this.clamp();
    } else if (this.ptrs.size === 2) {
      const d = this.pinchDist();
      if (this.pinch) { this.fovTarget = THREE.MathUtils.clamp(this.fovTarget * (this.pinch / d), this.minFov, this.maxFov); this.fov = this.fovTarget; }
      this.pinch = d;
    }
  }
  up(e) {
    const p = this.ptrs.get(e.pointerId);
    this.ptrs.delete(e.pointerId);
    if (this.ptrs.size < 2) this.pinch = 0;
    if (!p || !this.enabled) return;
    const moved = Math.hypot(e.clientX - p.sx, e.clientY - p.sy);
    // Mouse: a click fires. Touch: tapping does not fire (too easy to do by accident);
    // there is a FIRE button instead.
    if (this.clickFire !== false && p.type === 'mouse' && e.button === 0 && moved < 6 && performance.now() - p.t < 400) { this.vel.x = this.vel.y = 0; this.onFire(); }
  }
  clamp() {
    this.pitch = THREE.MathUtils.clamp(this.pitch, -80, 80);
    this.yaw = ((this.yaw % 360) + 360) % 360;
  }

  update(dt) {
    if (!this.enabled) return;
    const k = this.keys, s = this.fov * 0.9 * dt;
    if (k.has('ArrowLeft') || k.has('KeyA')) this.yaw -= s;
    if (k.has('ArrowRight') || k.has('KeyD')) this.yaw += s;
    if (k.has('ArrowUp') || k.has('KeyW')) this.pitch += s;
    if (k.has('ArrowDown') || k.has('KeyS')) this.pitch -= s;
    // past the photo (only where the formula layer allows it) zoom runs 3× faster: there are many more decades to cover
    const zr = this.fov < 0.5 ? 6.6 : 2.2;
    if (k.has('KeyE') || k.has('Equal') || k.has('NumpadAdd')) this.zoomBy(Math.exp(-zr * dt));
    if (k.has('KeyQ') || k.has('Minus') || k.has('NumpadSubtract')) this.zoomBy(Math.exp(zr * dt));
    if (this.ptrs.size === 0) {
      this.yaw += this.vel.x * dt; this.pitch += this.vel.y * dt;
      const d = Math.exp(-dt * 7); this.vel.x *= d; this.vel.y *= d;
    }
    this.fov += (this.fovTarget - this.fov) * (1 - Math.exp(-dt * 12));
    this.clamp();
  }
}
