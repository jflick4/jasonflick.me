// Pure-pixel test level: the world is ONE flat 360 image plus zoom layers, nothing else.
// Stand-in pictures (rendered, not photos) until the real panorama and close-ups arrive.
//
// tiles: zoom layers. {url, view: {lon, lat, hfov}} = a pinhole image looking at lon/lat with that
// horizontal field of view (tools/crop.py makes them); or {url, corners: [[lon,lat] x4]} for a
// photo registered by its four corners (tl, tr, br, bl). Layers can nest: l2 sits inside l1.
// people: u,v boxes in the base image (v0 = where the sill cuts them off). dist = metres, used
// for the rangefinder and dart drop. Everything here is metadata; the pixels are untouched.
export default {
  id: 'layers-test',
  title: 'Eight Floors Up',
  brief: 'Christmas Eve, 11:57 pm, rain on the avenue. Ten people in red jackets are standing at their windows. Tranquilize every one before midnight.',
  targetLabel: 'Red jacket',
  tip: 'Zoom in: the scope pulls sharper images as you go. Hold Shift to steady.',
  timeLimit: 300,
  weather: 'rain',
  dartSpeed: 240,
  world: {
    type: 'photo', url: 'textures/street-base.jpg', maxUpscale: 3,
    tiles: [
      { url: 'textures/layers/l1.jpg', view: { lon: 296, lat: -8, hfov: 20 } },
      { url: 'textures/layers/l2.jpg', view: { lon: 297.55, lat: -13.3, hfov: 3.6 } },
    ],
  },
  start: { lon: 296, lat: -8, fov: 60 },
  landmarks: [{ lon: 90, label: 'Uptown' }, { lon: 270, label: 'Downtown' }, { lon: 0, label: 'Across' }],
  scoring: { hit: 100, streakBonus: 25, wrong: -150, wrongTimePenalty: 10, timeBonusPerSec: 2 },
  target: { jacket: 'red' },
  people: [
    { u0: 0.77239, u1: 0.77367, v0: 0.52135, v1: 0.52439, jacket: 'red', dist: 148 },
    { u0: 0.82488, u1: 0.82817, v0: 0.41988, v1: 0.42882, jacket: 'red', dist: 53 },
    { u0: 0.92379, u1: 0.93137, v0: 0.29754, v1: 0.31427, jacket: 'red', dist: 28 },
    { u0: 0.99772, u1: 0.99877, v0: 0.60129, v1: 0.60352, jacket: 'red', dist: 190 },
    { u0: 0.01830, u1: 0.01935, v0: 0.64047, v1: 0.64256, jacket: 'red', dist: 201 },
    { u0: 0.07427, u1: 0.08160, v0: 0.41005, v1: 0.43009, jacket: 'red', dist: 24 },
    { u0: 0.22906, u1: 0.23019, v0: 0.51883, v1: 0.52150, jacket: 'red', dist: 167 },
    { u0: 0.81728, u1: 0.82072, v0: 0.52070, v1: 0.52974, jacket: 'red', dist: 51 },
    { u0: 0.82478, u1: 0.82807, v0: 0.43933, v1: 0.44829, jacket: 'red', dist: 52 },
    { u0: 0.92364, u1: 0.93122, v0: 0.40862, v1: 0.42888, jacket: 'red', dist: 23 },
    { u0: 0.74036, u1: 0.74453, v0: 0.47709, v1: 0.48681, jacket: 'green', dist: 46 },
    { u0: 0.00691, u1: 0.00796, v0: 0.61667, v1: 0.61885, jacket: 'navy', dist: 194 },
    { u0: 0.00002, u1: 0.00108, v0: 0.59602, v1: 0.59827, jacket: 'grey', dist: 189 },
    { u0: 0.01131, u1: 0.01236, v0: 0.63139, v1: 0.63351, jacket: 'black', dist: 198 },
    { u0: 0.01139, u1: 0.01244, v0: 0.55745, v1: 0.55986, jacket: 'mustard', dist: 184 },
    { u0: 0.09074, u1: 0.09723, v0: 0.28117, v1: 0.29671, jacket: 'brown', dist: 31 },
    { u0: 0.00905, u1: 0.01011, v0: 0.56312, v1: 0.56551, jacket: 'teal', dist: 184 },
    { u0: 0.00224, u1: 0.00330, v0: 0.61678, v1: 0.61894, jacket: 'white', dist: 193 },
    { u0: 0.97800, u1: 0.98730, v0: 0.44886, v1: 0.47058, jacket: 'navy', dist: 21 },
    { u0: 0.99763, u1: 0.99869, v0: 0.58528, v1: 0.58758, jacket: 'grey', dist: 187 },
    { u0: 0.07514, u1: 0.08242, v0: 0.24787, v1: 0.26175, jacket: 'mustard', dist: 32 },
    { u0: 0.01150, u1: 0.01255, v0: 0.55181, v1: 0.55423, jacket: 'brown', dist: 183 },
    { u0: 0.99766, u1: 0.99872, v0: 0.59067, v1: 0.59295, jacket: 'teal', dist: 188 },
    { u0: 0.01583, u1: 0.01688, v0: 0.56844, v1: 0.57083, jacket: 'navy', dist: 186 },
    { u0: 0.02279, u1: 0.02382, v0: 0.56807, v1: 0.57047, jacket: 'grey', dist: 187 },
    { u0: 0.00216, u1: 0.00322, v0: 0.64136, v1: 0.64338, jacket: 'black', dist: 200 },
    { u0: 0.01824, u1: 0.01929, v0: 0.61094, v1: 0.61319, jacket: 'mustard', dist: 193 },
    { u0: 0.99304, u1: 0.99410, v0: 0.57977, v1: 0.58211, jacket: 'brown', dist: 186 },
    { u0: 0.01130, u1: 0.01235, v0: 0.64572, v1: 0.64776, jacket: 'white', dist: 202 },
    { u0: 0.00085, u1: 0.99980, v0: 0.63660, v1: 0.63863, jacket: 'purple', dist: 199 },
    { u0: 0.01810, u1: 0.01915, v0: 0.59006, v1: 0.59238, jacket: 'black', dist: 189 },
    { u0: 0.01806, u1: 0.01911, v0: 0.57384, v1: 0.57622, jacket: 'mustard', dist: 187 },
    { u0: 0.00916, u1: 0.01022, v0: 0.58512, v1: 0.58744, jacket: 'brown', dist: 188 },
    { u0: 0.02027, u1: 0.02944, v0: 0.23078, v1: 0.24213, jacket: 'white', dist: 30 },
    { u0: 0.00213, u1: 0.00319, v0: 0.59600, v1: 0.59826, jacket: 'purple', dist: 189 },
    { u0: 0.81790, u1: 0.82133, v0: 0.39902, v1: 0.40797, jacket: 'green', dist: 53 },
  ],
};
