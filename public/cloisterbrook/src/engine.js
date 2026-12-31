import {
  DIR_DX,
  DIR_DY,
  FOLLOWERS_PER_PLAYER,
  OPPOSITE_EDGE,
  PLAYER_COLORS,
} from "./constants.js";
import {
  RIVER_SPRING_ID,
  STARTING_TILE_ID,
  TILE_BY_ID,
  createDeck,
  createRiverDeck,
  rotateAnchor,
  rotateEdge,
  rotatePort,
  rotatedEdges,
} from "./tiles.js";

export function tileKey(x, y) {
  return `${x},${y}`;
}

export function parseTileKey(key) {
  const [x, y] = key.split(",").map(Number);
  return { x, y };
}

class UnionFind {
  constructor() {
    this.nodes = new Map();
  }
  add(id, meta) {
    this.nodes.set(id, { id, parent: id, ...meta });
  }
  find(id) {
    let cur = id;
    while (this.nodes.get(cur).parent !== cur) cur = this.nodes.get(cur).parent;
    let walk = id;
    while (walk !== cur) {
      const n = this.nodes.get(walk);
      const next = n.parent;
      n.parent = cur;
      walk = next;
    }
    return cur;
  }
  getRoot(id) {
    return this.nodes.get(this.find(id));
  }
  union(a, b, mergeFn) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return this.nodes.get(ra);
    const na = this.nodes.get(ra);
    const nb = this.nodes.get(rb);
    nb.parent = ra;
    if (mergeFn) mergeFn(na, nb);
    return na;
  }
}

export class GameEngine {
  constructor({ players = ["Player 1", "Player 2"], seed = Date.now(), deck = null, enableRiver = false } = {}) {
    if (players.length < 2 || players.length > 5) {
      throw new Error("Cloisterbrook supports 2 to 5 players.");
    }
    this.seed = seed;
    this.enableRiver = Boolean(enableRiver);
    this.players = players.map((name, idx) => ({
      id: idx,
      name: typeof name === "string" ? name : name.name,
      color: PLAYER_COLORS[idx],
      score: 0,
      followers: FOLLOWERS_PER_PLAYER,
      breakdown: {
        cityComplete: 0,
        roadComplete: 0,
        cloisterComplete: 0,
        cityIncomplete: 0,
        roadIncomplete: 0,
        cloisterIncomplete: 0,
        farmer: 0,
      },
    }));

    this.board = new Map();
    this.uf = new UnionFind();
    this.cloisters = new Map();
    this.followersOnBoard = [];
    this._nextFollowerId = 1;

    this.deck = deck ? [...deck] : (this.enableRiver ? createRiverDeck(seed) : createDeck(seed));
    this.discarded = [];
    this.currentPlayer = 0;
    this.turnNumber = 1;
    this.phase = "place_tile";
    this.currentTile = null;
    this.lastPlaced = null;
    this.log = [];
    this.endGameSummary = null;

    // River tracking state
    this.riverHead = null; // { x, y, outDir }
    this.lastRiverTurn = 0; // -1 = left, 0 = straight, +1 = right
    this.riverComplete = !this.enableRiver;

    if (this.enableRiver) {
      this._commitTile(0, 0, RIVER_SPRING_ID, 0, true);
      this.riverHead = { x: 0, y: 0, outDir: 2 }; // Spring opens South
    } else {
      this._commitTile(0, 0, STARTING_TILE_ID, 0, true);
    }
    this._drawNextPlayableTile();
  }

  /** Compute river turn (-1 left, 0 straight, +1 right) and next outDir for a river tile placed at riverHead */
  _riverStepInfo(typeId, rot) {
    const def = TILE_BY_ID[typeId];
    if (!def.isRiver || !this.riverHead) return null;
    const enterDir = OPPOSITE_EDGE[this.riverHead.outDir];
    const rEdges = def.riverEdges.map((e) => rotateEdge(e, rot));
    if (!rEdges.includes(enterDir)) return null;
    if (def.isRiverLake) {
      return { isLake: true, outDir: null, turn: 0 };
    }
    const outDir = rEdges.find((e) => e !== enterDir);
    // Relative to riverHead.outDir: same = straight (0), +1 mod 4 = right (+1), +3 mod 4 = left (-1)
    const delta = (outDir - this.riverHead.outDir + 4) % 4;
    const turn = delta === 0 ? 0 : delta === 1 ? 1 : delta === 3 ? -1 : 2;
    return { isLake: false, outDir, turn };
  }

