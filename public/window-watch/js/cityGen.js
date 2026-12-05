// Procedural Christmas-night city, drawn in angular space (degrees of longitude/latitude).
//
// Everything here is resolution independent: drawCity() can paint the whole 360x180 panorama
// or any small lon/lat window at any pixel density. The game uses that to repaint a sharp
// "focus patch" whenever you zoom in, so extreme zoom never goes blurry.
//
// When you swap to a photo panorama (mission.world.type = 'image') this file is not used.
// buildCity() has no DOM dependency, so node scripts in /tools can read the layout too.

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STREET = -22;          // latitude where building fronts meet the far sidewalk
const PLAZA = [6, 34];       // lon range of the plaza with the big tree (no buildings)

export function buildCity(seed = 1225) {
  const rnd = mulberry32(seed);
  const R = (a, b) => a + rnd() * (b - a);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const city = {
    seed, street: STREET, plaza: PLAZA,
    buildings: [], skyline: [], stars: [], lamps: [], cars: [], aurora: [],
    moon: { lon: 292, lat: 36, r: 2.6 },
    tree: { lon: 20, base: STREET - 1.5, top: 19, half: 9, ornaments: [] },
    tower: { lon: 205, w: 3.2, top: 33, clockLat: 27.5 },
    spire: { lon: 128, w: 2.2, top: 37 },
  };

  for (let i = 0; i < 1400; i++) {
    const lat = 8 + Math.pow(rnd(), 0.7) * 80;
    city.stars.push({ lon: rnd() * 360, lat, r: R(0.018, 0.05), a: R(0.25, 0.95) });
  }
  for (let i = 0; i < 5; i++) city.aurora.push({ lon: R(220, 360), w: R(40, 90), lat: R(24, 40), amp: R(2, 6), ph: R(0, 6) });

  // Far skyline, all the way round.
  for (let x = 0; x < 360;) {
    const w = R(1.5, 5);
    const top = R(2, 13);
    const wins = [];
    for (let y = -2; y < top - 0.8; y += 0.7) for (let k = 0.3; k < w - 0.3; k += 0.55) if (rnd() < 0.22) wins.push([x + k, y]);
    city.skyline.push({ lon0: x, lon1: x + w, top, shade: R(0, 1), wins });
    x += w;
  }

  // Tree ornaments and light spiral.
  const T = city.tree;
  for (let i = 0; i < 160; i++) {
    const f = rnd();
    const lat = T.base + 2 + f * (T.top - T.base - 3);
    const half = T.half * (1 - (lat - T.base) / (T.top - T.base)) * 0.92;
    city.tree.ornaments.push({ lon: T.lon + R(-half, half), lat, c: pick(['#ff3b3b', '#ffd34d', '#5fd0ff', '#ff9ad5', '#ffffff', '#ffa23a']), r: R(0.07, 0.15), glow: rnd() < 0.6 });
  }

  // Front row of buildings.
  const facades = [
    [14, 32, 18], [18, 25, 16], [210, 12, 17], [24, 30, 22], [355, 30, 14], [30, 12, 20], [200, 8, 13], [8, 40, 12],
  ];
  let x = PLAZA[1];
  const end = PLAZA[0] + 360;
  let id = 0;
  while (x < end - 4) {
    let w = R(7, 15);
    if (x + w > end - 5) w = end - x;
    const top = R(9, 31);
    const [h, s, l] = pick(facades);
    const b = {
      id: id++, lon0: x, lon1: x + w, base: STREET + R(-0.6, 0.6), top,
      hue: h, sat: s, lig: l + R(-3, 3),
      roof: rnd() < 0.35 ? 'gable' : 'flat',
      lights: rnd() < 0.55, garland: rnd() < 0.35,
      lightColors: pick([['#ff4040', '#3dff7a', '#ffd34d', '#4fb7ff'], ['#fff2c4'], ['#ff4040', '#ffffff'], ['#ffd34d']]),
      windows: [], shop: null,
    };
    const floorH = R(2.5, 3.3);
    const colStep = R(1.7, 2.5);
    const cols = Math.max(2, Math.floor((w - 1.0) / colStep));
    const margin = (w - cols * colStep) / 2;
    const ww = colStep * R(0.46, 0.6);
    const wh = floorH * R(0.52, 0.66);
    b.shop = { lat0: b.base, lat1: b.base + floorH * 1.15, hue: R(0, 360), lit: rnd() < 0.75 };
    let floor = 0;
    for (let y = b.base + floorH * 1.35; y + wh < top - 0.9; y += floorH, floor++) {
      for (let c = 0; c < cols; c++) {
        const lon = x + margin + c * colStep + (colStep - ww) / 2;
        const lit = rnd() < 0.58;
        let kind = 'dark';
        if (lit) kind = rnd() < 0.12 ? 'tv' : rnd() < 0.1 ? 'tree' : 'warm';
        b.windows.push({
          b: b.id, floor, col: c, lon0: lon, lon1: lon + ww, lat0: y, lat1: y + wh, lit, kind,
          warm: R(0, 1), curtain: pick(['#7a1f2a', '#2c4a3a', '#6b5a3a', '#3a3f6b', '#8a6a4a', '#55303f']),
          open: R(0.55, 0.85), wreath: !lit && rnd() < 0.08 || lit && rnd() < 0.05, candle: lit && rnd() < 0.08,
        });
      }
    }
    city.buildings.push(b);
    x += w;
    if (rnd() < 0.45 && x < end - 8) x += R(0.4, 1.4); // alley
  }

  for (let lon = PLAZA[1] + 10; lon < end; lon += R(22, 30)) city.lamps.push({ lon: lon % 360 });
  city.lamps.push({ lon: PLAZA[0] + 2 }, { lon: PLAZA[1] - 2 });
  for (let i = 0; i < 9; i++) city.cars.push({ lon: R(40, 350), w: R(3.4, 5), hue: pick([0, 210, 30, 120, 0, 260]), dir: rnd() < 0.5 });
  return city;
}

