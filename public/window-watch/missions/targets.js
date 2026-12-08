// What the player has to find. One rule is drawn at random for each game (or forced with
// #find=<id> in the URL). Each rule is a test on a person's sprite metadata (people.json),
// so every rule has to match at least crowd.targets of the 100 people (people_v3.py makes sure).
export const RULES = [
  { id: 'red', label: 'Red jacket', plural: 'people in red jackets', colour: '#d4202c', test: (s) => s.jacket === 'red' },
  { id: 'green', label: 'Green jacket', plural: 'people in green jackets', colour: '#2f8a48', test: (s) => s.jacket === 'green' },
  { id: 'white', label: 'White jacket', plural: 'people in white jackets', colour: '#e8e8e2', test: (s) => s.jacket === 'white' },
  { id: 'yellow', label: 'Yellow jacket', plural: 'people in yellow jackets', colour: '#d0a630', test: (s) => s.jacket === 'yellow' },
  { id: 'santa', label: 'Santa hat', plural: 'people wearing Santa hats', colour: '#d4202c', test: (s) => s.hat === 'santa' },
  { id: 'phone', label: 'Person on a phone', plural: 'people on their phones', colour: '#8fb8ff', test: (s) => s.phone },
  { id: 'mug', label: 'Coffee drinker', plural: 'people holding a coffee mug', colour: '#c9a27a', test: (s) => s.mug },
  { id: 'glasses', label: 'Person in glasses', plural: 'people wearing glasses', colour: '#b8c4d8', test: (s) => s.glasses },
  { id: 'scarf', label: 'Red scarf', plural: 'people in red scarves', colour: '#b01a20', test: (s) => s.scarf === 'red' },
  { id: 'puffer', label: 'Puffer jacket', plural: 'people in quilted puffer jackets', colour: '#7f9bc4', test: (s) => s.style === 'puffer' },
];

const WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];

// Fill in the mission's target fields from a rule (random unless the URL names one)
export function applyRule(mission, all) {
  const want = (location.hash.match(/find=(\w+)/) || [])[1];
  const ok = RULES.filter((r) => all.filter(r.test).length >= mission.crowd.targets);
  const rule = ok.find((r) => r.id === want) || ok[Math.floor(Math.random() * ok.length)];
  const n = mission.crowd.targets;
  mission.rule = rule;
  mission.isTarget = rule.test;
  mission.targetLabel = rule.label;
  mission.targetColour = rule.colour;
  mission.brief = mission.briefTemplate.replace('{n}', WORDS[n] ?? String(n)).replace('{who}', rule.plural);
  return rule;
}
