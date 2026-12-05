// People who are part of the photograph itself.
//
// Each person is marked in the mission file by a box in panorama u,v (bottom edge = window
// sill). At load time, for every box:
//   1. Harmonic fill: solve Laplace's equation over the box with the box's top and side
//      pixels as boundary values (Neumann at the sill). That is the smoothest possible
//      "empty window" consistent with the surroundings: what the room looks like without them.
//   2. Background subtraction: pixels that differ from that fill are the person → an alpha mask.
//   3. Recolour (optional): the mission can repaint their clothing, luminance-preserving, so one
//      photo serves "red jacket" today and "green coat" tomorrow.
//   4. Two small sphere patches go over the box: the empty window, and the cut-out person.
//      They stay hidden until the person is hit; then the cut-out slumps below the sill.
// Hit test: ray → panorama pixel → is that pixel inside the person's mask (with the same
// animation transform the shader uses)?
import * as THREE from 'three';
import { RADIUS } from './world.js';
import { uvPatch } from './photoWorld.js';

const frag = /* glsl */`
uniform sampler2D map; uniform float uOffY, uTilt, uDim, uFlash, uSill, uOpacity;
varying vec2 vUv;
void main(){
  if (vUv.y < uSill) discard;                 // hidden behind the sill
  vec2 p = vUv; p.y += uOffY;
  vec2 d = p - vec2(0.5, uSill); float s = sin(uTilt), c = cos(uTilt);
  p = vec2(0.5, uSill) + vec2(c*d.x - s*d.y, s*d.x + c*d.y);
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) discard;
  vec4 t = texture2D(map, p);
  if (t.a < 0.02) discard;
  gl_FragColor = vec4(mix(t.rgb * (1.0 - uDim), vec3(1.0, 0.95, 0.85), uFlash), t.a * uOpacity);
  #include <colorspace_fragment>
}`;
const vert = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// Laplace solve on a w×h grid of RGB. Dirichlet on top/left/right rows (the box border),
// Neumann (mirror) on the bottom so the sill doesn't bleed upward. Initialised with a
// Coons-style blend so a few hundred Jacobi sweeps converge.
export function harmonicFill(src, w, h, iters = 300) {
  const out = new Float32Array(w * h * 3);
  const at = (x, y, c) => src[(y * w + x) * 4 + c];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    const s = x / (w - 1), t = y / (h - 1);
    const lr = (1 - s) * at(0, y, c) + s * at(w - 1, y, c);
    out[(y * w + x) * 3 + c] = (x === 0 || x === w - 1 || y === 0) ? at(x, y, c) : lr * 0.6 + at(x, 0, c) * 0.4 * (1 - t) + lr * 0.4 * t;
  }
  const tmp = new Float32Array(out);
  for (let k = 0; k < iters; k++) {
    for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) {
      const yb = y === h - 1 ? y - 1 : y + 1;
      for (let c = 0; c < 3; c++) {
        const i = (y * w + x) * 3 + c;
        tmp[i] = 0.25 * (out[i - 3] + out[i + 3] + out[((y - 1) * w + x) * 3 + c] + out[(yb * w + x) * 3 + c]);
      }
    }
    out.set(tmp);
  }
  return out;
}

// The empty-window model. Windows are full of vertical structure (mullions, curtains, frame
// edges) that carries on straight down behind a person, while the room light changes slowly.
// So: extrude the rows above the head straight down (median per column), then fix the
// lighting by solving Laplace's equation for the residual (photo − extrusion) with the box's
// sides and top as boundary values. Result = extrusion + harmonic residual.
function windowModel(src, w, h) {
  const k = Math.max(2, Math.round(h * 0.12));
  const col = new Float32Array(w * 3);
  for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    const v = []; for (let y = 0; y < k; y++) v.push(src[(y * w + x) * 4 + c]);
    v.sort((a, b) => a - b); col[x * 3 + c] = v[v.length >> 1];
  }
  const res = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) res[(y * w + x) * 4 + c] = src[(y * w + x) * 4 + c] - col[x * 3 + c];
  const fill = harmonicFill(res, w, h, 200);
  const out = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) out[(y * w + x) * 3 + c] = col[x * 3 + c] + fill[(y * w + x) * 3 + c];
  return out;
}

