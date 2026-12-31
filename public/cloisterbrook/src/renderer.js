import { PALETTE, PLAYER_COLORS } from "./constants.js";
import { TILE_BY_ID, createRng } from "./tiles.js";

const tileCache = new Map();

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function drawShadow(ctx, fn, dx = 4, dy = 5, blur = 6, alpha = 0.36) {
  ctx.save();
  ctx.shadowColor = `rgba(22, 34, 12, ${alpha})`;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = dx;
  ctx.shadowOffsetY = dy;
  fn();
  ctx.restore();
}

function drawRoundTree(ctx, x, y, r) {
  drawShadow(ctx, () => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = "#3E6B24";
    ctx.fill();
  }, r * 0.32, r * 0.38, r * 0.55, 0.42);

  const g = ctx.createRadialGradient(x - r * 0.32, y - r * 0.32, r * 0.08, x, y, r);
  g.addColorStop(0, "#B4E268");
  g.addColorStop(0.55, "#6FA83B");
  g.addColorStop(1, "#3D6A22");
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
}

function drawSpruce(ctx, x, y, s) {
  drawShadow(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(x, y - s * 1.1);
    ctx.lineTo(x + s * 0.62, y + s * 0.72);
    ctx.lineTo(x - s * 0.62, y + s * 0.72);
    ctx.closePath();
    ctx.fillStyle = "#2F5820";
    ctx.fill();
  }, s * 0.35, s * 0.4, s * 0.45, 0.42);

  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.1);
  ctx.lineTo(x + s * 0.6, y + s * 0.7);
  ctx.lineTo(x, y + s * 0.52);
  ctx.closePath();
  ctx.fillStyle = "#2E5B22";
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.1);
  ctx.lineTo(x - s * 0.6, y + s * 0.7);
  ctx.lineTo(x, y + s * 0.52);
  ctx.closePath();
  ctx.fillStyle = "#4B8632";
  ctx.fill();
}

function drawHouse(ctx, x, y, w, h, alt = false) {
  drawShadow(ctx, () => {
    ctx.fillStyle = "#5B4A38";
    ctx.fillRect(x, y, w, h);
  }, w * 0.14, h * 0.22, w * 0.22, 0.4);

  // Wall front (south face)
  ctx.fillStyle = "#DDD2BC";
  ctx.fillRect(x, y + h * 0.46, w, h * 0.54);
  ctx.strokeStyle = "#8C806C";
  ctx.lineWidth = Math.max(1, w * 0.03);
  ctx.strokeRect(x, y + h * 0.46, w, h * 0.54);

  // Tiny windows on south face
  ctx.fillStyle = "#5B4330";
  const ww = w * 0.16;
  const wh = h * 0.2;
  ctx.fillRect(x + w * 0.2, y + h * 0.62, ww, wh);
  ctx.fillRect(x + w * 0.64, y + h * 0.62, ww, wh);

  // Roof top half (lit)
  const roofGrad = ctx.createLinearGradient(x, y, x + w, y + h * 0.55);
  roofGrad.addColorStop(0, alt ? PALETTE.roof2Hi : PALETTE.roofHi);
  roofGrad.addColorStop(1, alt ? PALETTE.roof2 : PALETTE.roof);
  ctx.fillStyle = roofGrad;
  ctx.fillRect(x - w * 0.04, y, w * 1.08, h * 0.54);

  // Roof ridge highlight
  ctx.strokeStyle = "#FFD6C2";
  ctx.lineWidth = Math.max(1, w * 0.045);
  ctx.beginPath();
  ctx.moveTo(x - w * 0.02, y + h * 0.06);
  ctx.lineTo(x + w * 1.02, y + h * 0.06);
  ctx.stroke();

  // Eave shade
  ctx.strokeStyle = PALETTE.roofLo;
  ctx.lineWidth = Math.max(1, w * 0.045);
  ctx.beginPath();
  ctx.moveTo(x - w * 0.04, y + h * 0.54);
  ctx.lineTo(x + w * 1.04, y + h * 0.54);
  ctx.stroke();
}

