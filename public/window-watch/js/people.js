// People standing in windows. Each one is a small textured quad placed on the sphere at a
// (u, v) point from the mission file, just in front of the city texture.
//
// Hit detection: a ray from the centre through the crosshair is tested against the quads,
// then against the person's own silhouette (alpha mask), with the same idle/fall animation
// the shader applies. So you hit what you see, not a box around it.
import * as THREE from 'three';
import { RADIUS, D2R, uvToLonLat, lonLatToDir } from './world.js';

export const JACKETS = {
  red: '#d4202c', green: '#2f7a3a', navy: '#243a6b', grey: '#7c8088', black: '#1c1c22',
  mustard: '#c49a2a', brown: '#6a4428', teal: '#21807f', white: '#e6e8ee', purple: '#5d3a7a',
};

const TEX_W = 192;

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

// Draws one person on a canvas whose aspect matches their window. The window sill is the
// bottom edge, so we only see them from the waist up.
export function paintPerson(p) {
  const W = TEX_W, H = Math.round(TEX_W * (p.h / p.w));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const cx = W * 0.5 + (p.pose === 'look' ? -W * 0.04 : 0);
  const unit = W * 0.92;                      // body scale follows window width
  const shoulderY = H - unit * 0.62;
  const headR = unit * 0.15;
  const headY = shoulderY - headR * 1.25;
  const jacket = JACKETS[p.jacket] || p.jacket;
  const sw = unit * 0.78;

  // Torso
  let g = x.createLinearGradient(0, shoulderY, 0, H);
  g.addColorStop(0, shade(jacket, 1.05)); g.addColorStop(1, shade(jacket, 0.6));
  x.fillStyle = g;
  x.beginPath(); x.roundRect(cx - sw / 2, shoulderY, sw, H - shoulderY + 4, [unit * 0.16, unit * 0.16, 0, 0]); x.fill();
  // Arms
  x.fillStyle = shade(jacket, 0.8);
  x.beginPath(); x.roundRect(cx - sw / 2 - unit * 0.01, shoulderY + unit * 0.08, unit * 0.15, H, unit * 0.07); x.fill();
  if (p.pose !== 'phone') { x.beginPath(); x.roundRect(cx + sw / 2 - unit * 0.14, shoulderY + unit * 0.08, unit * 0.15, H, unit * 0.07); x.fill(); }
  // Zip and collar
  x.fillStyle = shade(jacket, 0.55); x.fillRect(cx - 1, shoulderY + unit * 0.08, 2, H);
  x.fillStyle = shade(jacket, 1.25);
  x.beginPath(); x.moveTo(cx - unit * 0.13, shoulderY - 2); x.lineTo(cx, shoulderY + unit * 0.12); x.lineTo(cx + unit * 0.13, shoulderY - 2); x.closePath(); x.fill();
  // Neck
  x.fillStyle = shade(p.skin, 0.8); x.fillRect(cx - headR * 0.42, headY + headR * 0.6, headR * 0.84, shoulderY - headY - headR * 0.4);
  if (p.scarf) {
    const sc = p.scarf === 'red' ? '#b01822' : p.scarf === 'white' ? '#eceff4' : p.scarf;
    x.fillStyle = sc; x.beginPath(); x.roundRect(cx - headR * 0.85, shoulderY - headR * 0.35, headR * 1.7, headR * 0.6, headR * 0.25); x.fill();
    x.fillRect(cx + headR * 0.2, shoulderY, headR * 0.4, unit * 0.3);
  }
  // Head
  x.fillStyle = p.skin;
  x.beginPath(); x.ellipse(cx, headY, headR * 0.88, headR, 0, 0, 7); x.fill();
  // Hair
  x.fillStyle = p.hair;
  if (p.hairStyle !== 'bald') {
    x.beginPath(); x.ellipse(cx, headY - headR * 0.25, headR * 0.92, headR * 0.82, 0, Math.PI, 0); x.fill();
    if (p.hairStyle === 'long') { x.fillRect(cx - headR * 0.95, headY - headR * 0.3, headR * 0.32, headR * 1.7); x.fillRect(cx + headR * 0.63, headY - headR * 0.3, headR * 0.32, headR * 1.7); }
    if (p.hairStyle === 'bun') { x.beginPath(); x.arc(cx, headY - headR * 1.05, headR * 0.38, 0, 7); x.fill(); }
  }
  // Face: eyes, a hint of nose shadow
  x.fillStyle = 'rgba(20,10,10,0.85)';
  const ex = p.pose === 'look' ? -headR * 0.18 : 0;
  x.beginPath(); x.arc(cx - headR * 0.32 + ex, headY + headR * 0.05, headR * 0.08, 0, 7); x.arc(cx + headR * 0.32 + ex, headY + headR * 0.05, headR * 0.08, 0, 7); x.fill();
  x.fillStyle = 'rgba(120,40,40,0.35)'; x.fillRect(cx - headR * 0.2 + ex, headY + headR * 0.5, headR * 0.4, headR * 0.08);
  // Hats
  if (p.hat === 'santa') {
    x.fillStyle = '#d4202c';
    x.beginPath(); x.moveTo(cx - headR * 0.95, headY - headR * 0.45); x.quadraticCurveTo(cx + headR * 0.2, headY - headR * 2.6, cx + headR * 1.25, headY - headR * 1.6); x.lineTo(cx + headR * 0.95, headY - headR * 0.45); x.fill();
    x.fillStyle = '#f4f4f4';
    x.beginPath(); x.roundRect(cx - headR * 1.0, headY - headR * 0.7, headR * 2.0, headR * 0.42, headR * 0.2); x.fill();
    x.beginPath(); x.arc(cx + headR * 1.25, headY - headR * 1.6, headR * 0.26, 0, 7); x.fill();
  } else if (p.hat === 'beanie') {
    x.fillStyle = p.jacket === 'red' ? '#20303a' : '#3a2a50';
    x.beginPath(); x.ellipse(cx, headY - headR * 0.35, headR * 0.95, headR * 0.85, 0, Math.PI, 0); x.fill();
    x.fillRect(cx - headR * 0.97, headY - headR * 0.45, headR * 1.94, headR * 0.3);
  }
  // Props
  if (p.pose === 'mug') {
    x.fillStyle = p.skin; x.beginPath(); x.arc(cx - unit * 0.06, H - unit * 0.18, unit * 0.06, 0, 7); x.arc(cx + unit * 0.1, H - unit * 0.18, unit * 0.06, 0, 7); x.fill();
    x.fillStyle = '#f2efe8'; x.fillRect(cx - unit * 0.02, H - unit * 0.3, unit * 0.12, unit * 0.14);
    x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(cx + unit * 0.01, H - unit * 0.42, unit * 0.02, unit * 0.1);
  } else if (p.pose === 'phone') {
    x.fillStyle = shade(jacket, 0.85);
    x.beginPath(); x.roundRect(cx + headR * 0.7, headY + headR * 0.1, unit * 0.13, H, unit * 0.06); x.fill();
    x.fillStyle = p.skin; x.beginPath(); x.arc(cx + headR * 0.95, headY + headR * 0.15, headR * 0.3, 0, 7); x.fill();
    x.fillStyle = '#9fd4ff'; x.fillRect(cx + headR * 0.75, headY - headR * 0.25, headR * 0.18, headR * 0.6);
  }
  // Warm rim light from the room behind them
  x.globalCompositeOperation = 'source-atop';
  g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(255,200,120,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0.25)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'source-over';
  return c;
}