// Replace border pixels that don't look like the room behind the person (window frames,
// curtains, wall) with the median border colour, so the fill models the lit room only.
function robustBorder(src, w, h) {
  const out = new Uint8ClampedArray(src);
  const idx = [];
  for (let x = 0; x < w; x++) idx.push(x);                          // top row
  for (let y = 1; y < h; y++) idx.push(y * w, y * w + w - 1);       // sides
  const med = [0, 1, 2].map((c) => { const v = idx.map((i) => src[i * 4 + c]).sort((a, b) => a - b); return v[v.length >> 1]; });
  for (const i of idx) {
    const d = Math.max(...[0, 1, 2].map((c) => Math.abs(src[i * 4 + c] - med[c])));
    if (d > 45) for (let c = 0; c < 3; c++) out[i * 4 + c] = med[c];
  }
  return out;
}
const morph = (f) => (m, w, h) => {
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = f === 'min' ? 1 : f === 'max' ? 0 : 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = Math.min(w - 1, Math.max(0, x + dx)), yy = Math.min(h - 1, Math.max(0, y + dy)), q = m[yy * w + xx];
      v = f === 'min' ? Math.min(v, q) : f === 'max' ? Math.max(v, q) : v + q / 9;
    }
    o[y * w + x] = v;
  }
  return o;
};
const erode3 = morph('min'), dilate3 = morph('max'), blur3 = morph('avg');

function solidify(m, w, h) {
  const lab = new Int32Array(w * h).fill(-1), sizes = [];
  for (let i = 0; i < w * h; i++) {
    if (m[i] < 0.5 || lab[i] >= 0) continue;
    const id = sizes.length, stack = [i]; lab[i] = id; let n = 0;
    while (stack.length) {
      const j = stack.pop(); n++;
      const x = j % w, y = (j / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy, k = yy * w + xx;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h || lab[k] >= 0 || m[k] < 0.5) continue;
        lab[k] = id; stack.push(k);
      }
    }
    sizes.push(n);
  }
  const out = new Float32Array(w * h);
  if (!sizes.length) return out;
  // Keep the biggest blob plus any sizeable blob above or below it (a head separated from
  // the body by a neck the colour of the room), then fill each row between its outer pixels.
  const big = sizes.indexOf(Math.max(...sizes));
  const bx = (id) => { let a = w, b = -1; for (let i = 0; i < w * h; i++) if (lab[i] === id) { const x = i % w; a = Math.min(a, x); b = Math.max(b, x); } return [a, b]; };
  const [ba, bb] = bx(big);
  const keep = new Set([big]);
  sizes.forEach((n, id) => { if (id !== big && n >= sizes[big] * 0.08) { const [a, b] = bx(id); if (b >= ba && a <= bb) keep.add(id); } });
  for (let y = 0; y < h; y++) {
    let a = -1, b = -1;
    for (let x = 0; x < w; x++) if (keep.has(lab[y * w + x])) { if (a < 0) a = x; b = x; }
    for (let x = a; a >= 0 && x <= b; x++) out[y * w + x] = 1;
  }
  // ...and each column between its top and bottom pixel (fills the neck under a head)
  for (let x = 0; x < w; x++) {
    let a = -1, b = -1;
    for (let y = 0; y < h; y++) if (out[y * w + x]) { if (a < 0) a = y; b = y; }
    for (let y = a; a >= 0 && y <= b; y++) out[y * w + x] = 1;
  }
  return out;
}

