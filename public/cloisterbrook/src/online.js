// Real-time online multiplayer client for Cloisterbrook (REST + SSE + presence + throttled aim).
const API = "/api/cloisterbrook";
const STREAM = "/api/cloisterbrook/stream";

export function computePresence(player, serverOffsetMs = 0) {
  if (!player) return "offline";
  if (player.presence === "offline" && !player.lastSeenAt) return "offline";
  if (player.offline) return "offline";
  const now = Date.now() + serverOffsetMs;
  const age = now - (player.lastSeenAt || 0);
  if (age > 25_000) return "offline";
  if (player.hidden || age > 10_000) return "away";
  return "online";
}

/**
 * Adapts the server's authoritative publicState.game snapshot to the exact GameEngine interface ui.js expects,
 * without ever needing the deck order or RNG seed on the client.
 */
export class RemoteEngineView {
  constructor(game) {
    this.phase = game.phase;
    this.turnNumber = game.turnNumber;
    this.currentPlayer = game.currentPlayer;
    this.currentTile = game.currentTile;
    this.lastPlaced = game.lastPlaced;
    this.followersOnBoard = game.followersOnBoard || [];
    this.players = game.players || [];
    this.log = game.log || [];
    this.endGameSummary = game.endGameSummary || null;
    this.deck = { length: game.deckRemaining ?? 0 };
    this.discarded = { length: game.discardedCount ?? 0 };
    this.board = new Map();
    for (const tile of game.board || []) {
      this.board.set(`${tile.x},${tile.y}`, tile);
    }
    this._legalSpotsByRot = game.legalSpotsByRot || { 0: [], 1: [], 2: [], 3: [] };
    this._legalSetByRot = {};
    for (let r = 0; r < 4; r++) {
      this._legalSetByRot[r] = new Set((this._legalSpotsByRot[r] || []).map((s) => `${s.x},${s.y}`));
    }
    this._legalFollowers = game.legalFollowers || [];
  }

  canPlaceTile(_typeId, x, y, rot) {
    const r = ((rot % 4) + 4) % 4;
    return this._legalSetByRot[r]?.has(`${x},${y}`) || false;
  }

  getLegalSpotsForRotation(_typeId, rot) {
    const r = ((rot % 4) + 4) % 4;
    return this._legalSpotsByRot[r] || [];
  }

  getLegalFollowerPlacements() {
    return this._legalFollowers;
  }
}

async function apiGet(params) {
  const qs = new URLSearchParams(params).toString();
  const r = await fetch(`${API}?${qs}`, { cache: "no-store" });
  const j = await r.json();
  if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}

async function apiPost(body) {
  const r = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const j = await r.json();
  if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}

export class OnlineClient {
  constructor({ onState, onAim, onPresence, onMyGames, onError }) {
    this.onState = onState;
    this.onAim = onAim;
    this.onPresence = onPresence;
    this.onMyGames = onMyGames;
    this.onError = onError;

    this.room = null;
    this.pid = null;
    this.name = "";
    this.es = null;
    this.hbTimer = null;
    this.pollTimer = null;
    this.myGamesTimer = null;
    this.lastStreamMsg = 0;
    this.serverOffsetMs = 0;
    this.lastVersion = 0;

    this._lastAimSent = 0;
    this._aimTimer = null;
    this._pendingAim = null;

    this._onVis = () => {
      if (this.room && this.pid) {
        this.sendHeartbeat(document.hidden, false);
        if (!document.hidden) this.syncNow();
      }
    };
    this._onUnload = () => {
      if (!this.room || !this.pid) return;
      try {
        const body = JSON.stringify({
          action: "heartbeat",
          room: this.room,
          pid: this.pid,
          name: this.name,
          hidden: true,
          offline: true,
        });
        navigator.sendBeacon(API, new Blob([body], { type: "application/json" }));
      } catch {}
    };
    document.addEventListener("visibilitychange", this._onVis);
    window.addEventListener("pagehide", this._onUnload);
  }

  disconnect() {
    if (this.es) {
      try { this.es.close(); } catch {}
      this.es = null;
    }
    clearInterval(this.hbTimer);
    clearInterval(this.pollTimer);
    clearInterval(this.myGamesTimer);
    clearTimeout(this._aimTimer);
    this.hbTimer = null;
    this.pollTimer = null;
    this.myGamesTimer = null;
    this._aimTimer = null;
    this.room = null;
  }

  async createRoom(pid, name, enableRiver) {
    this.pid = pid;
    this.name = name;
    const res = await apiPost({ action: "create", pid, name, enableRiver });
    this._attach(res.state.code, pid, name);
    this._handlePayload(res);
    return res;
  }

  async joinRoom(room, pid, name) {
    this.pid = pid;
    this.name = name;
    const code = String(room || "").trim().toUpperCase();
    const res = await apiPost({ action: "join", room: code, pid, name });
    this._attach(res.state.code, pid, name);
    this._handlePayload(res);
    return res;
  }

  async openRoom(room, pid, name) {
    this.pid = pid;
    this.name = name;
    const code = String(room || "").trim().toUpperCase();
    const res = await apiGet({ room: code, pid });
    this._attach(res.state.code, pid, name);
    this._handlePayload(res);
    // Send initial heartbeat so presence shows online immediately
    this.sendHeartbeat(document.hidden, false);
    return res;
  }

