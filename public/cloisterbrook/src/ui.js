import { GAME_NAME, PLAYER_COLORS } from "./constants.js";
import { GameEngine } from "./engine.js";
import { TILE_BY_ID } from "./tiles.js";
import { drawFollower, drawTileThemed, loadOttawaAtlas } from "./ottawa_renderer.js";

const TILE_PX = 104;

const state = {
  engine: null,
  theme: "ottawa",
  camX: 0,
  camY: 0,
  zoom: 1,
  currentRot: 0,
  selectedSpot: null,
  hoverSpot: null,
  // Board panning state
  isPanning: false,
  panMoved: false,
  panStartX: 0,
  panStartY: 0,
  camStartX: 0,
  camStartY: 0,
  // Tile drag-and-drop state (pointer-driven for mouse + touch!)
  tileDrag: {
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    clientX: 0,
    clientY: 0,
    moved: false,
    overBoard: false,
    snapCell: null, // { x, y, legal }
  },
  lastTapTime: 0,
  lastTapKey: null,
};

const boardCanvas = document.getElementById("board-canvas");
const ctx = boardCanvas.getContext("2d");
const previewCanvas = document.getElementById("preview-canvas");
const pctx = previewCanvas.getContext("2d");
const toastEl = document.getElementById("toast");

document.getElementById("game-title").textContent = GAME_NAME;
document.getElementById("setup-title").textContent = `New ${GAME_NAME} Game`;

// Load photorealistic Ottawa atlas immediately and re-render once ready
loadOttawaAtlas("./assets/ottawa_atlas.webp", "./assets/ottawa_atlas_manifest.json")
  .then(() => {
    render();
    renderPreview();
  })
  .catch((err) => {
    console.warn("Ottawa atlas failed to load, falling back to Storybook:", err);
    state.theme = "storybook";
    syncThemeButtons();
    render();
    renderPreview();
  });

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
}

function syncThemeButtons() {
  document.getElementById("theme-ottawa").classList.toggle("active", state.theme === "ottawa");
  document.getElementById("theme-storybook").classList.toggle("active", state.theme === "storybook");
}

document.getElementById("theme-ottawa").addEventListener("click", () => {
  state.theme = "ottawa";
  syncThemeButtons();
  render();
  renderPreview();
});
document.getElementById("theme-storybook").addEventListener("click", () => {
  state.theme = "storybook";
  syncThemeButtons();
  render();
  renderPreview();
});

function resizeCanvas() {
  const rect = boardCanvas.parentElement.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  boardCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
  boardCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  render();
}
window.addEventListener("resize", resizeCanvas);

function worldToScreen(wx, wy) {
  const rect = boardCanvas.getBoundingClientRect();
  return {
    sx: rect.width / 2 + (wx - state.camX) * state.zoom,
    sy: rect.height / 2 + (wy - state.camY) * state.zoom,
  };
}

function screenToWorld(sx, sy) {
  const rect = boardCanvas.getBoundingClientRect();
  return {
    wx: (sx - rect.width / 2) / state.zoom + state.camX,
    wy: (sy - rect.height / 2) / state.zoom + state.camY,
  };
}

function clientToGrid(clientX, clientY) {
  const rect = boardCanvas.getBoundingClientRect();
  const inside =
    clientX >= rect.left &&
    clientX <= rect.right &&
    clientY >= rect.top &&
    clientY <= rect.bottom;
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  const { wx, wy } = screenToWorld(sx, sy);
  return {
    inside,
    sx,
    sy,
    gx: Math.floor(wx / TILE_PX),
    gy: Math.floor(wy / TILE_PX),
  };
}

function fitBoard() {
  if (!state.engine || state.engine.board.size === 0) return;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const t of state.engine.board.values()) {
    minX = Math.min(minX, t.x);
    maxX = Math.max(maxX, t.x);
    minY = Math.min(minY, t.y);
    maxY = Math.max(maxY, t.y);
  }
  const rect = boardCanvas.getBoundingClientRect();
  const cols = maxX - minX + 3;
  const rows = maxY - minY + 3;
  state.camX = ((minX + maxX + 1) / 2) * TILE_PX;
  state.camY = ((minY + maxY + 1) / 2) * TILE_PX;
  state.zoom = Math.max(0.35, Math.min(1.25, Math.min(rect.width / (cols * TILE_PX), rect.height / (rows * TILE_PX))));
  render();
}