// Every window in the city as a flat list (used to place people).
export function allWindows(city) {
  return city.buildings.flatMap((b) => b.windows);
}

// ---------------------------------------------------------------------------------------------
// Drawing. view = { lon0, lon1, lat0, lat1, W, H } — the canvas covers exactly that region.
// ---------------------------------------------------------------------------------------------
export function drawCity(ctx, city, V) {
  const sx = V.W / (V.lon1 - V.lon0);
  const sy = V.H / (V.lat1 - V.lat0);
  const ppd = sx; // pixels per degree
  ctx.save();
  ctx.setTransform(sx, 0, 0, -sy, -V.lon0 * sx, V.lat1 * sy);
  const px = (n) => n / ppd; // n screen pixels expressed in degrees

  const vis = (a, b, lo, hi) => {
    const out = [];
    for (const o of [-360, 0, 360]) if (!(b + o < V.lon0 || a + o > V.lon1) && !(hi < V.lat0 || lo > V.lat1)) out.push(o);
    return out;
  };
  const wrap = (a, b, lo, hi, fn) => {
    for (const o of vis(a, b, lo, hi)) { ctx.save(); ctx.translate(o, 0); fn(); ctx.restore(); }
  };
  const L0 = V.lon0 - 1, LW = V.lon1 - V.lon0 + 2;

  // Sky
  let g = ctx.createLinearGradient(0, 90, 0, -10);
  g.addColorStop(0, '#010208'); g.addColorStop(0.45, '#060b1f'); g.addColorStop(0.78, '#141a3a'); g.addColorStop(0.92, '#2a2140'); g.addColorStop(1, '#3a2a3a');
  ctx.fillStyle = g; ctx.fillRect(L0, -12, LW, 104);

  // Aurora: thin eerie green ribbons.
  for (const a of city.aurora) wrap(a.lon, a.lon + a.w, a.lat - 10, a.lat + 16, () => {
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      for (let t = 0; t <= 1.0001; t += 0.02) {
        const lon = a.lon + t * a.w, lat = a.lat + Math.sin(t * 6 + a.ph + k) * a.amp + k * 1.2;
        t === 0 ? ctx.moveTo(lon, lat) : ctx.lineTo(lon, lat);
      }
      ctx.strokeStyle = `rgba(80,255,170,${0.035 - k * 0.008})`; ctx.lineWidth = 5 - k; ctx.stroke();
    }
  });

  for (const s of city.stars) wrap(s.lon - 0.1, s.lon + 0.1, s.lat - 0.1, s.lat + 0.1, () => {
    ctx.fillStyle = `rgba(220,230,255,${s.a})`;
    ctx.beginPath(); ctx.arc(s.lon, s.lat, Math.max(s.r, px(0.6)), 0, 7); ctx.fill();
  });

  // Moon
  const M = city.moon;
  wrap(M.lon - 14, M.lon + 14, M.lat - 14, M.lat + 14, () => {
    g = ctx.createRadialGradient(M.lon, M.lat, M.r * 0.8, M.lon, M.lat, M.r * 5);
    g.addColorStop(0, 'rgba(200,215,255,0.28)'); g.addColorStop(1, 'rgba(200,215,255,0)');
    ctx.fillStyle = g; ctx.fillRect(M.lon - 14, M.lat - 14, 28, 28);
    ctx.fillStyle = '#e9ecf6'; ctx.beginPath(); ctx.arc(M.lon, M.lat, M.r, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(150,160,190,0.35)';
    for (const [dx, dy, r] of [[-0.8, 0.6, 0.55], [0.7, -0.4, 0.4], [0.2, 1.1, 0.3], [-0.3, -1.0, 0.45], [1.2, 0.8, 0.25]]) { ctx.beginPath(); ctx.arc(M.lon + dx, M.lat + dy, r, 0, 7); ctx.fill(); }
    // a cloud wisp across it
    ctx.fillStyle = 'rgba(20,26,50,0.55)';
    ctx.beginPath(); ctx.ellipse(M.lon + 1.5, M.lat - 1.2, 6, 0.55, 0.08, 0, 7); ctx.fill();
  });

  // Skyline silhouettes
  for (const s of city.skyline) wrap(s.lon0, s.lon1, -6, s.top, () => {
    const c = 12 + s.shade * 8;
    ctx.fillStyle = `rgb(${c * 0.55 | 0},${c * 0.65 | 0},${c * 1.4 | 0})`;
    ctx.fillRect(s.lon0, -6, s.lon1 - s.lon0 + 0.02, s.top + 6);
    ctx.fillStyle = 'rgba(255,205,120,0.55)';
    const ws = Math.max(0.16, px(1));
    for (const [wx, wy] of s.wins) ctx.fillRect(wx, wy, ws, ws * 1.3);
  });

  // Church spire and clock tower (landmarks)
  const S = city.spire;
  wrap(S.lon - 3, S.lon + 3, -5, S.top, () => {
    ctx.fillStyle = '#0d1226';
    ctx.fillRect(S.lon - S.w / 2, -5, S.w, 24);
    ctx.beginPath(); ctx.moveTo(S.lon - S.w / 2, 19); ctx.lineTo(S.lon, S.top); ctx.lineTo(S.lon + S.w / 2, 19); ctx.fill();
    ctx.fillStyle = 'rgba(255,200,120,0.6)'; ctx.fillRect(S.lon - 0.25, 13, 0.5, 2.2);
    ctx.strokeStyle = '#1a2240'; ctx.lineWidth = 0.12; ctx.beginPath(); ctx.moveTo(S.lon, S.top); ctx.lineTo(S.lon, S.top + 1.6); ctx.moveTo(S.lon - 0.5, S.top + 1.1); ctx.lineTo(S.lon + 0.5, S.top + 1.1); ctx.stroke();
  });
  const T = city.tower;
  wrap(T.lon - 4, T.lon + 4, -5, T.top + 6, () => {
    ctx.fillStyle = '#10152c';
    ctx.fillRect(T.lon - T.w / 2, -5, T.w, T.top + 5);
    ctx.beginPath(); ctx.moveTo(T.lon - T.w / 2 - 0.2, T.top); ctx.lineTo(T.lon, T.top + 5); ctx.lineTo(T.lon + T.w / 2 + 0.2, T.top); ctx.fill();
    g = ctx.createRadialGradient(T.lon, T.clockLat, 0.2, T.lon, T.clockLat, 3.5);
    g.addColorStop(0, 'rgba(255,236,190,0.35)'); g.addColorStop(1, 'rgba(255,236,190,0)');
    ctx.fillStyle = g; ctx.fillRect(T.lon - 4, T.clockLat - 4, 8, 8);
    ctx.fillStyle = '#f4e6c2'; ctx.beginPath(); ctx.arc(T.lon, T.clockLat, 1.05, 0, 7); ctx.fill();
    ctx.strokeStyle = '#2a2013'; ctx.lineWidth = 0.09; ctx.stroke();
    ctx.lineWidth = 0.05;
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(T.lon + Math.cos(a) * 0.85, T.clockLat + Math.sin(a) * 0.85); ctx.lineTo(T.lon + Math.cos(a) * 0.98, T.clockLat + Math.sin(a) * 0.98); ctx.stroke(); }
    // 11:57 — almost midnight
    ctx.lineWidth = 0.1; ctx.beginPath(); ctx.moveTo(T.lon, T.clockLat); ctx.lineTo(T.lon + Math.cos(Math.PI / 2 + 0.05) * 0.55, T.clockLat + Math.sin(Math.PI / 2 + 0.05) * 0.55); ctx.stroke();
    ctx.lineWidth = 0.06; ctx.beginPath(); ctx.moveTo(T.lon, T.clockLat); ctx.lineTo(T.lon + Math.cos(Math.PI / 2 + 0.31) * 0.85, T.clockLat + Math.sin(Math.PI / 2 + 0.31) * 0.85); ctx.stroke();
  });

  // Haze near the horizon behind the front buildings
  g = ctx.createLinearGradient(0, 12, 0, -6);
  g.addColorStop(0, 'rgba(90,70,110,0)'); g.addColorStop(1, 'rgba(90,70,110,0.25)');
  ctx.fillStyle = g; ctx.fillRect(L0, -6, LW, 18);

  // Plaza ground and the big tree
  drawTree(ctx, city, wrap, px);

  // Front buildings
  for (const b of city.buildings) wrap(b.lon0, b.lon1, b.base, b.top + 4, () => drawBuilding(ctx, b, px));

  // Street
  drawStreet(ctx, city, V, wrap, px, L0, LW);
  ctx.restore();
}

