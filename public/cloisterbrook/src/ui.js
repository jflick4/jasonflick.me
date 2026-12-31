import { GAME_NAME, PLAYER_COLORS } from "./constants.js";
import { GameEngine } from "./engine.js";
import { TILE_BY_ID } from "./tiles.js";
import { drawFollower, drawTileThemed, loadOttawaAtlas } from "./ottawa_renderer.js";
import { getIdentity, setDisplayName, registerAuthProvider } from "./auth.js";
import { OnlineClient, RemoteEngineView, computePresence } from "./online.js";

const TILE_PX = 104;

const state = {
  mode: "local", // "local" | "online"
  engine: null,
  onlineState: null,
  remoteAim: null,
  myGames: [],
  promo: null,
  hasFinishedTurnInRoom: false,
  promoDismissed: false,
  busyMove: false,
  lastRoomFitted: null,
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

function canActNow() {
  const g = state.engine;
  if (!g || g.phase === "game_over") return false;
  if (state.mode !== "online") return true;
  if (state.busyMove || !state.onlineState) return false;
  return state.onlineState.status === "playing" && state.onlineState.mySeat === g.currentPlayer;
}

function broadcastAim(active, x = 0, y = 0, rot = state.currentRot, legal = false) {
  if (state.mode !== "online" || !canActNow()) return;
  online.sendAim({ active, x, y, rot, legal });
}

function startGame(playerNames, seed = Date.now(), enableRiver = true) {
  if (state.mode === "online") {
    online.disconnect();
    state.mode = "local";
    state.onlineState = null;
    state.remoteAim = null;
    try { history.replaceState(null, "", location.pathname); } catch {}
  }
  state.hasFinishedTurnInRoom = false;
  state.promoDismissed = false;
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
  if (!g || g.phase !== "place_tile" || !canActNow()) return;
  state.currentRot = (state.currentRot + delta + 4) % 4;
  if (state.tileDrag.active && state.tileDrag.snapCell) {
    const { x, y } = state.tileDrag.snapCell;
    const legal = g.canPlaceTile(g.currentTile, x, y, state.currentRot);
    state.tileDrag.snapCell.legal = legal;
    broadcastAim(true, x, y, state.currentRot, legal);
  } else if (state.selectedSpot) {
    const { x, y } = state.selectedSpot;
    const legal = g.canPlaceTile(g.currentTile, x, y, state.currentRot);
    broadcastAim(true, x, y, state.currentRot, legal);
  }
  updateUI();
  render();
}

async function confirmSelectedTile() {
  const g = state.engine;
  if (!g || g.phase !== "place_tile" || !state.selectedSpot || !canActNow()) return;
  const { x, y } = state.selectedSpot;
  const rot = state.currentRot;
  if (!g.canPlaceTile(g.currentTile, x, y, rot)) return;

  if (state.mode === "online") {
    state.busyMove = true;
    updateUI();
    try {
      const prevPlayer = g.currentPlayer;
      const res = await online.sendMove({ k: "tile", x, y, rot });
      state.selectedSpot = null;
      if (res?.state?.game && res.state.game.currentPlayer !== prevPlayer) {
        state.hasFinishedTurnInRoom = true;
        state.promoDismissed = false;
      }
    } catch (e) {
      showToast(e.message || "Could not place tile");
    } finally {
      state.busyMove = false;
      updateUI();
      render();
    }
    return;
  }

  g.placeTile(x, y, rot);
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

function isSelectedSpotLegal() {
  const g = state.engine;
  if (!g || g.phase !== "place_tile" || !state.selectedSpot) return false;
  return g.canPlaceTile(g.currentTile, state.selectedSpot.x, state.selectedSpot.y, state.currentRot);
}

function getAllLegalSpotMap(g) {
  const map = new Map();
  if (!g || g.phase !== "place_tile" || !g.currentTile) return map;
  for (let r = 0; r < 4; r++) {
    const rot = (state.currentRot + r) % 4;
    for (const s of g.getLegalSpotsForRotation(g.currentTile, rot)) {
      const k = s.x + "," + s.y;
      if (!map.has(k)) map.set(k, { x: s.x, y: s.y, firstRot: rot, currentLegal: rot === state.currentRot });
      else if (rot === state.currentRot) map.get(k).currentLegal = true;
    }
  }
  return map;
}

async function doPlaceFollower(kind, localIdx) {
  const g = state.engine;
  if (!g || g.phase !== "place_follower" || !canActNow()) return;
  if (state.mode === "online") {
    state.busyMove = true;
    updateUI();
    try {
      await online.sendMove({ k: "follower", kind, localIdx });
      state.hasFinishedTurnInRoom = true;
      state.promoDismissed = false;
    } catch (e) {
      showToast(e.message || "Could not place meeple");
    } finally {
      state.busyMove = false;
      updateUI();
      render();
    }
    return;
  }
  const events = g.placeFollower(kind, localIdx);
  announceScoring(events);
  autoPickFirstValidRotation();
  updateUI();
  render();
}

async function doSkipFollower() {
  const g = state.engine;
  if (!g || g.phase !== "place_follower" || !canActNow()) return;
  if (state.mode === "online") {
    state.busyMove = true;
    updateUI();
    try {
      await online.sendMove({ k: "skip" });
      state.hasFinishedTurnInRoom = true;
      state.promoDismissed = false;
    } catch (e) {
      showToast(e.message || "Could not skip meeple");
    } finally {
      state.busyMove = false;
      updateUI();
      render();
    }
    return;
  }
  const events = g.skipFollower();
  announceScoring(events);
  autoPickFirstValidRotation();
  updateUI();
  render();
}

function renderBarTilePreview() {
  const c = document.getElementById("bar-tile-canvas");
  if (!c || !state.engine || !state.engine.currentTile) return;
  const bctx = c.getContext("2d");
  bctx.clearRect(0, 0, c.width, c.height);
  drawTileThemed(bctx, state.engine.currentTile, state.currentRot, 0, 0, c.width, { theme: state.theme });
}

function attachPreviewDragHandlers(el) {
  if (!el || el.dataset.dragBound) return;
  el.dataset.dragBound = "1";
  el.addEventListener("pointerdown", (e) => {
    const g = state.engine;
    if (!g || g.phase !== "place_tile" || !canActNow()) return;
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch {}
    state.tileDrag = {
      active: true,
      fromBoard: false,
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
  el.addEventListener("pointermove", (e) => {
    if (!state.tileDrag.active || state.tileDrag.pointerId !== e.pointerId) return;
    updateTileDragPos(e.clientX, e.clientY);
  });
  el.addEventListener("pointerup", finishTileDrag);
  el.addEventListener("pointercancel", finishTileDrag);
}

function updateBoardActionBar() {
  const g = state.engine;
  const statusDot = document.getElementById("board-status-dot");
  const statusText = document.getElementById("board-status-text");
  const bar = document.getElementById("board-action-bar");
  if (!g || !bar) return;

  const p = g.players[g.currentPlayer];
  statusDot.style.background = p.color.fill;

  if (state.mode === "online" && g.phase !== "game_over" && !canActNow()) {
    bar.classList.add("hidden");
    const isSpec = state.onlineState?.isSpectator;
    const pPres = computePresence(p, online.serverOffsetMs);
    const offlineNote = pPres === "offline" ? " (currently offline)" : pPres === "away" ? " (away)" : "";
    const stepVerb = g.phase === "place_follower" ? "to place a meeple" : "to place a tile";
    statusText.textContent = isSpec
      ? `Spectating · Waiting for ${p.name} ${stepVerb}${offlineNote}`
      : `Waiting for ${p.name} ${stepVerb}${offlineNote}`;
    return;
  }

  bar.classList.remove("hidden");

  if (g.phase === "place_tile") {
    const legalNow = isSelectedSpotLegal();
    if (!state.selectedSpot) {
      statusText.textContent = p.name + "'s turn — Tap any outlined spot or drag the tile onto the board";
    } else if (legalNow) {
      statusText.textContent = p.name + " — Drag tile to try other spots, Rotate, or tap Confirm";
    } else {
      statusText.textContent = p.name + " — Edges don't match here. Tap Rotate or drag to a green outline";
    }

    let c = document.getElementById("bar-tile-canvas");
    if (!c || bar.dataset.phase !== "place_tile") {
      bar.dataset.phase = "place_tile";
      bar.innerHTML = "";
      c = document.createElement("canvas");
      c.id = "bar-tile-canvas";
      c.width = 88;
      c.height = 88;
      c.title = "Drag onto board, or tap to rotate";
      attachPreviewDragHandlers(c);

      const rotBtn = document.createElement("button");
      rotBtn.id = "bar-btn-rotate";
      rotBtn.className = "bar-btn bar-btn-rotate";
      rotBtn.textContent = "↻ Rotate";
      rotBtn.addEventListener("click", () => rotateCurrentTile(1));

      const confirmBtn = document.createElement("button");
      confirmBtn.id = "bar-btn-confirm";
      confirmBtn.className = "bar-btn bar-btn-confirm";
      confirmBtn.textContent = "✓ Confirm Placement";
      confirmBtn.addEventListener("click", confirmSelectedTile);

      bar.append(c, rotBtn, confirmBtn);
    }
    const confirmBtn = document.getElementById("bar-btn-confirm");
    confirmBtn.disabled = !legalNow;
    renderBarTilePreview();
  } else if (g.phase === "place_follower") {
    const opts = g.getLegalFollowerPlacements();
    statusText.textContent = p.name + " — Tap a glowing circle to place a meeple (" + p.followers + " left), or tap Skip";
    bar.dataset.phase = "place_follower";
    bar.innerHTML = "";
    const lbl = document.createElement("span");
    lbl.className = "bar-label";
    lbl.textContent = "Place a meeple, or Skip:";
    bar.appendChild(lbl);
    for (const opt of opts) {
      const btn = document.createElement("button");
      btn.className = "bar-btn bar-btn-meeple";
      btn.textContent = opt.label;
      btn.addEventListener("click", () => doPlaceFollower(opt.kind, opt.localIdx));
      bar.appendChild(btn);
    }
    const skipBtn = document.createElement("button");
    skipBtn.id = "bar-btn-skip";
    skipBtn.className = "bar-btn bar-btn-skip";
    skipBtn.textContent = "Skip Meeple →";
    skipBtn.addEventListener("click", doSkipFollower);
    bar.appendChild(skipBtn);
  } else if (g.phase === "game_over") {
    statusText.textContent = "Game over! Check the final scores.";
    bar.dataset.phase = "game_over";
    bar.innerHTML = "";
    const resBtn = document.createElement("button");
    resBtn.className = "bar-btn bar-btn-confirm";
    resBtn.textContent = "View Final Scores";
    resBtn.addEventListener("click", showGameOverModal);
    bar.appendChild(resBtn);
  }
}

function updateUI() {
  const g = state.engine;
  if (!g) return;
  const p = g.players[g.currentPlayer];

  document.getElementById("tiles-left-pill").textContent = `Tiles left: ${g.deck.length + (g.currentTile ? 1 : 0)}`;
  document.getElementById("turn-pill").textContent = `Turn ${g.turnNumber}`;

  const roomPill = document.getElementById("room-pill");
  const copyBtn = document.getElementById("btn-copy-link");
  const specPill = document.getElementById("spectator-pill");
  if (state.mode === "online" && state.onlineState) {
    roomPill.style.display = "";
    roomPill.textContent = `Room: ${state.onlineState.code}`;
    copyBtn.style.display = "";
    specPill.style.display = state.onlineState.isSpectator ? "" : "none";
  } else {
    roomPill.style.display = "none";
    copyBtn.style.display = "none";
    specPill.style.display = "none";
  }

  document.getElementById("turn-dot").style.background = p.color.fill;
  document.getElementById("turn-player").textContent = p.name;

  const tileCard = document.getElementById("tile-card");
  const followerCard = document.getElementById("follower-card");

  if (g.phase === "place_tile") {
    const legalNow = isSelectedSpotLegal();
    document.getElementById("turn-step").textContent = state.selectedSpot
      ? (legalNow ? "Drag tile to move it, Rotate, or tap Confirm" : "Edges don't match — Rotate or drag to a green spot")
      : "Tap an outlined spot or drag the tile onto the board";
    tileCard.style.display = "block";
    followerCard.style.display = "none";
    const def = TILE_BY_ID[g.currentTile];
    const riverTag = def.isRiver ? " · Rideau Canal" : "";
    document.getElementById("tile-name").textContent = `${def.id}: ${def.name}${riverTag}`;
    const legalCount = g.getLegalSpotsForRotation(g.currentTile, state.currentRot).length;
    document.getElementById("tile-hint").textContent = legalCount > 0
      ? `${legalCount} legal spot${legalCount === 1 ? "" : "s"} at this rotation. Drag onto board (wheel/R rotates).`
      : "No legal spots at this rotation — tap or press R to rotate.";
    document.getElementById("btn-confirm-tile").disabled = !legalNow || !canActNow();
    document.getElementById("btn-rotate").disabled = !canActNow();
    if (state.mode === "online" && !canActNow()) {
      document.getElementById("turn-step").textContent = `Waiting for ${p.name}...`;
    }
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
      btn.disabled = !canActNow();
      btn.addEventListener("click", () => doPlaceFollower(opt.kind, opt.localIdx));
      list.appendChild(btn);
    }
  } else if (g.phase === "game_over") {
    document.getElementById("turn-step").textContent = "Game finished!";
    tileCard.style.display = "none";
    followerCard.style.display = "none";
    showGameOverModal();
  }

  updateBoardActionBar();

  const scoreList = document.getElementById("score-list");
  scoreList.innerHTML = "";
  for (const pl of g.players) {
    const row = document.createElement("div");
    row.className = "score-row" + (pl.id === g.currentPlayer && g.phase !== "game_over" ? " active" : "");
    let presHtml = "";
    if (state.mode === "online") {
      const pres = computePresence(pl, online.serverOffsetMs);
      const label = pres === "online" ? "Online" : pres === "away" ? "Away" : "Offline";
      presHtml = `<span class="presence-dot ${pres}" title="${label}" data-presence="${pres}"></span>`;
    }
    const meTag = state.mode === "online" && pl.isMe ? " (You)" : "";
    row.innerHTML = `
      <div class="score-left">
        <span class="score-swatch" style="background:${pl.color.fill}"></span>
        ${presHtml}
        <span>${escapeHtml(pl.name)}${meTag}</span>
      </div>
      <div class="score-right">
        <span class="followers-badge">${pl.followers} left</span>
        <span class="pts">${pl.score}</span>
      </div>
    `;
    scoreList.appendChild(row);
  }
  renderMyGames();
  renderPromoCard();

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
  ctx.strokeStyle = "rgba(111, 77, 46, 0.14)"; // faint ruled grid on the sandstone page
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

  // Legal placement spots (shown when it's your turn to place)
  if (g.phase === "place_tile" && g.currentTile && canActNow()) {
    const allSpots = getAllLegalSpotMap(g);
    for (const spot of allSpots.values()) {
      const isSelected = state.selectedSpot && state.selectedSpot.x === spot.x && state.selectedSpot.y === spot.y;
      if (isSelected) continue;
      const isHovered = state.hoverSpot && state.hoverSpot.x === spot.x && state.hoverSpot.y === spot.y;
      const sx = spot.x * TILE_PX;
      const sy = spot.y * TILE_PX;

      if (isHovered && spot.currentLegal) {
        drawTileThemed(ctx, g.currentTile, state.currentRot, sx, sy, TILE_PX, {
          theme: state.theme,
          ghost: true,
          alpha: 0.65,
        });
      }
      if (spot.currentLegal) {
        ctx.fillStyle = "rgba(116, 214, 134, 0.14)";
        ctx.fillRect(sx + 2, sy + 2, TILE_PX - 4, TILE_PX - 4);
        ctx.strokeStyle = "rgba(130, 232, 148, 0.78)";
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 5]);
        ctx.strokeRect(sx + 3, sy + 3, TILE_PX - 6, TILE_PX - 6);
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = "rgba(235, 224, 190, 0.06)";
        ctx.fillRect(sx + 3, sy + 3, TILE_PX - 6, TILE_PX - 6);
        ctx.strokeStyle = "rgba(235, 224, 190, 0.44)";
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 6]);
        ctx.strokeRect(sx + 3, sy + 3, TILE_PX - 6, TILE_PX - 6);
        ctx.setLineDash([]);
      }
    }

    // Selected (placed but unconfirmed) tile ghost — stays re-draggable & rotatable!
    if (state.selectedSpot && !(state.tileDrag.active && state.tileDrag.moved)) {
      const { x, y } = state.selectedSpot;
      const legal = g.canPlaceTile(g.currentTile, x, y, state.currentRot);
      const sx = x * TILE_PX;
      const sy = y * TILE_PX;
      drawTileThemed(ctx, g.currentTile, state.currentRot, sx, sy, TILE_PX, {
        theme: state.theme,
        ghost: true,
        alpha: legal ? 0.94 : 0.66,
      });
      ctx.fillStyle = legal ? "rgba(42, 214, 96, 0.2)" : "rgba(230, 56, 56, 0.3)";
      ctx.fillRect(sx + 2, sy + 2, TILE_PX - 4, TILE_PX - 4);
      ctx.strokeStyle = legal ? "#45f27f" : "#ff5252";
      ctx.lineWidth = 4;
      ctx.strokeRect(sx + 2.5, sy + 2.5, TILE_PX - 5, TILE_PX - 5);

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

  // Live remote aiming ghost (for waiting players and spectators)
  if (
    state.mode === "online" &&
    state.remoteAim &&
    state.remoteAim.active &&
    g.phase === "place_tile" &&
    g.currentTile &&
    state.remoteAim.seat === g.currentPlayer &&
    state.remoteAim.seat !== state.onlineState?.mySeat
  ) {
    const a = state.remoteAim;
    const sx = a.x * TILE_PX;
    const sy = a.y * TILE_PX;
    const aimColor = g.players[a.seat]?.color?.fill || "#58e67a";
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.fillRect(sx + 4, sy + 5, TILE_PX, TILE_PX);
    drawTileThemed(ctx, g.currentTile, a.rot, sx, sy, TILE_PX, {
      theme: state.theme,
      ghost: true,
      alpha: a.legal ? 0.86 : 0.55,
    });
    ctx.fillStyle = a.legal ? "rgba(42, 214, 96, 0.18)" : "rgba(230, 56, 56, 0.26)";
    ctx.fillRect(sx + 2, sy + 2, TILE_PX - 4, TILE_PX - 4);
    ctx.strokeStyle = a.legal ? aimColor : "#ff5252";
    ctx.lineWidth = 3.5;
    ctx.setLineDash([7, 4]);
    ctx.strokeRect(sx + 2.5, sy + 2.5, TILE_PX - 5, TILE_PX - 5);
    ctx.setLineDash([]);

    const tag = `${a.name} aiming…`;
    ctx.font = "600 12px system-ui, sans-serif";
    const tw = ctx.measureText(tag).width + 14;
    const tx = sx + TILE_PX / 2 - tw / 2;
    const ty = sy - 24;
    ctx.fillStyle = "rgba(20, 26, 20, 0.9)";
    ctx.beginPath();
    ctx.roundRect(tx, ty, tw, 20, 10);
    ctx.fill();
    ctx.strokeStyle = aimColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#f7ebd2";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tag, sx + TILE_PX / 2, ty + 10.5);
    ctx.restore();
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
      ctx.arc(mx, my, 15, 0, Math.PI * 2);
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
    if (d.moved) broadcastAim(true, hit.gx, hit.gy, state.currentRot, legal);
  } else {
    d.snapCell = null;
  }
  render();
}

function finishTileDrag(e) {
  const d = state.tileDrag;
  if (!d.active || (e.pointerId != null && d.pointerId !== e.pointerId)) return;
  previewCanvas.classList.remove("is-dragging");
  boardCanvas.classList.remove("tile-dragging");
  const wasMoved = d.moved;
  const fromBoard = d.fromBoard;
  const snap = d.snapCell;
  d.active = false;
  d.fromBoard = false;
  d.snapCell = null;
  d.moved = false;

  const g = state.engine;
  if (!wasMoved) {
    if (!fromBoard) {
      rotateCurrentTile(1);
    } else if (state.selectedSpot && g && g.canPlaceTile(g.currentTile, state.selectedSpot.x, state.selectedSpot.y, state.currentRot)) {
      const now = Date.now();
      const key = state.selectedSpot.x + "," + state.selectedSpot.y;
      if (now - state.lastTapTime < 420 && state.lastTapKey === key) {
        state.lastTapTime = 0;
        confirmSelectedTile();
        return;
      }
      state.lastTapTime = now;
      state.lastTapKey = key;
      updateUI();
      render();
    }
    return;
  }

  if (snap && g) {
    const occupied = g.board.has(snap.x + "," + snap.y);
    if (!occupied) {
      state.selectedSpot = { x: snap.x, y: snap.y };
      broadcastAim(true, snap.x, snap.y, state.currentRot, snap.legal);
      updateUI();
      render();
      return;
    }
  }
  updateUI();
  render();
}

attachPreviewDragHandlers(previewCanvas);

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
  const g = state.engine;
  const hit = clientToGrid(e.clientX, e.clientY);
  if (g && g.phase === "place_tile" && canActNow() && state.selectedSpot && hit.gx === state.selectedSpot.x && hit.gy === state.selectedSpot.y) {
    e.preventDefault();
    try { boardCanvas.setPointerCapture(e.pointerId); } catch {}
    state.tileDrag = {
      active: true,
      fromBoard: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      clientX: e.clientX,
      clientY: e.clientY,
      moved: false,
      overBoard: true,
      snapCell: {
        x: hit.gx,
        y: hit.gy,
        legal: g.canPlaceTile(g.currentTile, hit.gx, hit.gy, state.currentRot),
      },
    };
    return;
  }
  state.isPanning = true;
  state.panMoved = false;
  state.panStartX = e.clientX;
  state.panStartY = e.clientY;
  state.camStartX = state.camX;
  state.camStartY = state.camY;
  try { boardCanvas.setPointerCapture(e.pointerId); } catch {}
});