function drawTower(ctx, x, y, r) {
  drawShadow(ctx, () => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.wallLo;
    ctx.fill();
  }, r * 0.35, r * 0.45, r * 0.6, 0.45);

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.wallLo;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x - r * 0.08, y - r * 0.1, r * 0.86, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.wallHi;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x, y - r * 0.06, r * 0.6, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.roof;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x - r * 0.18, y - r * 0.2, r * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = "#FFD2BE";
  ctx.fill();
}

function drawPennant(ctx, x, y, S) {
  const pw = S * 0.105;
  const ph = S * 0.058;
  const poleH = S * 0.12;
  drawShadow(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + pw, y + ph * 0.5);
    ctx.lineTo(x, y + ph);
    ctx.closePath();
    ctx.fillStyle = "#000";
    ctx.fill();
  }, S * 0.012, S * 0.016, S * 0.015, 0.35);

  // Pole
  ctx.fillStyle = "#5A3E26";
  ctx.fillRect(x - S * 0.006, y - S * 0.012, S * 0.012, poleH);
  ctx.beginPath();
  ctx.arc(x, y - S * 0.015, S * 0.01, 0, Math.PI * 2);
  ctx.fillStyle = "#F2C957";
  ctx.fill();

  // Pennant flag (blue/gold heraldry)
  ctx.beginPath();
  ctx.moveTo(x + S * 0.005, y);
  ctx.lineTo(x + pw, y + ph * 0.5);
  ctx.lineTo(x + S * 0.005, y + ph);
  ctx.closePath();
  ctx.fillStyle = "#2E6AC4";
  ctx.fill();
  ctx.strokeStyle = "#F2C957";
  ctx.lineWidth = Math.max(1.2, S * 0.007);
  ctx.stroke();

  // Gold stripe
  ctx.beginPath();
  ctx.moveTo(x + S * 0.012, y + ph * 0.36);
  ctx.lineTo(x + pw * 0.65, y + ph * 0.5);
  ctx.lineTo(x + S * 0.012, y + ph * 0.64);
  ctx.closePath();
  ctx.fillStyle = "#F8DC78";
  ctx.fill();
}

function drawRoadPath(ctx, S, pathFn) {
  const rw = S * 0.145;
  ctx.save();
  ctx.lineCap = "butt";
  ctx.lineJoin = "round";

  // Recessed shadow lip
  ctx.beginPath();
  pathFn(ctx);
  ctx.strokeStyle = "rgba(38, 56, 18, 0.36)";
  ctx.lineWidth = rw + S * 0.032;
  ctx.stroke();

  // Earth curb
  ctx.beginPath();
  pathFn(ctx);
  ctx.strokeStyle = PALETTE.roadEdge;
  ctx.lineWidth = rw + S * 0.016;
  ctx.stroke();

  // Main sandy road
  ctx.beginPath();
  pathFn(ctx);
  ctx.strokeStyle = PALETTE.road;
  ctx.lineWidth = rw;
  ctx.stroke();

  // Center sunlit track
  ctx.beginPath();
  pathFn(ctx);
  ctx.strokeStyle = PALETTE.roadHi;
  ctx.lineWidth = rw * 0.34;
  ctx.setLineDash([S * 0.035, S * 0.035]);
  ctx.stroke();

  ctx.restore();
}