  canPlaceTile(typeId, x, y, rot) {
    const key = tileKey(x, y);
    if (this.board.has(key)) return false;
    const def = TILE_BY_ID[typeId];
    const edges = rotatedEdges(typeId, rot);

    // River-specific placement rules
    if (def.isRiver && !this.riverComplete && this.riverHead) {
      const targetX = this.riverHead.x + DIR_DX[this.riverHead.outDir];
      const targetY = this.riverHead.y + DIR_DY[this.riverHead.outDir];
      if (x !== targetX || y !== targetY) return false;
      const step = this._riverStepInfo(typeId, rot);
      if (!step) return false;
      // No immediate U-turn: two consecutive 90-degree bends in the same direction are forbidden
      if (!step.isLake && step.turn !== 0 && step.turn === this.lastRiverTurn) {
        return false;
      }
      // River outlet cannot point directly into an already-occupied tile (prevents self-collision)
      if (!step.isLake && step.outDir !== null) {
        const nextX = x + DIR_DX[step.outDir];
        const nextY = y + DIR_DY[step.outDir];
        if (this.board.has(tileKey(nextX, nextY))) return false;
      }
    }

    let hasNeighbor = false;
    for (let dir = 0; dir < 4; dir++) {
      const nx = x + DIR_DX[dir];
      const ny = y + DIR_DY[dir];
      const neighbor = this.board.get(tileKey(nx, ny));
      if (neighbor) {
        hasNeighbor = true;
        if (neighbor.edges[OPPOSITE_EDGE[dir]] !== edges[dir]) {
          return false;
        }
      }
    }
    return hasNeighbor;
  }

  getFrontierSpots() {
    const spots = new Map();
    for (const tile of this.board.values()) {
      for (let dir = 0; dir < 4; dir++) {
        const nx = tile.x + DIR_DX[dir];
        const ny = tile.y + DIR_DY[dir];
        const k = tileKey(nx, ny);
        if (!this.board.has(k) && !spots.has(k)) {
          spots.set(k, { x: nx, y: ny, key: k });
        }
      }
    }
    return Array.from(spots.values());
  }

  getLegalPlacements(typeId = this.currentTile) {
    if (!typeId) return [];
    const results = [];
    for (const spot of this.getFrontierSpots()) {
      for (let rot = 0; rot < 4; rot++) {
        if (this.canPlaceTile(typeId, spot.x, spot.y, rot)) {
          results.push({ x: spot.x, y: spot.y, rot });
        }
      }
    }
    return results;
  }

  getLegalSpotsForRotation(typeId, rot) {
    if (!typeId) return [];
    const results = [];
    for (const spot of this.getFrontierSpots()) {
      if (this.canPlaceTile(typeId, spot.x, spot.y, rot)) {
        results.push({ x: spot.x, y: spot.y });
      }
    }
    return results;
  }

  _drawNextPlayableTile() {
    while (this.deck.length > 0) {
      const next = this.deck.shift();
      const legal = this.getLegalPlacements(next);
      if (legal.length > 0) {
        this.currentTile = next;
        this.phase = "place_tile";
        return next;
      }
      this.discarded.push(next);
      this.log.push({
        type: "discard",
        tileId: next,
        turn: this.turnNumber,
        message: `Tile ${next} (${TILE_BY_ID[next].name}) could not be placed and was discarded.`,
      });
    }
    this.currentTile = null;
    this.phase = "game_over";
    this._finalizeGame();
    return null;
  }

  placeTile(x, y, rot) {
    if (this.phase !== "place_tile") {
      throw new Error(`Cannot place tile in phase "${this.phase}".`);
    }
    if (!this.canPlaceTile(this.currentTile, x, y, rot)) {
      throw new Error(`Illegal placement for tile ${this.currentTile} at (${x}, ${y}) rot ${rot}.`);
    }
    const typeId = this.currentTile;
    const def = TILE_BY_ID[typeId];
    if (def.isRiver && !this.riverComplete && this.riverHead) {
      const step = this._riverStepInfo(typeId, rot);
      if (step.isLake) {
        this.riverComplete = true;
        this.riverHead = null;
      } else {
        this.riverHead = { x, y, outDir: step.outDir };
        if (step.turn !== 0) this.lastRiverTurn = step.turn;
      }
    }
    this._commitTile(x, y, typeId, rot, false);
    this.lastPlaced = { x, y, key: tileKey(x, y), typeId, rot };
    this.phase = "place_follower";
    this.log.push({
      type: "place_tile",
      playerId: this.currentPlayer,
      tileId: typeId,
      x,
      y,
      rot,
      turn: this.turnNumber,
    });
    return this.lastPlaced;
  }