function startGame(playerNames, seed = Date.now(), enableRiver = true) {
  state.engine = new GameEngine({ players: playerNames, seed, enableRiver });
  state.currentRot = 0;
  state.selectedSpot = null;
  state.hoverSpot = null;
  state.tileDrag.active = false;
  state.tileDrag.snapCell = null;
  document.getElementById("setup-modal").classList.add("hidden");
  document.getElementById("gameover-modal").classList.add("hidden");
  autoPickFirstValidRotation();
  fitBoard();
  updateUI();
  render();
}

function autoPickFirstValidRotation() {
  const g = state.engine;
  if (!g || g.phase !== "place_tile") return;
  for (let r = 0; r < 4; r++) {
    const rot = (state.currentRot + r) % 4;
    if (g.getLegalSpotsForRotation(g.currentTile, rot).length > 0) {
      state.currentRot = rot;
      return;
    }
  }
}

function rotateCurrentTile(delta = 1) {
  const g = state.engine;
  if (!g || g.phase !== "place_tile") return;
  state.currentRot = (state.currentRot + delta + 4) % 4;
  // Re-validate drag snap cell live if dragging
  if (state.tileDrag.active && state.tileDrag.snapCell) {
    const { x, y } = state.tileDrag.snapCell;
    state.tileDrag.snapCell.legal = g.canPlaceTile(g.currentTile, x, y, state.currentRot);
  }
  if (state.selectedSpot && !g.canPlaceTile(g.currentTile, state.selectedSpot.x, state.selectedSpot.y, state.currentRot)) {
    state.selectedSpot = null;
  }
  updateUI();
  render();
}

function confirmSelectedTile() {
  const g = state.engine;
  if (!g || g.phase !== "place_tile" || !state.selectedSpot) return;
  if (!g.canPlaceTile(g.currentTile, state.selectedSpot.x, state.selectedSpot.y, state.currentRot)) return;
  g.placeTile(state.selectedSpot.x, state.selectedSpot.y, state.currentRot);
  state.selectedSpot = null;
  if (g.getLegalFollowerPlacements().length === 0) {
    const events = g.skipFollower();
    announceScoring(events);
    autoPickFirstValidRotation();
  }
  updateUI();
  render();
}

function announceScoring(events) {
  if (!events || events.length === 0) return;
  const g = state.engine;
  const parts = events.map((ev) => {
    const names = ev.winners.map((id) => g.players[id].name).join(" & ");
    const label = ev.kind === "city" ? "city" : ev.kind === "road" ? "road" : "basilica";
    return `${names} +${ev.points} (${label})`;
  });
  showToast(parts.join(" · "));
}