function drawCityCourtyard(ctx, S, clipFn, wallStrokeFn, towers, houses, hasPennant, pennantPos) {
  // Drop shadow cast onto grass
  drawShadow(ctx, () => {
    ctx.beginPath();
    clipFn(ctx);
    ctx.fillStyle = PALETTE.wallLo;
    ctx.fill();
  }, S * 0.018, S * 0.022, S * 0.03, 0.42);

  // Fill limestone courtyard clipped inside city shape
  ctx.save();
  ctx.beginPath();
  clipFn(ctx);
  ctx.clip();

  const cg = ctx.createLinearGradient(0, 0, S, S);
  cg.addColorStop(0, PALETTE.wallHi);
  cg.addColorStop(0.6, "#DDD3BC");
  cg.addColorStop(1, PALETTE.wall);
  ctx.fillStyle = cg;
  ctx.fillRect(0, 0, S, S);

  // Subtle stone tile paving grid
  ctx.strokeStyle = "rgba(130, 118, 96, 0.18)";
  ctx.lineWidth = Math.max(1, S * 0.004);
  const step = S * 0.065;
  for (let p = step; p < S; p += step) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(S, p);
    ctx.stroke();
  }
  ctx.restore();

  // Wall outer rim
  if (wallStrokeFn) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    wallStrokeFn(ctx);
    ctx.strokeStyle = PALETTE.wallDark;
    ctx.lineWidth = S * 0.056;
    ctx.stroke();

    ctx.beginPath();
    wallStrokeFn(ctx);
    ctx.strokeStyle = PALETTE.wallHi;
    ctx.lineWidth = S * 0.038;
    ctx.stroke();

    ctx.beginPath();
    wallStrokeFn(ctx);
    ctx.strokeStyle = PALETTE.wallLo;
    ctx.lineWidth = S * 0.022;
    ctx.setLineDash([S * 0.024, S * 0.022]);
    ctx.stroke();
    ctx.restore();
  }

  // Houses inside city
  for (const h of houses) {
    drawHouse(ctx, h[0] * S, h[1] * S, h[2] * S, h[3] * S, Boolean(h[4]));
  }

  // Wall watchtowers
  for (const t of towers) {
    drawTower(ctx, t[0] * S, t[1] * S, S * 0.032);
  }

  if (hasPennant && pennantPos) {
    drawPennant(ctx, pennantPos[0] * S, pennantPos[1] * S, S);
  }
}

function drawCityCap(ctx, S, dir, hasPennant = false) {
  ctx.save();
  ctx.translate(S / 2, S / 2);
  ctx.rotate((dir * Math.PI) / 2);
  ctx.translate(-S / 2, -S / 2);

  drawCityCourtyard(
    ctx,
    S,
    (c) => {
      c.moveTo(0, 0);
      c.lineTo(S, 0);
      c.lineTo(S, S * 0.09);
      c.quadraticCurveTo(S * 0.5, S * 0.44, 0, S * 0.09);
      c.closePath();
    },
    (c) => {
      c.moveTo(0, S * 0.09);
      c.quadraticCurveTo(S * 0.5, S * 0.44, S, S * 0.09);
    },
    [[0.26, 0.22], [0.74, 0.22]],
    [
      [0.34, 0.05, 0.14, 0.10, false],
      [0.54, 0.06, 0.13, 0.095, true],
      [0.44, 0.16, 0.12, 0.085, false],
    ],
    hasPennant,
    [0.64, 0.11]
  );

  ctx.restore();
}

function drawCornerCity(ctx, S, hasPennant, tightForRoad) {
  const cx = tightForRoad ? 0.50 : 0.40;
  const cy = tightForRoad ? 0.50 : 0.60;
  drawCityCourtyard(
    ctx,
    S,
    (c) => {
      c.moveTo(0, 0);
      c.lineTo(S, 0);
      c.lineTo(S, S);
      c.quadraticCurveTo(S * cx, S * cy, 0, 0);
      c.closePath();
    },
    (c) => {
      c.moveTo(0, 0);
      c.quadraticCurveTo(S * cx, S * cy, S, S);
    },
    tightForRoad ? [[0.30, 0.26], [0.74, 0.70]] : [[0.25, 0.30], [0.70, 0.75]],
    [
      [0.52, 0.08, 0.13, 0.095, false],
      [0.74, 0.09, 0.13, 0.095, true],
      [0.62, 0.24, 0.14, 0.10, false],
      [0.80, 0.28, 0.12, 0.09, false],
      [0.74, 0.46, 0.13, 0.095, true],
    ],
    hasPennant,
    [0.46, 0.16]
  );
}

function drawBridgeCity(ctx, S, hasPennant) {
  drawCityCourtyard(
    ctx,
    S,
    (c) => {
      c.moveTo(0, S * 0.16);
      c.quadraticCurveTo(S * 0.5, S * 0.30, S, S * 0.16);
      c.lineTo(S, S * 0.84);
      c.quadraticCurveTo(S * 0.5, S * 0.70, 0, S * 0.84);
      c.closePath();
    },
    (c) => {
      c.moveTo(0, S * 0.16);
      c.quadraticCurveTo(S * 0.5, S * 0.30, S, S * 0.16);
      c.moveTo(0, S * 0.84);
      c.quadraticCurveTo(S * 0.5, S * 0.70, S, S * 0.84);
    },
    [[0.25, 0.21], [0.75, 0.21], [0.25, 0.79], [0.75, 0.79]],
    [
      [0.14, 0.38, 0.14, 0.10, false],
      [0.34, 0.44, 0.14, 0.10, true],
      [0.54, 0.38, 0.14, 0.10, false],
      [0.72, 0.48, 0.14, 0.10, true],
    ],
    hasPennant,
    [0.46, 0.32]
  );
}

