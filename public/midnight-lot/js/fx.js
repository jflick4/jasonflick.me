import { T, dotTex } from "./kit.js";
const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3(), HIDE = new T.Matrix4().makeScale(0, 0, 0), K = new T.Color();
export function effects(scene, calm) {
  const N = 90, coins = new T.InstancedMesh(new T.BoxGeometry(0.3, 0.3, 0.09), new T.MeshBasicMaterial(), N), C = []; coins.frustumCulled = false; coins.renderOrder = 4; scene.add(coins);
  for (let i = 0; i < N; i++) { C.push({ life: 0 }); coins.setMatrixAt(i, HIDE); coins.setColorAt(i, K.set("#ffcf4a")); }
  const RN = 700, rg = new T.BufferGeometry(), rp = new Float32Array(RN * 6), rs = new Float32Array(RN * 2);
  for (let i = 0; i < RN; i++) { const x = Math.random() * 44 - 22, z = Math.random() * 44 - 22, y = Math.random() * 24; rp.set([x, y, z, x, y + 0.75, z], i * 6); rs[i * 2] = rs[i * 2 + 1] = y; }
  rg.setAttribute("position", new T.BufferAttribute(rp, 3)); rg.setAttribute("seed", new T.BufferAttribute(rs, 1));
  const rm = new T.ShaderMaterial({ uniforms: { t: { value: 0 }, a: { value: 0 } }, transparent: true, depthWrite: false, vertexShader: "attribute float seed;uniform float t;void main(){vec3 p=position;float f=mod(seed-t*26.,24.);p.y=p.y-seed+f;p.x+=f*.06;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}", fragmentShader: "uniform float a;void main(){gl_FragColor=vec4(.68,.85,.95,a);}" });
  const rain = new T.LineSegments(rg, rm); rain.frustumCulled = false; rain.visible = false; scene.add(rain);
  const steam = []; for (let i = 0; i < 12; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: dotTex(), color: "#fff1dc", transparent: true, opacity: 0, depthWrite: false })); s.renderOrder = 2; scene.add(s); steam.push(s); }
  let next = 0;
  return {
    burst(x, y, z, n, colors = ["#ffcf4a", "#ffb23e", "#fff0c0"], power = 1) {
      if (calm()) n = Math.min(n, 3);
      while (n--) { const c = C[(next = (next + 1) % N)]; Object.assign(c, { life: 1.1, x, y, z, vx: (Math.random() - 0.5) * 5 * power, vy: (4.5 + Math.random() * 4) * power, vz: (Math.random() - 0.5) * 5 * power, r: Math.random() * 6 }); coins.setColorAt(next, K.set(colors[n % colors.length]).multiplyScalar(1.2)); } coins.instanceColor.needsUpdate = true;
    },
    rain(on) { rain.visible = on; rm.uniforms.a.value = 0.34; },
    update(dt, t) {
      let live = false;
      C.forEach((c, i) => { if (c.life <= 0) return; live = true; c.life -= dt; c.vy -= 17 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; if (c.y < 0.2) { c.y = 0.2; c.vy *= -0.45; c.vx *= 0.7; c.vz *= 0.7; } E.set(c.r + t * 7, c.r + t * 9, 0); Q.setFromEuler(E); coins.setMatrixAt(i, c.life <= 0 ? HIDE : M.compose(V.set(c.x, c.y, c.z), Q, S.setScalar(Math.min(1, c.life * 3)))); });
      if (live) coins.instanceMatrix.needsUpdate = true; if (rain.visible) rm.uniforms.t.value = t;
      steam.forEach((s, i) => { const u = (t * 0.35 + i / 12) % 1, k = i % 2; s.position.set(2.6 + k * 0.8 + Math.sin(i * 3 + t) * 0.15, 5.2 + u * 3, 4.9 - k * 0.8); s.scale.setScalar(0.8 + u * 1.9); s.material.opacity = 0.22 * Math.sin(u * Math.PI); });
    },
  };
}
