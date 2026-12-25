// Hostile Takeover: everything about who fights, with what, and where.
// Plain data. Tune a number here and both the game and the balance test pick it up.
//
// style:  over | side | poke | punch | rope  (melee)   throw | gun | cast  (ranged)
// L:      weapon length in metres.  knock: launch speed in m/s before the target's mass.
// shot:   projectile spec for ranged units.  perk: special behaviour, handled in sim.js.
(function (root) {
  const DEPTS = [
    { id: 'bullpen', name: 'Bullpen', tie: 0xf2f2ea },
    { id: 'hr', name: 'HR', tie: 0xff7eb6 },
    { id: 'sales', name: 'Sales', tie: 0x37c26b },
    { id: 'marketing', name: 'Marketing', tie: 0xb05cff },
    { id: 'eng', name: 'Engineering', tie: 0x23c6d9 },
    { id: 'finance', name: 'Finance & Legal', tie: 0xe0b23c },
    { id: 'csuite', name: 'C-Suite', tie: 0x16181f },
    { id: 'legend', name: 'Legend', tie: 0xc6f135, secret: true },
  ];

  const UNITS = [
    // Bullpen
    { id: 'intern', dept: 'bullpen', name: 'Intern', cost: 60, hp: 105, speed: 3.6, mass: .8, scale: .9, w: 'coffee', L: .3, style: 'punch', range: 1.2, cd: .75, dmg: 13.2, knock: 2.2,
      look: { hair: 1, hc: 0x8a4f2a, lite: .35 }, desc: 'Unpaid. Unstoppable in groups. Swings a hot latte.',
      say: ['Is this billable?', 'For exposure!', 'I made coffee!'], ko: 'gave a wake-up call to' },
    { id: 'reception', dept: 'bullpen', name: 'Receptionist', cost: 110, hp: 135, speed: 2.9, mass: .95, w: 'phone', L: 1.05, style: 'rope', range: 1.7, cd: 1.0, dmg: 22, knock: 4,
      look: { hair: 2, hc: 0x3a2320, hat: 'headset', lite: .2 }, desc: 'Whirls a desk phone by its cord.',
      say: ['Please hold!', 'Do you have an appointment?', 'Transferring you!'], ko: 'put on permanent hold' },
    { id: 'mailroom', dept: 'bullpen', name: 'Mailroom clerk', cost: 150, hp: 130, speed: 2.7, mass: 1, w: 'parcel', L: .3, style: 'throw', range: 11, cd: 1.7, dmg: 26, knock: 5,
      shot: { kind: 'parcel', v: 12, r: .26, spread: .05 }, look: { hat: 'cap', hair: 1, hc: 0x20160f }, desc: 'Express delivery, overarm.',
      say: ['Sign here!', 'Handle with care!', 'Return to sender!'], ko: 'delivered a parcel through' },
    { id: 'janitor', dept: 'bullpen', name: 'Janitor', cost: 250, hp: 270, speed: 2.5, mass: 1.25, w: 'mop', L: 1.6, style: 'side', range: 2.1, cd: 1.35, dmg: 27, knock: 5.5, perk: 'puddle', perkCd: 5,
      look: { hat: 'cap', hair: 0, belly: 1.15 }, desc: 'Wide mop sweeps. Leaves wet floors that enemies slip on.',
      say: ['Wet floor!', 'I just cleaned that!', 'Seen it all.'], ko: 'mopped the floor with' },
    // HR
    { id: 'recruiter', dept: 'hr', name: 'Recruiter', cost: 140, hp: 170, speed: 2.9, mass: 1, w: 'lanyard', L: .5, style: 'throw', range: 9, cd: 2.2, dmg: 14.5, knock: 0,
      shot: { kind: 'lanyard', v: 17, r: .25, spread: .03, fx: 'pull' }, look: { hair: 2, hc: 0xc9793a, lite: .25 }, desc: 'Lassoes candidates with a lanyard and yanks them over.',
      say: ['Quick chat?', 'You\'re a great fit!', 'We\'re like a family!'], ko: 'onboarded' },
    { id: 'compliance', dept: 'hr', name: 'Compliance officer', cost: 240, hp: 490, speed: 2.1, mass: 1.7, w: 'binder', L: .55, style: 'punch', range: 1.4, cd: 1.3, dmg: 19.7, knock: 6, perk: 'shield', hitFx: 'slow',
      look: { hair: 3, hc: 0x6e6e74, hat: 'glasses' }, desc: 'Blocks shots with a policy binder. Hits wrap you in red tape.',
      say: ['Section 4, paragraph 9!', 'That\'s a violation!', 'Read the handbook!'], ko: 'wrapped up in red tape' },
    { id: 'mediator', dept: 'hr', name: 'Mediator', cost: 170, hp: 300, speed: 2.7, mass: 1, w: 'tissues', L: .3, style: 'throw', range: 9, cd: 1.3, dmg: 10.6, knock: 1.5, perk: 'heal', heal: 50,
      shot: { kind: 'tissue', v: 11, r: .25, spread: .02 }, look: { hair: 2, hc: 0xe8d9b0, lite: .3 }, desc: 'Heals teammates with thrown tissue boxes. Barely fights.',
      say: ['I hear you.', 'Use your I-statements!', 'This is a safe space!'], ko: 'talked it out with' },
    { id: 'hrdirector', dept: 'hr', name: 'HR director', cost: 900, hp: 740, speed: 2.2, mass: 1.5, scale: 1.12, w: 'stamp', L: .5, style: 'throw', range: 10, cd: 1.25, dmg: 28, knock: 1,
      shot: { kind: 'pinkslip', v: 15, r: .3, spread: .02, fx: 'fire' }, look: { hair: 2, hc: 0x9b1f3a, hat: 'glasses' }, desc: 'Pink slips. A moment later you are ejected from the building.',
      say: ['Got a minute?', 'We\'re letting you go!', 'Effective immediately!'], ko: 'terminated' },
    // Sales
    { id: 'caller', dept: 'sales', name: 'Cold caller', cost: 120, hp: 105, speed: 2.8, mass: .95, w: 'handset', L: .3, style: 'throw', range: 12, cd: 1.0, dmg: 12.2, knock: 2.5,
      shot: { kind: 'handset', v: 15, r: .16, spread: .07 }, look: { hat: 'headset', hair: 1, hc: 0xd8a24a, lite: .2 }, desc: 'Throws phones until somebody picks up.',
      say: ['Is now a bad time?', 'Don\'t hang up!', 'Quick question!'], ko: 'cold-called' },
    { id: 'roadwarrior', dept: 'sales', name: 'Road warrior', cost: 280, hp: 315, speed: 2.8, mass: 1.4, w: 'suitcase', L: .7, style: 'punch', range: 1.5, cd: 1.3, dmg: 27, knock: 7, perk: 'charge', perkCd: 5,
      look: { hair: 1, hc: 0x2a1c16, belly: 1.1 }, desc: 'Charges in behind a carry-on and bowls people over.',
      say: ['Priority boarding!', 'Coming through!', 'I have a connection!'], ko: 'checked, as baggage,' },
    { id: 'closer', dept: 'sales', name: 'The closer', cost: 480, hp: 400, speed: 2.6, mass: 1.3, scale: 1.05, w: 'club', L: 1.25, style: 'side', range: 1.9, cd: 1.5, dmg: 54, knock: 13,
      look: { hair: 4, hc: 0x1b1412, hat: 'shades' }, desc: 'Deals are done on the golf course. So are you.',
      say: ['Fore!', 'Always be closing!', 'Sign it!'], ko: 'closed' },
    { id: 'rainmaker', dept: 'sales', name: 'Rainmaker', cost: 700, hp: 680, speed: 2.1, mass: 1.5, scale: 1.12, w: 'cashgun', L: .9, style: 'gun', range: 11, cd: .11, dmg: 7.4, knock: 1.3, burst: 22, reload: 1.7,
      shot: { kind: 'cash', v: 21, r: .15, spread: .09, g: .3 }, look: { hair: 4, hc: 0xe6c25a, hat: 'shades', belly: 1.2 }, desc: 'Fully automatic cash cannon. Quarterly numbers go up.',
      say: ['Commission time!', 'Cha-ching!', 'It\'s raining!'], ko: 'bought out' },
    // Marketing
    { id: 'social', dept: 'marketing', name: 'Social manager', cost: 120, hp: 130, speed: 3.1, mass: .9, w: 'selfie', L: 1.7, style: 'poke', range: 2.4, cd: .95, dmg: 19.1, knock: 3.5,
      look: { hair: 2, hc: 0xff6fae, lite: .3 }, desc: 'Selfie stick used as a pike. Outranges most brawlers.',
      say: ['Smash that like!', 'Do it for the feed!', 'Hashtag ouch!'], ko: 'cancelled' },
    { id: 'designer', dept: 'marketing', name: 'Brand designer', cost: 230, hp: 180, speed: 2.9, mass: .95, w: 'swatches', L: .3, style: 'throw', range: 9.5, cd: 1.35, dmg: 15.2, knock: 2, volley: 3,
      shot: { kind: 'swatch', v: 17, r: .15, spread: .05, g: .15 }, look: { hat: 'beanie', hair: 1, hc: 0x222222 }, desc: 'Flings razor-sharp color swatches, three at a time.',
      say: ['Make it pop!', 'That\'s off-brand!', 'Kerning!'], ko: 'rebranded' },
    { id: 'influencer', dept: 'marketing', name: 'Influencer', cost: 400, hp: 170, speed: 2.8, mass: .95, w: 'ringlight', L: 1.1, style: 'side', range: 1.8, cd: 1.1, dmg: 15.2, knock: 3, perk: 'flash', perkCd: 4.2,
      look: { hair: 2, hc: 0xf4e3a1, hat: 'shades', lite: .4 }, desc: 'Ring light flash stuns everyone in front of it.',
      say: ['Use my promo code!', 'Get my good side!', 'Link in bio!'], ko: 'unfollowed' },
    { id: 'cmo', dept: 'marketing', name: 'CMO', cost: 1100, hp: 540, speed: 2.1, mass: 1.5, scale: 1.12, w: 'shirtgun', L: 1.1, style: 'gun', range: 13, cd: 1.9, dmg: 43, knock: 9,
      shot: { kind: 'shirt', v: 14, r: .28, spread: .04, boom: 2.5 }, look: { hair: 4, hc: 0x7a3fd0, hat: 'glasses' }, desc: 'T-shirt cannon. Campaigns go viral in a two-metre radius.',
      say: ['Free merch!', 'Going viral!', 'Brand awareness!'], ko: 'went viral on' },
    // Engineering
    { id: 'juniordev', dept: 'eng', name: 'Junior dev', cost: 130, hp: 170, speed: 3.0, mass: 1, w: 'keyboard', L: .95, style: 'over', two: 1, range: 1.5, cd: 1.0, dmg: 24, knock: 4,
      look: { hair: 1, hc: 0x4a2f1b, hat: 'glasses', lite: .1 }, desc: 'Mechanical keyboard, two hands, very loud.',
      say: ['Works on my machine!', 'Force push!', 'Tabs, not spaces!'], ko: 'pushed to production:' },
    { id: 'qa', dept: 'eng', name: 'QA tester', cost: 160, hp: 180, speed: 2.7, mass: .95, w: 'jar', L: .3, style: 'throw', range: 9, cd: 2.6, dmg: 10.9, knock: 1,
      shot: { kind: 'jar', v: 11, r: .2, spread: .05, fx: 'bugs' }, look: { hair: 3, hc: 0x9a5a2a, hat: 'glasses' }, desc: 'Throws jars of live bugs. The bugs are a feature.',
      say: ['Found one!', 'Can\'t reproduce!', 'Reopening the ticket!'], ko: 'filed a bug against' },
    { id: 'senior', dept: 'eng', name: 'Senior engineer', cost: 500, hp: 260, speed: 2.4, mass: 1.15, w: 'duck', L: .3, style: 'throw', range: 11, cd: 2.1, dmg: 42, knock: 9,
      shot: { kind: 'duck', v: 11.5, r: .24, spread: .06, boom: 2.4, fuse: 1.15 }, look: { hair: 0, beard: 1, hc: 0x5a4636, belly: 1.15 }, desc: 'Explains the problem to a rubber duck, then lobs the duck. It explodes.',
      say: ['It depends!', 'Legacy code!', 'Who wrote this? Me.'], ko: 'deprecated' },
    { id: 'tenx', dept: 'eng', name: '10x engineer', cost: 1000, hp: 435, speed: 3.5, mass: 1.1, w: 'laptop', L: .7, style: 'side', range: 1.5, cd: .62, dmg: 33, knock: 5, perk: 'fork', perkCd: 3.2,
      look: { hair: 1, hc: 0x15151a, hat: 'headphones' }, desc: 'Forks into more copies of themselves mid-fight.',
      say: ['Forking!', 'Ship it!', 'I rewrote it in a weekend!'], ko: 'refactored' },
    // Finance & Legal
    { id: 'accountant', dept: 'finance', name: 'Accountant', cost: 130, hp: 165, speed: 3.3, mass: .9, w: 'pen', L: .5, style: 'poke', range: 1.35, cd: .42, dmg: 12.2, knock: 1.4,
      look: { hat: 'visor', hair: 3, hc: 0x777777 }, desc: 'Stabs very quickly with a fountain pen. Shows the working.',
      say: ['It doesn\'t balance!', 'Receipts, please!', 'Write-off!'], ko: 'wrote off' },
    { id: 'auditor', dept: 'finance', name: 'Auditor', cost: 260, hp: 270, speed: 2.5, mass: 1.2, w: 'magnifier', L: 1.25, style: 'over', range: 1.9, cd: 1.3, dmg: 28, knock: 4.5, hitFx: 'mark',
      look: { hat: 'bowler', hair: 3, hc: 0x3b3b40 }, desc: 'Giant magnifying glass. Anyone hit takes 60% more damage.',
      say: ['Found an irregularity!', 'Interesting...', 'Explain this!'], ko: 'found discrepancies in' },
    { id: 'lawyer', dept: 'finance', name: 'Lawyer', cost: 440, hp: 330, speed: 2.4, mass: 1.2, w: 'gavel', L: .8, style: 'throw', range: 10, cd: 1.7, dmg: 25, knock: 1,
      shot: { kind: 'letter', v: 16, r: .25, spread: .02, fx: 'freeze' }, look: { hair: 5, hc: 0xeeeeea }, desc: 'Cease-and-desist letters freeze people on the spot.',
      say: ['Objection!', 'Cease! Desist!', 'That\'s $900 an hour!'], ko: 'settled out of court with' },
    { id: 'cfo', dept: 'finance', name: 'CFO', cost: 1400, hp: 690, speed: 2.2, mass: 2, scale: 1.2, w: 'axe', L: 1.7, style: 'side', two: 1, range: 2.4, cd: 1.6, dmg: 78, knock: 10,
      look: { hair: 3, hc: 0xa9a9a9, hat: 'glasses', belly: 1.2 }, desc: 'Makes budget cuts. With an axe.',
      say: ['Budget cuts!', 'We\'re trimming fat!', 'Headcount reduction!'], ko: 'cut' },
    // C-Suite
    { id: 'consultant', dept: 'csuite', name: 'Consultant', cost: 380, hp: 285, speed: 2.6, mass: 1.05, w: 'pointer', L: 1.4, style: 'poke', range: 2, cd: 1.1, dmg: 22, knock: 3, perk: 'bore', perkCd: 6,
      look: { hair: 4, hc: 0x6b4a2b }, desc: 'Presents a 94-slide deck. Everyone nearby falls asleep.',
      say: ['Next slide!', 'Let\'s circle back!', 'Low-hanging fruit!'], ko: 'right-sized' },
    { id: 'assistant', dept: 'csuite', name: 'Exec assistant', cost: 420, hp: 380, speed: 4.2, mass: 1, w: 'stapler', L: .4, style: 'gun', range: 6, cd: .2, dmg: 10.7, knock: 1.6, burst: 8, reload: .9, perk: 'leap', perkCd: 3.5,
      shot: { kind: 'staple', v: 24, r: .12, spread: .05, g: .1 }, look: { hair: 2, hc: 0x111114, hat: 'shades' }, desc: 'Guards the calendar. Leaps in and empties a stapler.',
      say: ['They\'re in a meeting!', 'Not on the calendar!', 'No walk-ins!'], ko: 'declined the invite from' },
    { id: 'chairman', dept: 'csuite', name: 'The chairman', cost: 1300, hp: 890, speed: 1.9, mass: 2.2, scale: 1.25, w: 'chair', L: .6, style: 'throw', range: 12, cd: 1.9, dmg: 72, knock: 13,
      shot: { kind: 'chair', v: 13, r: .5, spread: .03, pierce: 1 }, look: { hair: 5, hc: 0xf5f5f5, hat: 'monocle', belly: 1.3 }, desc: 'Chairs the board. By throwing chairs.',
      say: ['Motion carried!', 'Take a seat!', 'Meeting adjourned!'], ko: 'offered a seat to' },
    { id: 'ceo', dept: 'csuite', name: 'The CEO', cost: 2200, hp: 2625, speed: 2.0, mass: 4.5, scale: 1.7, w: 'desk', L: 1.5, style: 'over', two: 1, range: 2.9, cd: 1.9, dmg: 152, knock: 12, perk: 'allhands', perkCd: 7,
      look: { hair: 4, hc: 0xc9ccd4, hat: 'shades', belly: 1.1 }, desc: 'Twice your size, wields the corner-office desk, calls all-hands meetings that shake the floor.',
      say: ['ALL HANDS!', 'Think bigger!', 'Who are you again?'], ko: 'restructured' },
  ];

  UNITS.push(
    // The super boss. Hireable in the sandbox only. His tricks live in sim.js under gadgets().
    { id: 'craig', dept: 'legend', name: 'Craig', secret: true, cost: 6000, hp: 3700, speed: 2.5, mass: 4.4, scale: 1.55, w: 'zapper', L: 1.0, style: 'gun', range: 11, cd: .13, dmg: 13, knock: 1.6, burst: 9, reload: 1.3, perk: 'gadgets',
      shot: { kind: 'laser', v: 27, r: .13, spread: .045, g: 0 }, look: { hair: 1, hc: 0x5a3a22, hat: 'craig', suit: 0x39424f, pants: 0x252b35, gear: 'craig', belly: 1.12 }, desc: 'Built a suit out of office supplies. Patches himself, bounces shots back, flies, and undoes his mistakes.',
      say: ['I read your source code.', 'Actually, it\'s pronounced "gif".', 'Have you tried losing?', 'I built this at lunch.', 'That\'s a known issue. You are.', 'sudo sit down.'], ko: 'debugged' },
    // The other legend: an answer to Craig. Tricks in sim.js under tycoon().
    { id: 'jason', dept: 'legend', name: 'Jason', secret: true, cost: 2400, hp: 1500, speed: 2.7, mass: 2.6, scale: 1.3, w: 'moneybag', L: .3, style: 'throw', range: 10.5, cd: 1.35, dmg: 50, knock: 8, perk: 'tycoon',
      shot: { kind: 'moneybag', v: 13, r: .28, spread: .03, boom: 2.2 }, look: { hair: 1, hc: 0x7a5a3a, hat: 'jason', beard: 1, plaid: 1, pants: 0x6b5a3c, gear: 'jason' }, desc: 'Throws money at everything. Hires help mid-fight, sets up camp, and arrives by canoe.',
      say: ['Put it on my card!', 'I\'ll buy two!', 'Fresh air fixes this!', 'Canoe coming through!', 'What does it cost? Fine.', 'I brought snacks!'], ko: 'bought and re-wilded' },
    // Plays for money, then plays with it. Tricks in sim.js under gambler().
    { id: 'reed', dept: 'legend', name: 'Reid', secret: true, cost: 2400, hp: 1700, speed: 3.6, mass: 2.4, scale: 1.24, w: 'cards', L: .3, style: 'kick', range: 11, cd: 1.05, dmg: 60, knock: 7.5, perk: 'gambler',
      shot: { kind: 'football', v: 17, r: .24, g: .55, spread: .025, chain: 4 }, look: { hair: 1, hc: 0x2f2018, hat: 'reed', lite: .04, pants: 0xf4f4ee, gear: 'reed' }, desc: 'Professional soccer player, enthusiastic gambler. His ball bounces from person to person, and he bets on everything.',
      say: ['Top corner!', 'I like these odds!', 'Double or nothing!', 'Ref! REF!', 'Fifty bucks says I score.', 'Never bet against me.'], ko: 'nutmegged' },
    // Runs a farm with robots. Tricks in sim.js under farmer(). His robots switch off when he goes down.
    { id: 'kyler', dept: 'legend', name: 'Kyler', secret: true, cost: 2400, hp: 1500, speed: 2.7, mass: 2.5, scale: 1.28, w: 'pitchfork', L: .9, style: 'throw', range: 10.5, cd: 1.7, dmg: 46, knock: 9, perk: 'farmer',
      shot: { kind: 'hay', v: 13, r: .34, spread: .03 }, look: { hair: 1, hc: 0xb98a4a, hat: 'kyler', plaid: 1, pants: 0x24406e, gear: 'kyler' }, desc: 'Lives on a farm with lots of robots. Builds more mid-fight, rides a self-driving tractor, and flings hay bales. Take him out and the robots switch off.',
      say: ['The robots do the chores.', 'Up at five for this.', 'Have you met my robots?', 'Hay!', 'It drives itself!', 'Back to the barn!'], ko: 'harvested' },
    // Kyler's robots. Only he can build one, so nobody can hire them.
    { id: 'farmbot', dept: 'legend', name: 'Farm robot', secret: true, helper: 1, cost: 150, hp: 165, speed: 3, mass: 1.15, scale: .88, w: 'pitchfork', L: 1.1, style: 'poke', range: 1.7, cd: 1.05, dmg: 17, knock: 3.5,
      look: { hat: 'farmbot', gear: 'farmbot', metal: 0xb4c0c9, suit: 0x8fa3ad, pants: 0x59656f }, desc: 'Built in a barn. Does not sleep.',
      say: ['BEEP.', 'HARVESTING.', 'CHORE FOUND.', 'MOO?', 'LOW BATTERY.'], ko: 'composted' });

  // kind decides how a box is drawn; w,d,h are its solid size.
  const MAPS = {
    openplan: { name: 'Open-plan office', w: 26, d: 34, walls: 1,
      boxes: [
        { k: 'desk', x: -6.5, z: 0, w: 1.4, d: 3.2, h: .78 }, { k: 'desk', x: 6.5, z: 0, w: 1.4, d: 3.2, h: .78 },
        { k: 'partition', x: 0, z: -1.6, w: 4, d: .2, h: 1.25 }, { k: 'partition', x: 0, z: 1.6, w: 4, d: .2, h: 1.25 },
        { k: 'cooler', x: -12, z: 4, w: .8, d: .8, h: 1.5 }, { k: 'printer', x: 11.8, z: -5, w: 1.4, d: 1, h: 1.2 }],
      props: [['swivel', -5, 1], ['swivel', 5, -1], ['swivel', -8, -1], ['swivel', 8.2, 1.2], ['bin', 2.8, 0], ['plant', -2.9, 0], ['plant', 12, 15.8], ['plant', -12, -15.8], ['bin', -11, 5.5], ['carton', 10.4, -6], ['carton', 11.3, -6.6]] },
    boardroom: { name: 'Boardroom', w: 22, d: 32, walls: 1,
      boxes: [{ k: 'table', x: 0, z: 0, w: 3, d: 9, h: .8 }, { k: 'credenza', x: -10.3, z: 0, w: 1, d: 5, h: .9 }],
      props: [['swivel', -2.4, -3], ['swivel', -2.4, 0], ['swivel', -2.4, 3], ['swivel', 2.4, -3], ['swivel', 2.4, 0], ['swivel', 2.4, 3], ['plant', 10, 15], ['plant', -10, -15], ['plant', 10, -15], ['plant', -10, 15]] },
    rooftop: { name: 'Rooftop', w: 20, d: 32, walls: 0,
      boxes: [{ k: 'vent', x: -6, z: 0, w: 2, d: 2, h: 1.2 }, { k: 'vent', x: 6.5, z: 2.2, w: 2, d: 2, h: 1.2 }],
      props: [['carton', 8, -8], ['carton', -8, 9], ['bin', 4, -1], ['swivel', -3, 1.5]] },
    party: { name: 'Holiday party', w: 24, d: 32, walls: 1,
      boxes: [{ k: 'tree', x: 0, z: 0, w: 2, d: 2, h: 3 }, { k: 'buffet', x: -7.5, z: 0, w: 1.4, d: 4.4, h: .85 }, { k: 'buffet', x: 7.5, z: 0, w: 1.4, d: 4.4, h: .85 }],
      props: [['gift', 1.8, 1], ['gift', -1.7, .8], ['gift', 1.3, -1.7], ['gift', -1.3, -1.6], ['gift', 2.2, -.6], ['swivel', -5, 2], ['swivel', 5.4, -2], ['plant', 11, 15], ['plant', -11, -15]] },
    serverroom: { name: 'Craig\'s server room', w: 24, d: 32, walls: 1,
      boxes: [{ k: 'rack', x: -6.5, z: 0, w: 1.3, d: 3.4, h: 2.3 }, { k: 'rack', x: 6.5, z: 0, w: 1.3, d: 3.4, h: 2.3 }, { k: 'desk', x: 0, z: -13.6, w: 1.4, d: 3.2, h: .78 }],
      props: [['swivel', 1.6, -13], ['carton', 10.8, 6], ['carton', 10.8, 6.8], ['bin', -2.2, -13.4], ['carton', -10.9, -6], ['swivel', -3, .6]] },
  };

  // Enemy rows: [unit, x, z, count, spacing]. Rows are centred on x. z < 0 is the far side.
  // win: 'all' (default) | {survive: seconds} | {target: unitId}
  // Levels open one at a time. Each one brings a new hire, who stays for the rest of the campaign: the fight is picked to
  // show what they are good at, and tip says so when they are introduced. id is what progress is saved under.
  const LEVELS = [
    { id: 'first', name: 'First day', map: 'openplan', budget: 420, hire: 'intern', brief: 'Six interns want your parking space. Tap your side of the office to hire people.',
      tip: 'Cheap, fast and fragile. Hire more of them than the other side has.', foe: [['intern', 0, -7, 6, 1.6]] },
    { id: 'hold', name: 'Please hold', map: 'openplan', budget: 550, hire: 'reception', brief: 'Reception is double-booked. Settle it.',
      tip: 'Her phone cord reaches further than a coffee cup, so she hits first.', foe: [['intern', 0, -7, 4, 1.8], ['reception', 0, -9, 2, 3]] },
    { id: 'inbox', name: 'Inbox zero', map: 'openplan', budget: 700, hire: 'mailroom', brief: 'The mailroom has range. Close the gap fast or out-throw them.',
      tip: 'Throws from across the room. Keep somebody in front so nobody reaches him.', foe: [['mailroom', 0, -11, 3, 2.4], ['reception', 0, -7, 3, 3]] },
    { id: 'cold', name: 'Cold open', map: 'party', budget: 800, hire: 'caller', brief: 'Sales crashed the holiday party and brought receptionists.',
      tip: 'The longest throw for the money. Weak hits, but plenty of them.', foe: [['reception', 0, -7, 3, 2], ['caller', 0, -11, 3, 2.4]] },
    { id: 'tape', name: 'Red tape', map: 'openplan', budget: 900, hire: 'compliance', brief: 'A wall of phones and parcels. Walk through it.',
      tip: 'Blocks most of what is thrown at them. Put them in front.', foe: [['caller', 0, -12, 5, 2], ['mailroom', 0, -14, 3, 3.5], ['intern', 0, -7, 3, 3]] },
    { id: 'wet', name: 'Wet floor', map: 'boardroom', budget: 950, hire: 'janitor', brief: 'Seventeen interns and no adult supervision.',
      tip: 'Wide sweeps and slippery puddles. Made for crowds.', foe: [['intern', 0, -7, 17, 1.5]] },
    { id: 'merge', name: 'Merge conflict', map: 'boardroom', budget: 1000, hire: 'juniordev', brief: 'Engineering booked this room. So did you.',
      tip: 'The best all-round brawler for the price. Good in any team.', foe: [['juniordev', 0, -7, 5, 1.9], ['mailroom', 0, -11, 2, 4]] },
    { id: 'content', name: 'Content day', map: 'party', budget: 1100, hire: 'social', brief: 'They are filming in here. Get out of shot, or into it.',
      tip: 'A selfie stick outranges almost every other brawler. Use them as a second row.', foe: [['social', 0, -7, 6, 1.7], ['caller', 0, -11, 3, 3]] },
    { id: 'wellness', name: 'Wellness week', map: 'boardroom', budget: 1200, hire: 'mediator', brief: 'They will not stay down. Somebody keeps healing them.',
      tip: 'Heals the people in front. Two or three behind tough hires go a long way.', foe: [['compliance', 0, -6, 2, 3], ['mediator', 0, -11, 2, 3], ['juniordev', 0, -7.5, 2, 5]] },
    { id: 'expense', name: 'Expense reports', map: 'openplan', budget: 1200, hire: 'accountant', brief: 'Finance has questions about lunch.',
      tip: 'Stabs faster than anybody. Get him in close and leave him there.', foe: [['accountant', 0, -7, 5, 1.8], ['reception', 0, -9, 3, 2.4]] },
    { id: 'line', name: 'Hold the line', map: 'openplan', budget: 1300, win: { survive: 25 }, hire: 'roadwarrior', brief: 'You are outnumbered. You only have to last 25 seconds until 5 o\'clock.',
      tip: 'Charges in and bowls people over. Breaks up a crowd before it reaches you.', foe: [['intern', 0, -8, 8, 1.7], ['caller', 0, -12, 3, 3], ['roadwarrior', 0, -14, 1, 6], ['janitor', 0, -15.5, 1, 3]] },
    { id: 'pipeline', name: 'Talent pipeline', map: 'rooftop', budget: 1400, hire: 'recruiter', brief: 'Their throwers are hiding at the back. Go and get them.',
      tip: 'Lassoes people out of the back row and into your front one.', foe: [['compliance', 0, -6, 1, 3], ['caller', 0, -13, 5, 2], ['mailroom', 0, -14.5, 3, 3]] },
    { id: 'bugs', name: 'Bug bash', map: 'boardroom', budget: 1500, hire: 'qa', brief: 'They found a bug. They brought it with them.',
      tip: 'Bug clouds keep biting whoever stands in them. Best against slow, tough people.', foe: [['compliance', 0, -6, 3, 2.4], ['qa', 0, -11, 4, 3]] },
    { id: 'network', name: 'Networking event', map: 'party', budget: 1600, hire: 'designer', brief: 'Marketing is working the room.',
      tip: 'Three swatches at a time. Devastating up close to a crowd.', foe: [['social', 0, -7, 6, 1.7], ['designer', 0, -12, 4, 3.4]] },
    { id: 'audit', name: 'Audit season', map: 'boardroom', budget: 1700, hire: 'auditor', brief: 'Finance found an irregularity. It is you.',
      tip: 'Anyone he hits takes 60% more damage from everybody. Send him in with friends.', foe: [['auditor', 0, -7, 3, 4], ['compliance', 0, -6, 2, 2], ['accountant', 0, -8.5, 5, 2]] },
    { id: 'ring', name: 'Golden hour', map: 'party', budget: 1800, hire: 'influencer', brief: 'Do not look into the ring light.',
      tip: 'The flash stuns everybody in front of it. Follow it up quickly.', foe: [['influencer', 0, -8, 2, 4], ['social', 0, -7, 6, 1.7], ['designer', 0, -12, 2, 5]] },
    { id: 'roof', name: 'Raise the roof', map: 'rooftop', budget: 2000, hire: 'closer', brief: 'No railings up here. Big hits send people over the edge, yours included.',
      tip: 'One swing sends people flying. On a roof, that is the whole plan.', foe: [['closer', 0, -6, 2, 5], ['roadwarrior', 0, -8, 2, 3], ['caller', 0, -12, 3, 2.4]] },
    { id: 'cease', name: 'Cease and desist', map: 'boardroom', budget: 2100, hire: 'lawyer', brief: 'A lot of angry people are walking at you. Ask them to stop, in writing.',
      tip: 'Letters freeze people on the spot. Freeze the biggest threat first.', foe: [['roadwarrior', 0, -7, 4, 2.6], ['juniordev', 0, -9, 5, 1.8], ['lawyer', 0, -12, 1, 1]] },
    { id: 'slides', name: 'Death by slides', map: 'boardroom', budget: 2300, hire: 'consultant', brief: 'Ninety-four slides. No breaks.',
      tip: 'Puts everyone nearby to sleep. Needs a bodyguard to get close.', foe: [['consultant', 0, -8, 2, 5], ['juniordev', 0, -6.5, 7, 1.7], ['mediator', 0, -12, 3, 4]] },
    { id: 'duck', name: 'Rubber duck', map: 'openplan', budget: 2300, hire: 'senior', brief: 'They are standing very close together. That was a mistake.',
      tip: 'Lobs an exploding duck. The tighter the crowd, the better.', foe: [['intern', 0, -7, 16, 1.2], ['compliance', 0, -6, 3, 3], ['qa', 0, -12, 3, 4]] },
    { id: 'calendar', name: 'Not on the calendar', map: 'openplan', budget: 2550, hire: 'assistant', brief: 'The good stuff is at the back, behind a very long queue.',
      tip: 'Leaps over the front line and empties a stapler into whoever is behind it.', foe: [['compliance', 0, -6, 3, 2.4], ['senior', 0, -12, 2, 4], ['caller', 0, -13, 4, 2]] },
    { id: 'exit', name: 'Exit interview', map: 'boardroom', budget: 2500, hire: 'hrdirector', brief: 'HR would like a word. Pink slips finish anyone who is already hurt.',
      tip: 'Pink slips throw out anybody who is badly hurt. Pair with people who hit many at once.', foe: [['compliance', 0, -6, 2, 3], ['mediator', 0, -12, 2, 4], ['hrdirector', 0, -10, 1, 1]] },
    { id: 'rain', name: 'Make it rain', map: 'party', budget: 2700, hire: 'rainmaker', brief: 'Sales had a good quarter and would like you to know about it.',
      tip: 'Automatic cash cannon. Give a clear line of fire and a wall to stand behind.', foe: [['rainmaker', 0, -11, 1, 1], ['closer', 0, -6.5, 2, 4], ['roadwarrior', 0, -8, 3, 4]] },
    { id: 'hack', name: 'Hackathon', map: 'party', budget: 2850, hire: 'tenx', brief: 'They have a 10x engineer. Shortly they will have four.',
      tip: 'Copies himself mid-fight. Send him in early so there is time for more of him.', foe: [['tenx', 0, -8, 1, 5], ['senior', 0, -12, 2, 5], ['juniordev', 0, -6, 4, 2], ['qa', 0, -13, 2, 9]] },
    { id: 'viral', name: 'Going viral', map: 'rooftop', budget: 3000, hire: 'cmo', brief: 'Everybody wants a free T-shirt.',
      tip: 'A T-shirt cannon with a blast. Longest reach in the building.', foe: [['social', 0, -6.5, 8, 1.6], ['influencer', 0, -8.5, 2, 5], ['cmo', 0, -13, 1, 1], ['rainmaker', 0, -11, 1, 1]] },
    { id: 'motion', name: 'Motion carried', map: 'boardroom', budget: 3200, hire: 'chairman', brief: 'The board is in session, and it is throwing furniture.',
      tip: 'His chairs go through people and hit the ones behind too. Line them up.', foe: [['chairman', 0, -12, 1, 1], ['compliance', 0, -6, 4, 2.6], ['consultant', 0, -9, 1, 1], ['assistant', 0, -8, 1, 6]] },
    { id: 'head', name: 'Cut the head off', map: 'boardroom', budget: 3400, win: { target: 'cfo' }, hire: 'cfo', brief: 'Take out the CFO. Nobody else on the org chart matters.',
      tip: 'Budget cuts, with an axe. Slow, so freeze or stun people for him.', foe: [['cfo', 0, -13, 1, 1], ['auditor', 0, -7, 2, 4], ['accountant', 0, -8.5, 6, 1.6], ['lawyer', 0, -11, 2, 6]] },
    { id: 'takeover', name: 'Hostile takeover', map: 'rooftop', budget: 5000, hire: 'ceo', brief: 'The CEO, the board and everyone they trust. Bring everybody.',
      tip: 'Twice your size, with a desk to match. Heal the CEO and nothing gets past.', foe: [['ceo', 0, -8, 1, 1], ['chairman', 0, -13, 1, 1], ['assistant', 0, -6, 2, 7], ['consultant', 0, -10, 1, 6], ['compliance', 0, -5.5, 2, 3]] },
    { id: 'weekend', name: 'The long weekend', map: 'openplan', budget: 5000, hire: 'jason', brief: 'Reid is on their side and he likes his odds.',
      tip: 'Hires help mid-fight and sets up camp to heal it. Keep him alive and he keeps spending.', foe: [['reed', 0, -9, 1, 1], ['closer', 0, -6.5, 2, 4], ['mediator', 0, -12, 2, 4], ['accountant', 0, -7.5, 4, 1.8]] },
    { id: 'away', name: 'Away game', map: 'rooftop', budget: 5000, hire: 'reed', brief: 'Kyler brought the robots. They switch off when he goes down.',
      tip: 'His ball bounces from one person to the next, so crowds are perfect.', foe: [['kyler', 0, -10, 1, 1], ['closer', 0, -6.5, 3, 3.4], ['janitor', 0, -7.5, 2, 7], ['designer', 0, -12.5, 4, 3]] },
    { id: 'chores', name: 'Chore day', map: 'party', budget: 5000, hire: 'kyler', brief: 'Jason is paying for everything. Win before he hires the whole street.',
      tip: 'Builds up to ten robots. Protect him, because they stop when he does.', foe: [['jason', 0, -9, 1, 1], ['rainmaker', 0, -12, 1, 1], ['compliance', 0, -6, 4, 2.6], ['roadwarrior', 0, -7.5, 2, 6]] },
    { id: 'craig', name: 'Super boss: Craig', map: 'serverroom', budget: 6000, boss: 'craig', win: { target: 'craig' }, brief: 'He adapts to whatever hits him most, so mix your team. Everybody you have met is yours to hire.', foe: [['craig', 0, -8, 1, 1]] },
  ];
  // Where the eleven levels of the first campaign went, so nobody loses a win.
  const OLD_LEVELS = ['first', 'inbox', 'merge', 'network', 'line', 'exit', 'roof', 'head', 'hack', 'takeover', 'craig'];

  // Versus: first to three rounds. The server checks armies against this same file.
  const VERSUS = { v: 5, seats: 4, wins: [0, 0, 3, 2, 2], max: [0, 0, 60, 40, 30], rounds: [['openplan', 1000], ['boardroom', 1500], ['rooftop', 2200], ['party', 3200], ['serverroom', 4500]] };

  const FEED = {
    fall: ['left the company, vertically', 'explored opportunities outside the building', 'took the fast elevator'],
  };

  const byId = {}; UNITS.forEach((u, i) => { u.i = i; u.scale = u.scale || 1; u.d = DEPTS.find(d => d.id === u.dept); byId[u.id] = u; });
  // Where each player hires. Two players get half the room each, three or four get a corner each: sz and sx are the signs
  // of z and x there, sx 0 meaning the whole width. With three, one of them sits between the others, so that seat moves every round.
  const zone = (n, seat, round) => { if (n < 3) return { sx: 0, sz: seat ? -1 : 1 }; const q = n === 3 ? (seat + round) % 3 : seat; return { sx: q === 1 || q === 2 ? 1 : -1, sz: q < 2 ? 1 : -1 }; };
  const inZone = (q, x, z, gap) => z * q.sz >= gap && (!q.sx || x * q.sx >= gap);
  // Tournament teams are all set up on the near side. The away team is turned to face them, and anyone who lands in the furniture steps back.
  const flip = (map, army) => { const m = MAPS[map]; return army.map(([id, , x, z]) => { const s = byId[id].scale; let q = -z; for (let i = 0; i < 40 && q > 1 - m.d / 2 && m.boxes.some(b => Math.abs(x - b.x) < b.w / 2 + .3 * s && Math.abs(q - b.z) < b.d / 2 + .3 * s); i++) q -= .4; return [id, 1, x, Math.round(q * 100) / 100]; }); };
  // Pretend money. It cannot be bought, sold or cashed in; it only moves between players.
  const OPTIONS = { start: 1000, stakes: [0, 50, 100, 250, 500], bail: 250, low: 50, bonus: [[.5, 2], [.75, 1.25]] };
  // The earlier the deciding fight turns, the more the pot pays: before half way it doubles, before three quarters it grows by 25%.
  const bonus = share => { const b = OPTIONS.bonus.find(b => share < b[0]); return b ? b[1] : 1; };
  const CUP = { sizes: [4, 8], rooms: 3, need: 2, hours: [0, 1, 24] };
  // A draw is reported as winner 9, so that seats can be 0 to 3. A merger fights as team 4 + the seat that signed it.
  const DRAW = 9, BOSS = 4, MERGERS = ['craig', 'jason', 'reed', 'kyler']; // who can come through the ceiling
  root.DATA = { VERSUS, DEPTS, UNITS, MAPS, LEVELS, OLD_LEVELS, FEED, byId, zone, inZone, DRAW, BOSS, MERGERS, flip, OPTIONS, bonus, CUP };
})(typeof window !== 'undefined' ? window : globalThis);