function hsl(h, s, l, a = 1) { return `hsla(${h},${s}%,${l}%,${a})`; }

function drawBuilding(ctx, b, px) {
  const w = b.lon1 - b.lon0;
  // Facade, lit warmly from the street below
  let g = ctx.createLinearGradient(0, b.base, 0, b.top);
  g.addColorStop(0, hsl(b.hue, b.sat, b.lig + 8)); g.addColorStop(0.35, hsl(b.hue, b.sat, b.lig)); g.addColorStop(1, hsl(b.hue, b.sat * 0.8, b.lig * 0.55));
  ctx.fillStyle = g;
  ctx.fillRect(b.lon0, b.base, w + 0.01, b.top - b.base);
  // Brick / panel texture lines (only drawn when there are enough pixels to show them)
  if (1 / px(1) > 60) {
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = px(1);
    for (let y = b.base; y < b.top; y += 0.32) { ctx.beginPath(); ctx.moveTo(b.lon0, y); ctx.lineTo(b.lon1, y); ctx.stroke(); }
  }
  // Edge shading
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(b.lon1 - 0.25, b.base, 0.25, b.top - b.base);
  ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fillRect(b.lon0, b.base, 0.15, b.top - b.base);

  // Roof
  if (b.roof === 'gable') {
    ctx.fillStyle = hsl(b.hue, 15, 9);
    ctx.beginPath(); ctx.moveTo(b.lon0 - 0.3, b.top); ctx.lineTo(b.lon0 + w / 2, b.top + Math.min(4, w * 0.3)); ctx.lineTo(b.lon1 + 0.3, b.top); ctx.fill();
    ctx.strokeStyle = '#e8eefa'; ctx.lineWidth = 0.35; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(b.lon0 - 0.3, b.top + 0.1); ctx.lineTo(b.lon0 + w / 2, b.top + Math.min(4, w * 0.3)); ctx.lineTo(b.lon1 + 0.3, b.top + 0.1); ctx.stroke();
  } else {
    ctx.fillStyle = hsl(b.hue, 10, 14); ctx.fillRect(b.lon0 - 0.15, b.top - 0.5, w + 0.3, 0.5);
    ctx.fillStyle = '#dfe7f6'; ctx.fillRect(b.lon0 - 0.15, b.top, w + 0.3, 0.32);
    ctx.fillStyle = 'rgba(200,215,240,0.9)';
    for (let k = 0; k < w; k += 0.9) { ctx.beginPath(); ctx.arc(b.lon0 + k + 0.4, b.top + 0.3, 0.28, 0, Math.PI); ctx.fill(); }
  }

  // Shop front
  const s = b.shop;
  ctx.fillStyle = hsl(b.hue, 20, 8); ctx.fillRect(b.lon0, s.lat0, w, s.lat1 - s.lat0);
  if (s.lit) {
    const g2 = ctx.createLinearGradient(0, s.lat0, 0, s.lat1);
    g2.addColorStop(0, hsl(s.hue, 60, 55, 0.95)); g2.addColorStop(1, hsl(s.hue + 30, 70, 30, 0.95));
    ctx.fillStyle = g2; ctx.fillRect(b.lon0 + 0.6, s.lat0 + 0.2, w - 1.2, (s.lat1 - s.lat0) * 0.7);
    // little window display boxes
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (let k = b.lon0 + 1; k < b.lon1 - 1.2; k += 1.6) ctx.fillRect(k, s.lat0 + 0.2, 0.7, 0.6);
  }
  // Awning
  ctx.fillStyle = hsl(s.hue, 55, 28); ctx.fillRect(b.lon0 + 0.3, s.lat1 - 0.25, w - 0.6, 0.55);
  ctx.fillStyle = '#e6edf8'; ctx.fillRect(b.lon0 + 0.3, s.lat1 + 0.3, w - 0.6, 0.18);

  for (const win of b.windows) drawWindow(ctx, win, px);

  // Garland across the shop front
  if (b.garland) {
    ctx.strokeStyle = '#1f4a2a'; ctx.lineWidth = 0.32;
    ctx.beginPath();
    for (let k = 0; k <= 1.001; k += 0.02) { const lon = b.lon0 + 0.4 + k * (w - 0.8); const lat = s.lat1 + 0.9 - Math.abs(Math.sin(k * Math.PI * 3)) * 0.5; k === 0 ? ctx.moveTo(lon, lat) : ctx.lineTo(lon, lat); }
    ctx.stroke();
    ctx.fillStyle = '#d01f2f';
    for (let k = 1 / 6; k < 1; k += 1 / 3) { ctx.beginPath(); ctx.arc(b.lon0 + 0.4 + k * (w - 0.8), s.lat1 + 0.45, 0.18, 0, 7); ctx.fill(); }
  }

  // Rooftop Christmas lights (drooping strings)
  if (b.lights) {
    const y0 = b.top - 0.15, spans = Math.max(2, Math.round(w / 2.4));
    const sw = w / spans;
    let i = 0;
    ctx.strokeStyle = 'rgba(10,10,10,0.6)'; ctx.lineWidth = Math.max(0.03, px(1));
    for (let sp = 0; sp < spans; sp++) {
      ctx.beginPath();
      for (let t = 0; t <= 1.001; t += 0.1) { const lon = b.lon0 + (sp + t) * sw; const lat = y0 - Math.sin(t * Math.PI) * 0.6; t === 0 ? ctx.moveTo(lon, lat) : ctx.lineTo(lon, lat); }
      ctx.stroke();
      for (let t = 0.1; t < 0.95; t += 0.2) {
        const lon = b.lon0 + (sp + t) * sw, lat = y0 - Math.sin(t * Math.PI) * 0.6 - 0.12;
        bulb(ctx, lon, lat, b.lightColors[i++ % b.lightColors.length], 0.11);
      }
    }
  }
}