boardCanvas.addEventListener("pointermove", (e) => {
  if (state.tileDrag.active && state.tileDrag.fromBoard && state.tileDrag.pointerId === e.pointerId) {
    updateTileDragPos(e.clientX, e.clientY);
    return;
  }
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
  if (state.tileDrag.active && state.tileDrag.fromBoard && state.tileDrag.pointerId === e.pointerId) {
    finishTileDrag(e);
    return;
  }
  const wasPanning = state.panMoved;
  state.isPanning = false;
  boardCanvas.classList.remove("dragging");
  if (wasPanning) return;

  const g = state.engine;
  if (!g) return;
  const hit = clientToGrid(e.clientX, e.clientY);
  const { wx, wy } = screenToWorld(hit.sx, hit.sy);

  if (g.phase === "place_tile" && canActNow()) {
    const gx = hit.gx;
    const gy = hit.gy;
    let legalHere = g.canPlaceTile(g.currentTile, gx, gy, state.currentRot);
    if (!legalHere) {
      for (let r = 1; r < 4; r++) {
        const tryRot = (state.currentRot + r) % 4;
        if (g.canPlaceTile(g.currentTile, gx, gy, tryRot)) {
          state.currentRot = tryRot;
          legalHere = true;
          break;
        }
      }
    }
    if (legalHere) {
      const now = Date.now();
      const key = `${gx},${gy}`;
      const isSamePending = state.selectedSpot && state.selectedSpot.x === gx && state.selectedSpot.y === gy;
      if (isSamePending && (now - state.lastTapTime < 420 && state.lastTapKey === key)) {
        state.lastTapTime = 0;
        confirmSelectedTile();
        return;
      }
      state.lastTapTime = now;
      state.lastTapKey = key;
      state.selectedSpot = { x: gx, y: gy };
      broadcastAim(true, gx, gy, state.currentRot, true);
      updateUI();
      render();
    }
  } else if (g.phase === "place_follower" && g.lastPlaced && canActNow()) {
    const tile = g.board.get(g.lastPlaced.key);
    const opts = g.getLegalFollowerPlacements();
    let best = null;
    let bestDist = 34;
    for (const opt of opts) {
      const mx = tile.x * TILE_PX + opt.anchor[0] * TILE_PX;
      const my = tile.y * TILE_PX + opt.anchor[1] * TILE_PX;
      const d = Math.hypot(wx - mx, wy - my);
      if (d < bestDist) { bestDist = d; best = opt; }
    }
    if (best) {
      doPlaceFollower(best.kind, best.localIdx);
    }
  }
});

