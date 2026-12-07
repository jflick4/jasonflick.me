// Little planet → scope dive.
//
// The whole world is a sphere of directions around the player, so any view of it is just a
// projection. We capture that sphere once into a cube map, then draw it with the "general
// perspective" projection: an eye at distance d behind the centre of a unit sphere, looking
// through it onto a screen plane.
//   d = 1  stereographic: the city curls into a tiny planet (the nadir in the middle)
//   d = 0  gnomonic: an ordinary pinhole camera, identical to the game view
// Easing d from 1 to 0 while turning the axis from straight down to the aim direction, and
// shrinking the screen's half-height H from "whole planet" to tan(fov/2), dives from the
// planet into the scope with no cut.
//
// Inverse mapping per pixel: ray from o = (0,0,-d) through (x, y, 1+d). Hit the unit sphere at
// λ = d·v_z + sqrt(1 - d²(1 - v_z²)); the hit point o + λv is the view direction.
import * as THREE from 'three';

const VERT = `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `
layout(location = 0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor
in vec2 vUv;
uniform samplerCube uCube;
uniform sampler2D uPano;           // optional: the opening shot from another eye (equirect, v up)
uniform float uMix;                // 0 = pano, 1 = the player's own view (cube)
uniform float uPanoW;
uniform vec3 uF, uR, uU;
uniform float uD, uH, uAspect, uFade;
void main(){
  vec2 p = (vUv * 2.0 - 1.0) * vec2(uAspect, 1.0) * uH;
  vec3 v = normalize(vec3(p, 1.0 + uD));
  float disc = 1.0 - uD * uD * (1.0 - v.z * v.z);
  if (disc < 0.0) { gl_FragColor = vec4(0, 0, 0, 1); return; }
  vec3 s = vec3(0, 0, -uD) + (uD * v.z + sqrt(disc)) * v;
  vec3 dir = s.x * uR + s.y * uU + s.z * uF;
  vec3 c = texture(uCube, dir).rgb;
  if (uMix < 1.0) {
    vec2 uv = vec2(atan(dir.z, dir.x) / 6.2831853 + 0.5, asin(clamp(dir.y, -1.0, 1.0)) / 3.1415927 + 0.5);
    // pick the mip level from how fast the direction changes per pixel (no seam at the wrap)
    float lod = log2(max(length(fwidth(dir)) * uPanoW / 6.2831853, 1.0));
    vec3 pc = textureLod(uPano, vec2(fract(uv.x - 0.5), uv.y), lod).rgb;
    c = mix(pc, c, uMix);
  }
  // soft glow on the planet's rim, like a lens catching it
  float r = length(p) / (2.0 * uH);
  c *= mix(1.0, 1.0 - 0.5 * smoothstep(0.7, 1.4, r), uD);
  gl_FragColor = vec4(c * uFade, 1.0);
  #include <colorspace_fragment>
}`;

export class Planet {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene;
    const mobile = matchMedia('(pointer: coarse)').matches;
    const size = Math.min(renderer.capabilities.maxCubemapSize, mobile ? 1024 : 2048);
    this.cubeRT = new THREE.WebGLCubeRenderTarget(size, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cubeCam = new THREE.CubeCamera(0.1, 3000, this.cubeRT);
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        uCube: { value: this.cubeRT.texture }, uF: { value: new THREE.Vector3() }, uR: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() },
        uPano: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) }, uMix: { value: 1 }, uPanoW: { value: 1 },
        uD: { value: 1 }, uH: { value: 4 }, uAspect: { value: 1 }, uFade: { value: 1 },
      },
    });
    this.qscene = new THREE.Scene();
    this.qscene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
    this.qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  // Snapshot the world sphere (weather particles hidden: they belong to the camera, not the city)
  capture() {
    const hidden = [];
    this.scene.traverse((o) => { if ((o.isPoints || o.isLineSegments || o.isSprite) && o.visible) { o.visible = false; hidden.push(o); } });
    this.cubeCam.update(this.renderer, this.scene);
    hidden.forEach((o) => (o.visible = true));
  }

  // An opening shot from somewhere else (e.g. high above the street); crossfades to the
  // player's own view late in the dive, where the two look alike anyway
  setPano(tex, width) { this.mat.uniforms.uPano.value = tex; this.mat.uniforms.uPanoW.value = width; this.hasPano = !!tex; }

  // k: 0 = tiny planet, 1 = the game camera. lon/lat/fov: where the dive ends. spin: planet turn (deg)
  render(k, lon, lat, fov, aspect, spin = 0, fade = 1, axis = 'down', target = null) {
    const e = k * k * (3 - 2 * k);                       // smoothstep easing
    const D2R = Math.PI / 180;
    const yaw = (lon + spin * (1 - e)) * D2R;
    const aimDir = new THREE.Vector3(Math.cos(yaw) * Math.cos(lat * D2R), Math.sin(lat * D2R), Math.sin(yaw) * Math.cos(lat * D2R));
    // 'down': a tiny planet (nadir in the middle). 'forward': a fisheye around the aim, for photos
    // taken from a window, whose lower half is the room behind the camera.
    const down = axis === 'down' ? new THREE.Vector3(0, -1, 0) : aimDir.clone();
    // turn the axis late in the dive so the planet stays centred while it grows
    const a = Math.min(1, Math.max(0, (e - 0.25) / 0.75));
    const q = new THREE.Quaternion().slerpQuaternions(new THREE.Quaternion(), new THREE.Quaternion().setFromUnitVectors(down, aimDir), a * a * (3 - 2 * a));
    const F = down.clone().applyQuaternion(q);
    const right = new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw));
    const U = new THREE.Vector3().crossVectors(right, F).normalize();
    const u = this.mat.uniforms;
    u.uF.value.copy(F); u.uR.value.copy(right); u.uU.value.copy(U);
    u.uD.value = Math.pow(1 - e, 1.4);
    const H0 = 4.2, H1 = Math.tan((fov * D2R) / 2);
    u.uH.value = Math.exp(Math.log(H0) * (1 - e) + Math.log(H1) * e);
    u.uAspect.value = aspect; u.uFade.value = fade;
    u.uMix.value = this.hasPano ? Math.min(1, Math.max(0, (k - 0.55) / 0.3)) : 1;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.qscene, this.qcam);
    if (target) this.renderer.setRenderTarget(null);
  }
}
