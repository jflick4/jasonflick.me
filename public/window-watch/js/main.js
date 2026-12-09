import * as THREE from 'three';
import { World, lonLatToDir, dirToLonLat, lonLatToUv } from './world.js';
import { People } from './people.js';
import { PhotoWorld } from './photoWorld.js';
import { PhotoPeople } from './photoPeople.js';
import { WindowPeople, loadSprites } from './windowPeople.js';
import { City3D } from './city3d.js';
import { City3DPeople } from './city3dPeople.js';
import { Effects } from './effects.js';
import { Controls } from './controls.js';
import { Sound } from './audio.js';
import { Planet } from './planet.js';
import { ScopeOptics } from './optics.js';
import { VERSION, RELEASED } from './version.js';
import { applyRule } from '../missions/targets.js';
import { CounterSnipers } from './counterSnipers.js';
import { FormulaLayer } from './formula.js';
import { SearchGrid } from './searchGrid.js';
import { PointPeople, makePopulation, ruleCatalogue } from './pointPeople.js';
import { RULES } from '../missions/targets.js';

// Difficulty tiers: how fast enemy snipers settle their aim, how much time a hit costs you,
// how much wind there is, how early the spotter talks. Picked on the briefing card.
const DIFFS = {
  easy:   { label: 'Easy',   snipers: { count: 2, windup: 4.6, spot: 0.3, rest: 20, grace: 45, size: 1.9, penalty: 8 },  wind: 0,   spotter: 0.8, sniperBonus: 250, sniperTime: 10 },
  normal: { label: 'Normal', snipers: { count: 2, windup: 3.3, spot: 0.45, rest: 14, grace: 30, size: 1.6, penalty: 12 }, wind: 2.5, spotter: 1,   sniperBonus: 300, sniperTime: 10 },
  hard:   { label: 'Hard',   snipers: { count: 3, windup: 2.4, spot: 0.6, rest: 10, grace: 18, size: 1.4, penalty: 15 }, wind: 6,  spotter: 1.6, sniperBonus: 400, sniperTime: 8 },
};
let diffKey = 'normal';
try { diffKey = localStorage.getItem('ww-diff') || 'normal'; } catch {}
if (!DIFFS[diffKey]) diffKey = 'normal';
let DIFF = DIFFS[diffKey];

// glasses.html (or #glasses): head-tracked look + gesture fire, WebXR when available
const GLASSES = document.body.classList.contains('glasses') || location.hash.includes('glasses');
if (GLASSES) document.body.classList.add('glasses');
let glasses = null;

// Pick the mission from the page hash (#photo, #debug can be combined as #photo-debug)
const MISSIONS = { jhb: '../missions/jhb.js', layers: '../missions/layers-test.js', photo: '../missions/photo-test.js', xmas: '../missions/mission01.js', street3d: '../missions/street.js' };
const key = Object.keys(MISSIONS).find((k) => location.hash.includes(k));
const mission = (await import(key ? MISSIONS[key] : '../missions/jhb.js')).default;
// Density test. #swarm: 600 people, 200 of them targets, each stored as a point + attribute bits and
// drawn by formula (js/pointPeople.js). #swarm-conventional: the same crowd as sprite meshes.
const SWARM = location.hash.includes('swarm') && mission.id === 'jhb' ? (location.hash.includes('conventional') ? 'conventional' : 'points') : null;
if (SWARM) Object.assign(mission, { crowd: { targets: 200, decoys: 400 }, title: SWARM === 'points' ? 'Rush Hour (600 point people)' : 'Rush Hour (conventional sprites)',
  briefTemplate: 'Density test. Every lit office is full: 600 people, and {n} of them are {who}. Tag as many as you can. Watch the frame rate in the corner.' });

const $ = (id) => document.getElementById(id);
// which build is this: version and release time on the loading and briefing cards
{
  const when = new Date(RELEASED).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  for (const id of ['loading', 'brief']) {
    const e = document.createElement('p'); e.className = 'small'; e.style.cssText = 'opacity:.75;margin-top:6px';
    e.textContent = `Version ${VERSION} · released ${when}`;
    $(id)?.querySelector('.panel')?.appendChild(e);
  }
}
// Overlays for the counter-snipers, dart cam and difficulty picker (shared by index and glasses pages)
document.head.insertAdjacentHTML('beforeend', `<style>
#hurt{position:fixed;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,rgba(255,30,40,0) 35%,rgba(255,20,30,.55) 100%)}
#hurt.on{animation:hurt .9s ease-out}
@keyframes hurt{0%{opacity:1;background-color:rgba(255,240,230,.35)}12%{background-color:rgba(0,0,0,0)}100%{opacity:0}}
#threat{position:fixed;left:0;top:0;width:0;height:0;border-left:22px solid #ff3045;border-top:13px solid transparent;border-bottom:13px solid transparent;filter:drop-shadow(0 0 6px #ff3045);opacity:0;pointer-events:none}
#cine:before,#cine:after{content:"";position:fixed;left:0;right:0;height:0;background:#000;transition:height .35s ease;pointer-events:none;z-index:5}
#cine:before{top:0}#cine:after{bottom:0}
#cine.on:before,#cine.on:after{height:11vh}
#dart{position:fixed;left:50%;top:50%;width:10px;height:10px;border-radius:50%;background:#fff6e0;box-shadow:0 0 10px 4px rgba(255,220,160,.8);opacity:0;pointer-events:none}
#diff{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px}
#diff span{font-size:13px;color:var(--dim);margin-right:4px}
#diff button{padding:6px 14px;border-radius:999px;border:1px solid #2e3858;font-size:16px;color:var(--dim)}
#diff button.on{background:#e6eefc;color:#05070f;border-color:#e6eefc}
#diff small{flex-basis:100%;font-size:14px;color:var(--dim)}
@media (prefers-reduced-motion:reduce){#hurt.on{animation:none}}
#mathhud{font-size:13px;color:#bfe9ff;font-variant-numeric:tabular-nums;line-height:1.4;text-shadow:0 1px 4px #000;max-width:min(560px,82vw);margin-top:2px}
#mathtip a{color:#6ff3ff}#mathtip b{color:#6ff3ff}
#mathhud b{letter-spacing:.06em;margin-right:6px}#mathhud b.f{color:#6ff3ff}#mathhud b.g{color:#ffc46b}
</style>`);
$('range')?.insertAdjacentHTML('afterend', '<div id="mathhud"></div>');
document.body.insertAdjacentHTML('beforeend', '<div id="hurt"></div><div id="threat"></div><div id="cine"></div><div id="dart"></div>');
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.info.autoReset = false;     // counted per frame (the optics pass renders twice)
const perf = { fps: 60, ms: 16.7, calls: 0, peopleCalls: 0, shotMs: 0 };
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2000);
const controls = new Controls(canvas);
const sound = new Sound();
if (location.hash.includes('lowres')) mission.world.baseWidth = 1024; // for slow devices / testing
const isPhoto = mission.world.type === 'photo', is3D = mission.world.type === 'city3d';
const world = isPhoto ? new PhotoWorld(renderer, scene, mission.world) : is3D ? new City3D(renderer, scene, mission.world) : new World(renderer, scene, mission.world);
const effects = new Effects(scene, mission.weather || 'snow');
effects.lifelike = isPhoto || is3D;
let people;
const planet = new Planet(renderer, scene);
const optics = new ScopeOptics(renderer);      // lens: shimmer, colour fringing, eye-box shadow
// intro: 'planet' while the briefing shows, 'dive' from planet into the scope, null in play
const intro = { mode: null, t0: 0, spin: 0, dur: 3600 };
// click or key during the dive skips it
const skipIntro = () => { if (intro.mode === 'dive') intro.t0 = performance.now() - 1e5; };
addEventListener('pointerdown', skipIntro); addEventListener('keydown', skipIntro);