boardCanvas.addEventListener("pointercancel", (e) => {
  if (state.tileDrag.active && state.tileDrag.fromBoard) finishTileDrag(e);
  state.isPanning = false;
  boardCanvas.classList.remove("dragging");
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
document.getElementById("btn-skip-follower").addEventListener("click", doSkipFollower);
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

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shareUrlFor(code) {
  return `${location.origin}/cloisterbrook?room=${encodeURIComponent(code)}`;
}

function copyText(text, okMsg = "Link copied!") {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(okMsg)).catch(() => showToast(text));
  } else {
    showToast(text);
  }
}

function renderMyGames() {
  const sideCard = document.getElementById("my-games-card");
  const sideList = document.getElementById("my-games-list");
  const setupWrap = document.getElementById("setup-my-games-wrap");
  const setupList = document.getElementById("setup-my-games-list");
  const games = state.myGames || [];

  const renderInto = (el) => {
    if (!el) return;
    el.innerHTML = "";
    for (const gm of games) {
      const btn = document.createElement("button");
      btn.type = "button";
      const isCur = state.mode === "online" && state.onlineState?.code === gm.code;
      btn.className = "my-game-item" + (gm.isMyTurn ? " your-turn" : "") + (isCur ? " current-room" : "");
      let chip = "";
      if (gm.isMyTurn) chip = '<span class="turn-chip">Your turn!</span>';
      else if (gm.status === "lobby") chip = '<span class="turn-chip waiting">Lobby</span>';
      else if (gm.status === "finished") chip = '<span class="turn-chip waiting">Finished</span>';
      else chip = `<span class="turn-chip waiting">${escapeHtml(gm.currentPlayerName)}'s turn</span>`;

      btn.innerHTML = `
        <div>
          <div class="my-game-code">Room ${escapeHtml(gm.code)}${isCur ? " · Here" : ""}</div>
          <div class="my-game-sub">${escapeHtml((gm.playerNames || []).join(", "))}</div>
        </div>
        ${chip}
      `;
      btn.addEventListener("click", () => {
        if (!isCur) openOnlineRoom(gm.code);
      });
      el.appendChild(btn);
    }
  };

  if (games.length > 0 && state.mode === "online") {
    sideCard.style.display = "block";
    renderInto(sideList);
  } else {
    sideCard.style.display = "none";
  }

  if (games.length > 0) {
    setupWrap.style.display = "block";
    renderInto(setupList);
  } else {
    setupWrap.style.display = "none";
  }
}