function drawThreeSidedCity(ctx, S, hasPennant, hasRoadS) {
  drawCityCourtyard(
    ctx,
    S,
    (c) => {
      c.moveTo(0, 0);
      c.lineTo(S, 0);
      c.lineTo(S, S * 0.76);
      c.lineTo(0, S * 0.76);
      c.closePath();
    },
    (c) => {
      c.moveTo(0, S * 0.76);
      c.lineTo(S, S * 0.76);
    },
    hasRoadS ? [[0.36, 0.76], [0.64, 0.76]] : [[0.25, 0.76], [0.75, 0.76]],
    [
      [0.12, 0.12, 0.14, 0.10, false],
      [0.36, 0.10, 0.14, 0.10, true],
      [0.62, 0.12, 0.14, 0.10, false],
      [0.20, 0.34, 0.14, 0.10, true],
      [0.44, 0.36, 0.15, 0.105, false],
      [0.70, 0.34, 0.14, 0.10, false],
      [0.16, 0.56, 0.13, 0.095, false],
      [0.68, 0.56, 0.13, 0.095, true],
    ],
    hasPennant,
    [0.52, 0.16]
  );

  if (hasRoadS) {
    // Timber gatehouse over southern road entry
    ctx.fillStyle = "#B88C54";
    ctx.fillRect(S * 0.42, S * 0.70, S * 0.16, S * 0.11);
    ctx.strokeStyle = "#6E4F2C";
    ctx.lineWidth = Math.max(1.2, S * 0.006);
    ctx.strokeRect(S * 0.42, S * 0.70, S * 0.16, S * 0.11);
  }
}

function drawFullCitadel(ctx, S) {
  drawCityCourtyard(
    ctx,
    S,
    (c) => {
      c.rect(0, 0, S, S);
    },
    null,
    [[0.22, 0.22], [0.78, 0.22], [0.22, 0.78], [0.78, 0.78]],
    [
      [0.12, 0.38, 0.14, 0.10, false],
      [0.74, 0.38, 0.14, 0.10, true],
      [0.38, 0.12, 0.14, 0.10, true],
      [0.38, 0.74, 0.14, 0.10, false],
      [0.38, 0.38, 0.24, 0.18, false],
    ],
    true,
    [0.56, 0.28]
  );
}

function drawCloister(ctx, S) {
  const cx = S * 0.5;
  const cy = S * 0.5;
  const bw = S * 0.34;
  const bh = S * 0.30;

  // Courtyard wall shadow
  drawShadow(ctx, () => {
    ctx.fillStyle = PALETTE.wallLo;
    ctx.fillRect(cx - bw * 0.62, cy - bh * 0.62, bw * 1.24, bh * 1.24);
  }, S * 0.018, S * 0.022, S * 0.028, 0.45);

  // Courtyard stone enclosure
  ctx.fillStyle = "#E6DEC9";
  ctx.fillRect(cx - bw * 0.62, cy - bh * 0.62, bw * 1.24, bh * 1.24);
  ctx.strokeStyle = PALETTE.wallLo;
  ctx.lineWidth = Math.max(1.5, S * 0.014);
  ctx.strokeRect(cx - bw * 0.62, cy - bh * 0.62, bw * 1.24, bh * 1.24);

  // Main chapel body
  drawHouse(ctx, cx - bw * 0.44, cy - bh * 0.34, bw * 0.88, bh * 0.72, false);

  // White steeple tower
  const tw = S * 0.09;
  const th = S * 0.12;
  drawShadow(ctx, () => {
    ctx.fillStyle = "#FFF";
    ctx.fillRect(cx - tw / 2, cy - bh * 0.58, tw, th);
  }, S * 0.012, S * 0.014, S * 0.016, 0.4);
  ctx.fillStyle = "#F7F3E8";
  ctx.fillRect(cx - tw / 2, cy - bh * 0.58, tw, th);
  ctx.strokeStyle = "#9C9078";
  ctx.lineWidth = Math.max(1, S * 0.005);
  ctx.strokeRect(cx - tw / 2, cy - bh * 0.58, tw, th);

  // Spire roof
  ctx.beginPath();
  ctx.moveTo(cx, cy - bh * 0.86);
  ctx.lineTo(cx + tw * 0.68, cy - bh * 0.55);
  ctx.lineTo(cx - tw * 0.68, cy - bh * 0.55);
  ctx.closePath();
  ctx.fillStyle = PALETTE.roof;
  ctx.fill();

  // Golden cross
  ctx.strokeStyle = "#E8BA3C";
  ctx.lineWidth = Math.max(1.5, S * 0.008);
  ctx.beginPath();
  ctx.moveTo(cx, cy - bh * 1.02);
  ctx.lineTo(cx, cy - bh * 0.82);
  ctx.moveTo(cx - S * 0.016, cy - bh * 0.94);
  ctx.lineTo(cx + S * 0.016, cy - bh * 0.94);
  ctx.stroke();
}

