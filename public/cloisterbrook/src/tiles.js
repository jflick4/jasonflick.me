/**
 * Full 72-tile base set (24 tile types, A-X) + 12-tile Rideau Canal / Ottawa River pack (11 designs, R1-R11).
 *
 * Edge order: [N, E, S, W] where values are "field" | "road" | "city" | "river".
 * Field half-ports (clockwise around perimeter, 0..7):
 *   N: 0 (NW), 1 (NE)
 *   E: 2 (NE), 3 (SE)
 *   S: 4 (SE), 5 (SW)
 *   W: 6 (SW), 7 (NW)
 */
export const BASE_TILE_TYPES = [
  {
    id: "A", name: "Basilica with Glebe road", count: 2,
    edges: ["field", "field", "road", "field"],
    cloister: true, cloisterAnchor: [0.5, 0.46],
    cities: [],
    roads: [{ edges: [2], anchor: [0.5, 0.84] }],
    fields: [{ ports: [0, 1, 2, 3, 4, 5, 6, 7], adjCities: [], anchor: [0.22, 0.24] }],
  },
  {
    id: "B", name: "Ottawa Basilica", count: 4,
    edges: ["field", "field", "field", "field"],
    cloister: true, cloisterAnchor: [0.5, 0.5],
    cities: [],
    roads: [],
    fields: [{ ports: [0, 1, 2, 3, 4, 5, 6, 7], adjCities: [], anchor: [0.22, 0.22] }],
  },
  {
    id: "C", name: "Parliament Hill citadel", count: 1,
    edges: ["city", "city", "city", "city"],
    cloister: false,
    pennantAnchor: [0.54, 0.34],
    cities: [{ edges: [0, 1, 2, 3], pennant: true, anchor: [0.5, 0.5] }],
    roads: [],
    fields: [],
  },
  {
    id: "D", name: "Parliament cap and Glebe street", count: 4, isStarting: true,
    edges: ["city", "road", "field", "road"],
    cloister: false,
    cities: [{ edges: [0], pennant: false, anchor: [0.5, 0.16] }],
    roads: [{ edges: [1, 3], anchor: [0.5, 0.5] }],
    fields: [
      { ports: [2, 7], adjCities: [0], anchor: [0.18, 0.35] },
      { ports: [3, 4, 5, 6], adjCities: [], anchor: [0.5, 0.78] },
    ],
  },
  {
    id: "E", name: "Gothic city cap", count: 5,
    edges: ["city", "field", "field", "field"],
    cloister: false,
    cities: [{ edges: [0], pennant: false, anchor: [0.5, 0.16] }],
    roads: [],
    fields: [{ ports: [2, 3, 4, 5, 6, 7], adjCities: [0], anchor: [0.5, 0.68] }],
  },
  {
    id: "F", name: "Heritage bridge quarter (pennant)", count: 2,
    edges: ["field", "city", "field", "city"],
    cloister: false,
    pennantAnchor: [0.5, 0.42],
    cities: [{ edges: [1, 3], pennant: true, anchor: [0.5, 0.5] }],
    roads: [],
    fields: [
      { ports: [0, 1], adjCities: [0], anchor: [0.5, 0.12] },
      { ports: [4, 5], adjCities: [0], anchor: [0.5, 0.88] },
    ],
  },
  {
    id: "G", name: "ByWard bridge quarter", count: 1,
    edges: ["field", "city", "field", "city"],
    cloister: false,
    cities: [{ edges: [1, 3], pennant: false, anchor: [0.5, 0.5] }],
    roads: [],
    fields: [
      { ports: [0, 1], adjCities: [0], anchor: [0.5, 0.12] },
      { ports: [4, 5], adjCities: [0], anchor: [0.5, 0.88] },
    ],
  },
  {
    id: "H", name: "Twin opposite quarters", count: 3,
    edges: ["city", "field", "city", "field"],
    cloister: false,
    cities: [
      { edges: [0], pennant: false, anchor: [0.5, 0.15] },
      { edges: [2], pennant: false, anchor: [0.5, 0.85] },
    ],
    roads: [],
    fields: [{ ports: [2, 3, 6, 7], adjCities: [0, 1], anchor: [0.5, 0.5] }],
  },
  {
    id: "I", name: "Twin corner quarters", count: 2,
    edges: ["city", "city", "field", "field"],
    cloister: false,
    cities: [
      { edges: [0], pennant: false, anchor: [0.5, 0.15] },
      { edges: [1], pennant: false, anchor: [0.85, 0.5] },
    ],
    roads: [],
    fields: [{ ports: [4, 5, 6, 7], adjCities: [0, 1], anchor: [0.34, 0.68] }],
  },
  {
    id: "J", name: "City cap and east-south street", count: 3,
    edges: ["city", "road", "road", "field"],
    cloister: false,
    cities: [{ edges: [0], pennant: false, anchor: [0.5, 0.16] }],
    roads: [{ edges: [1, 2], anchor: [0.64, 0.64] }],
    fields: [
      { ports: [2, 5, 6, 7], adjCities: [0], anchor: [0.28, 0.62] },
      { ports: [3, 4], adjCities: [], anchor: [0.82, 0.82] },
    ],
  },
  {
    id: "K", name: "City cap and south-west street", count: 3,
    edges: ["city", "field", "road", "road"],
    cloister: false,
    cities: [{ edges: [0], pennant: false, anchor: [0.5, 0.16] }],
    roads: [{ edges: [2, 3], anchor: [0.36, 0.64] }],
    fields: [
      { ports: [2, 3, 4, 7], adjCities: [0], anchor: [0.72, 0.62] },
      { ports: [5, 6], adjCities: [], anchor: [0.18, 0.82] },
    ],
  },
  {
    id: "L", name: "City cap and Glebe T-junction", count: 3,
    edges: ["city", "road", "road", "road"],
    cloister: false,
    cities: [{ edges: [0], pennant: false, anchor: [0.5, 0.15] }],
    roads: [
      { edges: [1], anchor: [0.78, 0.56] },
      { edges: [2], anchor: [0.5, 0.82] },
      { edges: [3], anchor: [0.22, 0.56] },
    ],
    fields: [
      { ports: [2, 7], adjCities: [0], anchor: [0.22, 0.38] },
      { ports: [3, 4], adjCities: [], anchor: [0.78, 0.8] },
      { ports: [5, 6], adjCities: [], anchor: [0.22, 0.8] },
    ],
  },
  {
    id: "M", name: "Gothic corner quarter (pennant)", count: 2,
    edges: ["city", "city", "field", "field"],
    cloister: false,
    pennantAnchor: [0.64, 0.28],
    cities: [{ edges: [0, 1], pennant: true, anchor: [0.68, 0.32] }],
    roads: [],
    fields: [{ ports: [4, 5, 6, 7], adjCities: [0], anchor: [0.28, 0.72] }],
  },
  {
    id: "N", name: "Gothic corner quarter", count: 3,
    edges: ["city", "city", "field", "field"],
    cloister: false,
    cities: [{ edges: [0, 1], pennant: false, anchor: [0.68, 0.32] }],
    roads: [],
    fields: [{ ports: [4, 5, 6, 7], adjCities: [0], anchor: [0.28, 0.72] }],
  },
  {
    id: "O", name: "ByWard corner and street (pennant)", count: 2,
    edges: ["city", "city", "road", "road"],
    cloister: false,
    pennantAnchor: [0.68, 0.26],
    cities: [{ edges: [0, 1], pennant: true, anchor: [0.7, 0.3] }],
    roads: [{ edges: [2, 3], anchor: [0.36, 0.64] }],
    fields: [
      { ports: [4, 7], adjCities: [0], anchor: [0.46, 0.52] },
      { ports: [5, 6], adjCities: [], anchor: [0.16, 0.84] },
    ],
  },
  {
    id: "P", name: "Corner quarter and street", count: 3,
    edges: ["city", "city", "road", "road"],
    cloister: false,
    cities: [{ edges: [0, 1], pennant: false, anchor: [0.7, 0.3] }],
    roads: [{ edges: [2, 3], anchor: [0.36, 0.64] }],
    fields: [
      { ports: [4, 7], adjCities: [0], anchor: [0.46, 0.52] },
      { ports: [5, 6], adjCities: [], anchor: [0.16, 0.84] },
    ],
  },
  {
    id: "Q", name: "Three-sided Parliament (pennant)", count: 1,
    edges: ["city", "city", "field", "city"],
    cloister: false,
    pennantAnchor: [0.5, 0.32],
    cities: [{ edges: [0, 1, 3], pennant: true, anchor: [0.5, 0.4] }],
    roads: [],
    fields: [{ ports: [4, 5], adjCities: [0], anchor: [0.5, 0.88] }],
  },
  {
    id: "R", name: "Three-sided ByWard Market", count: 3,
    edges: ["city", "city", "field", "city"],
    cloister: false,
    cities: [{ edges: [0, 1, 3], pennant: false, anchor: [0.5, 0.4] }],
    roads: [],
    fields: [{ ports: [4, 5], adjCities: [0], anchor: [0.5, 0.88] }],
  },
  {
    id: "S", name: "Three-sided city and gate (pennant)", count: 2,
    edges: ["city", "city", "road", "city"],
    cloister: false,
    pennantAnchor: [0.5, 0.3],
    cities: [{ edges: [0, 1, 3], pennant: true, anchor: [0.5, 0.38] }],
    roads: [{ edges: [2], anchor: [0.5, 0.86] }],
    fields: [
      { ports: [4], adjCities: [0], anchor: [0.78, 0.88] },
      { ports: [5], adjCities: [0], anchor: [0.22, 0.88] },
    ],
  },
  {
    id: "T", name: "Three-sided city and gate", count: 1,
    edges: ["city", "city", "road", "city"],
    cloister: false,
    cities: [{ edges: [0, 1, 3], pennant: false, anchor: [0.5, 0.38] }],
    roads: [{ edges: [2], anchor: [0.5, 0.86] }],
    fields: [
      { ports: [4], adjCities: [0], anchor: [0.78, 0.88] },
      { ports: [5], adjCities: [0], anchor: [0.22, 0.88] },
    ],
  },
  {
    id: "U", name: "Glebe straight street", count: 8,
    edges: ["road", "field", "road", "field"],
    cloister: false,
    cities: [],
    roads: [{ edges: [0, 2], anchor: [0.5, 0.5] }],
    fields: [
      { ports: [1, 2, 3, 4], adjCities: [], anchor: [0.78, 0.5] },
      { ports: [5, 6, 7, 0], adjCities: [], anchor: [0.22, 0.5] },
    ],
  },
  {
    id: "V", name: "Glebe curved street", count: 9,
    edges: ["field", "field", "road", "road"],
    cloister: false,
    cities: [],
    roads: [{ edges: [2, 3], anchor: [0.38, 0.62] }],
    fields: [
      { ports: [0, 1, 2, 3, 4, 7], adjCities: [], anchor: [0.68, 0.32] },
      { ports: [5, 6], adjCities: [], anchor: [0.18, 0.82] },
    ],
  },
  {
    id: "W", name: "Glebe three-way junction", count: 4,
    edges: ["field", "road", "road", "road"],
    cloister: false,
    cities: [],
    roads: [
      { edges: [1], anchor: [0.8, 0.5] },
      { edges: [2], anchor: [0.5, 0.8] },
      { edges: [3], anchor: [0.2, 0.5] },
    ],
    fields: [
      { ports: [0, 1, 2, 7], adjCities: [], anchor: [0.5, 0.22] },
      { ports: [3, 4], adjCities: [], anchor: [0.8, 0.8] },
      { ports: [5, 6], adjCities: [], anchor: [0.2, 0.8] },
    ],
  },
  {
    id: "X", name: "Glebe crossroads", count: 1,
    edges: ["road", "road", "road", "road"],
    cloister: false,
    cities: [],
    roads: [
      { edges: [0], anchor: [0.5, 0.2] },
      { edges: [1], anchor: [0.8, 0.5] },
      { edges: [2], anchor: [0.5, 0.8] },
      { edges: [3], anchor: [0.2, 0.5] },
    ],
    fields: [
      { ports: [1, 2], adjCities: [], anchor: [0.8, 0.2] },
      { ports: [3, 4], adjCities: [], anchor: [0.8, 0.8] },
      { ports: [5, 6], adjCities: [], anchor: [0.2, 0.8] },
      { ports: [7, 0], adjCities: [], anchor: [0.2, 0.2] },
    ],
  },
];