function renderPromoCard() {
  const card = document.getElementById("promo-card");
  const list = document.getElementById("promo-list");
  if (!card || !list) return;

  const isSeatedOnline = state.mode === "online" && state.onlineState && state.onlineState.mySeat !== null;
  const isMyActiveTurn = canActNow();
  const anyOtherGameMyTurn = (state.myGames || []).some((g) => g.isMyTurn);
  const games = state.promo?.games || [];

  const shouldShow =
    isSeatedOnline &&
    state.hasFinishedTurnInRoom &&
    !isMyActiveTurn &&
    !anyOtherGameMyTurn &&
    !state.promoDismissed &&
    games.length > 0;

  if (!shouldShow) {
    card.style.display = "none";
    return;
  }

  card.style.display = "block";
  list.innerHTML = "";
  for (const g of games.slice(0, 3)) {
    const a = document.createElement("a");
    a.className = "promo-link";
    a.href = g.page;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.innerHTML = `
      <div class="promo-title">${escapeHtml(g.title)} ↗</div>
      <div class="promo-desc">${escapeHtml(g.tagline)}</div>
    `;
    list.appendChild(a);
  }
}

document.getElementById("btn-dismiss-promo").addEventListener("click", () => {
  state.promoDismissed = true;
  renderPromoCard();
});