const S = mission.scoring;
const game = { state: 'loading', time: mission.timeLimit, elapsed: 0, score: 0, shots: 0, hits: 0, wrong: 0, streak: 0, bestStreak: 0, clock: 0, endAt: 0, lastTag: -99, doubles: 0, hitsTaken: 0, timeLost: 0 };
let snipers = null;
let formula = null, grid = null;     // the maths layers (js/formula.js, js/searchGrid.js)
// Wind: a steady direction with gusts. Darts drift with it; the impact marker shows where.
const wind = { base: 0, dir: 1, speed: 0, t: 0 };
function newWind() { wind.base = DIFF.wind * (0.45 + 0.55 * Math.random()); wind.dir = Math.random() < 0.5 ? -1 : 1; wind.t = Math.random() * 100; }
// Dart cam: slow motion, chase the dart out to a counter-sniper (or the last target), hold, come back
const cam = { on: false, t: 0, slow: 1 };
const aim = { breath: 1, holding: false, gasp: 0, recoil: 0, swayX: 0, swayY: 0 };
let debug = location.hash.includes('debug');
// Where the shot goes: down the scope camera (XR) or the page camera
const aimDir = (out) => (glasses?.xrActive ? glasses.aimDir(out) : camera.getWorldDirection(out));
// Pixel height of whatever shows the zoomed view (the scope disc in XR, else the page)
const viewPx = () => glasses?.viewPx ?? innerHeight * renderer.getPixelRatio();

// ---------------------------------------------------------------- scope overlay
const scope = $('scope'), sctx = scope.getContext('2d');
function drawScope() {
  const w = scope.width = innerWidth * renderer.getPixelRatio(), h = scope.height = innerHeight * renderer.getPixelRatio();
  const r = h > w ? Math.min(w * 0.62, h * 0.36) : Math.min(w, h) * 0.47, cx = w / 2, cy = h / 2, u = r / 100;
  sctx.clearRect(0, 0, w, h);
  // Black housing with a soft lens edge
  sctx.fillStyle = '#020306';
  sctx.beginPath(); sctx.rect(0, 0, w, h); sctx.arc(cx, cy, r, 0, Math.PI * 2, true); sctx.fill();
  let g = sctx.createRadialGradient(cx, cy, r * 0.82, cx, cy, r);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.85, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,1)');
  sctx.fillStyle = g; sctx.beginPath(); sctx.arc(cx, cy, r + 1, 0, 7); sctx.fill();
  // Faint chromatic ring
  sctx.strokeStyle = 'rgba(120,160,255,0.18)'; sctx.lineWidth = 2 * u; sctx.beginPath(); sctx.arc(cx, cy, r - 1.5 * u, 0, 7); sctx.stroke();
  // Reticle: thick outer posts, thin centre lines, mil dots, illuminated red centre
  sctx.fillStyle = '#05060a';
  const post = 2.2 * u;
  sctx.fillRect(cx - r, cy - post / 2, r * 0.55, post); sctx.fillRect(cx + r * 0.45, cy - post / 2, r * 0.55, post);
  sctx.fillRect(cx - post / 2, cy + r * 0.45, post, r * 0.55);
  sctx.strokeStyle = 'rgba(5,6,10,0.92)'; sctx.lineWidth = Math.max(1, 0.35 * u);
  sctx.beginPath(); sctx.moveTo(cx - r * 0.45, cy); sctx.lineTo(cx - 2.2 * u, cy); sctx.moveTo(cx + 2.2 * u, cy); sctx.lineTo(cx + r * 0.45, cy);
  sctx.moveTo(cx, cy - r); sctx.lineTo(cx, cy - 2.2 * u); sctx.moveTo(cx, cy + 2.2 * u); sctx.lineTo(cx, cy + r * 0.45); sctx.stroke();
  sctx.fillStyle = 'rgba(5,6,10,0.9)';
  for (let i = 1; i <= 4; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { sctx.beginPath(); sctx.arc(cx + dx * i * 9 * u, cy + dy * i * 9 * u, 0.7 * u, 0, 7); sctx.fill(); }
  sctx.shadowColor = '#ff2a3a'; sctx.shadowBlur = 6 * u;
  sctx.fillStyle = '#ff3045'; sctx.beginPath(); sctx.arc(cx, cy, 0.75 * u, 0, 7); sctx.fill();
  sctx.shadowBlur = 0;
  scope.dataset.r = r / renderer.getPixelRatio();
}

// ---------------------------------------------------------------- compass tape
const comp = $('compass'), cctx = comp.getContext('2d');
function drawCompass(yaw) {
  const dpr = renderer.getPixelRatio(), w = comp.clientWidth * dpr, h = comp.clientHeight * dpr;
  if (comp.width !== w) { comp.width = w; comp.height = h; }
  cctx.clearRect(0, 0, w, h);
  const span = 120, ppd = w / span;
  cctx.font = `${12 * dpr}px "Barlow Condensed", sans-serif`; cctx.textAlign = 'center';
  for (let d = Math.ceil((yaw - span / 2) / 5) * 5; d <= yaw + span / 2; d += 5) {
    const x = w / 2 + (d - yaw) * ppd, a = 1 - Math.abs(d - yaw) / (span / 2);
    cctx.fillStyle = `rgba(220,230,255,${0.25 + a * 0.6})`;
    const major = d % 30 === 0;
    cctx.fillRect(x - dpr / 2, h * (major ? 0.45 : 0.6), dpr, h * (major ? 0.55 : 0.4));
    if (major) cctx.fillText(String(((d % 360) + 360) % 360), x, h * 0.38);
  }
  cctx.fillStyle = '#ffd36b';
  for (const L of mission.landmarks) {
    let d = ((L.lon - yaw + 540) % 360) - 180;
    if (Math.abs(d) > span / 2) continue;
    cctx.fillText(L.label, w / 2 + d * ppd, h * 0.2);
  }
  if (spotter.target && spotter.level >= 2) {
    const half = spotter.level >= 3 ? 2.5 : 12, d = wrap180(spotter.target.def.lon - yaw);
    const x0 = w / 2 + Math.max(-span / 2, d - half) * ppd, x1 = w / 2 + Math.min(span / 2, d + half) * ppd;
    if (x1 > x0) { cctx.fillStyle = `rgba(255,48,69,${spotter.level >= 3 ? 0.55 : 0.22})`; cctx.fillRect(x0, h * 0.55, x1 - x0, h * 0.45); }
    else { cctx.fillStyle = '#ff3045'; cctx.fillText(d < 0 ? '◀' : '▶', d < 0 ? 8 * dpr : w - 8 * dpr, h * 0.85); }
  }
  const th = snipers?.threat;
  if (th) {
    const d = wrap180(th.nest.lon - yaw), blink = Math.sin(performance.now() / 90) > 0;
    cctx.fillStyle = blink ? '#ff3045' : '#ffd36b';
    if (Math.abs(d) <= span / 2) { cctx.beginPath(); cctx.arc(w / 2 + d * ppd, h * 0.72, 5 * dpr, 0, 7); cctx.fill(); }
    else cctx.fillText(d < 0 ? '◀◀' : '▶▶', d < 0 ? 14 * dpr : w - 14 * dpr, h * 0.72);
  }
  cctx.fillStyle = '#ff3045'; cctx.beginPath(); cctx.moveTo(w / 2 - 5 * dpr, h); cctx.lineTo(w / 2 + 5 * dpr, h); cctx.lineTo(w / 2, h - 7 * dpr); cctx.fill();
}

