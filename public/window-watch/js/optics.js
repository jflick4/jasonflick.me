// Scope optics: what the glass does to the picture on its way to your eye.
//
//   heat shimmer     air over the rooftops bends light a little; the scope magnifies that bending,
//                    so it is invisible at 2x and plainly wobbles the image at 20x
//   lateral colour   a real lens focuses red and blue at slightly different sizes, so edges fringe
//                    towards the rim (grows with radius squared)
//   lens falloff     the image dims towards the rim (cos^4-ish)
//   eye box          the exit pupil is small: if your eye is not exactly behind it you get a dark
//                    crescent on one side. Swinging the rifle or the recoil moves your eye relative
//                    to the scope for a moment, so the crescent flashes in and settles
//   veiling glare    stray light off the tube walls lifts the blacks a touch near the rim
//
// Same GLSL for the phone/desktop page (a full-screen pass) and the XR scope disc (glasses.js).
import * as THREE from 'three';

export const opticsGLSL = /* glsl */`
uniform sampler2D tScene; uniform vec2 uEye; uniform float uShimmer, uTime, uCA;
float oh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float on(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(oh(i), oh(i+vec2(1,0)), f.x), mix(oh(i+vec2(0,1)), oh(i+vec2(1,1)), f.x), f.y); }
// uv: texture coordinate of this pixel; q: position in the lens (unit circle = rim);
// k: uv per unit of q (so offsets made in lens units land in texture units)
vec3 scopeOptics(vec2 uv, vec2 q, vec2 k){
  float rad = length(q);
  // heat shimmer: two octaves of noise drifting upwards, as a displacement (uShimmer in lens units)
  vec2 sp = q * 7.0 + vec2(0.0, -uTime * 1.3);
  vec2 sh = vec2(on(sp) - 0.5, on(sp + 17.3) - 0.5) + 0.5 * vec2(on(sp * 2.3 + 5.1) - 0.5, on(sp * 2.3 + 9.7) - 0.5);
  uv += sh * uShimmer * k;
  // lateral chromatic aberration
  vec2 ca = q * rad * rad * uCA * k;
  vec3 c = vec3(texture2D(tScene, uv + ca).r, texture2D(tScene, uv).g, texture2D(tScene, uv - ca).b);
  // falloff, eye-box crescent, veiling glare
  c *= 1.0 - 0.32 * pow(rad, 2.6);
  float eye = smoothstep(0.88, 1.08, length(q + uEye));
  c *= 1.0 - eye;
  c += vec3(0.006, 0.007, 0.009) * smoothstep(0.6, 1.0, rad);
  return c;
}`;

const frag = /* glsl */`
uniform vec2 uRes; uniform float uR;
varying vec2 vUv;
${opticsGLSL}
void main(){
  vec2 q = (gl_FragCoord.xy - uRes * 0.5) / uR;
  if (length(q) > 1.03) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }   // housing, drawn over anyway
  gl_FragColor = vec4(scopeOptics(vUv, q, vec2(uR) / uRes), 1.0);
  #include <colorspace_fragment>
}`;

export function opticsUniforms() {
  return { tScene: { value: null }, uEye: { value: new THREE.Vector2() }, uShimmer: { value: 0 }, uTime: { value: 0 }, uCA: { value: 0.004 } };
}

// Eye relative to the exit pupil: a damped spring that the view's angular velocity and the
// recoil push around. Output in lens radii.
export class EyeBox {
  constructor() { this.p = new THREE.Vector2(); this.v = new THREE.Vector2(); this.last = null; }
  update(dt, yaw, pitch, fov, recoil) {
    if (dt <= 0) return this.p;
    if (!this.last) this.last = { yaw, pitch };
    let dy = yaw - this.last.yaw; dy = ((dy + 540) % 360) - 180;
    const vx = dy / dt / fov, vy = (pitch - this.last.pitch) / dt / fov;     // screen heights per second
    this.last = { yaw, pitch };
    // your head lags the rifle: the eye drifts opposite to the swing, recoil throws it up and back
    const tx = THREE.MathUtils.clamp(-vx * 0.08, -0.25, 0.25), ty = THREE.MathUtils.clamp(-vy * 0.08, -0.25, 0.25) + recoil * recoil * 0.22;
    const k = 60, c = 11;
    this.v.x += ((tx - this.p.x) * k - this.v.x * c) * dt; this.v.y += ((ty - this.p.y) * k - this.v.y * c) * dt;
    this.p.x += this.v.x * dt; this.p.y += this.v.y * dt;
    return this.p;
  }
}

// Shimmer amplitude in lens radii for a magnification and lens radius in pixels
export function shimmerFor(mag, rPx, dpr = 1) {
  const px = THREE.MathUtils.clamp((mag - 3) * 0.11, 0, 2.2) * dpr;
  return px / rPx;
}

export class ScopeOptics {
  constructor(renderer) {
    this.renderer = renderer;
    const mobile = matchMedia('(pointer: coarse)').matches;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { samples: mobile ? 0 : 4 });
    this.rt.texture.colorSpace = THREE.SRGBColorSpace;      // 8-bit sRGB storage: no banding in the dusk shadows
    this.u = { ...opticsUniforms(), uRes: { value: new THREE.Vector2() }, uR: { value: 1 } };
    this.u.tScene.value = this.rt.texture;
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: frag, depthTest: false, depthWrite: false,
    }));
    this.scene.add(this.quad);
    this.eye = new EyeBox();
    this.enabled = !location.hash.includes('nooptics');
  }
  setSize(w, h, rPx) {
    this.rt.setSize(w, h);
    this.u.uRes.value.set(w, h); this.u.uR.value = rPx;
  }
  update(dt, t, controls, recoil) {
    const e = this.eye.update(dt, controls.yaw, controls.pitch, controls.fov, recoil);
    this.u.uEye.value.copy(e);
    this.u.uTime.value = t;
    this.u.uShimmer.value = shimmerFor(60 / controls.fov, this.u.uR.value, this.renderer.getPixelRatio());
  }
  render(scene, camera) {
    const r = this.renderer;
    r.setRenderTarget(this.rt); r.render(scene, camera);
    r.setRenderTarget(null); r.render(this.scene, this.cam);
  }
}
