// Real-photo level: Poly Haven "sunset_jhbcentral" (CC0), Johannesburg CBD from a rooftop at dusk.
// The world is only this photograph plus zoom layers. Windows are metadata (jhb-windows.json:
// four corner directions each, plus which windows share a floor). People are cut-out sprites
// composited behind those windows (js/windowPeople.js): they walk the floor, switch lights on,
// step away from the glass. Darts are resolved when they land, so lead a walking target.
export default {
  id: 'jhb',
  title: 'Rooftop, Last Light',
  brief: 'Johannesburg, dusk. The office block across the road is emptying out. Twelve people in red jackets are still at their desks. Tranquilize every one before the building goes dark.',
  targetLabel: 'Red jacket',
  tip: 'They move between windows. Lead a walking target. Hold Shift to steady.',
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
    ],
  },
  windows: 'missions/jhb-windows.json',
  sprites: 'textures/people/people.json',
  crowd: { targets: 12, decoys: 48 },
  start: { lon: 222, lat: -32, fov: 60 },
  landmarks: [{ lon: 222, label: 'Office block' }, { lon: 183, label: 'Stair tower' }, { lon: 158, label: 'Round block' }, { lon: 124, label: 'White block' }, { lon: 294, label: 'Brown tower' }],
  scoring: { hit: 100, streakBonus: 25, wrong: -150, wrongTimePenalty: 10, timeBonusPerSec: 2 },
  target: { jacket: 'red' },
  people: [],
};