// ---------------------------------------------------------------- spotter
// Hints only arrive over time: the longer you go without tagging a target, the more your
// spotter tells you, and the later in the mission it is, the sooner they start talking.
const spotter = { quiet: 0, level: 0, target: null, shown: 0 };
const wrap180 = (d) => ((d + 540) % 360) - 180;
function spotterReset() { spotter.quiet = 0; spotter.level = 0; spotter.target = null; $('spot').className = ''; }
function spotterSay(html) { const e = $('spot'); e.innerHTML = '<b>SPOTTER</b> &nbsp;' + html; e.className = 'show'; spotter.shown = 7; sound.radio?.(); }
function spotterUpdate(dt) {
  spotter.shown -= dt; if (spotter.shown <= 0 && spotter.level < 3) $('spot').className = '';
  if (spotter.target && spotter.target.state !== 'idle') { spotter.target = null; spotter.level = 0; spotter.quiet = 0; }
  spotter.quiet += dt;
  const late = 1 - game.time / mission.timeLimit;          // 0 at the start, 1 at the buzzer
  const T = (55 - 30 * late) * DIFF.spotter;                               // seconds of silence before the first hint
  const want = spotter.quiet > T * 2.6 ? 3 : spotter.quiet > T * 1.8 ? 2 : spotter.quiet > T ? 1 : 0;
  if (want <= spotter.level) return;
  spotter.level = want;
  if (!spotter.target) {
    const left = people.list.filter((p) => p.isTarget && p.state === 'idle' && p.def);
    if (!left.length) return;
    left.sort((a, b) => Math.abs(wrap180(a.def.lon - controls.yaw)) - Math.abs(wrap180(b.def.lon - controls.yaw)));
    spotter.target = left[0];
  }
  const p = spotter.target, d = p.def, what = mission.targetLabel.toLowerCase();
  const near = [...mission.landmarks].sort((a, b) => Math.abs(wrap180(a.lon - d.lon)) - Math.abs(wrap180(b.lon - d.lon)))[0];
  const side = wrap180(d.lon - controls.yaw) > 0 ? 'right' : 'left';
  const floor = p.chest ? Math.max(2, Math.floor((p.chest.y - 4) / 3.3) + 2) : 0;
  const ord = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const lvl = d.lat > -3 ? 'above us' : d.lat < -12 ? 'well below us' : 'a bit below us';
  if (want === 1) spotterSay(`One ${what} toward ${near.label}. Keep scanning.`);
  if (want === 2) spotterSay(`${what[0].toUpperCase() + what.slice(1)} to your ${side}, toward ${near.label}${floor ? `, about the ${ord(floor)} floor` : ''}, ${lvl}. I'll mark the bearing.`);
  if (want === 3) spotterSay(`There. ${d.dist ? Math.round(d.dist / 10) * 10 + ' metres' : 'Close'}, ${lvl}. Bearing ${Math.round(((d.lon % 360) + 360) % 360)}. Take the shot.`);
}

// ---------------------------------------------------------------- HUD
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let msgTimer;
function flash(text, kind = '') {
  const m = $('msg'); m.textContent = text; m.className = 'show ' + kind;
  clearTimeout(msgTimer); msgTimer = setTimeout(() => (m.className = ''), 1400);
}
function popScore(text, kind) {
  const p = document.createElement('div'); p.className = 'pop ' + kind; p.textContent = text;
  $('hud').appendChild(p); setTimeout(() => p.remove(), 1200);
}
function renderTally() {
  const down = people.list.filter((p) => p.isTarget && p.state !== 'idle').length;
  $('tally').innerHTML = people.targetsTotal > 30 ? '' : people.list.filter((p) => p.isTarget).map((_, i) => `<i class="${i < down ? 'on' : ''}"></i>`).join('');
  $('left').textContent = `${down} / ${people.targetsTotal}`;
  return down;
}

// ---------------------------------------------------------------- shooting
function fire() {
  if (game.state !== 'playing') return;
  if (debug) return debugPick();
  game.shots++;
  sound.shot();
  snipers?.onPlayerShot();
  const dir = new THREE.Vector3(); aimDir(dir);
  // Ballistics: the dart drops on its way. Range comes from picking the city under the
  // crosshair; the dart's real direction is the aim rotated down by the drop angle.
  let delay = 120;
  if (world.pick) {
    const b = ballistic(rangeFor(dir));
    delay = Math.max(120, b.time * 1000);
    dropDir(dir, b.drop);
    driftDir(dir, b.drift);
  }
  // will this dart reach a counter-sniper, or the last target? Then follow it in slow motion.
  let sn = snipers?.test(dir);
  const lastOne = !sn && people.targetsTotal - renderTally() === 1 && people.shoot(dir)?.person?.isTarget;
  if ((sn || lastOne) && !glasses?.xrActive && !reducedMotion) { startCam(dir, delay / 1000); delay /= cam.slow; }
  const ts0 = performance.now();
  let res = people.shoot(dir);
  perf.shotMs = performance.now() - ts0;
  const lateResolve = !!mission.windows;
  aim.recoil = 1;
  $('scopewrap').classList.remove('kick'); void $('scopewrap').offsetWidth; $('scopewrap').classList.add('kick');
  const t = game.clock;
  // Dart flight time before the effect lands
  setTimeout(() => {
    if (game.state !== 'playing') return;
    sn = snipers?.test(dir);
    if (sn) return sniperHit(sn, dir);
    if (lateResolve) res = people.shoot(dir);
    if (!res) {
      snipers?.nearMiss(dir);
      if (cam.on) flash('Missed. They moved.', 'bad');
      effects.miss(dir.clone().multiplyScalar(480));
      sound.miss();
      game.streak = 0;
      return;
    }
    const p = res.person;
    people.knockDown(p, game.clock);
    if (p.isTarget) {
      game.hits++; game.streak++; game.bestStreak = Math.max(game.bestStreak, game.streak);
      // a target your spotter had to walk you onto is worth a little less
      const helped = spotter.target === p ? spotter.level : 0;
      let pts = Math.round((S.hit + S.streakBonus * (game.streak - 1)) * (1 - 0.15 * helped));
      // two targets within 5 seconds of each other: a double tap
      const dbl = game.clock - game.lastTag < 5; game.lastTag = game.clock;
      if (dbl) { pts += 75; game.doubles++; }
      if (helped || !spotter.target) spotterReset(); else { spotter.quiet = 0; }
      game.score += pts;
      effects.hit(res.point, true); sound.hit();
      popScore(`+${pts}`, 'good');
      const down = renderTally();
      flash(down === people.targetsTotal ? 'All targets asleep' : dbl ? 'Double tap' : game.streak > 1 ? `Tagged ×${game.streak}` : 'Tagged', 'good');
      if (down === people.targetsTotal) { if (cam.on) cam.after = () => endGame(true); else endGame(true); }
    } else {
      game.wrong++; game.streak = 0;
      game.score += S.wrong; game.time = Math.max(0, game.time - S.wrongTimePenalty);
      effects.hit(res.point, false); sound.wrong();
      popScore(`${S.wrong}  −${S.wrongTimePenalty}s`, 'bad');
      flash(`Civilian. Not a ${mission.targetLabel.toLowerCase()}.`, 'bad');
    }
    updateHud(true);
  }, delay);
  void t;
}

