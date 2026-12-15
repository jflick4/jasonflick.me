// Draws "A century of the odds" from the Simulation Clock's own model and writes it to
//   public/simulation-clock/simulation-history.svg  (standalone)
//   public/simulation-clock/index.html              (inlined between the history markers, with the dial table)
// Run: node scripts/simulation-history-chart.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compute } from "./simulation-history-model.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public/simulation-clock");
const COMPUTED = "15 Dec 2026";

const { past, futures } = compute();
const fut = Object.fromEntries(futures.map((f) => [f.key, f]));
const today = past[past.length - 1];

const C = { ink: "var(--ig-ink,#14202b)", muted: "var(--ig-muted,#5a6b7a)", line: "var(--ig-line,#d5dde4)", bg: "var(--ig-bg,#ffffff)", acc: "var(--ig-acc,#0b7a75)", soft: "var(--ig-soft,#eef3f6)", hi: "var(--ig-hi,#c2622d)", lo: "var(--ig-lo,#3a5fae)" };
const F = { head: "'Space Grotesk',system-ui,sans-serif", body: "'IBM Plex Sans',system-ui,sans-serif", mono: "'JetBrains Mono',ui-monospace,monospace" };
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const t = (x, y, s, { fill = C.ink, font = `400 13px ${F.body}`, anchor = "start", extra = "" } = {}) =>
  `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" style="fill:${fill};font:${font}" text-anchor="${anchor}"${extra}>${esc(s)}</text>`;
const pct = (v, d = 1) => (v * 100).toFixed(v < 0.00095 ? 2 : d) + "%";
const pts = (v) => (v >= 0 ? "+" : "−") + Math.abs(v * 100).toFixed(1);
function wrap(s, n) { const out = []; let cur = ""; for (const w of s.split(" ")) { if (cur && (cur + " " + w).length > n) { out.push(cur); cur = w; } else cur = cur ? cur + " " + w : w; } if (cur) out.push(cur); return out; }

const W = 1200, H = 1236;
const X0 = 104, X1 = 1062, Y0 = 620, Y10 = 270;            // plot box: 1926..2036, 0%..10%
const x = (yr) => X0 + ((yr - 1926) / 110) * (X1 - X0);
const y = (v) => Y0 - (v / 0.10) * (Y0 - Y10);
let g = `<rect width="${W}" height="${H}" style="fill:${C.bg}"/>`;

// ── Title
g += t(56, 70, "A hundred years of the odds, and the next ten", { font: `700 38px ${F.head}` });
g += t(56, 104, `What the Simulation Clock would have read each decade, knowing only what was known then · back-cast computed ${COMPUTED}`, { fill: C.muted, font: `400 16px ${F.body}` });
g += t(56, 160, "1  The reading, 1926 to 2036", { font: `700 20px ${F.head}` });

// ── Eras
const xS = x(2009.8);                                        // first search that could have caught a glitch: Fermi, Oct 2009
g += `<rect x="${x(1926)}" y="${Y10}" width="${xS - x(1926)}" height="${Y0 - Y10}" style="fill:${C.soft};opacity:.55"/>`;
g += `<rect x="${x(2026)}" y="${Y10}" width="${x(2036) - x(2026)}" height="${Y0 - Y10}" style="fill:${C.soft};opacity:.55"/>`;
g += t(x(1926) + 10, Y10 + 20, "IDEAS ONLY · nothing to measure yet, so the number moves with what we can imagine", { fill: C.muted, font: `500 11px ${F.mono}` });
g += t((xS + x(2026)) / 2, Y10 + 20, "SEARCHES BEGIN", { fill: C.lo, font: `500 11px ${F.mono}`, anchor: "middle" });
g += t((x(2026) + x(2036)) / 2, Y0 - 12, "PROJECTION", { fill: C.muted, font: `500 11px ${F.mono}`, anchor: "middle" });

// ── Grid and axes
for (let k = 0; k <= 5; k++) {
  const v = k * 0.02;
  g += `<line x1="${x(1926)}" x2="${x(2036)}" y1="${y(v)}" y2="${y(v)}" style="stroke:${C.line};stroke-width:1"/>`;
  g += t(x(1926) - 12, y(v) + 4, (v * 100).toFixed(0) + "%", { fill: C.muted, font: `400 12px ${F.mono}`, anchor: "end" });
}
g += `<line x1="${xS}" x2="${xS}" y1="${Y10}" y2="${Y0}" style="stroke:${C.lo};stroke-width:1.5;stroke-dasharray:3 4"/>`;
g += t(xS - 8, y(0.03), "2009: first search that", { fill: C.lo, font: `400 12px ${F.body}`, anchor: "end" });
g += t(xS - 8, y(0.03) + 15, "could have caught a glitch", { fill: C.lo, font: `400 12px ${F.body}`, anchor: "end" });

