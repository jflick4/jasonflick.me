// Real-photo level: Poly Haven "sunset_jhbcentral" (CC0), Johannesburg CBD from a rooftop at dusk.
// The world is only this photograph plus zoom layers. Windows are metadata (jhb-windows.json:
// four corner directions each, plus which windows share a floor). People are cut-out sprites
// composited behind those windows (js/windowPeople.js): they walk the floor, switch lights on,
// step away from the glass. Darts are resolved when they land, so lead a walking target.
export default {
  id: 'jhb',
  title: 'Rooftop, Last Light',
  // the target changes every game (missions/targets.js): {n} and {who} are filled in from the rule
  briefTemplate: 'Johannesburg, dusk. The city is emptying out, but not every office. {n} {who} are still at work, in buildings all around you. Tranquilize every one before the lights go out.',
  brief: '', targetLabel: 'Red jacket',
  tip: 'Look all the way around. They move between windows, so lead a walking target. Shooters on the rooftops: a glint means one has you, so tag them first for a bonus and time back. Hold Shift to steady. After 20 seconds a search grid comes up and tightens with every sweep. And one window on the office block holds a golden spiral: zoom into it as far as you like.',
  timeLimit: 300,
  weather: 'none',
  ambience: 'dusk',          // wind and gusts, a far-off city hum, the music box on top
  dartSpeed: 240,
  seed: 11,
  world: {
    type: 'photo', url: 'textures/jhb-base.jpg', maxUpscale: 3, planetAxis: 'forward', defaultRange: 60,
    // Real-ESRGAN x4 close-ups of the office block (tools/esrgan_np.py on tools/crop.py views)
    tiles: [
      { url: 'textures/jhb/a.jpg', view: { lon: 213, lat: -38, hfov: 28 } },
      { url: 'textures/jhb/b.jpg', view: { lon: 239, lat: -36, hfov: 26 } },
      { url: 'textures/jhb/c1.jpg', view: { lon: 156, lat: -33, hfov: 26 } },
      { url: 'textures/jhb/c2.jpg', view: { lon: 184, lat: -36, hfov: 24 } },
      { url: 'textures/jhb/d1.jpg', view: { lon: 131, lat: -14, hfov: 29 } },
      { url: 'textures/jhb/d2.jpg', view: { lon: 294.5, lat: 10.5, hfov: 16 } },
      // the buildings all around (2026-12-08): art deco, high tower, glass block, long slab
      { url: 'textures/jhb/e1.jpg', view: { lon: 81.5, lat: 2.5, hfov: 10 } },
      { url: 'textures/jhb/e2.jpg', view: { lon: 123.2, lat: 18, hfov: 11 } },
      { url: 'textures/jhb/e3.jpg', view: { lon: 257.6, lat: -3.6, hfov: 8 } },
      { url: 'textures/jhb/e4.jpg', view: { lon: 316.4, lat: 7.6, hfov: 15 } },
    ],
  },
  windows: 'missions/jhb-windows.json',
  sprites: 'textures/people/people.json',
  crowd: { targets: 12, decoys: 48 },
  start: { lon: 222, lat: -32, fov: 60 },
  landmarks: [{ lon: 222, label: 'Office block' }, { lon: 183, label: 'Stair tower' }, { lon: 158, label: 'Round block' }, { lon: 123, label: 'High tower' }, { lon: 81, label: 'Art deco' },
    { lon: 257, label: 'Glass block' }, { lon: 294, label: 'Brown tower' }, { lon: 316, label: 'Long slab' }],
  // Enemy snipers (js/counterSnipers.js): points on roof lines read off the photo (parapet edge lon/lat)
  // and a guessed range. Each game puts a few of them in random nests; they move after firing.
  nests: [
    { lon: 124.6, lat: 36.2, dist: 230, label: 'High tower' },
    { lon: 88.6, lat: 15.2, dist: 150, label: 'Art deco' },
    { lon: 292.0, lat: 22.15, dist: 200, label: 'Brown tower' },
    { lon: 314.2, lat: 12.5, dist: 220, label: 'Long slab' },
    { lon: 41.3, lat: 11.75, dist: 120, label: 'Pale block' },
  ],
  scoring: { hit: 100, streakBonus: 25, wrong: -150, wrongTimePenalty: 10, timeBonusPerSec: 2 },
  target: { jacket: 'red' },
  people: [],
};