// A counter-sniper goes down: the big bonus, and some of your time back
function sniperHit(s, dir) {
  snipers.knockDown(s);
  game.hits++; game.streak++; game.bestStreak = Math.max(game.bestStreak, game.streak);
  const pts = DIFF.sniperBonus + S.streakBonus * (game.streak - 1);
  game.score += pts; game.time += DIFF.sniperTime;
  effects.hit(s.lens.clone(), true); sound.sniperDown();
  popScore(`+${pts}  +${DIFF.sniperTime}s`, 'good');
  const left = snipers.active.length;
  flash(left ? `Sniper down · ${left} left` : 'Rooftops clear', 'good');
  if (!left) spotterSay('That was the last of them. Rooftops are clear.');
  updateHud(true);
}

// Enemy sniper events
const sniperHooks = {
  firstSeen(s) { if (diffKey !== 'hard' && game.state === 'playing') spotterSay(`Movement on the ${s.nest.label.toLowerCase()} roof. Could be a shooter. Watch for a glint.`); },
  spotted(s) { sound.glint(); flash(`Glint! ${s.nest.label} roof`, 'bad'); },
  tick(k) { sound.warn(k); },
  fired(s) {
    const p = DIFF.snipers.penalty;
    game.time = Math.max(0, game.time - p); game.hitsTaken++; game.timeLost += p; game.streak = 0;
    sound.incoming();
    popScore(`−${p}s`, 'bad');
    flash(`Hit from the ${s.nest.label.toLowerCase()}. They're moving.`, 'bad');
    const v = $('hurt'); v.classList.remove('on'); void v.offsetWidth; v.classList.add('on');
    aim.recoil = 1.6; aim.gasp = 1.5; setBreath(false);
    $('scopewrap').classList.remove('kick'); void $('scopewrap').offsetWidth; $('scopewrap').classList.add('kick');
    updateHud(true);
  },
};

// Range for ballistics: the roof under the crosshair if it's a sniper nest, else the photo's range
function rangeFor(dir) { return snipers?.rangeAt(dir) ?? world.pick(dir).dist; }
function driftDir(dir, metres) {
  if (!metres) return;
  const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
  dir.addScaledVector(right, metres / Math.max(1, rangeFor(dir))).normalize();
}

// Dart cam
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function startCam(dir, flight) {
  const { lon, lat } = dirToLonLat(dir);
  Object.assign(cam, { on: true, t: 0, slow: 0.28, flight: flight / 0.28, hold: 1.6, back: 0.45, after: null,
    from: { yaw: controls.yaw, pitch: controls.pitch, fov: controls.fov }, to: { yaw: lon, pitch: lat, fov: Math.max(1.5, Math.min(controls.fov / 2.5, 4)) } });
  controls.enabled = false; setBreath(false);
  $('cine').classList.add('on'); $('impact').style.visibility = 'hidden';
  sound.whoosh(cam.flight);
}
function updateCam(dt) {
  cam.t += dt;
  const f = cam.flight, h = cam.hold, e = (k) => k * k * (3 - 2 * k);
  let k, fov;
  if (cam.t < f) { k = e(Math.min(1, cam.t / f)); fov = cam.from.fov * Math.pow(cam.to.fov / cam.from.fov, k); }
  else if (cam.t < f + h) { k = 1; fov = cam.to.fov; cam.slow = 0.35; }
  else { k = 1 - e(Math.min(1, (cam.t - f - h) / cam.back)); fov = cam.from.fov * Math.pow(cam.to.fov / cam.from.fov, k); cam.slow = 1; }
  controls.yaw = cam.from.yaw + wrap180(cam.to.yaw - cam.from.yaw) * k;
  controls.pitch = cam.from.pitch + (cam.to.pitch - cam.from.pitch) * k;
  controls.fov = controls.fovTarget = fov;
  // the dart: a bright speck shrinking into the distance at the centre of the scope
  const d = $('dart'), fk = Math.min(1, cam.t / f);
  d.style.opacity = cam.t < f ? 1 - fk * 0.6 : 0;
  d.style.transform = `translate(-50%,-50%) scale(${1.4 - fk * 1.2})`;
  if (cam.t >= f + h + cam.back) {
    Object.assign(cam, { on: false, slow: 1 });
    controls.yaw = cam.from.yaw; controls.pitch = cam.from.pitch; controls.fov = controls.fovTarget = cam.from.fov;
    $('cine').classList.remove('on'); d.style.opacity = 0; $('impact').style.visibility = '';
    if (game.state === 'playing') controls.enabled = true;
    cam.after?.();
  }
}

// Enemy scope on you: a red marker on the scope rim pointing at them, when they're off-centre
const threatV = new THREE.Vector3();
function updateThreat() {
  const th = game.state === 'playing' ? snipers?.threat : null, el = $('threat');
  if (!th) { el.style.opacity = 0; return; }
  threatV.copy(th.nest.dir).applyMatrix4(camera.matrixWorldInverse);   // camera space
  const r = +scope.dataset.r || Math.min(innerWidth, innerHeight) * 0.45;
  let x = threatV.x, y = threatV.y;
  const onScreen = threatV.z < 0 && Math.abs(x / -threatV.z) < Math.tan(camera.fov * Math.PI / 360) * camera.aspect * 0.9 && Math.abs(y / -threatV.z) < Math.tan(camera.fov * Math.PI / 360) * 0.9;
  if (onScreen) { el.style.opacity = 0; return; }
  const a = Math.atan2(-y, x), k = th.t / th.dur;
  el.style.opacity = 0.55 + 0.45 * Math.abs(Math.sin(performance.now() / (160 - 100 * k)));
  el.style.transform = `translate(${innerWidth / 2 + Math.cos(a) * (r - 18)}px, ${innerHeight / 2 + Math.sin(a) * (r - 18)}px) translate(-50%,-50%) rotate(${a}rad)`;
}

