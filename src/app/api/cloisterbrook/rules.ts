// Authoritative server-side rules wrapper for Cloisterbrook multiplayer.
// Reuses the exact shared GameEngine from public/cloisterbrook/src/engine.js.
import { createHash } from "crypto";
import { GameEngine } from "../../../../public/cloisterbrook/src/engine.js";

export type RoomStatus = "lobby" | "playing" | "finished";

export interface SeatRecord {
  pid: string;
  name: string;
  joinedAt: number;
}

export interface RoomMeta {
  code: string;
  hostPid: string;
  status: RoomStatus;
  enableRiver: boolean;
  seed: number;
  createdAt: number;
  updatedAt: number;
  v: number;
  seats: SeatRecord[];
}

export type Move =
  | { k: "tile"; x: number; y: number; rot: number }
  | { k: "follower"; kind: string; localIdx: number }
  | { k: "skip" };

export interface AimState {
  seat: number;
  alias: string;
  name: string;
  x: number;
  y: number;
  rot: number;
  legal: boolean;
  active: boolean;
  at: number;
}

export interface PresenceRecord {
  name: string;
  seat: number | null;
  hidden?: boolean;
  offline?: boolean;
  at: number;
}

export interface RoomSummary {
  code: string;
  status: RoomStatus;
  enableRiver: boolean;
  turnNumber: number;
  currentSeat: number;
  currentPlayerName: string;
  currentPlayerPid: string | null;
  playerNames: string[];
  winnerNames: string[];
  updatedAt: number;
}

export function pidAlias(pid: string): string {
  return "cb_" + createHash("sha256").update("cloisterbrook-alias:" + pid).digest("hex").slice(0, 16);
}

export function presenceStatus(rec: PresenceRecord | undefined, now: number): "online" | "away" | "offline" {
  if (!rec || rec.offline) return "offline";
  const age = now - rec.at;
  if (age > 25_000) return "offline";
  if (rec.hidden || age > 10_000) return "away";
  return "online";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function replayEngine(meta: RoomMeta, moves: Move[]): any {
  const names = meta.seats.map((s) => s.name);
  const engine = new GameEngine({
    players: names,
    seed: meta.seed,
    enableRiver: meta.enableRiver,
  });
  for (const m of moves) {
    if (m.k === "tile") {
      engine.placeTile(m.x, m.y, m.rot);
    } else if (m.k === "follower") {
      engine.placeFollower(m.kind, m.localIdx);
    } else if (m.k === "skip") {
      engine.skipFollower();
    }
  }
  return engine;
}

export function validateAndApplyMove(
  meta: RoomMeta,
  moves: Move[],
  actorPid: string,
  move: unknown
):
  | { ok: true; newMoves: Move[]; events: unknown[]; engine: ReturnType<typeof replayEngine>; finished: boolean }
  | { ok: false; status: number; error: string } {
  if (meta.status !== "playing") {
    return { ok: false, status: 409, error: "Game is not currently in progress." };
  }
  const seatIdx = meta.seats.findIndex((s) => s.pid === actorPid);
  if (seatIdx < 0) {
    return { ok: false, status: 403, error: "Only seated players can take turns." };
  }
  const engine = replayEngine(meta, moves);
  if (engine.phase === "game_over") {
    return { ok: false, status: 409, error: "Game is already over." };
  }
  if (engine.currentPlayer !== seatIdx) {
    return { ok: false, status: 403, error: "It is not your turn." };
  }
  if (!move || typeof move !== "object") {
    return { ok: false, status: 400, error: "Invalid move payload." };
  }
  const m = move as Record<string, unknown>;
  const applied: Move[] = [];
  let events: unknown[] = [];

  if (m.k === "tile") {
    if (engine.phase !== "place_tile") {
      return { ok: false, status: 409, error: "Not in tile placement phase." };
    }
    const x = Number(m.x);
    const y = Number(m.y);
    const rot = Number(m.rot);
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(rot) || rot < 0 || rot > 3) {
      return { ok: false, status: 400, error: "Invalid tile coordinates or rotation." };
    }
    if (!engine.canPlaceTile(engine.currentTile, x, y, rot)) {
      return { ok: false, status: 400, error: "Illegal tile placement." };
    }
    engine.placeTile(x, y, rot);
    applied.push({ k: "tile", x, y, rot });
    // Mirror local UX: if no legal follower placements exist, auto-skip follower so turn advances immediately.
    if (engine.phase === "place_follower" && engine.getLegalFollowerPlacements().length === 0) {
      events = engine.skipFollower() || [];
      applied.push({ k: "skip" });
    }
  } else if (m.k === "follower") {
    if (engine.phase !== "place_follower") {
      return { ok: false, status: 409, error: "Not in follower placement phase." };
    }
    const kind = String(m.kind || "");
    const localIdx = Number(m.localIdx ?? 0);
    const legal = engine.getLegalFollowerPlacements();
    const valid = legal.some((o: { kind: string; localIdx: number }) => o.kind === kind && o.localIdx === localIdx);
    if (!valid) {
      return { ok: false, status: 400, error: "Illegal follower placement." };
    }
    events = engine.placeFollower(kind, localIdx) || [];
    applied.push({ k: "follower", kind, localIdx });
  } else if (m.k === "skip") {
    if (engine.phase !== "place_follower") {
      return { ok: false, status: 409, error: "Not in follower placement phase." };
    }
    events = engine.skipFollower() || [];
    applied.push({ k: "skip" });
  } else {
    return { ok: false, status: 400, error: "Unknown move kind." };
  }

  return {
    ok: true,
    newMoves: [...moves, ...applied],
    events,
    engine,
    finished: engine.phase === "game_over",
  };
}

