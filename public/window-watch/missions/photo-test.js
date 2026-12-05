// Photo-map test mission. The panorama is the procedural city rendered WITH people baked into
// its pixels (tools/bake.html), standing in for a real 360 photo. Targets are baked in navy
// jackets; the recolor field turns them red at load time.
//
// people: u0..u1 / v0..v1 = box around the person in panorama u,v (v0 = window sill, v up).
// Mark these in game with debug mode (` key): fire at the top-left of the head, then at the
// bottom-right where the sill cuts them off. The entry is copied to your clipboard.
// recolor: optional, repaints their clothing. t0/t1: optional mask thresholds (default 24/60).
export default {
  id: 'photo-test',
  title: 'Silent Night',
  brief: 'It is 11:57 on Christmas Eve. Ten people in red jackets are watching the street from their windows. Put every one of them to sleep with a tranquilizer dart before midnight strikes. Leave everyone else alone.',
  targetLabel: 'Red jacket',
  timeLimit: 300,
  weather: 'rain',
  // tiles: optional sharper crops of a u,v box (here 4x). Zoom goes deeper where they exist.
  // maxUpscale: how far past an image's native resolution the scope may zoom (screen px per texel).
  world: {
    type: 'photo', url: 'textures/test-pano.jpg', maxUpscale: 4,
    tiles: [{ url: 'textures/test-tile.jpg', u0: 0.16465, u1: 0.19799, v0: 0.49652, v1: 0.54096 }],
  },
  start: { lon: 20, lat: 2, fov: 60 },
  landmarks: [{ lon: 20, label: 'Tree' }, { lon: 205, label: 'Clock' }],
  scoring: { hit: 100, streakBonus: 25, wrong: -150, wrongTimePenalty: 10, timeBonusPerSec: 2 },
  target: { jacket: 'red' },
  people: [
    {u0:  0.0029, u1:  0.00532, v0:  0.40326, v1:  0.40909, jacket:  'red', recolor:  '#c8102e'},
    {u0:  0.18001, u1:  0.18222, v0:  0.51404, v1:  0.51947, jacket:  'red', recolor:  '#c8102e'},
    {u0:  0.21972, u1:  0.22154, v0:  0.45984, v1:  0.46527, jacket:  'red', recolor:  '#c8102e'},
    {u0:  0.31679, u1:  0.31889, v0:  0.43548, v1:  0.44181, jacket:  'red', recolor:  '#c8102e'},
    {u0:  0.46706, u1:  0.46942, v0:  0.39724, v1:  0.40252, jacket:  'red', recolor:  '#c8102e'},
    {u0:  0.54132, u1:  0.54341, v0:  0.41442, v1:  0.41916, jacket:  'red', recolor:  '#c8102e'},
    {u0:  0.61142, u1:  0.61377, v0:  0.5124, v1:  0.51741, jacket:  'red', recolor:  '#c8102e'},
    {u0:  0.72306, u1:  0.72501, v0:  0.50965, v1:  0.51556, jacket:  'red', recolor:  '#c8102e'},
    {u0:  0.80523, u1:  0.80712, v0:  0.42927, v1:  0.43401, jacket:  'red', recolor:  '#c8102e'},
    {u0:  0.97365, u1:  0.9759, v0:  0.47291, v1:  0.47911, jacket:  'red', recolor:  '#c8102e'},
    {u0:  0.16809, u1:  0.17059, v0:  0.58057, v1:  0.58565, jacket:  'green'},
    {u0:  0.11906, u1:  0.12178, v0:  0.41671, v1:  0.42187, jacket:  'navy'},
    {u0:  0.58029, u1:  0.58306, v0:  0.56008, v1:  0.56544, jacket:  'grey'},
    {u0:  0.73986, u1:  0.74182, v0:  0.41964, v1:  0.42555, jacket:  'black'},
    {u0:  0.29952, u1:  0.30121, v0:  0.56297, v1:  0.56789, jacket:  'mustard'},
    {u0:  0.43543, u1:  0.43747, v0:  0.48242, v1:  0.48689, jacket:  'brown'},
    {u0:  0.52569, u1:  0.52777, v0:  0.3996, v1:  0.40434, jacket:  'teal'},
    {u0:  0.16152, u1:  0.16403, v0:  0.5652, v1:  0.57028, jacket:  'white'},
    {u0:  0.77332, u1:  0.77584, v0:  0.41859, v1:  0.42415, jacket:  'purple'},
    {u0:  0.91312, u1:  0.91511, v0:  0.45885, v1:  0.46432, jacket:  'green'},
    {u0:  0.72303, u1:  0.72498, v0:  0.47364, v1:  0.47955, jacket:  'navy'},
    {u0:  0.63953, u1:  0.6415, v0:  0.41344, v1:  0.41887, jacket:  'grey'},
    {u0:  0.35738, u1:  0.3591, v0:  0.39487, v1:  0.39955, jacket:  'black'},
    {u0:  0.4095, u1:  0.41125, v0:  0.44363, v1:  0.44938, jacket:  'mustard'},
    {u0:  0.31094, u1:  0.31305, v0:  0.52, v1:  0.52633, jacket:  'brown'},
    {u0:  0.41969, u1:  0.42144, v0:  0.41265, v1:  0.4184, jacket:  'teal'},
    {u0:  0.13208, u1:  0.13461, v0:  0.41417, v1:  0.41879, jacket:  'white'},
    {u0:  0.66019, u1:  0.66216, v0:  0.39684, v1:  0.40227, jacket:  'purple'},
    {u0:  0.8759, u1:  0.87818, v0:  0.53062, v1:  0.53672, jacket:  'green'},
    {u0:  0.80552, u1:  0.80741, v0:  0.52003, v1:  0.52477, jacket:  'navy'},
    {u0:  0.536, u1:  0.53808, v0:  0.50329, v1:  0.50803, jacket:  'grey'},
    {u0:  0.63433, u1:  0.63629, v0:  0.49639, v1:  0.50182, jacket:  'black'},
    {u0:  0.76678, u1:  0.7693, v0:  0.41859, v1:  0.42415, jacket:  'mustard'},
    {u0:  0.54127, u1:  0.54335, v0:  0.3996, v1:  0.40434, jacket:  'brown'},
    {u0:  0.41477, u1:  0.41652, v0:  0.49011, v1:  0.49586, jacket:  'teal'},
    {u0:  0.60495, u1:  0.60731, v0:  0.44129, v1:  0.4463, jacket:  'white'},
    {u0:  0.79978, u1:  0.80167, v0:  0.59566, v1:  0.6004, jacket:  'purple'},
    {u0:  0.11214, u1:  0.11486, v0:  0.4987, v1:  0.50386, jacket:  'green'},
  ],
};