function setBreath(on) {
  if (on && aim.gasp <= 0 && aim.breath > 0.1 && !aim.holding) { aim.holding = true; sound.breath(true); }
  if (!on && aim.holding) { aim.holding = false; sound.breath(false); }
  $('breathbtn').classList.toggle('on', aim.holding);
}

const DART = { speed: mission.dartSpeed ?? 240, g: 9.81 };
function ballistic(dist) {
  const d = Math.min(Math.max(dist || 0, 1), 400), time = d / DART.speed;
  // wind drift: a light dart picks up a good share of the crosswind over its flight
  return { dist: d, time, drop: Math.atan2(0.5 * DART.g * time * time, d) / (Math.PI / 180), drift: wind.speed * wind.dir * time * 0.6 };   // degrees, metres
}
function dropDir(dir, deg) {
  const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
  dir.applyAxisAngle(right, -deg * Math.PI / 180);
}
let rangeT = 0;
function updateRange(dt) {
  if (!world.pick || game.state !== 'playing') return;
  rangeT -= dt; if (rangeT > 0) return; rangeT = 0.1;
  const dir = new THREE.Vector3(); aimDir(dir);
  const nest = snipers?.rangeAt(dir), r = nest ? { dist: nest, kind: 1 } : world.pick(dir), b = ballistic(r.dist);
  const far = r.kind === 0 || r.dist > 1500;
  const w = DIFF.wind ? ` · wind ${wind.speed.toFixed(1)} m/s ${wind.dir > 0 ? '→' : '←'}` : '';
  $('range').textContent = (far ? 'Range: —' : `Range ${Math.round(r.dist)} m · drop ${(0.5 * DART.g * b.time * b.time).toFixed(2)} m`) + w;
  const px = (b.drop / controls.fov) * innerHeight, dx = (Math.atan2(b.drift, b.dist) * 180 / Math.PI / controls.fov) * innerHeight;
  $('impact').style.transform = far ? 'translate(-50%, -9999px)' : `translate(calc(-50% + ${dx}px), ${px}px)`;
}

// 60° of view = 1×. Past the photo the numbers get silly, so they get suffixes.
function magText() {
  const m = 60 / controls.fov;
  if (m < 100) return `${m.toFixed(1)}×`;
  if (m < 1e4) return `${Math.round(m).toLocaleString()}×`;
  const u = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'k']].find(([v]) => m >= v);
  return `${(m / u[0]).toPrecision(3)} ${u[1]}×`.replace(' k×', 'k×');
}
let lastHud = '';
function updateHud(force) {
  const key = `${Math.ceil(game.time)}|${game.score}|${magText()}`;
  if (!force && key === lastHud) return;
  lastHud = key;
  $('timer').textContent = fmt(Math.ceil(game.time));
  $('timer').classList.toggle('low', game.time <= 60);
  $('score').textContent = game.score;
  $('mag').textContent = magText();
  $('zoomknob').style.bottom = `${controls.zoom01 * 100}%`;
}

// ---------------------------------------------------------------- debug: read u,v under crosshair
let markA = null;
function debugPick() {
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  const { lon, lat } = dirToLonLat(dir), { u, v } = lonLatToUv(lon, lat);
  if (!isPhoto) {
    const s = `{ u: ${u.toFixed(5)}, v: ${v.toFixed(5)} }`;
    console.log('[pick]', s); navigator.clipboard?.writeText(s).catch(() => {}); flash(`Copied ${s}`);
    return;
  }
  // Photo maps: two shots mark a person. First the top-left of their head, then the
  // bottom-right corner where the window sill cuts them off.
  if (!markA) { markA = { u, v }; flash('Corner 1 set. Now the bottom-right at the sill.'); return; }
  const r = (n) => +n.toFixed(5);
  const s = `{ u0: ${r(Math.min(markA.u, u))}, v0: ${r(Math.min(markA.v, v))}, u1: ${r(Math.max(markA.u, u))}, v1: ${r(Math.max(markA.v, v))}, jacket: 'red' },`;
  markA = null;
  console.log('[person]', s); navigator.clipboard?.writeText(s).catch(() => {}); flash('Person copied to clipboard');
}
// F: show where the formula layer is drawing (cyan). M: switch it off to see the photo alone. G: hide the search grid.
addEventListener('keydown', (e) => {
  if (e.code === 'KeyF' && formula) { formula.debug = !formula.debug; flash(formula.debug ? 'Formula pixels shown in cyan' : 'Formula tint off'); }
  if (e.code === 'KeyM' && formula) { formula.enabled = !formula.enabled; flash(formula.enabled ? 'Formula layer ON' : 'Photo only: formula layer OFF'); }
  if (e.code === 'KeyG' && grid) { grid.hidden = !grid.hidden; flash(grid.hidden ? 'Search grid hidden' : 'Search grid shown'); }
});
addEventListener('keydown', (e) => { if (e.code === 'Backquote') { debug = !debug; $('debug').hidden = !debug; } });

// ---------------------------------------------------------------- maths readout
// One small panel: when the photo has run out and formulas are drawing, and what the grid knows.
let mathKey = '';
function updateMathHud() {
  const el = $('mathhud'); if (!el) return;
  const rows = [];
  if (formula?.enabled && (formula.k > 0.01 || (formula.spiralOn && controls.fov < 3))) {
    const pct = Math.round(formula.k * 100);
    rows.push(`<b class="f">∑ FORMULA ${formula.k > 0.01 ? pct + '%' : ''}</b> photo out of pixels ×${nativeRatio.toFixed(1)} · ${formula.count} window${formula.count === 1 ? '' : 's'} evaluated${formula.spiralOn ? ' · spiral' : ''}`);
  } else if (formula && !formula.enabled) rows.push('<b>PHOTO ONLY</b> formula layer off (M)');
  if (grid?.on && !grid.hidden) {
    const st = grid.stats();
    rows.push(`<b class="g">GRID L${st.level}</b> ${st.hotCells} hot · ${Math.round(st.ruledOut * 100)}% ruled out · sweep ${fmt(Math.max(0, grid.nextIn))}`);
  }
  if (people && (SWARM || location.hash.includes('perf'))) {
    const meshes = people.list.reduce((n, p) => n + p.meshes.length, 0), sheets = new Set(people.list.map((p) => p.sprite?.tex).filter(Boolean)).size;
    const how = SWARM === 'points' || !meshes ? '1 mesh, 0 sprite sheets (formula)' : `${meshes.toLocaleString()} meshes, ${sheets} sprite sheets`;
    rows.push(`<b class="f">PERF</b> ${perf.fps.toFixed(0)} fps · ${perf.ms.toFixed(1)} ms/frame · ${perf.calls} draw calls · ${people.list.length} people (${people.targetsTotal} targets) as ${how} · last hit test ${perf.shotMs.toFixed(2)} ms${people.lastCandidates != null ? ` (${people.lastCandidates} checked)` : ''}`);
  }
  const k = rows.join('<br>');
  if (k !== mathKey) { el.innerHTML = k; mathKey = k; }
}