function renderLobbyModal() {
  const st = state.onlineState;
  const modal = document.getElementById("lobby-modal");
  if (!st || st.status !== "lobby") {
    modal.classList.add("hidden");
    return;
  }
  document.getElementById("setup-modal").classList.add("hidden");
  modal.classList.remove("hidden");

  document.getElementById("lobby-code").textContent = st.code;
  document.getElementById("lobby-share-url").value = shareUrlFor(st.code);
  document.getElementById("lobby-seat-count").textContent = String(st.seats.length);

  const list = document.getElementById("lobby-seats-list");
  list.innerHTML = "";
  for (const s of st.seats) {
    const pres = computePresence(s, online.serverOffsetMs);
    const row = document.createElement("div");
    row.className = "lobby-seat";
    row.innerHTML = `
      <div class="lobby-seat-left">
        <span class="score-swatch" style="background:${PLAYER_COLORS[s.id]?.fill || '#888'}"></span>
        <span class="presence-dot ${pres}" data-presence="${pres}"></span>
        <span>${escapeHtml(s.name)}${s.isMe ? " (You)" : ""}</span>
      </div>
      ${s.isHost ? '<span class="badge-host">Host</span>' : ""}
    `;
    list.appendChild(row);
  }

  const joinRow = document.getElementById("lobby-join-row");
  if (st.mySeat === null && st.seats.length < 5) {
    joinRow.style.display = "block";
    const inp = document.getElementById("lobby-join-name");
    if (!inp.value) inp.value = getIdentity().name || "";
  } else {
    joinRow.style.display = "none";
  }

  const riverCb = document.getElementById("lobby-enable-river");
  riverCb.checked = st.enableRiver;
  riverCb.disabled = !st.isHost;

  const startBtn = document.getElementById("btn-lobby-start");
  const msgEl = document.getElementById("lobby-status-msg");
  if (st.isHost) {
    startBtn.style.display = "";
    startBtn.disabled = st.seats.length < 2;
    msgEl.textContent = st.seats.length < 2
      ? "Share the link above — waiting for at least 1 more player to join."
      : `${st.seats.length} players ready! Click Start Game when everyone is in.`;
  } else {
    startBtn.style.display = "none";
    msgEl.textContent = st.mySeat !== null
      ? "You're seated! Waiting for the host to start the game…"
      : st.seats.length >= 5
        ? "All 5 seats are full — you'll watch live as a spectator once the host starts."
        : "Enter your name above and click Join Seat, or stay to watch as a spectator.";
  }
}

