// Mission: the avenue. The city is analytic geometry ray-traced into the view sphere
// (js/city3d.js), seen from an 8th-floor window. People are placed by this rule into lit
// windows that face you; seed picks which windows.
export default {
  id: 'avenue-01',
  title: 'Eight Floors Up',
  brief: 'Christmas Eve, 11:57 pm, rain on the avenue. Ten people in red jackets are standing at their windows. Tranquilize every one before midnight. Darts are slow: the scope shows the range and a gold chevron where the dart will land.',
  targetLabel: 'Red jacket',
  tip: 'Some neighbours wear red Santa hats. Zoom in before you shoot. Far targets need holdover: put the gold chevron on them, not the crosshair.',
  timeLimit: 300,
  weather: 'rain',
  seed: 1225,
  dartSpeed: 240,
  world: { type: 'city3d' },
  start: { lon: 40, lat: -6, fov: 60 },
  landmarks: [{ lon: 90, label: 'Uptown' }, { lon: 270, label: 'Downtown' }, { lon: 0, label: 'Across' }],
  scoring: { hit: 100, streakBonus: 25, wrong: -150, wrongTimePenalty: 10, timeBonusPerSec: 2 },
  target: { jacket: 'red' },
  targetCount: 10,
  decoyCount: 26,
  people: [],
};