// ---------------------------------------------------------------- game flow
function startGame() {
  sound.city = is3D || isPhoto;
  sound.ambience = mission.ambience;
  sound.start();
  if (intro.mode === 'planet') {
    // dive from the tiny planet into the scope; the game starts when we land
    intro.spin = controls.yaw - mission.start.lon; intro.mode = 'dive'; game.state = 'diving'; intro.t0 = performance.now();
    Object.assign(controls, { yaw: mission.start.lon, pitch: mission.start.lat, fov: mission.start.fov, fovTarget: mission.start.fov });
    controls.vel.x = 0;
    $('brief').hidden = true;
    return;
  }
  $('brief').hidden = true; $('end').hidden = true; $('hud').hidden = false;
  if (game.state === 'ended') resetGame();
  game.state = 'playing';
  controls.enabled = true;
  renderTally(); updateHud(true);
  flash(`Find every ${mission.targetLabel.toLowerCase()}`);
  if (snipers && !game.warned) { game.warned = true; setTimeout(() => game.state === 'playing' && spotterSay(`Careful. ${snipers.list.length === 1 ? 'A shooter is' : `${['', 'One', 'Two', 'Three'][snipers.list.length]} shooters are`} working these rooftops. If you see a glint, they've seen you.`), 4000); }
}
function resetGame() {
  spotterReset();
  grid?.reset(); if (formula) formula.spiralSeen = game.spiralBonus = false;
  Object.assign(game, { time: mission.timeLimit, elapsed: 0, score: 0, shots: 0, hits: 0, wrong: 0, streak: 0, bestStreak: 0, lastTag: -99, doubles: 0, hitsTaken: 0, timeLost: 0, warned: false });
  people.reset();
  snipers?.reset(); newWind();
  Object.assign(controls, { yaw: mission.start.lon, pitch: mission.start.lat, fov: mission.start.fov, fovTarget: mission.start.fov });
  sound.setTension(0);
}
function endGame(won) {
  if (game.state !== 'playing') return;
  game.state = 'ending';
  controls.enabled = false; setBreath(false);
  const bonus = won ? Math.floor(game.time) * S.timeBonusPerSec : 0;
  game.score += bonus;
  setTimeout(() => {
    game.state = 'ended';
    sound.end(won);
    const acc = game.shots ? Math.round((game.hits / game.shots) * 100) : 0;
    const n = people.list.filter((p) => p.isTarget && p.state !== 'idle').length, all = people.targetsTotal;
    const rank = n === all && game.wrong === 0 ? 'Silent Night' : n >= all * 0.8 ? 'Krampus’s favourite' : n >= all * 0.5 ? 'Elf on the shelf' : 'Lump of coal';
    const bestKey = 'hs-best-' + mission.id + (diffKey === 'normal' ? '' : '-' + diffKey);
    let best = 0; try { best = +localStorage.getItem(bestKey) || 0; if (game.score > best) localStorage.setItem(bestKey, game.score); } catch {}
    $('endtitle').textContent = won ? 'Midnight. The street is quiet.' : 'The clock strikes twelve.';
    $('rank').textContent = rank;
    $('stats').innerHTML = [
      ['Asleep', `${n} / ${all}`], ['Score', game.score], ['Accuracy', `${acc}%`], ['Civilians hit', game.wrong],
      ['Best streak', game.bestStreak], ['Double taps', game.doubles],
      ...(snipers ? [['Snipers down', `${snipers.downCount} / ${snipers.list.length}`], ['Times hit', game.hitsTaken ? `${game.hitsTaken} (−${game.timeLost}s)` : '0']] : []),
      ['Time bonus', bonus ? `+${bonus}` : '–'], ['Difficulty', DIFF.label], ['Personal best', Math.max(best, game.score)],
    ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
    $('hud').hidden = true; $('end').hidden = false;
  }, won ? 1600 : 600);
}
function setPaused(p) {
  if (p && game.state !== 'playing') return;
  if (!p && game.state !== 'paused') return;
  game.state = p ? 'paused' : 'playing';
  controls.enabled = !p;
  sound.pause(p);
  $('pause').hidden = !p;
}
addEventListener('keydown', (e) => { if (e.code === 'Escape' || e.code === 'KeyP') setPaused(game.state === 'playing'); });
document.addEventListener('visibilitychange', () => { if (document.hidden && !glasses?.xrActive) setPaused(true); });

// ---------------------------------------------------------------- touch UI
$('firebtn').addEventListener('pointerdown', (e) => { e.preventDefault(); fire(); });
const bb = $('breathbtn');
bb.addEventListener('pointerdown', (e) => { e.preventDefault(); bb.setPointerCapture(e.pointerId); setBreath(true); });
bb.addEventListener('pointerup', () => setBreath(false));
bb.addEventListener('pointercancel', () => setBreath(false));
const zb = $('zoombar');
const zoomFrom = (e) => { const r = zb.getBoundingClientRect(); controls.zoom01 = 1 - (e.clientY - r.top) / r.height; };
zb.addEventListener('pointerdown', (e) => { e.preventDefault(); zb.setPointerCapture(e.pointerId); zoomFrom(e); });
zb.addEventListener('pointermove', (e) => { if (zb.hasPointerCapture(e.pointerId)) zoomFrom(e); });
$('pausebtn').addEventListener('click', () => setPaused(true));
$('resume').addEventListener('click', () => setPaused(false));
$('start').addEventListener('click', startGame);
$('again').addEventListener('click', startGame);
$('mute').addEventListener('click', () => { const m = $('mute').classList.toggle('off'); sound.setMuted(m); });
controls.onFire = fire;
controls.onBreath = setBreath;
let lastTick = 0;
controls.onZoomStep = () => { const n = performance.now(); if (n - lastTick > 60) { sound.tick(); lastTick = n; } };

function resize() {
  if (renderer.xr.isPresenting) return;
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  drawScope();
  const db = renderer.getDrawingBufferSize(new THREE.Vector2());
  optics.setSize(db.x, db.y, +scope.dataset.r * renderer.getPixelRatio());
}
addEventListener('resize', resize);

// ---------------------------------------------------------------- loop
const dbTmp = new THREE.Vector2();
const tmp = new THREE.Vector3(), aimTmp = new THREE.Vector3();
let last = performance.now(), focusT = 0, nativeRatio = 0;
function frame(now) {
  const raw = (now - last) / 1000;
  const rdt = Math.min(0.05, raw); last = now;
  perf.ms += (raw * 1000 - perf.ms) * 0.05; perf.fps = 1000 / Math.max(1, perf.ms);
  perf.calls = renderer.info.render.calls; renderer.info.reset();
  if (cam.on) updateCam(rdt);
  const dt = rdt * cam.slow;           // slow motion while the dart cam runs
  const playing = game.state === 'playing';
  if (game.state !== 'paused') game.clock += dt;
  glasses?.update(dt);
  controls.update(dt);

  if (playing) {
    spotterUpdate(dt);
    if (!cam.on) { game.time -= dt; game.elapsed += dt; }      // the clock stops while you watch the dart fly
    wind.t += dt; wind.speed = wind.base * (0.75 + 0.25 * Math.sin(wind.t * 0.7) + 0.15 * Math.sin(wind.t * 2.3));
    sound.setTension(game.time < 60 ? 1 - game.time / 60 : 0);
    if (game.time <= 0) { game.time = 0; endGame(false); }
  }

  // Breathing and scope sway: constant in angle, so it matters most at high zoom
  if (aim.holding) { aim.breath -= dt / 4; if (aim.breath <= 0) { aim.breath = 0; aim.gasp = 2; setBreath(false); flash('Out of breath', 'bad'); } }
  else aim.breath = Math.min(1, aim.breath + dt * 0.3);
  aim.gasp = Math.max(0, aim.gasp - dt);
    const amp = (GLASSES ? 0.04 : 0.09) * (aim.holding ? 0.1 : aim.gasp > 0 ? 3 : 1);
  const t = game.clock;
  const tx = amp * (Math.sin(t * 0.9) + 0.45 * Math.sin(t * 2.3 + 1.7));
  const ty = amp * (0.8 * Math.sin(t * 1.25 + 1) + 0.35 * Math.sin(t * 3.1));
  aim.swayX += (tx - aim.swayX) * Math.min(1, dt * 6);
  aim.swayY += (ty - aim.swayY) * Math.min(1, dt * 6);
  aim.recoil = Math.max(0, aim.recoil - dt * 3.5);
  const kick = aim.recoil * aim.recoil * Math.min(1.2, controls.fov * 0.05);
  $('breathfill').style.transform = `scaleX(${aim.breath})`;

  // Photo maps: the zoom limit follows how much real detail the image has where you aim
  if (isPhoto && world.sources) {
    const ppd = world.ppdAt(((controls.yaw % 360) + 360) % 360 / 360, controls.pitch / 180 + 0.5);
    let want = THREE.MathUtils.clamp(viewPx() / (ppd * (mission.world.maxUpscale ?? 4)), 1, 20);
    nativeRatio = (viewPx() / controls.fov) / ppd;          // screen pixels per photo pixel, where you aim
    // where there is a window to evaluate, the formula layer lets the zoom go on past the photo
    if (formula && !glasses?.xrActive) want = formula.zoomLimit(lonLatToDir(controls.yaw, controls.pitch, aimTmp), want);
    controls.minFov = Math.exp(THREE.MathUtils.lerp(Math.log(controls.minFov), Math.log(want), Math.min(1, dt * 4)));
    if (controls.fovTarget < controls.minFov) controls.fovTarget = controls.minFov;
  }
  if (glasses?.xrActive) glasses.xrFrame(dt);     // head pose -> scope camera + controls.yaw/pitch
  else {
    camera.fov = controls.fov;
    camera.updateProjectionMatrix();
    // below 1° of view (only reachable where the formula layer takes over) sway shrinks with the view, or deep zoom would be unwatchable
    const ss = Math.min(1, controls.fov);
    camera.lookAt(lonLatToDir(controls.yaw + aim.swayX * ss, controls.pitch + (aim.swayY + kick) * ss, tmp));
  }

  focusT -= dt;
  if (focusT <= 0) { focusT = 0.12; world.updateFocus(controls.yaw, controls.pitch, controls.fov, camera.aspect, innerHeight * renderer.getPixelRatio()); }

  world.screenPPD = viewPx() / controls.fov;
  if (formula) {
    const db = renderer.getDrawingBufferSize(dbTmp);
    formula.update({ camera, Hpx: db.y, Wpx: db.x, fov: controls.fov, aim: camera.getWorldDirection(aimTmp), nativeRatio, time: game.clock, xr: glasses?.xrActive || !!intro.mode });
    if (formula.spiralSeen && !game.spiralBonus && playing) {
      game.spiralBonus = true; game.score += 100; popScore('+100', 'good');
      flash('The Spiral Window: it never runs out', 'good'); updateHud(true);
    }
  }
  grid?.update(game.state === 'paused' ? 0 : dt, { elapsed: game.elapsed, timeLimit: mission.timeLimit, playing, aimLon: controls.yaw, aimLat: controls.pitch,
    fov: controls.fov, viewPx: viewPx(), scopeFrac: (+scope.dataset.r || innerHeight * 0.45) / (innerHeight / 2) });
  updateMathHud();
  updateRange(dt);
  if (people) people.update(game.clock, game.state === 'paused' ? 0 : dt);
  snipers?.update(game.state === 'paused' ? 0 : dt, { playing, fovDeg: controls.fov, viewPx: viewPx() });
  updateThreat();
  world.update?.(game.clock);
  effects.update(game.state === 'paused' ? 0 : dt, controls.fov);
  if (intro.mode) {
    // hold on the spinning planet for a moment, then dive into the scope
    const el = intro.mode === 'dive' ? now - intro.t0 : 0;
    const k = intro.mode === 'dive' ? Math.min(1, Math.max(0, (el - 1500) / intro.dur)) : 0;
    const spin = intro.mode === 'dive' ? intro.spin - 25 * Math.min(el, 1500 + intro.dur) / 1000 : 0;
    const axis = mission.world.planetAxis ?? (isPhoto ? 'forward' : 'down');
    if (glasses?.xrActive) {
      // In XR the dive plays inside the scope, in the dark, then the city fades in around you
      glasses.renderIntro(k, (rt) => planet.render(k, controls.yaw, controls.pitch, controls.fov, 1, spin, 1, axis, rt));
      renderer.render(scene, camera);
    } else planet.render(k, controls.yaw, controls.pitch, controls.fov, camera.aspect, spin, 1, axis);
    scope.style.opacity = intro.mode === 'dive' ? Math.max(0, (k - 0.75) / 0.25) : 0;
    if (k >= 1) { intro.mode = null; scope.style.opacity = 1; startGame(); }
  } else if (optics.enabled && !renderer.xr.isPresenting) {
    optics.update(game.state === 'paused' ? 0 : dt, game.clock, controls, aim.recoil);
    optics.render(scene, camera);
  } else renderer.render(scene, camera);

  if (playing || game.state === 'ending') { updateHud(); drawCompass(controls.yaw); }
  if (debug) {
    const d = new THREE.Vector3(); aimDir(d);
    const { lon, lat } = dirToLonLat(d), { u, v } = lonLatToUv(lon, lat);
    $('debug').textContent = `lon ${lon.toFixed(2)}  lat ${lat.toFixed(2)}  u ${u.toFixed(5)}  v ${v.toFixed(5)}  fov ${controls.fov.toFixed(2)}  (fire = copy u,v)`;
  }
}

// ---------------------------------------------------------------- boot
(async function boot() {
  resize();
  Object.assign(controls, { yaw: mission.start.lon, pitch: mission.start.lat, fov: mission.start.fov, fovTarget: mission.start.fov });
  renderer.setAnimationLoop(frame);   // rAF on a page, the XR frame loop in a headset
  if (GLASSES) {
    const { Glasses } = await import('./glasses.js');
    glasses = new Glasses({ renderer, scene, camera, controls, aim, game,
      hooks: { fire, setBreath, startGame, setPaused, flash, resize, startLon: mission.start.lon } });
  }
  await world.load((k) => ($('loadbar').style.transform = `scaleX(${k})`));
  if (isPhoto) world.rangeHints = mission.people;
  if (mission.windows) {
    if (typeof mission.windows === 'string') mission.windows = await (await fetch(mission.windows)).json();
    const base = mission.sprites.replace(/[^/]*$/, '');
    // a fresh cast every game: only the people this mission places are downloaded
    const all = await (await fetch(mission.sprites)).json(), pick = (a, n) => a.sort(() => Math.random() - 0.5).slice(0, n);
    mission.seed = Math.floor(Math.random() * 1e9);  // and where everyone is
    if (SWARM === 'points') {
      // no sprites at all: the rule picks the attribute, the people are bits
      applyRule(mission, ruleCatalogue(RULES, mission.crowd.targets));
      const crowd = mission.crowd; mission.crowd = { targets: 0, decoys: 0 };
      const wp = new WindowPeople(scene, mission, world, []);
      mission.crowd = crowd;
      const rnd = Math.random;
      people = new PointPeople(scene, mission, world, wp, makePopulation(mission.rule, crowd.targets, crowd.decoys, rnd).sort(() => rnd() - 0.5), rnd);
    } else {
      const want = mission.crowd.targets; if (SWARM) mission.crowd.targets = 12;   // the 100 sprite sheets hold ~20 of each kind; they repeat
      applyRule(mission, all);                       // what to find this game
      mission.crowd.targets = want;
      const isT = mission.isTarget;
      const cast = [...pick(all.filter(isT), mission.crowd.targets), ...pick(all.filter((s) => !isT(s)), mission.crowd.decoys)];
      const sprites = await loadSprites(base, cast);
      people = new WindowPeople(scene, mission, world, sprites);
    }
  } else people = isPhoto ? new PhotoPeople(scene, mission, world) : is3D ? new City3DPeople(scene, mission, world) : new People(scene, mission);
  if (is3D) await world.bake();
  if (mission.windows && isPhoto) {
    formula = new FormulaLayer(scene, world, people);
    if (formula.spiral) mission.landmarks.push({ lon: formula.spiralLonLat.lon, label: 'Spiral' });
    grid = new SearchGrid(scene, people, { hooks: { onSweep(g, first) {
      if (game.state !== 'playing') return;
      const st = g.stats();
      if (first) spotterSay('Search grid is up. Dark cells have no windows, so nobody to find there. Each sweep tightens it.');
      else spotterSay(`Sweep in. ${st.hotCells} cell${st.hotCells === 1 ? '' : 's'} still hot, ${Math.round(st.ruledOut * 100)}% of the windows ruled out. Readings are noisy.`);
    } } });
  }
  if (mission.nests && !location.hash.includes('nosnipers')) snipers = new CounterSnipers(scene, mission.nests, DIFF.snipers, sniperHooks);
  newWind();
  window.__snipers = snipers;
  $('mtitle').textContent = mission.title;
  $('mbrief').textContent = mission.brief;
  $('mtarget').textContent = mission.targetLabel;
  if (mission.targetColour) {
    for (const el of document.querySelectorAll('.swatch, #targetchip i')) { el.style.background = mission.targetColour; el.style.boxShadow = `0 0 10px ${mission.targetColour}`; }
    document.querySelector('#targetchip span').textContent = `Target: ${mission.targetLabel.toLowerCase()}`;
  }
  if (mission.tip) $('mtip').textContent = GLASSES ? mission.tip.replace(/\s*Hold Shift to steady\.?/, '') : mission.tip;
  // the maths, on the briefing card: what to press, and the density test
  if (formula && !GLASSES) {
    const m = document.createElement('p'); m.className = 'small'; m.id = 'mathtip';
    m.innerHTML = SWARM ? 'Every person here is a point and a few bits, drawn by formula. <a href="#" id="swarmlink">Back to the normal mission</a>'
      : '<b>Maths:</b> F shows where formulas take over from the photo · M photo only · G hides the grid · <a href="#" id="swarmlink">Density test: 600 people</a>';
    $('mtip').after(m);
    $('swarmlink').addEventListener('click', (e) => { e.preventDefault(); location.hash = SWARM ? '' : 'swarm'; location.reload(); });
  }
  $('mtime').textContent = fmt(mission.timeLimit);
  const showBest = () => { try { const b = localStorage.getItem('hs-best-' + mission.id + (diffKey === 'normal' ? '' : '-' + diffKey)); $('mbest').textContent = b ? `Personal best (${DIFF.label}): ${b}` : ''; } catch {} };
  showBest();
  // difficulty picker, on the briefing card just above Start
  {
    const row = document.createElement('div'); row.id = 'diff';
    row.innerHTML = '<span>Difficulty</span>' + Object.entries(DIFFS).map(([k, d]) => `<button data-k="${k}" class="${k === diffKey ? 'on' : ''}">${d.label}</button>`).join('') + '<small id="diffnote"></small>';
    $('start').before(row);
    const note = () => {
      const d = DIFF, n = d.snipers.count;
      $('diffnote').textContent = `${n} rooftop snipers · a hit costs ${d.snipers.penalty}s · ${d.wind ? (d.wind > 4 ? 'strong, gusty wind' : 'light wind') : 'no wind'}`;
    };
    note();
    row.addEventListener('click', (e) => {
      const k = e.target.dataset?.k; if (!k) return;
      diffKey = k; DIFF = DIFFS[k]; try { localStorage.setItem('ww-diff', k); } catch {}
      row.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === k));
      if (snipers) { snipers.cfg = DIFF.snipers; snipers.reset(); }
      newWind(); note(); showBest();
    });
  }
  $('debug').hidden = !debug;
  game.state = 'briefing';
  window.__hs = { controls, people, game, mission, world, aim, spotter, glasses, camera, snipers, formula, grid }; // handy in the console
  // the opening shot: the whole city as a tiny planet (stereographic projection of the sphere)
  if (!location.hash.includes('noplanet')) {
    await new Promise((r) => setTimeout(r, 50));
    planet.capture();
    // the 3D city can be traced from anywhere: open from 330 m above (above the tallest towers) the avenue, like a drone
    if (is3D) {
      const W = matchMedia('(pointer: coarse)').matches || location.hash.includes('lowres') ? 2048 : 4096;
      const rt = await world.renderPanorama(W, { eye: new THREE.Vector3(0, 330, 45), mipmaps: true, fog: 0.0008 });
      planet.setPano(rt.texture, W);
    }
    intro.mode = 'planet'; scope.style.opacity = 0;
  }
  $('loading').hidden = true; $('brief').hidden = false;
  // slow drift behind the briefing card
  controls.vel.x = 0;
  const drift = () => { if (game.state === 'briefing') { controls.yaw += 0.02; requestAnimationFrame(drift); } };
  drift();
})();