const online = new OnlineClient({
  onState(st, myGames, promo, events) {
    const prevTurn = state.engine?.turnNumber;
    const prevPhase = state.engine?.phase;
    const prevRoom = state.onlineState?.code;
    state.mode = "online";
    state.onlineState = st;
    if (st.aim) state.remoteAim = st.aim;
    else if (prevTurn !== st.game?.turnNumber || prevRoom !== st.code) state.remoteAim = null;
    if (myGames) state.myGames = myGames;
    if (promo) state.promo = promo;

    if (st.status === "lobby") {
      state.engine = null;
      renderLobbyModal();
      renderMyGames();
      return;
    }

    document.getElementById("setup-modal").classList.add("hidden");
    document.getElementById("lobby-modal").classList.add("hidden");

    const view = new RemoteEngineView(st.game);
    state.engine = view;

    if (prevTurn !== view.turnNumber || prevPhase !== view.phase || prevRoom !== st.code) {
      state.selectedSpot = null;
      state.hoverSpot = null;
      if (view.phase === "place_tile") autoPickFirstValidRotation();
    }
    if (state.lastRoomFitted !== st.code) {
      state.lastRoomFitted = st.code;
      fitBoard();
    }
    if (events && events.length) announceScoring(events);
    updateUI();
    render();
  },
  onAim(aim) {
    state.remoteAim = aim;
    render();
  },
  onPresence(msg) {
    if (!state.onlineState) return;
    const apply = (arr) => {
      if (!arr) return;
      for (const p of arr) {
        if (p.alias === msg.alias || (msg.seat !== null && p.id === msg.seat)) {
          p.lastSeenAt = msg.at;
          p.hidden = Boolean(msg.hidden);
          p.offline = Boolean(msg.offline);
          p.presence = computePresence(p, online.serverOffsetMs);
        }
      }
    };
    apply(state.onlineState.seats);
    apply(state.engine?.players);
    if (state.onlineState.status === "lobby") renderLobbyModal();
    else updateUI();
  },
  onMyGames(games, promo) {
    state.myGames = games || [];
    if (promo) state.promo = promo;
    renderMyGames();
    renderPromoCard();
  },
  onError(e) {
    showToast(e.message || "Connection hiccup — retrying…");
  },
});