function drawJunctionPlaza(ctx, S) {
  drawShadow(ctx, () => {
    ctx.beginPath();
    ctx.arc(S * 0.5, S * 0.5, S * 0.095, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.roadEdge;
    ctx.fill();
  }, S * 0.01, S * 0.012, S * 0.015, 0.35);

  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, S * 0.095, 0, Math.PI * 2);
  ctx.fillStyle = "#DEC28E";
  ctx.fill();
  ctx.strokeStyle = PALETTE.roadEdge;
  ctx.lineWidth = Math.max(1.2, S * 0.008);
  ctx.stroke();

  // Little signpost
  ctx.fillStyle = "#6B492A";
  ctx.fillRect(S * 0.58, S * 0.36, S * 0.014, S * 0.065);
  ctx.fillStyle = "#E8D2A4";
  ctx.fillRect(S * 0.57, S * 0.365, S * 0.05, S * 0.02);
}

/** Render an unrotated base tile of size SxS onto a canvas */
export function getTileCanvas(typeId, rot = 0, size = 128) {
  const r = ((rot % 4) + 4) % 4;
  const key = `${typeId}:${r}:${size}`;
  if (tileCache.has(key)) return tileCache.get(key);

  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  // Rotate base artwork (except we apply bevel after rotation so light stays top-left!)
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate((r * Math.PI) / 2);
  ctx.translate(-size / 2, -size / 2);
  drawBaseTileArt(ctx, typeId, size);
  ctx.restore();

  // Consistent top-left lit bevel regardless of tile rotation!
  const bw = Math.max(2, size * 0.022);
  ctx.fillStyle = "rgba(255, 255, 240, 0.30)";
  ctx.fillRect(0, 0, size, bw);
  ctx.fillRect(0, 0, bw, size);
  ctx.fillStyle = "rgba(18, 28, 10, 0.34)";
  ctx.fillRect(0, size - bw, size, bw);
  ctx.fillRect(size - bw, 0, bw, size);

  // Subtle hairline seam
  ctx.strokeStyle = "rgba(25, 34, 15, 0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, size - 1, size - 1);

  tileCache.set(key, c);
  return c;
}

