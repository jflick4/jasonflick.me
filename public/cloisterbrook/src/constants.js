export const GAME_NAME = "Cloisterbrook";

export const EDGES = ["N", "E", "S", "W"];
export const EDGE_INDEX = { N: 0, E: 1, S: 2, W: 3 };
export const OPPOSITE_EDGE = [2, 3, 0, 1];
export const DIR_DX = [0, 1, 0, -1];
export const DIR_DY = [-1, 0, 1, 0];

export const FOLLOWERS_PER_PLAYER = 7;

export const PLAYER_COLORS = [
  { id: "red", name: "Red", fill: "#D64030", light: "#F2705A", dark: "#8C2218", text: "#FFFFFF" },
  { id: "blue", name: "Blue", fill: "#2F6EC8", light: "#5C9CF0", dark: "#1B4280", text: "#FFFFFF" },
  { id: "yellow", name: "Yellow", fill: "#E5B73B", light: "#F8DA78", dark: "#9E7618", text: "#2A1F08" },
  { id: "green", name: "Green", fill: "#389848", light: "#64C472", dark: "#1F602A", text: "#FFFFFF" },
  { id: "black", name: "Charcoal", fill: "#3A3E44", light: "#686E78", dark: "#181A1E", text: "#FFFFFF" },
];

export const PALETTE = {
  grassHi: "#9CCB5A",
  grass: "#7FB347",
  grassLo: "#5E9436",
  grassDark: "#4C7F2C",
  roadEdge: "#8C6A3E",
  road: "#C9A46A",
  roadHi: "#E2C48E",
  wall: "#CFC3A8",
  wallHi: "#EDE5D2",
  wallLo: "#9C9078",
  wallDark: "#6E6553",
  roof: "#C4553A",
  roofHi: "#E27A58",
  roofLo: "#8E3524",
  roof2: "#B5652F",
  roof2Hi: "#D98A4E",
  shadow: "#1E2A12",
  tableBg: "#4E3824",
  tableDark: "#382617",
};
