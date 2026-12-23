// Invention Lab. Turns whatever you type into a product: a 3D model, a name, a price, a quirk.
// It runs on word rules in the browser. The same shape of answer could come from an AI model later.
import { T, C, box, cyl, ball, ring, grp, bake } from "./kit.js";
const has = (s, w) => new RegExp("\\b(" + w + ")", "i").test(s);
const KINDS = [
  ["bowl", "ramen|noodle|soup|stew|curry|rice|cereal|pho|pasta|salad|chili|bowl|poutine", 0, ["Ramen", "Bowl", "Broth"]],
  ["cup", "tea|boba|coffee|drink|juice|soda|latte|smoothie|milk|shake|cocoa|cola|slush|cup|water", 0, ["Brew", "Milk Tea", "Slush"]],
  ["shoe", "shoe|sneaker|boot|kick|slipper|sandal|sock|skate", 2, ["Kicks", "Steppers", "1s"]],
  ["hat", "hat|cap|helmet|beanie|crown|hoodie|jacket|shirt|coat|scarf|wear|glove|wig", 2, ["Lid", "Cap", "Crown"]],
  ["burger", "burger|sandwich|taco|hot ?dog|pizza|bun|cake|donut|doughnut|cookie|pie|toast|waffle|bagel|dumpling", 0, ["Stack", "Bun", "Bite"]],
  ["car", "car|truck|tesla|van|bike|rocket|ship|plane|train|robot taxi", 3, ["Racer", "GT", "Roadster"]],
  ["gadget", "game|phone|console|robot|radio|tv|computer|laptop|arcade|controller|camera|speaker|lamp|ai|music|headphone", 3, ["Player", "Box", "Bot"]],
  ["plush", "", 2, ["Buddy", "Pal", "Blob"]],
];
const MODS = [
  ["ghost", "ghost|haunt|spook|boo|dead|vampire|skeleton|curse", ["#1f3f4a", "#d9fff2", "#63d8b4"], "Boo", "rain"],
  ["lava", "lava|fire|hot|spicy|magma|volcano|burn|dragon|pepper", ["#e84a1c", "#ffd34d", "#2a120d"], "Magma", "cold"],
  ["ice", "ice|cold|frozen|snow|frost|arctic|winter|penguin", ["#7cc8f0", "#eafaff", "#3b7fd0"], "Frostbite", "heat"],
  ["space", "space|moon|star|galaxy|alien|orbit|cosmic|planet|mars|rocket", ["#3a2a78", "#ff7fa5", "#9f7bff"], "Orbit", "clear"],
  ["gold", "gold|rich|diamond|luxury|fancy|royal|king|queen|expensive", ["#e0a020", "#fff0a8", "#7d2413"], "Royal", "clear"],
  ["neon", "neon|glow|laser|light|cyber|electric|dark|disco|rave|tesla", ["#22313c", "#63f0c8", "#ff4fb8"], "Glo", "rain"],
  ["cute", "cat|kitten|dog|puppy|cute|bunny|bear|panda|frog|duck|hamster|baby|unicorn", ["#ff9fbd", "#fff3dc", "#7a5cc0"], "Mochi", "clear"],
  ["gross", "gross|slime|toxic|zombie|swamp|mud|sock|stink|radioactive|bug|worm", ["#6f9a2a", "#c6f04a", "#3c4a20"], "Ooze", "heat"],
];
const WHEN = { clear: "on clear nights", rain: "in the rain", heat: "in a heat wave", cold: "in a cold snap" };
const LINES = { ghost: "One customer in ten vanishes without paying.", lava: "Buy a second fire extinguisher first.", ice: "Tongues get stuck. Reviews are still good.", space: "Weighs nothing. Shipping is a nightmare.", gold: "Nobody needs it. Everybody photographs it.", neon: "Visible from passing aircraft.", cute: "Customers apologise to it before buying.", gross: "Sells out every time. Nobody knows why.", none: "Nobody asked for it. Now they can't stop." };
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const title = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
const DULL = /^(a|an|the|but|it|is|its|it's|that|you|can|see|from|of|with|and|for|in|on|to|made|make|makes|like|very|really|some|my|your|which|who|are|be|as|at|by|so|when|while|has|have|i|we|they|this|than|then|into|out|up)$/i;
export function invent(text) {
  const s = text.trim().replace(/\s+/g, " ").slice(0, 60), h = hash(s.toLowerCase());
  const kind = KINDS.find((k) => k[1] && has(s, k[1])) || KINDS[7];
  const mod = MODS.find((m) => has(s, m[1])), col = mod ? mod[2] : [["#3b7fd0", "#ffe8c4", "#f2502e"], ["#7a5cc0", "#ffb23e", "#63d8b4"], ["#2f8f86", "#ffcf7d", "#f2502e"], ["#f2502e", "#fff3dc", "#3b7fd0"]][h % 4];
  const words = s.replace(/[^\p{L}\p{N} ']/gu, "").split(" ").filter((w) => w && !DULL.test(w) && !(kind[1] && has(w, kind[1])));
  const front = mod ? mod[3] : words.length ? title(words[h % words.length].slice(0, 14)) : ["Midnight", "Turbo", "Double", "Uncle's"][h % 4];
  const bonus = Math.round((0.08 + ((h >>> 5) % 9) / 100) * 100) / 100, when = mod ? mod[4] : ["clear", "rain", "heat", "cold"][(h >>> 9) % 4];
  return { text: s, name: front + " " + kind[3][(h >>> 3) % 3], kind: kind[0], mod: mod ? mod[0] : "none", col, stall: kind[2], bonus, when, line: LINES[mod ? mod[0] : "none"], size: has(s, "giant|huge|big|mega") ? 1.25 : has(s, "tiny|small|mini|little") ? 0.7 : 1, whenText: WHEN[when] };
}
const eyes = (g, y, z, w = 0.28, c = "#10222b") => { for (const s of [-w, w]) box(g, s, y, z, 0.16, 0.28, 0.08, c); };
const shape = {
  bowl(g, [a, b, c]) { cyl(g, 0, 0, 0, 0.9, 0.18, c); cyl(g, 0, 0.18, 0, 1.1, 1.2, a, 0, 1.9, 20); cyl(g, 0, 1.36, 0, 1.92, 0.1, c, 0, 1.92, 20); cyl(g, 0, 1.4, 0, 1.72, 0.1, "#d98a3a", 0, 1.72, 20); for (let i = 0; i < 8; i++) ring(g, Math.sin(i * 2.1) * 0.6, 1.54, Math.cos(i * 2.1) * 0.6, 0.5 + (i % 3) * 0.24, 0.07, "#ffe2a0").rotation.x = Math.PI / 2; cyl(g, -1.1, 1.5, 0.7, 0.42, 0.12, "#fff3dc"); cyl(g, -1.1, 1.62, 0.7, 0.2, 0.08, C.sod, 1); box(g, 1.2, 1.4, 0.6, 0.1, 0.8, 0.9, b); return 1.6; },
  cup(g, [a, b, c]) { cyl(g, 0, 0, 0, 1, 2.8, a, 0, 1.3, 20); for (let i = 0; i < 22; i++) ball(g, Math.sin(i * 1.1) * (1 + (i % 4) * 0.04), 0.3 + (i % 4) * 0.3, Math.cos(i * 1.1) * (1 + (i % 4) * 0.04), 0.2, c); cyl(g, 0, 2.8, 0, 1.38, 0.18, "#fff3dc", 0, 1.38, 20); cyl(g, 0.3, 2.6, 0, 0.16, 2.2, b).rotation.z = -0.16; box(g, 0, 1.55, 1.12, 1.1, 0.8, 0.14, "#fff3dc", 0, 0.1); eyes(g, 1.75, 1.22, 0.24); return 3; },
  shoe(g, [a, b, c]) { for (const [x, z] of [[-0.8, 0.3], [0.8, -0.3]]) { const q = grp(g, x, z, 0.3); box(q, 0, 0, 0, 1.2, 0.4, 3, b, 1.1, 0.16); box(q, 0, 0.35, 0.55, 1.1, 0.6, 1.8, a, 0, 0.24); box(q, 0, 0.35, -0.75, 1.1, 1.5, 1.3, a, 0, 0.24); for (let i = 0; i < 4; i++) box(q, 0, 0.95 + i * 0.12, 0.85 - i * 0.26, 0.8, 0.08, 0.12, c, 1.1); for (const s of [-0.58, 0.58]) box(q, s, 0.65, -0.2, 0.05, 0.26, 1.4, c, 1.1); } return 1.7; },
  hat(g, [a, b, c]) { cyl(g, 0, 0, 0, 1.5, 1.3, a, 0, 1.25, 18); ball(g, 0, 1.3, 0, 1.25, a); box(g, 0, 0, 1.5, 2.3, 0.18, 1.7, c, 0, 0.08); cyl(g, 0, 0.1, 0, 1.55, 0.35, b, 0, 1.5, 18); ball(g, 0, 2.6, 0, 0.3, b, 1.1); return 2.5; },
  burger(g, [a, b, c]) { cyl(g, 0, 0, 0, 1.6, 0.6, "#d9964a", 0, 1.7, 20); cyl(g, 0, 0.6, 0, 1.8, 0.22, b, 0, 1.75, 9); cyl(g, 0, 0.82, 0, 1.7, 0.5, a, 0, 1.7, 20); box(g, 0, 1.32, 0, 2.7, 0.1, 2.7, C.sod, 0.9); cyl(g, 0, 1.42, 0, 1.75, 0.2, c, 0, 1.7, 9); cyl(g, 0, 1.62, 0, 1.7, 0.55, "#e0a052", 0, 1.35, 20); cyl(g, 0, 2.17, 0, 1.35, 0.3, "#e0a052", 0, 0.7, 20); for (let i = 0; i < 12; i++) box(g, Math.sin(i * 2.4) * (0.35 + (i % 3) * 0.3), 2.3 - (i % 3) * 0.08, Math.cos(i * 2.4) * (0.35 + (i % 3) * 0.3), 0.12, 0.16, 0.2, "#fff3dc"); eyes(g, 0.9, 1.68, 0.4, "#fff3dc"); return 2.4; },
  car(g, [a, b, c]) { box(g, 0, 0.4, 0, 1.9, 0.8, 3.6, a, 0, 0.24); box(g, 0, 1.15, -0.2, 1.6, 0.75, 1.9, "#14232c", 0, 0.2); box(g, 0, 1.85, -0.2, 1.4, 0.1, 1.6, a); for (const x of [-0.95, 0.95]) for (const z of [-1.15, 1.15]) { const w = cyl(g, x, 0, z, 0.45, 0.3, "#0f1518", 0, 0.45, 16); w.rotation.z = Math.PI / 2; w.position.set(x, 0.45, z); const k = cyl(g, x, 0, z, 0.2, 0.34, b, 1); k.rotation.z = Math.PI / 2; k.position.set(x, 0.45, z); } box(g, 0, 0.75, 1.8, 1.5, 0.12, 0.06, b, 1.8); box(g, 0, 0.75, -1.8, 1.5, 0.12, 0.06, "#ff3b2e", 1.8); box(g, 0, 1.2, -1.7, 1.9, 0.1, 0.5, c); return 2; },
  gadget(g, [a, b, c]) { box(g, 0, 0, 0, 2.7, 2.7, 1.1, a, 0, 0.2); box(g, 0, 1.05, 0.55, 2.1, 1.3, 0.08, "#0f1a22"); box(g, 0, 1.12, 0.6, 1.9, 1.15, 0.05, b, 1.1); eyes(g, 1.55, 0.66, 0.4); box(g, 0, 1.36, 0.66, 0.5, 0.1, 0.06, "#10222b"); for (const s of [-0.75, 0.75]) cyl(g, s, 0, 0, 0.24, 0.2, c, 1).position.set(s, 0.55, 0.6); box(g, 0, 0.45, 0.55, 0.5, 0.18, 0.12, c); box(g, 0.8, 2.7, 0, 0.09, 1, 0.09, C.steel); ball(g, 0.8, 3.75, 0, 0.17, c, 1.7); return 2.8; },
  plush(g, [a, b, c]) { box(g, 0, 0.2, 0, 2, 2.4, 1.6, a, 0, 0.55); box(g, 0, 0.5, 0.75, 1.2, 1, 0.16, b, 0, 0.07); for (const s of [-1, 1]) { box(g, s * 1.05, 0.8, 0.2, 0.5, 0.45, 0.55, a, 0, 0.18); box(g, s * 0.5, 0, 0.2, 0.65, 0.45, 0.9, c, 0, 0.18); } eyes(g, 1.75, 0.8, 0.36); box(g, 0, 1.5, 0.82, 0.3, 0.12, 0.08, "#10222b"); return 2.6; },
};
const trim = {
  ghost(g, y) { const s = "#c9f3e4"; box(g, 0, y + 0.1, -0.1, 1.2, 1.6, 0.9, s, 0, 0.35); for (let i = 0; i < 3; i++) box(g, -0.4 + i * 0.4, y - 0.15, -0.1, 0.36, 0.45, 0.8, s, 0, 0.12); eyes(g, y + 0.95, 0.38); box(g, 0, y + 0.7, 0.38, 0.2, 0.14, 0.08, "#10222b"); for (const k of [-0.75, 0.75]) box(g, k, y + 0.7, 0.1, 0.4, 0.32, 0.36, s, 0, 0.12); },
  lava(g, y) { for (let i = 0; i < 7; i++) { const a = i * 0.9; cyl(g, Math.sin(a) * 0.75, y, Math.cos(a) * 0.55, 0.26, 0.7 + (i % 3) * 0.35, i % 2 ? "#ffd34d" : "#ff7a35", 1.5, 0.02, 6); } },
  ice(g, y) { for (let i = 0; i < 6; i++) { const q = cyl(g, Math.sin(i) * 0.75, y - 0.1, Math.cos(i * 1.7) * 0.6, 0.24, 0.8 + (i % 3) * 0.4, "#d8f4ff", 0.95, 0.02, 5); q.rotation.z = Math.sin(i * 5) * 0.35; } },
  space(g, y) { ring(g, 0, y * 0.6, 0, 2.6, 0.08, "#ff9fd0", 1.3).rotation.set(1.25, 0.2, 0); ball(g, 2.3, y * 0.9, 0.6, 0.32, "#ffb23e", 1); for (let i = 0; i < 9; i++) box(g, Math.sin(i * 2.4) * 2.4, y * 0.3 + (i % 4) * 0.8, Math.cos(i * 2.4) * 2.2, 0.12, 0.12, 0.12, "#fff3dc", 1.8); },
  gold(g, y) { cyl(g, 0, y, 0, 0.8, 0.45, "#ffcf4a", 0.9, 0.85, 10); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; cyl(g, Math.sin(a) * 0.72, y + 0.45, Math.cos(a) * 0.72, 0.2, 0.5, "#ffcf4a", 0.9, 0.02, 5); ball(g, Math.sin(a) * 0.72, y + 1, Math.cos(a) * 0.72, 0.1, "#ff4a6a", 1.4); } },
  neon(g, y) { for (let i = 0; i < 3; i++) ring(g, 0, 0.3 + i * y * 0.4, 0, 2.2, 0.05, i % 2 ? "#ff4fb8" : "#63f0c8", 1.7).rotation.x = Math.PI / 2; },
  cute(g, y) { for (const s of [-0.6, 0.6]) { const q = cyl(g, s, y - 0.1, 0, 0.42, 0.8, "#ff9fbd", 0, 0.03, 4); q.rotation.y = Math.PI / 4; const r = cyl(g, s, y - 0.05, 0.14, 0.24, 0.5, "#fff3dc", 0, 0.03, 4); r.rotation.y = Math.PI / 4; } box(g, 0, 0.7, -1.5, 0.3, 1.5, 0.3, "#ff9fbd", 0, 0.12); },
  gross(g, y) { for (let i = 0; i < 9; i++) { const a = i * 0.7; box(g, Math.sin(a) * 1.25, y - 0.5 - (i % 3) * 0.45, Math.cos(a) * 1.15, 0.34, 0.9, 0.34, "#c6f04a", 0.8, 0.14); } for (const s of [-0.4, 0.5]) { cyl(g, s, y - 0.1, 0, 0.07, 0.7, "#c6f04a", 0.8); ball(g, s, y + 0.75, 0, 0.27, "#fff3dc"); ball(g, s, y + 0.78, 0.2, 0.12, "#10222b"); } },
  none() {},
};
export function model(p, it) {
  const g = grp(p), y = shape[it.kind](g, it.col); trim[it.mod](g, y); g.scale.setScalar(it.size); bake(g, false); return g;
}
