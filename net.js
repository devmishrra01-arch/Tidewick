// Tidewick: playing online. Everyone sends where they are and what they are doing a few times
// a second; each game draws the others. Coins, fish and saves always stay on your own side.
// A "link" carries the messages. Three exist: claude.ai live rooms, direct connections between
// players (for a copy hosted elsewhere, such as GitHub Pages), and tabs on one computer (?tabs).
// To add another server, write one more function like roomLink and pick it in pickLink().
const NET = (() => {
  const { lerp, clamp, ground, wave, DOCK } = WORLD, M = MODELS, $ = id => document.getElementById(id);
  const N = { state: 'off', code: '', peers: new Map(), why: '' }, MAX = 11, NEAR = 14;
  const SAY = ['Hello!', 'Nice catch!', 'Over here!', 'Thank you!', 'Good night!'];
  const ST = ['none', 'charge', 'fly', 'wait', 'bite', 'reel', 'show'];
  let link = null, began = 0, sayN = 0, sayI = 0, sent = '', sentAt = 0, tries = 0;

  // ---- names and codes, kept for next time ---------------------------------
  const clean = s => String(s || '').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  const keep = (k, v) => { try { if (v === undefined) return localStorage.getItem('tidewick.' + k) || ''; localStorage.setItem('tidewick.' + k, v); } catch (e) { return ''; } };
  N.name = clean(keep('name')); N.setName = s => { N.name = clean(s); keep('name', N.name); };
  N.last = keep('crew'); N.clean = clean; N.SAY = SAY;
  N.newCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRTUVWXYZ2346789'[Math.floor(Math.random() * 29)]).join('');
  const codeOf = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

  // ---- links ---------------------------------------------------------------
  let roomP = null; const getRoom = () => roomP || (roomP = window.claude && window.claude.use ? window.claude.use('room').catch(() => null) : Promise.resolve(null));
  N.kind = () => (window.claude && window.claude.use ? 'room' : /[?&]tabs\b/.test(location.search) ? 'tabs' : typeof RTCPeerConnection === 'function' ? 'peer' : 'none');
  async function roomLink(code, hear, lost) { // everyone who has this page open and may join it
    const lobby = await getRoom(); if (!lobby) return null;
    const r = code ? await lobby.join('tw-' + code.toLowerCase()) : lobby;
    const off = r.onPeers(c => { for (const p of c.left) hear(p.peer, null); for (const p of [...c.joined, ...c.updated]) if (!p.sameTab && p.kind === 'viewer') hear(p.peer, p.presence.g || null); }, lost);
    return { send: g => r.presence({ g }).catch(() => {}), close: () => { off(); (code ? r.leave() : r.presence({ g: null })).catch(() => {}); } };
  }
  async function tabLink(code, hear) { // other tabs on this computer, for trying things out
    const ch = new BroadcastChannel('tidewick-' + (code || 'open')), me = Math.random().toString(36).slice(2);
    ch.onmessage = e => { if (e.data && e.data.id !== me) hear('t' + e.data.id, e.data.g); };
    return { send: g => ch.postMessage({ id: me, g }), close: () => { ch.postMessage({ id: me, g: null }); ch.close(); }, fades: true };
  }
  // ---- direct connections ---------------------------------------------------
  // PeerJS introduces players to each other through its free public server. The first one into a
  // sea hosts it and passes everyone's news on. If the host leaves, somebody else takes over.
  const PEER_SRC = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js', SEATS = 6; let peerLib = null;
  const loadPeer = () => peerLib || (peerLib = new Promise((ok, no) => { const s = document.createElement('script'); s.src = PEER_SRC; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = () => { peerLib = null; s.remove(); no(new Error('offline')); }; document.head.append(s); }));
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  async function peerLink(code, hear, lost) {
    await loadPeer(); const me = Math.random().toString(36).slice(2, 12), news = new Map(); // news: what the host last heard from each player
    let sea = 1, host = null, self = null, conn = null, heard = 0, over = false, mine = null; const guests = new Map(), seaId = () => 'tidewick-v1-' + (code ? 'crew-' + code : 'open-' + sea);
    const tell = (id, g) => { if (id !== me && !over) hear('p' + id, g); };
    const newPeer = id => new Promise((ok, no) => { const p = id ? new Peer(id) : new Peer(); const late = setTimeout(() => { p.destroy(); no(new Error('offline')); }, 10000); p.once('open', () => { clearTimeout(late); ok(p); }); p.once('error', e => { clearTimeout(late); p.destroy(); no(e); }); });
    function seat(c) { // host: somebody wants to come in
      c.on('open', () => {
        if (guests.size >= SEATS - 1) { c.send({ full: 1 }); return setTimeout(() => c.close(), 800); } const want = c.metadata && c.metadata.id, id = /^[a-z0-9]{4,14}$/.test(want) && want !== me && !guests.has(want) ? want : 'x' + Math.random().toString(36).slice(2, 10);
        const q = { c, fresh: true }; guests.set(id, q); c.send({ hi: 1 }); const out = () => { if (guests.get(id) !== q) return; guests.delete(id); news.delete(id); tell(id, null); for (const o of guests.values()) if (o.c.open) o.c.send({ gone: id }); };
        c.on('data', m => { if (!m || typeof m !== 'object' || guests.get(id) !== q) return; q.at = Date.now(); if (m.bye) return out(); if (m.g && JSON.stringify(m.g).length < 2500) { news.set(id, { g: m.g, n: 1 }); tell(id, m.g); } }); c.on('close', out); c.on('error', out); q.at = Date.now(); q.out = out;
      });
    }
    function startHost(p) { host = p; p.on('connection', seat); p.on('disconnected', () => { if (!over && host === p) setTimeout(() => { if (!over && !p.destroyed && p.disconnected) p.reconnect(); }, 2500); }); p.on('error', () => {}); if (mine) news.set(me, { g: mine, n: 1 }); }
    function sit(id) { // guest: ask the host for a seat. Gives 'in', 'full', 'empty' or 'dead'
      return new Promise(ok => {
        const c = self.connect(id, { reliable: false, serialization: 'json', metadata: { id: me } }); let done = false; const end = r => { if (done) return; done = true; clearTimeout(late); self.off('error', none); if (r !== 'in') c.close(); ok(r); }, late = setTimeout(() => end('dead'), 9000), none = e => end(e.type === 'peer-unavailable' ? 'empty' : 'dead'); self.on('error', none);
        c.on('data', m => { if (!m || typeof m !== 'object') return; heard = Date.now(); if (m.full) return end('full'); if (m.hi) { conn = c; return end('in'); } if (conn !== c) return; if (typeof m.gone === 'string') tell(m.gone.slice(0, 16), null); if (Array.isArray(m.p)) for (const e of m.p.slice(0, SEATS)) if (Array.isArray(e)) tell(String(e[0]).slice(0, 16), e[1]); });
        c.on('close', () => { if (conn === c) { conn = null; again(); } end('dead'); }); c.on('error', () => end('dead'));
      });
    }
    async function settle() { // find a sea with room, or open it
      for (let go = 0; go < 9 && !over; go++) {
        if (!self || self.destroyed || self.disconnected) { if (self) self.destroy(); self = await newPeer(); self.on('error', () => {}); }
        const r = await sit(seaId()); if (over) return false; if (r === 'in') return true;
        if (r === 'full') { if (code) throw Object.assign(new Error('full'), { full: true }); sea++; continue; }
        try { startHost(await newPeer(seaId())); self.destroy(); self = null; return true; } catch (e) { if (e.type !== 'unavailable-id') throw e; } // someone was quicker, so sit with them
        await wait(300 + Math.random() * 1200);
      }
      return false;
    }
    let moving = false; async function again() { if (over || moving) return; moving = true; await wait(200 + Math.random() * 1400); sea = 1; let ok = false; try { ok = await settle(); } catch (e) { ok = false; } moving = false; if (!ok && !over) lost(); }
    function close() { if (over) return; over = true; clearInterval(beat); try { if (conn && conn.open) conn.send({ bye: 1 }); for (const q of guests.values()) if (q.c.open) q.c.send({ gone: me }); } catch (e) { /* already closed */ } const a = host, b = self; setTimeout(() => { if (a) a.destroy(); if (b) b.destroy(); }, 60); }
    let tick = 0; const beat = setInterval(() => {
      if (over) return; tick++; const now = Date.now();
      if (conn && now - heard > 9000) { const c = conn; conn = null; c.close(); again(); }
      if (!host) return; const all = tick % 14 === 0; for (const q of [...guests.values()]) if (now - q.at > 12000) { q.c.close(); q.out(); }
      for (const [id, q] of guests) { if (!q.c.open) continue; const p = [...news].filter(([k, v]) => k !== id && (v.n || all || q.fresh)).map(([k, v]) => [k, v.g]); q.fresh = false; if (p.length || all) q.c.send({ p }); } for (const v of news.values()) v.n = 0;
    }, 140);
    try { if (!await settle()) throw new Error('offline'); } catch (e) { close(); throw e; }
    return { fades: true, close, send: g => { mine = g; if (host) news.set(me, { g, n: 1 }); else if (conn && conn.open) conn.send({ g }); } };
  }
  const pickLink = () => ({ room: roomLink, peer: peerLink, tabs: tabLink }[N.kind()]);

  // ---- joining and leaving -------------------------------------------------
  N.on = () => N.state === 'on';
  N.join = async code => {
    if (GAME.creative) return UI.toast('Creative mode is a solo world. Play online from your normal game.', 'bad');
    if (N.state === 'joining') return; N.leave(); code = codeOf(code); const go = ++tries; N.state = 'joining'; N.code = code; N.why = ''; if (!N.name) N.setName('Fisher');
    const open = pickLink(); let l = null, late = false;
    const lost = () => { if (go !== tries) return; N.leave(); N.state = 'none'; N.why = 'lost'; UI.netChanged(); };
    try { if (open) l = await Promise.race([open(code, (id, g) => go === tries && hear(id, g), lost).then(v => (late && v ? (v.close(), null) : v)), new Promise(ok => setTimeout(() => { late = true; ok(null); }, 45000))]); } catch (e) { l = null; if (e && e.full) N.why = 'full'; }
    if (go !== tries) { if (l) l.close(); return; }
    if (!l) { if (late) tries++; N.state = 'none'; N.why = N.why || 'closed'; return UI.netChanged(); }
    link = l; N.state = 'on'; began = Date.now(); sent = ''; if (code) { N.last = code; keep('crew', code); }
    AUDIO.play('quest'); UI.toast(code ? `You joined crew ${code}.` : 'You joined the open sea.', 'good'); push(); UI.netChanged();
  };
  N.leave = () => { tries++; if (link) link.close(); link = null; for (const id of [...N.peers.keys()]) drop(id); N.state = 'off'; UI.netChanged(); };
  addEventListener('pagehide', () => { if (link) link.close(); });

  // ---- what we send --------------------------------------------------------
  const r2 = v => Math.round(v * 100) / 100;
  function pack() {
    const G = GAME, S = G.S, p = G.p, F = G.F, B = G.B, f = ST.indexOf(F.st);
    return { v: 1, n: N.name, l: G.level().l, k: S.look, o: p.on[0], x: r2(p.x), y: r2(p.y), d: p.dir, vx: r2(p.vx), vy: r2(p.vy), a: p.ground ? 0 : 1, u: p.under ? 1 : 0, r: GAME.rodI(), b: B && p.on === 'boat' ? [S.boat, r2(B.x), r2(B.v), B.dir, r2(B.dep || 0)] : 0, f, h: f > 1 && f < 6 ? [r2(F.bx || p.x), r2(F.hx || p.x), r2(F.hy || 0)] : 0, c: f === 6 && F.c ? [F.c.id, F.c.mut || '', r2(F.c.ratio)] : 0, s: [sayI, sayN], w: began };
  }
  function push() {
    if (!link || GAME.mode !== 'play') return; const g = pack(), key = JSON.stringify(g), now = performance.now(); if (key === sent && now - sentAt < 2000) return; sent = key; sentAt = now;
    const e = GAME.evt; g.t = r2(GAME.S.hour); g.e = e ? [e.id, r2(e.left)] : 0; const z = GAME.sea; g.z = z ? [z.id, r2(z.left)] : 0; link.send(g);
  }
  setInterval(() => { if (N.on()) push(); }, 100);
  N.say = i => { if (!N.on() || !SAY[i] || performance.now() - (N.saidAt || -9e3) < 900) return; N.saidAt = performance.now(); sayI = i; sayN++; UI.pop(SAY[i], GAME.p.x, GAME.p.y + 2.7); AUDIO.play('click'); };

  // ---- what we hear. Never trusted: every field is checked -------------------
  const num = (v, a, b, d = 0) => (typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d);
  function safeLook(k) { const o = { ...TW.LOOK0 }; if (k && typeof k === 'object') for (const id in o) { const w = TW.WARD[id], v = k[id]; if (w.cols ? w.cols.includes(v) : w.items.some(i => i[0] === v)) o[id] = v; } return o; }
  function read(g) {
    if (!g || typeof g !== 'object' || g.v !== 1) return null; const x = num(g.x, -80, 1010), arr = v => (Array.isArray(v) ? v : null), b = arr(g.b), h = arr(g.h), c = arr(g.c), s = arr(g.s) || [0, 0], e = arr(g.e), z = arr(g.z);
    const o = { n: clean(g.n) || 'Fisher', l: Math.round(num(g.l, 1, TW.MAXLV, 1)), k: safeLook(g.k), o: 'fsb'.includes(g.o) && g.o ? g.o[0] : 'f', x, y: num(g.y, -60, 20), d: g.d < 0 ? -1 : 1, vx: num(g.vx, -60, 60), vy: num(g.vy, -30, 30), a: !!g.a, u: !!g.u, r: Math.round(num(g.r, 0, TW.RODS.length - 1)), f: ST[Math.round(num(g.f, 0, 6))], s: [Math.round(num(s[0], 0, SAY.length - 1)), num(s[1], 0, 1e9)], w: num(g.w, 0, 1e15, 1e15), t: num(g.t, 0, 24, -1) };
    o.b = b ? [Math.round(num(b[0], 0, TW.BOATS.length - 1)), num(b[1], 0, 1010), num(b[2], -60, 60), b[3] < 0 ? -1 : 1, num(b[4], 0, 14)] : null; if (o.o === 'b' && !o.b) o.o = 'f';
    o.h = h ? [num(h[0], x - 40, x + 40, x), num(h[1], x - 40, x + 40, x), num(h[2], -60, 10)] : null; o.c = c && Object.hasOwn(TW.fish, c[0]) ? [c[0], Object.hasOwn(TW.MUTS, c[1]) ? c[1] : '', num(c[2], 0.3, 3, 1)] : null; o.e = e && Object.hasOwn(TW.EVENTS, e[0]) ? [e[0], num(e[1], 0, TW.EVENTS[e[0]].hours)] : null; o.z = z && Object.hasOwn(TW.SEA_EVENTS, z[0]) ? [z[0], num(z[1], 0, TW.SEA_EVENTS[z[0]].hours)] : null; return o;
  }
  function hear(id, raw) {
    const g = read(raw); let q = N.peers.get(id); if (!g) { if (q) { UI.toast(q.g.n + ' left.'); drop(id); UI.netChanged(); } return; }
    if (!q) { if (N.peers.size >= MAX) return; q = { g, x: g.x, y: g.y, yaw: g.d, stride: 0, ph: Math.random() * 9, side: N.peers.size % 4, said: g.s[1], z: 0 }; N.peers.set(id, q); if (N.on()) UI.toast(g.n + ' is here.', 'good'); UI.netChanged(); }
    const was = q.g; q.g = g; q.at = performance.now();
    if (g.s[1] !== q.said) { q.said = g.s[1]; q.bub = 4; q.text = SAY[g.s[0]]; }
    if (g.f !== was.f) { q.ft = 0; if (g.f === 'show' && g.c) { const f = TW.fish[g.c[0]]; if (f.r >= 3 || g.c[1]) UI.toast(`${g.n} caught a ${g.c[1] ? TW.MUTS[g.c[1]].name + ' ' : ''}${f.name}!`, 'good'); } }
    if (g.n !== was.n || g.l !== was.l) UI.netChanged();
  }

  // ---- one shared sky: the person who has been here longest sets the time ----
  const list = () => [...N.peers.values()], leader = () => list().reduce((a, q) => (q.g.w < (a ? a.g.w : began) ? q : a), null);
  N.following = () => N.on() && !!leader();
  N.near = () => N.on() && list().some(q => Math.abs(q.x - GAME.p.x) < NEAR);
  N.sky = () => {
    if (!N.on()) return; const S = GAME.S, q = leader(), age = v => (performance.now() - v.at) / 1000 * 24 / 600;
    if (q && q.g.t >= 0) { const h = (q.g.t + Math.min(age(q), 0.5)) % 24, d = Math.abs(((h - S.hour + 36) % 24) - 12); if (d > 0.06) S.hour = h; }
    if (!GAME.evt) for (const o of list()) if (o.g.e) { const left = o.g.e[1] - age(o); if (left > 0.35) { GAME.startEvent(o.g.e[0]); GAME.evt.left = left; break; } }
    if (!GAME.sea) for (const o of list()) if (o.g.z) { const left = o.g.z[1] - age(o); if (left > 0.35) { GAME.startSea(o.g.z[0]); GAME.sea.left = left; break; } }
  };

  // ---- drawing the others --------------------------------------------------
  const gone = o => { if (o) { WORLD.scene.remove(o); o.traverse(c => c.geometry && !c.geometry.userData.shared && c.geometry.dispose()); } };
  function drop(id) { const q = N.peers.get(id); if (!q) return; for (const k of ['rod', 'boat', 'line', 'bob', 'fish']) gone(q[k]); if (q.me) gone(q.me.root); if (q.el) q.el.remove(); N.peers.delete(id); }
  const add = o => (WORLD.scene.add(o), o);
  function dressUp(q) {
    const g = q.g, look = JSON.stringify(g.k); if (q.look !== look) { q.look = look; if (q.me) gone(q.me.root); q.me = M.person(M.dress(g.k)); add(q.me.root); }
    if (q.rodI !== g.r) { gone(q.rod); q.rod = add(M.rod(q.rodI = g.r)); } const bi = g.b ? g.b[0] : -1; if (bi >= 0 && q.boatI !== bi) { gone(q.boat); q.boat = add(M.boat(q.boatI = bi)); q.bx = g.b[1]; q.by = g.b[3] > 0 ? 0 : Math.PI; } if (q.boat) q.boat.visible = bi >= 0;
    if (!q.line) { q.line = add(new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3)), new THREE.LineBasicMaterial({ color: 0xf4f7ff }))); q.line.frustumCulled = false; q.bob = add(M.mesh(new M.Builder().ball(0, 0, 0, 0.26, 0.26, 0.26, '#ff5a44', { j: 0, g: 0.5 }).ball(0, -0.08, 0, 0.25, 0.16, 0.25, '#ffffff', { j: 0, g: 0.3 }), false)); }
    if (!q.el) { q.el = document.createElement('div'); q.el.className = 'who'; q.el.innerHTML = '<q hidden></q><b></b>'; $('who').append(q.el); }
  }
  const tmp = new THREE.Vector3();
  function draw(q, dt, t) {
    dressUp(q); const g = q.g, age = Math.min(0.3, (performance.now() - q.at) / 1000), sm = 1 - Math.exp(-dt * 11), z = -0.5 - q.side * 0.22; q.ft = (q.ft || 0) + dt; let q0 = {}, rodA = 1.15, bend = 0, rod = true, tilt = 0, yaw; const boat = g.o === 'b' && q.boat;
    q.yaw = lerp(q.yaw, g.d * 1.12, 1 - Math.exp(-dt * 12)); yaw = q.yaw; q.z = boat ? -1.7 - q.side * 0.9 : z;
    if (boat) {
      const i = q.boat.info, L = i.len * 0.36, bx = g.b[1] + g.b[2] * age; q.bx = Math.abs(q.bx - bx) > 14 ? bx : lerp(q.bx, bx, sm); q.by = lerp(q.by, g.b[3] > 0 ? 0 : Math.PI, 1 - Math.exp(-dt * 4)); const a = wave(q.bx - L, q.z, t), b = wave(q.bx + L, q.z, t), y = (a + b) / 2 + 0.08 - (q.dep = lerp(q.dep || 0, g.b[4], sm)); tilt = Math.atan2(b - a, L * 2);
      q.boat.position.set(q.bx, y, q.z); q.boat.rotation.order = 'ZYX'; q.boat.rotation.set(0, q.by, tilt); q.x = q.bx + i.stand * Math.cos(q.by); q.y = y + i.deck; if (q.boat.oars) { q.row = (q.row || 0) + (Math.abs(g.b[2]) > 0.5 ? dt * 5.5 : 0); q.boat.oars.forEach((o, j) => { o.rotation.y = Math.sin(q.row) * 0.5 * (j ? -1 : 1); o.rotation.x = (j ? 1 : -1) * Math.cos(q.row) * 0.22; }); }
    } else { const x = g.x + g.vx * age, y = g.a || g.o === 's' ? g.y + g.vy * age : g.y; if (Math.abs(q.x - x) > 12) { q.x = x; q.y = y; } q.x = lerp(q.x, x, sm); q.y = lerp(q.y, y, sm); }
    const near = Math.abs(q.x - GAME.cam.x) < WORLD.halfW() * GAME.cam.zoom + 4, sp = Math.abs(g.vx); q.seen = near; q.me.root.visible = near; if (q.boat && !near) q.boat.visible = false; const out = near && g.h && ['fly', 'wait', 'bite', 'reel'].includes(g.f); q.line.visible = q.bob.visible = !!out; if (!near) { q.rod.visible = false; if (q.fish) q.fish.visible = false; return; }
    if (g.o === 's') { rod = false; q.stride += dt * (3.5 + sp * 1.1); const s = q.stride, mv = sp > 0.8 || Math.abs(g.vy) > 1.2, a = 0.5 + 0.5 * Math.sin(s * 0.75); q0 = g.u || mv ? { lean: mv ? 1.45 - clamp(Math.atan2(g.vy, Math.max(1.4, sp)), -1.2, 1.2) * 0.9 : 0.7, bob: g.u ? 0.1 : 0.42, head: -0.6, aL: [2.7 - a * 1.9, 0.2 + a * 1.1, 0.4 * a], aR: [2.7 - a * 1.9, 0.2 + a * 1.1, 0.4 * a], lL: [Math.sin(s * 2) * 0.42, 0.25], lR: [-Math.sin(s * 2) * 0.42, 0.25] } : { lean: 0.12, aL: [0.5, 1.15 + Math.sin(t * 3) * 0.3, 0.3], aR: [0.5, 1.15 + Math.sin(t * 3) * 0.3, 0.3], lL: [Math.sin(t * 4) * 0.35, 0.4], lR: [-Math.sin(t * 4) * 0.35, 0.4] }; if (!g.u && mv && Math.random() < dt * 6) WORLD.splash(q.x, 0.2); }
    else if (g.f === 'charge') { q0 = { lean: -0.16, aR: [2.75, 0.15, 0.9], aL: [0.9, 0.1, 0.6], lL: [0.25, 0.1], lR: [-0.25, 0.1] }; rodA = 2.6; }
    else if (g.f === 'fly') { q0 = { lean: 0.24, aR: [1.25, 0.05, 0.1], aL: [0.8, 0.1, 0.5], lL: [0.35, 0.15], lR: [-0.3, 0.1] }; rodA = 0.4; bend = -0.4; }
    else if (g.f === 'wait') { q0 = { aR: [0.95, 0.05, 0.6], aL: [0.85, -0.15, 0.75] }; rodA = 0.62; bend = 0.12; }
    else if (g.f === 'bite') { const b = Math.sin(t * 22) * 0.08; q0 = { lean: 0.1, aR: [1.1 + b, 0.05, 0.4], aL: [1 + b, -0.15, 0.55], lL: [0.3, 0.2], lR: [-0.25, 0] }; rodA = 0.5; bend = 0.75 + b; }
    else if (g.f === 'reel') { const a = q.crank = (q.crank || 0) + dt * 11; q0 = { lean: -0.23, aR: [1.15, 0.05, 0.7], aL: [0.95 + Math.sin(a) * 0.2, -0.2, 1 + Math.cos(a) * 0.3], lL: [0.42, 0.25], lR: [-0.2, 0.12] }; rodA = 1.05; bend = 1.3 + Math.sin(t * 17) * 0.05; }
    else if (g.f === 'show') { rod = false; yaw = g.d * 0.35; q0 = { lean: -0.08, head: -0.22, aL: [2.85, 0.28, 0.1], aR: [2.85, 0.28, 0.1] }; }
    else if (boat && Math.abs(g.b[2]) > 0.4) { rod = false; const a = Math.sin(q.row || 0); q0 = q.boat.oars ? { lean: a * 0.22, bob: -0.36, aL: [1.1 + a * 0.35, 0.15, 0.5 - a * 0.4], aR: [1.1 + a * 0.35, 0.15, 0.5 - a * 0.4], lL: [1.45, 0.5], lR: [1.45, 0.5] } : { lean: 0.08, aL: [1.15, 0.1, 0.2], aR: [1.15, 0.1, 0.2] }; }
    else if (g.a) q0 = { lean: 0.1, aL: [0.4, 1.1, 0.3], aR: [0.4, 0.9, 0.3], lL: [0.7, 0.9], lR: [-0.2, 0.6] };
    else if (sp > 0.5 && !boat) { q.stride += dt * sp * 1.75; const s = Math.sin(q.stride), c = Math.cos(q.stride); q0 = { lean: 0.1, bob: Math.abs(c) * 0.06, aL: [-s * 0.75, 0.06, 0.35], aR: [0.75, 0.1, 0.9], lL: [s * 0.72, Math.max(0, -c) * 0.85], lR: [-s * 0.72, Math.max(0, c) * 0.85] }; rodA = 1; }
    else { const b = Math.sin(t * 2.1 + q.ph); q0 = { bob: b * 0.012, aL: [b * 0.04, 0.07, 0.12], aR: [0.85, 0.08, 0.75] }; }
    if (q.bub > 0 && g.f === 'none' && g.o !== 's') q0.aL = [2.7, 0.35 + Math.sin(t * 9) * 0.3, 0.2];
    M.applyPose(q.me, q0, 1 - Math.exp(-dt * 13)); q.me.root.position.set(q.x, q.y, q.z); q.me.root.rotation.set(0, yaw, tilt * 0.5); q.rod.visible = rod;
    if (rod) { q.me.root.updateMatrixWorld(true); q.me.hand.getWorldPosition(tmp); q.rod.position.copy(tmp); q.rod.rotation.y = g.d > 0 ? -0.12 : Math.PI + 0.12; q.ra = lerp(q.ra === undefined ? rodA : q.ra, rodA, 1 - Math.exp(-dt * 14)); q.bend = lerp(q.bend || 0, bend, 1 - Math.exp(-dt * 12)); q.rod.joints.forEach((j, i) => { j.rotation.z = i ? -q.bend * (0.1 + i * 0.1) : q.ra; }); }
    if (out) { // rod tip, float, hook
      if (!q.hk) q.hk = [...g.h]; for (let i = 0; i < 3; i++) q.hk[i] = Math.abs(q.hk[i] - g.h[i]) > 16 ? g.h[i] : lerp(q.hk[i], g.h[i], sm); q.rod.updateMatrixWorld(true); q.rod.tip.getWorldPosition(tmp); const reel = g.f === 'reel', fy = g.f === 'fly' ? q.hk[2] + 0.2 : wave(q.hk[0], 0.8, t), bx = reel ? q.hk[1] : q.hk[0], by = reel ? q.hk[2] : fy, P = q.line.geometry.attributes.position;
      for (let i = 0; i < 13; i++) { const u = i / 12; P.setXYZ(i, lerp(tmp.x, bx, u), lerp(tmp.y, by + 0.1, u) - Math.sin(u * Math.PI) * (reel ? 0.02 : 0.6), lerp(tmp.z, 0.2, u)); } for (let i = 13; i < 16; i++) { const u = (i - 12) / 3; P.setXYZ(i, lerp(bx, q.hk[1], u), lerp(by, q.hk[2], u), 0.2); } P.needsUpdate = true; q.bob.position.set(q.hk[0], fy - (g.f === 'bite' ? 0.25 : 0), 0.2); q.bob.visible = !reel; if ((g.f === 'bite' || reel) && Math.random() < dt * 7) WORLD.splash(bx, 0.25);
    } else q.hk = null;
    const show = g.f === 'show' && g.c; if (show) { const f = TW.fish[g.c[0]], len = M.fishLen(f, g.c[2]); if (!q.fish) q.fish = add(M.fishMesh(f, g.c[1])); if (q.fk !== g.c.join()) { q.fk = g.c.join(); q.fish.setFish(f, g.c[1]); } q.fish.scale.setScalar(len); q.fish.position.set(q.x, q.y + 2.25 + Math.min(1.2, len * 0.16), q.z + 0.35); q.fish.rotation.set(0.12, g.d > 0 ? 0 : Math.PI, 0); q.fish.wag(t * 9, 0.7); } if (q.fish) q.fish.visible = !!show;
  }
  N.frame = (dt, t) => { if (!N.peers.size) return; if (link && link.fades) for (const [id, q] of N.peers) if (performance.now() - q.at > 8000) hear(id, null); for (const q of N.peers.values()) draw(q, dt, t); };
  N.labels = dt => { for (const q of N.peers.values()) { if (!q.el) continue; q.el.hidden = !q.seen; q.bub = Math.max(0, (q.bub || 0) - dt); if (!q.seen) continue; const s = WORLD.toScreen(q.x, q.y + (q.g.o === 's' ? 1.7 : q.g.f === 'show' ? 3.9 : 2.35), q.z), name = `${q.g.n}, level ${q.g.l}`; q.el.style.transform = `translate(${Math.round(s[0])}px, ${Math.round(s[1])}px) translate(-50%, -100%)`; if (q.el.lastChild.textContent !== name) q.el.lastChild.textContent = name; q.el.firstChild.hidden = !q.bub; if (q.bub && q.el.firstChild.textContent !== q.text) q.el.firstChild.textContent = q.text; } };
  N.place = q => (q.g.x < 30 ? 'Tidewick island' : TW.BIOMES[TW.biomeAt(q.g.x)].name); N.list = list;
  return N;
})();
