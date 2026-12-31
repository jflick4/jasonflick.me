import { TILE_BY_ID, rotateAnchor } from "./tiles.js";
import { getTileCanvas, drawFollower } from "./renderer.js";

export { drawFollower };

const atlasState = {
  img: null,
  manifest: null,
  ready: false,
  loading: null,
};

export function loadOttawaAtlas(
  atlasUrl = "./assets/ottawa_atlas.webp",
  manifestUrl = "./assets/ottawa_atlas_manifest.json"
) {
  if (atlasState.ready) return Promise.resolve(atlasState);
  if (atlasState.loading) return atlasState.loading;
  atlasState.loading = Promise.all([
    fetch(manifestUrl).then((r) => {
      if (!r.ok) throw new Error(`Manifest fetch failed: ${r.status}`);
      return r.json();
    }),
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = (e) => reject(e);
      img.src = atlasUrl;
    }),
  ]).then(([manifest, img]) => {
    atlasState.manifest = manifest;
    atlasState.img = img;
    atlasState.ready = true;
    return atlasState;
  });
  return atlasState.loading;
}

export function isOttawaReady() {
  return atlasState.ready;
}

/** Draw an upright red Canadian maple-leaf pennant (never rotated with the tile) */
export function drawUprightPennant(ctx, cx, cy, size) {
  const w = Math.max(12, size * 0.175);
  const h = w * 1.24;
  ctx.save();
  ctx.translate(cx, cy);

  // Drop shadow
  ctx.fillStyle = "rgba(10,12,18,0.48)";
  ctx.beginPath();
  ctx.moveTo(-w * 0.5 + 2, -h * 0.45 + 2.5);
  ctx.lineTo(w * 0.5 + 2, -h * 0.45 + 2.5);
  ctx.lineTo(w * 0.5 + 2, h * 0.12 + 2.5);
  ctx.lineTo(2, h * 0.55 + 2.5);
  ctx.lineTo(-w * 0.5 + 2, h * 0.12 + 2.5);
  ctx.closePath();
  ctx.fill();

  // Shield fill (rich Canadian red gradient)
  const g = ctx.createLinearGradient(0, -h * 0.5, 0, h * 0.55);
  g.addColorStop(0, "#d92b2b");
  g.addColorStop(1, "#8f1317");
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, -h * 0.45);
  ctx.lineTo(w * 0.5, -h * 0.45);
  ctx.lineTo(w * 0.5, h * 0.12);
  ctx.lineTo(0, h * 0.55);
  ctx.lineTo(-w * 0.5, h * 0.12);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, size * 0.015);
  ctx.strokeStyle = "#f4dca0";
  ctx.stroke();

  // Crisp white maple-leaf silhouette in center
  const s = w * 0.34;
  ctx.fillStyle = "#fff9ef";
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.95);
  ctx.lineTo(s * 0.24, -s * 0.35);
  ctx.lineTo(s * 0.85, -s * 0.45);
  ctx.lineTo(s * 0.58, s * 0.05);
  ctx.lineTo(s * 0.88, s * 0.32);
  ctx.lineTo(s * 0.22, s * 0.35);
  ctx.lineTo(s * 0.1, s * 0.85);
  ctx.lineTo(-s * 0.1, s * 0.85);
  ctx.lineTo(-s * 0.22, s * 0.35);
  ctx.lineTo(-s * 0.88, s * 0.32);
  ctx.lineTo(-s * 0.58, s * 0.05);
  ctx.lineTo(-s * 0.85, -s * 0.45);
  ctx.lineTo(-s * 0.24, -s * 0.35);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/** Consistent top-left tabletop bevel applied AFTER rotation */
function drawTileBevel(ctx, x, y, size) {
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = Math.max(1, size * 0.018);
  ctx.beginPath();
  ctx.moveTo(x + 1, y + size - 1);
  ctx.lineTo(x + 1, y + 1);
  ctx.lineTo(x + size - 1, y + 1);
  ctx.stroke();

  ctx.strokeStyle = "rgba(18,14,10,0.42)";
  ctx.beginPath();
  ctx.moveTo(x + size - 1, y + 1);
  ctx.lineTo(x + size - 1, y + size - 1);
  ctx.lineTo(x + 1, y + size - 1);
  ctx.stroke();
  ctx.restore();
}

