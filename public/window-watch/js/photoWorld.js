// Photo world: a 360° equirectangular photograph on the inside of the view sphere.
//
// The maths: in an equirectangular image, pixel column = longitude and pixel row = latitude.
// So photo pixel (x, y) ↔ sphere (u, v) ↔ (lon, lat) ↔ unit direction are exact, invertible
// conversions, and anything placed by pixel lines up perfectly with the photo.
//
// Extreme zoom: when one texel covers several screen pixels, the shader switches from the
// mipmapped lookup to a bicubic (Catmull-Rom) reconstruction, adds magnification-aware
// sharpening and a fine film grain that stays pixel-sized on screen. Edges stay crisp well
// past the photo's native resolution instead of turning into bilinear mush.
//
// Zoom layers (the "dive" in the concept clip): close-up images stacked inside the panorama.
// A close-up is a pinhole photo, and a pinhole photo is a projective map from its pixels to
// directions: dir ∝ A·(x, y, 1) for one 3×3 matrix A. So a layer is placed exactly by A,
// found either from the camera that took it ({view: {lon, lat, hfov}}) or from where its four
// corners land on the panorama ({corners: [[lon,lat] tl, tr, br, bl]}, e.g. from
// tools/register.py feature matching). Nothing has geometry or depth: every layer is pixels on
// the same sphere, so window and people rectangles line up at every zoom level by construction.
// Layers blend in with feathered edges and a colour gain that matches them to the layer below.
import * as THREE from 'three';
import { RADIUS, D2R, dirToLonLat, lonLatToDir } from './world.js';

export const photoVert = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export const cubicGLSL = /* glsl */`
vec4 cubic(sampler2D map, vec2 texSize, vec2 uv){
  // Catmull-Rom bicubic folded into 9 bilinear taps
  vec2 p = uv * texSize - 0.5, f = fract(p), t = floor(p) + 0.5;
  vec2 w0 = f*(-0.5 + f*(1.0 - 0.5*f)), w1 = 1.0 + f*f*(-2.5 + 1.5*f), w2 = f*(0.5 + f*(2.0 - 1.5*f)), w3 = f*f*(-0.5 + 0.5*f);
  vec2 w12 = w1 + w2, o12 = w2 / w12;
  vec2 t0 = (t - 1.0) / texSize, t3 = (t + 2.0) / texSize, t12 = (t + o12) / texSize;
  vec4 c = vec4(0.0);
  c += texture2D(map, vec2(t0.x,  t0.y))  * w0.x  * w0.y;
  c += texture2D(map, vec2(t12.x, t0.y))  * w12.x * w0.y;
  c += texture2D(map, vec2(t3.x,  t0.y))  * w3.x  * w0.y;
  c += texture2D(map, vec2(t0.x,  t12.y)) * w0.x  * w12.y;
  c += texture2D(map, vec2(t12.x, t12.y)) * w12.x * w12.y;
  c += texture2D(map, vec2(t3.x,  t12.y)) * w3.x  * w12.y;
  c += texture2D(map, vec2(t0.x,  t3.y))  * w0.x  * w3.y;
  c += texture2D(map, vec2(t12.x, t3.y))  * w12.x * w3.y;
  c += texture2D(map, vec2(t3.x,  t3.y))  * w3.x  * w3.y;
  return c;
}
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
`;

const frag = /* glsl */`
uniform sampler2D map; uniform vec2 texSize; uniform float uTime, uGrain, uExposure;
varying vec2 vUv;
${cubicGLSL}
void main(){
  vec2 texel = fwidth(vUv * texSize);
  float mag = 1.0 / max(max(texel.x, texel.y), 1e-4);   // screen pixels per texel
  vec4 c;
  if (mag > 1.2 && texel.x < 0.5) {                     // (texel.x guard skips the u=0/1 seam)
    c = cubic(map, texSize, vUv);
    vec4 soft = texture2D(map, vUv);
    c.rgb += (c.rgb - soft.rgb) * clamp((mag - 1.2) * 0.3, 0.0, 1.0);
  } else c = texture2D(map, vUv);
  float g = hash(gl_FragCoord.xy + fract(uTime * 13.1) * 91.7) - 0.5;
  c.rgb += g * uGrain * (0.4 + 0.6 * clamp(mag / 6.0, 0.0, 1.0));
  gl_FragColor = vec4(c.rgb * uExposure, 1.0);
  #include <colorspace_fragment>
}`;