export const RIVER_TILE_TYPES = [
  {
    id: "R1", name: "Ottawa River spring", count: 1, isRiver: true, isRiverSpring: true,
    edges: ["field", "field", "river", "field"],
    riverEdges: [2],
    cloister: false, cities: [], roads: [],
    fields: [{ ports: [0, 1, 2, 3, 4, 5, 6, 7], adjCities: [], anchor: [0.2, 0.2] }],
  },
  {
    id: "R2", name: "Rideau Canal straight", count: 1, isRiver: true,
    edges: ["river", "field", "river", "field"],
    riverEdges: [0, 2],
    cloister: false, cities: [], roads: [],
    fields: [
      { ports: [1, 2, 3, 4], adjCities: [], anchor: [0.82, 0.5] },
      { ports: [5, 6, 7, 0], adjCities: [], anchor: [0.18, 0.5] },
    ],
  },
  {
    id: "R3", name: "Rideau Canal lock", count: 1, isRiver: true,
    edges: ["river", "field", "river", "field"],
    riverEdges: [0, 2],
    cloister: false, cities: [], roads: [],
    fields: [
      { ports: [1, 2, 3, 4], adjCities: [], anchor: [0.82, 0.5] },
      { ports: [5, 6, 7, 0], adjCities: [], anchor: [0.18, 0.5] },
    ],
  },
  {
    id: "R4", name: "Rideau Canal bend", count: 2, isRiver: true,
    edges: ["field", "field", "river", "river"],
    riverEdges: [2, 3],
    cloister: false, cities: [], roads: [],
    fields: [
      { ports: [0, 1, 2, 3, 4, 7], adjCities: [], anchor: [0.72, 0.28] },
      { ports: [5, 6], adjCities: [], anchor: [0.16, 0.84] },
    ],
  },
  {
    id: "R5", name: "Canal and Glebe bridge", count: 1, isRiver: true,
    edges: ["river", "road", "river", "road"],
    riverEdges: [0, 2],
    cloister: false, cities: [],
    roads: [{ edges: [1, 3], anchor: [0.5, 0.5] }],
    fields: [
      { ports: [1, 2], adjCities: [], anchor: [0.82, 0.18] },
      { ports: [3, 4], adjCities: [], anchor: [0.82, 0.82] },
      { ports: [5, 6], adjCities: [], anchor: [0.18, 0.82] },
      { ports: [7, 0], adjCities: [], anchor: [0.18, 0.18] },
    ],
  },
  {
    id: "R6", name: "Canal and twin quarters", count: 1, isRiver: true,
    edges: ["city", "river", "city", "river"],
    riverEdges: [1, 3],
    cloister: false,
    cities: [
      { edges: [0], pennant: false, anchor: [0.5, 0.14] },
      { edges: [2], pennant: false, anchor: [0.5, 0.86] },
    ],
    roads: [],
    fields: [
      { ports: [2, 7], adjCities: [0], anchor: [0.18, 0.34] },
      { ports: [3, 6], adjCities: [1], anchor: [0.18, 0.66] },
    ],
  },
  {
    id: "R7", name: "Canal and Ottawa Basilica", count: 1, isRiver: true,
    edges: ["river", "road", "river", "field"],
    riverEdges: [0, 2],
    cloister: true, cloisterAnchor: [0.74, 0.5],
    cities: [],
    roads: [{ edges: [1], anchor: [0.9, 0.5] }],
    fields: [
      { ports: [1, 2], adjCities: [], anchor: [0.82, 0.18] },
      { ports: [3, 4], adjCities: [], anchor: [0.82, 0.82] },
      { ports: [5, 6, 7, 0], adjCities: [], anchor: [0.18, 0.5] },
    ],
  },
  {
    id: "R8", name: "Canal bend and ByWard quarter", count: 1, isRiver: true,
    edges: ["city", "city", "river", "river"],
    riverEdges: [2, 3],
    cloister: false,
    cities: [{ edges: [0, 1], pennant: false, anchor: [0.72, 0.28] }],
    roads: [],
    fields: [
      { ports: [4, 7], adjCities: [0], anchor: [0.46, 0.52] },
      { ports: [5, 6], adjCities: [], anchor: [0.16, 0.84] },
    ],
  },
  {
    id: "R9", name: "Canal, city cap and bridge road", count: 1, isRiver: true,
    edges: ["city", "river", "road", "river"],
    riverEdges: [1, 3],
    cloister: false,
    cities: [{ edges: [0], pennant: false, anchor: [0.5, 0.15] }],
    roads: [{ edges: [2], anchor: [0.5, 0.78] }],
    fields: [
      { ports: [2], adjCities: [0], anchor: [0.82, 0.34] },
      { ports: [7], adjCities: [0], anchor: [0.18, 0.34] },
      { ports: [3, 4], adjCities: [], anchor: [0.8, 0.8] },
      { ports: [5, 6], adjCities: [], anchor: [0.2, 0.8] },
    ],
  },
  {
    id: "R10", name: "Canal bend and Glebe curve", count: 1, isRiver: true,
    edges: ["road", "road", "river", "river"],
    riverEdges: [2, 3],
    cloister: false, cities: [],
    roads: [{ edges: [0, 1], anchor: [0.68, 0.32] }],
    fields: [
      { ports: [1, 2], adjCities: [], anchor: [0.84, 0.16] },
      { ports: [0, 3, 4, 7], adjCities: [], anchor: [0.52, 0.52] },
      { ports: [5, 6], adjCities: [], anchor: [0.16, 0.84] },
    ],
  },
  {
    id: "R11", name: "Dow's Lake (Ottawa River)", count: 1, isRiver: true, isRiverLake: true,
    edges: ["river", "field", "field", "field"],
    riverEdges: [0],
    cloister: false, cities: [], roads: [],
    fields: [{ ports: [0, 1, 2, 3, 4, 5, 6, 7], adjCities: [], anchor: [0.2, 0.82] }],
  },
];

