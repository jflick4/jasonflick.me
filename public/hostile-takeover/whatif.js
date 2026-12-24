// Runs the replays for the match review off the main thread. In: one round's summary. Out: what the replays showed.
importScripts('units.js', 'sim.js', 'report.js');
onmessage = e => { const { key, R } = e.data, g = Report.whatIf(R); let r; while (!(r = g.next()).done); postMessage({ key, what: r.value }); };