async function openOnlineRoom(code, autoJoin = false) {
  const cleanCode = String(code || "").trim().toUpperCase();
  if (!cleanCode) return;
  const id = getIdentity();
  const name = id.name || "Player";
  state.hasFinishedTurnInRoom = false;
  state.promoDismissed = false;
  try {
    history.replaceState(null, "", `/cloisterbrook?room=${encodeURIComponent(cleanCode)}`);
  } catch {}
  try {
    if (autoJoin) {
      await online.joinRoom(cleanCode, id.pid, name);
    } else {
      await online.openRoom(cleanCode, id.pid, name);
    }
  } catch (e) {
    document.getElementById("online-setup-error").textContent = e.message || "Could not open room.";
    document.getElementById("setup-modal").classList.remove("hidden");
  }
}

setInterval(() => {
  if (state.mode !== "online" || !state.onlineState) return;
  if (state.onlineState.status === "lobby") renderLobbyModal();
  else if (state.engine) updateUI();
}, 2000);

const tabOnline = document.getElementById("tab-online");
const tabLocal = document.getElementById("tab-local");
const paneOnline = document.getElementById("pane-online");
const paneLocal = document.getElementById("pane-local");
function setSetupTab(which) {
  const isOn = which === "online";
  tabOnline.classList.toggle("active", isOn);
  tabLocal.classList.toggle("active", !isOn);
  tabOnline.setAttribute("aria-selected", String(isOn));
  tabLocal.setAttribute("aria-selected", String(!isOn));
  paneOnline.style.display = isOn ? "block" : "none";
  paneLocal.style.display = isOn ? "none" : "block";
}
tabOnline.addEventListener("click", () => setSetupTab("online"));
tabLocal.addEventListener("click", () => setSetupTab("local"));