function updateUI() {
  const g = state.engine;
  if (!g) return;
  const p = g.players[g.currentPlayer];

  document.getElementById("tiles-left-pill").textContent = `Tiles left: ${g.deck.length + (g.currentTile ? 1 : 0)}`;
  document.getElementById("turn-pill").textContent = `Turn ${g.turnNumber}`;

  document.getElementById("turn-dot").style.background = p.color.fill;
  document.getElementById("turn-player").textContent = p.name;

  const tileCard = document.getElementById("tile-card");
  const followerCard = document.getElementById("follower-card");

  if (g.phase === "place_tile") {
    document.getElementById("turn-step").textContent = state.selectedSpot
      ? "Double-tap tile or click Confirm to lock it in"
      : "Drag tile onto board, or tap a green spot";
    tileCard.style.display = "block";
    followerCard.style.display = "none";
    const def = TILE_BY_ID[g.currentTile];
    const riverTag = def.isRiver ? " · Rideau Canal" : "";
    document.getElementById("tile-name").textContent = `${def.id}: ${def.name}${riverTag}`;
    const legalCount = g.getLegalSpotsForRotation(g.currentTile, state.currentRot).length;
    document.getElementById("tile-hint").textContent = legalCount > 0
      ? `${legalCount} legal spot${legalCount === 1 ? "" : "s"} at this rotation. Drag onto board (wheel/R rotates).`
      : "No legal spots at this rotation — tap or press R to rotate.";
    document.getElementById("btn-confirm-tile").disabled = !state.selectedSpot;
    renderPreview();
  } else if (g.phase === "place_follower") {
    document.getElementById("turn-step").textContent = `Step 2: Place a follower (${p.followers} left) or skip`;
    tileCard.style.display = "none";
    followerCard.style.display = "block";
    const list = document.getElementById("follower-list");
    list.innerHTML = "";
    const opts = g.getLegalFollowerPlacements();
    for (const opt of opts) {
      const btn = document.createElement("button");
      btn.className = "follower-opt";
      btn.innerHTML = `<span>${opt.label}</span><span style="color:#6c6150;font-size:12px;">Claim</span>`;
      btn.addEventListener("click", () => {
        const events = g.placeFollower(opt.kind, opt.localIdx);
        announceScoring(events);
        autoPickFirstValidRotation();
        updateUI();
        render();
      });
      list.appendChild(btn);
    }
  } else if (g.phase === "game_over") {
    document.getElementById("turn-step").textContent = "Game finished!";
    tileCard.style.display = "none";
    followerCard.style.display = "none";
    showGameOverModal();
  }

  const scoreList = document.getElementById("score-list");
  scoreList.innerHTML = "";
  for (const pl of g.players) {
    const row = document.createElement("div");
    row.className = "score-row" + (pl.id === g.currentPlayer && g.phase !== "game_over" ? " active" : "");
    row.innerHTML = `
      <div class="score-left">
        <span class="score-swatch" style="background:${pl.color.fill}"></span>
        <span>${pl.name}</span>
      </div>
      <div class="score-right">
        <span class="followers-badge">${pl.followers} left</span>
        <span class="pts">${pl.score}</span>
      </div>
    `;
    scoreList.appendChild(row);
  }

  const logList = document.getElementById("log-list");
  const scoreLogs = g.log.filter((l) => l.type === "score" || l.type === "discard").slice(-10).reverse();
  if (scoreLogs.length > 0) {
    logList.innerHTML = "";
    for (const entry of scoreLogs) {
      const div = document.createElement("div");
      if (entry.type === "discard") {
        div.textContent = entry.message;
      } else {
        const names = entry.winners.map((id) => g.players[id].name).join(" & ");
        div.textContent = `T${entry.turn}: ${names} +${entry.points} — ${entry.reason}`;
      }
      logList.appendChild(div);
    }
  }
}

function showGameOverModal() {
  const g = state.engine;
  const s = g.endGameSummary;
  const winnerNames = s.winners.map((id) => g.players[id].name).join(" & ");
  document.getElementById("winner-headline").textContent =
    s.winners.length > 1 ? `Tie: ${winnerNames}!` : `${winnerNames} wins!`;
  const table = document.getElementById("breakdown-table");
  table.innerHTML = `
    <thead>
      <tr>
        <th>Player</th><th>Cities</th><th>Roads</th><th>Basilicas</th><th>Farmers</th><th>Total</th>
      </tr>
    </thead>
    <tbody>
      ${s.standings.map((st) => `
        <tr>
          <td><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${st.color.fill};margin-right:6px;"></span>${st.name}</td>
          <td>${st.breakdown.cityComplete + st.breakdown.cityIncomplete}</td>
          <td>${st.breakdown.roadComplete + st.breakdown.roadIncomplete}</td>
          <td>${st.breakdown.cloisterComplete + st.breakdown.cloisterIncomplete}</td>
          <td>${st.breakdown.farmer}</td>
          <td><strong>${st.score}</strong></td>
        </tr>
      `).join("")}
    </tbody>
  `;
  document.getElementById("gameover-modal").classList.remove("hidden");
}

function renderPreview() {
  pctx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
  if (!state.engine || !state.engine.currentTile) return;
  drawTileThemed(pctx, state.engine.currentTile, state.currentRot, 0, 0, previewCanvas.width, {
    theme: state.theme,
  });
}

