// The numbers behind Midnight Lot. No DOM and no 3D in here, so it can be run and tested in Node.
export const STALLS = [
  { id: "noodle", name: "Noodle cart", unlock: 0, base: 15, rate: 1 },
  { id: "kitchen", name: "Prep kitchen", unlock: 150, base: 45, rate: 4 },
  { id: "thrift", name: "Thrift stall", unlock: 2500, base: 750, rate: 20 },
  { id: "arcade", name: "Arcade", unlock: 40000, base: 12000, rate: 110 },
  { id: "stage", name: "Main stage", unlock: 600000, base: 180000, rate: 600 },
];
export const PLACES = [
  { id: "lot", name: "Parking lot", mult: 1, need: 0, text: "Where it starts. Cars honk, noodles sell." },
  { id: "roof", name: "Rooftop", mult: 2, need: 2e7, text: "A richer crowd with a view of the whole city." },
  { id: "pier", name: "Pier", mult: 5, need: 4e8, text: "Weekend tourists, a Ferris wheel and salt air." },
  { id: "metro", name: "Last stop", mult: 12, need: 9e9, text: "A train pulls in and everybody is hungry." },
];
// want = what tonight's crowd will happily pay, per stall. The best price is always equal to it.
export const WEATHER = [
  { id: "clear", name: "Clear night", tip: "Normal crowd, normal prices.", want: [1, 1, 1, 1, 1] },
  { id: "rain", name: "Rain night", tip: "Everyone wants hot food and a roof.", want: [1.6, 1.4, 0.6, 1.35, 0.7] },
  { id: "heat", name: "Heat wave", tip: "Too hot for soup. The stage is packed.", want: [0.7, 0.8, 1.2, 1.1, 1.6] },
  { id: "cold", name: "Cold snap", tip: "Coats and noodles fly off the shelves.", want: [1.4, 1.2, 1.7, 0.9, 0.7] },
];
export const NIGHT = 180; // seconds of play in one night
export const GROWTH = 1.15, DOUBLE_EVERY = 25, AWAY_CAP = 10 * 3600, AWAY_RATE = 0.5, LAB_SLOTS = 3;

export const fresh = () => ({
  v: 1, cash: 0, life: 0, total: 0, place: 0, lv: [1, 0, 0, 0, 0], price: [1, 1, 1, 1, 1],
  night: 0, clock: 0, weather: 0, next: 1, boost: 0, shelf: [], book: [], raids: 0, raidAt: 0, served: 0, seen: Date.now(),
});
export const weatherFor = (s) => {
  const w = WEATHER[s.weather] || WEATHER[0];
  return w;
};
export const demand = (p, want) => Math.max(0, 2 - p / want); // 1 at the best price
export const priceFactor = (p, want) => p * demand(p, want);
export function shelfBonus(s, i) {
  const w = WEATHER[s.weather].id;
  return s.shelf.reduce((a, x) => a + (x.stall < 0 || x.stall === i ? x.bonus : 0) + (x.when === w ? x.bonus : 0), 1);
}
export const levelPower = (l) => l * Math.pow(2, Math.floor(l / DOUBLE_EVERY));
export function stallRate(s, i, l = s.lv[i]) {
  if (!l) return 0;
  return STALLS[i].rate * levelPower(l) * PLACES[s.place].mult * priceFactor(s.price[i], weatherFor(s).want[i]) * shelfBonus(s, i);
}
export const rate = (s) => STALLS.reduce((a, _, i) => a + stallRate(s, i), 0) * (s.boost > 0 ? 2 : 1);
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
  Object.assign(s, { place: s.place + 1, cash: 0, life: 0, lv: [1, 0, 0, 0, 0], boost: 0 });
  return true;
}
export const labCost = (s) => Math.max(500, rate(s) * 45) * (1 + 0.15 * s.book.length);
export const raidPrize = (s) => Math.max(200, rate(s) * 90);
export function money(n) {
  if (n < 1e4) return "$" + (n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toLocaleString("en-US"));
  const u = ["K", "M", "B", "T", "Qa", "Qi", "Sx"]; let k = -1;
  while (n >= 999.5 && k < u.length - 1) { n /= 1000; k++; }
  return "$" + (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.round(n)) + u[k];
}
