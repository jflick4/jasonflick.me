// Visual effects: falling snow near the camera, plus impact effects out on the sphere.
import * as THREE from 'three';
import { D2R } from './world.js';

function dotTexture(soft = true) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(soft ? 0.35 : 0.7, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function textTexture(txt, color, font = 'bold 96px Georgia, serif') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = 'rgba(0,0,0,0.8)'; x.shadowBlur = 8;
  x.fillStyle = color; x.fillText(txt, 128, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function ringTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.strokeStyle = '#fff'; x.lineWidth = 6; x.beginPath(); x.arc(64, 64, 56, 0, 7); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Effects {
  constructor(scene, weather = 'snow') {
    this.scene = scene;
    this.weather = weather;
    this.items = [];
    this.dot = dotTexture();
    this.ring = ringTexture();
    this.zzz = textTexture('z z Z', '#bfe3ff', 'italic bold 84px Georgia, serif');
    this.snow = weather === 'rain' ? this.makeRain() : this.makeSnow();
    if (weather === 'none') this.snow.visible = false;
  }

  // Rain: short streaks close to the eye, falling fast with a little wind
  makeRain() {
    const N = 1400, pos = new Float32Array(N * 6), vel = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const r = 3 + Math.random() * 60, th = Math.random() * Math.PI * 2, y = (Math.random() - 0.5) * 80;
      const x = Math.cos(th) * r, z = Math.sin(th) * r, len = 0.6 + Math.random() * 0.8;
      pos.set([x, y, z, x + 0.08 * len, y - len, z], i * 6);
      vel[i] = 28 + Math.random() * 14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xaab4c8, transparent: true, opacity: 0.35, depthWrite: false });
    const ls = new THREE.LineSegments(geo, mat);
    ls.frustumCulled = false; ls.renderOrder = 5; ls.userData.vel = vel; ls.userData.rain = true;
    this.scene.add(ls);
    return ls;
  }

  makeSnow() {
    const N = 1600, pos = new Float32Array(N * 3), vel = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const r = 4 + Math.random() * 70, th = Math.random() * Math.PI * 2, y = (Math.random() - 0.5) * 80;
      pos.set([Math.cos(th) * r, y, Math.sin(th) * r], i * 3);
      vel[i] = 1.2 + Math.random() * 1.8;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ size: 0.22, map: this.dot, transparent: true, depthWrite: false, opacity: 0.8, color: 0xdfe9ff });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    pts.userData.vel = vel;
    this.scene.add(pts);
    return pts;
  }

  // Angular size helper: world size of `deg` degrees at distance d.
  static ang(deg, d) { return 2 * d * Math.tan((deg / 2) * D2R); }

  sprite(tex, pos, deg, color, life, update) {
    const m = new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, depthTest: false });
    const s = new THREE.Sprite(m);
    s.position.copy(pos);
    const d = pos.length();
    s.scale.setScalar(Effects.ang(deg, d));
    s.renderOrder = 10;
    this.scene.add(s);
    this.items.push({ obj: s, t: 0, life, update, base: s.scale.x, start: pos.clone(), d });
  }

  burst(pos, color, count, spreadDeg, sizePx) {
    const geo = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3), v = [];
    const d = pos.length();
    const n = pos.clone().normalize();
    const t1 = new THREE.Vector3(0, 1, 0).cross(n).normalize(), t2 = n.clone().cross(t1);
    for (let i = 0; i < count; i++) {
      p.set([pos.x, pos.y, pos.z], i * 3);
      const a = Math.random() * Math.PI * 2, s = Effects.ang(spreadDeg, d) * (0.3 + Math.random());
      v.push(t1.clone().multiplyScalar(Math.cos(a) * s).add(t2.clone().multiplyScalar(Math.sin(a) * s)));
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const mat = new THREE.PointsMaterial({ size: sizePx, sizeAttenuation: false, map: this.dot, color, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, mat);
    pts.renderOrder = 11; pts.frustumCulled = false;
    this.scene.add(pts);
    const g = Effects.ang(spreadDeg * 1.5, d);
    this.items.push({ obj: pts, t: 0, life: 1.1, update: (it, k) => {
      const a = geo.attributes.position;
      for (let i = 0; i < count; i++) {
        a.array[i * 3] = pos.x + v[i].x * k; a.array[i * 3 + 1] = pos.y + v[i].y * k - g * k * k; a.array[i * 3 + 2] = pos.z + v[i].z * k;
      }
      a.needsUpdate = true; mat.opacity = 1 - k;
    } });
  }

  hit(pos, good) {
    if (this.lifelike) { // photo maps: no cartoon effects, just a small puff of glass/snow
      this.burst(pos, good ? 0xfff1d0 : 0xff6060, 16, 0.25, 2.5);
      return;
    }
    this.sprite(this.ring, pos, 0.35, good ? 0xffe08a : 0xff5050, 0.5, (it, k) => { it.obj.scale.setScalar(it.base * (1 + k * 3)); it.obj.material.opacity = 1 - k; });
    this.burst(pos, good ? 0xffd66b : 0xff4040, 40, 1.2, 5);
    this.burst(pos, 0xffffff, 18, 0.7, 3);
    if (good) {
      const up = new THREE.Vector3(0, 1, 0);
      this.sprite(this.zzz, pos, 0.9, 0xffffff, 2.6, (it, k) => {
        it.obj.position.copy(it.start).addScaledVector(up, Effects.ang(1.4, it.d) * k);
        it.obj.material.opacity = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
      });
    }
  }

  miss(pos) {
    this.burst(pos, 0xe8f0ff, 22, 0.35, 3);
    this.sprite(this.dot, pos, 0.25, 0xffffff, 0.6, (it, k) => { it.obj.scale.setScalar(it.base * (1 + k * 2)); it.obj.material.opacity = 0.8 * (1 - k); });
  }

  update(dt, fov) {
    const a = this.snow.geometry.attributes.position, vel = this.snow.userData.vel;
    const arr = a.array, t = performance.now() / 1000;
    if (this.snow.userData.rain) {
      for (let i = 0; i < vel.length; i++) {
        const d = vel[i] * dt;
        arr[i * 6 + 1] -= d; arr[i * 6 + 4] -= d; arr[i * 6] += d * 0.08; arr[i * 6 + 3] += d * 0.08;
        if (arr[i * 6 + 4] < -40) { arr[i * 6 + 1] += 80; arr[i * 6 + 4] += 80; }
      }
      a.needsUpdate = true;
      this.snow.material.opacity = THREE.MathUtils.clamp(fov / 50, 0.08, 0.35);
    } else for (let i = 0; i < vel.length; i++) {
      arr[i * 3 + 1] -= vel[i] * dt;
      arr[i * 3] += Math.sin(t * 0.6 + i) * dt * 0.6;
      if (arr[i * 3 + 1] < -40) arr[i * 3 + 1] += 80;
    }
    a.needsUpdate = true;
    // Through a high-magnification scope the close flakes are out of focus; keep them faint.
    if (!this.snow.userData.rain) this.snow.material.opacity = THREE.MathUtils.clamp(fov / 40, 0.15, 0.85);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      const k = Math.min(1, it.t / it.life);
      it.update(it, k);
      if (k >= 1) {
        this.scene.remove(it.obj);
        if (it.obj.isPoints) it.obj.geometry.dispose(); it.obj.material.dispose();
        this.items.splice(i, 1);
      }
    }
  }
}
