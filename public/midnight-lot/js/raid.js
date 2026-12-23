// The raid: run while the guard looks away, freeze when they turn round.
import { T, C, box, cyl, grp, sign, bake, pool, reseed } from "./kit.js";
import { building } from "./places.js";
import { makeFigures } from "./crowd.js";
export const LEN = 34;
export function raid() {
  const scene = new T.Scene(); scene.background = new T.Color("#122833"); scene.fog = new T.Fog("#122833", 45, 95);
  scene.add(new T.HemisphereLight("#a9d4e6", "#3b3040", 1.7)); const sun = new T.DirectionalLight("#b9dcf0", 1.6); sun.position.set(-8, 16, 12); scene.add(sun);
  reseed(21); const g = grp(scene); box(g, LEN / 2, -0.5, 0, 90, 0.5, 60, "#33424c"); box(g, LEN / 2, 0, 5.5, 90, 0.03, 0.2, C.sod, 0.5);
  for (let i = 0; i < 9; i++) building(g, -14 + i * 8.4, -12, 7.4, 9 + (i * 7) % 11, 6, ["#7b4a3c", "#46606d", "#5d4f72", "#37606a"][i % 4]);
  for (let i = 0; i < 8; i++) { const x = 3 + i * 4; if (i % 2) { box(g, x, 0, -3.6, 1.6, 1.4, 1.2, "#2f8f86"); box(g, x, 1.4, -3.6, 1.7, 0.15, 1.3, "#1d5650"); } else { box(g, x, 0, -3.8, 1.1, 1.1, 1.1, C.wood); box(g, x + 0.3, 1.1, -3.7, 0.9, 0.9, 0.9, "#b8743f"); } }
  for (let i = 0; i < 5; i++) { cyl(g, i * 9 - 1, 0, -5.2, 0.09, 6, "#3b4a53"); box(g, i * 9 - 1, 6, -4.9, 0.4, 0.16, 0.8, "#ffd08a", 2.4); pool(g, i * 9 - 1, -2.6, 4, "#ffab50", 0.45); }
  bake(g, false); sign(g, "KENJI'S LOT", LEN - 1, 5.4, -5, 6, 1.3, 0, "#63d8b4", "#10233d"); pool(g, -3, 0, 4, "#63d8b4", 0.6);
  const crate = grp(scene, LEN + 0.6, 0); box(crate, 0, 0, 0, 1.2, 1, 1.2, "#ffb23e", 1, 0.08); box(crate, 0, 0.42, 0, 1.26, 0.18, 1.26, "#7d2413"); bake(crate, false); const halo = pool(scene, LEN + 0.6, 0, 3, "#ffc65a", 0.7);
  const fig = makeFigures(scene, 2); fig.dress(0, { pants: "#14181c", shirt: "#22313c", skin: "#d79a6c", hair: "#14181c", item: "#ffb23e" }); fig.dress(1, { pants: "#22313c", shirt: "#f2502e", skin: "#9b623e", hair: "#f2502e", item: "#fff" });
  const cone = new T.Mesh(new T.ConeGeometry(6, 26, 28, 1, true).translate(0, -13, 0).rotateZ(-Math.PI / 2), new T.MeshBasicMaterial({ color: "#fff0b8", transparent: true, opacity: 0.18, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); scene.add(cone);
  const cam = new T.PerspectiveCamera(30, 1, 0.1, 200);
  const s = { x: 0, back: false, time: 60, look: false, warn: false, t: 2.5, run: false, over: "", ph: 0, turn: 0 };
  return {
    scene, cam, s,
    step(dt) {
      if (!s.over) {
        s.time -= dt; s.t -= dt;
        if (!s.look && s.t < 0.65) s.warn = true;
        if (s.t < 0) { s.look = !s.look; s.warn = false; s.t = s.look ? 0.9 + Math.random() * 1.1 : 1.6 + Math.random() * 2.2; s.grace = 0.22; }
        s.grace = Math.max(0, (s.grace || 0) - dt);
        if (s.run) { s.x += dt * (s.back ? -5.2 : 5.2); s.ph += dt * 15; if (s.look && !s.grace) s.over = "caught"; }
        if (!s.back && s.x >= LEN - 0.6) s.back = true; if (s.back && s.x <= 0) s.over = "won"; if (s.time <= 0) s.over = s.over || "late";
      }
      const want = s.look ? 1 : s.warn ? 0.35 : 0; s.turn += (want - s.turn) * Math.min(1, dt * 14);
      const gx = s.x + (s.back ? -13 : 13), face = s.back ? 1 : -1; // the guard keeps ahead of you and swings the torch round
      const gX = Math.max(-6, Math.min(LEN + 5, gx)), a = -face * Math.PI / 2 * -1 + (1 - s.turn) * Math.PI;
      fig.pose(0, s.x, 0, 0, s.back ? -Math.PI / 2 : Math.PI / 2, { phase: s.ph, swing: s.run && !s.over ? 1.2 : 0, hop: s.run ? Math.abs(Math.sin(s.ph)) * 0.09 : 0, item: s.back, arms: s.over === "caught" ? 1 : 0 });
      fig.pose(1, gX, 0, -1.7, a, { phase: 0, arms: s.over === "caught" ? 0.8 : 0 }); fig.flush();
      cone.visible = s.turn > 0.6; cone.position.set(gX, 1.4, -1.7); cone.rotation.y = face > 0 ? Math.PI : 0; cone.material.color.set(s.over === "caught" ? "#ff5a36" : "#fff0b8");
      if (s.back) { crate.position.set(s.x - 0.1, 2.1 + Math.abs(Math.sin(s.ph)) * 0.08, 0); crate.scale.setScalar(0.62); halo.position.x = s.x; } else crate.rotation.y += dt;
      const cx = s.x + (s.back ? -4 : 4); cam.userData.x = (cam.userData.x ?? cx) + (cx - (cam.userData.x ?? cx)) * Math.min(1, dt * 3);
    },
    view(aspect) { const d = aspect > 1.2 ? 26 : 40; cam.aspect = aspect; const x = cam.userData.x || 4; cam.position.set(x - 3, d * 0.42, d); cam.lookAt(x, aspect > 1.2 ? 2.4 : 1, 0); cam.updateProjectionMatrix(); },
    end() { fig.remove(); },
  };
}