// ── Off-the-chart strip (axis break above 10%)
const yBuilt = 232, yGlitch = 202;
g += `<path d="M ${x(1926) - 6} ${Y10 - 14} l 4 -4 l 4 8 l 4 -4" style="fill:none;stroke:${C.muted};stroke-width:1.2"/>`;
g += t(x(1926) + 14, Y10 - 12, "above 10%: off the chart", { fill: C.muted, font: `400 11px ${F.mono}` });

// ── The line
const P = past.map((p) => [x(p.year), y(p.reading)]);
const d = P.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join(" ");
g += `<path d="${d} L ${x(2026)} ${Y0} L ${x(1926)} ${Y0} Z" style="fill:${C.acc};opacity:.10"/>`;
g += `<path d="${d}" style="fill:none;stroke:${C.acc};stroke-width:3.5;stroke-linejoin:round;stroke-linecap:round"/>`;

// ── Projection: best guess (lighter, dashed), the quiet alternative, and the two wildcards
const tx = x(2026), ty = y(today.reading), fx = x(2036);
g += `<path d="M ${tx} ${ty} L ${fx} ${y(fut.best.reading)}" style="fill:none;stroke:${C.acc};stroke-width:3;stroke-dasharray:9 7;stroke-linecap:round;opacity:.5"/>`;
g += `<path d="M ${tx} ${ty} L ${fx} ${y(fut.stall.reading)}" style="fill:none;stroke:${C.lo};stroke-width:1.6;stroke-dasharray:2 5;stroke-linecap:round;opacity:.8"/>`;
for (const [f, yy] of [[fut.built, yBuilt], [fut.glitch, yGlitch]]) {
  g += `<path d="M ${tx} ${ty} C ${tx + 4} ${yy + 60}, ${tx + 10} ${yy}, ${fx - 9} ${yy}" style="fill:none;stroke:${C.hi};stroke-width:1.6;stroke-dasharray:2 5;stroke-linecap:round;opacity:.9"/>`;
  g += `<circle cx="${fx}" cy="${yy}" r="6.5" style="fill:${C.bg};stroke:${C.hi};stroke-width:2"><title>${esc(f.label)}: ${pct(f.reading, 0)}</title></circle>`;
  g += t(fx + 14, yy + 5, pct(f.reading, 0), { fill: C.hi, font: `700 17px ${F.mono}` });
  g += t(tx - 12, yy + 4.5, f.label, { fill: C.hi, font: `600 14px ${F.body}`, anchor: "end" });
}
g += `<circle cx="${fx}" cy="${y(fut.best.reading)}" r="7" style="fill:${C.bg};stroke:${C.acc};stroke-width:2.5;opacity:.75"><title>Best guess for 2036: ${pct(fut.best.reading)}</title></circle>`;
g += t(fx + 14, y(fut.best.reading) + 1, pct(fut.best.reading), { fill: C.acc, font: `700 17px ${F.mono}` });
g += t(fx + 14, y(fut.best.reading) + 16, "best guess", { fill: C.muted, font: `400 12px ${F.body}` });
g += `<circle cx="${fx}" cy="${y(fut.stall.reading)}" r="5" style="fill:${C.bg};stroke:${C.lo};stroke-width:2"><title>${esc(fut.stall.label)}: ${pct(fut.stall.reading)}</title></circle>`;
g += t(fx + 14, y(fut.stall.reading) + 10, pct(fut.stall.reading), { fill: C.lo, font: `700 15px ${F.mono}` });
g += t(fx + 14, y(fut.stall.reading) + 25, "if only the", { fill: C.muted, font: `400 12px ${F.body}` });
g += t(fx + 14, y(fut.stall.reading) + 39, "searches move", { fill: C.muted, font: `400 12px ${F.body}` });

// ── Dots, values, and what happened that decade
past.forEach((p, i) => {
  const [px, py] = P[i], isToday = i === past.length - 1;
  g += `<circle cx="${px}" cy="${py}" r="${isToday ? 9 : 6}" style="fill:${C.acc};stroke:${C.bg};stroke-width:2"><title>${p.year}: ${pct(p.reading)}. ${esc(p.why)}</title></circle>`;
  if (isToday) {
    g += t(px - 14, py + 24, pct(p.reading), { fill: C.acc, font: `700 19px ${F.mono}`, anchor: "end" });
    g += t(px - 14, py + 40, "today", { fill: C.muted, font: `400 12px ${F.body}`, anchor: "end" });
  } else g += t(i === 0 ? px : px - 10, py - 13, pct(p.reading), { fill: C.ink, font: `600 13.5px ${F.mono}`, anchor: i === 0 ? "start" : "middle" });
  g += `<line x1="${px}" x2="${px}" y1="${Y0}" y2="${Y0 + 6}" style="stroke:${C.muted};stroke-width:1"/>`;
  g += t(px, Y0 + 24, String(p.year), { fill: C.ink, font: `600 13px ${F.mono}`, anchor: "middle" });
  wrap(p.label, 13).forEach((ln, k) => (g += t(px, Y0 + 42 + k * 14, ln, { fill: C.muted, font: `400 11.5px ${F.body}`, anchor: "middle" })));
});
g += `<line x1="${fx}" x2="${fx}" y1="${Y0}" y2="${Y0 + 6}" style="stroke:${C.muted};stroke-width:1"/>`;
g += t(fx, Y0 + 24, "2036", { fill: C.muted, font: `600 13px ${F.mono}`, anchor: "middle" });
g += t(fx, Y0 + 42, "?", { fill: C.muted, font: `400 11.5px ${F.body}`, anchor: "middle" });

