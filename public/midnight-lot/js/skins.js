// Skins. Every colour a stall is built from is sorted into a family (warm, cool, pale...) and each skin repaints the families.
// The HD version of a skin adds bevelled edges, real metal, gloss and a surface pattern, with reflections of the city.
import { T } from "./kit.js";
export const SKINS = [
  { id: "street", name: "Street", cost: 0, hd: 40, text: "The one you started with.", hdText: "Painted steel, real wood grain, polished chrome.", pattern: "wood",
    surf: { warm: [0.15, 0.32], cool: [0.15, 0.32], pale: [0, 0.6], wood: [0, 0.5], steel: [1, 0.22], dark: [0.4, 0.35] } },
  { id: "candy", name: "Candy shop", cost: 60, hd: 50, text: "Everything looks good enough to lick.", hdText: "Sugar glaze and sprinkles, wet and shiny.", pattern: "sprinkle",
    pal: { warm: "#ff6fa8", cool: "#6fdcd0", pale: "#fff4f8", wood: "#d89a72", steel: "#f3d3e4", dark: "#7a3f66" }, sign: ["#e0498c", "#fff4f8"], light: { warm: "#ff9fc8", cool: "#9ff0e4" }, crew: { shirt: "#ff6fa8", hair: "#fff4f8", pants: "#6fdcd0" },
    surf: { warm: [0, 0.12], cool: [0, 0.12], pale: [0, 0.18], wood: [0, 0.3], steel: [0.3, 0.2], dark: [0, 0.2] } },
  { id: "neon", name: "Neon city", cost: 90, hd: 60, text: "Black stalls, lit edges, bad decisions.", hdText: "Carbon fibre with mirror trim that catches the neon.", pattern: "carbon",
    pal: { warm: "#2a1740", cool: "#122c44", pale: "#ff3fb4", wood: "#26233a", steel: "#5a6a8c", dark: "#0c0f1c" }, shine: { pale: 1.15 }, sign: ["#140a24", "#4df5e0"], light: { warm: "#ff3fb4", cool: "#3ff0e0" }, crew: { shirt: "#1a1430", hair: "#ff3fb4", pants: "#0c0f1c", item: "#3ff0e0" },
    surf: { warm: [0.7, 0.25], cool: [0.7, 0.25], pale: [0, 0.3], wood: [0.5, 0.35], steel: [1, 0.1], dark: [0.8, 0.2] } },
  { id: "haunt", name: "Haunted", cost: 90, hd: 60, text: "The stalls have been here longer than the lot.", hdText: "Rotting boards, tarnished iron, a wet green shine.", pattern: "rot",
    pal: { warm: "#5b3f7a", cool: "#3f6b4a", pale: "#cfe8c9", wood: "#4a4038", steel: "#7c8a84", dark: "#1d1a26" }, sign: ["#2a1d3d", "#a8ff7a"], light: { warm: "#a8ff7a", cool: "#b98aff" }, crew: { shirt: "#2a1d3d", hair: "#cfe8c9", pants: "#1d1a26", skin: "#a9cfa0" },
    surf: { warm: [0, 0.75], cool: [0, 0.7], pale: [0, 0.65], wood: [0, 0.9], steel: [0.9, 0.5], dark: [0.2, 0.45] } },
  { id: "ice", name: "Ice palace", cost: 120, hd: 80, text: "Lovely. Do not lean on anything.", hdText: "Clear frosted ice with cracks running through it.", pattern: "frost",
    pal: { warm: "#4a9fe0", cool: "#8fd6f5", pale: "#f2fcff", wood: "#a9cfe6", steel: "#d6ecf7", dark: "#23466e" }, sign: ["#2a6fb0", "#f2fcff"], light: { warm: "#a8e4ff", cool: "#d8f6ff" }, crew: { shirt: "#8fd6f5", hair: "#f2fcff", pants: "#23466e" },
    surf: { warm: [0.1, 0.08], cool: [0.1, 0.06], pale: [0, 0.14], wood: [0, 0.2], steel: [0.6, 0.1], dark: [0.3, 0.1] } },
  { id: "gold", name: "Solid gold", cost: 200, hd: 120, shiny: 2.6, text: "Subtle was never the plan.", hdText: "Real mirrored gold and black marble.", pattern: "marble",
    pal: { warm: "#ffae22", cool: "#e08f12", pale: "#fff0c4", wood: "#c47a14", steel: "#ffd668", dark: "#1c1812" }, sign: ["#1c1812", "#ffd24a"], light: { warm: "#ffd870", cool: "#ffe8a8" }, crew: { shirt: "#e8a820", hair: "#ffe08a", pants: "#1c1812", item: "#ffd24a" },
    surf: { warm: [0.88, 0.2], cool: [0.88, 0.24], pale: [0.5, 0.25], wood: [0.85, 0.35], steel: [1, 0.08], dark: [0.1, 0.12] } },
];
export const skinOf = (id) => SKINS.find((k) => k.id === id) || SKINS[0];

