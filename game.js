// Tidewick: the player, boats, fishing, sea life, quests, events and saving.
const GAME = (() => {
  const { lerp, clamp, smooth, ground, wave, DOCK, SPOTS } = WORLD, M = MODELS;
  let KEY = 'tidewick.save'; const DAYSEC = 600; // one day is ten minutes
  const G = { S: null, mode: 'title', t: 0, evt: null, sea: null, prompt: null, hold: false };
  const fresh = () => ({ v: 1, coins: 0, rod: 0, rods: [0], boat: -1, boats: [], store: 0, bag: [], eggs: [], hatch: [null, null], dex: {}, quests: {}, board: [], hour: 7.2, day: 1, maxB: 0, time: 0, caught: 0, earned: 0, sound: true, music: true, plan: [{ id: 'stars', at: 20.6 }], boatX: null, tips: {}, xp: 0, skills: {}, look: { ...TW.LOOK0 }, items: {}, gear: [], eq: [null, null, null], buffs: {}, arts: {}, stock: null, chests: 0, lv2: 1, hunting: false, sea: null, seaAt: null, zoom: 0.84, bar: ['r0', null, null, null, null], hand: null, off: null });
  let S = G.S = load();
  function load() { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.v === 1) { // older saves: count earlier catches as experience, and read the old event plan
      if (d.xp === undefined) d.xp = (d.caught || 0) * 14; if (!Array.isArray(d.plan)) d.plan = []; if (!d.lv2) { d.xp = TW.carryXp(d.xp); d.lv2 = 1; } if (!Array.isArray(d.bar)) { d.bar = ['r' + (d.rod || 0), (d.rods || []).includes(6) ? 'r6' : null, ...Object.keys(d.items || {}).filter(i => d.items[i] > 0).slice(0, 3)]; while (d.bar.length < 5) d.bar.push(null); }
      return { ...fresh(), ...d, look: { ...TW.LOOK0, ...d.look } }; } } catch (e) { /* start fresh */ } return fresh(); }
  G.save = () => { if (G.mode === 'title') return; try { S.boatX = B ? B.x : null; localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private window: play without saving */ } };
  G.reset = () => { try { localStorage.removeItem(KEY); } catch (e) { /* nothing saved */ } G.mode = 'title'; location.reload(); };
  G.hasSave = S.time > 5;

  const key = {}, p = G.p = { x: 14, y: 1, vx: 0, vy: 0, dir: 1, yaw: 1.1, on: 'foot', ground: true, air: 22, step: 0, stride: 0 };
  let me, rodM, boatM, B = null, line, bob, lureGlow, hero, npcs = [], swimmers = [], eggs = [], chests = [], rovers = G.rovers = [], claw, cam = { x: 14, y: 3, zoom: 1 };
  const F = G.F = { st: 'none', pow: 0, t: 0 };
  const now = () => performance.now() / 1000; let finger = null;
  const env = () => ({ hour: S.hour, event: G.evt ? G.evt.id : '', sea: G.sea && TW.SEA_EVENTS[G.sea.id].b === TW.biomeAt(p.x) ? G.sea.id : '', mutBoost: (TW.RODS[rodI()].mut || 1) * (1 + G.stat('mut')) * (G.on('gild') ? 3 : 1), size: G.stat('size'), tiger: 0 }), hookEnv = () => ({ ...env(), tiger: G.stat('tiger') });
  const say = (m, k) => UI.toast(m, k), snd = (n, ...a) => AUDIO.play(n, ...a);
  const sk = id => S.skills[id] || 0, worn = () => (S.off && TW.ITEMS[S.off].fx && !S.eq.includes(S.off) ? [...S.eq, S.off] : S.eq), st = k => worn().reduce((a, id) => a + (id && TW.ITEMS[id].fx[k] || 0), 0), on = id => (S.buffs[id] || 0) > S.time; G.stat = st; G.on = on;
  const rodI = G.rodI = () => (S.hunting && S.rods.includes(6) ? 6 : S.rod); const rod = () => { const r = TW.RODS[rodI()]; return { ...r, control: r.control + sk('hands') * 0.006 + st('control') + (on('tea') ? 0.06 : 0), power: r.power * (1 + st('power')), luck: r.luck * (1 + sk('luck') * 0.03 + st('luck')) * (on('luck') ? 1.6 : 1) * (NET.near() ? 1.1 : 1), lure: r.lure * (1 + sk('bait') * 0.04 + st('lure')) * (on('chum') ? 2 : 1) }; }, airMax = G.airMax = () => 22 + sk('lungs') * 3 + st('air'), swimK = () => 1 + sk('lungs') * 0.04 + st('swim');
  G.setDone = b => b > 0 && Object.keys(TW.ITEMS).every(i => TW.ITEMS[i].kind !== 'art' || TW.ITEMS[i].b !== b || S.arts[i]);
  G.value = c => Math.round(TW.valueOf(c) * (1 + sk('trade') * 0.02 + st('sell')));
  const inSub = () => !!B && p.on === 'boat' && !!B.d.sub, deep = () => inSub() && B.dep > 1; G.inSub = inSub;
  const cap = G.cap = () => (G.creative ? 999 : TW.STORAGE[S.store].n + (inSub() ? B.d.hold : 0));
  const tmp = new THREE.Vector3();

  // ---- creative mode: its own world and its own save ------------------------
  G.enterCreative = () => {
    KEY = 'tidewick.creative'; G.creative = true; const had = !!localStorage.getItem(KEY); S = G.S = load(); const all = f => Object.keys(TW.ITEMS).filter(i => f(TW.ITEMS[i]));
    Object.assign(S, { coins: 1e9, rods: TW.RODS.map(r => r.id), boats: TW.BOATS.map(b => b.id), store: TW.STORAGE.length - 1, maxB: 4, xp: 1e7, gear: all(t => t.kind === 'gear'), arts: Object.fromEntries(all(t => t.kind === 'art').map(i => [i, 1])), items: Object.fromEntries(all(t => t.kind === 'use').map(i => [i, 99])), skills: Object.fromEntries(Object.keys(TW.SKILLS).map(k => [k, TW.SKMAX])) });
    for (const f of TW.FISH) if (!S.dex[f.id]) S.dex[f.id] = { n: 0, best: f.kg, m: [] }; if (!had) Object.assign(S, { rod: 7, boat: 3, bar: ['r7', 'r6', 'luck', 'sky', 'chum'], look: { ...TW.LOOK0 }, plan: [] });
    G.evt = S.evt || null; G.sea = S.sea || null; G.setLook(); setRod(); setBoat(); S.zoom = clamp(+S.zoom || 0.84, 0.6, 1); cam.zoom = S.zoom; if (!S.board.length) S.board = TW.boardFor(4); if (!S.stock) S.stock = TW.stockFor(4, []);
  };
  G.goSea = b => { const s = TW.BIOMES[b]; UI.fade(() => { F.st = 'none'; F.c = null; F.rov = null; if (B.d.biome < b) { S.boat = 3; setBoat(); } B.x = b ? (s.x0 + s.x1) / 2 + 20 : 70; B.v = 0; B.dep = 0; p.on = 'boat'; p.x = B.x; p.lon = null; p.gx = p.gy = 0; cam.x = B.x; G.save(); }); };
  G.callBeast = id => { const r = rovers.find(r => r.beast && r.f.id === id); if (!r || p.on === 'foot') return say('Get on a boat first.', 'bad'); for (const o of rovers) if (o.beast && o.out && o !== r && !o.busy && rovers.filter(q => q.out).length > 1) { o.out = false; break; } placeRover(r); r.out = true; r.call = 1; r.x = p.x + p.dir * 18; r.lo = Math.min(r.lo, r.x - 60); r.hi = Math.max(r.hi, r.x + 60); r.y = Math.max(ground(r.x) * 0.5, -10); r.spot = SPOT; r.life = 600; };

  // ---- the hotbar: five things to hold, and one for the other hand ----------
  let handM = null, handId = null, offM = null, offId = null; const isRod = e => !!e && /^r\d$/.test(e);
  function barRod() { const e = 'r' + rodI(); if (S.bar.includes(e)) return; let i = S.bar.indexOf(null); if (i < 0) i = S.bar.findIndex(isRod); S.bar[i < 0 ? 0 : i] = e; }
  function stash(id) { if (TW.ITEMS[id].kind !== 'use' || S.bar.includes(id) || S.off === id) return; const i = S.bar.indexOf(null); if (i >= 0) S.bar[i] = id; }
  function holdRod(id) { S.hand = null; if (id === 6) S.hunting = true; else { S.hunting = false; S.rod = id; } setRod(); }
  G.pick = i => { const e = S.bar[i]; if (F.st !== 'none') return snd('no'); if (!e) return say('This slot is empty. Fill it from Items.'); if (isRod(e)) holdRod(+e[1]); else S.hand = S.hand === e ? null : e; snd('climb'); };
  G.put = e => { const i = S.bar.indexOf(e); if (i >= 0) { if (isRod(e) && S.bar.filter(isRod).length < 2) return say('Keep at least one rod in the hotbar.', 'bad'); S.bar[i] = null; if (S.hand === e) S.hand = null; if (e === 'r' + rodI()) holdRod(+S.bar.find(isRod)[1]); } else { if (S.off === e) S.off = null; let j = S.bar.indexOf(null); if (j < 0) j = S.bar.findLastIndex(x => !isRod(x)); if (j < 0) j = 4; S.bar[j] = e; } snd('climb'); G.save(); };
  G.setOff = id => { if (S.off === id) S.off = null; else { const i = S.bar.indexOf(id); if (i >= 0) S.bar[i] = null; if (S.hand === id) S.hand = null; S.off = id; } G.setLook(); snd('climb'); G.save(); };
  G.offhand = () => { // swap what you hold with the other hand, or use what is there
    if (F.st !== 'none') return snd('no'); if (S.hand) { const i = S.bar.indexOf(S.hand), old = S.off; S.off = S.hand; if (i >= 0) S.bar[i] = old; S.hand = null; G.setLook(); snd('climb'); return G.save(); }
    if (!S.off) return say('Nothing in your offhand. Hold an item first, or pick one in Items.'); if (TW.ITEMS[S.off].kind === 'use') G.useItem(S.off); else say(TW.ITEMS[S.off].name + ': ' + TW.ITEMS[S.off].text + '.');
  };
  function holdShow(show) { // the models in both hands
    if (handId !== S.hand) { if (handM) WORLD.scene.remove(handM); handM = S.hand ? M.item(S.hand) : null; handId = S.hand; if (handM) { handM.scale.setScalar(0.46); WORLD.scene.add(handM); } } if (offId !== S.off) { if (offM) WORLD.scene.remove(offM); offM = S.off ? M.item(S.off) : null; offId = S.off; if (offM) { offM.scale.setScalar(0.4); WORLD.scene.add(offM); } }
    for (const [m, h] of [[handM, me.hand], [offM, me.handL]]) if (m) { m.visible = show; h.getWorldPosition(tmp); m.position.set(tmp.x + p.dir * 0.1, tmp.y - 0.06, tmp.z + 0.1); m.rotation.y = p.dir * 0.35; }
  }

  // ---- set up --------------------------------------------------------------
  G.init = canvas => {
    WORLD.init(canvas); const sc = WORLD.scene;
    G.setLook(); setRod();
    line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(26 * 3), 3)), new THREE.LineBasicMaterial({ color: 0xf4f7ff })); line.frustumCulled = false; line.visible = false; sc.add(line);
    bob = M.mesh(new M.Builder().ball(0, 0.02, 0, 0.26, 0.26, 0.26, '#ff5a44', { j: 0, g: 0.5 }).ball(0, -0.08, 0, 0.25, 0.16, 0.25, '#ffffff', { j: 0, g: 0.3 }).box(0, 0.2, 0, 0.04, 0.16, 0.04, '#2c2a33'), false); bob.visible = false; sc.add(bob);
    lureGlow = M.mesh(new M.Builder().ball(0, 0, 0, 0.16, 0.16, 0.16, '#ffe9a0', { j: 0, g: -0.9 }).box(0, -0.14, 0, 0.04, 0.18, 0.04, '#d8dbe2'), false); lureGlow.visible = false; sc.add(lureGlow);
    claw = M.clawMesh(); claw.visible = false; sc.add(claw); hero = M.fishMesh(TW.fish.perch, ''); hero.visible = false; sc.add(hero);
    for (const s of SPOTS) if (s.npc) { const n = M.person(M.LOOKS[s.npc]); const z = s.quest ? -0.75 : -1.25; n.root.position.set(s.x + (s.quest ? 0 : 1.2), s.x > 2 ? DOCK.y : ground(s.x), s.id === 'market' ? -3.1 : z); sc.add(n.root); npcs.push({ ...s, m: n, ph: Math.random() * 9, yaw: 0.4, z: n.root.position.z, px: n.root.position.x }); }
    for (let i = 0; i < 16; i++) { const m = M.fishMesh(TW.fish.sprat, ''); m.visible = false; m.userData.body.castShadow = false; sc.add(m); swimmers.push({ m, live: false, ph: Math.random() * 9 }); }
    for (let b = 0; b < 5; b++) for (let i = 0; i < 2; i++) eggs.push(newEgg(b, i ? 60 + Math.random() * 160 : 0));
    for (let b = 0; b < 5; b++) for (let i = 0; i < 2; i++) chests.push(newChest(b, b > 1 && i === 0)); for (let b = 0; b < 5; b++) { for (let i = 0; i < 2; i++) rovers.push(newRover(b, null)); for (const f of TW.FISH) if (f.beast && f.b === b) rovers.push(newRover(b, f)); } if (!S.stock) S.stock = TW.stockFor(S.maxB, S.gear);
    if (S.boat >= 0) setBoat(); if (!S.board.length) S.board = TW.boardFor(S.maxB); if (S.evt) G.evt = S.evt; if (S.sea) G.sea = S.sea; S.zoom = clamp(+S.zoom || 0.84, 0.6, 1); cam.zoom = S.zoom;
    addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; const k = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(k)) e.preventDefault(); if (e.repeat) return; key[k] = true; press(k); });
    addEventListener('keyup', e => { key[e.code] = false; if (e.code === 'KeyF' || e.code === 'Space') release(e.code); }); addEventListener('blur', () => { for (const k in key) key[k] = false; G.hold = false; if (F.st === 'charge') F.st = 'none'; });
    canvas.addEventListener('pointerdown', e => { if (e.button) return; const w = WORLD.toWorld(e.clientX, e.clientY); if (F.st === 'none' && Math.abs(w[0] - p.x) > 0.4 ) p.dir = Math.sign(w[0] - p.x); finger = e.pointerId; act(); }); const lift = e => { if (e.pointerId === finger) { finger = null; release('mouse'); } }; addEventListener('pointerup', lift); addEventListener('pointercancel', lift); canvas.addEventListener('contextmenu', e => e.preventDefault());
    zoomInput(canvas); addEventListener('beforeunload', G.save); document.addEventListener('visibilitychange', () => { if (document.hidden) G.save(); });
  };
  G.setLook = () => { if (me) { WORLD.scene.remove(me.root); me.root.traverse(o => o.geometry && o.geometry.dispose()); } const pose = me && me.now; me = M.person({ ...M.dress(S.look), glove: worn().includes('tigerglove') ? '#f09a3c' : 0 }); me.now = pose || null; WORLD.scene.add(me.root); };
  G.level = () => TW.levelOf(S.xp); G.points = () => G.level().l - 1 - Object.values(S.skills).reduce((a, n) => a + n, 0);
  G.learn = id => { if (G.points() < 1 || sk(id) >= TW.SKMAX) return; S.skills[id] = sk(id) + 1; snd('quest'); G.save(); };
  const xpK = () => (1 + st('xp')) * (NET.near() ? 1.1 : 1);
  function gain(n) { const was = G.level().l; S.xp += Math.round(n * xpK()); const l = G.level().l; if (l > was) { let c = 0; for (let i = was + 1; i <= l; i++) c += TW.reward(i); S.coins += c; S.earned += c; snd('level'); WORLD.burst(p.x, p.y + 1, 0.5, { n: 26, v: 2.4, up: 2, g: 3, c: ['#7dffe6', '#ffd24f', '#ffffff'], lit: 1.6, life: 1.3, spread: 0.8, sy: 1.4 }); setTimeout(() => UI.levelUp(l, c), F.st === 'show' ? 900 : 100); } }
  function setRod() { if (rodM) WORLD.scene.remove(rodM); rodM = M.rod(rodI()); WORLD.scene.add(rodM); } G.setRod = setRod;
  const moor = () => DOCK.x1 + 0.7 + M_LEN() / 2, M_LEN = () => boatM.info.len;
  function setBoat(x) { if (boatM) WORLD.scene.remove(boatM); boatM = M.boat(S.boat); WORLD.scene.add(boatM); B = G.B = { x: Math.max(x || 0, moor()), v: 0, dir: 1, yaw: 0, info: boatM.info, d: { ...TW.BOATS[S.boat], biome: TW.reachOf(S.boat, S.boats) } }; p.on === 'boat' && (p.x = B.x); } G.setBoat = setBoat;
  function newEgg(b, wait) { const c = TW.BIOMES[b], g = new M.Builder(); for (let i = 0; i < 9; i++) g.ball((Math.random() - 0.5) * 0.7, 0.12 + Math.random() * 0.3, (Math.random() - 0.5) * 0.5, 0.26, 0.26, 0.26, c.egg[i % 2], { g: -0.75 }); const m = M.mesh(g, false); WORLD.scene.add(m); const e = { b, m, wait }; placeEgg(e); return e; }
  function placeEgg(e) { const c = TW.BIOMES[e.b]; e.x = (e.b ? c.x0 + 12 : 34) + Math.random() * (c.x1 - c.x0 - (e.b ? 24 : 44)); e.y = ground(e.x); e.m.position.set(e.x, e.y, 0.2); }

  // ---- sunken treasure -----------------------------------------------------
  function newChest(b, wreck) { const m = b < 2 ? M.crate() : M.chest(wreck); WORLD.scene.add(m); const c = { b, m, wreck, crate: b < 2, wait: wreck ? Math.random() * 300 : chests.some(c => c.b === b) ? 120 + Math.random() * 420 : 0, open: 0 }; placeChest(c); return c; }
  function placeChest(c) { const s = TW.BIOMES[c.b]; let go = 0; do c.x = !c.b ? 40 + Math.random() * 50 : c.wreck ? WORLD.WRECKS[c.b] - 1.4 + Math.random() * 3 : s.x0 + 22 + Math.random() * (s.x1 - s.x0 - 40); while (++go < 40 && !c.wreck && ((c.b > 1 && Math.abs(c.x - WORLD.WRECKS[c.b]) < 14) || chests.some(o => o !== c && Math.abs(o.x - c.x) < 18))); c.y = ground(c.x); c.open = 0; c.m.lid.rotation.x = 0; c.m.position.set(c.x, c.y - 0.04, 0.35); c.m.rotation.set(0, -0.25, Math.atan2(ground(c.x + 0.5) - ground(c.x - 0.5), 1)); c.m.scale.setScalar(1); }
  function openChest(c) {
    c.open = 0.01; S.chests++; snd('chest'); const loot = TW.lootFor(c.b, S.gear, c.wreck), shown = [];
    for (const l of loot) {
      if (l.coins) { S.coins += l.coins; S.earned += l.coins; shown.push({ coins: l.coins }); continue; } const it = TW.ITEMS[l.id];
      if (it.kind === 'gear') { S.gear.push(l.id); shown.push({ id: l.id, isNew: true }); } else if (it.kind === 'use') { S.items[l.id] = (S.items[l.id] || 0) + 1; stash(l.id); shown.push({ id: l.id }); }
      else { const first = !S.arts[l.id]; S.arts[l.id] = (S.arts[l.id] || 0) + 1; if (first) { shown.push({ id: l.id, isNew: true }); if (G.setDone(it.b)) setTimeout(() => { UI.banner('Set complete', `+10% luck in ${TW.BIOMES[it.b].name}, for good.`); snd('big'); }, 2500); } else { S.coins += it.pay; S.earned += it.pay; shown.push({ id: l.id, sold: it.pay }); } }
    }
    WORLD.burst(c.x, c.y + 0.7, 0.6, { n: 30, v: 1.9, up: 1.4, g: 0.8, c: ['#ffd24f', '#fff3b8', '#ffffff'], lit: 1.8, life: 1.6, spread: 0.7 }); UI.loot(shown, c.wreck, c.crate); gain(Math.round((c.wreck ? 60 : c.crate ? 12 : 30) * (1 + c.b * 0.6))); G.save(); tip('items', 'Press I to see your items. You can wear three pieces of gear at once.');
  }
  G.wear = id => { const i = S.eq.indexOf(id); if (i >= 0) S.eq[i] = null; else { const f = S.eq.indexOf(null); if (f < 0) { snd('no'); return say('All three slots are full. Take something off first.', 'bad'); } S.eq[f] = id; } snd('climb'); p.air = Math.min(p.air, airMax()); G.setLook(); G.save(); };
  G.useItem = id => {
    if (!(S.items[id] > 0)) return; const it = TW.ITEMS[id];
    const here = Object.keys(TW.SEA_EVENTS).find(k => TW.SEA_EVENTS[k].b === TW.biomeAt(p.x)); if (id === 'sky' && here && !G.sea) startSea(here); else if (id === 'sky') { if (G.evt) { snd('no'); return say('The sky is already busy. Wait for this event to pass.', 'bad'); } const night = TW.isNight(S.hour), k = night ? ['stars', 'red'] : ['storm', 'fog']; startEvent(k[Math.floor(Math.random() * 2)]); }
    else S.buffs[id] = Math.max(S.time, S.buffs[id] || 0) + it.secs;
    if (!G.creative && --S.items[id] < 1) { S.bar = S.bar.map(e => (e === id ? null : e)); if (S.hand === id) S.hand = null; if (S.off === id) S.off = null; } snd('totem'); WORLD.burst(p.x, p.y + 1, 0.5, { n: 24, v: 1.6, up: 1.6, g: 0.5, c: ['#6dffb0', '#ffd24f', '#8fb0ff'], lit: 1.7, life: 1.5, spread: 0.8, sy: 1 }); if (id !== 'sky') say(`${it.name}: ${it.text}.`, 'good'); G.save();
  };
  G.buyItem = i => { const s = S.stock[i], it = s && TW.ITEMS[s.id]; if (!it || s.left < 1 || S.coins < it.cost || G.level().l < (it.lv || 1)) return snd('no'); S.coins -= it.cost; s.left--; if (it.kind === 'gear') S.gear.push(s.id); else { S.items[s.id] = (S.items[s.id] || 0) + 1; stash(s.id); } snd('buy'); G.save(); };
  G.nearestChest = () => { let b = null, d = 1e9; for (const c of chests) if (!c.wait && !c.open && c.b <= (B ? B.d.biome : 0)) { const q = Math.abs(c.x - p.x); if (q < d) { d = q; b = c; } } return b && { d: Math.round(d), dir: b.x > p.x ? 1 : -1 }; };
  function chestLife(dt, t) {
    const hw = WORLD.halfW() * cam.zoom + 2;
    for (const c of chests) {
      if (c.wait > 0) { if ((c.wait -= dt) <= 0) { c.wait = 0; placeChest(c); } else { c.m.visible = false; continue; } }
      const seen = Math.abs(c.x - cam.x) < hw; c.m.visible = seen; if (c.open) { c.open += dt; c.m.lid.rotation.x = -Math.min(1.9, c.open * 5); if (c.open > 2.6) c.m.scale.setScalar(Math.max(0.01, 1 - (c.open - 2.6) * 2)); if (c.open > 3.1) c.wait = c.wreck ? 720 + Math.random() * 300 : c.crate ? 320 + Math.random() * 200 : 520 + Math.random() * 280; continue; }
      const gl = c.crate ? ['#e8dcc0', '#ffffff'] : ['#ffd24f', '#fff3b8']; if (seen) { if (Math.random() < dt * 2.2) WORLD.burst(c.x, c.y + 0.8, 0.6, { n: 1, v: 0.12, up: 0.9, g: -0.9, spread: 0.7, c: gl, lit: c.crate ? 1 : 1.7, size: 0.1, life: 5, sea: 1 }); if (Math.random() < dt * 5) WORLD.burst(c.x, wave(c.x, 0.4, t) + 0.05, 0.9, { n: 1, v: 0.15, up: 0.5, g: 1, spread: 1.6, c: gl, lit: c.crate ? 1 : 1.8, size: 0.09, life: 0.9 }); }
    }
  }

  // ---- rare fish and beasts that roam the sea ------------------------------
  // They are real animals with a place in the water. From a boat you only see the bubbles they
  // leave. Swim down and get close to spot one, and it stays on your tracker while you chase it.
  const SPOT = 240;
  let beastT = 90;
  // Beasts are rare. At most two are out at once, and now and then there are none.
  function beastClock(dt) {
    const all = rovers.filter(r => r.beast), out = all.filter(r => r.out); for (const r of out) { const wrong = r.f.ev && !r.call && (!G.sea || G.sea.id !== r.f.ev); if (!r.busy && ((r.life -= dt) < 0 || wrong) && Math.abs(r.x - p.x) > 45) { r.out = false; r.m.visible = false; } }
    const hot = G.sea && G.sea.id === 'volcano' && all.find(r => r.f.id === 'vtiger' && !r.out && !r.done); if (hot) { if (out.length > 1) { const o = out.find(r => !r.busy && Math.abs(r.x - p.x) > 45); if (!o) return; o.out = false; o.m.visible = false; } return rise(hot); } if (!G.sea) for (const r of all) r.done = 0;
    if ((beastT -= dt) > 0) return; beastT = 260 + Math.random() * 240; if (out.length > 1) return; const far = Math.max(1, S.maxB), list = all.filter(r => !r.out && !r.f.ev && r.b <= far); if (list.length && (B || S.maxB)) rise(list[Math.floor(Math.random() * list.length)]);
  }
  function rise(r) { placeRover(r); r.out = true; r.call = 0; r.life = 240 + Math.random() * 160; }
  G.beastNews = () => { const L = rovers.filter(r => r.beast && r.out); return L.length ? L.map(r => `A ${r.f.name} is in ${TW.BIOMES[TW.biomeAt(Math.max(0, r.x))].name.replace(/^The/, 'the')}, about ${Math.max(10, Math.round((r.x - DOCK.x1) / 10) * 10)} m out from this dock.`) : ['Nothing big out there right now. They come and go, so you may have to wait. Ask me again in a while.']; };
  function newRover(b, f) { const m = M.fishMesh(TW.fish.perch, ''); m.visible = false; WORLD.scene.add(m); const r = { b, beast: f, m, wait: 0, yaw: 0, ph: Math.random() * 9 }; placeRover(r); return r; }
  function placeRover(r) {
    const s = TW.BIOMES[r.b]; if (!r.beast || !r.f) { const night = TW.isNight(S.hour), A = TW.FISH.filter(f => f.b === r.b && !f.beast && !f.ev && f.r > 1 && f.r < 6 && !(f.time === 'n' && !night) && !(f.time === 'd' && night) && !rovers.some(o => o !== r && o.f === f)), q = Math.random(), lv = q < 0.02 ? 5 : q < 0.18 ? 4 : 3, L = [lv, 3, 2].map(k => A.filter(f => f.r === k)).find(k => k.length) || []; r.f = r.beast || L[Math.floor(Math.random() * L.length)] || TW.fish.perch; }
    r.lo = r.b ? s.x0 + 14 : 46; r.hi = s.x1 - 14; let go = 0; do r.x = r.lo + Math.random() * (r.hi - r.lo); while (++go < 12 && Math.abs(r.x - p.x) < 34);
    r.c = TW.makeFish(r.f, r.b, env()); r.len = M.fishLen(r.f, r.c.ratio); r.m.setFish(r.f, r.c.mut); r.m.scale.setScalar(r.len); Object.assign(r, { wait: 0, spot: 0, busy: false, d: Math.random() > 0.5 ? 1 : -1, v: 0, bolt: 0, tired: 0, roam: 0, frac: 0.5, turn: 8, y: ground(r.x) * 0.5 });
  }
  const far = r => Math.abs(r.x - p.x), live = r => !r.wait && !r.busy && (!r.beast || r.out);
  G.tracked = () => rovers.filter(r => live(r) && !r.beast && r.spot > 0 && far(r) < 170).sort((a, b) => far(a) - far(b)).slice(0, 2).map(r => ({ f: r.f, d: Math.round(far(r)), dir: r.x > p.x ? 1 : -1, beast: !!r.beast, hit: !!r.beast && rodI() === 6 && p.on === 'boat' && far(r) < 22 }));
  const closeRover = (x, d) => rovers.filter(r => live(r) && Math.abs(r.x - x) < d).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]; G.nearRover = () => rovers.some(r => live(r) && !r.beast && Math.abs(r.x - (F.st === 'wait' ? F.x : p.x)) < 16);
  function roverLife(dt, t) {
    const hw = WORLD.halfW() * cam.zoom + 2, dive = p.on === 'swim' || deep(); beastClock(dt);
    for (const r of rovers) {
      if (r.beast && !r.out && !r.busy) { r.m.visible = false; continue; }
      if (r.wait > 0) { if ((r.wait -= dt) <= 0) placeRover(r); r.m.visible = false; continue; } if (r.busy) { r.m.visible = false; continue; }
      const d = far(r), run = r.beast ? r.f.run : 5.5; r.spot = Math.max(0, r.spot - dt); r.bolt -= dt; r.tired -= dt; r.turn -= dt; r.roam -= dt;
      if (dive && d < 10 + r.len / 2 && Math.abs(r.y - p.y - 0.8) < 8) { if (!r.spot) { snd('spot'); if (r.beast) UI.banner(r.f.name, 'Spotted! Follow the red splashes in your boat.'); else say('You spotted a ' + r.f.name + '. Fish close to it!', 'good'); gain(r.beast ? 25 * (1 + r.b * 0.4) : 10); if (r.beast) tip('hunt', S.rods.some(i => TW.RODS[i].hunt) ? 'Sail close and cast right at the red splashes to hook the beast.' : 'Beasts are too heavy for your rod. It takes a Starfall Rod, a Hellfire Rod or the Beast Hunter.'); } r.spot = SPOT; }
      // a beast bolts when something comes close, then has to slow down: that is your chance
      if (d < (r.beast ? 13 : 6) && r.bolt < 0 && r.tired < 0 && p.on !== 'foot' && F.st === 'none') { r.bolt = r.beast ? 2.6 : 1.2; r.tired = r.bolt + (r.beast ? 4.5 : 6); r.d = r.x > p.x ? 1 : -1; }
      if ((r.x < r.lo && r.d < 0) || (r.x > r.hi && r.d > 0)) { r.d = -r.d; r.turn = 12; } else if (r.turn < 0) { r.turn = 14 + Math.random() * 20; if (Math.random() < 0.6 && r.bolt < 0) r.d = -r.d; }
      if (r.roam < 0) { r.roam = 5 + Math.random() * 7; r.frac = lerp(r.f.lo, r.f.hi, Math.random()); }
      const sp = r.bolt > 0 ? run : r.beast ? 2.2 : 1.1; r.v = lerp(r.v, r.d * sp, 1 - Math.exp(-dt * (r.bolt > 0 ? 3 : 1.2))); r.x += r.v * dt; const H = r.len * 0.22, low = Math.max(ground(r.x), ground(r.x + r.d * 3), ground(r.x + r.d * 6)) + 0.4 + H, oy = r.y; r.y = lerp(r.y, clamp(ground(r.x) * r.frac, Math.min(low, -0.8 - H), -0.8 - H), 1 - Math.exp(-dt * 0.9));
      const seen = Math.abs(r.x - cam.x) < hw + r.len; r.m.visible = seen; if (!seen) continue;
      r.yaw = lerp(r.yaw, r.d > 0 ? 0 : Math.PI, 1 - Math.exp(-dt * 3)); r.ph += dt * (3 + Math.abs(r.v) * (r.beast ? 1.1 : 3)); r.m.position.set(r.x, r.y, -1.3); r.m.rotation.set(0, r.yaw, dt > 0 ? clamp((r.y - oy) / dt / (1.5 + Math.abs(r.v)), -0.35, 0.35) : 0); r.m.wag(r.ph, r.beast ? 0.75 : 0.6);
      if (p.on === 'boat' && !deep() && Math.random() < dt * (r.spot ? 9 : 4)) WORLD.burst(r.x - r.d * Math.random() * r.len * 0.4, wave(r.x, 0.6, t) + 0.04, 1.1, { n: 1, v: 0.2, up: r.beast && r.spot ? 1.1 : 0.6, g: 3, spread: r.beast && r.spot ? 1.8 : 0.7, c: r.spot ? (r.beast ? ['#ff5a5a', '#ffb3a1'] : ['#d58bff', '#ffffff']) : ['#ffffff', '#c9f2f5'], lit: r.spot ? 1.5 : 0, size: r.beast && r.spot ? 0.15 : 0.1, life: 0.9 });
      if (dive && r.f.r > 3 && Math.random() < dt * 5) WORLD.burst(r.x, r.y, -0.6, { n: 1, v: 0.2, spread: r.len * 0.8, sy: 0.5, g: -0.3, c: [TW.RARITY[r.f.r].col], lit: 1.6, size: 0.08, life: 1.2, sea: 1 });
    }
  }
  function letGo(caught) { const r = F.rov; F.rov = null; if (!r) return; r.busy = false; if (caught && r.beast) { r.out = false; r.done = 1; beastT = 160 + Math.random() * 160; return; } if (!r.beast) { r.wait = 90 + Math.random() * 60; return; } r.x = clamp(F.fx, r.lo, r.hi); r.y = F.fy; r.yaw = F.fd > 0 ? 0 : Math.PI; r.d = r.x > p.x ? 1 : -1; r.bolt = 3; r.tired = 7.5; r.spot = SPOT; }
  G.swap = () => { if (!S.rods.includes(6)) return; if (F.st !== 'none') return snd('no'); holdRod(S.hunting ? S.rod : 6); barRod(); snd('climb'); say(S.hunting ? 'Beast Hunter ready. Made for beasts, slow with everything else.' : TW.RODS[S.rod].name + ' in hand.'); G.save(); };

  // ---- zoom. 1 shows the most sea, smaller is closer ------------------------
  G.zoomBy = d => { if (G.mode !== 'play') return; S.zoom = clamp(Math.round((S.zoom + d) * 100) / 100, 0.6, 1); };
  const fingers = new Map(); let pinch = 0;
  function zoomInput(canvas) {
    canvas.addEventListener('wheel', e => { e.preventDefault(); if (!busy()) G.zoomBy(clamp(e.deltaY, -60, 60) * 0.001); }, { passive: false });
    canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); if (F.st === 'charge') { F.st = 'none'; G.hold = false; } } });
    addEventListener('pointermove', e => { if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 2 && pinch && !busy()) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); S.zoom = clamp(S.zoom * pinch / Math.max(20, d), 0.6, 1); pinch = d; } });
    const end = e => { fingers.delete(e.pointerId); pinch = 0; }; addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }

  // ---- input ---------------------------------------------------------------
  const busy = () => G.mode !== 'play' || UI.open();
  function press(k) {
    if (k === 'Escape') return UI.escape(); if (G.mode !== 'play') return;
    if (k === 'KeyB' || k === 'Tab') return UI.toggle('bag'); if (k === 'KeyJ') return UI.toggle('dex'); if (k === 'KeyQ') return UI.toggle('quests'); if (k === 'KeyC') return UI.toggle('look'); if (k === 'KeyL') return UI.toggle('level'); if (k === 'KeyI') return UI.toggle('gear'); if (k === 'KeyO') return UI.toggle('online'); if (/^Digit[1-5]$/.test(k)) return key.ShiftLeft || key.ShiftRight ? NET.say(+k[5] - 1) : busy() ? 0 : G.pick(+k[5] - 1); if (busy()) return;
    if (k === 'Minus' || k === 'NumpadSubtract') return G.zoomBy(0.08); if (k === 'Equal' || k === 'NumpadAdd') return G.zoomBy(-0.08); if (k === 'KeyX') return G.offhand(); if (k === 'KeyR') return G.swap(); if (k === 'KeyE') return use(); if (k === 'KeyF') return act(); if (k === 'Space') { if (F.st === 'bite' || F.st === 'reel' || F.st === 'show') return act(); jump(); }
  }
  function release(k) { G.hold = false; if (F.st === 'charge' && k !== 'Space') throwLine(); }
  G.touch = (k, on) => { key[k] = on; if (on) press(k); else if (k === 'KeyF') release(k); };
  G.act = act;
  function act() { // the one fishing button
    if (busy()) return; G.hold = true; AUDIO.wake(); if (S.hand && F.st === 'none') { G.hold = false; return TW.ITEMS[S.hand].kind === 'use' ? G.useItem(S.hand) : G.wear(S.hand); }
    if (F.st === 'none') {
      if (p.on === 'swim') return say('You cannot fish while swimming.'); if (p.on === 'foot' && !p.ground) return;
      if (S.bag.length >= cap()) { snd('no'); return say('Your storage is full. Sell fish at the market, or let one go from your bag (B).', 'bad'); }
      const near = p.on === 'boat' || ground(p.x + 12 * p.dir) < -1.4; if (!near) return; F.st = 'charge'; F.pow = 0; F.t = 0;
    } else if (F.st === 'wait') { if (F.t > 0.4) { if (F.c) flee(); letGo(); F.st = 'none'; snd('reel'); } }
    else if (F.st === 'bite') { F.q = TW.newReel(F.c, rod()); F.st = 'reel'; F.t = 0; snd('hook'); if (TW.fish[F.c.id].r === 5) { UI.banner('Something ancient took the hook'); snd('myth'); } shake = 0.25; WORLD.splash(F.x, 0.8); }
    else if (F.st === 'show' && F.t > 0.9) endShow();
  }
  function jump() { if (deep() && F.st === 'none') { p.on = 'swim'; p.x += p.dir * 1.4; p.y = B.y + 0.4; p.vx = p.dir * 3; p.vy = 0.5; p.off = 0; return snd('plop'); } if (p.on === 'foot' && p.ground && F.st === 'none') { p.vy = 7.2; p.ground = false; snd('jump'); } else if (p.on === 'boat' && F.st === 'none') { p.on = 'foot'; p.ground = false; p.vy = 6.2; const gap = M_LEN() / 2 + 1 - (p.x - B.x) * p.dir; p.vx = B.v * 0.3 + p.dir * Math.max(3.6, gap / 0.72); p.y += 0.3; p.off = 1.5; /* always clears the hull */ snd('jump'); } }

  // ---- things to use -------------------------------------------------------
  function findPrompt() {
    if (F.st !== 'none') return null;
    if (p.on === 'boat') return Math.abs(B.x - moor()) < 3 && !deep() ? { t: 'Step onto the dock', f: leave } : null;
    if (p.on === 'swim') { const c = chests.find(c => !c.wait && !c.open && Math.abs(c.x - p.x) < 1.7 && Math.abs(c.y - p.y) < 1.6); if (c) return { t: c.wreck ? 'Open the captain\'s chest' : c.crate ? 'Open the crate' : 'Open the chest', f: () => openChest(c) }; }
    if (B && p.on === 'swim' && Math.abs(p.x - B.x) < M_LEN() / 2 + 1.3 && (B.dep > 1 ? Math.abs(p.y - B.y) < 2.8 : p.y > -2.6)) return { t: 'Climb aboard', f: board };
    if (p.on === 'swim') return p.x < DOCK.x1 + 2 && p.x > DOCK.x0 + 4 && p.y > -2.6 ? { t: 'Climb onto the dock', f: () => { p.on = 'foot'; p.x = Math.min(p.x, DOCK.x1 - 0.5); p.y = DOCK.y; p.vy = 0; snd('climb'); } } : null;
    if (B && p.x > DOCK.x1 - 3 && p.y > 0.5) return B.x - DOCK.x1 < 9 ? { t: 'Board the ' + B.d.name, f: board } : null;
    let best = null, bd = 1.75; for (const s of SPOTS) { const d = Math.abs(s.x + (s.npc && !s.quest ? 0.6 : 0) - p.x); if (d < bd) { bd = d; best = s; } }
    if (!best) return null; if (best.quest) return { t: 'Talk to ' + TW.NPCS[best.id].name, f: () => UI.talk(best.id) };
    return { t: best.label, f: () => UI.show(best.id) };
  }
  function use() { if (F.st === 'show') return act(); const q = findPrompt(); if (q) q.f(); } G.use = use;
  function board() { p.on = 'boat'; S.hand = null; if (B.d.sub) tip('sub', 'W and S take the submarine up and down. You can fish from it at any depth.'); p.vx = p.vy = 0; p.air = airMax(); snd('climb'); tip('sail', 'A and D sail the boat. Hold the mouse button to cast. Space dives in.'); }
  function leave() { p.on = 'foot'; p.x = DOCK.x1 - 0.7; p.y = DOCK.y; p.vy = 0; p.dir = -1; snd('climb'); G.save(); }
  function tip(id, text) { if (!S.tips[id]) { S.tips[id] = 1; UI.hint(text); } } G.tip = tip;
  G.home = (msg) => { UI.fade(() => { if (F.rov) { F.rov.busy = false; F.rov = null; } if (F.c) F.c = null; gone = null; UI.caught(null); F.st = 'none'; p.lon = null; p.gx = p.gy = 0; p.on = 'foot'; p.x = 20; p.y = DOCK.y; p.vx = p.vy = 0; p.air = airMax(); if (B) { B.x = moor(); B.v = 0; B.dep = 0; } p.under = false; cam.x = 20; cam.y = 3; if (msg) say(msg); G.save(); }); };
  G.rest = h => NET.on() ? say('Time is shared while you play online, so you cannot skip ahead.', 'bad') : UI.fade(() => { const next = h <= S.hour; S.hour = h; if (next) newDay(); G.evt = G.sea = null; say(h < 12 ? 'You wake up to the sunrise.' : 'You nap until nightfall.'); G.save(); });

  // ---- time and events -----------------------------------------------------
  function newDay() { S.day++; S.board = TW.boardFor(S.maxB); S.stock = TW.stockFor(S.maxB, S.gear); S.plan = []; S.seaAt = S.maxB > 1 && Math.random() < 0.8 ? 6.5 + Math.random() * 14 : null; const a = Math.random(), b = Math.random(); // one event by day and one by night, at most
    if (S.day === 2 || (S.day > 3 && a < 0.3)) S.plan.push({ id: 'storm', at: 9 + Math.random() * 5 }); else if (S.day === 3 || a < 0.55) S.plan.push({ id: 'fog', at: 6.1 + Math.random() * 1.2 });
    if (S.day === 3 || (S.day > 3 && b < 0.25)) S.plan.push({ id: 'red', at: 20.6 }); else if (S.day > 3 && b < 0.5) S.plan.push({ id: 'stars', at: 20.6 }); say('Day ' + S.day + '. New orders are on the board.'); }
  function startEvent(id) { G.evt = { id, left: TW.EVENTS[id].hours }; UI.event(id); snd({ storm: 'thunder', fog: 'fog', red: 'red' }[id] || 'stars'); } G.startEvent = startEvent;
  function startSea(id) { G.sea = { id, left: TW.SEA_EVENTS[id].hours }; UI.event(id); snd({ volcano: 'rumble' }[id] || id); if (id === 'volcano') shake = 0.8; } G.startSea = startSea;
  // what a sea event looks like around you
  let rumbleT = 6;
  function seaShow(dt, t) {
    const id = G.mode === 'play' && G.sea ? G.sea.id : '', here = id && TW.SEA_EVENTS[id].b === TW.biomeAt(Math.max(0, cam.x)), k = 1 - Math.exp(-dt * 0.8); for (const [f, e] of [['heat', 'volcano'], ['white', 'whiteout'], ['bloom', 'bloom']]) { WORLD[f] = lerp(WORLD[f], here && id === e ? 1 : 0, k); if (WORLD[f] < 0.002) WORLD[f] = 0; }
    if (!here) return; const hw = WORLD.halfW() * cam.zoom, rx = () => cam.x + (Math.random() * 2 - 1) * hw;
    if (id === 'volcano') {
      if (Math.random() < dt * 16) WORLD.burst(rx(), 3 + Math.random() * 6, -1, { n: 1, v: 0.5, g: 0.5, up: -0.3, vx: -0.6, c: ['#ff8a3c', '#ffd24f', '#ff5a1c'], lit: 2, size: 0.09, life: 3 });
      for (const [x, s] of WORLD.VOLC) if (Math.abs(x - cam.x) < hw + 4 && Math.random() < dt * 26) WORLD.burst(x, 6.2 * s, -6, { n: 1, v: 1.4, up: 3 + Math.random() * 4, g: 5, spread: s, c: ['#ff5a1c', '#ffb13d', '#ffe95c'], lit: 2.2, size: 0.2, life: 1.9 });
      if (Math.random() < dt * 0.5) { const x = rx(); WORLD.burst(x, 9, 0.4, { n: 1, v: 0.1, up: -4, g: 9, c: ['#ff7a2c'], lit: 2.4, size: 0.34, life: 1.1 }); setTimeout(() => WORLD.splash(x, 1.1), 900); }
      if ((rumbleT -= dt) < 0) { rumbleT = 14 + Math.random() * 12; shake = Math.max(shake, 0.4); snd('rumble'); }
    } else if (id === 'bloom') { if (Math.random() < dt * 14) WORLD.burst(rx(), -Math.random() * 7, 0.2, { n: 1, v: 0.25, g: -0.25, c: ['#b6f25a', '#7fe08a', '#fff27a'], lit: 1.7, size: 0.1, life: 4 }); }
    else if (Math.random() < dt * 20) WORLD.burst(cam.x + hw * (0.2 + Math.random()), Math.random() * 8, 0.6, { n: 1, v: 0.4, vx: -11, g: 0.6, c: ['#ffffff', '#dff2ff'], lit: 1, size: 0.1, life: 2.4 });
  }
  function clock(dt) {
    if (G.creative) { S.coins = 1e9; for (const i in S.items) S.items[i] = 99; } const dh = G.creative && S.frozen ? 0 : dt * 24 / DAYSEC; S.time += dt; S.hour += dh; if (S.hour >= 24) { S.hour -= 24; } if (S.hour >= 5.2 && S.hour - dh < 5.2) newDay();
    NET.sky(); if (!G.evt) { const e = !NET.following() && S.plan.find(e => S.hour > e.at && S.hour < e.at + 2); if (e) { S.plan = S.plan.filter(o => o !== e); startEvent(e.id); } }
    else if ((G.evt.left -= dh) <= 0) { say(TW.EVENTS[G.evt.id].name + ' has passed.'); G.evt = null; }
    if (!G.sea) { if (S.seaAt && S.hour >= S.seaAt && !NET.following()) { const at = TW.biomeAt(p.x), b = at > 1 && Math.random() < 0.8 ? at : 2 + Math.floor(Math.random() * Math.max(1, S.maxB - 1)); S.seaAt = null; startSea(Object.keys(TW.SEA_EVENTS).find(k => TW.SEA_EVENTS[k].b === b)); } } else if ((G.sea.left -= dh) <= 0) { say(TW.SEA_EVENTS[G.sea.id].name + ' has passed.'); G.sea = null; } S.sea = G.sea;
    S.evt = G.evt; WORLD.hour = S.hour; const k = 1 - Math.exp(-dt * 0.7); WORLD.storm = lerp(WORLD.storm, G.evt && G.evt.id === 'storm' ? 1 : 0, k); WORLD.stars = lerp(WORLD.stars, G.evt && G.evt.id === 'stars' ? 1 : 0, k); for (const id of ['fog', 'red']) WORLD[id] = lerp(WORLD[id], G.evt && G.evt.id === id ? 1 : id === 'fog' ? WORLD.white * 0.65 : 0, k); if (WORLD.storm < 0.002) WORLD.storm = 0;
    WORLD.flash = Math.max(0, WORLD.flash - dt * 2.6); if (WORLD.storm > 0.7 && Math.random() < dt * 0.11) { WORLD.flash = 0.85; setTimeout(() => snd('thunder'), 500); }
    S.hatch.forEach((h, i) => { if (h && !h.told && S.time >= h.at) { h.told = 1; say('An egg has hatched at the Hatchery!', 'good'); snd('egg'); } });
  }

  // ---- walking, swimming, sailing ------------------------------------------
  const left = () => key.KeyA || key.ArrowLeft, right = () => key.KeyD || key.ArrowRight, up = () => key.KeyW || key.ArrowUp, down = () => key.KeyS || key.ArrowDown;
  function floorAt(x, y) { const g = ground(x); return x > DOCK.x0 && x < DOCK.x1 && y > DOCK.y - 0.45 ? Math.max(g, DOCK.y) : g; }
  function move(dt) {
    const lock = busy() || F.st !== 'none', ax = lock ? 0 : (right() ? 1 : 0) - (left() ? 1 : 0), t = WORLD.t || 0;
    if (ax) p.dir = ax; p.off = Math.max(0, (p.off || 0) - dt);
    if (B && B.d.sub && !B.dep) B.dep = 0;
    if (B) { // the boat always rides the waves
      const d = B.d, want = p.on === 'boat' ? ax * d.speed : 0; B.v += clamp(want - B.v, -d.speed * (ax ? 0.9 : 0.75) * dt, d.speed * (ax ? 0.9 : 0.75) * dt); if (ax) B.dir = ax; B.x += B.v * dt;
      const lim = TW.BIOMES[d.biome].x1 - 4, lo = moor(); if (B.x > lim) { B.x = lim; B.v = Math.min(0, B.v); if (p.on === 'boat' && ax > 0 && now() > (B.told || 0)) { B.told = now() + 5; say(d.biome < 4 ? `The sea past here is too rough for the ${d.name}. A bigger boat could make it.` : 'Only fog past here. For now.'); } } if (B.x < lo) { B.x = lo; B.v = Math.max(0, B.v); }
      B.yaw = lerp(B.yaw, B.dir > 0 ? 0 : Math.PI, 1 - Math.exp(-dt * 4)); const L = B.info.len * 0.36, a = wave(B.x - L, 0, t), b = wave(B.x + L, 0, t); B.y = (a + b) / 2 + (S.boat ? 0.1 : 0.06); if (d.sub) { const ay = lock || p.on !== 'boat' ? 0 : (down() ? 1 : 0) - (up() ? 1 : 0), L2 = B.info.len / 2, fl = Math.max(ground(B.x), ground(B.x - L2), ground(B.x + L2), ground(B.x + B.v * 0.6)); B.dv = lerp(B.dv || 0, ay * 3.2, 1 - Math.exp(-dt * 2.5)); const was = B.dep; B.dep = clamp(B.dep + B.dv * dt, 0, Math.max(0, Math.min(d.sub, -fl - 1.7))); if (was > 0.4 && B.dep <= 0.4) WORLD.splash(B.x, 1.2); B.y = lerp(B.y, 0, clamp(B.dep / 2)) - B.dep; if (p.on === 'boat') { p.under = B.dep > 2; if (B.dep > 1 && Math.random() < dt * (2 + Math.abs(B.v))) WORLD.burst(B.x - B.dir * 2.4, B.y, 0.4, { n: 1, v: 0.2, up: 0.5, g: -1.6, c: ['#d7f6ff'], size: 0.13, life: 2.5, sea: 1 }); } } B.tilt = Math.atan2(b - a, L * 2) + B.v / d.speed * 0.05 + Math.sin(t * 1.3) * 0.012;
      boatM.position.set(B.x, B.y, 0); boatM.rotation.set(0, 0, 0); boatM.rotation.order = 'ZYX'; boatM.rotation.z = B.tilt; boatM.rotation.y = B.yaw;
      if (boatM.oars) { const row = p.on === 'boat' && Math.abs(B.v) > 0.5; p.row = (p.row || 0) + (row ? dt * 5.5 : 0); boatM.oars.forEach((o, i) => { o.rotation.y = Math.sin(p.row) * 0.5 * (i ? -1 : 1); o.rotation.x = (i ? 1 : -1) * Math.cos(p.row) * 0.22; }); }
      const sp = Math.abs(B.v); if (!(B.dep > 0.6) && sp > 1.5 && Math.random() < dt * sp * 2.2) { const s = Math.sign(B.v); WORLD.burst(B.x + s * B.info.len * 0.45, B.y, 0.9, { n: 2, v: 0.8, up: 1 + sp * 0.06, vx: -s * 1.2, c: ['#ffffff', '#bfeef0'], size: 0.12, life: 0.6 }); WORLD.burst(B.x - s * B.info.len * 0.5, B.y, 0.8, { n: 1, v: 0.5, up: 0.6, vx: -s * 2, c: ['#ffffff', '#d7f6f6'], size: 0.14, life: 0.8 }); }
      if (B.info.smoke && p.on === 'boat' && Math.random() < dt * (3 + sp * 0.6)) WORLD.burst(B.x + B.info.smoke[0] * Math.cos(B.yaw), B.y + 2.8, -0.4, { n: 1, v: 0.2, up: 0.7, vx: -B.v * 0.15, g: -0.5, c: ['#d8d4da', '#b9b4be'], size: 0.24, life: 1.6 });
      const bi = TW.biomeAt(B.x); if (p.on === 'boat' && bi !== G.biome) enter(bi);
    }
    if (p.on === 'boat') { p.x = B.x + B.info.stand * Math.cos(B.yaw); p.y = B.y + B.info.deck; p.vx = B.v; p.air = airMax(); return; }
    const surf = wave(p.x, 0, t), gr = ground(p.x);
    if (B && p.on === 'foot' && p.x < DOCK.x1 && B.x - moor() > 24 && Math.abs(B.x - cam.x) > WORLD.halfW() * cam.zoom + 8) { B.x = moor(); B.v = 0; say('Bo towed your boat back to the dock.'); } // so nobody is stranded on the island
    if (p.on === 'swim') {
      const ay = lock ? 0 : (up() || key.Space ? 1 : 0) - (down() ? 1 : 0), top = surf - 1.28, atTop = p.y > top - 0.12;
      p.vx = lerp(p.vx, ax * 4.6 * swimK(), 1 - Math.exp(-dt * 4)); let vy = ay * 4.4 * swimK(); if (!ay) vy = 0.55; p.vy = lerp(p.vy, vy, 1 - Math.exp(-dt * 4)); const ox = p.x; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y > top) { if (p.vy > 2.5 && key.Space) WORLD.splash(p.x, 0.4); p.y = top; p.vy = Math.min(0, p.vy); } const g = ground(p.x); if (p.y < g) { p.y = g; p.vy = Math.max(0, p.vy); }
      p.under = p.y < surf - 1.9; p.air = p.under ? p.air - dt : Math.min(airMax(), p.air + dt * 12); if (p.under && Math.random() < dt * 2.5) WORLD.burst(p.x + p.dir * 0.8, p.y + 1, 0.4, { n: 1, v: 0.1, up: 0.8, g: -1.5, c: ['#d7f6ff'], size: 0.1, life: 2.5, sea: 1 });
      if (G.creative) p.air = airMax(); if (p.air <= 0) { p.air = airMax(); return G.home('You ran out of air. Captain Bo fished you out.'); }
      if (g > -1.15) { p.on = 'foot'; p.y = Math.max(p.y, g); p.vy = 0; }
      const lim = Math.max(60, B ? B.x + 45 : 60); if (p.x > lim && p.vx > 0) { p.x = Math.max(lim, ox); p.vx = 0; if (now() > (p.told || 0)) { p.told = now() + 5; say('The current is too strong to swim further.'); } } // never moves you, only stops you
      for (const e of eggs) if (!e.wait && Math.abs(e.x - p.x) < 1.1 && Math.abs(e.y + 0.3 - p.y - 0.5) < 1.3) { if (S.eggs.length >= 4) { if (now() > (p.told || 0)) { p.told = now() + 4; say('You can only carry four clutches of eggs.'); } continue; } S.eggs.push(e.b); e.wait = 170 + Math.random() * 130; e.m.visible = false; snd('egg'); WORLD.burst(e.x, e.y + 0.4, 0.4, { n: 14, v: 1.2, g: -0.6, c: TW.BIOMES[e.b].egg, lit: 1.3, life: 1.2 }); say(`You found ${TW.BIOMES[e.b].name} eggs! Take them to Nell at the Hatchery.`, 'good'); quest('eggs'); gain(15 + e.b * 8); G.save(); }
      return;
    }
    const wet = gr < -0.2 && p.y < surf - 0.3, sp = (wet ? 3 : 5.6) * (key.ShiftLeft ? 1.35 : 1);
    p.vx = p.off ? p.vx : p.ground || ax ? lerp(p.vx, ax * sp, 1 - Math.exp(-dt * (p.ground ? 14 : 5))) : p.vx; p.x = Math.max(-78.2, p.x + p.vx * dt); if (p.ground && p.y > DOCK.y - 0.1 && p.x > DOCK.x1 - 0.35 && p.x < DOCK.x1 + 1) { p.x = DOCK.x1 - 0.35; p.vx = 0; tip('edge', B ? 'Press E to board your boat, or jump to swim.' : 'Hold the mouse button to cast from here. Jump if you want to swim.'); } p.vy -= 19 * dt; const oy = p.y; p.y += p.vy * dt;
    const fl = floorAt(p.x, Math.max(oy, p.y)); if (p.y <= fl || (p.ground && p.y - fl < 0.35 && p.vy <= 0)) { if (!p.ground && p.vy < -5) { snd('step'); WORLD.burst(p.x, fl + 0.05, 0.3, { n: 5, v: 1, c: ['#d9c9a0', '#c0b088'], size: 0.08, life: 0.4 }); } p.y = fl; p.vy = 0; p.ground = true; } else p.ground = false;
    if (B && !p.off && p.vy <= 0 && Math.abs(p.x - B.x) < M_LEN() * 0.42 && p.y < B.y + 0.5 && p.y > B.y - 0.8 && !p.ground) return board();
    if (gr < -1.35 && p.y < surf - 1.1) { p.on = 'swim'; p.off = 0; p.vx = clamp(p.vx, -5, 5); WORLD.splash(p.x, 1.6); snd('splash'); p.vy *= 0.4; tip('swim', 'W and S swim up and down. Watch your air, and look for glowing eggs on the sea floor.'); }
  }
  function enter(bi) { const first = G.biome === undefined; G.biome = bi; if (!first || bi) UI.banner(TW.BIOMES[bi].name); if (bi > S.maxB) { S.maxB = bi; if (bi > 1) S.seaAt = Math.min(22, S.hour + 1); } if (bi === 1) tip('crate', 'Pale glints on the water mean a crate below. Dive with Space and press E to open it.'); if (bi > 1) tip('chest', 'Gold glints on the water mean treasure below. Dive with Space and press E to open it.'); }

  // ---- fishing -------------------------------------------------------------
  let shake = 0;
  function tipPos() { rodM.updateMatrixWorld(true); return rodM.tip.getWorldPosition(tmp).clone(); }
  function throwLine() { const hunt = rodI() === 6; F.hunt = hunt; F.perfect = F.pow > 0.86 && F.pow < 0.985; const a = tipPos(); if (!hunt) { const b = TW.biomeAt(p.x + p.dir * 8), top = TW.topFor(rodI(), b); if (top < 5) tip('top' + S.rod + '-' + b, `The ${TW.RODS[S.rod].name} lands nothing above ${TW.RARITY[top].name} here. Ravi sells better rods.`); } F.st = 'fly'; F.t = 0; F.from = a; F.x = p.x + p.dir * (3 + F.pow * (hunt ? 19 : 9)); F.z = 1.2; F.deep = deep(); F.y0 = B ? B.y + 1 : 0; F.dur = (0.5 + F.pow * 0.35) * (hunt ? 0.75 : 1); if (hunt) shake = 0.3; snd(hunt ? 'grapple' : 'cast'); if (F.perfect) { UI.pop('Perfect cast', p.x, p.y + 2.6); } }
  const surfY = () => (F.deep ? F.y0 : wave(F.x, F.z, WORLD.t || 0));
  const depthAt = x => Math.max(1, -ground(x));
  function fish(dt) {
    F.t += dt; const t = WORLD.t || 0, d = rod();
    if (p.on === 'boat' && F.st !== 'none' && F.st !== 'charge' && F.st !== 'show') { B.v = 0; }
    if (F.st === 'charge') { F.pow = 0.5 - 0.5 * Math.cos(F.t * 2.6); return; }
    if (F.st === 'fly') {
      const k = Math.min(1, F.t / F.dur), y = surfY(); F.bx = lerp(F.from.x, F.x, k); F.by = lerp(F.from.y, y, k) + Math.sin(k * Math.PI) * 1.8; F.hx = F.bx; F.hy = F.by - 0.2;
      if (k >= 1) { if (F.deep) { while (Math.abs(F.x - p.x) > 3 && ground(F.x) > F.y0 - 2) F.x -= p.dir * 0.5; F.y0 = Math.max(F.y0, ground(F.x) + 1.4); } if (ground(F.x) > (F.deep ? F.y0 - 1 : -1.3)) { F.st = 'none'; snd('no'); return say('That landed on the shore. Cast towards the water.'); } if (d.hunt && p.on === 'boat' && strike()) return; F.st = 'wait'; F.t = 0; F.hy = F.deep ? F.y0 - 0.3 : -0.3; F.max = Math.min(d.line + (F.deep ? B.dep : 0), depthAt(F.x) - 0.5); F.min = F.deep ? 0.5 - F.y0 : 0.6; F.max = Math.max(F.max, F.min); F.want = F.deep ? Math.min(F.max, F.min + 1.5) : Math.min(F.max, depthAt(F.x) * 0.5); F.bite = TW.biteTime(d, env(), F.perfect); F.c = null; if (!F.deep) WORLD.splash(F.x, 0.5); snd('plop'); tip('wait', 'W and S move your hook. Rarer fish often live deeper. Click when you see the !'); }
      return;
    }
    const wy = surfY();
    if (F.st === 'wait') {
      const v = busy() ? 0 : (down() ? 1 : 0) - (up() ? 1 : 0); F.want = clamp(F.want + v * 5 * dt, F.min, F.max); const dy = -F.want - F.hy; F.hy += clamp(dy, -5.5 * dt, 4.5 * dt); F.hx = F.x + Math.sin(t * 0.8) * 0.12; F.bx = F.x; F.by = wy;
      if (!F.c) { if (Math.abs(dy) < 1.5) F.bite -= dt; if (F.bite <= 0.9) { const bi = TW.biomeAt(F.x), rv = closeRover(F.x, 16); if (rv && !rv.beast && rv.f.r <= TW.topFor(rodI(), bi) && Math.random() < (rv.spot ? 0.5 : 0.25) * (rv.f.r > 3 ? 0.5 : 1)) { F.rov = rv; rv.busy = true; } F.c = F.rov ? { ...F.rov.c, mut: F.rov.c.mut || (Math.random() < G.stat('tiger') ? 'tiger' : '') } : G.creative && G.force ? { ...TW.makeFish(TW.fish[G.force.id], bi, env()), mut: G.force.mut } : TW.rollFish(bi, hookEnv(), clamp(-F.hy / depthAt(F.x)), d.luck * (F.perfect ? 1.1 : 1) * (G.setDone(bi) ? 1 + TW.SETLUCK : 1) * (rv ? 1.35 : 1), TW.topFor(rodI(), bi)); if (!F.c) { F.bite = 3; return; } const f = TW.fish[F.c.id]; hero.setFish(f, F.c.mut); F.len = M.fishLen(f, F.c.ratio); comeIn(f); } }
      else { // the fish comes to look at the bait
        F.ap = Math.min(1, F.ap + dt / F.trip); const k = 1 - Math.pow(1 - F.ap, 1.6), ex = F.hx + F.side * (F.len / 2 + 0.1); F.fx = lerp(F.ax, ex, k); F.fy = Math.max(lerp(F.ay, F.hy, smooth(0.25, 1, k)) + Math.sin(t * 2) * 0.08 * k, Math.min(F.hy, ground(F.fx) + 0.3 + F.len * 0.2)); F.fz = lerp(F.az, 0.4, smooth(0.3, 1, k)); F.grow = lerp(F.l0, F.len, k); F.fd = -F.side; if (F.ap >= 1) { F.st = 'bite'; F.t = 0; snd('bite'); UI.pop('!', F.x, F.deep ? F.y0 + 1 : 1.6, 'bite'); }
      }
    } else if (F.st === 'bite') {
      F.by = wy - 0.22 - Math.abs(Math.sin(F.t * 16)) * 0.14; F.bx = F.x; F.fx = F.hx + F.side * (F.len / 2 + Math.sin(F.t * 20) * 0.05); F.hy += Math.sin(F.t * 20) * 0.01; if (!F.deep && Math.random() < dt * 14) WORLD.splash(F.x, 0.2);
      if (F.t > 1.5) { F.st = 'wait'; F.t = 0; flee(); letGo(); F.bite = TW.biteTime(d, env(), false); say('It got away. Click as soon as the ! shows.'); }
    } else if (F.st === 'reel') {
      const q = F.q; TW.stepReel(q, (G.hold || key.Space || key.KeyF) && !UI.open(), dt); const big = q.rounds > 1; if (big) { // a hooked beast tows the boat behind it
        if (q.round === 1 && F.t < dt * 1.5) F.tow = p.dir; if ((B.x > TW.BIOMES[B.d.biome].x1 - 12 && F.tow > 0) || (B.x < moor() + 14 && F.tow < 0)) F.tow = -F.tow; const pull = (q.inside ? 2.6 : 6) * (1 + q.round * 0.2); p.tv = lerp(p.tv || 0, F.tow * pull, 1 - Math.exp(-dt * 1.6)); B.v = p.tv; B.dir = p.dir = F.tow; F.x += B.v * dt; }
      if (q.ev) reelEvent(q); const k = smooth(0, 1, big ? (q.round - 1 + q.prog) / 3 : q.prog); const tx = p.x + p.dir * (big ? 5 : 2.6); const ox = lerp(F.x, tx, k * 0.75) + (q.fish - 0.5) * (big ? 6 : 3.4), oy = lerp(F.hy0 === undefined ? (F.hy0 = F.hy) : F.hy0, F.deep ? B.y + 0.2 : -0.75, k) + Math.sin(F.t * 3) * 0.2; const vx = ox - (F.fx || ox);
      const ease = big ? lerp(1.1, 6, smooth(0.2, 2.2, F.t)) : 6; F.fz = big ? lerp(F.fz, 0.2, 1 - Math.exp(-dt * 2)) : 0.4; F.grow = F.len; if (Math.abs(vx) > 0.07) F.fd = Math.sign(vx); F.fx = lerp(F.fx, ox, 1 - Math.exp(-dt * ease)); F.fy = Math.max(lerp(F.fy, oy, 1 - Math.exp(-dt * ease)), Math.min(-0.6, ground(F.fx) + 0.25 + F.len * 0.2)); F.hx = F.fx + F.fd * F.len * 0.45; F.hy = F.fy; F.bx = F.x; F.by = wy - 0.15; if (q.inside) { if (Math.random() < dt * 16) snd('tick'); } if (!F.deep && q.prog > 0.7 && Math.random() < dt * 9) WORLD.splash(F.fx, 0.5); if (Math.random() < dt * 3) WORLD.burst(F.fx, F.fy, 0.3, { n: 1, up: 0.6, v: 0.2, g: -1.2, c: ['#d7f6ff'], size: 0.1, life: 2, sea: 1 });
      if (q.done < 0) { F.st = 'none'; F.hy0 = undefined; if (F.rov && F.rov.beast) { const n = TW.fish[F.c.id].name; F.c = null; letGo(); hero.visible = false; say(`The ${n} broke loose! It is still close, go after it.`, 'bad'); } else { flee(); letGo(); say('The fish shook the hook.', 'bad'); } snd('snap'); } else if (q.done > 0) land();
    } else if (F.st === 'show') { if (F.t > 5 || (F.t > 1 && (left() || right()))) endShow(); }
  }
  function strike() { // the grapple hits the water: is there a beast under it?
    const r = rovers.filter(r => live(r) && r.beast && Math.abs(r.x - F.x) < (F.hunt ? 7 : 4) + r.len / 2).sort((a, b) => Math.abs(a.x - F.x) - Math.abs(b.x - F.x))[0];
    if (!r) { if (rovers.some(r => live(r) && r.beast && r.spot && Math.abs(r.x - F.x) < 30)) say('Close! Aim right at the red splashes.'); return false; } if (!F.deep) WORLD.splash(F.x, 1.6); snd('splash');
    r.busy = true; F.rov = r; F.c = r.c; gone = null; hero.setFish(r.f, r.c.mut); F.len = F.grow = r.len; F.fx = r.x; F.fy = r.y; F.fz = -1.3; F.fd = r.d; p.fy = r.yaw; F.hx = r.x; F.hy = r.y; F.hy0 = r.y; hero.visible = true; p.tv = 0; F.q = TW.newReel(F.c, rod()); F.st = 'reel'; F.t = 0; snd('hook'); snd('roar'); shake = 0.5; WORLD.splash(r.x, 2.4); UI.banner(r.f.name + ' hooked', 'Tire it out three times to land it.'); return true;
  }
  function reelEvent(q) {
    const e = q.ev; snd({ round: 'roar' }[e] || e); if (e === 'pearl') UI.reelPop('+7%', 'pearl'); if (e === 'dash') { shake = Math.max(shake, 0.1); WORLD.splash(F.fx, 0.9); } if (e === 'round') { shake = 0.45; F.tow = -F.tow; WORLD.splash(F.fx, 2); UI.reelPop(q.round === 3 ? 'Last round!' : 'It is tiring!', 'round'); }
  }
  function comeIn(f) {
    if (F.rov) { const r = F.rov; gone = null; F.ap = 0; F.ax = r.x; F.ay = r.y; F.az = -1.3; F.l0 = F.len; F.side = r.x > F.hx ? 1 : -1; p.fy = r.yaw; F.trip = clamp(Math.abs(F.ax - F.hx) / 6, 0.9, 4.2); F.fx = F.ax; F.fy = F.ay; F.fz = F.az; F.grow = F.l0; hero.visible = true; return; }
    gone = null; F.ap = 0; const hw = WORLD.halfW() * cam.zoom, seen = shoals.filter(s => s.f === f).flatMap(s => s.mates.map(m => ({ s, m }))).filter(o => Math.abs(o.m.x - cam.x) < hw + 2 && Math.abs(o.m.x - F.hx) > F.len).sort((a, b) => Math.abs(a.m.x - F.hx) - Math.abs(b.m.x - F.hx))[0];
    if (seen) { const m = seen.m; F.ax = m.x; F.ay = m.y; F.az = m.m.position.z; F.l0 = m.len; F.side = m.x > F.hx ? 1 : -1; p.fy = m.yaw; m.live = false; m.m.visible = false; seen.s.mates = seen.s.mates.filter(o => o !== m); if (!seen.s.mates.length) shoals.splice(shoals.indexOf(seen.s), 1); else if (!m.back) { const d = Math.min(...seen.s.mates.map(o => o.back)); for (const o of seen.s.mates) o.back -= d; const a = seen.s.mates.find(o => !o.back); seen.s.x = a.x; seen.s.y = a.y; } }
    else { // from past the edge of the view, on the side with open water
      const edge = s => cam.x + s * (hw + F.len + 1.5), high = s => { let g = -99; for (let i = 0; i <= 8; i++) g = Math.max(g, ground(lerp(F.hx, edge(s), i / 8))); return g; }, a = high(1), b = high(-1); F.side = b > -2.2 ? 1 : a > -2.2 ? -1 : Math.random() > 0.5 ? 1 : -1; F.ax = edge(F.side); F.ay = clamp(F.hy - 0.8, ground(F.ax) + 0.4 + F.len * 0.25, -0.7); F.az = 0.4; F.l0 = F.len; p.fy = F.side > 0 ? Math.PI : 0;
    }
    F.trip = clamp(Math.abs(F.ax - F.hx) / 6, 0.9, 4.2); F.fx = F.ax; F.fy = F.ay; F.fz = F.az; F.grow = F.l0; hero.visible = true;
  }
  let gone = null; function flee() { gone = { x: F.fx, y: F.fy, z: F.fz === undefined ? 0.4 : F.fz, d: F.side || 1, t: 0 }; F.c = null; F.hy0 = undefined; }
  function land() {
    const c = F.c, f = TW.fish[c.id]; letGo(true); if (F.q.perfect) c.perfect = 1; F.hy0 = undefined; F.st = 'show'; F.t = 0; F.sx = F.fx; F.sy = F.fy; WORLD.splash(F.fx, 1.2 + F.len * 0.4); snd('splash'); snd(f.r === 5 ? 'myth' : f.r >= 3 || c.mut ? 'big' : 'catch');
    const e = S.dex[c.id], isNew = !e, was = e ? e.best : 0; S.dex[c.id] = { n: (e ? e.n : 0) + 1, best: Math.max(was, c.kg), m: [...new Set([...(e ? e.m : []), ...(c.mut ? [c.mut] : [])])] }; S.bag.push(c); S.caught++; F.info = { isNew, record: !isNew && c.kg > was, xp: TW.xpFor(c, isNew) }; gain(F.info.xp); F.info.xp = Math.round(F.info.xp * xpK());
    UI.caught(c, F.info); if (f.beast) { snd('roar'); shake = 0.5; } if (f.id === 'blazing' && isNew) setTimeout(() => UI.banner('Hellfire Rod unlocked', 'Ravi can forge it for you at the Tackle shop.'), 2600); quest('catch', c); G.save(); if (S.bag.length === cap()) setTimeout(() => say('Your storage is full. Time to visit the market.'), 1500); if (S.caught === 1) tip('sell', 'Sela buys fish at the market, left along the island.');
  }
  function endShow() { F.st = 'none'; F.c = null; hero.visible = false; UI.caught(null); }

  // ---- quests --------------------------------------------------------------
  const qs = id => S.quests[id] || (S.quests[id] = { i: 0, n: 0, on: 0 });
  G.quest = id => { const q = qs(id), d = TW.NPCS[id].quests[q.i]; if (!d) return null; let have = 0, need = 1; if (d.give) { need = d.give.n; have = S.bag.filter(c => !c.keep && (!d.give.id || c.id === d.give.id)).length; } else if (d.catch) { need = d.n; have = q.n; } else if (d.species) { need = d.species; have = Object.keys(S.dex).length; } else if (d.eggs) { need = d.eggs; have = q.n; } return { d, q, have: Math.min(have, need), need, ready: q.on && have >= need }; };
  G.locked = id => { const q = qs(id), lv = TW.NPCS[id].lv || 1; return !q.on && !q.i && G.level().l < lv ? lv : 0; }; // a person with a prize waits until you are good enough
  G.accept = id => { if (G.locked(id)) return snd('no'); qs(id).on = 1; snd('click'); G.save(); };
  function quest(kind, c) { for (const id in TW.NPCS) { const q = G.quest(id); if (!q || !q.q.on) continue; const was = q.ready; if (kind === 'catch' && q.d.catch && TW.matches(c, q.d.catch, env())) q.q.n++; if (kind === 'eggs' && q.d.eggs) q.q.n++; if (!was && G.quest(id).ready) { if (!q.d.give) { say(`Quest ready: return to ${TW.NPCS[id].name}.`, 'good'); snd('quest'); } } } }
  function give(id, n) { const list = S.bag.filter(c => !c.keep && (!id || c.id === id)).sort((a, b) => TW.valueOf(a) - TW.valueOf(b)).slice(0, n); S.bag = S.bag.filter(c => !list.includes(c)); }
  G.finish = id => { const q = G.quest(id); if (!q || !q.ready) return; if (q.d.give) give(q.d.give.id, q.d.give.n); pay(q.d.pay); if (q.d.item) { if (!S.gear.includes(q.d.item)) S.gear.push(q.d.item); snd('big'); UI.loot([{ id: q.d.item, isNew: true }], 0, 0, TW.NPCS[id].name); tip('items', 'Press I to see your items. You can wear three pieces of gear at once.'); } gain(40 + q.q.i * 35); q.q.i++; q.q.n = 0; q.q.on = 0; snd('quest'); G.save(); };
  G.order = i => { const o = S.board[i]; if (!o || o.done || S.bag.filter(c => !c.keep && c.id === o.id).length < o.n) return; give(o.id, o.n); o.done = true; pay(o.pay); gain(25 + TW.fish[o.id].b * 12); G.save(); };
  function pay(n) { S.coins += n; S.earned += n; snd('coin'); UI.coins(n); }

  // ---- shops ---------------------------------------------------------------
  G.sell = list => { const set = list.filter(c => !c.keep); if (!set.length) return; const n = set.reduce((a, c) => a + G.value(c), 0); S.bag = S.bag.filter(c => !set.includes(c)); pay(n); G.save(); return n; };
  G.buy = (kind, i) => {
    const it = { rod: TW.RODS, boat: TW.BOATS, store: TW.STORAGE }[kind][i]; if (S.coins < it.cost || G.level().l < it.lv || (it.need && !S.dex[it.need])) { snd('no'); return false; } S.coins -= it.cost; snd('buy');
    if (kind === 'rod') { S.rods.push(i); holdRod(i); barRod(); if (it.hunt) say('This rod can hold a beast. Cast it from a boat, right at the red splashes.', 'good'); } if (kind === 'store') S.store = i; if (kind === 'boat') { S.boats.push(i); S.boat = i; setBoat(); say(`The ${it.name} is tied up at the end of the dock.`, 'good'); } G.save(); return true;
  };
  G.equip = (kind, i) => { if (kind === 'rod') { holdRod(i); barRod(); } else { S.boat = i; setBoat(); } snd('click'); G.save(); };
  G.incubate = i => { if (S.hatch[i] || !S.eggs.length) return; const b = S.eggs.shift(); S.hatch[i] = { b, at: S.time + TW.BIOMES[b].hatch }; snd('egg'); G.save(); };
  G.collect = i => { const h = S.hatch[i]; if (!h || S.time < h.at) return null; if (S.bag.length >= cap()) { say('Make room in your storage first.', 'bad'); snd('no'); return null; } const c = TW.hatch(h.b, env()); S.hatch[i] = null; S.bag.push(c); const e = S.dex[c.id]; S.dex[c.id] = { n: (e ? e.n : 0) + 1, best: Math.max(e ? e.best : 0, c.kg), m: [...new Set([...(e ? e.m : []), ...(c.mut ? [c.mut] : [])])] }; snd(c.mut ? 'big' : 'catch'); gain(Math.round(TW.xpFor(c, !e) / 2)); G.save(); return c; };

  // ---- how it all looks ----------------------------------------------------
  const JET = t => ({ lean: 0.34 + Math.min(0.2, Math.abs(B.v) * 0.005), bob: -0.02 + Math.sin(t * 9) * 0.01 * Math.min(1, Math.abs(B.v)), head: -0.25, aL: [1.05, 0.12, 0.35], aR: [1.05, 0.12, 0.35], lL: [0.95, 1.35], lR: [0.95, 1.35] });
  function animate(dt, t) {
    const k = 1 - Math.exp(-dt * 13); let q = {}, rodA = 1.15, bend = 0, showRod = true; const sp = Math.abs(p.vx);
    p.yaw = lerp(p.yaw, p.dir * 1.12, 1 - Math.exp(-dt * 12)); let rx = 0, yaw = p.yaw;
    if (p.on === 'swim') {
      showRod = false; const moving = sp > 0.8 || Math.abs(p.vy) > 1.2; p.stride += dt * (3.5 + sp * 1.1); const s = p.stride;
      if (p.under || (moving && sp < 0.8)) { const pitch = clamp(Math.atan2(p.vy, Math.max(1.4, sp)), -1.2, 1.2), a = 0.5 + 0.5 * Math.sin(s * 0.75); q = { lean: moving ? 1.45 - pitch * 0.9 : 0.7, bob: 0.1, head: moving ? -0.6 : -0.2, aL: [2.7 - a * 1.9, 0.2 + a * 1.1, 0.4 * a], aR: [2.7 - a * 1.9, 0.2 + a * 1.1, 0.4 * a], lL: [Math.sin(s * 2) * 0.42, 0.25], lR: [-Math.sin(s * 2) * 0.42, 0.25] }; }
      else if (moving) { q = { snap: 1, lean: 1.38, bob: 0.42, head: -0.75, aL: [(-s * 1.15) % 6.283, 0.1, 0.15], aR: [(-s * 1.15 + 3.14) % 6.283, 0.1, 0.15], lL: [Math.sin(s * 2.3) * 0.36, 0.15], lR: [-Math.sin(s * 2.3) * 0.36, 0.15] }; if (Math.random() < dt * 9) WORLD.splash(p.x + p.dir * (Math.random() > 0.5 ? 0.9 : -0.9), 0.22); }
      else { const a = Math.sin(t * 3.2); q = { lean: 0.12, bob: a * 0.05, aL: [0.5, 1.15 + a * 0.3, 0.3], aR: [0.5, 1.15 + a * 0.3, 0.3], lL: [Math.sin(t * 4) * 0.35, 0.4], lR: [-Math.sin(t * 4) * 0.35, 0.4] }; }
    } else if (p.on === 'boat' && Math.abs(B.v) > 0.4 && F.st === 'none') { showRod = false; if (boatM.oars) { const a = Math.sin(p.row); q = { lean: a * 0.22, bob: -0.36, aL: [1.1 + a * 0.35, 0.15, 0.5 - a * 0.4], aR: [1.1 + a * 0.35, 0.15, 0.5 - a * 0.4], lL: [1.45, 0.5], lR: [1.45, 0.5] }; } else if (B.info.jet) q = JET(t); else if (B.info.sub) q = { aL: [0.9, 0.1, 0.7], aR: [0.9, 0.1, 0.7] }; else q = { lean: 0.08, aL: [1.15 + Math.sin(t * 2) * 0.06, 0.1, 0.2], aR: [1.15 - Math.sin(t * 2) * 0.06, 0.1, 0.2], lL: [0.08, 0], lR: [-0.08, 0] }; }
    else if (p.on === 'boat' && B.info.jet && F.st === 'none') { showRod = false; q = JET(t); }
    else if (p.on === 'foot' && !p.ground) q = { lean: 0.1, aL: [0.4, 1.1, 0.3], aR: [0.4, 0.9, 0.3], lL: [0.7, 0.9], lR: [-0.2, 0.6] };
    else if (p.on === 'foot' && sp > 0.5 && F.st === 'none') { p.stride += dt * sp * 1.75; const s = Math.sin(p.stride), c = Math.cos(p.stride); q = { lean: 0.06 + sp * 0.012, bob: Math.abs(c) * 0.06, aL: [-s * 0.75, 0.06, 0.35], aR: [0.75, 0.1, 0.9], lL: [s * 0.72, Math.max(0, -c) * 0.85], lR: [-s * 0.72, Math.max(0, c) * 0.85] }; const st = Math.floor(p.stride / Math.PI); if (st !== p.step) { p.step = st; snd('step'); } rodA = 1.0; }
    else { const b = Math.sin(t * 2.1); q = { bob: b * 0.012, head: Math.sin(t * 0.7) * 0.07, aL: [b * 0.04, 0.07, 0.12], aR: [0.85, 0.08, 0.75] }; }
    if (F.st === 'charge') { const w = clamp(F.t * 3); q = { lean: -0.16 * w, aR: [lerp(0.9, 2.75, w), 0.15, lerp(0.7, 0.9, w)], aL: [0.9, 0.1, 0.6], lL: [0.25, 0.1], lR: [-0.25, 0.1] }; rodA = lerp(1.1, 2.55 + F.pow * 0.25, w); bend = -0.15 * F.pow; }
    if (F.st === 'fly') { const w = clamp(F.t / 0.14); q = { lean: 0.24, aR: [1.25, 0.05, 0.1], aL: [0.8, 0.1, 0.5], lL: [0.35, 0.15], lR: [-0.3, 0.1] }; rodA = lerp(2.6, 0.35, w); bend = (1 - w) * -0.9; }
    if (F.st === 'wait') { const b = Math.sin(t * 1.6) * 0.03; q = { lean: 0.03, aR: [0.95 + b, 0.05, 0.6], aL: [0.85 + b, -0.15, 0.75], lL: [0.12, 0.05], lR: [-0.1, 0] }; rodA = 0.62 + b; bend = 0.12; }
    if (F.st === 'bite') { const b = Math.sin(F.t * 22) * 0.08; q = { lean: 0.1 + b * 0.4, head: 0.15, aR: [1.1 + b, 0.05, 0.4], aL: [1 + b, -0.15, 0.55], lL: [0.3, 0.2], lR: [-0.25, 0] }; rodA = 0.5 - b; bend = 0.75 + b; }
    if (F.st === 'reel') { const r = F.q.inside ? 13 : 3, a = p.crank = (p.crank || 0) + dt * r, pull = 0.5 + 0.5 * Math.sin(F.t * 2.2); q = { lean: -0.16 - pull * 0.14, aR: [1.15, 0.05, 0.7], aL: [0.95 + Math.sin(a) * 0.2, -0.2, 1.0 + Math.cos(a) * 0.3], lL: [0.42, 0.25], lR: [-0.2, 0.12], head: 0.1 }; rodA = 0.95 + pull * 0.2; bend = 1.15 + pull * 0.35 + Math.sin(F.t * 17) * 0.05; }
    if (F.st === 'show') { showRod = false; yaw = p.dir * 0.35; const w = F.t > 0.45; q = w ? { lean: -0.08, head: -0.22, aL: [2.85, 0.28, 0.1], aR: [2.85, 0.28, 0.1], bob: Math.abs(Math.sin(F.t * 5)) * 0.05 * (F.t < 1.6 ? 1 : 0) } : { lean: -0.2, aL: [1.8, 0.2, 0.2], aR: [1.8, 0.2, 0.2] }; }
    if (p.lon && p.lon !== p.on && Math.abs(p.x - p.lx) < 8 && Math.abs(p.y - p.ly) < 5) { p.gx = (p.gx || 0) + p.lx - p.x; p.gy = (p.gy || 0) + p.ly - p.y; } const gl = Math.exp(-dt * 9); p.gx = (p.gx || 0) * gl; p.gy = (p.gy || 0) * gl; p.lon = p.on; p.lx = p.x; p.ly = p.y;
    const held = F.st === 'none' && p.on !== 'swim' && !(p.on === 'boat' && Math.abs(B.v) > 0.4 && B.info.row); if (held && S.hand) { showRod = false; q.aR = [1.15, 0.05, 0.6]; } if (held && S.off) q.aL = [1.05, 0.05, 0.55];
    M.applyPose(me, q, k); me.root.position.set(p.x + p.gx, p.y + p.gy, 0); me.root.rotation.set(0, yaw, p.on === 'boat' ? B.tilt * 0.5 : 0);
    // the rod follows the hand
    rodM.visible = showRod; me.root.updateMatrixWorld(true); me.hand.getWorldPosition(tmp); rodM.position.copy(tmp); rodM.rotation.set(0, p.dir > 0 ? -0.12 : Math.PI + 0.12, 0); p.ra = lerp(p.ra === undefined ? rodA : p.ra, rodA, 1 - Math.exp(-dt * (F.st === 'fly' ? 40 : 14))); p.bend = lerp(p.bend || 0, bend, 1 - Math.exp(-dt * 12)); rodM.joints.forEach((j, i) => { j.rotation.z = i ? -p.bend * (0.1 + i * 0.1) * (rodM.stiff || 1) : p.ra; });
    holdShow(held || (F.st !== 'show' && p.on !== 'swim' && !S.hand));
    // line, bobber and hook
    const out = F.st === 'fly' || F.st === 'wait' || F.st === 'bite' || F.st === 'reel'; line.visible = out; bob.visible = out && !F.deep; lureGlow.visible = out && F.st !== 'reel'; claw.visible = out && !!F.hunt; if (claw.visible) bob.visible = lureGlow.visible = false;
    if (out) {
      const a = tipPos(), P = line.geometry.attributes.position, reel = F.st === 'reel', sag = reel ? 0.02 : F.st === 'fly' ? 0.3 : F.deep ? 0.12 : 0.75; bob.position.set(F.bx, F.by, F.z); bob.rotation.z = Math.sin(t * 2) * 0.12; const far = reel ? [F.hx, F.hy, 0.4] : [F.bx, F.by + 0.2, F.z];
      for (let i = 0; i < 20; i++) { const u = i / 19; P.setXYZ(i, lerp(a.x, far[0], u), lerp(a.y, far[1], u) - Math.sin(u * Math.PI) * sag, lerp(a.z, far[2], u)); } for (let i = 20; i < 26; i++) { const u = (i - 19) / 6; P.setXYZ(i, lerp(far[0], F.hx, u), lerp(far[1], F.hy, u), lerp(far[2], 0.4, u)); } P.needsUpdate = true; lureGlow.position.set(F.hx, F.hy, 0.4); if (F.hunt) { claw.position.set(F.hx, F.hy, 0.5); claw.scale.setScalar(1.5); claw.rotation.set(0, 0, F.st === 'wait' || F.st === 'bite' ? -Math.PI / 2 : Math.atan2(F.hy - a.y, F.hx - a.x)); if (F.st === 'wait' || F.st === 'bite') claw.scale.setScalar(0.9); } if (reel) bob.visible = false;
    }
    // the fish on the hook, then held up high
    const showing = F.st === 'show';
    if (showing || ((F.st === 'wait' || F.st === 'bite' || F.st === 'reel') && F.c)) {
      hero.visible = true; hero.scale.setScalar(showing ? F.len : F.grow || F.len);
      if (showing) { const u = clamp(F.t / 0.55), e = 1 - Math.pow(1 - u, 2), hy = p.y + 2.25 + Math.min(1.7, F.len * 0.16); hero.position.set(lerp(F.sx, p.x, e), lerp(F.sy, hy, e) + Math.sin(u * Math.PI) * 1.6, lerp(0.4, 0.35, e)); hero.rotation.set(0.12, (p.dir > 0 ? 0 : Math.PI) + (1 - u) * 5, u < 1 ? (1 - u) * 1.5 : Math.sin(F.t * 8) * 0.06 / (1 + F.t)); hero.wag(F.t * (F.t < 1.5 ? 22 : 7), 0.7); if (F.c.mut && Math.random() < dt * 16) WORLD.burst(p.x, hy, 0.6, { n: 1, v: 0.5, spread: F.len, sy: 0.6, g: 0.3, c: [TW.MUTS[F.c.mut].col, '#ffffff'], lit: 1.7, size: 0.09, life: 0.9 }); }
      else { p.fy = lerp(p.fy === undefined ? 0 : p.fy, F.fd > 0 ? 0 : Math.PI, 1 - Math.exp(-dt * 9)); hero.position.set(F.fx, F.fy, F.fz); hero.rotation.set(0, p.fy, F.st === 'reel' ? clamp((F.fy < -1 ? 0.5 : 0.2), 0, 1) * (Math.cos(p.fy) > 0 ? 1 : 1) : 0); hero.wag(t * (F.st === 'reel' ? 24 : 9), F.st === 'reel' ? 1.1 : 0.7); if (F.c.mut && Math.random() < dt * 10) WORLD.burst(F.fx, F.fy, 0.6, { n: 1, v: 0.3, spread: F.len, sy: 0.4, g: -0.3, c: [TW.MUTS[F.c.mut].col], lit: 1.8, size: 0.09, life: 1 }); }
    } else if (gone) { gone.t += dt; gone.x += gone.d * (3 + Math.min(9, gone.t * 14)) * dt; gone.y = Math.max(gone.y - dt * 0.8, Math.min(gone.y, ground(gone.x) + 0.4)); p.fy = lerp(p.fy || 0, gone.d > 0 ? 0 : Math.PI, 1 - Math.exp(-dt * 10)); hero.visible = true; hero.position.set(gone.x, gone.y, gone.z); hero.rotation.set(0, p.fy, 0); hero.wag(t * 26, 1); if (Math.abs(gone.x - cam.x) > WORLD.halfW() * cam.zoom + F.len || ground(gone.x) > -0.6 || gone.t > 5) gone = null; } else hero.visible = false;
    // people on the island
    for (const n of npcs) { const d = p.x - n.px, near = Math.abs(d) < 5; n.m.root.visible = Math.abs(n.px - cam.x) < 20; if (!n.m.root.visible) continue; n.yaw = lerp(n.yaw, near ? clamp(d * 0.5, -1, 1) : Math.sin(t * 0.25 + n.ph) * 0.5, 1 - Math.exp(-dt * 4)); n.m.root.rotation.y = n.yaw; const b = Math.sin(t * 2 + n.ph), w = near && Math.abs(d) > 2.4 && Math.sin(t * 0.8 + n.ph) > 0.1; M.applyPose(n.m, { bob: b * 0.014, head: b * 0.04, aR: w ? [2.7, 0.35 + Math.sin(t * 9) * 0.3, 0.2] : [0.05 * b, 0.08, 0.15], aL: n.id === 'juno' ? [0.9, -0.1, 0.8] : [-0.05 * b, 0.08, 0.15] }, k); }
  }
  // ---- fish that live in the view -------------------------------------------
  // Fish travel in small shoals. Each shoal has its own patch of water, steers over the
  // sea floor, and turns in a wide curve, so the sea never becomes one tangled crowd.
  const shoals = G.shoals = []; let shoalT = 0, camV = 0, camWas = 0;
  function freeShoal(s) { for (const m of s.mates) { m.live = false; m.m.visible = false; } shoals.splice(shoals.indexOf(s), 1); }
  function newShoal(hw, inside) {
    const free = swimmers.filter(m => !m.live); if (!free.length) return;
    for (let go = 0; go < 8; go++) {
      const side = camV > 2 ? 1 : camV < -2 ? -1 : Math.random() > 0.5 ? 1 : -1, x = inside ? cam.x + (Math.random() * 2 - 1) * hw : cam.x + side * (hw + 1.5 + Math.random() * 3), deep = -ground(x); if (deep < 2.4) continue;
      const pool = TW.poolFor(TW.biomeAt(x), env(), Math.random(), 1).filter(o => o.f.r < 5 && !shoals.some(s => s.f === o.f)); if (!pool.length) continue;
      let r = Math.random() * pool.reduce((a, o) => a + o.w, 0), f = pool[0].f; for (const o of pool) if ((r -= o.w) <= 0) { f = o.f; break; }
      const len = M.fishLen(f, 1), crab = f.look === 'crab', low = deep - 0.5 - len * 0.3, y = crab ? -deep : -clamp(deep * lerp(f.lo, f.hi, Math.random()), 0.9 + len * 0.25, Math.max(0.95 + len * 0.25, low));
      if (shoals.some(s => Math.abs(s.x - x) < 5 && Math.abs(s.y - y) < 1.5 + (s.len + len) * 0.3)) continue;
      const drift = f.look === 'jelly' || f.look === 'horse' || crab, n = drift || f.r > 0 || f.kg > 3 ? 1 : Math.min(free.length, 2 + Math.floor(Math.random() * 3)), d = inside ? (Math.random() > 0.5 ? 1 : -1) : -side;
      const s = { f, len, crab, x, y, d, vx: 0, vy: 0, ty: y, z: crab ? 0.5 : [0.2, -1.6, -3.2, -4.8][Math.floor(Math.random() * 4)], v: (drift ? 0.22 : 0.65 + Math.random() * 0.6), rush: 0, cool: 3, turn: 14 + Math.random() * 22, roam: 4, mates: free.slice(0, n) };
      s.vx = d * s.v; s.mates.forEach((m, i) => { m.live = true; m.ratio = 0.8 + Math.random() * 0.4; m.m.setFish(f, ''); m.len = M.fishLen(f, m.ratio); m.m.scale.setScalar(m.len); m.back = i * (len * 0.95 + 0.25); m.oy = i ? (i % 2 ? 1 : -1) * (0.3 + len * 0.3) * Math.ceil(i / 2) : 0; m.x = x - d * m.back; m.y = y + m.oy; m.vx = s.vx; m.yaw = d > 0 ? 0 : Math.PI; m.ph = Math.random() * 9; m.m.visible = true; }); shoals.push(s); return;
    }
  }
  function seaLife(dt, t) {
    const hw = WORLD.halfW() * cam.zoom + 1; camV = lerp(camV, dt > 0 ? (cam.x - camWas) / dt : 0, 0.1); const jumped = Math.abs(cam.x - camWas) > 15; camWas = cam.x;
    for (const s of [...shoals]) if (Math.abs(s.x - cam.x) > hw + 8) freeShoal(s);
    const want = Math.min(7, 3 + Math.round(hw / 7)); const first = !seaLife.ran; seaLife.ran = 1; if (jumped || first) for (let i = 0; i < want - 1; i++) newShoal(hw, true);
    if ((shoalT -= dt) < 0 && shoals.length < want) { shoalT = 1 + Math.random() * 2.5; newShoal(hw, false); }
    for (const s of shoals) {
      s.cool -= dt; s.turn -= dt; s.roam -= dt; s.rush = Math.max(0, s.rush - dt);
      if (p.on === 'swim' && Math.abs(s.x - p.x) < 3 && Math.abs(s.y - p.y - 0.6) < 2) { s.rush = 1.2; const away = s.x > p.x ? 1 : -1; if (s.d !== away && s.cool < 2) { s.d = away; s.cool = 4; } }
      const floor = Math.max(ground(s.x), ground(s.x + s.d * 1.6), ground(s.x + s.d * 3.4)) + 0.45 + s.len * 0.3, roof = -0.75 - s.len * 0.25;
      if (s.cool <= 0 && (floor > roof || s.turn <= 0)) { s.d = -s.d; s.cool = 5; s.turn = 16 + Math.random() * 24; }
      if (s.roam <= 0) { s.roam = 6 + Math.random() * 8; const deep = -ground(s.x); s.ty = -deep * lerp(s.f.lo, s.f.hi, Math.random()); }
      let aim = clamp(s.ty, Math.min(floor, roof), roof);
      for (const o of shoals) if (o !== s && Math.abs(o.x - s.x) < 4 && Math.abs(o.y - s.y) < 1.1 + (o.len + s.len) * 0.3) aim += (s.y >= o.y ? 1 : -1) * 0.8; // give other shoals room
      aim = clamp(aim, Math.min(floor, roof), roof); const sp = s.v * (1 + s.rush * 3); s.vx = lerp(s.vx, s.d * sp, 1 - Math.exp(-dt * (s.rush ? 4 : 1.1))); s.vy = lerp(s.vy, clamp((aim - s.y) * 0.5, -0.5, 0.5) * (1 + s.rush), 1 - Math.exp(-dt * 1.6)); s.x += s.vx * dt; s.y = s.crab ? ground(s.x) + 0.25 * s.len : s.y + s.vy * dt;
      for (const m of s.mates) {
        const k = 1 - Math.exp(-dt * 1.8), tx = s.x - s.d * m.back, ty = Math.max(s.y + m.oy + Math.sin(t * 0.6 + m.ph) * 0.12, ground(m.x) + 0.25 + m.len * 0.25); const lead = !m.back;
        const vx = lead ? s.vx : clamp((tx - m.x) * 0.9 + s.vx, -sp * 2.2, sp * 2.2); m.vx = lerp(m.vx, vx, lead ? 1 : k); m.x += m.vx * dt; const oy = m.y; m.y = lead ? s.y : lerp(m.y, ty, k * 0.6);
        if (s.crab) { m.yaw = 0; m.m.rotation.set(0, 0, 0); } else { if (Math.abs(m.vx) > 0.07) m.face = m.vx > 0 ? 0 : Math.PI; m.yaw = lerp(m.yaw, m.face === undefined ? m.yaw : m.face, 1 - Math.exp(-dt * 2.6)); const tip = dt > 0 ? clamp((m.y - oy) / dt / (0.6 + Math.abs(m.vx)), -0.45, 0.45) : 0; m.tip = lerp(m.tip || 0, tip, 1 - Math.exp(-dt * 3)); m.m.rotation.set(0, m.yaw, s.f.look === 'jelly' || s.f.look === 'horse' ? 0 : m.tip); }
        m.ph += dt * (3.5 + Math.abs(m.vx) * 5); m.m.position.set(m.x, m.y, s.z - m.back * 0.12); m.m.wag(m.ph, 0.6);
      }
    }
    for (const g of eggs) { if (g.wait > 0) { g.wait -= dt; if (g.wait <= 0) { g.wait = 0; placeEgg(g); } } g.m.visible = !g.wait && Math.abs(g.x - cam.x) < hw; if (g.m.visible) { g.m.scale.setScalar(1 + Math.sin(t * 2.4) * 0.05); if (Math.random() < dt * 2.5) WORLD.burst(g.x, g.y + 0.5, 0.5, { n: 1, v: 0.15, up: 0.5, g: -0.5, spread: 0.8, c: TW.BIOMES[g.b].egg, lit: 1.5, size: 0.08, life: 1.6, sea: 1 }); } }
  }
  function camera(dt, t) {
    let x = p.x + p.dir * 1.3, Z = S.zoom, y = p.y + lerp(3.5, 2.1, smooth(0, 12, p.x)) * (0.25 + Z * 0.75), z = Z, r = 3.2;
    if (p.on === 'boat') { x = p.x + (F.st === 'none' ? clamp(B.v * 0.25, -5, 5) : 0); y = 1 + Z * 1.1; z = Z * (1 + Math.abs(B.v) * 0.006 + (B.info.jet ? 0.03 : S.boat * 0.04)); if (B.info.sub) { z = Z; y = lerp(y, p.y + 0.7, clamp(B.dep / 3)); } } if (p.on === 'boat') r = Math.max(3.2, Math.abs(B.v) * 0.3); if (p.on === 'swim') { x = p.x + p.vx * 0.3; y = Math.min(1.2, p.y + 0.9); r = 4; }
    const dp = F.deep && deep(); if (F.st === 'fly') { x = p.x + p.dir * 4; y = dp ? p.y + 0.5 : 1.7; } if (F.st === 'wait' || F.st === 'bite' || F.st === 'reel') { const hh = WORLD.vh / 40 - 0.6, low = F.hy - 2.2, top = dp ? Math.max(F.y0, p.y) + 2.4 : 4.4, span = (top - low) / 2; z = clamp(span / hh, Z, 1.7); x = (p.x + F.hx) / 2; y = dp ? (top + low) / 2 : Math.max((top + low) / 2, low + hh * 0.35); if (span / hh > 1.7) y = low + hh * 1.7; r = 2.6; }
    if (F.st === 'show') { x = p.x; y = p.y + (dp ? 1 : 1.9); z = clamp(0.8 + F.len * 0.07, 0.8, 1.4); r = 5; }
    if (G.mode === 'title') { x = 15 + Math.sin(t * 0.07) * 5; y = 1.9; z = Z; r = 1; }
    const lo = -78 + WORLD.halfW() * 0.6; x = Math.max(lo, x); { const want = p.on === 'boat' && G.mode === 'play' && !deep() ? (F.st === 'none' || F.st === 'charge' || F.st === 'show' ? 1 : 0.4) : 0; WORLD.murk = lerp(WORLD.murk, want, 1 - Math.exp(-dt * 2.2)); if (WORLD.murk < 0.002) WORLD.murk = 0; } const k = 1 - Math.exp(-dt * r); cam.x = lerp(cam.x, x, k); cam.y = lerp(cam.y, y, k); cam.zoom = lerp(cam.zoom, z, 1 - Math.exp(-dt * 2.4)); if (Math.abs(cam.zoom - z) < 0.004) cam.zoom = z; shake = Math.max(0, shake - dt);
    return { x: cam.x + Math.sin(t * 70) * shake * 0.25, y: cam.y + Math.cos(t * 63) * shake * 0.2, zoom: cam.zoom };
  }
  function extraLights() {
    const out = [], n = WORLD.night || 0; if (B) { for (const l of [B.info.lamp, B.info.lamp2]) if (l) out.push([B.x + l[0] * Math.cos(B.yaw), B.y + l[1], l[2] + 0.3, '#ffbe6a', n * (13 + Math.min(3, S.boat) * 3)]); if (B.dep > 1) out.push([B.x + B.dir * 3.4, B.y - 0.2, 1.4, '#ffe9b0', 5 + 9 * Math.max(n, smooth(-5, -16, B.y))]); }
    if (p.on === 'swim') out.push([p.x + p.dir * 0.8, p.y + 1, 1.3, '#cfeeff', 2 + 8 * Math.max(n, smooth(-8, -22, p.y))]); if (F.st === 'wait' || F.st === 'bite' || F.st === 'reel') out.push([F.hx, F.hy, 1.2, '#ffe9b0', 2.5 + 7 * Math.max(n, smooth(-8, -22, F.hy))]);
    const c = chests.find(c => c.m.visible && !c.wait); if (c) out.push([c.x, c.y + 1, 1.2, '#ffd27a', 6 + (c.open ? 10 : 0)]);
    if (WORLD.heat > 0.1) for (const [x, s] of WORLD.VOLC) if (Math.abs(x - cam.x) < 16) out.push([x, 5 * s, -3.5, '#ff6a2a', WORLD.heat * 26]); const g = eggs.find(g => g.m.visible); if (g && out.length < 5) out.push([g.x, g.y + 0.6, 0.9, TW.BIOMES[g.b].egg[1], 5]); return out;
  }
  let last = 0, saveT = 0, fps = 60, slow = 0; G.fps = () => fps;
  G.tick = ms => {
    let dt = (ms - last) / 1000; last = ms; if (dt > 0) fps = lerp(fps, 1 / dt, 0.05); if (G.mode === 'play' && dt < 0.2 && !document.hidden) { slow = fps < 42 ? slow + dt : 0; if (slow > 4) { slow = 0; WORLD.slower(); } } dt = clamp(dt, 0, 0.05); G.t += dt; step(dt);
  };
  function step(dt) {
    const t = G.t; WORLD.hour = S.hour; const paused = UI.paused() && !NET.on();
    if (G.mode === 'play' && !paused) { clock(dt); const n = dt > 0.025 ? 2 : 1; for (let i = 0; i < n; i++) move(dt / n); fish(dt); if ((saveT += dt) > 10) { saveT = 0; G.save(); } } else if (B && G.mode === 'title') move(dt);
    if (G.mode === 'play' && !paused) roverLife(dt, t); if (!paused) seaShow(dt, t); animate(dt, t); seaLife(dt, t); chestLife(dt, t); NET.frame(dt, t); const v = camera(dt, t); WORLD.frame(dt, t, v, extraLights()); NET.labels(dt); G.prompt = busy() ? null : findPrompt(); UI.tick(dt); AUDIO.tick(dt);
  } G.step = step; G.env = env; G.key = key; G.cam = cam;
  return G;
})();