// ── Panel 2: speed, split into the two forces
const Y2 = 760;
g += t(56, Y2, "2  How fast is it moving? Change per decade, in points, split by what moved it", { font: `700 20px ${F.head}` });
const steps = [...past, { ...fut.best, year: 2036, projected: true }];
const Z = Y2 + 150, K = 2600;                                 // zero line; px per unit of probability (26 px per point)
g += `<line x1="${x(1926)}" x2="${x(2036)}" y1="${Z}" y2="${Z}" style="stroke:${C.muted};stroke-width:1"/>`;
g += t(x(1926) - 12, Z + 4, "0", { fill: C.muted, font: `400 12px ${F.mono}`, anchor: "end" });
for (let i = 1; i < steps.length; i++) {
  const a = steps[i - 1], b = steps[i], ideas = b.anthropic - a.anthropic, exps = (b.reading - a.reading) - ideas, net = b.reading - a.reading;
  const cx = (x(a.year) + x(b.year)) / 2, bw = 46, op = b.projected ? ".45" : "1", dash = b.projected ? `;stroke:${C.ink};stroke-width:1;stroke-dasharray:4 3` : "";
  if (ideas > 1e-5) g += `<rect x="${cx - bw / 2}" y="${Z - ideas * K}" width="${bw}" height="${ideas * K}" rx="4" style="fill:${C.hi};opacity:${op}${dash}"><title>${a.year}–${b.year}: ideas and technology ${pts(ideas)} points</title></rect>`;
  if (exps < -1e-5) g += `<rect x="${cx - bw / 2}" y="${Z}" width="${bw}" height="${-exps * K}" rx="4" style="fill:${C.lo};opacity:${op}${dash}"><title>${a.year}–${b.year}: experiments ${pts(exps)} points</title></rect>`;
  g += t(cx, Z - Math.max(ideas, 0) * K - 8, pts(net), { fill: net < -0.0005 ? C.lo : net > 0.0005 ? C.hi : C.muted, font: `700 14px ${F.mono}`, anchor: "middle" });
  if (exps < -1e-5) g += t(cx, Z - exps * K + 16, pts(exps), { fill: C.lo, font: `400 11.5px ${F.mono}`, anchor: "middle" });
  if (exps < -1e-5 && ideas > 1e-5) g += t(cx + bw / 2 + 5, Z - ideas * K / 2 + 4, pts(ideas), { fill: C.hi, font: `400 11.5px ${F.mono}` });
  g += t(cx, Z + 86, `${String(a.year).slice(2)}→${String(b.year).slice(2)}`, { fill: C.muted, font: `400 11.5px ${F.mono}`, anchor: "middle" });
}
const LY = Z + 118;
g += `<rect x="${x(1926)}" y="${LY - 12}" width="14" height="14" rx="3" style="fill:${C.hi}"/>` + t(x(1926) + 22, LY, "ideas and technology make it more thinkable", { fill: C.muted });
g += `<rect x="${x(1926) + 330}" y="${LY - 12}" width="14" height="14" rx="3" style="fill:${C.lo}"/>` + t(x(1926) + 352, LY, "experiments come back empty", { fill: C.muted });
g += `<rect x="${x(1926) + 580}" y="${LY - 12}" width="14" height="14" rx="3" style="fill:${C.muted};opacity:.45;stroke:${C.ink};stroke-width:1;stroke-dasharray:4 3"/>` + t(x(1926) + 602, LY, "projected", { fill: C.muted });
g += t(x(2036), LY, "bold number: net change", { fill: C.muted, anchor: "end" });