function drawBaseTileArt(ctx, typeId, S) {
  const rng = createRng(hashStr("tile_" + typeId));

  // 1. Meadow grass base
  const gg = ctx.createLinearGradient(0, 0, S, S);
  gg.addColorStop(0, PALETTE.grassHi);
  gg.addColorStop(0.55, PALETTE.grass);
  gg.addColorStop(1, PALETTE.grassLo);
  ctx.fillStyle = gg;
  ctx.fillRect(0, 0, S, S);

  // Subtle grass flecks & wildflowers
  for (let i = 0; i < 24; i++) {
    const gx = rng() * S;
    const gy = rng() * S;
    ctx.fillStyle = rng() > 0.5 ? "rgba(180, 232, 100, 0.25)" : "rgba(62, 108, 34, 0.2)";
    ctx.fillRect(gx, gy, S * 0.012, S * 0.022);
  }
  for (let i = 0; i < 6; i++) {
    const fx = (0.12 + rng() * 0.76) * S;
    const fy = (0.12 + rng() * 0.76) * S;
    ctx.beginPath();
    ctx.arc(fx, fy, S * 0.008, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? "#FFF4B8" : "#FFFFFF";
    ctx.fill();
  }

  // 2. Roads (drawn under cities & cloister so they enter gates/courtyards cleanly)
  switch (typeId) {
    case "A":
      drawRoadPath(ctx, S, (c) => { c.moveTo(S * 0.5, S); c.lineTo(S * 0.5, S * 0.65); });
      break;
    case "D":
      drawRoadPath(ctx, S, (c) => { c.moveTo(0, S * 0.5); c.lineTo(S, S * 0.5); });
      break;
    case "J":
      drawRoadPath(ctx, S, (c) => { c.moveTo(S, S * 0.5); c.quadraticCurveTo(S * 0.5, S * 0.5, S * 0.5, S); });
      break;
    case "K":
    case "O":
    case "P":
    case "V":
      drawRoadPath(ctx, S, (c) => { c.moveTo(0, S * 0.5); c.quadraticCurveTo(S * 0.5, S * 0.5, S * 0.5, S); });
      break;
    case "L":
    case "W":
      drawRoadPath(ctx, S, (c) => {
        c.moveTo(0, S * 0.5); c.lineTo(S, S * 0.5);
        c.moveTo(S * 0.5, S * 0.5); c.lineTo(S * 0.5, S);
      });
      break;
    case "S":
    case "T":
      drawRoadPath(ctx, S, (c) => { c.moveTo(S * 0.5, S * 0.75); c.lineTo(S * 0.5, S); });
      break;
    case "U":
      drawRoadPath(ctx, S, (c) => { c.moveTo(S * 0.5, 0); c.lineTo(S * 0.5, S); });
      break;
    case "X":
      drawRoadPath(ctx, S, (c) => {
        c.moveTo(0, S * 0.5); c.lineTo(S, S * 0.5);
        c.moveTo(S * 0.5, 0); c.lineTo(S * 0.5, S);
      });
      break;
  }

  // 3. Cities
  switch (typeId) {
    case "C": drawFullCitadel(ctx, S); break;
    case "D":
    case "E":
    case "J":
    case "K":
    case "L":
      drawCityCap(ctx, S, 0, false);
      break;
    case "F": drawBridgeCity(ctx, S, true); break;
    case "G": drawBridgeCity(ctx, S, false); break;
    case "H":
      drawCityCap(ctx, S, 0, false);
      drawCityCap(ctx, S, 2, false);
      break;
    case "I":
      drawCityCap(ctx, S, 0, false);
      drawCityCap(ctx, S, 1, false);
      break;
    case "M": drawCornerCity(ctx, S, true, false); break;
    case "N": drawCornerCity(ctx, S, false, false); break;
    case "O": drawCornerCity(ctx, S, true, true); break;
    case "P": drawCornerCity(ctx, S, false, true); break;
    case "Q": drawThreeSidedCity(ctx, S, true, false); break;
    case "R": drawThreeSidedCity(ctx, S, false, false); break;
    case "S": drawThreeSidedCity(ctx, S, true, true); break;
    case "T": drawThreeSidedCity(ctx, S, false, true); break;
  }

  // 4. Junction plazas & cloisters
  if (typeId === "L" || typeId === "W" || typeId === "X") {
    drawJunctionPlaza(ctx, S);
  }
  if (typeId === "A" || typeId === "B") {
    drawCloister(ctx, S);
  }

  // 5. Decorative storybook trees in safe field spots
  const treeSpots = {
    A: [[0.18, 0.22, 0.06, 0], [0.82, 0.20, 0.055, 1], [0.18, 0.78, 0.055, 0], [0.82, 0.76, 0.05, 0]],
    B: [[0.18, 0.20, 0.06, 0], [0.84, 0.20, 0.055, 1], [0.18, 0.82, 0.055, 0], [0.82, 0.80, 0.06, 0]],
    D: [[0.18, 0.78, 0.06, 0], [0.80, 0.78, 0.055, 1]],
    E: [[0.22, 0.62, 0.065, 0], [0.76, 0.66, 0.06, 0], [0.50, 0.82, 0.055, 1]],
    F: [[0.50, 0.10, 0.036, 0], [0.50, 0.90, 0.036, 0]],
    G: [[0.50, 0.10, 0.036, 0], [0.50, 0.90, 0.036, 0]],
    H: [[0.18, 0.50, 0.055, 0], [0.82, 0.50, 0.05, 1]],
    I: [[0.22, 0.76, 0.065, 0], [0.46, 0.76, 0.05, 1]],
    J: [[0.20, 0.58, 0.06, 0], [0.24, 0.82, 0.05, 1]],
    K: [[0.80, 0.58, 0.06, 0], [0.78, 0.82, 0.05, 1]],
    M: [[0.18, 0.76, 0.065, 0], [0.40, 0.84, 0.05, 1]],
    N: [[0.18, 0.76, 0.065, 0], [0.40, 0.84, 0.05, 1]],
    Q: [[0.22, 0.89, 0.04, 0], [0.78, 0.89, 0.04, 1]],
    R: [[0.22, 0.89, 0.04, 0], [0.78, 0.89, 0.04, 1]],
    U: [[0.22, 0.24, 0.065, 0], [0.78, 0.26, 0.055, 1], [0.24, 0.78, 0.055, 1], [0.78, 0.76, 0.06, 0]],
    V: [[0.28, 0.24, 0.065, 0], [0.76, 0.26, 0.06, 0], [0.76, 0.74, 0.055, 1], [0.18, 0.82, 0.05, 0]],
    W: [[0.24, 0.22, 0.06, 0], [0.76, 0.22, 0.055, 1], [0.80, 0.80, 0.05, 0], [0.20, 0.80, 0.05, 0]],
    X: [[0.20, 0.20, 0.055, 0], [0.80, 0.20, 0.05, 1], [0.80, 0.80, 0.055, 0], [0.20, 0.80, 0.05, 0]],
  };
  const spots = treeSpots[typeId] || [];
  for (const [tx, ty, tr, kind] of spots) {
    if (kind === 1) drawSpruce(ctx, tx * S, ty * S, tr * S);
    else drawRoundTree(ctx, tx * S, ty * S, tr * S);
  }
}

/** Draw a 3D-shaded Phase-1 follower pawn at (cx, cy) with radius r */
export function drawFollower(ctx, cx, cy, r, colorObj, isFarmer = false) {
  ctx.save();
  ctx.translate(cx, cy);
  if (isFarmer) {
    // Farmers lie on their side
    ctx.rotate(Math.PI / 2);
  }

  // Drop shadow
  drawShadow(ctx, () => {
    ctx.beginPath();
    ctx.ellipse(0, r * 0.15, r * 0.78, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#000";
    ctx.fill();
  }, r * 0.18, r * 0.24, r * 0.35, 0.48);

  // Pawn silhouette path
  const pawnPath = () => {
    ctx.beginPath();
    // Head
    ctx.arc(0, -r * 0.56, r * 0.34, Math.PI * 0.85, Math.PI * 0.15, false);
    // Right arm/shoulder
    ctx.quadraticCurveTo(r * 0.78, -r * 0.28, r * 0.62, r * 0.08);
    // Right body flare
    ctx.lineTo(r * 0.56, r * 0.86);
    // Base
    ctx.quadraticCurveTo(0, r * 1.0, -r * 0.56, r * 0.86);
    // Left body flare
    ctx.lineTo(-r * 0.62, r * 0.08);
    // Left arm/shoulder
    ctx.quadraticCurveTo(-r * 0.78, -r * 0.28, -r * 0.30, -r * 0.42);
    ctx.closePath();
  };

  const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.55, r * 0.05, 0, 0, r * 1.3);
  grad.addColorStop(0, colorObj.light);
  grad.addColorStop(0.55, colorObj.fill);
  grad.addColorStop(1, colorObj.dark);

  pawnPath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = colorObj.dark;
  ctx.lineWidth = Math.max(1.2, r * 0.12);
  ctx.stroke();

  // Specular highlight on head
  ctx.beginPath();
  ctx.arc(-r * 0.11, -r * 0.66, r * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fill();

  ctx.restore();
}