const vert = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const frag = /* glsl */`
uniform sampler2D map; uniform float uOffX, uOffY, uTilt, uOpacity, uDim, uFlash;
varying vec2 vUv;
void main(){
  vec2 p = vUv; p.x -= uOffX; p.y += uOffY;
  vec2 d = p - vec2(0.5, 0.0); float s = sin(uTilt), c = cos(uTilt);
  p = vec2(0.5, 0.0) + vec2(c*d.x - s*d.y, s*d.x + c*d.y);
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) discard;
  vec4 t = texture2D(map, p);
  if (t.a < 0.03) discard;
  vec3 col = mix(t.rgb * (1.0 - uDim), vec3(1.0, 0.95, 0.8), uFlash);
  gl_FragColor = vec4(col, t.a * uOpacity);
  #include <colorspace_fragment>
}`;

export class People {
  constructor(scene, mission) {
    this.scene = scene;
    this.list = [];
    this.group = new THREE.Group();
    scene.add(this.group);
    const want = mission.target;
    mission.people.forEach((p, i) => {
      const canvas = paintPerson(p);
      const mask = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      const r = RADIUS * 0.985;
      const geo = new THREE.PlaneGeometry(2 * r * Math.tan((p.w / 2) * D2R), 2 * r * Math.tan((p.h / 2) * D2R));
      const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: tex }, uOffX: { value: 0 }, uOffY: { value: 0 }, uTilt: { value: 0 }, uOpacity: { value: 1 }, uDim: { value: 0 }, uFlash: { value: 0 } },
        vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const { lon, lat } = uvToLonLat(p.u, p.v);
      mesh.position.copy(lonLatToDir(lon, lat).multiplyScalar(r));
      mesh.lookAt(0, 0, 0);
      mesh.userData.index = i;
      this.group.add(mesh);
      const seed = i * 9.137;
      this.list.push({
        def: p, mesh, mat, mask, lon, lat,
        isTarget: Object.entries(want).every(([k, v]) => p[k] === v),
        state: 'idle', t0: 0, seed,
        // wanderers step away from the window now and then
        wander: p.wander ? { next: 4 + (seed % 9), phase: 'in', dir: (i % 2 ? 1 : -1), t: 0 } : null,
      });
    });
    this.targetsTotal = this.list.filter((p) => p.isTarget).length;
    this.ray = new THREE.Raycaster();
  }

  update(t, dt) {
    for (const p of this.list) {
      const u = p.mat.uniforms;
      if (p.state === 'idle') {
        u.uOffX.value = Math.sin(t * 0.7 + p.seed) * 0.03;
        u.uTilt.value = Math.sin(t * 0.5 + p.seed * 2) * 0.03;
        const w = p.wander;
        if (w) {
          w.next -= dt;
          if (w.phase === 'in' && w.next <= 0) { w.phase = 'out'; w.t = 0; }
          if (w.phase === 'out') { w.t = Math.min(1, w.t + dt / 1.4); if (w.t >= 1) { w.phase = 'away'; w.next = 2 + (p.seed * 3.1 % 4); } }
          if (w.phase === 'away' && w.next <= 0) { w.phase = 'back'; }
          if (w.phase === 'back') { w.t = Math.max(0, w.t - dt / 1.4); if (w.t <= 0) { w.phase = 'in'; w.next = 6 + (p.seed * 7.3 % 10); w.dir *= -1; } }
          const e = w.t * w.t * (3 - 2 * w.t);
          u.uOffX.value += e * 1.05 * w.dir;
        }
      } else if (p.state === 'falling') {
        const k = (t - p.t0);
        u.uFlash.value = Math.max(0, 1 - k * 6);
        u.uTilt.value = Math.min(0.5, k * 1.6) * (p.seed % 2 > 1 ? 1 : -1);
        u.uOffY.value = Math.max(0, (k - 0.25)) ** 2 * 2.2;
        u.uDim.value = Math.min(0.5, k * 0.8);
        if (k > 1.6) { p.state = 'down'; p.mesh.visible = false; }
      }
    }
  }

  // Returns the person hit by a ray along `dir` (from the origin), or null.
  shoot(dir) {
    this.ray.set(new THREE.Vector3(), dir);
    const hits = this.ray.intersectObjects(this.group.children.filter((m) => m.visible), false);
    for (const h of hits) {
      const p = this.list[h.object.userData.index];
      if (p.state !== 'idle') continue;
      if (this.alphaAt(p, h.uv) > 0.5) return { person: p, point: h.point };
    }
    return null;
  }

  // Same transform as the fragment shader, done on the CPU.
  alphaAt(p, uv) {
    const u = p.mat.uniforms;
    let x = uv.x - u.uOffX.value, y = uv.y + u.uOffY.value;
    const dx = x - 0.5, dy = y, s = Math.sin(u.uTilt.value), c = Math.cos(u.uTilt.value);
    x = 0.5 + c * dx - s * dy; y = s * dx + c * dy;
    if (x < 0 || x > 1 || y < 0 || y > 1) return 0;
    const m = p.mask, px = Math.min(m.width - 1, Math.floor(x * m.width)), py = Math.min(m.height - 1, Math.floor((1 - y) * m.height));
    return m.data[(py * m.width + px) * 4 + 3] / 255;
  }

  reset() {
    for (const p of this.list) {
      p.state = 'idle'; p.mesh.visible = true;
      for (const k of ['uOffY', 'uTilt', 'uDim', 'uFlash']) p.mat.uniforms[k].value = 0;
    }
  }

  knockDown(p, t) { p.state = 'falling'; p.t0 = t; }
}
