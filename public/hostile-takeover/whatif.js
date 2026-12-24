// Runs the replays for the match review off the main thread. In: one round's summary. Out: what the replays showed.
importScripts('units.js', 'sim.js', 'report.js');
// Asked for an outlook instead, it says when a battle that is just starting will turn.
onmessage = e => { if (e.data.outlook) return postMessage({ key: e.data.key, turn: Report.outlook(e.data.outlook) }); const { key, R } = e.data, g = Report.whatIf(R); let r; while (!(r = g.next()).done); postMessage({ key, what: r.value }); };