export const TILE_TYPES = BASE_TILE_TYPES;
export const ALL_TILE_TYPES = [...BASE_TILE_TYPES, ...RIVER_TILE_TYPES];
export const TILE_BY_ID = Object.fromEntries(ALL_TILE_TYPES.map((t) => [t.id, t]));
export const STARTING_TILE_ID = "D";
export const RIVER_SPRING_ID = "R1";
export const RIVER_LAKE_ID = "R11";

export function rotateEdge(edgeIdx, rot) {
  return (edgeIdx + ((rot % 4) + 4)) % 4;
}

export function rotatedEdges(typeId, rot) {
  const def = TILE_BY_ID[typeId];
  const k = ((rot % 4) + 4) % 4;
  return [
    def.edges[(0 - k + 4) % 4],
    def.edges[(1 - k + 4) % 4],
    def.edges[(2 - k + 4) % 4],
    def.edges[(3 - k + 4) % 4],
  ];
}

export function rotatePort(port, rot) {
  const k = ((rot % 4) + 4) % 4;
  return (port + 2 * k) % 8;
}

export function rotateAnchor([ax, ay], rot) {
  let x = ax;
  let y = ay;
  const k = ((rot % 4) + 4) % 4;
  for (let i = 0; i < k; i++) {
    const nx = 1 - y;
    const ny = x;
    x = nx;
    y = ny;
  }
  return [x, y];
}

export function createRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/** Build the 71-tile base draw deck (full 72 minus 1 starting tile D) */
export function createDeck(seed = Date.now()) {
  const deck = [];
  for (const t of BASE_TILE_TYPES) {
    const n = t.id === STARTING_TILE_ID ? t.count - 1 : t.count;
    for (let i = 0; i < n; i++) deck.push(t.id);
  }
  return shuffleInPlace(deck, createRng(seed));
}

/** Build the two-stage River + Base deck (10 shuffled middle river tiles -> R11 Lake -> 72 shuffled base tiles) */
export function createRiverDeck(seed = Date.now()) {
  const rng = createRng(seed);
  const midRiver = [];
  for (const t of RIVER_TILE_TYPES) {
    if (t.isRiverSpring || t.isRiverLake) continue;
    for (let i = 0; i < t.count; i++) midRiver.push(t.id);
  }
  shuffleInPlace(midRiver, rng);
  midRiver.push(RIVER_LAKE_ID);

  const baseAll = [];
  for (const t of BASE_TILE_TYPES) {
    for (let i = 0; i < t.count; i++) baseAll.push(t.id);
  }
  shuffleInPlace(baseAll, rng);
  return [...midRiver, ...baseAll];
}