function render() {
  const rect = boardCanvas.getBoundingClientRect();
  ctx.clearRect(0, 0, rect.width, rect.height);
  const g = state.engine;
  if (!g) return;

  ctx.save();
  ctx.translate(rect.width / 2, rect.height / 2);
  ctx.scale(state.zoom, state.zoom);
  ctx.translate(-state.camX, -state.camY);

  // Subtle tabletop grid
  const viewLeft = state.camX - rect.width / (2 * state.zoom);
  const viewRight = state.camX + rect.width / (2 * state.zoom);
  const viewTop = state.camY - rect.height / (2 * state.zoom);
  const viewBottom = state.camY + rect.height / (2 * state.zoom);
  ctx.strokeStyle = "rgba(255,255,255,0.045)";
  ctx.lineWidth = 1 / state.zoom;
  for (let gx = Math.floor(viewLeft / TILE_PX); gx <= Math.ceil(viewRight / TILE_PX); gx++) {
    ctx.beginPath();
    ctx.moveTo(gx * TILE_PX, viewTop);
    ctx.lineTo(gx * TILE_PX, viewBottom);
    ctx.stroke();
  }
  for (let gy = Math.floor(viewTop / TILE_PX); gy <= Math.ceil(viewBottom / TILE_PX); gy++) {
    ctx.beginPath();
    ctx.moveTo(viewLeft, gy * TILE_PX);
    ctx.lineTo(viewRight, gy * TILE_PX);
    ctx.stroke();
  }

  // Placed tiles
  for (const tile of g.board.values()) {
    drawTileThemed(ctx, tile.typeId, tile.rot, tile.x * TILE_PX, tile.y * TILE_PX, TILE_PX, {
      theme: state.theme,
    });
  }

  // Legal placement spots
  if (g.phase === "place_tile" && g.currentTile) {
    const spots = g.getLegalSpotsForRotation(g.currentTile, state.currentRot);
    for (const spot of spots) {
      const isSelected = state.selectedSpot && state.selectedSpot.x === spot.x && state.selectedSpot.y === spot.y;
      const isHovered = state.hoverSpot && state.hoverSpot.x === spot.x && state.hoverSpot.y === spot.y;
      const sx = spot.x * TILE_PX;
      const sy = spot.y * TILE_PX;

      if (isSelected || isHovered) {
        drawTileThemed(ctx, g.currentTile, state.currentRot, sx, sy, TILE_PX, {
          theme: state.theme,
          ghost: true,
          alpha: isSelected ? 0.9 : 0.65,
        });
      }
      ctx.fillStyle = isSelected ? "rgba(86, 206, 114, 0.22)" : "rgba(116, 214, 134, 0.14)";
      ctx.fillRect(sx + 2, sy + 2, TILE_PX - 4, TILE_PX - 4);
      ctx.strokeStyle = isSelected ? "#58e67a" : "rgba(130, 232, 148, 0.72)";
      ctx.lineWidth = isSelected ? 3.5 : 2;
      ctx.setLineDash(isSelected ? [] : [6, 5]);
      ctx.strokeRect(sx + 3, sy + 3, TILE_PX - 6, TILE_PX - 6);
      ctx.setLineDash([]);
    }

    // Live Drag-and-Drop snapped ghost (GREEN for legal, RED for illegal!)
    if (state.tileDrag.active && state.tileDrag.moved && state.tileDrag.overBoard && state.tileDrag.snapCell) {
      const { x, y, legal } = state.tileDrag.snapCell;
      const sx = x * TILE_PX;
      const sy = y * TILE_PX;

      // Soft lift shadow under dragged ghost
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.34)";
      ctx.fillRect(sx + 5, sy + 6, TILE_PX, TILE_PX);
      ctx.restore();

      drawTileThemed(ctx, g.currentTile, state.currentRot, sx, sy, TILE_PX, {
        theme: state.theme,
        ghost: true,
        alpha: legal ? 0.92 : 0.62,
      });

      // Green or Red legality halo
      ctx.fillStyle = legal ? "rgba(42, 214, 96, 0.24)" : "rgba(230, 56, 56, 0.34)";
      ctx.fillRect(sx + 2, sy + 2, TILE_PX - 4, TILE_PX - 4);
      ctx.strokeStyle = legal ? "#39f076" : "#ff4d4d";
      ctx.lineWidth = 4.2;
      ctx.strokeRect(sx + 2.5, sy + 2.5, TILE_PX - 5, TILE_PX - 5);

      // Corner badge (checkmark or X)
      const bx = sx + TILE_PX - 15;
      const by = sy + 15;
      ctx.beginPath();
      ctx.arc(bx, by, 11, 0, Math.PI * 2);
      ctx.fillStyle = legal ? "#1b9e4b" : "#c82828";
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.font = "bold 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(legal ? "✓" : "✕", bx, by + 0.5);
    }
  }

  // Placed followers
  for (const f of g.followersOnBoard) {
    const tile = g.board.get(f.tileKey);
    const fx = tile.x * TILE_PX + f.anchor[0] * TILE_PX;
    const fy = tile.y * TILE_PX + f.anchor[1] * TILE_PX;
    drawFollower(ctx, fx, fy, 11.5, g.players[f.playerId].color, f.kind === "field");
  }

  // Follower placement markers on last placed tile
  if (g.phase === "place_follower" && g.lastPlaced) {
    const tile = g.board.get(g.lastPlaced.key);
    ctx.strokeStyle = "#ffd966";
    ctx.lineWidth = 3;
    ctx.strokeRect(tile.x * TILE_PX + 1.5, tile.y * TILE_PX + 1.5, TILE_PX - 3, TILE_PX - 3);

    const opts = g.getLegalFollowerPlacements();
    const pColor = g.players[g.currentPlayer].color;
    for (const opt of opts) {
      const mx = tile.x * TILE_PX + opt.anchor[0] * TILE_PX;
      const my = tile.y * TILE_PX + opt.anchor[1] * TILE_PX;
      ctx.beginPath();
      ctx.arc(mx, my, 12.5, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 245, 210, 0.94)";
      ctx.fill();
      ctx.strokeStyle = pColor.fill;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = pColor.dark;
      ctx.font = "bold 10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const glyph = opt.kind === "city" ? "C" : opt.kind === "road" ? "R" : opt.kind === "cloister" ? "B" : "F";
      ctx.fillText(glyph, mx, my + 0.5);
    }
  }

  ctx.restore();
}

