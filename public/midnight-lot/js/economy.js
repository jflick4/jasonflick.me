// The numbers behind Midnight Lot. No DOM and no 3D in here, so it can be run and tested in Node.
// Five spots, each with its own costs. What stands on a spot depends on where you are.
export const STALLS = [
  { unlock: 0, base: 15, rate: 1 },
  { unlock: 150, base: 45, rate: 4 },
  { unlock: 2500, base: 750, rate: 20 },
  { unlock: 40000, base: 12000, rate: 110 },
  { unlock: 600000, base: 180000, rate: 600 },
];
// want = what the crowd will happily pay on a clear, rainy, hot and cold night. The best price is always equal to it.
export const STOCK = {
  noodle: { name: "Noodle cart", item: "bowl", unit: 14, want: [1, 1.6, 0.7, 1.4] },
  kitchen: { name: "Prep kitchen", unit: 6, want: [1, 1.4, 0.8, 1.2], built: "Bowls now ride the belt to your cart." },
  thrift: { name: "Thrift stall", unit: 38, want: [1, 0.6, 1.2, 1.7] },
  arcade: { name: "Arcade", unit: 2, want: [1, 1.35, 1.1, 0.9] },
  stage: { name: "Main stage", unit: 25, want: [1, 0.7, 1.6, 0.7] },
  taco: { name: "Taco truck", item: "taco", unit: 9, want: [1, 1.2, 1.5, 0.8] },
  tortilla: { name: "Tortilla oven", unit: 5, want: [1, 1.4, 0.7, 1.4], built: "Fresh tortillas now ride the belt to your truck." },
  boba: { name: "Boba bar", unit: 7, want: [1, 0.6, 1.8, 0.7] },
  fish: { name: "Fish and chips", item: "basket", unit: 16, want: [1, 1.5, 0.8, 1.4] },
  fry: { name: "Fry house", unit: 6, want: [1, 1.4, 0.7, 1.5], built: "Hot baskets now ride the belt to your boat." },
  cream: { name: "Ice cream parlour", unit: 8, want: [1, 0.6, 1.8, 0.6] },
  prizes: { name: "Prize booth", unit: 5, want: [1, 0.7, 1.4, 1.2] },
  sushi: { name: "Sushi bar", item: "plate", unit: 18, want: [1, 0.8, 1.5, 0.8] },
  rice: { name: "Rice room", unit: 7, want: [1, 1.5, 0.8, 1.4], built: "Plates now ride the belt to your bar." },
  records: { name: "Record shop", unit: 30, want: [1, 1.5, 0.7, 1.3] },
  karaoke: { name: "Karaoke booths", unit: 12, want: [1, 1.6, 0.8, 1.3] },
};
export const PLACES = [
  { id: "lot", name: "Parking lot", mult: 1, need: 0, text: "Where it starts. Cars honk, noodles sell.", stalls: ["noodle", "kitchen", "thrift", "arcade", "stage"] },
  { id: "roof", name: "Rooftop", mult: 2, need: 2e7, text: "Tacos and boba, with a view of the whole city.", stalls: ["taco", "tortilla", "boba", "arcade", "stage"] },
  { id: "pier", name: "Pier", mult: 5, need: 4e8, text: "Fish and chips, ice cream, prizes and salt air.", stalls: ["fish", "fry", "cream", "prizes", "stage"] },
  { id: "metro", name: "Last stop", mult: 12, need: 9e9, text: "Sushi, records and karaoke, deep underground.", stalls: ["sushi", "rice", "records", "karaoke", "stage"] },
];
export const here = (s, i) => STOCK[PLACES[s.place].stalls[i]];
export const want = (s, i) => here(s, i).want[s.weather] || 1;
export const WEATHER = [
  { id: "clear", name: "Clear night", tip: "Normal crowd, normal prices.", say: "On a clear night" },
  { id: "rain", name: "Rain night", say: "In the rain" },
  { id: "heat", name: "Heat wave", say: "In a heat wave" },
  { id: "cold", name: "Cold snap", say: "In a cold snap" },
];
export const NIGHT = 180; // seconds of play in one night
export const GROWTH = 1.15, DOUBLE_EVERY = 25, AWAY_CAP = 10 * 3600, AWAY_RATE = 0.5, LAB_SLOTS = 3;

