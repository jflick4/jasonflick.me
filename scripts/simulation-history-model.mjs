// Back-cast and projection for the Simulation Clock.
// Runs the clock's own model (lifted straight from public/simulation-clock/index.html)
// with the dials set to what was knowable in each decade, and only the evidence dated before it.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = fs.readFileSync(path.join(ROOT, "public/simulation-clock/index.html"), "utf8");
const modelSrc = html.match(/<script id="model">([\s\S]*?)<\/script>/)[1];
const evidenceSrc = html.match(/\nevidence=(\[\{[\s\S]*?\}\]);/)[1];
const { DEFAULTS, simulate, wquant } = new Function(`${modelSrc}; return { DEFAULTS, simulate, wquant };`)();
export const EVIDENCE = JSON.parse(evidenceSrc);

// What each decade could have put on the three dials that our own progress informs.
// C = computed minds can be conscious, F = a world like ours can be computed,
// fp = share of civilizations that reach the technology. f_I, N and r never move:
// nothing in the last hundred years told us anything about them.
export const ERAS = [
  { year: 1926, C: [0.01, 0.15], F: [0.01, 0.15], fp: [1e-5, 0.1], label: "Quantum mechanics is a year old", why: "No computers and no theory of computation. A 'computed mind' is not yet an idea anyone can state." },
  { year: 1936, C: [0.01, 0.2], F: [0.02, 0.3], fp: [1e-5, 0.2], label: "Turing's universal machine", why: "Turing and Church show one machine can compute anything computable. The idea exists on paper only." },
  { year: 1946, C: [0.02, 0.35], F: [0.05, 0.4], fp: [1e-4, 0.3], label: "ENIAC switches on", why: "Working electronic computers, McCulloch–Pitts neurons, von Neumann's self-reproducing automata." },
  { year: 1956, C: [0.05, 0.5], F: [0.05, 0.5], fp: [1e-4, 0.3], label: "Dartmouth names 'AI'", why: "The Turing test and the first AI programs. The hydrogen bomb keeps the odds of any civilization getting there low." },
  { year: 1966, C: [0.05, 0.6], F: [0.1, 0.6], fp: [1e-4, 0.5], label: "Moore's law", why: "Functionalism makes minds-as-software respectable. Moore's law gives compute a trajectory." },
  { year: 1976, C: [0.1, 0.7], F: [0.1, 0.7], fp: [3e-4, 0.5], label: "Zuse, and Conway's Life", why: "Zuse proposes the universe is a cellular automaton. Conway's Life shows rich worlds from tiny rules. Bekenstein bounds information." },
  { year: 1986, C: [0.1, 0.7], F: [0.15, 0.8], fp: [3e-4, 0.7], label: "Feynman: simulate physics", why: "Feynman and Deutsch: quantum computers could simulate quantum physics. Searle's Chinese room pushes back on C." },
  { year: 1996, C: [0.1, 0.8], F: [0.2, 0.9], fp: [1e-3, 0.8], label: "Holographic principle", why: "The holographic principle, Shor's algorithm, the Cold War over, the internet. Chalmers names the hard problem." },
  { year: 2006, C: [0.1, 0.85], F: [0.2, 1], fp: [1e-3, 1], label: "Bostrom's argument", why: "Bostrom's simulation argument (2003) and Lloyd's computational capacity of the universe (2002)." },
  { year: 2016, C: [0.1, 0.9], F: [0.2, 1], fp: [1e-3, 1], label: "First searches come back empty", why: "Deep learning arrives. The first null results that could have caught a glitch: Fermi (2009), cosmic rays (2014), the Holometer (2016)." },
  { year: 2026, C: [0.1, 0.9], F: [0.2, 1], fp: [1e-3, 1], label: "Today", why: "The clock's reference settings and its full evidence log." },
];

// Nulls we should expect by 2036 if the planned searches run and find nothing (from the clock's own experiment table).
const NULLS_2036 = [
  { arch: "H2", channel: "complexity-errors-2036", s: 0.5 },
  { arch: "H3", channel: "render-on-demand", s: 0.1 },
  { arch: "H2", channel: "decoherence-2036", s: 0.2 },
  { arch: "H2", channel: "constant-drift-2036", s: 0.15 },
  { arch: "H1", channel: "spacetime-noise-2036", s: 0.25 },
  { arch: "H1", channel: "lattice-scale-2036", s: 0.56 },
  { arch: "H1", channel: "gw-dispersion-2036", s: 0.04 },
].map((e) => ({ ...e, kind: "null", date: "2036-01-01" }));

export const FUTURES = [
  { key: "best", label: "Best guess", C: [0.2, 0.95], F: [0.3, 1], fp: [3e-3, 1], extra: NULLS_2036, why: "AI makes machine consciousness a live question and compute keeps getting cheaper, so C, F and f_p creep up. Every planned search comes back empty." },
  { key: "stall", label: "Searches empty, nothing else changes", C: [0.1, 0.9], F: [0.2, 1], fp: [1e-3, 1], extra: NULLS_2036, why: "Today's dials, plus ten more years of nulls." },
  { key: "built", label: "We build minds we judge conscious", C: [0.1, 0.9], F: [0.2, 1], fp: [1e-3, 1], built: true, extra: NULLS_2036, why: "The clock's milestone toggle: C = F = 1, with the floors of f_p and f_I raised." },
  { key: "glitch", label: "A real glitch is found", C: [0.2, 0.95], F: [0.3, 1], fp: [3e-3, 1], extra: [...NULLS_2036.filter((e) => e.channel !== "complexity-errors-2036"), { kind: "signal", arch: "H2", channel: "complexity-errors-2036", s: 0.5, eps: 1e-3, date: "2036-01-01" }], why: "Errors that grow with computational hardness show up in quantum processors, with a 1-in-1,000 chance of an ordinary explanation." },
];

function cfgFor(e) {
  const c = JSON.parse(JSON.stringify(DEFAULTS));
  c.C.lo = e.C[0]; c.C.hi = e.C[1];
  c.F.lo = e.F[0]; c.F.hi = e.F[1];
  c.fp.lo = e.fp[0]; c.fp.hi = e.fp[1];
  c.built = !!e.built;
  return c;
}
function read(e, ev) {
  const R = simulate(cfgFor(e), ev, 200000, 11);
  return { reading: R.posterior, anthropic: R.anthropic, irreducible: R.irreducible, bf: R.bfEff, lo: wquant(R.post, R.wp, 0.05), hi: wquant(R.post, R.wp, 0.95), nEvidence: ev.length };
}

export function compute() {
  const past = ERAS.map((e) => ({ ...e, ...read(e, EVIDENCE.filter((x) => String(x.date) <= `${e.year}-12-31`)) }));
  const futures = FUTURES.map((f) => ({ ...f, year: 2036, ...read(f, [...EVIDENCE, ...f.extra]) }));
  return { past, futures };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { past, futures } = compute();
  const pct = (x) => (x * 100).toFixed(x < 0.01 ? 3 : 2) + "%";
  for (const p of past) console.log(p.year, pct(p.reading), `band ${pct(p.lo)}–${pct(p.hi)}`, `anth ${pct(p.anthropic)} bf ${p.bf.toFixed(2)} ev ${p.nEvidence}`);
  for (const f of futures) console.log(2036, f.key.padEnd(7), pct(f.reading), `band ${pct(f.lo)}–${pct(f.hi)}`, `bf ${f.bf.toFixed(2)}`);
}