function bulb(ctx, lon, lat, c, r) {
  const g = ctx.createRadialGradient(lon, lat, 0, lon, lat, r * 5);
  g.addColorStop(0, c); g.addColorStop(0.2, c + '88'); g.addColorStop(1, c + '00');
  ctx.fillStyle = g; ctx.fillRect(lon - r * 5, lat - r * 5, r * 10, r * 10);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(lon, lat, r * 0.5, 0, 7); ctx.fill();
}

function drawWindow(ctx, w, px) {
  const W = w.lon1 - w.lon0, H = w.lat1 - w.lat0;
  // Frame
  ctx.fillStyle = 'rgba(15,12,14,0.9)';
  ctx.fillRect(w.lon0 - 0.08, w.lat0 - 0.08, W + 0.16, H + 0.16);
  if (w.lit) {
    let g;
    if (w.kind === 'tv') {
      g = ctx.createLinearGradient(0, w.lat0, 0, w.lat1);
      g.addColorStop(0, '#20325a'); g.addColorStop(1, '#5a86c8');
    } else {
      g = ctx.createRadialGradient(w.lon0 + W / 2, w.lat1 - H * 0.2, 0, w.lon0 + W / 2, w.lat1 - H * 0.2, H * 1.1);
      const a = w.warm;
      g.addColorStop(0, `rgb(255,${226 - a * 30 | 0},${160 - a * 60 | 0})`);
      g.addColorStop(1, `rgb(${170 - a * 30 | 0},${100 - a * 30 | 0},${50 - a * 20 | 0})`);
    }
    ctx.fillStyle = g; ctx.fillRect(w.lon0, w.lat0, W, H);
    // Room hint: a lamp shade or picture frame at the back
    ctx.fillStyle = 'rgba(80,40,20,0.35)';
    ctx.fillRect(w.lon0 + W * 0.68, w.lat0 + H * 0.55, W * 0.16, H * 0.2);
    if (w.kind === 'tree') {
      const cx = w.lon0 + W * 0.5;
      ctx.fillStyle = '#123d22';
      ctx.beginPath(); ctx.moveTo(cx - W * 0.33, w.lat0); ctx.lineTo(cx, w.lat0 + H * 0.85); ctx.lineTo(cx + W * 0.33, w.lat0); ctx.fill();
      for (let k = 0; k < 7; k++) bulb(ctx, cx + Math.sin(k * 2.3) * W * 0.18 * (1 - k / 8), w.lat0 + H * (0.12 + k * 0.1), ['#ff3b3b', '#ffd34d', '#5fd0ff'][k % 3], 0.04);
    }
    if (w.candle) {
      const cx = w.lon0 + W * 0.8;
      ctx.fillStyle = '#f3ead2'; ctx.fillRect(cx - 0.03, w.lat0, 0.06, H * 0.22);
      bulb(ctx, cx, w.lat0 + H * 0.26, '#ffcf6a', 0.05);
    }
    // Curtains
    const cw = W * (1 - w.open) / 2;
    ctx.fillStyle = w.curtain;
    ctx.fillRect(w.lon0, w.lat0, cw, H); ctx.fillRect(w.lon1 - cw, w.lat0, cw, H);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(w.lon0 + cw * 0.6, w.lat0, cw * 0.15, H); ctx.fillRect(w.lon1 - cw * 0.75, w.lat0, cw * 0.15, H);
  } else {
    const g = ctx.createLinearGradient(0, w.lat0, 0, w.lat1);
    g.addColorStop(0, '#0a0d18'); g.addColorStop(1, '#1a2038');
    ctx.fillStyle = g; ctx.fillRect(w.lon0, w.lat0, W, H);
    // moon reflection streak
    ctx.fillStyle = 'rgba(160,180,230,0.08)';
    ctx.beginPath(); ctx.moveTo(w.lon0 + W * 0.15, w.lat0); ctx.lineTo(w.lon0 + W * 0.45, w.lat0); ctx.lineTo(w.lon0 + W * 0.75, w.lat1); ctx.lineTo(w.lon0 + W * 0.45, w.lat1); ctx.fill();
  }
  // Mullions
  ctx.fillStyle = 'rgba(20,16,18,0.95)';
  ctx.fillRect(w.lon0 + W / 2 - 0.035, w.lat0, 0.07, H);
  ctx.fillRect(w.lon0, w.lat0 + H * 0.62, W, 0.06);
  // Snowy sill
  ctx.fillStyle = '#dde6f5'; ctx.fillRect(w.lon0 - 0.15, w.lat0 - 0.2, W + 0.3, 0.2);
  ctx.fillStyle = 'rgba(120,140,180,0.5)'; ctx.fillRect(w.lon0 - 0.15, w.lat0 - 0.26, W + 0.3, 0.06);
  if (w.wreath) {
    const cx = w.lon0 + W / 2, cy = w.lat0 + H * 0.62;
    ctx.strokeStyle = '#1d5a2e'; ctx.lineWidth = W * 0.09;
    ctx.beginPath(); ctx.arc(cx, cy, W * 0.17, 0, 7); ctx.stroke();
    ctx.fillStyle = '#d0202e'; ctx.beginPath(); ctx.arc(cx, cy - W * 0.17, W * 0.05, 0, 7); ctx.fill();
  }
}