// Same look, plus feathered edges and a colour gain, for zoom layers
const layerFrag = frag
  .replace('uniform sampler2D map;', 'uniform sampler2D map; uniform vec3 uGain; uniform float uFeather;')
  .replace('gl_FragColor = vec4(c.rgb * uExposure, 1.0);',
    'vec2 e = min(vUv, 1.0 - vUv) / uFeather; float a = smoothstep(0.0, 1.0, min(e.x, e.y));\n  gl_FragColor = vec4(c.rgb * uGain * uExposure, a);');

// ---------------------------------------------------------------- projective maths
// The 3×3 matrix taking the projective basis e1, e2, e3, (1,1,1) to four homogeneous points.
function basisTo(p1, p2, p3, p4) {
  const M = new THREE.Matrix3().set(p1.x, p2.x, p3.x, p1.y, p2.y, p3.y, p1.z, p2.z, p3.z);
  const l = p4.clone().applyMatrix3(M.clone().invert());
  return M.multiply(new THREE.Matrix3().set(l.x, 0, 0, 0, l.y, 0, 0, 0, l.z));
}
// A: pixel (x, y, 1) → direction, from where the image's corners point (tl, tr, br, bl)
export function homographyFromCorners(W, H, dirs) {
  const [tl, tr, br, bl] = dirs;
  const toDir = basisTo(tl, tr, bl, br);
  const fromPx = basisTo(new THREE.Vector3(0, 0, 1), new THREE.Vector3(W, 0, 1), new THREE.Vector3(0, H, 1), new THREE.Vector3(W, H, 1));
  return toDir.multiply(fromPx.invert());
}
// A for a pinhole camera looking at lon, lat with horizontal field of view hfov (no roll)
export function homographyFromView(W, H, { lon, lat, hfov, roll = 0 }) {
  const fwd = lonLatToDir(lon, lat);
  const right = new THREE.Vector3(-Math.sin(lon * D2R), 0, Math.cos(lon * D2R));
  const up = new THREE.Vector3().crossVectors(right, fwd);
  if (roll) { right.applyAxisAngle(fwd, roll * D2R); up.applyAxisAngle(fwd, roll * D2R); }
  const f = (W / 2) / Math.tan((hfov * D2R) / 2);
  // d = right·(x - W/2)/f + up·(H/2 - y)/f + fwd
  const R = new THREE.Matrix3().set(right.x, up.x, fwd.x, right.y, up.y, fwd.y, right.z, up.z, fwd.z);
  const Kinv = new THREE.Matrix3().set(1 / f, 0, -W / 2 / f, 0, -1 / f, H / 2 / f, 0, 0, 1);
  return R.multiply(Kinv);
}

export class PhotoWorld {
  constructor(renderer, scene, cfg) {
    this.renderer = renderer; this.scene = scene; this.cfg = cfg;
    this.city = null;
  }