  async updateSettings(enableRiver) {
    if (!this.room || !this.pid) return;
    const res = await apiPost({ action: "update_settings", room: this.room, pid: this.pid, enableRiver });
    this._handlePayload(res);
    return res;
  }

  async startRoom() {
    if (!this.room || !this.pid) return;
    const res = await apiPost({ action: "start", room: this.room, pid: this.pid });
    this._handlePayload(res);
    return res;
  }

  async sendMove(move) {
    if (!this.room || !this.pid) return;
    clearTimeout(this._aimTimer);
    this._pendingAim = null;
    const res = await apiPost({ action: "move", room: this.room, pid: this.pid, move });
    this._handlePayload(res);
    return res;
  }

  sendAim(payload) {
    if (!this.room || !this.pid) return;
    const now = Date.now();
    if (!payload.active) {
      clearTimeout(this._aimTimer);
      this._pendingAim = null;
      this._lastAimSent = now;
      apiPost({ action: "aim", room: this.room, pid: this.pid, active: false }).catch(() => {});
      return;
    }
    this._pendingAim = payload;
    const wait = 300 - (now - this._lastAimSent);
    if (wait <= 0) {
      this._flushAim();
    } else if (!this._aimTimer) {
      this._aimTimer = setTimeout(() => {
        this._aimTimer = null;
        this._flushAim();
      }, wait);
    }
  }

  _flushAim() {
    if (!this._pendingAim || !this.room || !this.pid) return;
    const p = this._pendingAim;
    this._pendingAim = null;
    this._lastAimSent = Date.now();
    apiPost({ action: "aim", room: this.room, pid: this.pid, ...p }).catch(() => {});
  }

  sendHeartbeat(hidden = document.hidden, offline = false) {
    if (!this.room || !this.pid) return;
    apiPost({
      action: "heartbeat",
      room: this.room,
      pid: this.pid,
      name: this.name,
      hidden,
      offline,
    })
      .then((res) => {
        if (res && res.serverNow) this.serverOffsetMs = res.serverNow - Date.now();
      })
      .catch(() => {});
  }

  async syncNow(lastEvents = []) {
    if (!this.room || !this.pid) return;
    try {
      const res = await apiGet({ room: this.room, pid: this.pid });
      this._handlePayload(res, lastEvents);
    } catch (e) {
      if (this.onError) this.onError(e);
    }
  }

  async fetchMyGames(pid) {
    const usePid = pid || this.pid;
    if (!usePid) return null;
    try {
      const res = await apiGet({ action: "my_games", pid: usePid });
      if (this.onMyGames) this.onMyGames(res.games || [], res.promo || null);
      return res;
    } catch {
      return null;
    }
  }

  _handlePayload(res, extraEvents = []) {
    if (res.state && res.state.serverNow) {
      this.serverOffsetMs = res.state.serverNow - Date.now();
    }
    if (res.state && typeof res.state.v === "number") {
      if (res.state.code === this.room && res.state.v < this.lastVersion) return;
      this.lastVersion = res.state.v;
    }
    if (res.state && this.onState) {
      const evs = (res.state.lastEvents && res.state.lastEvents.length ? res.state.lastEvents : extraEvents) || [];
      this.onState(res.state, res.myGames || null, res.promo || null, evs);
    }
  }

  _attach(room, pid, name) {
    if (this.room === room && this.es) return;
    this.disconnect();
    this.room = room;
    this.lastVersion = 0;
    this.pid = pid;
    this.name = name;
    this.lastStreamMsg = Date.now();

    // Open SSE stream
    try {
      const es = new EventSource(`${STREAM}?room=${encodeURIComponent(room)}`);
      this.es = es;
      es.onmessage = (ev) => {
        this.lastStreamMsg = Date.now();
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.t === "hi") {
          // Re-sync after reconnect in case we missed a move during stream rollover
          this.syncNow();
        } else if (msg.t === "state") {
          if (!msg.v || msg.v > this.lastVersion) this.syncNow(msg.lastEvents || []);
        } else if (msg.t === "aim") {
          if (this.onAim) this.onAim(msg.aim || null);
        } else if (msg.t === "presence") {
          if (this.onPresence) this.onPresence(msg);
        }
      };
      es.onerror = () => {
        // EventSource automatically reconnects; fallback poll covers any gap
      };
    } catch {}

    // Heartbeat every 8 seconds (well within the 10s green online threshold)
    this.hbTimer = setInterval(() => {
      this.sendHeartbeat(document.hidden, false);
    }, 8000);

    // Fallback poll if SSE is silent > 35s (or unavailable in local dev)
    this.pollTimer = setInterval(() => {
      if (Date.now() - this.lastStreamMsg > 35_000) {
        this.syncNow();
      }
    }, 5000);

    // Refresh "Your games" every 20s so players notice when it's their turn in another room
    this.myGamesTimer = setInterval(() => {
      if (!document.hidden) this.fetchMyGames();
    }, 20_000);
  }
}
