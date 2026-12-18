// Tidewick: all the numbers and rules. No drawing in here, so balance can be tested in node.
const TW = (() => {
  const RARITY = [
    { name: 'Common', col: '#b9c9c4', w: 60, speed: 0.34, tough: 1 },
    { name: 'Uncommon', col: '#7fd67a', w: 26, speed: 0.46, tough: 1.12 },
    { name: 'Rare', col: '#5fb8ff', w: 10, speed: 0.6, tough: 1.3 },
    { name: 'Epic', col: '#d58bff', w: 3.2, speed: 0.76, tough: 1.5 },
    { name: 'Legendary', col: '#ffb13d', w: 0.38, speed: 0.92, tough: 1.8 },
    { name: 'Mythic', col: '#7dffe6', w: 0.06, speed: 0.66, tough: 1.55 }, // about 1 catch in 1,100
    { name: 'Beast', col: '#ff5a5a', w: 0, speed: 0.84, tough: 1.35 }, // never bites: spotted by swimming, then hunted with a rod strong enough
  ];

  // x0..x1 is where a biome lies on the sea. New islands can be added later as new entries.
  const BIOMES = [
    { id: 'harbor', name: 'Harbor Shallows', x0: 0, x1: 95, depth: 7, shal: '#4fc3c0', deep: '#12606f', sand: '#d9c48f', mult: 1, hatch: 75, egg: ['#ffe2a8', '#ff9f6b'] },
    { id: 'coral', name: 'Coral Gardens', x0: 95, x1: 260, depth: 11, shal: '#45cfd0', deep: '#155a86', sand: '#e8c9a6', mult: 2.4, hatch: 110, egg: ['#ffc1d4', '#ff5f8f'] },
    { id: 'kelp', name: 'Kelp Forest', x0: 260, x1: 470, depth: 16, shal: '#5cb98a', deep: '#0f4a45', sand: '#8d8a5c', mult: 5.6, hatch: 150, egg: ['#d8f59a', '#5fae3c'] },
    { id: 'frost', name: 'Frostdrift', x0: 470, x1: 720, depth: 21, shal: '#8fd3e6', deep: '#1d4a7c', sand: '#a9bccb', mult: 12.5, hatch: 200, egg: ['#e8fbff', '#7fc6ff'] },
    { id: 'abyss', name: 'The Hollow Deep', x0: 720, x1: 1000, depth: 29, shal: '#3b6fae', deep: '#1a2670', sand: '#4a4468', mult: 28, hatch: 260, egg: ['#b9a2ff', '#48f0d8'] },
  ];
  const biomeAt = x => { for (let i = BIOMES.length - 1; i >= 0; i--) if (x >= BIOMES[i].x0) return i; return 0; };

  // id, name, biome, rarity, price, average kg, time (a any, d day, n night), depth band low..high, look
  const FISH = [];
  const F = (id, name, b, r, price, kg, time, lo, hi, look, cols, pat) => FISH.push({ id, name, b, r, price, kg, time, lo, hi, look, cols, pat });
  // cols: back, belly, fins, accent
  F('sprat', 'Sand Sprat', 0, 0, 6, 0.2, 'a', 0, 0.7, 'slim', ['#c9a45c', '#f6e6bd', '#e0bd76', '#8c6a33'], 'line');
  F('perch', 'Harbor Perch', 0, 0, 8, 0.6, 'a', 0.2, 0.9, 'std', ['#5d8a4a', '#e8dfa2', '#e0703a', '#33552f'], 'stripes');
  F('goby', 'Pebble Goby', 0, 0, 9, 0.3, 'a', 0.6, 1, 'round', ['#8b7a68', '#d9cbb3', '#a08d78', '#4f4238'], 'spots');
  F('bream', 'Copper Bream', 0, 1, 17, 1.4, 'd', 0.3, 0.9, 'tall', ['#c9683a', '#ffd9a3', '#a44a2a', '#7a3018'], 'plain');
  F('mullet', 'Moon Mullet', 0, 1, 20, 1.2, 'n', 0, 0.6, 'std', ['#5a6fa6', '#dfe8ff', '#8ea4dc', '#ffffff'], 'line');
  F('pike', 'Dock Pike', 0, 2, 40, 4, 'a', 0.3, 0.8, 'long', ['#4b6b3d', '#dbe0a4', '#8c5b35', '#c5d06d'], 'spots');
  F('lsquid', 'Lantern Squid', 0, 2, 46, 1.1, 'n', 0.3, 1, 'squid', ['#e2795f', '#ffd3b3', '#ffb08a', '#ffe27a'], 'glow');
  F('flounder', 'Butter Flounder', 0, 3, 98, 3.5, 'a', 0.8, 1, 'ray', ['#d8a03c', '#fff0c2', '#b87f24', '#8a5a14'], 'spots');
  F('whiskers', 'Old Whiskers', 0, 4, 270, 18, 'a', 0.75, 1, 'cat', ['#4d4a5c', '#b9ae9e', '#393646', '#ffd27a'], 'plain');

  F('darter', 'Clown Darter', 1, 0, 18, 0.3, 'a', 0, 0.7, 'std', ['#ff7a2c', '#ffb262', '#ff9a3d', '#fff6e8'], 'bands');
  F('wrasse', 'Parrot Wrasse', 1, 0, 21, 1.6, 'a', 0.2, 0.9, 'std', ['#1fa89a', '#ff9bb2', '#f25f8c', '#ffe066'], 'line');
  F('tang', 'Cobalt Tang', 1, 0, 23, 0.8, 'a', 0.1, 0.8, 'tall', ['#2352d8', '#4b7cf0', '#ffd83d', '#101a4a'], 'line');
  F('puff', 'Puffbelly', 1, 1, 42, 1.9, 'a', 0.3, 1, 'puff', ['#d9b24a', '#fff5dc', '#e88f3c', '#6a4a1c'], 'spots');
  F('reefray', 'Reef Ray', 1, 1, 50, 6, 'a', 0.7, 1, 'ray', ['#5c6fa0', '#e9eef7', '#46578a', '#7fe3ff'], 'spots');
  F('grouper', 'Coral Grouper', 1, 2, 100, 14, 'a', 0.6, 1, 'round', ['#d8433c', '#ff9d86', '#b02c30', '#62c4ff'], 'spots');
  F('gjelly', 'Glass Jelly', 1, 2, 112, 0.9, 'n', 0, 0.6, 'jelly', ['#9fe8ff', '#e8fbff', '#ff9fe0', '#ffffff'], 'glow');
  F('angel', 'Sunfin Angel', 1, 3, 250, 2.4, 'd', 0, 0.6, 'angel', ['#ffce3a', '#fff3b0', '#ff8a3d', '#2c53c9'], 'bands');
  F('emperor', 'Reef Emperor', 1, 4, 680, 26, 'a', 0.6, 1, 'crown', ['#7a2fd0', '#ffb5e6', '#ff4f8f', '#ffd94a'], 'stripes');

  F('kbass', 'Kelp Bass', 2, 0, 42, 2.4, 'a', 0.1, 0.8, 'std', ['#5f7a34', '#e0d79a', '#7f9440', '#37491f'], 'spots');
  F('ribbon', 'Ribbon Eel', 2, 0, 49, 1.8, 'a', 0.4, 1, 'eel', ['#2f9e6e', '#e6e36a', '#f2d94c', '#1c5d44'], 'line');
  F('rockfish', 'Olive Rockfish', 2, 0, 46, 2, 'a', 0.5, 1, 'round', ['#8a7a3a', '#d9c687', '#6b5a26', '#e05a3a'], 'bands');
  F('leaf', 'Leaf Dragon', 2, 1, 98, 0.7, 'a', 0.1, 0.7, 'leaf', ['#8fbf3a', '#eff0a0', '#c8d94c', '#ff9a4c'], 'stripes');
  F('crab', 'Bramble Crab', 2, 1, 108, 3.2, 'a', 0.85, 1, 'crab', ['#b5472f', '#f0a06c', '#8c2f22', '#ffcf7a'], 'spots');
  F('leopard', 'Leopard Shark', 2, 2, 235, 24, 'a', 0.4, 1, 'shark', ['#9a8a64', '#f2ead2', '#7c6c48', '#3e3424'], 'spots');
  F('cuttle', 'Ghost Cuttle', 2, 2, 260, 4.2, 'n', 0.2, 0.8, 'squid', ['#b7a9d8', '#f5efff', '#d6c6f5', '#8df5d2'], 'glow');
  F('marlin', 'Emerald Marlin', 2, 3, 590, 70, 'd', 0, 0.5, 'bill', ['#0f8a5c', '#d9f7e0', '#0b5e48', '#7ff0b0'], 'stripes');
  F('colossus', 'Green Colossus', 2, 4, 1600, 140, 'a', 0.6, 1, 'crown', ['#2f5d34', '#c6d97a', '#8fbf3a', '#f2f27a'], 'stripes');

  F('smelt', 'Needle Smelt', 3, 0, 92, 0.4, 'a', 0, 0.7, 'slim', ['#7fa6c9', '#f3fbff', '#a9cfe8', '#4c7396'], 'line');
  F('icecod', 'Ice Cod', 3, 0, 102, 6, 'a', 0.4, 1, 'cat', ['#6d8fa3', '#e9f4f6', '#86aabf', '#3f5c6e'], 'spots');
  F('char', 'Arctic Char', 3, 0, 110, 3.4, 'a', 0.2, 0.9, 'std', ['#3f7a86', '#ff8d6b', '#e05a4a', '#ffe6da'], 'spots');
  F('fflounder', 'Frost Flounder', 3, 1, 215, 5.5, 'a', 0.8, 1, 'ray', ['#9cc7dd', '#ffffff', '#6fa5c4', '#dff6ff'], 'spots');
  F('scrab', 'Snow Crab', 3, 1, 230, 4.8, 'a', 0.85, 1, 'crab', ['#e6e0ea', '#ffffff', '#ff9c8c', '#ff6f6f'], 'plain');
  F('tusk', 'Tusk Pike', 3, 2, 520, 32, 'a', 0.2, 0.8, 'bill', ['#5f7896', '#eef6ff', '#46607e', '#fff0c9'], 'spots');
  F('aurora', 'Aurora Squid', 3, 2, 570, 7, 'n', 0.2, 0.9, 'squid', ['#3fd0a8', '#d4fff0', '#8a6cf0', '#7affc8'], 'glow');
  F('sturgeon', 'Glacier Sturgeon', 3, 3, 1320, 95, 'a', 0.6, 1, 'shark', ['#3b5f8c', '#dcecff', '#2c4a70', '#9fe0ff'], 'line');
  F('polar', 'Polar Leviathan', 3, 4, 3600, 260, 'a', 0.6, 1, 'crown', ['#cfe9f7', '#ffffff', '#6cb8f0', '#4b7cf0'], 'bands');

  F('lampfin', 'Lampfin', 4, 0, 210, 1.1, 'a', 0.2, 0.9, 'std', ['#2c2f6a', '#6a6fc2', '#48f0d8', '#48f0d8'], 'glowline');
  F('hatchet', 'Hatchetfish', 4, 0, 200, 0.5, 'a', 0.1, 0.7, 'tall', ['#4a5a8c', '#c8d8f2', '#7f92c8', '#8dfbff'], 'glowline');
  F('gulper', 'Gulper Eel', 4, 0, 225, 5, 'a', 0.5, 1, 'eel', ['#3a2450', '#7a4a8c', '#ff5fa8', '#ff5fa8'], 'glowline');
  F('vjelly', 'Void Jelly', 4, 1, 470, 3, 'a', 0, 0.7, 'jelly', ['#5a3fd0', '#b59cff', '#48f0d8', '#e0d4ff'], 'glow');
  F('fang', 'Fangtooth', 4, 1, 500, 4.4, 'a', 0.5, 1, 'fang', ['#4a2c34', '#8a5a5a', '#2e1a22', '#f7f0da'], 'plain');
  F('angler', 'Anglerking', 4, 2, 1120, 30, 'a', 0.6, 1, 'angler', ['#3c2f4a', '#6c5878', '#52406a', '#ffe27a'], 'spots');
  F('pray', 'Phantom Ray', 4, 2, 1240, 48, 'n', 0.3, 0.9, 'ray', ['#2e3f8c', '#b9c8ff', '#22306e', '#48f0d8'], 'glow');
  F('sunless', 'Sunless Sailfish', 4, 3, 2900, 110, 'a', 0.1, 0.7, 'bill', ['#1c1f4f', '#8d7cf0', '#c24bff', '#ff6fd0'], 'glowline');
  F('moon', 'The Drowned Moon', 4, 4, 8000, 400, 'n', 0.5, 1, 'moon', ['#f4efd2', '#ffffff', '#b9a8ff', '#fff6c2'], 'glow');

  // second wave of fish
  F('herring', 'Tin Herring', 0, 0, 7, 0.3, 'a', 0, 0.6, 'slim', ['#6f8fa8', '#f2f7fa', '#9db8c9', '#42617a'], 'line');
  F('dapple', 'Dapple Seahorse', 0, 1, 18, 0.2, 'a', 0.4, 1, 'horse', ['#e8a84a', '#ffe9b8', '#f07f5a', '#8a5426'], 'spots');
  F('drum', 'Harbor Drum', 0, 2, 43, 7, 'a', 0.5, 1, 'round', ['#8a5a6a', '#f0d2c0', '#6a4252', '#3f2834'], 'bands');
  F('spirit', 'The Tidewick Spirit', 0, 5, 6500, 60, 'a', 0, 1, 'spirit', ['#bff7ef', '#ffffff', '#4fe0d0', '#ffd98a'], 'glow');
  F('sergeant', 'Banded Sergeant', 1, 0, 20, 0.5, 'a', 0, 0.7, 'tall', ['#f2d84a', '#f7f3dc', '#8fb6d8', '#26304a'], 'stripes');
  F('squirrel', 'Lagoon Squirrelfish', 1, 1, 47, 0.9, 'n', 0.3, 1, 'std', ['#e8453c', '#ffc9b8', '#ffb03d', '#ffffff'], 'line');
  F('lion', 'Ember Lionfish', 1, 2, 106, 2.2, 'a', 0.4, 1, 'lion', ['#b5392f', '#ffd9c2', '#f08a4a', '#fff1de'], 'stripes');
  F('mossgoby', 'Moss Goby', 2, 0, 45, 0.6, 'a', 0.6, 1, 'round', ['#6c8f3f', '#e4e7a8', '#a8c24f', '#3f5a24'], 'spots');
  F('mola', 'Drift Sunfish', 2, 1, 104, 45, 'd', 0, 0.6, 'mola', ['#7f97a0', '#e6eeea', '#5f7680', '#c8d8d4'], 'spots');
  F('catfish', 'Holdfast Catfish', 2, 2, 250, 19, 'a', 0.7, 1, 'cat', ['#5c4a34', '#d8c08a', '#46382a', '#f2d98a'], 'spots');
  F('halibut', 'Pale Halibut', 3, 0, 104, 8, 'a', 0.75, 1, 'ray', ['#b9aa90', '#fbf6ea', '#9a8a70', '#7a6c56'], 'spots');
  F('lump', 'Blue Lumpfish', 3, 1, 222, 2.8, 'a', 0.5, 1, 'puff', ['#4f86c9', '#cfe6ff', '#ff9d6b', '#2f5a94'], 'spots');
  F('hammer', 'Ice Hammerhead', 3, 2, 555, 60, 'a', 0.3, 0.9, 'hammer', ['#6f9ab8', '#f4fbff', '#56809e', '#bfe6ff'], 'plain');
  F('viper', 'Viperfish', 4, 0, 215, 1.4, 'a', 0.4, 1, 'fang', ['#25406a', '#5a86b8', '#1c2f52', '#48f0d8'], 'glowline');
  F('comb', 'Comb Star Jelly', 4, 1, 485, 2, 'a', 0.1, 0.8, 'jelly', ['#ff7ac0', '#ffd6ee', '#7fd8ff', '#fff6c2'], 'glow');
  F('hshark', 'Hollow Shark', 4, 2, 1180, 85, 'a', 0.4, 1, 'shark', ['#2a2c5c', '#9a94e0', '#1e2048', '#8d7cf0'], 'glowline');

  // event fish live in every biome; their price grows with the biome
  F('thunder', 'Thunder Eel', -1, 3, 110, 9, 'a', 0, 1, 'eel', ['#2b3f8f', '#ffe95c', '#fff27a', '#fff27a'], 'glowline');
  F('starkoi', 'Starfall Koi', -2, 3, 120, 5, 'a', 0, 1, 'koi', ['#f7f3ff', '#ffffff', '#ff8ac6', '#8a6cff'], 'glow');
  F('mistray', 'Mist Ray', -3, 3, 115, 12, 'a', 0, 1, 'ray', ['#dfe9ee', '#ffffff', '#b8ccd8', '#8fb6ff'], 'glow');
  F('crimson', 'Crimson Fang', -4, 3, 125, 14, 'a', 0, 1, 'fang', ['#8f1f2c', '#ff9a7a', '#5c1220', '#ffe0c0'], 'glowline');
  // Beasts roam one sea each. run is how fast they bolt, size is their length in metres.
  const BEAST = (run, size, ...a) => { F(...a); Object.assign(FISH[FISH.length - 1], { beast: true, run, size }); };
  BEAST(9, 5, 'tiger', 'Tiger Shark', 1, 6, 420, 420, 'a', 0.35, 0.8, 'shark', ['#6f8a86', '#eef2e2', '#566f6c', '#33463f'], 'stripes');
  BEAST(10, 5.8, 'ghammer', 'Great Hammerhead', 1, 6, 560, 450, 'a', 0.3, 0.75, 'hammer', ['#8a8f78', '#f2efdc', '#6d7260', '#3c4034'], 'plain');
  BEAST(12, 6.4, 'white', 'Great White Shark', 2, 6, 1500, 1100, 'a', 0.25, 0.75, 'shark', ['#5d6f80', '#ffffff', '#4a5a6a', '#26313c'], 'plain');
  BEAST(13, 6, 'goblin', 'Goblin Shark', 3, 6, 3800, 210, 'a', 0.45, 0.85, 'goblin', ['#e0a2a6', '#f9dcd6', '#c97f8c', '#8f4656'], 'plain');
  BEAST(15, 9, 'kraken', 'Colossal Squid', 4, 6, 9500, 495, 'a', 0.4, 0.85, 'kraken', ['#b8352f', '#f08a6c', '#8c2230', '#ffd98a'], 'spots');
  BEAST(13, 6.2, 'vtiger', 'Volcanic Tiger Shark', 4, 6, 8200, 640, 'a', 0.3, 0.75, 'magma', ['#33222a', '#ff8a3c', '#241820', '#ff5a1c'], 'lava'); FISH[FISH.length - 1].ev = 'volcano';
  // these three only show up while their own sea has its event
  const SEA = (ev, pull, ...a) => { F(...a); Object.assign(FISH[FISH.length - 1], { ev, pull }); };
  SEA('bloom', 1.3, 'bloomfin', 'Bloomfin', 2, 3, 760, 8, 'a', 0, 1, 'angel', ['#4fd07a', '#eaffc2', '#b6f25a', '#fff27a'], 'glowline');
  SEA('whiteout', 1.3, 'lancer', 'Whiteout Lancer', 3, 3, 1700, 75, 'a', 0, 1, 'bill', ['#dff2ff', '#ffffff', '#8cc8f5', '#5aa0ff'], 'glowline');
  SEA('volcano', 60, 'blazing', 'Blazing Fish', 4, 5, 9000, 38, 'a', 0, 1, 'ember', ['#ff5a1c', '#ffd24f', '#ff2f1c', '#ffe95c'], 'glow');
  const EVENT_FISH = { '-1': 'storm', '-2': 'stars', '-3': 'fog', '-4': 'red' };
  const fish = Object.fromEntries(FISH.map(f => [f.id, f]));

  // Mutations. Rarer ones pay more. Each has a condition that makes it likelier.
  const MUTS = {
    albino: { name: 'Albino', mult: 1.8, p: 0.022, col: '#ffd9dc', tip: 'Twice as likely at night, 4× in Ghost Fog' },
    silver: { name: 'Silver', mult: 2.6, p: 0.011, col: '#dbe8f5', tip: '2.5× as likely in a storm' },
    gold: { name: 'Gold', mult: 5, p: 0.0035, col: '#ffd24a', tip: '3× as likely at sunrise and sunset' },
    tiger: { name: 'Tiger Striped', mult: 2.2, p: 0, col: '#ff9a3c', tip: 'Only with the Striped Tiger Gauntlets on' },
  };
  const isNight = h => h >= 19.5 || h < 5.2;
  const isGolden = h => (h >= 5.2 && h < 7.4) || (h >= 17 && h < 19.5);

  function mutChance(id, env, r) {
    const m = MUTS[id]; let p = m.p * [1, 0.95, 0.85, 0.7, 0.55, 0.4, 0.5][r]; // valuable fish mutate a little less
    if (id === 'albino' && isNight(env.hour)) p *= 2;
    if (id === 'albino' && env.event === 'fog') p *= 4;
    if (id === 'silver' && env.event === 'storm') p *= 2.5;
    if (id === 'gold' && isGolden(env.hour)) p *= 3;
    if (id === 'gold' && env.event === 'stars') p *= 2; if (id === 'gold' && env.sea === 'volcano') p *= 2.5; if (id === 'silver' && env.sea === 'whiteout') p *= 2;
    return Math.min(0.5, p * (env.mutBoost || 1));
  }

  const RODS = [
    { id: 0, name: 'Driftwood Rod', cost: 0, lure: 1, luck: 1, control: 0.23, power: 1, line: 8, top: 2, col: ['#8a6238', '#b88a52'], tip: 'Found on the beach. It works, mostly.' },
    { id: 1, name: 'Bamboo Rod', cost: 140, lure: 1.2, luck: 1.1, control: 0.26, power: 1.08, line: 12, top: 5, col: ['#b7b04a', '#7d8a2c'], tip: 'Light and bendy. Reaches the coral floor.' },
    { id: 2, name: 'Reefline Rod', cost: 780, lure: 1.35, luck: 1.25, control: 0.285, power: 1.18, line: 17, top: 5, col: ['#ff6f6f', '#ffd6c2'], tip: 'Enough line for the kelp forest floor.' },
    { id: 3, name: 'Kelpwood Rod', cost: 2400, lure: 1.5, luck: 1.45, control: 0.31, power: 1.3, line: 22, top: 5, col: ['#2f7d4f', '#a7d95c'], tip: 'Grown, not built. Rare fish like the smell.' },
    { id: 4, name: 'Glacier Rod', cost: 10500, lure: 1.7, luck: 1.7, control: 0.335, power: 1.45, line: 27, top: 5, col: ['#9fdcf5', '#ffffff'], tip: 'Never freezes. Holds steady on heavy fish.' },
    { id: 5, name: 'Starfall Rod', cost: 42000, lure: 2, luck: 2.1, control: 0.37, power: 1.65, line: 40, top: 5, hunt: { control: 0.235, power: 1.35 }, col: ['#6a4be0', '#48f0d8'], tip: 'Its tip glows. It reaches any floor in the sea.' },
    { id: 6, beast: true, name: 'Beast Hunter', cost: 85000, lure: 0.4, luck: 1.2, control: 0.33, power: 0.9, line: 60, top: 5, sea: 4, hunt: { control: 0.29, power: 2.2 }, col: ['#4a4f5c', '#b8352f'], tip: 'A heavy grapple on a steel line. Nothing beats it on beasts, but normal fish take ages.' },
    { id: 7, need: 'blazing', name: 'Hellfire Rod', cost: 65000, lure: 2.3, luck: 2.5, control: 0.395, power: 1.9, line: 45, top: 5, mut: 1.5, hunt: { control: 0.26, power: 1.65 }, col: ['#2a1a1e', '#ff5a1c'], tip: 'Forged around a Blazing Fish scale. Fish it lands mutate 1.5× as often.' },
    { id: 8, name: 'Clover Rod', cost: 18000, lure: 1.1, luck: 2.6, control: 0.275, power: 1.15, line: 29, top: 5, sea: 4, col: ['#3f9a4a', '#f2d24a'], tip: 'All luck. It bites slowly and reels weakly, but rare fish find it.' },
  ];
  const BOATS = [
    { id: 0, name: 'Pebble Rowboat', cost: 220, speed: 8.5, biome: 1, tip: 'Two oars and good intentions. Reaches the Coral Gardens.' },
    { id: 1, name: 'Puffin Skiff', cost: 1300, speed: 13, biome: 2, tip: 'A little motor. Reaches the Kelp Forest.' },
    { id: 2, name: 'Marlowe Trawler', cost: 5600, speed: 18, biome: 3, tip: 'A warm cabin and a thick hull. Reaches Frostdrift.' },
    { id: 3, name: 'Nightjar Cutter', cost: 23000, speed: 25, biome: 4, tip: 'Big lamps and deep nerve. Reaches the Hollow Deep.' },
    { id: 4, jet: true, name: 'Comet Jetski', cost: 4200, speed: 42, biome: 1, tip: 'Super fast. Goes as far out as your best boat can.' },
    { id: 5, sub: 14, jet: true, hold: 12, name: 'Barnacle Submarine', cost: 9800, speed: 7, biome: 1, tip: 'Slow, but it dives to 14 m and holds 12 more fish while you are in it.' },
  ];
  const reachOf = (i, owned) => (BOATS[i].jet ? Math.max(1, ...owned.map(o => BOATS[o].biome)) : BOATS[i].biome);
  const STORAGE = [{ n: 8, cost: 0, name: 'Tin bucket' }, { n: 12, cost: 90, name: 'Wicker creel' }, { n: 18, cost: 420, name: 'Ice box' }, { n: 26, cost: 1600, name: 'Cooler chest' }, { n: 36, cost: 5400, name: 'Chilled crate' }, { n: 50, cost: 21000, name: 'Walk-in hold' }];

  const EVENTS = {
    storm: { name: 'Storm Surge', text: 'Fish bite 40% faster, Silver is 2.5× likelier and Thunder Eels are out.', hours: 5 },
    stars: { name: 'Starfall Night', text: 'Luck is up 50%, Gold is twice as likely and Starfall Koi are out.', hours: 6 },
    fog: { name: 'Ghost Fog', text: 'Albino is 4× likelier, luck is up 25% and Mist Rays drift through every sea.', hours: 4 },
    red: { name: 'Red Moon', text: 'Fish are about a third heavier, luck is up 35% and Crimson Fangs are hunting.', hours: 6 },
  };

  // Events that belong to one sea. They only happen past the Coral Gardens.
  const SEA_EVENTS = {
    bloom: { b: 2, name: 'Spore Bloom', text: 'Bites come 35% faster, luck is up 20% and Bloomfins are out.', hours: 7 },
    whiteout: { b: 3, name: 'Whiteout', text: 'Fish are heavier, Silver is twice as likely and Whiteout Lancers are out.', hours: 7 },
    volcano: { b: 4, name: 'Volcano', text: 'Luck is up 30%, Gold is 2.5× likelier and the Blazing Fish rises.', hours: 8 },
  };

  // ---- rolls ---------------------------------------------------------------
  const rnd = Math.random;
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.283 * rnd());
  const pick = (list, w) => { let s = 0; for (const x of list) s += w(x); let r = rnd() * s; for (const x of list) if ((r -= w(x)) <= 0) return x; return list[list.length - 1]; };
  const SIZES = [['Tiny', 0.6], ['Small', 0.85], ['Medium', 1.3], ['Large', 1.9], ['Giant', 99]];
  const sizeOf = ratio => SIZES.findIndex(s => ratio < s[1]);

  // env: { hour, event, mutBoost }, frac: how deep the hook is, 0 surface to 1 sea floor
  function poolFor(biome, env, frac, luck) {
    if (luck > 2) luck = 2 + 0.8 * (1 - Math.exp(-(luck - 2) * 0.4)); // stacked luck fades out, so nothing becomes a sure thing
    const night = isNight(env.hour), out = [];
    for (const f of FISH) {
      if (f.beast || (f.ev && f.ev !== env.sea)) continue; let w = 0;
      if (f.b === biome) w = f.pull || 1; else if (f.b < 0 && EVENT_FISH[f.b] === env.event) w = 1.8;
      if (!w) continue;
      if ((f.time === 'n' && !night) || (f.time === 'd' && night)) continue;
      const off = Math.max(0, f.lo - frac, frac - f.hi);
      w *= off > 0 ? Math.max(0, 0.3 - off) : 1;
      if (w > 0) out.push({ f, w: w * RARITY[f.r].w * Math.pow(luck, f.r === 5 ? 1.6 : f.r) });
    }
    // several fish of one rarity share that rarity's chance
    const n = {}; for (const o of out) if (!o.f.ev) n[o.f.r] = (n[o.f.r] || 0) + 1;
    for (const o of out) if (!o.f.ev) o.w /= n[o.f.r];
    return out;
  }
  function makeFish(f, biome, env, sizeUp = 0) {
    const ratio = Math.min(3.2, Math.max(0.4, Math.exp(gauss() * 0.34 + sizeUp)));
    let mut = ''; for (const id of ['gold', 'silver', 'albino']) if (rnd() < mutChance(id, env, f.r)) { mut = id; break; }
    if (mut !== 'gold' && !f.beast && env.tiger && rnd() < env.tiger) mut = 'tiger';
    return { id: f.id, kg: +(f.kg * ratio).toFixed(2), ratio: +ratio.toFixed(3), mut, b: biome };
  }
  // Every rod has a best rarity it can land in its own sea. Past that sea it lands far less.
  const topFor = (rod, b) => { const far = Math.max(0, b - (RODS[rod].sea === undefined ? rod : RODS[rod].sea)); return Math.max(0, RODS[rod].top - (far ? far + (rod ? 1 : 0) : 0)); };
  const rodFor = (r, b) => RODS.find(d => !d.beast && topFor(d.id, b) >= r);
  function rollFish(biome, env, frac, luck, top = 5) {
    luck *= { stars: 1.5, fog: 1.25, red: 1.35 }[env.event] || 1; luck *= { bloom: 1.2, volcano: 1.3 }[env.sea] || 1;
    const all = poolFor(biome, env, frac, luck); let p = all.filter(o => o.f.r <= top);
    if (!all.length) return null; if (!p.length) { const r = Math.min(...all.map(o => o.f.r)); p = all.filter(o => o.f.r === r); }
    return makeFish(pick(p, o => o.w).f, biome, env, (env.event === 'red' ? 0.28 : 0) + (env.sea === 'whiteout' ? 0.2 : 0) + (env.size || 0));
  }
  function hatch(biome, env) { // eggs give uncommon or better, with far better mutation odds
    const p = FISH.filter(f => f.b === biome && f.r > 0 && !f.beast && !f.ev);
    return makeFish(pick(p, f => [0, 60, 30, 9, 1, 0][f.r]), biome, { ...env, mutBoost: 7 }, 0.1);
  }
  const valueOf = c => {
    const f = fish[c.id], base = f.b < 0 ? f.price * BIOMES[c.b].mult : f.price;
    return Math.max(1, Math.round(base * Math.pow(c.ratio, 0.9) * (c.mut ? MUTS[c.mut].mult : 1) * (c.perfect ? 1.1 : 1)));
  };
  const biteTime = (rod, env, perfectCast) => (4 + rnd() * 5) / rod.lure * (env.event === 'storm' ? 0.6 : 1) * (env.sea === 'bloom' ? 0.65 : 1) * (perfectCast ? 0.7 : 1);

  // ---- the reeling bar. pos and fish go from 0 to 1 ------------------------
  // Every kind of fish fights in its own way: how far it goes, how soon, how fast.
  const FIGHT = { glide: [1.05, 1.15, 0.95], dart: [0.9, 0.8, 1.25], heavy: [1.25, 1.3, 0.85], wild: [1.1, 0.85, 1.1] };
  const fightOf = f => (f.beast || f.r === 5 ? 'wild' : ['slim', 'std', 'tall', 'angel', 'bill', 'squid', 'koi', 'leaf'].includes(f.look) ? 'dart' : ['cat', 'crown', 'shark', 'hammer', 'round', 'puff', 'moon', 'mola', 'angler'].includes(f.look) ? 'heavy' : 'glide');
  function newReel(c, rod) {
    const f = fish[c.id], R = RARITY[f.r]; if (f.beast) rod = { ...rod, control: rod.control + (rod.hunt ? rod.hunt.control - RODS[rod.id].control : 0), power: rod.power * (rod.hunt ? rod.hunt.power / RODS[rod.id].power : 1) };
    return { w: rod.control, pos: 0.5, v: 0, fish: 0.5, fv: 0, aim: 0.5, next: 0.9, prog: 0.3, t: 0, speed: Math.min(1.15, (R.speed + c.b * 0.045) * (1 + (c.ratio - 1) * 0.12)), gain: (f.beast ? 0.13 : 0.15) * rod.power / R.tough / (1 + c.b * 0.11), loss: f.beast ? 0.13 : 0.085 + f.r * 0.012, inside: true, perfect: true, done: 0,
      r: f.r, style: FIGHT[fightOf(f)], combo: 0, best: 0, centred: false, warn: 0, dash: 0, dashIn: 3 + rnd() * 3, pearl: null, pearlIn: 2 + rnd() * 2, got: 0, round: 1, rounds: f.beast ? 3 : 1, ev: '' };
  }
  function stepReel(q, hold, dt) {
    q.t += dt; q.ev = '';
    q.v += (hold ? 3.3 : -3.3) * dt; q.v *= Math.exp(-dt * 2.1); // quick to answer, quick to settle
    q.pos += q.v * dt;
    const h = q.w / 2, rage = 1 + (q.round - 1) * 0.12;
    if (q.pos < h) { q.pos = h; q.v = q.v < -0.25 ? -q.v * 0.3 : 0; }
    if (q.pos > 1 - h) { q.pos = 1 - h; q.v = q.v > 0.25 ? -q.v * 0.3 : 0; }
    // a dash is always announced first: the arrow shows which way it will go
    if (q.r >= 1 && q.warn <= 0 && q.dash <= 0 && (q.dashIn -= dt) <= 0) { q.warn = 0.7; q.dir = q.fish > 0.62 ? -1 : q.fish < 0.38 ? 1 : rnd() > 0.5 ? 1 : -1; q.ev = 'warn'; }
    if (q.warn > 0) { if ((q.warn -= dt) <= 0) { q.dash = 0.55; q.aim = Math.min(0.93, Math.max(0.07, q.fish + q.dir * (0.28 + q.speed * 0.2))); q.next = 0.75; q.dashIn = 3.6 + rnd() * 3.4 - q.r * 0.2; q.ev = 'dash'; } } else if (q.dash > 0) q.dash -= dt;
    else if ((q.next -= dt) <= 0) { // the fish picks a new spot: wilder fish go further and sooner
      const reach = (0.18 + q.speed * 0.5) * q.style[0]; q.aim = Math.min(0.94, Math.max(0.06, q.fish + (rnd() * 2 - 1) * reach)); q.next = (0.5 + rnd() * (1.5 - q.speed * 0.8)) * q.style[1];
    }
    const top = (0.18 + q.speed * 0.5) * q.style[2] * rage * (q.dash > 0 ? 1.55 : q.warn > 0 ? 0.35 : 1), want = Math.max(-top, Math.min(top, (q.aim - q.fish) * 4.5));
    q.fv += (want - q.fv) * (1 - Math.exp(-dt * 11)); q.fish += q.fv * dt;
    const off = Math.abs(q.fish - q.pos); q.inside = off < h + 0.012; q.centred = off < h * 0.42;
    // staying close to the middle builds a streak that reels faster
    q.combo = Math.max(0, Math.min(1, q.combo + dt * (q.centred ? 0.42 : q.inside ? -0.06 : -1.4))); q.best = Math.max(q.best, q.combo);
    if (q.inside) q.prog += q.gain * (1 + q.combo * 0.6) * dt; else if (q.t > 1.2) { q.prog -= q.loss * dt; q.perfect = false; }
    // pearls drift up now and then, close enough to reach without losing the fish
    if (q.pearl) { q.pearl.t -= dt; if (Math.abs(q.pearl.x - q.pos) < h) { q.prog += 0.07; q.got++; q.pearl = null; q.ev = 'pearl'; } else if (q.pearl.t <= 0) q.pearl = null; }
    else if ((q.pearlIn -= dt) <= 0) { q.pearlIn = 3.2 + rnd() * 2.6; const s = q.pos > 0.5 ? -1 : 1; q.pearl = { x: Math.min(0.95, Math.max(0.05, q.pos + s * (h + 0.04 + rnd() * 0.07))), t: 2.6 }; }
    if (q.prog >= 1) { if (q.round < q.rounds) { q.round++; q.prog = 0.4; q.dashIn = Math.min(q.dashIn, 0.8); q.ev = 'round'; } else q.done = 1; } else if (q.prog <= 0) q.done = -1;
    return q;
  }

  // ---- quests --------------------------------------------------------------
  // give: hand over fish. catch: count matching catches. species / eggs: totals.
  const NPCS = {
    mara: { name: 'Mara', role: 'runs the fish kitchen', quests: [
      { say: 'New rod, new hands! Bring me any three fish and I will show you they are worth something.', give: { n: 3 }, pay: 45, t: 'Give Mara any 3 fish' },
      { say: 'The stew needs two Harbor Perch. They like the middle water by the dock.', give: { id: 'perch', n: 2 }, pay: 60, t: 'Give Mara 2 Harbor Perch' },
      { say: 'Clown Darters, crisped whole. You will need a boat to reach the Coral Gardens.', give: { id: 'darter', n: 3 }, pay: 190, t: 'Give Mara 3 Clown Darters' },
      { say: 'My grandmother cooked Ribbon Eel on feast days. Two would do it.', give: { id: 'ribbon', n: 2 }, pay: 380, t: 'Give Mara 2 Ribbon Eels' },
      { say: 'One Snow Crab, and I will name a dish after you.', give: { id: 'scrab', n: 1 }, pay: 900, t: 'Give Mara a Snow Crab' },
      { say: 'Viperfish are all teeth and no meat. Good stock, though. Bring me three.', give: { id: 'viper', n: 3 }, pay: 2200, t: 'Give Mara 3 Viperfish' },
      { say: 'A feast for the whole island! Ten fish, any kind you like.', give: { n: 10 }, pay: 6000, t: 'Give Mara any 10 fish' }] },
    finn: { name: 'Finn', role: 'keeps the lighthouse', quests: [
      { say: 'The sea changes after dark. Catch three fish at night and tell me if you feel it too.', catch: { night: 1 }, n: 3, pay: 70, t: 'Catch 3 fish at night' },
      { say: 'A Moon Mullet followed my light for years. Catch one near the surface, at night.', catch: { id: 'mullet' }, n: 1, pay: 80, t: 'Catch a Moon Mullet' },
      { say: 'When the sky acts up, so do the fish. Catch two during a storm or a starfall.', catch: { event: 1 }, n: 2, pay: 220, t: 'Catch 2 fish during an event' },
      { say: 'Some fish come up the wrong colour. Albino, silver, gold. Catch me any one.', catch: { mut: 1 }, n: 1, pay: 500, t: 'Catch a mutated fish' },
      { say: 'Some mornings the fog rolls in so thick my lamp cannot cut it. Fish in it. Two will do.', catch: { ev: 'fog' }, n: 2, pay: 800, t: 'Catch 2 fish in Ghost Fog' },
      { say: 'When the moon turns red, everything down there grows bold. Catch three.', catch: { ev: 'red' }, n: 3, pay: 1500, t: 'Catch 3 fish under a Red Moon' },
      { say: 'I have kept this light for forty years and seen one Gold fish. Show me a second.', catch: { mid: 'gold' }, n: 1, pay: 5000, t: 'Catch a Gold fish' }] },
    juno: { name: 'Juno', role: 'is drawing every fish', quests: [
      { say: 'I am drawing every fish there is! Find five kinds so I can start my book.', species: 5, pay: 70, t: 'Discover 5 kinds of fish' },
      { say: 'There are fish eggs on the sea floor. Dive down and bring up a clutch, please!', eggs: 1, pay: 110, t: 'Dive for a clutch of fish eggs' },
      { say: 'Can you catch a Large one? Or even a Giant?', catch: { size: 3 }, n: 1, pay: 90, t: 'Catch a Large or Giant fish' },
      { say: 'Page fifteen! Keep going!', species: 15, pay: 600, t: 'Discover 15 kinds of fish' },
      { say: 'Thirty kinds and the book gets a second volume.', species: 30, pay: 4000, t: 'Discover 30 kinds of fish' },
      { say: 'Forty-five! I am running out of blue paint.', species: 45, pay: 10000, t: 'Discover 45 kinds of fish' },
      { say: 'Only a few blank pages left. Sixty kinds. You can do it!', species: 60, pay: 30000, t: 'Discover 60 kinds of fish' }] },
    bo: { name: 'Captain Bo', role: 'has sailed all of it', quests: [
      { say: 'Buy a boat from the yard, then catch three fish in the Coral Gardens. That is sailing.', catch: { b: 1 }, n: 3, pay: 150, t: 'Catch 3 fish in the Coral Gardens' },
      { say: 'The Kelp Forest swallows hooks. Bring back five catches from it.', catch: { b: 2 }, n: 5, pay: 520, t: 'Catch 5 fish in the Kelp Forest' },
      { say: 'Frostdrift. Mind the ice. Five catches.', catch: { b: 3 }, n: 5, pay: 1900, t: 'Catch 5 fish in Frostdrift' },
      { say: 'Five from the Hollow Deep and I will call you Captain.', catch: { b: 4 }, n: 5, pay: 5200, t: 'Catch 5 fish in the Hollow Deep' },
      { say: 'Every sea has one fish the others are afraid of. Land a Legendary, any sea.', catch: { r: 4 }, n: 1, pay: 6000, t: 'Catch a Legendary fish' },
      { say: 'Want to know a secret? The rarest fish alive is not out there. It lives under our own dock. I saw it once.', catch: { id: 'spirit' }, n: 1, pay: 25000, t: 'Catch The Tidewick Spirit' }] },
  };
  Object.assign(NPCS, {
    tiger: { name: 'Tiger Hunter', role: 'has chased stripes his whole life', quests: [
      { say: 'When the volcano in the Hollow Deep wakes, a shark with burning stripes comes up. A Volcanic Tiger Shark. Land it from a boat, with a rod strong enough for beasts, and my gauntlets are yours.', catch: { id: 'vtiger' }, n: 1, pay: 8000, item: 'tigerglove', t: 'Hunt a Volcanic Tiger Shark' },
      { say: 'Now wear them. Show me ten catches with proper stripes.', catch: { mid: 'tiger' }, n: 10, pay: 30000, t: 'Catch 10 Tiger Striped fish' }] },
    pip: { name: 'Pip', role: 'only likes tiny things', quests: [
      { say: 'Everybody wants big fish. Boring! Catch me three Tiny ones and you can have my bell.', catch: { tiny: 1 }, n: 3, pay: 120, item: 'bell', t: 'Catch 3 Tiny fish' },
      { say: 'Seahorses are the best fish because they forgot how to be fish. Two, please!', catch: { id: 'dapple' }, n: 2, pay: 200, t: 'Catch 2 Dapple Seahorses' }] },
    rosa: { name: 'Rosa', role: 'grows things that glow', quests: [
      { say: 'Some days the Kelp Forest fills with spores and the Bloomfin comes out to eat them. Catch one for me.', catch: { id: 'bloomfin' }, n: 1, pay: 1200, item: 'sporelamp', t: 'Catch a Bloomfin in a Spore Bloom' },
      { say: 'They say a fish lives in the lava light. If you ever see it burn, catch it.', catch: { id: 'blazing' }, n: 1, pay: 15000, t: 'Catch a Blazing Fish' }] },
    nils: { name: 'Old Nils', role: 'listens to the ice', quests: [
      { say: 'In a Whiteout the Lancers ride the snow. I lost my hook to one. Catch it and keep the hook.', catch: { id: 'lancer' }, n: 1, pay: 2600, item: 'frosthook', t: 'Catch a Whiteout Lancer' },
      { say: 'Sit in Frostdrift after dark and fish. Six will do. You will hear it too.', catch: { b: 3, night: 1 }, n: 6, pay: 5200, t: 'Catch 6 fish in Frostdrift at night' }] },
  });
  const matches = (c, want, env) => (!want.tiny || sizeOf(c.ratio) === 0) &&  (!want.id || c.id === want.id) && (want.b === undefined || c.b === want.b) && (!want.night || isNight(env.hour)) && (!want.event || !!env.event) && (!want.ev || env.event === want.ev) && (!want.mid || c.mut === want.mid) && (!want.r || fish[c.id].r >= want.r) && (!want.mut || !!c.mut) && (!want.size || sizeOf(c.ratio) >= want.size);
  function boardFor(maxBiome) { // three orders a day, for fish you can reach
    const out = [], used = {};
    for (let i = 0; i < 3; i++) {
      const b = i === 0 ? maxBiome : Math.floor(rnd() * (maxBiome + 1));
      const f = pick(FISH.filter(f => f.b === b && f.r < 3 && !used[f.id]), f => [5, 3, 1][f.r]); used[f.id] = 1;
      const n = f.r === 0 ? 2 + Math.floor(rnd() * 2) : 1;
      out.push({ id: f.id, n, pay: Math.round(f.price * n * 2 / 5) * 5 + 5, done: false });
    }
    return out;
  }

  // ---- levels ---------------------------------------------------------------
  // The level each thing asks for. The price still has to be paid. What you own already stays yours.
  const LV = { rod: [1, 2, 6, 10, 15, 22, 26, 24, 17], boat: [3, 7, 12, 17, 11, 15], store: [1, 2, 5, 8, 12, 18] };
  RODS.forEach((r, i) => { r.lv = LV.rod[i]; }); BOATS.forEach((r, i) => { r.lv = LV.boat[i]; }); STORAGE.forEach((r, i) => { r.lv = LV.store[i]; });
  for (const [id, lv] of Object.entries({ pip: 4, rosa: 11, nils: 16, tiger: 23 })) NPCS[id].lv = lv; // harder hunts ask for more
  const MAXLV = 40, need = l => Math.round(52 + l * 28 + l * l * 2.6), reward = l => Math.round(15 * l * (1 + l * 0.25) / 5) * 5;
  function levelOf(xp) { let l = 1; while (l < MAXLV && xp >= need(l)) xp -= need(l++); return { l, have: Math.floor(xp), need: need(l), max: l >= MAXLV }; }
  function carryXp(xp) { // saves from before levels got harder keep their level and their progress in it
    const old = l => Math.round(40 + l * 22 + l * l * 2); let l = 1, out = 0; while (l < MAXLV && xp >= old(l)) { xp -= old(l); out += need(l++); } return Math.round(out + Math.min(1, xp / old(l)) * need(l)) - (l < MAXLV && xp / old(l) >= 1 ? 1 : 0);
  }
  const xpFor = (c, isNew) => Math.round(([8, 14, 28, 60, 140, 800, 230][fish[c.id].r] * (1 + c.b * 0.25) + (isNew ? 20 * (1 + c.b * 0.5) : 0)) * (c.mut ? 2 : 1) * (c.perfect ? 1.15 : 1));
  const SKMAX = 8;
  const SKILLS = {
    hands: { name: 'Steady hands', each: 'a wider reel bar', show: n => '+' + (n * 0.6).toFixed(1) + '% bar width' },
    luck: { name: 'Sea luck', each: 'rarer fish', show: n => '+' + n * 3 + '% luck' },
    bait: { name: 'Fresh bait', each: 'quicker bites', show: n => '+' + n * 4 + '% bite speed' },
    trade: { name: 'Haggler', each: 'better market prices', show: n => '+' + n * 2 + '% when selling' },
    lungs: { name: 'Deep lungs', each: 'longer and faster dives', show: n => '+' + n * 3 + ' s of air, +' + n * 4 + '% swim speed' },
  };
  // ---- items ----------------------------------------------------------------
  // kind gear: worn in one of 3 slots. kind use: one time. kind art: shown in the Index.
  // cost means the market sometimes stocks it; everything else only comes from treasure.
  const ITEMS = {
    gloves: { kind: 'gear', name: 'Grip Gloves', text: '+2.5% reel bar width', fx: { control: 0.025 }, cost: 900, b: 0 },
    fins: { kind: 'gear', name: 'Swim Fins', text: '+25% swim speed', fx: { swim: 0.25 }, cost: 700, b: 0 },
    flasher: { kind: 'gear', name: 'Flasher Lure', text: '+15% bite speed', fx: { lure: 0.15 }, cost: 1200, b: 1 },
    tank: { kind: 'gear', name: 'Air Tank', text: '+14 s of air', fx: { air: 14 }, cost: 1600, b: 1 },
    reel: { kind: 'gear', name: 'Ballrace Reel', text: '+12% reeling power', fx: { power: 0.12 }, cost: 2600, b: 1 },
    sonar: { kind: 'gear', name: 'Treasure Sonar', text: 'Points to the nearest chest', fx: { sonar: 1 }, cost: 3200, b: 1 },
    scale: { kind: 'gear', name: 'Merchant Scale', text: '+6% when selling', fx: { sell: 0.06 }, cost: 6500, b: 2 },
    charm: { kind: 'gear', name: 'Coral Charm', text: '+12% luck', fx: { luck: 0.12 }, b: 1 },
    ring: { kind: 'gear', name: "Captain's Ring", text: '+15% XP', fx: { xp: 0.15 }, b: 1 },
    idol: { kind: 'gear', name: 'Tide Idol', text: '+35% mutation chance', fx: { mut: 0.35 }, b: 2 },
    hook: { kind: 'gear', name: 'Whalebone Hook', text: 'Fish are about 12% heavier', fx: { size: 0.11 }, b: 3 },
    pearl: { kind: 'gear', name: 'Black Pearl', text: '+25% luck', fx: { luck: 0.25 }, b: 4 },
    // prizes from people on the island. Never found in chests and never sold
    tigerglove: { kind: 'gear', quest: 1, name: 'Striped Tiger Gauntlets', text: '25% of your catches come up Tiger Striped, worth 2.2×', fx: { tiger: 0.25 }, b: 4 },
    bell: { kind: 'gear', quest: 1, name: 'Tiny Bell', text: '+20% bite speed', fx: { lure: 0.2 }, b: 0 },
    sporelamp: { kind: 'gear', quest: 1, name: 'Spore Lantern', text: '+18% luck', fx: { luck: 0.18 }, b: 2 },
    frosthook: { kind: 'gear', quest: 1, name: 'Frost Hook', text: 'Fish are about 10% heavier, +20% mutation chance', fx: { size: 0.1, mut: 0.2 }, b: 3 },
    chum: { kind: 'use', name: 'Chum Bucket', text: 'Bites come twice as fast for 3 minutes', secs: 180, cost: 180, b: 0 },
    tea: { kind: 'use', name: 'Steady Tea', text: '+6% reel bar width for 4 minutes', secs: 240, cost: 240, b: 0 },
    luck: { kind: 'use', name: 'Luck Totem', text: '+60% luck for 4 minutes', secs: 240, b: 1 },
    gild: { kind: 'use', name: 'Gilded Totem', text: 'Mutations are 3× likelier for 4 minutes', secs: 240, b: 1 },
    sky: { kind: 'use', name: 'Sky Totem', text: 'Calls an event right now. Past the Coral Gardens it wakes the event of the sea you are in', b: 1 },
    a1: { kind: 'art', name: 'Reef Doubloon', pay: 160, b: 1, from: 2 }, a2: { kind: 'art', name: 'Coral Goblet', pay: 240, b: 1, from: 2 }, a3: { kind: 'art', name: 'Sun Mask', pay: 340, b: 1, from: 2 },
    a4: { kind: 'art', name: 'Ship Bell', pay: 480, b: 2 }, a5: { kind: 'art', name: 'Jade Turtle', pay: 650, b: 2 }, a6: { kind: 'art', name: 'Rusted Cutlass', pay: 850, b: 2 },
    a7: { kind: 'art', name: 'Diving Helmet', pay: 1400, b: 3 }, a8: { kind: 'art', name: 'Frozen Horn', pay: 1800, b: 3 }, a9: { kind: 'art', name: 'Leviathan Tooth', pay: 2400, b: 3 },
    a10: { kind: 'art', name: 'Star Orb', pay: 3800, b: 4 }, a11: { kind: 'art', name: 'Drowned Crown', pay: 5200, b: 4 }, a12: { kind: 'art', name: 'Deep Tablet', pay: 6800, b: 4 },
  };
  for (const [id, lv] of Object.entries({ fins: 3, gloves: 4, flasher: 6, tank: 7, reel: 9, sonar: 10, scale: 13 })) ITEMS[id].lv = lv; // gear the market sells
  const SETLUCK = 0.1; // all three artifacts of a sea: +10% luck there, for good
  const ids = f => Object.keys(ITEMS).filter(i => f(ITEMS[i]));
  // the first two seas only have plain crates: a few coins and now and then bait or tea
  const crateFor = b => { const out = [{ coins: Math.round([16, 42][b] * (0.7 + rnd() * 0.6)) }]; if (rnd() < 0.35) out.push({ id: rnd() < 0.5 ? 'chum' : 'tea' }); return out; };
  function lootFor(b, owned, big) { if (b < 2) return crateFor(b); // what one chest holds. Wreck chests (big) hold two finds
    const out = [{ coins: Math.round([0, 70, 190, 560, 1400][b] * (0.7 + rnd() * 0.6) * (big ? 1.6 : 1)) }], seen = [...owned];
    for (let i = 0; i < (big ? 2 : 1); i++) {
      const gear = ids(t => t.kind === 'gear' && t.b <= b && !t.cost && !t.quest).filter(g => !seen.includes(g)), r = rnd();
      if (r < 0.2 && gear.length) { const g = pick(gear, () => 1); seen.push(g); out.push({ id: g }); } else if (r < 0.58) out.push({ id: pick(['luck', 'gild', 'sky', 'chum', 'tea'], t => ({ luck: 4, gild: 2.5, sky: 2, chum: 2, tea: 2 }[t])) }); else out.push({ id: pick(ids(t => t.kind === 'art' && (t.from || t.b) === b), t => 1 / ITEMS[t].pay) });
    }
    return out;
  }
  function stockFor(maxB, owned) { // Sela gets professional gear in on some days only
    if (rnd() > 0.6) return []; const g = ids(t => t.kind === 'gear' && t.cost && t.b <= maxB + 1 && !owned.includes(t)), out = []; const pool = g.filter(i => !owned.includes(i));
    for (let i = 0; i < 2 && pool.length; i++) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    for (const c of ['chum', 'tea']) if (rnd() < 0.6) out.push(c); return out.map(id => ({ id, left: ITEMS[id].kind === 'use' ? 3 : 1 }));
  }
  // ---- the wardrobe. lv is the level an item opens at -------------------------
  const WARD = {
    outfit: { name: 'Outfit', items: [['jacket', 'Jacket'], ['overalls', 'Overalls'], ['sailor', 'Sailor shirt'], ['scarf', 'Scarf'], ['vest', 'Fishing vest', 3], ['coat', 'Captain coat', 12]] },
    top: { name: 'Top colour', cols: ['#2f7fd6', '#1f4fa8', '#57b8e8', '#2fa39a', '#4f9f4a', '#f2c230', '#f08a3c', '#d8483c', '#e583b0', '#8a5ac8', '#f2f0e8', '#2c2f3a'] },
    legs: { name: 'Trousers', cols: ['#27375c', '#34506e', '#5a6b86', '#6b5540', '#4f5a3c', '#8a3f3a', '#e0d4b8', '#23252e'] },
    boots: { name: 'Boots', cols: ['#f2f0e8', '#1f4fa8', '#c9503c', '#e0a63c', '#6b4630', '#22242e'] },
    hat: { name: 'Hat', items: [['bucket', 'Bucket hat'], ['beanie', 'Beanie'], ['cap', 'Cap'], ['straw', 'Straw hat'], ['none', 'No hat'], ['captain', 'Captain hat', 6], ['crown', 'Crown', 20]] },
    hatCol: { name: 'Hat colour', cols: ['#2f7fd6', '#f6e9c8', '#1f4fa8', '#2fa39a', '#f2c230', '#d8483c', '#e583b0', '#2c2f3a'] },
    style: { name: 'Hair', items: [['short', 'Short'], ['long', 'Long'], ['curly', 'Curly'], ['spiky', 'Spiky'], ['bun', 'Bun'], ['none', 'Shaved']] },
    hair: { name: 'Hair colour', cols: ['#5a3524', '#22191c', '#8a5a34', '#d8a850', '#c2552f', '#d8d8e0', '#3f6fd0', '#d070a8'] },
    skin: { name: 'Skin', cols: ['#f6d2b4', '#f0bd92', '#d99b6c', '#b57a4e', '#8a5638', '#5f3a28'] },
    extra: { name: 'Extras', items: [['none', 'None'], ['glasses', 'Glasses'], ['beard', 'Beard'], ['both', 'Both']] },
  };
  const LOOK0 = { outfit: 'jacket', top: '#2f7fd6', legs: '#27375c', boots: '#f2f0e8', hat: 'bucket', hatCol: '#2f7fd6', style: 'short', hair: '#5a3524', skin: '#f0bd92', extra: 'none' };

  return { SEA_EVENTS, reachOf, carryXp, topFor, rodFor, ITEMS, SETLUCK, lootFor, stockFor, MAXLV, SKMAX, levelOf, reward, xpFor, SKILLS, WARD, LOOK0, EVENT_FISH, RARITY, BIOMES, biomeAt, FISH, fish, MUTS, mutChance, isNight, isGolden, RODS, BOATS, STORAGE, EVENTS, SIZES, sizeOf, rollFish, poolFor, makeFish, hatch, valueOf, biteTime, newReel, stepReel, NPCS, matches, boardFor };
})();
if (typeof module !== 'undefined') module.exports = TW;