/** Fallback storybook vector overlay for River tiles R1-R11 */
function drawStorybookRiver(ctx, typeId, rot, x, y, size) {
  const def = TILE_BY_ID[typeId];
  // Draw base storybook fields/cities/roads/cloister via drawStorybookTile if non-river, or simple river vector
  const cv = getTileCanvas(typeId, rot, Math.max(128, Math.ceil(size))); ctx.drawImage(cv, x, y, size, size);
  if (!def || !def.isRiver) return;

  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.rotate((rot * Math.PI) / 2);
  ctx.translate(-size / 2, -size / 2);

  const S = size;
  const edgeMid = [
    [S * 0.5, 0],
    [S, S * 0.5],
    [S * 0.5, S],
    [0, S * 0.5],
  ];
  const rEdges = def.riverEdges || [];

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const drawChannel = (width, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    if (rEdges.length === 1) {
      const [ex, ey] = edgeMid[rEdges[0]];
      ctx.moveTo(ex, ey);
      ctx.lineTo(S * 0.5, S * 0.5);
    } else if (rEdges.length === 2) {
      const [ax, ay] = edgeMid[rEdges[0]];
      const [bx, by] = edgeMid[rEdges[1]];
      ctx.moveTo(ax, ay);
      if ((rEdges[0] + 2) % 4 === rEdges[1]) {
        ctx.lineTo(bx, by);
      } else {
        ctx.quadraticCurveTo(S * 0.5, S * 0.5, bx, by);
      }
    }
    ctx.stroke();
  };

  drawChannel(S * 0.28, "#8c8373"); // stone embankment
  drawChannel(S * 0.22, "#2f6b8a"); // deep canal water
  drawChannel(S * 0.14, "#4b95b5"); // lighter center shimmer

  if (def.isRiverSpring) {
    ctx.fillStyle = "#3a7f9e";
    ctx.beginPath();
    ctx.arc(S * 0.5, S * 0.45, S * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8c8373";
    ctx.lineWidth = S * 0.03;
    ctx.stroke();
  } else if (def.isRiverLake) {
    ctx.fillStyle = "#2d6d8d";
    ctx.beginPath();
    ctx.ellipse(S * 0.5, S * 0.56, S * 0.30, S * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8c8373";
    ctx.lineWidth = S * 0.03;
    ctx.stroke();
  }

  ctx.restore();
}

export function drawTileThemed(ctx, typeId, rot, x, y, size, opts = {}) {
  const theme = opts.theme || "ottawa";
  const ghost = Boolean(opts.ghost);
  const def = TILE_BY_ID[typeId];

  if (theme === "ottawa" && atlasState.ready && atlasState.manifest.tiles[typeId]) {
    const slot = atlasState.manifest.tiles[typeId];
    const ts = atlasState.manifest.tileSize;
    ctx.save();
    if (ghost) ctx.globalAlpha = opts.alpha ?? 0.78;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    ctx.save();
    ctx.translate(x + size / 2, y + size / 2);
    ctx.rotate((rot * Math.PI) / 2);
    ctx.drawImage(
      atlasState.img,
      slot.col * ts,
      slot.row * ts,
      ts,
      ts,
      -size / 2,
      -size / 2,
      size,
      size
    );
    ctx.restore();

    drawTileBevel(ctx, x, y, size);

    // Draw upright pennant if this tile has one
    if (def && def.pennantAnchor) {
      const [ax, ay] = rotateAnchor(def.pennantAnchor, rot);
      drawUprightPennant(ctx, x + ax * size, y + ay * size, size);
    }

    ctx.restore();
    return;
  }

  // Storybook vector fallback (including River vector overlay)
  if (def && def.isRiver) {
    ctx.save();
    if (ghost) ctx.globalAlpha = opts.alpha ?? 0.72;
    drawStorybookRiver(ctx, typeId, rot, x, y, size);
    ctx.restore();
  } else {
    ctx.save(); if (ghost) ctx.globalAlpha = opts.alpha ?? 0.72; const cv = getTileCanvas(typeId, rot, Math.max(128, Math.ceil(size))); ctx.drawImage(cv, x, y, size, size); ctx.restore();
  }
}
