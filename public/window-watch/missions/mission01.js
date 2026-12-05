// Mission 01 — everything that defines a level lives in one data file.
// A future daily map is just another file like this (or the same JSON from a backend).
//
// world:   { type: 'procedural', seed }  uses the built-in generated city, or
//          { type: 'image', url: 'textures/my-city.jpg' }  for any 2:1 equirectangular photo.
// start:   where the scope points when the mission begins (degrees).
// target:  attributes a person must match to count as a target. Everyone else is a civilian.
// people:  u, v  = window centre in panorama texture coordinates (0..1, v = 0 at the bottom)
//          w, h  = window size in degrees (the person is drawn to fill it, sill at the bottom)
//          the rest is their look. wander: true makes them step out of view now and then.
//          Generated with tools/pickPeople.mjs; for a photo use debug mode (` key) to read u, v.
export default {
  id: 'xmas-eve-01',
  title: 'Silent Night',
  brief: 'It is 11:57 on Christmas Eve. Ten people in red jackets are watching the street from their windows. Put every one of them to sleep with a tranquilizer dart before midnight strikes. Leave everyone else alone.',
  targetLabel: 'Red jacket',
  timeLimit: 300,
  world: { type: 'procedural', seed: 1225 },
  start: { lon: 20, lat: 2, fov: 60 },
  landmarks: [
    { lon: 20, label: 'Tree' }, { lon: 205, label: 'Clock' }, { lon: 128, label: 'Spire' }, { lon: 292, label: 'Moon' },
  ],
  scoring: { hit: 100, streakBonus: 25, wrong: -150, wrongTimePenalty: 10, timeBonusPerSec: 2 },
  target: { jacket: 'red' },
  people: [
    {"u":0.00405,"v":0.40831,"w":1.219,"h":1.818,"jacket":"red","skin":"#d9a27c","hair":"#6b4a2a","hairStyle":"long","pose":"stand","hat":null,"scarf":"white","wander":false},
    {"u":0.18132,"v":0.51874,"w":1.116,"h":1.691,"jacket":"red","skin":"#f1c7a5","hair":"#8a2f1a","hairStyle":"bun","pose":"phone","hat":null,"scarf":null,"wander":false},
    {"u":0.22044,"v":0.46454,"w":0.919,"h":1.693,"jacket":"red","skin":"#e8b896","hair":"#1b1210","hairStyle":"bald","pose":"look","hat":null,"scarf":null,"wander":true},
    {"u":0.31781,"v":0.44096,"w":1.059,"h":1.972,"jacket":"red","skin":"#d9a27c","hair":"#8a2f1a","hairStyle":"bun","pose":"stand","hat":null,"scarf":null,"wander":false},
    {"u":0.46792,"v":0.40181,"w":1.185,"h":1.647,"jacket":"red","skin":"#a8704a","hair":"#d8d2c8","hairStyle":"short","pose":"look","hat":null,"scarf":null,"wander":false},
    {"u":0.54243,"v":0.41852,"w":1.049,"h":1.476,"jacket":"red","skin":"#d9a27c","hair":"#8a2f1a","hairStyle":"long","pose":"stand","hat":"beanie","scarf":null,"wander":false},
    {"u":0.61282,"v":0.51674,"w":1.185,"h":1.562,"jacket":"red","skin":"#d9a27c","hair":"#6b4a2a","hairStyle":"short","pose":"phone","hat":null,"scarf":"white","wander":false},
    {"u":0.72405,"v":0.51477,"w":0.985,"h":1.842,"jacket":"red","skin":"#a8704a","hair":"#d8d2c8","hairStyle":"bun","pose":"stand","hat":"beanie","scarf":null,"wander":true},
    {"u":0.80624,"v":0.43337,"w":0.951,"h":1.475,"jacket":"red","skin":"#d9a27c","hair":"#8a2f1a","hairStyle":"short","pose":"stand","hat":null,"scarf":null,"wander":false},
    {"u":0.97488,"v":0.47828,"w":1.133,"h":1.934,"jacket":"red","skin":"#e8b896","hair":"#6b4a2a","hairStyle":"bald","pose":"phone","hat":null,"scarf":"white","wander":true},
    {"u":0.16954,"v":0.58497,"w":1.259,"h":1.584,"jacket":"green","skin":"#7a4a2c","hair":"#3a2416","hairStyle":"short","pose":"phone","hat":"santa","scarf":"red","wander":false},
    {"u":0.1202,"v":0.42118,"w":1.372,"h":1.608,"jacket":"navy","skin":"#d9a27c","hair":"#1b1210","hairStyle":"bun","pose":"stand","hat":"beanie","scarf":"white","wander":true},
    {"u":0.58179,"v":0.56472,"w":1.395,"h":1.669,"jacket":"grey","skin":"#e8b896","hair":"#6b4a2a","hairStyle":"long","pose":"look","hat":null,"scarf":"white","wander":false},
    {"u":0.74076,"v":0.42476,"w":0.985,"h":1.842,"jacket":"black","skin":"#d9a27c","hair":"#3a2416","hairStyle":"long","pose":"look","hat":null,"scarf":null,"wander":false},
    {"u":0.30023,"v":0.56723,"w":0.851,"h":1.535,"jacket":"mustard","skin":"#e8b896","hair":"#1b1210","hairStyle":"short","pose":"stand","hat":"beanie","scarf":"white","wander":false},
    {"u":0.43648,"v":0.48629,"w":1.028,"h":1.393,"jacket":"brown","skin":"#7a4a2c","hair":"#1b1210","hairStyle":"short","pose":"stand","hat":"santa","scarf":null,"wander":false},
    {"u":0.52693,"v":0.4037,"w":1.049,"h":1.476,"jacket":"teal","skin":"#e8b896","hair":"#d8d2c8","hairStyle":"long","pose":"mug","hat":"beanie","scarf":null,"wander":true},
    {"u":0.16309,"v":0.5696,"w":1.259,"h":1.584,"jacket":"white","skin":"#d9a27c","hair":"#b08a4a","hairStyle":"bun","pose":"phone","hat":null,"scarf":"red","wander":false},
    {"u":0.77454,"v":0.4234,"w":1.27,"h":1.732,"jacket":"purple","skin":"#5a3520","hair":"#8a2f1a","hairStyle":"short","pose":"look","hat":null,"scarf":"white","wander":false},
    {"u":0.91403,"v":0.46359,"w":1.001,"h":1.705,"jacket":"green","skin":"#d9a27c","hair":"#6b4a2a","hairStyle":"long","pose":"look","hat":"beanie","scarf":null,"wander":true},
    {"u":0.72405,"v":0.47876,"w":0.985,"h":1.842,"jacket":"navy","skin":"#f1c7a5","hair":"#d8d2c8","hairStyle":"long","pose":"stand","hat":"santa","scarf":null,"wander":true},
    {"u":0.64062,"v":0.41814,"w":0.99,"h":1.691,"jacket":"grey","skin":"#a8704a","hair":"#8a2f1a","hairStyle":"bald","pose":"stand","hat":"beanie","scarf":"white","wander":false},
    {"u":0.35832,"v":0.39892,"w":0.867,"h":1.459,"jacket":"black","skin":"#f1c7a5","hair":"#1b1210","hairStyle":"long","pose":"stand","hat":"beanie","scarf":null,"wander":false},
    {"u":0.41044,"v":0.44861,"w":0.882,"h":1.792,"jacket":"mustard","skin":"#f1c7a5","hair":"#1b1210","hairStyle":"long","pose":"stand","hat":"beanie","scarf":"white","wander":true},
    {"u":0.31204,"v":0.52548,"w":1.059,"h":1.972,"jacket":"brown","skin":"#e8b896","hair":"#8a2f1a","hairStyle":"short","pose":"stand","hat":"beanie","scarf":"red","wander":false},
    {"u":0.42062,"v":0.41763,"w":0.882,"h":1.792,"jacket":"teal","skin":"#e8b896","hair":"#6b4a2a","hairStyle":"bald","pose":"look","hat":"santa","scarf":null,"wander":false},
    {"u":0.13322,"v":0.41817,"w":1.271,"h":1.44,"jacket":"white","skin":"#a8704a","hair":"#d8d2c8","hairStyle":"bun","pose":"stand","hat":null,"scarf":null,"wander":false},
    {"u":0.66112,"v":0.40154,"w":0.99,"h":1.691,"jacket":"purple","skin":"#e8b896","hair":"#3a2416","hairStyle":"bun","pose":"look","hat":"beanie","scarf":null,"wander":false},
    {"u":0.87693,"v":0.5359,"w":1.149,"h":1.901,"jacket":"green","skin":"#d9a27c","hair":"#6b4a2a","hairStyle":"short","pose":"phone","hat":null,"scarf":"white","wander":true},
    {"u":0.80624,"v":0.52413,"w":0.951,"h":1.475,"jacket":"navy","skin":"#f1c7a5","hair":"#1b1210","hairStyle":"long","pose":"look","hat":null,"scarf":"white","wander":true},
    {"u":0.53726,"v":0.50739,"w":1.049,"h":1.476,"jacket":"grey","skin":"#a8704a","hair":"#3a2416","hairStyle":"long","pose":"stand","hat":"santa","scarf":null,"wander":true},
    {"u":0.63549,"v":0.50109,"w":0.99,"h":1.691,"jacket":"black","skin":"#7a4a2c","hair":"#d8d2c8","hairStyle":"short","pose":"stand","hat":"beanie","scarf":"red","wander":false},
    {"u":0.76773,"v":0.4234,"w":1.27,"h":1.732,"jacket":"mustard","skin":"#7a4a2c","hair":"#3a2416","hairStyle":"long","pose":"look","hat":"beanie","scarf":"white","wander":false},
    {"u":0.54243,"v":0.4037,"w":1.049,"h":1.476,"jacket":"brown","skin":"#d9a27c","hair":"#3a2416","hairStyle":"bun","pose":"stand","hat":null,"scarf":null,"wander":false},
    {"u":0.41553,"v":0.49509,"w":0.882,"h":1.792,"jacket":"teal","skin":"#e8b896","hair":"#3a2416","hairStyle":"bald","pose":"mug","hat":"beanie","scarf":"white","wander":false},
    {"u":0.60628,"v":0.44563,"w":1.185,"h":1.562,"jacket":"white","skin":"#f1c7a5","hair":"#6b4a2a","hairStyle":"short","pose":"look","hat":"santa","scarf":null,"wander":false},
    {"u":0.80094,"v":0.59976,"w":0.951,"h":1.475,"jacket":"purple","skin":"#a8704a","hair":"#3a2416","hairStyle":"short","pose":"phone","hat":null,"scarf":null,"wander":false},
    {"u":0.11349,"v":0.50317,"w":1.372,"h":1.608,"jacket":"green","skin":"#d9a27c","hair":"#8a2f1a","hairStyle":"bald","pose":"look","hat":null,"scarf":null,"wander":true}
  ],
};