// =========================================================================
// DRAG-AND-DROP FROM TILE PREVIEW ONTO BOARD (Pointer Events: Desktop + Touch)
// =========================================================================
function updateTileDragPos(clientX, clientY) {
  const d = state.tileDrag;
  d.clientX = clientX;
  d.clientY = clientY;
  if (Math.hypot(clientX - d.startX, clientY - d.startY) > 7) {
    d.moved = true;
    previewCanvas.classList.add("is-dragging");
    boardCanvas.classList.add("tile-dragging");
  }
  const hit = clientToGrid(clientX, clientY);
  d.overBoard = hit.inside;
  if (hit.inside && state.engine && state.engine.phase === "place_tile") {
    const legal = state.engine.canPlaceTile(state.engine.currentTile, hit.gx, hit.gy, state.currentRot);
    d.snapCell = { x: hit.gx, y: hit.gy, legal };
  } else {
    d.snapCell = null;
  }
  render();
}

previewCanvas.addEventListener("pointerdown", (e) => {
  const g = state.engine;
  if (!g || g.phase !== "place_tile") return;
  e.preventDefault();
  try { previewCanvas.setPointerCapture(e.pointerId); } catch {}
  state.tileDrag = {
    active: true,
    pointerId: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    clientX: e.clientX,
    clientY: e.clientY,
    moved: false,
    overBoard: false,
    snapCell: null,
  };
});

previewCanvas.addEventListener("pointermove", (e) => {
  if (!state.tileDrag.active || state.tileDrag.pointerId !== e.pointerId) return;
  updateTileDragPos(e.clientX, e.clientY);
});

