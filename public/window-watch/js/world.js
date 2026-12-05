// The world: a sphere around the camera with the city painted on its inside.
//
// Coordinate conventions (used everywhere in the game):
//   u, v      texture coordinates of the equirectangular panorama. u: 0..1 left→right,
//             v: 0..1 bottom→top (so image pixel (x, y) is u = x/W, v = 1 - y/H).
//   lon, lat  degrees. lon = u*360 (increases to the right), lat = (v-0.5)*180 (0 = horizon).
import * as THREE from 'three';
import { buildCity, drawCity } from './cityGen.js';

export const RADIUS = 500;
export const D2R = Math.PI / 180;

export function lonLatToDir(lon, lat, out = new THREE.Vector3()) {
  const phi = lon * D2R, th = (90 - lat) * D2R;
  return out.set(Math.cos(phi) * Math.sin(th), Math.cos(th), Math.sin(phi) * Math.sin(th));
}
export function dirToLonLat(d) {
  let lon = Math.atan2(d.z, d.x) / D2R;
  if (lon < 0) lon += 360;
  return { lon, lat: Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)) / D2R };
}
export const uvToLonLat = (u, v) => ({ lon: u * 360, lat: (v - 0.5) * 180 });
export const lonLatToUv = (lon, lat) => ({ u: (((lon % 360) + 360) % 360) / 360, v: lat / 180 + 0.5 });

// Sphere (or a lon/lat patch of one) seen from inside. Scaling x by -1 flips it inside-out
// so the texture reads left-to-right; phi = lon in radians with this convention.
function sphereGeo(radius, lon0 = 0, lonLen = 360, lat0 = -90, lat1 = 90, seg = 128) {
  const g = new THREE.SphereGeometry(radius, seg, Math.max(8, seg / 2), lon0 * D2R, lonLen * D2R, (90 - lat1) * D2R, (lat1 - lat0) * D2R);
  g.scale(-1, 1, 1);
  return g;
}

export class World {
  constructor(renderer, scene, config) {
    this.renderer = renderer;
    this.scene = scene;
    this.config = config;
    this.maxAniso = renderer.capabilities.getMaxAnisotropy();
    this.patch = null;
    this.patchKey = '';
    this._patchCanvas = document.createElement('canvas');
  }

  async load(onProgress = () => {}) {
    const cfg = this.config;
    const maxTex = this.renderer.capabilities.maxTextureSize;
    const mobile = matchMedia('(pointer: coarse)').matches;
    this.baseW = Math.min(maxTex, mobile ? 4096 : 8192);
    let tex;
    if (cfg.type === 'image') {
      // Photo panorama: any 2:1 equirectangular JPG/PNG/WebP.
      tex = await new THREE.TextureLoader().loadAsync(cfg.url, (e) => e.total && onProgress(e.loaded / e.total));
      this.city = null;
    } else {
      this.city = buildCity(cfg.seed ?? 1225);
      onProgress(0.3);
      await new Promise((r) => setTimeout(r, 30));
      const c = document.createElement('canvas');
      c.width = this.baseW; c.height = this.baseW / 2;
      drawCity(c.getContext('2d'), this.city, { lon0: 0, lon1: 360, lat0: -90, lat1: 90, W: c.width, H: c.height });
      tex = new THREE.CanvasTexture(c);
      onProgress(0.9);
    }
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    tex.wrapS = THREE.RepeatWrapping;
    this.base = new THREE.Mesh(sphereGeo(RADIUS), new THREE.MeshBasicMaterial({ map: tex, depthWrite: false }));
    this.base.renderOrder = -2;
    this.scene.add(this.base);
    this.basePPD = (tex.image.width || this.baseW) / 360;
  }

  // Repaints a sharp lon/lat patch around where the scope is looking. Only works for the
  // procedural city; a photo map would load a higher-resolution tile here instead.
  updateFocus(lon, lat, vfov, aspect, screenH) {
    if (!this.city || !this.base) return;
    const ppdNeeded = screenH / vfov;
    if (ppdNeeded < this.basePPD * 1.6) { if (this.patch) this.patch.visible = false; return; }
    const halfH = Math.min(40, vfov * 0.9);
    const halfW = Math.min(170, (halfH * aspect) / Math.max(0.35, Math.cos(lat * D2R)));
    const lat0 = Math.max(-85, lat - halfH), lat1 = Math.min(85, lat + halfH);
    const lon0 = lon - halfW, lonLen = halfW * 2;
    const maxPx = 2048;
    const ppd = Math.min(ppdNeeded * 1.15, maxPx / lonLen, maxPx / (lat1 - lat0));
    const key = [lon0, lat0, ppd].map((n) => n.toFixed(2)).join();
    if (key === this.patchKey) return;
    this.patchKey = key;
    const W = Math.round(lonLen * ppd), H = Math.round((lat1 - lat0) * ppd);
    const c = this._patchCanvas;
    c.width = W; c.height = H;
    drawCity(c.getContext('2d'), this.city, { lon0, lon1: lon0 + lonLen, lat0, lat1, W, H });
    if (!this.patch) {
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.maxAniso;
      this.patch = new THREE.Mesh(sphereGeo(RADIUS * 0.995, lon0, lonLen, lat0, lat1, 48), new THREE.MeshBasicMaterial({ map: tex, depthWrite: false }));
      this.patch.renderOrder = -1;
      this.scene.add(this.patch);
    } else {
      this.patch.geometry.dispose();
      this.patch.geometry = sphereGeo(RADIUS * 0.995, lon0, lonLen, lat0, lat1, 48);
      // canvas size changed: a fresh texture avoids a stale GPU allocation
      this.patch.material.map.dispose();
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.maxAniso;
      this.patch.material.map = tex;
    }
    this.patch.visible = true;
  }
}