const K = new T.Color(), J = { h: 0, s: 0, l: 0 }, MID = { warm: 0.52, cool: 0.45, pale: 0.88, wood: 0.4, steel: 0.6, dark: 0.13 };
function family(hex) {
  K.set(hex).getHSL(J, T.SRGBColorSpace); const h = J.h * 360, { s, l } = J;
  if (l < 0.2) return "dark"; if (s < 0.22) return l > 0.75 ? "pale" : "steel"; if (l > 0.8) return "pale";
  if (h > 14 && h < 42 && s < 0.62 && l < 0.62) return "wood"; return h < 65 || h > 320 ? "warm" : "cool";
}
// Surface patterns, drawn from the position on the object so nothing has to be downloaded.
const NOISE = "float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){return n2(p)*.5+n2(p*2.1)*.3+n2(p*4.3)*.2;}";
const PATTERN = {
  wood: "float g=fb(vec2(u.x*1.4,u.y*16.));col*=.82+.36*g;rough+=(g-.5)*.25;",
  sprinkle: "vec2 q=u*7.;vec2 c=floor(q);float a=h2(c)*6.28;vec2 f=fract(q)-.5;f=mat2(cos(a),sin(a),-sin(a),cos(a))*f;float d=step(abs(f.x),.26)*step(abs(f.y),.07)*step(.72,h2(c+9.));col=mix(col,.45+.55*cos(6.28*(h2(c+3.)+vec3(0.,.33,.67))),d);col*=.95+.1*fb(u*2.);",
  carbon: "vec2 q=floor(u*14.);float w=mod(q.x+q.y,2.);float g=w>.5?fract(u.x*14.):fract(u.y*14.);col*=.65+.7*g;rough+=.2*w;",
  rot: "float g=fb(vec2(u.x*2.,u.y*12.)),m=smoothstep(.5,.72,fb(u*1.7+4.));col*=.6+.7*g;col=mix(col,vec3(.12,.3,.08),m*.65);rough-=m*.45;",
  frost: "float g=fb(u*3.);float k=1.-smoothstep(0.,.035,abs(fb(u*1.3+7.)-.5));col=mix(col,vec3(.95,.99,1.),g*.35+k*.6);rough+=g*.3;",
  marble: "float v=1.-smoothstep(0.,.05,abs(fb(u*1.1+fb(u*2.)*.9)-.5));col=mix(col,vec3(1.,.72,.25),v*(1.-metal)*.85);col*=.94+.12*fb(vec2(u.x*2.,u.y*30.));",
};
const mats = {}; let env = null;
function material(skin) {
  if (mats[skin.id]) return mats[skin.id];
  const m = new T.MeshStandardMaterial({ vertexColors: true, envMap: env, envMapIntensity: skin.shiny || 1.4 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 surf;varying vec2 vSurf;varying vec3 vAt,vUp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurf=surf;vAt=position;vUp=normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vSurf;varying vec3 vAt,vUp;" + NOISE)
      .replace("#include <color_fragment>", `#include <color_fragment>\nfloat metal=vSurf.x,rough=vSurf.y;{vec3 ax=abs(vUp);vec2 u=ax.y>.6?vAt.xz:ax.x>.6?vAt.yz:vAt.yx;vec3 col=diffuseColor.rgb;${PATTERN[skin.pattern]}diffuseColor.rgb=col;}`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(rough,.04,1.);").replace("#include <metalnessmap_fragment>", "float metalnessFactor=metal;");
  };
  m.customProgramCacheKey = () => "hd-" + skin.pattern; return (mats[skin.id] = m);
}
export function setEnv(renderer) { // what the shiny parts reflect: a dark street with warm and cool lights
  const s = new T.Scene(), put = (x, y, z, w, h, d, c, e) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(e), side: T.DoubleSide })); m.position.set(x, y, z); s.add(m); };
  put(0, 0, 0, 40, 30, 40, "#56798c", 1.3); put(0, -9, 0, 39, 1, 39, "#3a3a44", 0.6); put(0, 14, 0, 14, 0.5, 5, "#e4f4ff", 6); put(-18, 3, 4, 0.5, 7, 9, "#ffb45a", 6); put(8, 4, 18, 12, 4, 0.5, "#ffd9a0", 5); put(18, 5, -6, 0.5, 9, 4, "#63d8e4", 5); put(-6, 2, -18, 5, 9, 0.5, "#ff6a9a", 4);
  for (let i = 0; i < 14; i++) put(Math.sin(i * 2.4) * 17, -2 + (i % 5) * 2.4, Math.cos(i * 2.4) * 17, 1.4, 1.8, 1.4, i % 3 ? "#ffcf7d" : "#8fe3d0", 3);
  const p = new T.PMREMGenerator(renderer); env = p.fromScene(s, 0.02).texture; p.dispose(); s.traverse((o) => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); Object.values(mats).forEach((m) => { m.envMap = env; });
}
export function look(id, hd) { // what kit.js wears while it builds. Plain Street needs nothing at all.
  const k = skinOf(id); if (!k.pal && !hd) return null; const cache = {};
  const shade = (c, e) => {
    const f = family(c); if (!k.pal) return [c, f, e]; K.set(c).getHSL(J, T.SRGBColorSpace); const l = J.l; K.set(e && k.light && (f === "warm" || f === "cool" || f === "pale") && k.light[f === "pale" ? "warm" : f] || k.pal[f]);
    if (!e) K.offsetHSL(0, 0, (l - MID[f]) * 0.45); return ["#" + K.getHexString(), f, !e && k.shine && k.shine[f] ? k.shine[f] : e];
  };
  return {
    mat: hd ? material(k) : null, sign: k.sign,
    paint(c, e) { const key = c + e; if (!cache[key]) { const [col, f, g] = shade(c, e), s = k.surf[f]; cache[key] = { c: col, e: g, metal: s[0], rough: s[1] }; } return cache[key]; },
    light(c) { return k.light ? k.light[family(c) === "cool" ? "cool" : "warm"] : c; },
  };
}
export function figureMat(id) { const m = skinOf(id).surf.warm; return new T.MeshStandardMaterial({ envMap: env, metalness: m[0], roughness: Math.max(0.2, m[1]) }); }