function finishTileDrag(e) {
  const d = state.tileDrag;
  if (!d.active || (e.pointerId != null && d.pointerId !== e.pointerId)) return;
  previewCanvas.classList.remove("is-dragging");
  boardCanvas.classList.remove("tile-dragging");
  const wasMoved = d.moved;
  const snap = d.snapCell;
  d.active = false;
  d.snapCell = null;
  d.moved = false;

  if (!wasMoved) {
    // Simple tap on preview -> rotate 90°
    rotateCurrentTile(1);
    return;
  }

  if (snap && snap.legal) {
    state.selectedSpot = { x: snap.x, y: snap.y };
    showToast("Snapped! Double-tap tile or click Confirm to place.");
    updateUI();
    render();
  } else if (snap && !snap.legal) {
    showToast("Illegal spot — match edges (wheel or R rotates).");
    render();
  } else {
    render();
  }
}

previewCanvas.addEventListener("pointerup", finishTileDrag);
previewCanvas.addEventListener("pointercancel", finishTileDrag);

// Mouse wheel WHILE DRAGGING rotates the dragged tile live!
window.addEventListener("wheel", (e) => {
  if (state.tileDrag.active && state.engine && state.engine.phase === "place_tile") {
    e.preventDefault();
    rotateCurrentTile(e.deltaY > 0 ? 1 : -1);
  }
}, { passive: false });

// =========================================================================
// BOARD POINTER & WHEEL INTERACTIONS (Pan, Click, Double-Tap Confirm, Zoom)
// =========================================================================
boardCanvas.addEventListener("pointerdown", (e) => {
  if (state.tileDrag.active) return;
  state.isPanning = true;
  state.panMoved = false;
  state.panStartX = e.clientX;
  state.panStartY = e.clientY;
  state.camStartX = state.camX;
  state.camStartY = state.camY;
  try { boardCanvas.setPointerCapture(e.pointerId); } catch {}
});

boardCanvas.addEventListener("pointermove", (e) => {
  const hit = clientToGrid(e.clientX, e.clientY);
  if (state.isPanning) {
    const dx = e.clientX - state.panStartX;
    const dy = e.clientY - state.panStartY;
    if (Math.hypot(dx, dy) > 5) {
      state.panMoved = true;
      boardCanvas.classList.add("dragging");
      state.camX = state.camStartX - dx / state.zoom;
      state.camY = state.camStartY - dy / state.zoom;
      render();
    }
    return;
  }
  const g = state.engine;
  if (g && g.phase === "place_tile" && g.canPlaceTile(g.currentTile, hit.gx, hit.gy, state.currentRot)) {
    if (!state.hoverSpot || state.hoverSpot.x !== hit.gx || state.hoverSpot.y !== hit.gy) {
      state.hoverSpot = { x: hit.gx, y: hit.gy };
      render();
    }
  } else if (state.hoverSpot) {
    state.hoverSpot = null;
    render();
  }
});

boardCanvas.addEventListener("pointerup", (e) => {
  const wasPanning = state.panMoved;
  state.isPanning = false;
  boardCanvas.classList.remove("dragging");
  if (wasPanning) return;

  const g = state.engine;
  if (!g) return;
  const hit = clientToGrid(e.clientX, e.clientY);
  const { wx, wy } = screenToWorld(hit.sx, hit.sy);

  if (g.phase === "place_tile") {
    const gx = hit.gx;
    const gy = hit.gy;
    if (g.canPlaceTile(g.currentTile, gx, gy, state.currentRot)) {
      const now = Date.now();
      const key = `${gx},${gy}`;
      const isSamePending = state.selectedSpot && state.selectedSpot.x === gx && state.selectedSpot.y === gy;
      // Double-tap / double-click on a snapped pending tile confirms immediately!
      if (isSamePending && (now - state.lastTapTime < 420 && state.lastTapKey === key)) {
        state.lastTapTime = 0;
        confirmSelectedTile();
        return;
      }
      state.lastTapTime = now;
      state.lastTapKey = key;
      state.selectedSpot = { x: gx, y: gy };
      updateUI();
      render();
    }
  } else if (g.phase === "place_follower" && g.lastPlaced) {
    const tile = g.board.get(g.lastPlaced.key);
    const opts = g.getLegalFollowerPlacements();
    let best = null;
    let bestDist = 24;
    for (const opt of opts) {
      const mx = tile.x * TILE_PX + opt.anchor[0] * TILE_PX;
      const my = tile.y * TILE_PX + opt.anchor[1] * TILE_PX;
      const d = Math.hypot(wx - mx, wy - my);
      if (d < bestDist) { bestDist = d; best = opt; }
    }
    if (best) {
      const events = g.placeFollower(best.kind, best.localIdx);
      announceScoring(events);
      autoPickFirstValidRotation();
      updateUI();
      render();
    }
  }
});

