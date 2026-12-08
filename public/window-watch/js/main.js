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

// glasses.html (or #glasses): head-tracked look + gesture fire, WebXR when available
const GLASSES = document.body.classList.contains('glasses') || location.hash.includes('glasses');
if (GLASSES) document.body.classList.add('glasses');
let glasses = null;

// Pick the mission from the page hash (#photo, #debug can be combined as #photo-debug)
const MISSIONS = { jhb: '../missions/jhb.js', layers: '../missions/layers-test.js', photo: '../missions/photo-test.js', xmas: '../missions/mission01.js', street3d: '../missions/street.js' };
const key = Object.keys(MISSIONS).find((k) => location.hash.includes(k));
const mission = (await import(key ? MISSIONS[key] : '../missions/jhb.js')).default;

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
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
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
const game = { state: 'loading', time: mission.timeLimit, score: 0, shots: 0, hits: 0, wrong: 0, streak: 0, bestStreak: 0, clock: 0, endAt: 0 };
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
  const T = 55 - 30 * late;                               // seconds of silence before the first hint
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
  $('tally').innerHTML = people.list.filter((p) => p.isTarget).map((_, i) => `<i class="${i < down ? 'on' : ''}"></i>`).join('');
  $('left').textContent = `${down} / ${people.targetsTotal}`;
  return down;
}