// ── Takeaways
const peak = past.reduce((m, p) => (p.reading > m.reading ? p : m), past[0]);
const p2006 = past.find((p) => p.year === 2006), expNow = today.reading - today.anthropic;
const BY = LY + 34;
g += `<rect x="40" y="${BY}" width="1120" height="150" rx="10" style="fill:${C.soft}"/>`;
[
  `•  For eighty years it only went up, about a point a decade, and no experiment was involved. The idea just became thinkable.`,
  `•  It peaked near ${pct(peak.reading, 0)} around ${p2006.year}–${peak.year}. Since 2009, ${today.nEvidence} empty searches have taken ${Math.abs(expNow * 100).toFixed(1)} points off. That is the only data in the curve.`,
  `•  The next ten years are a tug of war. AI pushes the dials up faster than nulls pull them down: best guess ${pct(fut.best.reading)} by 2036.`,
].forEach((s, i) => (g += t(64, BY + 34 + i * 38, s, { font: `400 16px ${F.body}` })));
g += t(56, BY + 174, "Model: Simulation Odds Meter v5, reference settings. Past dial ranges are reconstructed judgments, listed with the chart. f_I, N and r are held fixed throughout.", { fill: C.muted, font: `400 12px ${F.body}` });

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${BY + 196}" role="img" aria-label="Line chart: the Simulation Clock's reading back-cast for each decade from 1926 to 2026, with a projection to 2036">${g}</svg>`;
fs.writeFileSync(path.join(OUT, "simulation-history.svg"), svg);

// ── The dial table, and the section inlined into the clock page
const rng = (r, isPct) => (isPct ? `${+(r[0] * 100).toPrecision(2)}–${+(r[1] * 100).toPrecision(2)}%` : `${r[0]}–${r[1]}`);
const row = (yr, e, proj) => `<tr><td class="mono">${yr}</td><td class="mono"><b>${pct(e.reading, e.reading > 0.095 ? 0 : 1)}</b></td><td class="mono" style="white-space:nowrap">${rng(e.C, 1)}</td><td class="mono" style="white-space:nowrap">${rng(e.F, 1)}</td><td class="mono" style="white-space:nowrap">${rng(e.fp, 1)}</td><td class="mono">${proj ?? e.nEvidence}</td><td class="muted" style="font-size:.84rem">${proj ? `<b>${esc(e.label)}.</b> ` : ""}${esc(e.why)}</td></tr>`;
const section = `<!-- history:start (generated by scripts/simulation-history-chart.mjs — edit there, not here) -->
  <section>
    <div class="eyebrow">A hundred years of the odds, and the next ten</div>
    <p>A reading only means something next to earlier ones, and the clock is new. So this runs the same model backwards. For each decade since 1926 the three dials that our own progress informs (<span class="mono">C</span>, <span class="mono">F</span> and <span class="mono">f_p</span>) are set to what someone could have defended at the time, and the evidence log is cut off at that year. The other three dials never move, because nothing in the last century told us anything about them. Then it runs forwards ten years.</p>
    <div class="panel tbl ig" style="padding:8px"><div style="min-width:640px">${svg}</div></div>
    <p class="muted" style="font-size:.82rem">Hover a dot or bar for its value. Also available as a <a href="/simulation-clock/simulation-history.png">PNG</a> and an <a href="/simulation-clock/simulation-history.svg">SVG</a>. This is a back-cast, not a record: nobody was keeping this clock in 1926, and Bostrom's argument that the model is built on dates from 2003.</p>
    <div class="panel tbl"><table>
      <thead><tr><th>Year</th><th class="mono">Reading</th><th class="mono">C</th><th class="mono">F</th><th class="mono">f_p</th><th>Searches logged</th><th>Why the dials sit there</th></tr></thead>
      <tbody>
        ${past.map((p) => row(p.year, p)).join("\n        ")}
        ${[fut.best, fut.stall, fut.built, fut.glitch].map((f) => row("2036", f, f.key === "glitch" ? "14 + 1 signal" : String(f.nEvidence))).join("\n        ")}
      </tbody></table></div>
    <p class="muted" style="font-size:.85rem">The dial ranges for past decades are judgments, like every range on this page, and they are the whole of the back-cast: change them and the left side of the curve changes with them. The 2036 rows assume the experiments in the table further down all run. Code: <span class="mono">scripts/simulation-history-model.mjs</span> in the site's repository, which runs this page's own model.</p>
  </section>
<!-- history:end -->`;
const file = path.join(OUT, "index.html");
let html = fs.readFileSync(file, "utf8");
if (html.includes("<!-- history:start")) html = html.replace(/<!-- history:start[\s\S]*?<!-- history:end -->/, () => section);
else {
  const anchor = '  <section>\n    <div class="two">\n      <div class="panel" style="display:grid;gap:8px">\n        <div class="eyebrow">Where the estimate can go</div>';
  if (!html.includes(anchor)) throw new Error("anchor for the history section not found");
  html = html.replace(anchor, () => section + "\n\n" + anchor);
}
fs.writeFileSync(file, html);
console.log("wrote simulation-history.svg and updated index.html", { peak: peak.year, best: pct(fut.best.reading) });