boardCanvas.addEventListener("wheel", (e) => {
  if (state.tileDrag.active) return; // handled by window wheel to rotate dragged tile
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.12 : 0.89;
  state.zoom = Math.max(0.3, Math.min(2.4, state.zoom * factor));
  render();
}, { passive: false });

// Controls & Keyboard
document.getElementById("btn-rotate").addEventListener("click", () => rotateCurrentTile(1));
document.getElementById("btn-rotate-hud").addEventListener("click", () => rotateCurrentTile(1));
document.getElementById("btn-confirm-tile").addEventListener("click", confirmSelectedTile);
document.getElementById("btn-skip-follower").addEventListener("click", () => {
  const g = state.engine;
  if (!g || g.phase !== "place_follower") return;
  const events = g.skipFollower();
  announceScoring(events);
  autoPickFirstValidRotation();
  updateUI();
  render();
});
document.getElementById("btn-fit").addEventListener("click", fitBoard);
document.getElementById("btn-zoom-in").addEventListener("click", () => { state.zoom = Math.min(2.4, state.zoom * 1.2); render(); });
document.getElementById("btn-zoom-out").addEventListener("click", () => { state.zoom = Math.max(0.3, state.zoom / 1.2); render(); });
document.getElementById("btn-new-game").addEventListener("click", () => document.getElementById("setup-modal").classList.remove("hidden"));
document.getElementById("btn-play-again").addEventListener("click", () => {
  document.getElementById("gameover-modal").classList.add("hidden");
  document.getElementById("setup-modal").classList.remove("hidden");
});

window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
  if (e.key === "r" || e.key === "R") rotateCurrentTile(1);
  if (e.key === "Enter" && state.engine && state.engine.phase === "place_tile" && state.selectedSpot) confirmSelectedTile();
  if (e.key === " " && state.engine && state.engine.phase === "place_follower") {
    e.preventDefault();
    document.getElementById("btn-skip-follower").click();
  }
});

// Setup Modal Player Inputs
const playerCountSel = document.getElementById("player-count");
const playerInputsEl = document.getElementById("player-inputs");
function renderPlayerInputs() {
  const n = Number(playerCountSel.value);
  const defaults = ["Jason", "Reid", "Clara", "Owen", "Mina"];
  playerInputsEl.innerHTML = "";
  for (let i = 0; i < n; i++) {
    const row = document.createElement("div");
    row.className = "player-input-row";
    row.innerHTML = `
      <span class="dot" style="background:${PLAYER_COLORS[i].fill}"></span>
      <input type="text" value="${defaults[i]}" data-idx="${i}" maxlength="18" />
    `;
    playerInputsEl.appendChild(row);
  }
}
playerCountSel.addEventListener("change", renderPlayerInputs);
renderPlayerInputs();

document.getElementById("btn-start-game").addEventListener("click", () => {
  const inputs = Array.from(playerInputsEl.querySelectorAll("input"));
  const names = inputs.map((inp, idx) => inp.value.trim() || `Player ${idx + 1}`);
  const enableRiver = document.getElementById("enable-river").checked;
  startGame(names, Date.now(), enableRiver);
});

// Expose debug/test hook for automated full-game & drag-and-drop verification
window.__cloisterbrook = {
  state,
  startGame,
  fitBoard,
  rotateCurrentTile,
  confirmSelectedTile,
  worldToScreen,
  TILE_PX,
  setTheme(t) { state.theme = t; syncThemeButtons(); render(); renderPreview(); },
  updateUI,
  render,
};

resizeCanvas();