function drawTree(ctx, city, wrap, px) {
  const T = city.tree, [p0, p1] = city.plaza;
  // Plaza snow and an ice rink glow
  wrap(p0, p1, T.base - 3, T.top + 3, () => {
    let g = ctx.createRadialGradient(T.lon, T.base + 4, 1, T.lon, T.base + 4, 18);
    g.addColorStop(0, 'rgba(255,190,110,0.13)'); g.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = g; ctx.fillRect(p0, T.base, p1 - p0, 24);
    ctx.fillStyle = '#c9d5ea'; ctx.fillRect(p0, T.base - 2, p1 - p0, 2.2);
    // trunk
    ctx.fillStyle = '#2a1a10'; ctx.fillRect(T.lon - 0.5, T.base, 1, 2);
    // four tiers that follow the same cone the ornaments use
    const Ht = T.top - T.base, prof = (lat) => T.half * (1 - (lat - T.base) / Ht);
    for (let i = 0; i < 4; i++) {
      const lat0 = T.base + 1.2 + i * Ht * 0.22, half = prof(lat0) * 1.12;
      const top = i === 3 ? T.top : lat0 + Ht * 0.36;
      g = ctx.createLinearGradient(T.lon - half, 0, T.lon + half, 0);
      g.addColorStop(0, '#08240f'); g.addColorStop(0.5, '#174a24'); g.addColorStop(1, '#061c0b');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(T.lon - half, lat0); ctx.lineTo(T.lon, top); ctx.lineTo(T.lon + half, lat0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(230,240,255,0.85)';
      for (let k = -half; k < half - 0.3; k += 0.7) { ctx.beginPath(); ctx.arc(T.lon + k + 0.35, lat0 + 0.1, 0.3, Math.PI, 0); ctx.fill(); }
    }
    // spiral string of warm lights
    for (let t = 0; t < 1; t += 0.008) {
      const lat = T.base + 1.5 + t * (T.top - T.base - 2.5);
      const half = T.half * (1 - (lat - T.base) / (T.top - T.base)) * 0.9;
      const lon = T.lon + Math.sin(t * Math.PI * 14) * half;
      if (Math.cos(t * Math.PI * 14) < 0) continue; // back side of spiral hidden
      ctx.fillStyle = 'rgba(255,230,150,0.95)'; ctx.beginPath(); ctx.arc(lon, lat, 0.07, 0, 7); ctx.fill();
    }
    for (const o of T.ornaments) {
      if (o.glow) bulb(ctx, o.lon, o.lat, o.c, o.r * 0.6);
      else { ctx.fillStyle = o.c; ctx.beginPath(); ctx.arc(o.lon, o.lat, o.r, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(o.lon - o.r * 0.3, o.lat + o.r * 0.3, o.r * 0.25, 0, 7); ctx.fill(); }
    }
    // star
    g = ctx.createRadialGradient(T.lon, T.top, 0, T.lon, T.top, 5);
    g.addColorStop(0, 'rgba(255,220,120,0.9)'); g.addColorStop(0.15, 'rgba(255,220,120,0.35)'); g.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = g; ctx.fillRect(T.lon - 5, T.top - 5, 10, 10);
    ctx.fillStyle = '#fff3c0'; ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.45 : 1.1; ctx.lineTo(T.lon + Math.cos(a) * r, T.top + Math.sin(a) * r); }
    ctx.fill();
    // gifts
    const gifts = [[-3, '#b3202c', '#ffd34d'], [-1.6, '#2a5bb8', '#ffffff'], [1.4, '#1f7a3a', '#ff4040'], [2.8, '#c9a227', '#b3202c']];
    for (const [dx, c, rib] of gifts) {
      ctx.fillStyle = c; ctx.fillRect(T.lon + dx - 0.55, T.base - 0.3, 1.1, 1.0);
      ctx.fillStyle = rib; ctx.fillRect(T.lon + dx - 0.07, T.base - 0.3, 0.14, 1.0); ctx.fillRect(T.lon + dx - 0.55, T.base + 0.2, 1.1, 0.12);
    }
  });
}

function drawStreet(ctx, city, V, wrap, px, L0, LW) {
  const st = city.street;
  // far sidewalk
  ctx.fillStyle = '#b8c4da'; ctx.fillRect(L0, st - 2.4, LW, 2.4);
  ctx.fillStyle = 'rgba(255,200,130,0.10)'; ctx.fillRect(L0, st - 2.4, LW, 2.4);
  // road
  let g = ctx.createLinearGradient(0, st - 2.4, 0, st - 14);
  g.addColorStop(0, '#2a2d38'); g.addColorStop(1, '#1b1d26');
  ctx.fillStyle = g; ctx.fillRect(L0, st - 14, LW, 11.6);
  // tyre tracks in the slush
  ctx.fillStyle = 'rgba(210,220,240,0.12)';
  for (const y of [st - 5, st - 6.2, st - 10, st - 11.4]) ctx.fillRect(L0, y, LW, 0.25);
  ctx.fillStyle = 'rgba(230,200,120,0.35)';
  for (let lon = Math.floor(L0 / 4) * 4; lon < L0 + LW; lon += 4) ctx.fillRect(lon, st - 8.2, 2, 0.18);
  // near sidewalk + snowbank
  ctx.fillStyle = '#c3cee2'; ctx.fillRect(L0, st - 20, LW, 6);
  ctx.fillStyle = '#dbe3f2';
  for (let lon = Math.floor(L0 / 3) * 3; lon < L0 + LW; lon += 3) { ctx.beginPath(); ctx.ellipse(lon + 1.5, st - 14.2, 1.8, 0.8, 0, 0, 7); ctx.fill(); }
  // our own rooftop ledge, then the roof below us
  g = ctx.createLinearGradient(0, st - 20, 0, -90);
  g.addColorStop(0, '#2a2b33'); g.addColorStop(0.05, '#16161c'); g.addColorStop(0.12, '#d7deea'); g.addColorStop(1, '#8a93a8');
  ctx.fillStyle = g; ctx.fillRect(L0, -91, LW, 91 + st - 20);
  ctx.fillStyle = '#eef3fb'; ctx.fillRect(L0, st - 20.6, LW, 0.6);

  for (const c of city.cars) wrap(c.lon, c.lon + c.w, st - 12, st - 2, () => {
    const y = c.dir ? st - 6.8 : st - 10.6;
    ctx.fillStyle = hsl(c.hue, 40, 22);
    ctx.beginPath(); ctx.roundRect(c.lon, y, c.w, 1.3, 0.35); ctx.fill();
    ctx.beginPath(); ctx.roundRect(c.lon + c.w * 0.2, y + 1.0, c.w * 0.55, 0.9, 0.35); ctx.fill();
    ctx.fillStyle = '#e8eef9'; ctx.beginPath(); ctx.roundRect(c.lon + c.w * 0.2, y + 1.75, c.w * 0.55, 0.3, 0.15); ctx.fill();
    ctx.fillStyle = 'rgba(120,150,190,0.6)'; ctx.fillRect(c.lon + c.w * 0.27, y + 1.15, c.w * 0.18, 0.55); ctx.fillRect(c.lon + c.w * 0.5, y + 1.15, c.w * 0.18, 0.55);
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(c.lon + c.w * 0.22, y, 0.4, 0, 7); ctx.arc(c.lon + c.w * 0.78, y, 0.4, 0, 7); ctx.fill();
    bulb(ctx, c.dir ? c.lon + 0.1 : c.lon + c.w - 0.1, y + 0.7, '#ff2a2a', 0.08);
  });

  for (const l of city.lamps) wrap(l.lon - 5, l.lon + 5, st - 3, st + 16, () => {
    ctx.fillStyle = '#0c0d12';
    ctx.fillRect(l.lon - 0.12, st - 2.2, 0.24, 15);
    ctx.fillRect(l.lon - 0.12, st + 12.5, 1.2, 0.18);
    const hx = l.lon + 1.0, hy = st + 12.2;
    const g2 = ctx.createRadialGradient(hx, hy, 0, hx, hy, 6);
    g2.addColorStop(0, 'rgba(255,214,150,0.55)'); g2.addColorStop(0.3, 'rgba(255,214,150,0.12)'); g2.addColorStop(1, 'rgba(255,214,150,0)');
    ctx.fillStyle = g2; ctx.fillRect(hx - 6, hy - 6, 12, 12);
    ctx.fillStyle = '#fff1d0'; ctx.beginPath(); ctx.ellipse(hx, hy, 0.4, 0.22, 0, 0, 7); ctx.fill();
    // light pool on the sidewalk
    ctx.fillStyle = 'rgba(255,214,150,0.18)'; ctx.beginPath(); ctx.ellipse(hx, st - 1.4, 3, 0.9, 0, 0, 7); ctx.fill();
    // wreath on the pole
    ctx.strokeStyle = '#1d5a2e'; ctx.lineWidth = 0.18; ctx.beginPath(); ctx.arc(l.lon, st + 8, 0.45, 0, 7); ctx.stroke();
    ctx.fillStyle = '#d0202e'; ctx.beginPath(); ctx.arc(l.lon, st + 7.55, 0.12, 0, 7); ctx.fill();
  });

  // Slight fog over the whole street level
  g = ctx.createLinearGradient(0, st + 6, 0, st - 12);
  g.addColorStop(0, 'rgba(120,130,170,0)'); g.addColorStop(1, 'rgba(120,130,170,0.12)');
  ctx.fillStyle = g; ctx.fillRect(L0, st - 12, LW, 18);
}