export class PhotoPeople {
  constructor(scene, mission, world) {
    this.scene = scene; this.world = world;
    this.list = [];
    this.group = new THREE.Group(); scene.add(this.group);
    const want = mission.target;
    const touched = new Set();
    mission.people.forEach((def, i) => {
      // Work in the sharpest image that covers this person (a detail tile if there is one)
      const S = world.sourceAt((def.u0 + def.u1) / 2, (def.v0 + def.v1) / 2), { W, H, ctx } = S;
      const pad = 1;
      // the box's corners in this source's pixels (a zoom layer may be rotated or in perspective)
      const cs = [[def.u0, def.v1], [def.u1, def.v1], [def.u0, def.v0], [def.u1, def.v0]].map(([u, v]) => world.uvToPx(u, v, S));
      const tl = { x: Math.min(...cs.map((c) => c.x)), y: Math.min(...cs.map((c) => c.y)) };
      const br = { x: Math.max(...cs.map((c) => c.x)), y: Math.max(...cs.map((c) => c.y)) };
      const x0 = Math.floor(tl.x) - pad, x1 = Math.ceil(br.x) + pad;
      const y0 = Math.floor(tl.y) - pad, ySill = Math.round(br.y);
      const y1 = ySill + 1;
      const w = x1 - x0, h = y1 - y0;
      if (w < 4 || h < 4 || x0 < 0 || x1 > W || y0 < 0 || y1 > H) return;
      const q0 = world.pxToUv(x0, y1, S), q1 = world.pxToUv(x1, y0, S); // exact u,v of the pixel box
      const img = ctx.getImageData(x0, y0, w, h);
      const src = img.data;
      const bg = windowModel(src, w, h);

      // Mask from background difference, softened, kept inside the border
      const m = new Float32Array(w * h);
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const d = Math.max(Math.abs(src[i * 4] - bg[i * 3]), Math.abs(src[i * 4 + 1] - bg[i * 3 + 1]), Math.abs(src[i * 4 + 2] - bg[i * 3 + 2]));
        m[i] = Math.min(1, Math.max(0, (d - (def.t0 ?? 24)) / ((def.t1 ?? 60) - (def.t0 ?? 24))));
      }
      // Morphological opening (erode, then dilate) removes thin lines such as window mullions,
      // then a 3×3 blur gives the cut-out a soft, photographic edge.
      // Then keep the largest connected blob (the person, not stray mullions or curtains)
      // and fill each row between its outermost pixels, so a face the same colour as the
      // room behind it still counts as part of them.
      const mask = blur3(solidify(dilate3(erode3(m, w, h), w, h), w, h), w, h);

      // Optional clothing recolour: torso = lower part of the box
      if (def.recolor) {
        const [tr, tg, tb] = hexRgb(def.recolor), tl = Math.max(8, lum(tr, tg, tb));
        let head = 0; while (head < h - 1 && !mask.subarray(head * w, head * w + w).some((a) => a > 0.5)) head++;
        const torsoY = Math.floor(head + (h - head) * (def.torso ?? 0.38)); // below the head
        for (let y = torsoY; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x, a = Math.max(0, (mask[i] - 0.5) * 2);
          if (a <= 0) continue;
          const L = lum(src[i * 4], src[i * 4 + 1], src[i * 4 + 2]);
          const k = (L / tl) * 1.15;
          for (let c = 0; c < 3; c++) {
            const v = [tr, tg, tb][c] * k;
            src[i * 4 + c] = src[i * 4 + c] * (1 - a * 0.92) + Math.min(255, v) * a * 0.92;
          }
        }
        ctx.putImageData(img, x0, y0); touched.add(S);
      }

      // Cut-out person (RGBA) and the empty window (RGB + a touch of noise)
      const cut = document.createElement('canvas'); cut.width = w; cut.height = h;
      const cctx = cut.getContext('2d'); const cd = cctx.createImageData(w, h);
      const emp = document.createElement('canvas'); emp.width = w; emp.height = h;
      const ectx = emp.getContext('2d'); const ed = ectx.createImageData(w, h);
      for (let i = 0; i < w * h; i++) {
        for (let c = 0; c < 3; c++) { cd.data[i * 4 + c] = src[i * 4 + c]; ed.data[i * 4 + c] = bg[i * 3 + c] + (Math.random() - 0.5) * 3; }
        cd.data[i * 4 + 3] = mask[i] * 255; ed.data[i * 4 + 3] = 255;
      }
      cctx.putImageData(cd, 0, 0); ectx.putImageData(ed, 0, 0);
      const ctex = new THREE.CanvasTexture(cut); ctex.colorSpace = THREE.SRGBColorSpace;
      const etex = new THREE.CanvasTexture(emp); etex.colorSpace = THREE.SRGBColorSpace;
      const empty = new THREE.Mesh(world.sourcePatch(S, x0, y0, x1, y1, RADIUS * 0.99, 4), new THREE.MeshBasicMaterial({ map: etex, depthWrite: false }));
      const uSill = 1 - (ySill - y0) / h;
      const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: ctex }, uOffY: { value: 0 }, uTilt: { value: 0 }, uDim: { value: 0 }, uFlash: { value: 0 }, uSill: { value: uSill }, uOpacity: { value: 1 } },
        vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false,
      });
      const mesh = new THREE.Mesh(world.sourcePatch(S, x0, y0, x1, y1, RADIUS * 0.985, 4), mat);
      empty.visible = mesh.visible = false;
      empty.renderOrder = 1; mesh.renderOrder = 2;
      this.group.add(empty, mesh);
      this.list.push({
        def, mesh, empty, mat, mask, box: { x0, y0, w, h }, src: S, seed: i * 7.31, cut, emp,
        isTarget: Object.entries(want).every(([k, v]) => def[k] === v),
        state: 'idle', t0: 0,
      });
    });
    for (const S of touched) S.tex.needsUpdate = true; // recolours went into the image
    this.targetsTotal = this.list.filter((p) => p.isTarget).length;
  }

  reset() {
    for (const p of this.list) {
      p.state = 'idle'; p.mesh.visible = p.empty.visible = false;
      Object.assign(p.mat.uniforms, {}); for (const k of ['uOffY', 'uTilt', 'uDim', 'uFlash']) p.mat.uniforms[k].value = 0;
    }
  }

  update(t) {
    for (const p of this.list) {
      if (p.state !== 'falling') continue;
      const u = p.mat.uniforms, k = t - p.t0;
      u.uFlash.value = Math.max(0, 0.6 - k * 4);
      u.uTilt.value = Math.min(0.35, k * 1.2) * (p.seed % 2 > 1 ? 1 : -1);
      u.uOffY.value = Math.max(0, k - 0.2) ** 2 * 1.8;
      u.uDim.value = Math.min(0.45, k * 0.6);
      if (k > 1.8) { p.state = 'down'; p.mesh.visible = false; }
    }
  }

  alphaAt(p, px, py) {
    const { x0, y0, w, h } = p.box;
    const ux = (px - x0) / w, uy = 1 - (py - y0) / h;
    if (ux < 0 || ux > 1 || uy < p.mat.uniforms.uSill.value || uy > 1) return 0;
    const ix = Math.min(w - 1, Math.floor(ux * w)), iy = Math.min(h - 1, Math.floor((1 - uy) * h));
    return p.mask[iy * w + ix];
  }

  shoot(dir) {
    const uv = this.world.dirToUv(dir);
    let best = null;
    for (const p of this.list) {
      if (p.state !== 'idle') continue;
      const { x, y } = this.world.uvToPx(uv.u, uv.v, p.src);
      // Be a little forgiving: test the pixel and its 4 neighbours
      const a = Math.max(this.alphaAt(p, x, y), 0.8 * Math.max(this.alphaAt(p, x + 1, y), this.alphaAt(p, x - 1, y), this.alphaAt(p, x, y + 1), this.alphaAt(p, x, y - 1)));
      if (a > 0.45) { best = p; break; }
    }
    return best ? { person: best, point: dir.clone().multiplyScalar(RADIUS * 0.98) } : null;
  }

  knockDown(p, t) { p.state = 'falling'; p.t0 = t; p.mesh.visible = p.empty.visible = true; }
}