  _commitTile(x, y, typeId, rot, isStarting) {
    const def = TILE_BY_ID[typeId];
    const key = tileKey(x, y);
    const edges = rotatedEdges(typeId, rot);

    const cityByEdge = [null, null, null, null];
    const roadByEdge = [null, null, null, null];
    const fieldByPort = new Array(8).fill(null);

    const cityNodes = def.cities.map((c, idx) => {
      const nodeId = `city:${key}:${idx}`;
      const rEdges = c.edges.map((e) => rotateEdge(e, rot));
      this.uf.add(nodeId, {
        kind: "city",
        openEdges: rEdges.length,
        tiles: new Set([key]),
        pennants: c.pennant ? 1 : 0,
        followers: [],
        completed: false,
      });
      for (const re of rEdges) cityByEdge[re] = nodeId;
      return { nodeId, localIdx: idx, edges: rEdges, pennant: c.pennant, anchor: rotateAnchor(c.anchor, rot) };
    });

    const roadNodes = def.roads.map((r, idx) => {
      const nodeId = `road:${key}:${idx}`;
      const rEdges = r.edges.map((e) => rotateEdge(e, rot));
      this.uf.add(nodeId, {
        kind: "road",
        openEdges: rEdges.length,
        tiles: new Set([key]),
        followers: [],
        completed: false,
      });
      for (const re of rEdges) roadByEdge[re] = nodeId;
      return { nodeId, localIdx: idx, edges: rEdges, anchor: rotateAnchor(r.anchor, rot) };
    });

    const fieldNodes = def.fields.map((f, idx) => {
      const nodeId = `field:${key}:${idx}`;
      const rPorts = f.ports.map((p) => rotatePort(p, rot));
      const adjCityNodes = f.adjCities.map((ci) => cityNodes[ci].nodeId);
      this.uf.add(nodeId, {
        kind: "field",
        tiles: new Set([key]),
        adjCityNodes: new Set(adjCityNodes),
        followers: [],
      });
      for (const rp of rPorts) fieldByPort[rp] = nodeId;
      return { nodeId, localIdx: idx, ports: rPorts, adjCityNodes, anchor: rotateAnchor(f.anchor, rot) };
    });

    let cloisterNode = null;
    if (def.cloister) {
      const anchor = rotateAnchor(def.cloisterAnchor || [0.5, 0.5], rot);
      cloisterNode = { key, x, y, follower: null, scored: false, anchor };
      this.cloisters.set(key, cloisterNode);
    }

    this.board.set(key, {
      x, y, key, typeId, rot, edges,
      cityByEdge, roadByEdge, fieldByPort,
      cityNodes, roadNodes, fieldNodes, cloisterNode, isStarting,
    });

    for (let dir = 0; dir < 4; dir++) {
      const nx = x + DIR_DX[dir];
      const ny = y + DIR_DY[dir];
      const neighbor = this.board.get(tileKey(nx, ny));
      if (!neighbor) continue;
      const opp = OPPOSITE_EDGE[dir];
      const edgeType = edges[dir];

      if (edgeType === "city") {
        const myNode = cityByEdge[dir];
        const nbNode = neighbor.cityByEdge[opp];
        const ra = this.uf.find(myNode);
        const rb = this.uf.find(nbNode);
        if (ra === rb) {
          this.uf.getRoot(ra).openEdges -= 2;
        } else {
          this.uf.union(ra, rb, (a, b) => {
            a.openEdges = a.openEdges + b.openEdges - 2;
            for (const tk of b.tiles) a.tiles.add(tk);
            a.pennants += b.pennants;
            a.followers.push(...b.followers);
          });
        }
      } else if (edgeType === "road") {
        const myNode = roadByEdge[dir];
        const nbNode = neighbor.roadByEdge[opp];
        const ra = this.uf.find(myNode);
        const rb = this.uf.find(nbNode);
        if (ra === rb) {
          this.uf.getRoot(ra).openEdges -= 2;
        } else {
          this.uf.union(ra, rb, (a, b) => {
            a.openEdges = a.openEdges + b.openEdges - 2;
            for (const tk of b.tiles) a.tiles.add(tk);
            a.followers.push(...b.followers);
          });
        }
      }

      // Connect field half-ports across field, road, AND river edges (each bank stays on its own side!)
      if (edgeType === "field" || edgeType === "road" || edgeType === "river") {
        const pairs = [
          [2 * dir, 2 * opp + 1],
          [2 * dir + 1, 2 * opp],
        ];
        for (const [myP, nbP] of pairs) {
          const myF = fieldByPort[myP];
          const nbF = neighbor.fieldByPort[nbP];
          if (myF && nbF) {
            this.uf.union(myF, nbF, (a, b) => {
              for (const tk of b.tiles) a.tiles.add(tk);
              for (const cn of b.adjCityNodes) a.adjCityNodes.add(cn);
              a.followers.push(...b.followers);
            });
          }
        }
      }
    }
  }