// ---------------------------------------------------------------- shooting
function fire() {
  if (game.state !== 'playing') return;
  if (debug) return debugPick();
  game.shots++;
  sound.shot();
  const dir = new THREE.Vector3(); aimDir(dir);
  // Ballistics: the dart drops on its way. Range comes from picking the city under the
  // crosshair; the dart's real direction is the aim rotated down by the drop angle.
  let delay = 120;
  if (world.pick) {
    const b = ballistic(world.pick(dir).dist);
    delay = Math.max(120, b.time * 1000);
    dropDir(dir, b.drop);
  }
  let res = people.shoot(dir);
  const lateResolve = !!mission.windows;
  aim.recoil = 1;
  $('scopewrap').classList.remove('kick'); void $('scopewrap').offsetWidth; $('scopewrap').classList.add('kick');
  const t = game.clock;
  // Dart flight time before the effect lands
  setTimeout(() => {
    if (lateResolve) res = people.shoot(dir);
    if (!res) {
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
      const pts = Math.round((S.hit + S.streakBonus * (game.streak - 1)) * (1 - 0.15 * helped));
      if (helped || !spotter.target) spotterReset(); else { spotter.quiet = 0; }
      game.score += pts;
      effects.hit(res.point, true); sound.hit();
      popScore(`+${pts}`, 'good');
      const down = renderTally();
      flash(down === people.targetsTotal ? 'All targets asleep' : game.streak > 1 ? `Tagged ×${game.streak}` : 'Tagged', 'good');
      if (down === people.targetsTotal) endGame(true);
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

function setBreath(on) {
  if (on && aim.gasp <= 0 && aim.breath > 0.1 && !aim.holding) { aim.holding = true; sound.breath(true); }
  if (!on && aim.holding) { aim.holding = false; sound.breath(false); }
  $('breathbtn').classList.toggle('on', aim.holding);
}

const DART = { speed: mission.dartSpeed ?? 240, g: 9.81 };
function ballistic(dist) {
  const d = Math.min(Math.max(dist || 0, 1), 400), time = d / DART.speed;
  return { dist: d, time, drop: Math.atan2(0.5 * DART.g * time * time, d) / (Math.PI / 180) };   // degrees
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
  const r = world.pick(dir), b = ballistic(r.dist);
  const far = r.kind === 0 || r.dist > 1500;
  $('range').textContent = far ? 'Range: —' : `Range ${Math.round(r.dist)} m · drop ${(0.5 * DART.g * b.time * b.time).toFixed(2)} m`;
  const px = (b.drop / controls.fov) * innerHeight;
  $('impact').style.transform = `translate(-50%, ${far ? -9999 : px}px)`;
}

let lastHud = '';
function updateHud(force) {
  const key = `${Math.ceil(game.time)}|${game.score}|${(60 / controls.fov).toFixed(1)}`;
  if (!force && key === lastHud) return;
  lastHud = key;
  $('timer').textContent = fmt(Math.ceil(game.time));
  $('timer').classList.toggle('low', game.time <= 60);
  $('score').textContent = game.score;
  $('mag').textContent = `${(60 / controls.fov).toFixed(1)}×`;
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
addEventListener('keydown', (e) => { if (e.code === 'Backquote') { debug = !debug; $('debug').hidden = !debug; } });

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
}
function resetGame() {
  spotterReset();
  Object.assign(game, { time: mission.timeLimit, score: 0, shots: 0, hits: 0, wrong: 0, streak: 0, bestStreak: 0 });
  people.reset();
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
    const n = game.hits, all = people.targetsTotal;
    const rank = n === all && game.wrong === 0 ? 'Silent Night' : n >= all * 0.8 ? 'Krampus’s favourite' : n >= all * 0.5 ? 'Elf on the shelf' : 'Lump of coal';
    let best = 0; try { best = +localStorage.getItem('hs-best-' + mission.id) || 0; if (game.score > best) localStorage.setItem('hs-best-' + mission.id, game.score); } catch {}
    $('endtitle').textContent = won ? 'Midnight. The street is quiet.' : 'The clock strikes twelve.';
    $('rank').textContent = rank;
    $('stats').innerHTML = [
      ['Asleep', `${n} / ${all}`], ['Score', game.score], ['Accuracy', `${acc}%`], ['Civilians hit', game.wrong],
      ['Best streak', game.bestStreak], ['Time bonus', bonus ? `+${bonus}` : '–'], ['Personal best', Math.max(best, game.score)],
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
const tmp = new THREE.Vector3();
let last = performance.now(), focusT = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const playing = game.state === 'playing';
  if (game.state !== 'paused') game.clock += dt;
  glasses?.update(dt);
  controls.update(dt);

  if (playing) {
    spotterUpdate(dt);
    game.time -= dt;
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
    const want = THREE.MathUtils.clamp(viewPx() / (ppd * (mission.world.maxUpscale ?? 4)), 1, 20);
    controls.minFov += (want - controls.minFov) * Math.min(1, dt * 4);
    if (controls.fovTarget < controls.minFov) controls.fovTarget = controls.minFov;
  }
  if (glasses?.xrActive) glasses.xrFrame(dt);     // head pose -> scope camera + controls.yaw/pitch
  else {
    camera.fov = controls.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(lonLatToDir(controls.yaw + aim.swayX, controls.pitch + aim.swayY + kick, tmp));
  }

  focusT -= dt;
  if (focusT <= 0) { focusT = 0.12; world.updateFocus(controls.yaw, controls.pitch, controls.fov, camera.aspect, innerHeight * renderer.getPixelRatio()); }

  world.screenPPD = viewPx() / controls.fov;
  updateRange(dt);
  if (people) people.update(game.clock, game.state === 'paused' ? 0 : dt);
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
    applyRule(mission, all);                       // what to find this game
    mission.seed = Math.floor(Math.random() * 1e9);  // and where everyone is
    const isT = mission.isTarget;
    const cast = [...pick(all.filter(isT), mission.crowd.targets), ...pick(all.filter((s) => !isT(s)), mission.crowd.decoys)];
    const sprites = await loadSprites(base, cast);
    people = new WindowPeople(scene, mission, world, sprites);
  } else people = isPhoto ? new PhotoPeople(scene, mission, world) : is3D ? new City3DPeople(scene, mission, world) : new People(scene, mission);
  if (is3D) await world.bake();
  $('mtitle').textContent = mission.title;
  $('mbrief').textContent = mission.brief;
  $('mtarget').textContent = mission.targetLabel;
  if (mission.targetColour) {
    for (const el of document.querySelectorAll('.swatch, #targetchip i')) { el.style.background = mission.targetColour; el.style.boxShadow = `0 0 10px ${mission.targetColour}`; }
    document.querySelector('#targetchip span').textContent = `Target: ${mission.targetLabel.toLowerCase()}`;
  }
  if (mission.tip) $('mtip').textContent = GLASSES ? mission.tip.replace(/\s*Hold Shift to steady\.?/, '') : mission.tip;
  $('mtime').textContent = fmt(mission.timeLimit);
  try { const b = localStorage.getItem('hs-best-' + mission.id); if (b) $('mbest').textContent = `Personal best: ${b}`; } catch {}
  $('debug').hidden = !debug;
  game.state = 'briefing';
  window.__hs = { controls, people, game, mission, world, aim, spotter, glasses }; // handy in the console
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