  async load(onProgress = () => {}) {
    const img = await loadImage(this.cfg.url);
    onProgress(0.5);
    // Work on a canvas copy: photoPeople.js reads pixels from it and recolours clothing
    const maxTex = this.renderer.capabilities.maxTextureSize;
    const mobile = matchMedia('(pointer: coarse)').matches;
    const W = Math.min(img.naturalWidth, maxTex, mobile ? 4096 : 16384), H = Math.round(W / 2);
    const canvas = this.canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    this.ctx = canvas.getContext('2d', { willReadFrequently: true });
    this.ctx.drawImage(img, 0, 0, W, H);
    this.W = W; this.H = H;
    const tex = this.tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    tex.wrapS = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    const geo = new THREE.SphereGeometry(RADIUS, 192, 96); geo.scale(-1, 1, 1);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, texSize: { value: new THREE.Vector2(W, H) }, uTime: { value: 0 }, uGrain: { value: this.cfg.grain ?? 0.03 }, uExposure: { value: this.cfg.exposure ?? 1 } },
      vertexShader: photoVert, fragmentShader: frag, depthWrite: false,
    });
    this.base = new THREE.Mesh(geo, this.mat);
    this.base.renderOrder = -2;
    this.scene.add(this.base);
    // Every image the world is built from, as a "source": the panorama itself plus any
    // detail tiles (higher-resolution crops of a u,v box, e.g. made with an AI upscaler).
    this.sources = [{ u0: 0, v0: 0, u1: 1, v1: 1, W, H, canvas, ctx: this.ctx, tex, ppd: W / 360 }];
    const tiles = this.cfg.tiles || [];
    for (const [i, t] of tiles.entries()) {
      try { this.addTile(t, await loadImage(t.url)); } catch (e) { console.warn(e.message); }
      onProgress(0.5 + 0.4 * (i + 1) / tiles.length);
    }
    onProgress(0.9);
  }

  addTile(t, img) {
    const maxTex = this.renderer.capabilities.maxTextureSize;
    const W = Math.min(img.naturalWidth, maxTex), H = Math.round(W * img.naturalHeight / img.naturalWidth);
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0, W, H);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    const S = { ...t, W, H, canvas, ctx, tex };
    if (t.view || t.corners) {
      S.A = t.view ? homographyFromView(W, H, t.view) : homographyFromCorners(W, H, t.corners.map(([lo, la]) => lonLatToDir(lo, la)));
      S.Ainv = S.A.clone().invert();
      const c = this.srcToDir(S, W / 2, H / 2), e = this.srcToDir(S, W / 2 + 1, H / 2);
      S.ppd = 1 / (c.angleTo(e) / D2R);
    } else S.ppd = W / ((t.u1 - t.u0) * 360);
    // colour gain: average of the layer vs the average of what is under it already
    const under = this.sourceAt(...Object.values(this.dirToUv(this.srcToDir(S, W / 2, H / 2))));
    const a = [0, 0, 0], b = [0, 0, 0], N = 12;
    for (let gy = 1; gy < N; gy++) for (let gx = 1; gx < N; gx++) {
      const x = gx / N * W, y = gy / N * H;
      const p = ctx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
      const uv = this.dirToUv(this.srcToDir(S, x, y)), q = this.uvToPx(uv.u, uv.v, under);
      const r = under.ctx.getImageData(Math.max(0, Math.min(under.W - 1, Math.floor(q.x))), Math.max(0, Math.min(under.H - 1, Math.floor(q.y))), 1, 1).data;
      for (let k = 0; k < 3; k++) { a[k] += p[k]; b[k] += r[k]; }
    }
    const gain = t.gain ?? a.map((v, k) => THREE.MathUtils.clamp((b[k] + 1) / (v + 1), 0.6, 1.6));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, texSize: { value: new THREE.Vector2(W, H) }, uTime: this.mat.uniforms.uTime, uGrain: this.mat.uniforms.uGrain,
        uExposure: this.mat.uniforms.uExposure, uGain: { value: new THREE.Vector3(...gain) }, uFeather: { value: t.feather ?? 0.06 } },
      vertexShader: photoVert, fragmentShader: layerFrag, transparent: true, depthWrite: false,
    });
    // sharper layers draw on top, a hair inside the sphere
    const order = this.sources.length;
    const mesh = new THREE.Mesh(this.sourcePatch(S, 0, 0, W, H, RADIUS * (0.998 - order * 0.0002), 32), mat);
    mesh.renderOrder = -1 + order * 0.001;
    this.scene.add(mesh);
    S.mesh = mesh;
    this.sources.push(S);
  }

  // ---- every source (panorama, axis-aligned crop, or pinhole layer) maps pixels ↔ directions
  srcToDir(S, x, y) {
    if (S.A) return new THREE.Vector3(x, y, 1).applyMatrix3(S.A).normalize();
    const u = S.u0 + x / S.W * (S.u1 - S.u0), v = S.v1 - y / S.H * (S.v1 - S.v0);
    return lonLatToDir(u * 360, (v - 0.5) * 180);
  }
  dirToSrc(S, d) {
    if (S.A) { const p = d.clone().applyMatrix3(S.Ainv); return p.z > 0 ? { x: p.x / p.z, y: p.y / p.z } : { x: -1e9, y: -1e9 }; }
    const { lon, lat } = dirToLonLat(d);
    return this.uvToPx(lon / 360, lat / 180 + 0.5, S);
  }
  // Mesh covering a pixel rectangle of a source, its uv running 0..1 over the rectangle
  sourcePatch(S, x0, y0, x1, y1, radius, seg = 8) {
    if (!S.A) { const a = this.pxToUv(x0, y1, S), b = this.pxToUv(x1, y0, S); return uvPatch(radius, a.u, a.v, b.u, b.v, seg); }
    const g = new THREE.PlaneGeometry(1, 1, seg, seg), pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const s = uv.getX(i), t = uv.getY(i);
      const d = this.srcToDir(S, x0 + s * (x1 - x0), y1 - t * (y1 - y0)).multiplyScalar(radius);
      pos.setXYZ(i, d.x, d.y, d.z);
    }
    g.computeBoundingSphere();
    return g;
  }

  // Highest-resolution source covering a u,v point (inside its frame, away from the feathered edge)
  sourceAt(u, v) {
    const d = lonLatToDir(u * 360, (v - 0.5) * 180);
    let best = this.sources[0];
    for (const S of this.sources) {
      if (S.ppd <= best.ppd) continue;
      const p = this.dirToSrc(S, d), m = 0.04;
      if (p.x > S.W * m && p.x < S.W * (1 - m) && p.y > S.H * m && p.y < S.H * (1 - m)) best = S;
    }
    return best;
  }
  // Screen pixels per degree that a source can honestly supply at u,v
  ppdAt(u, v) { return this.sourceAt(u, v).ppd; }

  // u, v (v up) ↔ pixel (y down) in a given source
  uvToPx(u, v, S = this.sources[0]) {
    if (S.A) return this.dirToSrc(S, lonLatToDir(u * 360, (v - 0.5) * 180));
    return { x: (u - S.u0) / (S.u1 - S.u0) * S.W, y: (S.v1 - v) / (S.v1 - S.v0) * S.H };
  }
  pxToUv(x, y, S = this.sources[0]) {
    if (S.A) return this.dirToUv(this.srcToDir(S, x, y));
    return { u: S.u0 + x / S.W * (S.u1 - S.u0), v: S.v1 - y / S.H * (S.v1 - S.v0) };
  }
  dirToUv(d) { const { lon, lat } = dirToLonLat(d); return { u: lon / 360, v: lat / 180 + 0.5 }; }

  // Range under the crosshair. A photo has no depth, so range is metadata: each person box can
  // carry dist (metres); we use the nearest one within a few degrees, else a default.
  pick(dir) {
    const uv = this.dirToUv(dir);
    let best = null, bd = 3 / 360;
    for (const p of this.rangeHints || []) {
      if (p.dist == null) continue;
      let du = Math.abs(uv.u - (p.u0 + p.u1) / 2); du = Math.min(du, 1 - du);
      const dd = Math.hypot(du, (uv.v - (p.v0 + p.v1) / 2) / 2);
      if (dd < bd) { bd = dd; best = p; }
    }
    return { pid: -1, dist: best ? best.dist : (this.cfg.defaultRange ?? 80), kind: 1 };
  }

  update(t) { if (this.mat) this.mat.uniforms.uTime.value = t; }
  updateFocus() {}
}

// Inside-out sphere patch covering a u,v box (its own uv runs 0..1 across the box)
export function uvPatch(r, u0, v0, u1, v1, seg = 6) {
  const D = Math.PI / 180;
  const g = new THREE.SphereGeometry(r, seg, seg, u0 * 360 * D, (u1 - u0) * 360 * D, (1 - v1) * 180 * D, (v1 - v0) * 180 * D);
  g.scale(-1, 1, 1);
  return g;
}

export function loadImage(url) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Could not load ' + url));
    img.src = url;
  });
}