  getLegalFollowerPlacements() {
    if (this.phase !== "place_follower" || !this.lastPlaced) return [];
    const player = this.players[this.currentPlayer];
    if (player.followers <= 0) return [];
    const tile = this.board.get(this.lastPlaced.key);
    const options = [];
    const seenRoots = new Set();

    for (const c of tile.cityNodes) {
      const root = this.uf.getRoot(c.nodeId);
      if (root.followers.length === 0 && !seenRoots.has(root.id)) {
        seenRoots.add(root.id);
        options.push({ kind: "city", nodeId: c.nodeId, localIdx: c.localIdx, anchor: c.anchor, label: "City" });
      }
    }
    for (const r of tile.roadNodes) {
      const root = this.uf.getRoot(r.nodeId);
      if (root.followers.length === 0 && !seenRoots.has(root.id)) {
        seenRoots.add(root.id);
        options.push({ kind: "road", nodeId: r.nodeId, localIdx: r.localIdx, anchor: r.anchor, label: "Road" });
      }
    }
    if (tile.cloisterNode && !tile.cloisterNode.follower) {
      options.push({ kind: "cloister", nodeId: `cloister:${tile.key}`, localIdx: 0, anchor: tile.cloisterNode.anchor, label: "Basilica (cloister)" });
    }
    for (const f of tile.fieldNodes) {
      const root = this.uf.getRoot(f.nodeId);
      if (root.followers.length === 0 && !seenRoots.has(root.id)) {
        seenRoots.add(root.id);
        options.push({ kind: "field", nodeId: f.nodeId, localIdx: f.localIdx, anchor: f.anchor, label: "Farmer (field)" });
      }
    }
    return options;
  }

  placeFollower(kind, localIdx = 0) {
    if (this.phase !== "place_follower" || !this.lastPlaced) {
      throw new Error(`Cannot place follower in phase "${this.phase}".`);
    }
    const chosen = this.getLegalFollowerPlacements().find((o) => o.kind === kind && o.localIdx === localIdx);
    if (!chosen) throw new Error(`Illegal follower placement: ${kind}#${localIdx}.`);

    const player = this.players[this.currentPlayer];
    player.followers -= 1;
    const follower = {
      id: this._nextFollowerId++,
      playerId: player.id,
      tileKey: this.lastPlaced.key,
      kind,
      nodeId: chosen.nodeId,
      localIdx,
      anchor: chosen.anchor,
    };
    this.followersOnBoard.push(follower);

    if (kind === "cloister") {
      this.cloisters.get(this.lastPlaced.key).follower = follower;
    } else {
      this.uf.getRoot(chosen.nodeId).followers.push(follower);
    }

    this.log.push({ type: "place_follower", playerId: player.id, kind, tileKey: this.lastPlaced.key, turn: this.turnNumber });
    return this._completeTurn();
  }

  skipFollower() {
    if (this.phase !== "place_follower" || !this.lastPlaced) {
      throw new Error(`Cannot skip follower in phase "${this.phase}".`);
    }
    return this._completeTurn();
  }

  _awardMajority(followers, points, breakdownKey, reason) {
    if (followers.length === 0 || points <= 0) return [];
    const counts = new Map();
    for (const f of followers) counts.set(f.playerId, (counts.get(f.playerId) || 0) + 1);
    let maxCount = 0;
    for (const c of counts.values()) if (c > maxCount) maxCount = c;
    const winners = [];
    for (const [playerId, c] of counts.entries()) {
      if (c === maxCount) {
        const p = this.players[playerId];
        p.score += points;
        p.breakdown[breakdownKey] += points;
        winners.push(playerId);
      }
    }
    this.log.push({ type: "score", reason, points, winners, turn: this.turnNumber });
    return winners;
  }

  _returnFollowers(followers) {
    const ids = new Set(followers.map((f) => f.id));
    for (const f of followers) this.players[f.playerId].followers += 1;
    this.followersOnBoard = this.followersOnBoard.filter((f) => !ids.has(f.id));
  }