const onlineNameInp = document.getElementById("online-name");
onlineNameInp.value = getIdentity().name || "";

document.getElementById("btn-create-online").addEventListener("click", async () => {
  const errEl = document.getElementById("online-setup-error");
  errEl.textContent = "";
  const name = onlineNameInp.value.trim() || "Host";
  const id = setDisplayName(name);
  const enableRiver = document.getElementById("online-enable-river").checked;
  try {
    const res = await online.createRoom(id.pid, id.name || "Host", enableRiver);
    try { history.replaceState(null, "", `/cloisterbrook?room=${encodeURIComponent(res.state.code)}`); } catch {}
  } catch (e) {
    errEl.textContent = e.message || "Could not create room.";
  }
});

document.getElementById("btn-join-online").addEventListener("click", async () => {
  const errEl = document.getElementById("online-setup-error");
  errEl.textContent = "";
  const code = document.getElementById("join-room-code").value.trim().toUpperCase();
  if (!code) { errEl.textContent = "Enter a room code first."; return; }
  const name = onlineNameInp.value.trim() || "Player";
  setDisplayName(name);
  await openOnlineRoom(code, true);
});

document.getElementById("btn-lobby-copy").addEventListener("click", () => {
  if (state.onlineState) copyText(shareUrlFor(state.onlineState.code), "Invite link copied!");
});
document.getElementById("btn-copy-link").addEventListener("click", () => {
  if (state.onlineState) copyText(shareUrlFor(state.onlineState.code), "Invite link copied!");
});
document.getElementById("btn-lobby-join").addEventListener("click", async () => {
  if (!state.onlineState) return;
  const name = document.getElementById("lobby-join-name").value.trim() || "Player";
  const id = setDisplayName(name);
  onlineNameInp.value = id.name;
  try {
    await online.joinRoom(state.onlineState.code, id.pid, id.name);
  } catch (e) {
    showToast(e.message || "Could not join seat");
  }
});
document.getElementById("lobby-enable-river").addEventListener("change", (e) => {
  online.updateSettings(e.target.checked).catch((err) => showToast(err.message));
});
document.getElementById("btn-lobby-start").addEventListener("click", async () => {
  try {
    await online.startRoom();
  } catch (e) {
    showToast(e.message || "Could not start game");
  }
});
document.getElementById("btn-lobby-back").addEventListener("click", () => {
  online.disconnect();
  state.mode = "local";
  state.onlineState = null;
  document.getElementById("lobby-modal").classList.add("hidden");
  document.getElementById("setup-modal").classList.remove("hidden");
  try { history.replaceState(null, "", "/cloisterbrook"); } catch {}
});

window.__cloisterbrook = {
  state,
  online,
  getIdentity,
  setDisplayName,
  registerAuthProvider,
  openOnlineRoom,
  startGame,
  fitBoard,
  rotateCurrentTile,
  confirmSelectedTile,
  doPlaceFollower,
  doSkipFollower,
  worldToScreen,
  TILE_PX,
  setTheme(t) { state.theme = t; syncThemeButtons(); render(); renderPreview(); },
  updateUI,
  render,
};

resizeCanvas();

const initialRoom = new URLSearchParams(location.search).get("room");
const bootId = getIdentity();
if (initialRoom) {
  openOnlineRoom(initialRoom, false);
} else {
  online.fetchMyGames(bootId.pid);
}