export function buildRoomSummary(meta: RoomMeta, engine: ReturnType<typeof replayEngine> | null): RoomSummary {
  const names = meta.seats.map((s) => s.name);
  if (!engine || meta.status === "lobby") {
    return {
      code: meta.code,
      status: "lobby",
      enableRiver: meta.enableRiver,
      turnNumber: 0,
      currentSeat: 0,
      currentPlayerName: names[0] || "Host",
      currentPlayerPid: meta.hostPid,
      playerNames: names,
      winnerNames: [],
      updatedAt: meta.updatedAt,
    };
  }
  const finished = engine.phase === "game_over";
  const curSeat = engine.currentPlayer;
  const winnerIds: number[] = finished && engine.endGameSummary ? engine.endGameSummary.winners : [];
  return {
    code: meta.code,
    status: finished ? "finished" : "playing",
    enableRiver: meta.enableRiver,
    turnNumber: engine.turnNumber,
    currentSeat: curSeat,
    currentPlayerName: names[curSeat] || "",
    currentPlayerPid: finished ? null : meta.seats[curSeat]?.pid ?? null,
    playerNames: names,
    winnerNames: winnerIds.map((id) => names[id] || ""),
    updatedAt: meta.updatedAt,
  };
}

export function buildPublicState(
  meta: RoomMeta,
  moves: Move[],
  aim: AimState | null,
  presenceMap: Record<string, PresenceRecord>,
  viewerPid: string | null,
  now: number,
  lastEvents: unknown[] = []
) {
  const mySeatIdx = viewerPid ? meta.seats.findIndex((s) => s.pid === viewerPid) : -1;
  const mySeat = mySeatIdx >= 0 ? mySeatIdx : null;
  const isHost = Boolean(viewerPid && viewerPid === meta.hostPid);

  // Count active spectators (presence entries not in seats and seen within 25s)
  const seatPids = new Set(meta.seats.map((s) => s.pid));
  let spectatorCount = 0;
  for (const [pid, rec] of Object.entries(presenceMap)) {
    if (!seatPids.has(pid) && presenceStatus(rec, now) !== "offline") {
      spectatorCount++;
    }
  }

  const seatsPublic = meta.seats.map((s, idx) => {
    const pres = presenceMap[s.pid];
    return {
      id: idx,
      alias: pidAlias(s.pid),
      name: s.name,
      isHost: s.pid === meta.hostPid,
      isMe: viewerPid === s.pid,
      presence: presenceStatus(pres, now),
      lastSeenAt: pres?.at ?? s.joinedAt,
      hidden: Boolean(pres?.hidden),
    };
  });

  if (meta.status === "lobby") {
    return {
      code: meta.code,
      status: meta.status,
      v: meta.v,
      enableRiver: meta.enableRiver,
      mySeat,
      isHost,
      isSpectator: mySeat === null,
      spectatorCount,
      serverNow: now,
      seats: seatsPublic,
      game: null,
      aim: null,
      lastEvents: [],
    };
  }

  const engine = replayEngine(meta, moves);
  const legalSpotsByRot: Record<number, { x: number; y: number }[]> = { 0: [], 1: [], 2: [], 3: [] };
  if (engine.phase === "place_tile" && engine.currentTile) {
    for (let r = 0; r < 4; r++) {
      legalSpotsByRot[r] = engine.getLegalSpotsForRotation(engine.currentTile, r);
    }
  }
  const legalFollowers = engine.phase === "place_follower" ? engine.getLegalFollowerPlacements() : [];

  // Expire stale aim older than 5 seconds
  const liveAim = aim && aim.active && now - aim.at < 5000 && engine.phase === "place_tile" && aim.seat === engine.currentPlayer ? aim : null;

  return {
    code: meta.code,
    status: engine.phase === "game_over" ? "finished" : "playing",
    v: meta.v,
    enableRiver: meta.enableRiver,
    mySeat,
    isHost,
    isSpectator: mySeat === null,
    spectatorCount,
    serverNow: now,
    seats: seatsPublic,
    aim: liveAim,
    lastEvents,
    game: {
      phase: engine.phase,
      turnNumber: engine.turnNumber,
      currentPlayer: engine.currentPlayer,
      currentTile: engine.currentTile,
      deckRemaining: engine.deck.length,
      discardedCount: engine.discarded.length,
      board: Array.from(engine.board.values()),
      followersOnBoard: engine.followersOnBoard,
      lastPlaced: engine.lastPlaced,
      legalSpotsByRot,
      legalFollowers,
      players: engine.players.map((pl: Record<string, unknown>, idx: number) => ({
        ...pl,
        alias: seatsPublic[idx]?.alias,
        isHost: seatsPublic[idx]?.isHost,
        isMe: seatsPublic[idx]?.isMe,
        presence: seatsPublic[idx]?.presence ?? "offline",
        lastSeenAt: seatsPublic[idx]?.lastSeenAt ?? 0,
        hidden: seatsPublic[idx]?.hidden ?? false,
      })),
      log: engine.log.slice(-24),
      endGameSummary: engine.endGameSummary,
    },
  };
}