  _countNeighbors8(x, y) {
    let n = 0;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        if (this.board.has(tileKey(x + dx, y + dy))) n++;
      }
    }
    return n;
  }

  _completeTurn() {
    const tile = this.board.get(this.lastPlaced.key);
    const scoredEvents = [];

    const checkedCities = new Set();
    for (const c of tile.cityNodes) {
      const root = this.uf.getRoot(c.nodeId);
      if (checkedCities.has(root.id)) continue;
      checkedCities.add(root.id);
      if (root.openEdges === 0 && !root.completed) {
        root.completed = true;
        const points = root.tiles.size * 2 + root.pennants * 2;
        const winners = this._awardMajority(root.followers, points, "cityComplete", "Completed city");
        if (root.followers.length > 0) {
          scoredEvents.push({ kind: "city", points, winners, tiles: root.tiles.size, pennants: root.pennants });
          this._returnFollowers(root.followers);
          root.followers = [];
        }
      }
    }

    const checkedRoads = new Set();
    for (const r of tile.roadNodes) {
      const root = this.uf.getRoot(r.nodeId);
      if (checkedRoads.has(root.id)) continue;
      checkedRoads.add(root.id);
      if (root.openEdges === 0 && !root.completed) {
        root.completed = true;
        const points = root.tiles.size;
        const winners = this._awardMajority(root.followers, points, "roadComplete", "Completed road");
        if (root.followers.length > 0) {
          scoredEvents.push({ kind: "road", points, winners, tiles: root.tiles.size });
          this._returnFollowers(root.followers);
          root.followers = [];
        }
      }
    }

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const ck = tileKey(tile.x + dx, tile.y + dy);
        const cl = this.cloisters.get(ck);
        if (cl && !cl.scored && this._countNeighbors8(cl.x, cl.y) === 8) {
          cl.scored = true;
          if (cl.follower) {
            const winners = this._awardMajority([cl.follower], 9, "cloisterComplete", "Completed basilica");
            scoredEvents.push({ kind: "cloister", points: 9, winners });
            this._returnFollowers([cl.follower]);
            cl.follower = null;
          }
        }
      }
    }

    this.currentPlayer = (this.currentPlayer + 1) % this.players.length;
    this.turnNumber += 1;
    this._drawNextPlayableTile();
    return scoredEvents;
  }

  _finalizeGame() {
    const seenCities = new Set();
    for (const tile of this.board.values()) {
      for (const c of tile.cityNodes) {
        const root = this.uf.getRoot(c.nodeId);
        if (seenCities.has(root.id)) continue;
        seenCities.add(root.id);
        if (!root.completed && root.followers.length > 0) {
          this._awardMajority(root.followers, root.tiles.size + root.pennants, "cityIncomplete", "Incomplete city (end game)");
        }
      }
    }
    const seenRoads = new Set();
    for (const tile of this.board.values()) {
      for (const r of tile.roadNodes) {
        const root = this.uf.getRoot(r.nodeId);
        if (seenRoads.has(root.id)) continue;
        seenRoads.add(root.id);
        if (!root.completed && root.followers.length > 0) {
          this._awardMajority(root.followers, root.tiles.size, "roadIncomplete", "Incomplete road (end game)");
        }
      }
    }
    for (const cl of this.cloisters.values()) {
      if (!cl.scored && cl.follower) {
        this._awardMajority([cl.follower], 1 + this._countNeighbors8(cl.x, cl.y), "cloisterIncomplete", "Incomplete basilica (end game)");
      }
    }
    const seenFields = new Set();
    for (const tile of this.board.values()) {
      for (const f of tile.fieldNodes) {
        const root = this.uf.getRoot(f.nodeId);
        if (seenFields.has(root.id)) continue;
        seenFields.add(root.id);
        if (root.followers.length === 0) continue;
        const completedAdjCities = new Set();
        for (const cityNodeId of root.adjCityNodes) {
          const cityRoot = this.uf.getRoot(cityNodeId);
          if (cityRoot.completed) completedAdjCities.add(cityRoot.id);
        }
        const pts = completedAdjCities.size * 3;
        if (pts > 0) {
          this._awardMajority(root.followers, pts, "farmer", `Farmers (${completedAdjCities.size} completed cities)`);
        }
      }
    }

    const sorted = [...this.players].sort((a, b) => b.score - a.score);
    const topScore = sorted[0].score;
    this.endGameSummary = {
      winners: sorted.filter((p) => p.score === topScore).map((p) => p.id),
      standings: sorted.map((p) => ({
        id: p.id, name: p.name, color: p.color, score: p.score, breakdown: { ...p.breakdown },
      })),
    };
  }
}
