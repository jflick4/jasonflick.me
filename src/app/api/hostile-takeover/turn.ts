// How much the pot grows when the fight that decides it turns early. Worked out here from the armies, the seed and any
// mergers, never taken from a phone. It finds the same turning point that phones announce and the review shows.
import "../../../../public/hostile-takeover/units.js";
import "../../../../public/hostile-takeover/sim.js";
import "../../../../public/hostile-takeover/report.js";

type Row = [string, number, number, number];
type Battle = { map: string; seed: number; armies: Row[][]; deals?: { t: number; by: number; who: string }[] };
const { DATA, Report } = globalThis as unknown as { DATA: { bonus: (share: number) => number }; Report: { outlook: (o: Battle) => { w: number; share: number } | null } };

export function bonusOf(battle: Battle, winner: number) {
  try { const o = Report.outlook(battle); return o && o.w === winner ? DATA.bonus(o.share) : 1; } catch (e) { console.error("hostile-takeover bonus", e instanceof Error ? e.message : e); return 1; }
}