export const fresh = () => ({
  v: 1, cash: 0, life: 0, total: 0, place: 0, lv: [1, 0, 0, 0, 0], price: [1, 1, 1, 1, 1],
  night: 0, clock: 0, weather: 0, next: 1, boost: 0, shelf: [], book: [], raids: 0, raidAt: 0, served: 0, seen: Date.now(),
  coins: 0, got: {}, own: { street: 1 }, hd: {}, skin: "street", wearHd: false, site: 0, twist: 0, down: [0, 0, 0, 0, 0], leak: {}, pals: 0,
});
export const demand = (p, want) => Math.max(0, 2 - p / want); // 1 at the best price
export const priceFactor = (p, want) => p * demand(p, want);
export function shelfBonus(s, i) {
  const w = WEATHER[s.weather].id;
  return s.shelf.reduce((a, x) => a + ((x.stall < 0 || x.stall === i ? x.bonus : 0) + (x.when === w ? x.bonus : 0)) * (s.leak && s.leak[x.text] > 0 ? 0.5 : 1), 1);
}
export const levelPower = (l) => l * Math.pow(2, Math.floor(l / DOUBLE_EVERY));
export function stallRate(s, i, l = s.lv[i]) {
  if (!l) return 0;
  return STALLS[i].rate * levelPower(l) * PLACES[s.place].mult * priceFactor(s.price[i], want(s, i)) * shelfBonus(s, i);
}
export const broken = (s, i) => !!s.down && s.down[i] > 0; // a saboteur got to it
export const rate = (s) => STALLS.reduce((a, _, i) => a + (broken(s, i) ? 0 : stallRate(s, i)), 0) * (s.boost > 0 ? 2 : 1) * (1 + 0.1 * Math.min(3, s.pals || 0));
export const tap = (s) => (3 * PLACES[s.place].mult + rate(s) * 0.07);
export function cost(s, i, l = s.lv[i]) {
  return i > 0 && l === 0 ? STALLS[i].unlock : STALLS[i].base * Math.pow(GROWTH, l);
}
export const isOpen = (s, i) => i === 0 || s.lv[i - 1] > 0;
export function plan(s, i, max) { // how many levels a press would buy, and what it costs
  let n = 0, c = 0, l = s.lv[i];
  do {
    const k = cost(s, i, l);
    if (n > 0 && c + k > s.cash) break;
    c += k; n++; l++;
  } while (max && s.lv[i] > 0 && n < 100);
  return { n, c, ok: s.cash >= c && isOpen(s, i) };
}
export function buy(s, i, max) {
  const p = plan(s, i, max);
  if (!p.ok) return 0;
  s.cash -= p.c; s.lv[i] += p.n;
  return p.n;
}
export function earn(s, n) { s.cash += n; s.life += n; s.total += n; }
export function tick(s, dt, rnd = Math.random) { // returns true when a new night starts
  earn(s, rate(s) * dt);
  s.boost = Math.max(0, s.boost - dt);
  s.raidAt = Math.max(0, s.raidAt - dt);
  if (s.down) s.down = s.down.map((d) => Math.max(0, d - dt));
  for (const k in s.leak) if ((s.leak[k] -= dt) <= 0) delete s.leak[k];
  s.clock += dt;
  if (s.clock < NIGHT) return false;
  s.clock = 0; s.night++; s.weather = s.next;
  do { s.next = Math.floor(rnd() * WEATHER.length); } while (s.next === s.weather);
  return true;
}
export function awayPay(s, now = Date.now()) {
  const secs = Math.max(0, Math.min(AWAY_CAP, (now - s.seen) / 1000));
  const each = STALLS.map((_, i) => stallRate(s, i) * secs * AWAY_RATE);
  return { secs, each, sum: each.reduce((a, b) => a + b, 0) };
}
export const canMove = (s) => s.place < PLACES.length - 1 && s.life >= PLACES[s.place + 1].need;
export function move(s) {
  if (!canMove(s)) return false;
  Object.assign(s, { place: s.place + 1, cash: 0, life: 0, lv: [1, 0, 0, 0, 0], price: [1, 1, 1, 1, 1], boost: 0, down: [0, 0, 0, 0, 0] });
  return true;
}
// Moon coins buy skins. They only come from big milestones, each paid once. Reads the save, so old saves get paid too.
export const COINS = { all: 25, move: 50, level: 5 };
export function award(s) {
  const out = [], give = (key, n, why) => { if (!s.got[key]) { s.got[key] = 1; s.coins += n; out.push({ n, why }); } };
  for (let p = 0; p < s.place; p++) { give(p + ":all", COINS.all, "All five stalls at the " + PLACES[p].name.toLowerCase()); give(p + ":move", COINS.move, "You moved up to the " + PLACES[p + 1].name.toLowerCase()); }
  if (s.lv.every((l) => l > 0)) give(s.place + ":all", COINS.all, "All five stalls are open");
  s.lv.forEach((l, i) => { for (let k = DOUBLE_EVERY; k <= l; k += DOUBLE_EVERY) give([s.place, i, k].join(":"), COINS.level, here(s, i).name + " reached level " + k); });
  return out;
}
export const labCost = (s) => Math.max(500, rate(s) * 45) * (1 + 0.15 * s.book.length);
export const raidPrize = (s) => Math.max(200, rate(s) * 90);
export function money(n) {
  if (n < 1e4) return "$" + (n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toLocaleString("en-US"));
  const u = ["K", "M", "B", "T", "Qa", "Qi", "Sx"]; let k = -1;
  while (n >= 999.5 && k < u.length - 1) { n /= 1000; k++; }
  return "$" + (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.round(n)) + u[k];
}
