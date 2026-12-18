// Tidewick: every 3D model, built from small coloured shapes merged into few meshes.
const MODELS = (() => {
  const V3 = THREE.Vector3;
  const cache = {};
  const unit = {
    box: () => new THREE.BoxGeometry(1, 1, 1),
    ico: () => new THREE.IcosahedronGeometry(0.5, 1),
    rock: () => new THREE.IcosahedronGeometry(0.5, 0),
  };
  const flat = (key, make) => cache[key] || (cache[key] = (g => (g.index ? g.toNonIndexed() : g).attributes.position.array)(make()));
  const tmpC = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new V3(), S = new V3(), v = new V3(), a = new V3(), b = new V3(), c = new V3();

  // A small geometry builder. Options: rx ry rz turn it, s sways it in wind or water,
  // g makes it glow (above 0 at night only, below 0 always), j varies the colour.
  class Builder {
    constructor() { this.p = []; this.n = []; this.c = []; this.f = []; this.recolor = null; }
    raw(arr, col, o = {}) {
      if (this.recolor) col = this.recolor(col);
      tmpC.set(col); const j = o.j === undefined ? 0.05 : o.j; if (j) { const k = 1 + (Math.random() - 0.5) * 2 * j; tmpC.r *= k; tmpC.g *= k; tmpC.b *= k; }
      const r = tmpC.r, g = tmpC.g, bl = tmpC.b, y0 = o.y0 || 0, sw = o.s || 0, gl = o.g || 0;
      for (let i = 0; i < arr.length; i += 9) {
        a.set(arr[i], arr[i + 1], arr[i + 2]); b.set(arr[i + 3], arr[i + 4], arr[i + 5]); c.set(arr[i + 6], arr[i + 7], arr[i + 8]);
        v.copy(c).sub(b).cross(P.copy(a).sub(b)).normalize();
        for (const q of [a, b, c]) { this.p.push(q.x, q.y, q.z); this.n.push(v.x, v.y, v.z); this.c.push(r, g, bl); this.f.push(sw ? Math.max(0, q.y - y0) * sw : 0, gl); }
      }
      return this;
    }
    shape(arr, x, y, z, sx, sy, sz, col, o = {}) {
      Q.setFromEuler(E.set(o.rx || 0, o.ry || 0, o.rz || 0)); M.compose(P.set(x, y, z), Q, S.set(sx, sy, sz));
      const out = new Float32Array(arr.length); for (let i = 0; i < arr.length; i += 3) { v.set(arr[i], arr[i + 1], arr[i + 2]).applyMatrix4(M); out[i] = v.x; out[i + 1] = v.y; out[i + 2] = v.z; }
      return this.raw(out, col, o);
    }
    box(x, y, z, w, h, d, col, o) { return this.shape(flat('box', unit.box), x, y, z, w, h, d, col, o); }
    ball(x, y, z, w, h, d, col, o) { return this.shape(flat('ico', unit.ico), x, y, z, w, h, d, col, o); }
    rock(x, y, z, w, h, d, col, o) { return this.shape(flat('rock', unit.rock), x, y, z, w, h, d, col, o); }
    cyl(x, y, z, r1, r2, h, col, o = {}) { const n = o.n || 7, k = (r1 / r2).toFixed(2); return this.shape(flat('cyl' + n + k, () => new THREE.CylinderGeometry(r1 / r2, 1, 1, n)), x, y, z, r2, h, r2, col, o); }
    cone(x, y, z, r, h, col, o = {}) { const n = o.n || 7; return this.shape(flat('cone' + n, () => new THREE.ConeGeometry(1, 1, n)), x, y, z, r, h, r, col, o); }
    tri(p, q, r, col, o) { return this.raw([...p, ...q, ...r], col, o); }
    quad(p, q, r, s, col, o) { return this.raw([...p, ...q, ...r, ...p, ...r, ...s], col, o); }
    geo() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aFx', new THREE.Float32BufferAttribute(this.f, 2));
      g.computeBoundingSphere(); return g;
    }
  }

  // One lit material for the whole world. Sway, glow and underwater caustics are patched in.
  const U = { uSw: { value: 0 }, uT: { value: 0 }, uNight: { value: 0 }, uCaus: { value: 1 }, uStorm: { value: 0 } };
  const world = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  world.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aFx; varying vec3 vW; varying float vG; uniform float uT; uniform float uSw; uniform float uStorm;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 w0 = modelMatrix * vec4(position, 1.0);
      if (aFx.x > 0.0) { float ph = w0.y < 0.0 ? uT : uSw; transformed.x += (sin(ph + w0.x * 0.5 + w0.y * 0.45) + 0.35 * sin(ph * 2.3 + w0.z)) * aFx.x * (1.0 + uStorm * 0.6); }
      vW = w0.xyz; vG = aFx.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; varying float vG; uniform float uT; uniform float uNight; uniform float uCaus;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * (vG > 0.0 ? vG * uNight : -vG);
      if (vW.z > 1.47) { float sh = mix(1.0, 0.22, smoothstep(0.5, -11.0, vW.y)); diffuseColor.rgb *= sh; }
      else if (vW.y < -0.15) {
        vec3 ab = max(exp(vW.y * vec3(0.07, 0.03, 0.02)), vec3(0.62, 0.72, 0.8)) * mix(vec3(1.0), vec3(0.88, 0.97, 1.0), smoothstep(-0.15, -1.2, vW.y)); if (vG >= 0.0) diffuseColor.rgb *= ab;
        vec2 q = vW.xz * 1.1 + vec2(vW.y * 0.6, vW.y * 0.3);
        float k = sin(q.x * 1.7 + uT * 0.9 + sin(q.y * 2.1 + uT * 0.6)) + sin(q.y * 2.3 - uT * 0.8 + sin(q.x * 1.3 - uT * 0.5));
        k = smoothstep(0.22, 0.0, abs(k * 0.5));
        totalEmissiveRadiance += diffuseColor.rgb * k * uCaus * exp(vW.y * 0.13) * 0.9;
      }`);
  };
  const mesh = (builder, shadow = true) => { const m = new THREE.Mesh(builder.geo ? builder.geo() : builder, world); m.castShadow = m.receiveShadow = shadow; return m; };

  // ---- people --------------------------------------------------------------
  // Blocky people about 1.75 tall. Built facing +z, then turned to face left or right.
  function limb(parent, x, y, w, l, col, endCol, endL, z = w) {
    const up = new THREE.Group(); up.position.set(x, y, 0); parent.add(up);
    up.add(mesh(new Builder().box(0, -l / 4, 0, w, l / 2 + 0.04, z, col, { j: 0 })));
    const lo = new THREE.Group(); lo.position.y = -l / 2; up.add(lo);
    lo.add(mesh(new Builder().box(0, -(l / 2 - endL) / 2, 0, w * 0.96, l / 2 - endL, z * 0.96, col, { j: 0 }).box(0, -l / 2 + endL / 2, endCol.f ? 0.05 : 0, w * 1.02, endL, z * (endCol.f ? 1.35 : 1.02), endCol.c, { j: 0 })));
    return { up, lo };
  }
  function person(k) {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.position.y = 0.72;
    const lL = limb(body, 0.15, 0, 0.27, 0.72, k.legs, { c: k.boots, f: 1 }, 0.16), lR = limb(body, -0.15, 0, 0.27, 0.72, k.legs, { c: k.boots, f: 1 }, 0.16);
    const t = new Builder().box(0, 0.31, 0, 0.6, 0.62, 0.34, k.top, { j: 0 }).box(0, 0.03, 0, 0.62, 0.09, 0.36, k.belt || k.legs, { j: 0 });
    if (k.apron) t.box(0, 0.22, 0.19, 0.44, 0.5, 0.03, k.apron, { j: 0 });
    if (k.stripe) { t.box(0, 0.22, 0, 0.61, 0.07, 0.35, k.stripe, { j: 0 }); t.box(0, 0.42, 0, 0.61, 0.07, 0.35, k.stripe, { j: 0 }); }
    if (k.straps) { t.box(0.17, 0.4, 0.005, 0.1, 0.46, 0.36, k.straps, { j: 0 }); t.box(-0.17, 0.4, 0.005, 0.1, 0.46, 0.36, k.straps, { j: 0 }); t.box(0, 0.2, 0.18, 0.44, 0.26, 0.03, k.straps, { j: 0 }); }
    if (k.jacket) t.box(0, 0.33, 0.175, 0.05, 0.58, 0.02, '#f4f7fa', { j: 0 }).box(0.16, 0.17, 0.175, 0.16, 0.12, 0.02, k.dark, { j: 0 }).box(-0.16, 0.17, 0.175, 0.16, 0.12, 0.02, k.dark, { j: 0 }).box(0, 0.6, -0.13, 0.46, 0.18, 0.2, k.dark, { j: 0 }).box(0, 0.6, 0.12, 0.34, 0.08, 0.14, k.dark, { j: 0 });
    if (k.vest) { for (const s of [1, -1]) t.box(0.17 * s, 0.34, 0, 0.22, 0.56, 0.38, k.vest, { j: 0 }).box(0.17 * s, 0.22, 0.195, 0.15, 0.13, 0.03, k.dark, { j: 0 }).box(0.17 * s, 0.46, 0.195, 0.13, 0.09, 0.03, k.dark, { j: 0 }); t.box(0, 0.34, -0.1, 0.56, 0.56, 0.18, k.vest, { j: 0 }); }
    if (k.coat) { t.box(0, -0.08, -0.03, 0.64, 0.3, 0.34, k.top, { j: 0 }).box(0, 0.6, 0.02, 0.5, 0.1, 0.38, k.dark, { j: 0 }); for (const s of [1, -1]) { t.box(0.4 * s, 0.6, 0, 0.26, 0.06, 0.28, '#f2c94a', { j: 0 }); for (let i = 0; i < 3; i++) t.box(0.12 * s, 0.14 + i * 0.16, 0.18, 0.06, 0.06, 0.03, '#f2c94a', { j: 0 }); } }
    if (k.scarf) t.box(0, 0.62, 0, 0.46, 0.12, 0.42, k.scarf, { j: 0 }).box(0.12, 0.42, 0.2, 0.13, 0.36, 0.05, k.scarf, { j: 0 });
    body.add(mesh(t));
    const hc = { c: k.glove || k.skin }, hl = k.glove ? 0.17 : 0.12, aL = limb(body, 0.41, 0.58, 0.21, 0.66, k.sleeve || k.top, hc, hl), aR = limb(body, -0.41, 0.58, 0.21, 0.66, k.sleeve || k.top, hc, hl);
    if (k.glove) for (const q of [aL, aR]) q.lo.add(mesh(new Builder().box(0, -0.2, 0, 0.235, 0.03, 0.235, '#2a1a16', { j: 0 }).box(0, -0.27, 0, 0.235, 0.03, 0.235, '#2a1a16', { j: 0 })));
    const head = new THREE.Group(); head.position.y = 0.64; body.add(head);
    const h = new Builder().box(0, 0.23, 0, 0.5, 0.46, 0.46, k.skin, { j: 0 });
    for (const s of [1, -1]) { h.box(0.11 * s, 0.25, 0.235, 0.075, 0.13, 0.02, '#1d1a26', { j: 0 }); h.box(0.11 * s + 0.018, 0.285, 0.246, 0.03, 0.04, 0.01, '#ffffff', { j: 0 }); h.box(0.18 * s, 0.14, 0.232, 0.08, 0.05, 0.012, k.blush || '#f0907a', { j: 0 }); }
    h.box(0, 0.1, 0.235, 0.13, 0.035, 0.01, '#7a3b34', { j: 0 });
    // hair and hats
    // One piece per part of the head, and nothing on top when a hat is worn, so hair and hat never share a surface.
    const st = k.style || 'short', hat = k.hat && k.hat !== 'none', H = { j: 0 }; let locks = null;
    if (st !== 'none') {
      if (!hat) h.box(0, 0.47, -0.02, 0.6, 0.12, 0.54, k.hair, H); const long = st === 'long', hy = hat ? 0.4 : 0.42, out = hat ? 0.272 : 0.285;
      for (const s of [1, -1]) h.box((out - 0.025) * s, long ? (hy + 0.06) / 2 : (hy + 0.17) / 2, -0.06, 0.05, long ? hy - 0.06 : hy - 0.17, 0.3, k.hair, H);
      h.box(0, (hy + 0.06) / 2, -0.24, (out - 0.015) * 2, hy - 0.06, 0.07, k.hair, H);
      if (long) { locks = new THREE.Group(); locks.position.set(0, 0.09, -0.27); locks.add(mesh(new Builder().box(0, -0.12, 0, 0.5, 0.34, 0.09, k.hair, H))); }
      if (st === 'curly') for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283, z = Math.sin(a) * 0.25 - 0.05; if (hat && z > 0.06) continue; h.ball(Math.cos(a) * 0.29, hat ? 0.2 + (i % 2) * 0.09 : 0.4 + (i % 2) * 0.08, z, 0.2, 0.2, 0.2, k.hair, { j: 0.04 }); }
      if (st === 'curly' && !hat) for (let i = 0; i < 5; i++) h.ball((i - 2) * 0.12, 0.56, (i % 2) * 0.16 - 0.1, 0.24, 0.18, 0.26, k.hair, { j: 0.04 });
      if (st === 'spiky') for (let i = 0; i < 5; i++) { if (!hat) h.cone((i - 2) * 0.12, 0.6, (i % 2) * 0.16 - 0.09, 0.09, 0.24, k.hair, { n: 4, j: 0, rz: -(i - 2) * 0.22 }); h.cone((i - 2) * 0.11, 0.2, -0.33, 0.07, 0.18, k.hair, { n: 4, j: 0, rx: -2.2 }); }
      if (st === 'bun') h.ball(0, 0.26, -0.38, 0.26, 0.26, 0.24, k.hair, H);
      if (k.hat === 'crown') h.box(0, 0.57, 0, 0.42, 0.08, 0.38, k.hair, H);
    }
    if (k.hat === 'captain') h.box(0, 0.47, 0, 0.56, 0.1, 0.53, '#1f2c4f', { j: 0 }).box(0, 0.57, 0, 0.64, 0.13, 0.6, '#f8f8f4', { j: 0 }).box(0, 0.43, 0.31, 0.48, 0.04, 0.16, '#14161f', { j: 0 }).box(0, 0.54, 0.31, 0.12, 0.13, 0.02, '#f2c94a', { j: 0 });
    if (k.hat === 'crown') { h.box(0, 0.5, 0, 0.56, 0.1, 0.52, '#f2c94a', { j: 0, g: -0.15 }); for (let i = 0; i < 5; i++) h.box((i - 2) * 0.125, 0.6, 0.23, 0.07, i % 2 ? 0.1 : 0.18, 0.05, '#f2c94a', { j: 0, g: -0.15 }).box((i - 2) * 0.125, 0.6, -0.23, 0.07, i % 2 ? 0.1 : 0.18, 0.05, '#f2c94a', { j: 0, g: -0.15 }); h.box(0, 0.5, 0.265, 0.08, 0.07, 0.02, '#e0405a', { j: 0 }); }
    if (k.beard) h.box(0, 0.05, 0.17, 0.46, 0.17, 0.2, k.beard, { j: 0 }).box(0, 0.15, 0.24, 0.28, 0.05, 0.05, k.beard, { j: 0 });
    if (k.bun) h.ball(0, 0.6, -0.18, 0.3, 0.28, 0.3, k.hair, { j: 0 });
    if (k.tails) for (const s of [1, -1]) h.box(0.35 * s, 0.1, -0.1, 0.13, 0.34, 0.14, k.hair, { j: 0, rz: 0.25 * s });
    if (k.glasses) for (const s of [1, -1]) h.box(0.12 * s, 0.25, 0.25, 0.18, 0.17, 0.02, '#e9f7ff', { j: 0 }).box(0.12 * s, 0.25, 0.262, 0.08, 0.1, 0.01, '#1d1a26', { j: 0 });
    if (k.hat === 'bucket') h.cyl(0, 0.46, 0, 0.42, 0.46, 0.07, k.hatCol, { n: 10, j: 0 }).cyl(0, 0.56, 0, 0.26, 0.33, 0.2, k.hatCol, { n: 10, j: 0 }).cyl(0, 0.51, 0, 0.335, 0.345, 0.06, k.band, { n: 10, j: 0 });
    if (k.hat === 'cap') h.box(0, 0.5, 0, 0.56, 0.14, 0.52, k.hatCol, { j: 0 }).box(0, 0.45, 0.3, 0.46, 0.05, 0.18, '#22242e', { j: 0 }).box(0, 0.5, 0.265, 0.12, 0.1, 0.02, k.band, { j: 0 });
    if (k.hat === 'beanie') h.box(0, 0.48, -0.01, 0.56, 0.2, 0.54, k.hatCol, { j: 0 }).box(0, 0.41, 0, 0.58, 0.09, 0.56, k.band, { j: 0 }).ball(0, 0.64, 0, 0.18, 0.16, 0.18, k.band, { j: 0 });
    if (k.hat === 'straw') h.cyl(0, 0.46, 0, 0.5, 0.52, 0.05, k.hatCol, { n: 12, j: 0 }).cyl(0, 0.56, 0, 0.24, 0.29, 0.18, k.hatCol, { n: 10, j: 0 }).cyl(0, 0.5, 0, 0.3, 0.3, 0.05, k.band, { n: 10, j: 0 });
    head.add(mesh(h)); if (locks) head.add(locks);
    const hand = new THREE.Object3D(); hand.position.y = -0.3; aR.lo.add(hand); const handL = new THREE.Object3D(); handL.position.y = -0.3; aL.lo.add(handL);
    return { root, body, head, aL, aR, lL, lR, hand, handL, locks, now: null };
  }
  // what the wardrobe choices look like
  const shade = (h, f) => { const n = parseInt(h.slice(1), 16); return '#' + [n >> 16, n >> 8 & 255, n & 255].map(x => Math.round(x * f).toString(16).padStart(2, '0')).join(''); };
  function dress(L) {
    const k = { skin: L.skin, hair: L.hair, style: L.style, top: L.top, legs: L.legs, boots: L.boots, hat: L.hat, hatCol: L.hatCol, band: L.hatCol === '#f6e9c8' ? '#2f7fd6' : '#f4f7fa', dark: shade(L.top, 0.68), belt: shade(L.legs, 0.7) };
    if (L.outfit === 'jacket') k.jacket = 1; if (L.outfit === 'overalls') k.straps = L.legs; if (L.outfit === 'sailor') { k.stripe = L.top; k.top = '#f4f4f0'; } if (L.outfit === 'scarf') k.scarf = L.top === '#d8483c' ? '#f2f0e8' : '#e0563f'; if (L.outfit === 'vest') { k.vest = L.top; k.top = '#ece4d0'; } if (L.outfit === 'coat') k.coat = 1;
    if (L.extra === 'glasses' || L.extra === 'both') k.glasses = 1; if (L.extra === 'beard' || L.extra === 'both') k.beard = L.hair; return k;
  }
  // pose values: lean, bob, head, arms [forward, out, elbow], legs [forward, knee]
  const REST = { lean: 0, bob: 0, head: 0, aL: [0, 0.06, 0.1], aR: [0, 0.06, 0.1], lL: [0, 0], lR: [0, 0] };
  function applyPose(m, p, k) {
    p = { ...REST, ...p }; const n = m.now || (m.now = JSON.parse(JSON.stringify(REST)));
    const f = p.snap ? 1 : k, go = (x, y, kk = k) => x + (y - x) * kk;
    n.lean = go(n.lean, p.lean); n.bob = go(n.bob, p.bob); n.head = go(n.head, p.head);
    for (const q of ['aL', 'aR', 'lL', 'lR']) for (let i = 0; i < p[q].length; i++) n[q][i] = go(n[q][i], p[q][i], q[0] === 'a' ? f : k);
    m.body.rotation.x = n.lean; m.body.position.y = 0.72 + n.bob; m.head.rotation.x = n.head; if (m.locks) m.locks.rotation.x = -n.head * 0.9;
    m.aL.up.rotation.set(-n.aL[0], 0, n.aL[1]); m.aL.lo.rotation.x = -n.aL[2]; m.aR.up.rotation.set(-n.aR[0], 0, -n.aR[1]); m.aR.lo.rotation.x = -n.aR[2];
    m.lL.up.rotation.x = -n.lL[0]; m.lL.lo.rotation.x = n.lL[1]; m.lR.up.rotation.x = -n.lR[0]; m.lR.lo.rotation.x = n.lR[1];
  }
  const LOOKS = {
    you: { skin: '#f0bd92', hair: '#5a3524', top: '#f2c230', sleeve: '#f2c230', legs: '#34506e', boots: '#c9503c', straps: '#3f5f82', hat: 'bucket', hatCol: '#f6e9c8', band: '#e0563f' },
    mara: { skin: '#a86b46', hair: '#2c2026', top: '#d9605a', legs: '#5a3c50', boots: '#3a2a30', apron: '#fff3df', bun: 1, belt: '#fff3df' },
    finn: { skin: '#f3cfae', hair: '#dcdce4', top: '#2f5568', legs: '#3a3f4f', boots: '#23242e', beard: '#e8e8ee', hat: 'beanie', hatCol: '#c9503c', band: '#f0e2c4' },
    juno: { skin: '#d99b6c', hair: '#33221f', top: '#7cc08a', legs: '#f0d9a8', boots: '#7a4a32', tails: 1, glasses: 1, scarf: '#ff9a4c' },
    bo: { skin: '#8a5638', hair: '#f2f2f2', top: '#f4f4f0', stripe: '#2f5f9a', legs: '#2c3350', boots: '#1d1e28', beard: '#f2f2f2', hat: 'cap', hatCol: '#f6f6f2', band: '#e8b84a' },
    sela: { skin: '#f3c8a2', hair: '#d8743c', top: '#4a8f8a', legs: '#6a4a3a', boots: '#3a2a22', apron: '#8a5a3a', bun: 1 },
    ravi: { skin: '#b57a4e', hair: '#1e1a20', top: '#e8e0c8', legs: '#5d6b46', boots: '#3c3026', hat: 'straw', hatCol: '#e6c46a', band: '#5d8a4a', straps: '#5d8a4a' },
    inga: { skin: '#f6d2b4', hair: '#f0d070', top: '#3f5f9a', legs: '#4a3a34', boots: '#2a2422', tails: 1, straps: '#c98a3c', belt: '#c98a3c' },
    tiger: { skin: '#c98a5c', hair: '#2a1c18', top: '#e8862e', stripe: '#2a1c18', legs: '#3a2c28', boots: '#1d1614', beard: '#2a1c18', hat: 'bucket', hatCol: '#e8862e', band: '#2a1c18', glove: '#f09a3c' },
    pip: { skin: '#f3cfae', hair: '#e06a3c', style: 'spiky', top: '#ffd24f', legs: '#3f8f9a', boots: '#e0563f', scarf: '#4fc3c0' },
    rosa: { skin: '#8a5638', hair: '#3a5a34', style: 'curly', top: '#5fae6a', legs: '#6a4a6a', boots: '#3a2a30', apron: '#d8f59a' },
    nils: { skin: '#f0d8c8', hair: '#f4f7fa', top: '#8fb6d8', legs: '#46587a', boots: '#2c3350', beard: '#f4f7fa', hat: 'beanie', hatCol: '#dff2ff', band: '#5f86b8', scarf: '#e0563f' },
    nell: { skin: '#7a4c34', hair: '#4a3a6a', top: '#b79adf', legs: '#4a3a6a', boots: '#2a2238', apron: '#e9f6f0', glasses: 1 },
  };

  // ---- fish ----------------------------------------------------------------
  const lum = h => { tmpC.set(h); return Math.pow(tmpC.r * 0.3 + tmpC.g * 0.59 + tmpC.b * 0.11, 0.45); };
  const hex = (r, g, bl) => '#' + [r, g, bl].map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
  const MUTCOL = {
    albino: h => { const l = lum(h); return hex(246 + l * 9, 222 + l * 28, 218 + l * 28); },
    silver: h => { const l = lum(h); return hex(96 + l * 150, 112 + l * 140, 134 + l * 121); },
    tiger: h => { const l = lum(h); return hex(214 + l * 41, 96 + l * 110, 22 + l * 70); },
    gold: h => { const l = lum(h); return hex(178 + l * 77, 112 + l * 120, 12 + l * 90); },
  };
  // Profiles: H height, W width, p where the body is fattest (small = front), n tail stalk
  const FORM = { slim: [0.2, 0.12, 0.8, 0.25], std: [0.36, 0.2, 0.75, 0.22], round: [0.46, 0.34, 0.65, 0.22], tall: [0.62, 0.16, 0.8, 0.16], long: [0.22, 0.16, 0.75, 0.4], cat: [0.34, 0.32, 0.5, 0.2], puff: [0.66, 0.6, 0.85, 0.14], angel: [0.66, 0.14, 0.85, 0.14], crown: [0.46, 0.32, 0.65, 0.22], leaf: [0.24, 0.14, 0.7, 0.25], shark: [0.28, 0.24, 0.65, 0.16], goblin: [0.25, 0.2, 0.6, 0.15], bill: [0.26, 0.18, 0.6, 0.14], fang: [0.5, 0.3, 0.55, 0.16], angler: [0.6, 0.5, 0.55, 0.16], moon: [0.98, 0.3, 1, 0.6], koi: [0.32, 0.26, 0.65, 0.22], eel: [0.12, 0.1, 0.5, 0.5], spirit: [0.17, 0.14, 0.45, 0.42], lion: [0.4, 0.26, 0.68, 0.2], mola: [0.8, 0.26, 1, 0.62], hammer: [0.28, 0.22, 0.65, 0.16] };
  // A fish faces +x and is 1 long. Returns { body, tail } meshes' geometry; the tail wags.
  const lerpN = (a, b, t) => a + (b - a) * t;
  function fishGeo(def, mut) {
    const key = def.id + (mut || ''); if (cache['f' + key]) return cache['f' + key];
    const B = new Builder(), T = new Builder(); if (mut) B.recolor = T.recolor = MUTCOL[mut];
    const [back, belly, fin, acc] = def.cols, L = def.look, gl = mut === 'gold' ? -0.35 : mut ? -0.16 : def.pat === 'glow' ? -0.55 : def.b === 4 ? -0.22 : -0.07, g = { j: 0.04, g: gl };
    const eye = (x, y, z, r, gg) => { for (const s of [1, -1]) { B.ball(x, y, z * s, r * 1.5, r * 1.5, r * 0.8, '#ffffff', { j: 0, g: gg || -0.1 }); B.recolor = null; B.ball(x + r * 0.12, y, (z + r * 0.35) * s, r * 0.8, r * 0.95, r * 0.5, mut === 'albino' ? '#d83a50' : '#15131f', { j: 0 }); if (mut) B.recolor = MUTCOL[mut]; } };
    let tx = -0.36; const ch = '#2b181c';
    // a smooth body through rings of [x, y, half height, half width]; paint(i, up) returns [colour, glow]
    const rings = (keys, n) => Array.from({ length: n + 1 }, (_, i) => { const u = i / n * (keys.length - 1), a = Math.min(keys.length - 2, Math.floor(u)), f = u - a, k = f * f * (3 - 2 * f); return keys[a].map((v, j) => v + (keys[a + 1][j] - v) * (j ? k : f)); });
    const tube = (s, paint, ring = 8) => { const P = (i, k) => { const an = k / ring * 6.2832 + 0.3927; return [s[i][0], s[i][1] + Math.cos(an) * s[i][2], Math.sin(an) * s[i][3]]; }; for (let i = 0; i < s.length - 1; i++) for (let k = 0; k < ring; k++) { const [c, e] = paint(i, Math.cos((k + 0.5) / ring * 6.2832 + 0.3927), k); B.quad(P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1), c, { j: 0.05, g: e === undefined ? gl : e }); } };
    const hot = e => ({ j: 0.03, g: mut ? -0.5 : e });
    if (L === 'spirit') { // the Tidewick Spirit: an antlered sea dragon carrying a candle flame
      const y = t => Math.sin(t * 8.4 + 0.9) * 0.1 * (0.3 + t * 0.9), X = t => 0.34 - t * 0.84, rr = t => 0.074 * (1 - 0.8 * t), N = 20, h = y(0);
      tube(Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [X(t), y(t), rr(t), rr(t) * 0.8]; }), (i, up) => up > 0.35 ? [i % 4 === 1 ? fin : back, gl] : up > -0.35 ? (i % 3 === 0 ? [acc, mut ? -0.5 : -1.7] : [back, gl]) : [belly, gl]);
      B.ball(0.37, h + 0.02, 0, 0.17, 0.15, 0.13, back, g).box(0.465, h + 0.005, 0, 0.15, 0.06, 0.08, back, g).box(0.45, h - 0.055, 0, 0.12, 0.022, 0.06, belly, { ...g, rz: -0.22 }).ball(0.54, h + 0.03, 0, 0.04, 0.035, 0.07, fin, g);
      for (const s of [1, -1]) { B.box(0.33, h + 0.15, 0.045 * s, 0.022, 0.2, 0.022, acc, { ...hot(-1.1), rz: 0.45 }).box(0.33, h + 0.2, 0.06 * s, 0.1, 0.018, 0.018, acc, { ...hot(-1.1), rz: 0.5 }).box(0.26, h + 0.24, 0.05 * s, 0.11, 0.018, 0.018, acc, { ...hot(-1.1), rz: -0.2 }); for (let k = 0; k < 4; k++) B.box(0.51 - k * 0.06, h - 0.06 - k * 0.028, (0.045 + k * 0.012) * s, 0.07, 0.012, 0.012, fin, { ...hot(-1), rz: 0.45 }); B.tri([0.32, h + 0.02, 0.06 * s], [0.2, h + 0.13, 0.13 * s], [0.24, h - 0.02, 0.07 * s], fin, hot(-0.6)); }
      for (let i = 0; i < 16; i++) { const t = 0.02 + i * 0.056, a = [X(t), y(t) + rr(t) * 0.8, 0], b = [X(t + 0.07), y(t + 0.07) + rr(t + 0.07) * 0.8, 0]; B.tri(a, [b[0] - 0.05, b[1] + 0.12 - t * 0.05 + (i % 2) * 0.04, 0], b, i % 2 ? fin : acc, hot(i % 2 ? -0.5 : -1.2)); }
      for (const [t, l] of [[0.16, 1], [0.5, 0.8]]) for (const s of [1, -1]) for (let k = 0; k < 3; k++) B.tri([X(t) - k * 0.025, y(t) - 0.02, rr(t) * 0.7 * s], [X(t) - k * 0.025 - 0.03, y(t) - 0.03, rr(t) * 0.7 * s], [X(t) - (0.06 + k * 0.09) * l, y(t) - (0.25 - k * 0.05) * l, (0.13 + k * 0.03) * s], k % 2 ? acc : fin, hot(-0.7));
      B.box(0.43, h + 0.13, 0, 0.014, 0.12, 0.014, back, { ...g, rz: -0.3 }).ball(0.45, h + 0.21, 0, 0.07, 0.07, 0.07, '#fff2b8', hot(-2.6)).cone(0.45, h + 0.28, 0, 0.03, 0.1, '#ffb13d', { ...hot(-2.8), n: 5 });
      eye(0.42, h + 0.045, 0.058, 0.026, -0.8); tx = X(1) + 0.01; const q = y(1);
      for (const [dy, l, c] of [[0.16, 0.26, fin], [0.02, 0.36, acc], [-0.13, 0.28, fin]]) T.tri([0.02, q + 0.015, 0], [-l, q + dy, 0.02], [0.02, q - 0.015, 0], c, hot(-0.9)).tri([-l * 0.4, q + dy * 0.4 + 0.03, 0], [-l * 1.15, q + dy * 1.4, -0.02], [-l * 0.5, q + dy * 0.3 - 0.02, 0], belly, hot(-0.7));
    } else if (L === 'ember') { // the Blazing Fish: cooled plates over a molten body, with wings and a tail of fire
      const s = rings([[0.42, 0.02, 0.05, 0.045], [0.33, 0.03, 0.135, 0.1], [0.2, 0.02, 0.19, 0.135], [0.06, 0, 0.19, 0.14], [-0.08, 0, 0.15, 0.11], [-0.22, 0, 0.09, 0.07], [-0.36, 0, 0.035, 0.03]], 15); s.forEach((q, i) => { const k = i % 2 ? 0.88 : 1.05; q[2] *= k; q[3] *= k; });
      tube(s, (i, up, k) => up < -0.4 ? [i % 2 ? acc : back, mut ? -0.5 : -1.8] : (i + (k % 2)) % 3 === 2 ? [k % 2 ? acc : back, mut ? -0.5 : -2.2] : [ch, 0]);
      B.cone(0.475, 0.055, 0, 0.05, 0.16, ch, { j: 0.04, n: 6, rz: -Math.PI / 2 - 0.12 }).box(0.43, -0.015, 0, 0.12, 0.035, 0.05, acc, hot(-2.6)).box(0.43, -0.06, 0, 0.14, 0.03, 0.07, ch, { j: 0.04, rz: -0.25 });
      for (const z of [1, -1]) { for (let k = 0; k < 2; k++) B.cone(0.26 - k * 0.07, 0.2 + k * 0.02, (0.05 + k * 0.03) * z, 0.028, 0.2, ch, { j: 0.04, n: 5, rz: 1.05, rx: 0.3 * z }).cone(0.19 - k * 0.07, 0.24 + k * 0.02, (0.06 + k * 0.03) * z, 0.014, 0.08, acc, { ...hot(-2.2), n: 4, rz: 1.05 });
        for (let k = 0; k < 6; k++) { const a = 0.75 - k * 0.3, l = 0.42 - Math.abs(k - 1.5) * 0.03, x = 0.1 - k * 0.022, y = 0.03 - k * 0.018, px = x - Math.cos(a) * l, py = y + Math.sin(a) * l, zz = (0.2 + k * 0.012) * z; B.tri([x + 0.035, y + 0.02, 0.12 * z], [px, py, zz], [x - 0.035, y - 0.035, 0.12 * z], fin, hot(-1)).tri([x + 0.02, y + 0.01, 0.128 * z], [lerpN(x, px, 0.66), lerpN(y, py, 0.66), zz + 0.012 * z], [x - 0.02, y - 0.02, 0.128 * z], k % 2 ? acc : back, hot(-2.3)); } }
      for (let i = 0; i < 8; i++) { const x = 0.24 - i * 0.07, y = 0.2 - Math.pow(i / 8, 1.6) * 0.15; B.tri([x + 0.05, y - 0.02, 0], [x - 0.07, y + 0.17 - i * 0.008, 0], [x - 0.04, y - 0.03, 0], fin, hot(-1.1)).tri([x + 0.03, y - 0.02, 0.008], [x - 0.04, y + 0.1, 0.008], [x - 0.02, y - 0.03, 0.008], acc, hot(-2.4)); }
      eye(0.35, 0.065, 0.085, 0.034, -2); tx = -0.35; for (let k = 0; k < 5; k++) { const a = (k - 2) * 0.36, l = 0.34 + (k === 2 ? 0.1 : k % 2 ? 0.02 : 0.05); T.tri([0.02, 0.03 - k * 0.012, 0], [-Math.cos(a) * l, Math.sin(a) * l, (k % 2) * 0.03], [0.02, 0.01 - k * 0.012, 0], fin, hot(-1.1)).tri([0, 0.02 - k * 0.01, 0.01], [-Math.cos(a) * l * 0.66, Math.sin(a) * l * 0.66, 0.02], [0, -0.005 - k * 0.006, 0.01], k % 2 ? back : acc, hot(-2.4)); }
    } else if (L === 'magma') { // the Volcanic Tiger Shark: a humped brute with a back of basalt and burning stripes
      const s = rings([[0.48, 0.01, 0.025, 0.045], [0.4, 0.015, 0.08, 0.095], [0.27, 0.03, 0.135, 0.13], [0.11, 0.04, 0.165, 0.14], [-0.06, 0.025, 0.135, 0.115], [-0.22, 0.005, 0.08, 0.07], [-0.38, 0, 0.03, 0.03]], 18);
      tube(s, (i, up) => up < -0.55 ? ['#7a3a2c', gl] : i > 3 && i % 3 === 1 && up < 0.8 ? [acc, mut ? -0.5 : -2.4] : [i % 2 ? back : ch, 0]);
      for (let i = 0; i < 9; i++) { const q = s[4 + i], a = 0.1 - Math.abs(i - 3) * 0.007; B.rock(q[0], q[1] + q[2] * 0.95, (i % 2 ? 0.03 : -0.03), a * 1.1, a * 1.2, a * 1.2, i % 2 ? '#3f2c30' : ch, { j: 0.08, rz: i }); if (i % 2) B.box(q[0] + 0.02, q[1] + q[2] * 0.86, 0.06, 0.05, 0.02, 0.03, acc, hot(-2.6)); }
      B.tri([0.16, 0.18, 0], [-0.07, 0.44, 0], [0.02, 0.16, 0], ch, { j: 0.05 }).tri([0.05, 0.17, 0], [-0.14, 0.36, 0], [-0.07, 0.13, 0], back, { j: 0.05 }).tri([-0.02, 0.15, 0], [-0.17, 0.27, 0], [-0.12, 0.1, 0], ch, { j: 0.05 }).box(0.0, 0.26, 0, 0.012, 0.16, 0.014, acc, { ...hot(-2.4), rz: 0.65 });
      for (const z of [1, -1]) { B.tri([0.2, -0.03, 0.12 * z], [-0.1, -0.24, 0.32 * z], [0.04, -0.05, 0.12 * z], ch, { j: 0.05 }).tri([0.12, -0.06, 0.135 * z], [-0.07, -0.2, 0.3 * z], [0.07, -0.06, 0.135 * z], acc, hot(-1.6)).tri([-0.18, -0.05, 0.05 * z], [-0.3, -0.15, 0.1 * z], [-0.26, -0.03, 0.04 * z], ch, { j: 0.05 }); for (let i = 0; i < 4; i++) B.box(0.25 - i * 0.026, 0, (0.131 + i * 0.002) * z, 0.009, 0.11, 0.012, acc, { ...hot(-2), rz: 0.15 }); B.cone(0.385, -0.1, 0.055 * z, 0.016, 0.12, '#fff0d8', { j: 0, n: 5, rz: Math.PI }); B.box(0.37, 0.09, 0.075 * z, 0.09, 0.025, 0.03, ch, { j: 0, rz: -0.3 }); }
      B.box(0.36, -0.065, 0, 0.17, 0.04, 0.13, '#ff8a2c', hot(-2)).box(0.34, -0.105, 0, 0.19, 0.03, 0.13, ch, { j: 0.04, rz: 0.1 }); for (let i = 0; i < 6; i++) for (const z of [1, -1]) B.cone(0.43 - i * 0.028, i % 2 ? -0.085 : -0.055, 0.066 * z, 0.01, 0.045, '#fff0d8', { j: 0, n: 4, rz: i % 2 ? 0 : Math.PI });
      eye(0.375, 0.06, 0.088, 0.024, -2.5); tx = -0.37; T.tri([0.03, 0.035, 0], [-0.22, 0.36, 0], [-0.08, 0.01, 0], ch, { j: 0.05 }).tri([0.03, -0.035, 0], [-0.17, -0.26, 0], [-0.08, -0.01, 0], ch, { j: 0.05 }).tri([0.03, 0.03, 0], [-0.08, 0.01, 0], [0.03, -0.03, 0], back, g).tri([-0.03, 0.08, 0.01], [-0.17, 0.28, 0.01], [-0.08, 0.06, 0.01], acc, hot(-2.2)).tri([-0.03, -0.06, 0.01], [-0.13, -0.2, 0.01], [-0.08, -0.05, 0.01], acc, hot(-2.2));
    } else if (L === 'goblin') { // the Goblin Shark: a blade of a snout over jaws that shoot forward
      tube(rings([[0.34, 0.01, 0.05, 0.05], [0.25, 0.005, 0.09, 0.08], [0.1, 0, 0.1, 0.085], [-0.06, 0, 0.085, 0.07], [-0.22, 0.005, 0.055, 0.045], [-0.36, 0.015, 0.03, 0.022], [-0.44, 0.02, 0.018, 0.014]], 14), (i, up) => [up > 0.3 ? back : up > -0.4 ? (i % 4 === 2 ? fin : back) : belly, gl]);
      B.ball(0.43, 0.06, 0, 0.42, 0.05, 0.11, back, g).ball(0.46, 0.042, 0, 0.32, 0.03, 0.08, belly, g).ball(0.3, 0.035, 0, 0.16, 0.12, 0.12, back, g);
      B.ball(0.35, -0.025, 0, 0.2, 0.05, 0.085, acc, g).ball(0.33, -0.115, 0, 0.22, 0.045, 0.08, fin, g).ball(0.27, -0.07, 0, 0.1, 0.11, 0.085, '#7a2438', { j: 0 }).box(0.33, -0.07, 0, 0.13, 0.05, 0.05, '#54162a', { j: 0 });
      for (let i = 0; i < 7; i++) for (const z of [1, -1]) B.cone(0.43 - i * 0.024, -0.058, 0.032 * z, 0.006, 0.055, '#ffffff', { j: 0, n: 4, rz: Math.PI + 0.15 }).cone(0.42 - i * 0.024, -0.09, 0.03 * z, 0.006, 0.05, '#ffffff', { j: 0, n: 4, rz: -0.15 });
      for (const z of [1, -1]) { for (let i = 0; i < 5; i++) B.box(0.2 - i * 0.022, -0.005, (0.083 + i * 0.001) * z, 0.008, 0.085, 0.01, acc, { j: 0, rz: 0.2 }); B.tri([0.13, -0.04, 0.07 * z], [-0.02, -0.13, 0.2 * z], [-0.05, -0.1, 0.16 * z], fin, g).tri([0.13, -0.04, 0.07 * z], [-0.05, -0.1, 0.16 * z], [0.02, -0.04, 0.07 * z], fin, g).tri([-0.16, -0.04, 0.03 * z], [-0.27, -0.13, 0.07 * z], [-0.25, -0.03, 0.03 * z], fin, g); }
      B.quad([0.06, 0.09, 0], [0, 0.17, 0], [-0.06, 0.17, 0], [-0.06, 0.08, 0], fin, g).quad([-0.16, 0.06, 0], [-0.22, 0.13, 0], [-0.27, 0.12, 0], [-0.26, 0.04, 0], fin, g).quad([-0.27, -0.02, 0], [-0.32, -0.1, 0], [-0.38, -0.09, 0], [-0.36, 0, 0], fin, g);
      eye(0.31, 0.06, 0.056, 0.016); tx = -0.43; T.quad([0.03, 0.035, 0], [-0.16, 0.14, 0], [-0.3, 0.17, 0], [-0.12, 0.02, 0], fin, g).quad([0.03, 0.005, 0], [0.03, 0.035, 0], [-0.12, 0.05, 0], [-0.12, 0.02, 0], back, g).tri([0.02, 0.01, 0], [-0.06, -0.06, 0], [-0.1, 0.02, 0], fin, g);
    } else if (L === 'kraken') { // the colossal squid: mantle, wide fins, one great eye a side, eight arms and two long hooks
      B.cone(-0.4, 0, 0, 0.12, 0.2, back, { ...g, rz: Math.PI / 2, n: 8 }).cyl(-0.17, 0, 0, 0.13, 0.12, 0.28, back, { ...g, rz: Math.PI / 2, n: 8 }).cyl(0.02, 0, 0, 0.1, 0.13, 0.14, back, { ...g, rz: Math.PI / 2, n: 8 }).ball(0.11, 0, 0, 0.16, 0.17, 0.17, belly, g);
      for (const s of [1, -1]) B.tri([-0.5, 0, 0], [-0.33, 0.24 * s, 0.04], [-0.16, 0.08 * s, 0], fin, g);
      for (let i = 0; i < 9; i++) B.ball(-0.4 + i * 0.05, Math.sin(i * 2.3) * 0.07, 0.1, 0.03, 0.03, 0.03, acc, { g: -0.9, j: 0 });
      for (let i = 0; i < 8; i++) { const an = i / 8 * 6.28, cy = Math.cos(an), cz = Math.sin(an); for (let k = 0; k < 4; k++) B.box(0.19 + k * 0.055, cy * (0.05 + k * 0.018) + Math.sin(k * 1.6 + i) * 0.012, cz * (0.05 + k * 0.018), 0.07, 0.034 - k * 0.006, 0.034 - k * 0.006, (i + k) % 2 ? fin : back, { ...g, rz: cy * 0.3 }); }
      for (const s of [1, -1]) { for (let k = 0; k < 6; k++) B.box(0.2 + k * 0.058, s * (0.03 + Math.sin(k * 0.7) * 0.05), 0.06, 0.066, 0.016, 0.016, belly, { ...g, rz: s * Math.cos(k * 0.7) * 0.4 }); B.box(0.54, s * 0.015, 0.06, 0.07, 0.045, 0.03, fin, g).cone(0.57, s * 0.04, 0.06, 0.012, 0.05, acc, { j: 0, n: 4 }); }
      eye(0.12, 0.02, 0.085, 0.034, -0.5); tx = -9;
    } else if (L === 'squid') {
      B.cone(-0.32, 0, 0, 0.17, 0.34, back, { ...g, rz: Math.PI / 2, n: 8 }).cyl(-0.02, 0, 0, 0.17, 0.13, 0.3, back, { ...g, rz: Math.PI / 2, n: 8 }).ball(0.17, 0, 0, 0.22, 0.24, 0.24, belly, g);
      for (const s of [1, -1]) B.tri([-0.46, 0, 0], [-0.2, 0.22 * s, 0.05], [-0.14, 0.1 * s, 0], fin, g);
      for (let i = 0; i < 6; i++) { const an = i / 6 * 6.28; B.box(0.36 + (i % 2) * 0.05, Math.cos(an) * 0.07, Math.sin(an) * 0.07, 0.3, 0.035, 0.035, i % 2 ? fin : back, { ...g, rz: Math.cos(an) * 0.35 }); }
      B.ball(-0.05, 0.02, 0.13, 0.1, 0.1, 0.08, acc, { g: -1.6, j: 0 }).ball(-0.2, -0.04, 0.1, 0.07, 0.07, 0.06, acc, { g: -1.6, j: 0 });
      eye(0.2, 0.03, 0.11, 0.05); tx = -9;
    } else if (L === 'jelly') {
      B.shape(flat('dome', () => new THREE.SphereGeometry(0.5, 9, 5, 0, 6.3, 0, 1.6)), 0, 0.05, 0, 0.72, 0.8, 0.72, back, { ...g, g: gl - 0.2 }).ball(0, 0.12, 0, 0.34, 0.34, 0.34, acc, { g: -1.3, j: 0 }).cyl(0, 0.04, 0, 0.36, 0.33, 0.06, fin, { ...g, n: 9 });
      for (let i = 0; i < 7; i++) { const an = i / 7 * 6.28, l = 0.45 + (i % 3) * 0.12; B.box(Math.cos(an) * 0.24, -l / 2, Math.sin(an) * 0.24, 0.035, l, 0.035, i % 2 ? belly : fin, g); }
      tx = -9;
    } else if (L === 'horse') {
      for (let i = 0; i < 12; i++) { const t = i / 11, a = t < 0.65 ? 0 : (t - 0.65) * 11, r = t < 0.65 ? 0.09 + Math.sin(t / 0.65 * 3.1) * 0.08 : 0.08 * (1.25 - t), x = t < 0.65 ? -0.06 - Math.sin(t / 0.65 * 3.1) * 0.08 : -0.06 + (1 - Math.cos(a)) * 0.09, y = t < 0.65 ? 0.26 - t * 0.75 : -0.23 - Math.sin(a) * 0.1 - (t - 0.65) * 0.14; B.ball(x, y, 0, r * 2.1, 0.15, r * 1.8, i % 3 === 1 ? acc : back, g); if (i < 8) B.ball(x + r * 0.7, y, 0, r * 1.1, 0.12, r * 1.3, belly, g); }
      B.ball(0.04, 0.38, 0, 0.24, 0.2, 0.18, back, g).box(0.2, 0.34, 0, 0.2, 0.06, 0.07, back, { ...g, rz: -0.25 }); for (let i = 0; i < 3; i++) B.cone(-0.06 + i * 0.05, 0.5, 0, 0.025, 0.1, acc, { ...g, n: 4 });
      B.tri([-0.15, 0.12, 0], [-0.34, 0.06, 0], [-0.16, -0.1, 0], fin, g); eye(0.07, 0.4, 0.075, 0.04); tx = -9;
    } else if (L === 'crab') {
      B.ball(0, 0.02, 0, 0.56, 0.3, 0.42, back, g).ball(0, -0.04, 0.02, 0.5, 0.22, 0.42, belly, g);
      for (const s of [1, -1]) { for (let i = 0; i < 3; i++) { B.box((0.28 + i * 0.03) * s, -0.04, -0.14 + i * 0.13, 0.22, 0.04, 0.04, fin, { ...g, rz: 0.5 * s }); B.box((0.38 + i * 0.03) * s, -0.1, -0.14 + i * 0.13, 0.04, 0.18, 0.04, fin, g); } B.box(0.3 * s, 0.06, 0.2, 0.2, 0.06, 0.06, back, { ...g, rz: 0.7 * s }).ball(0.42 * s, 0.17, 0.22, 0.2, 0.17, 0.12, back, g).box(0.47 * s, 0.26, 0.22, 0.05, 0.1, 0.05, acc, g); B.box(0.08 * s, 0.2, 0.12, 0.03, 0.1, 0.03, back, g).ball(0.08 * s, 0.27, 0.13, 0.07, 0.07, 0.07, '#15131f', { j: 0 }); }
      tx = -9;
    } else if (L === 'ray') {
      const ro = (x, y, z) => [x, y * 0.5 + z * 0.62, z * 0.75 - y * 0.6]; // tipped so its back faces the viewer
      const N = [0.46, 0, 0], K = [-0.36, 0, 0], top = [0.04, 0.12, 0], bot = [0.04, -0.08, 0], w1 = [0, 0.02, 0.52], w2 = [0, 0.02, -0.52], h1 = [0.26, 0.04, 0.26], h2 = [0.26, 0.04, -0.26], b1 = [-0.24, 0.02, 0.26], b2 = [-0.24, 0.02, -0.26];
      const R = (p, q, r, col) => B.tri(ro(...p), ro(...q), ro(...r), col, g);
      for (const [n1, w, b0] of [[h1, w1, b1], [h2, w2, b2]]) { R(N, n1, top, back); R(n1, w, top, fin); R(w, b0, top, fin); R(b0, K, top, back); R(N, n1, bot, belly); R(n1, w, bot, belly); R(w, b0, bot, belly); R(b0, K, bot, belly); }
      for (const [x, z] of [[0.1, 0.16], [-0.08, 0.2], [0.02, -0.18], [-0.12, -0.14], [-0.02, 0.02], [0.18, 0.02]]) { const q = ro(x, 0.1 - Math.abs(z) * 0.12, z); B.ball(q[0], q[1] - 0.02, q[2] + 0.05, 0.07, 0.07, 0.05, acc, { j: 0, g: def.pat === 'glow' ? -1.5 : gl }); }
      for (const s of [1, -1]) { const q = ro(0.32, 0.1, 0.08 * s); B.ball(q[0], q[1], q[2], 0.07, 0.07, 0.07, '#15131f', { j: 0 }); }
      B.box(-0.52, 0, -0.02, 0.36, 0.03, 0.03, back, g); tx = -9;
    } else {
      const [H, W, pp, stalk] = FORM[L] || FORM.std, eel = L === 'eel' || L === 'spirit', st = eel ? 12 : 9, ring = 8, half = eel ? 0.5 : 0.4;
      const rad = t => Math.max(t > 0.5 ? stalk * (t < 0.98 ? 1 : 0.7) : 0.12, Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t * 0.94 + 0.04), pp)), L === 'moon' ? 0.5 : 0.72));
      const wav = t => eel ? Math.sin(t * 7) * 0.08 * (0.3 + t) : 0;
      const pt = (i, k) => { const t = i / st, an = k / ring * 6.2832 + 0.3927, r = i === 0 ? 0.25 * rad(0.06) : rad(t); return [half - t * half * 2, Math.cos(an) * r * H / 2 + wav(t), Math.sin(an) * r * W / 2]; };
      for (let i = 0; i < st; i++) for (let k = 0; k < ring; k++) {
        const mid = Math.cos((k + 0.5) / ring * 6.2832 + 0.3927), t = (i + 0.5) / st; let col = mid > 0.3 ? back : mid > -0.35 ? (def.pat === 'line' ? acc : back) : belly, gg = gl;
        if (def.pat === 'stripes' && i % 2 === 1 && i > 1 && mid > -0.35) col = acc;
        if (def.pat === 'lava' && i % 2 === 1 && mid > -0.6) { col = acc; gg = -2.2; }
        if (def.pat === 'bands' && (i === 2 || i === 5) && mid > -0.9) col = acc;
        if (def.pat === 'spots' && mid > -0.2 && i > 1 && (i * 3 + k * 5) % 7 < 2) col = acc;
        if (def.pat === 'glowline' && mid <= 0.3 && mid > -0.35) { col = acc; gg = -1.3; }
        if (L === 'koi' && mid > -0.2 && (i === 1 || i === 4 || i === 5)) col = fin;
        B.quad(pt(i, k), pt(i + 1, k), pt(i + 1, k + 1), pt(i, k + 1), col, { j: 0.05, g: gg });
      }
      B.tri(pt(0, 0), pt(0, 2), pt(0, 4), belly, g).tri(pt(0, 0), pt(0, 4), pt(0, 6), belly, g);
      const hy = H / 2, big = L === 'angel' || L === 'crown' || L === 'leaf' ? 1.6 : L === 'eel' ? 0.5 : 1;
      const eyR = eel ? 0.035 : L === 'fang' || L === 'angler' ? 0.04 : 0.032 + H * 0.06;
      eye(half - 0.15, hy * 0.25 + wav(0.12), W * 0.36, eyR);
      // fins
      if (L === 'shark' || L === 'hammer' || L === 'goblin') B.tri([0.08, hy * 0.85, 0], [-0.12, hy + 0.2, 0], [-0.1, hy * 0.7, 0], fin, g).tri([-0.26, hy * 0.4, 0], [-0.34, hy * 0.4 + 0.09, 0], [-0.33, hy * 0.2, 0], fin, g);
      else if (eel) for (let i = 1; i < 11; i++) { const t = i / 12, t2 = t + 1 / 12, y = u => H * rad(u) * 0.45 + wav(u); B.quad([half - t * 2 * half, y(t), 0], [half - t * 2 * half - 0.02, y(t) + (L === 'spirit' ? 0.15 + (i % 2) * 0.06 : 0.06), 0], [half - t2 * 2 * half - 0.02, y(t2) + (L === 'spirit' ? 0.21 - (i % 2) * 0.06 : 0.06), 0], [half - t2 * 2 * half, y(t2), 0], fin, g); }
      else if (L === 'bill') B.quad([0.24, hy * 0.75, 0], [0.2, hy + 0.2, 0], [-0.16, hy + 0.12, 0], [-0.22, hy * 0.5, 0], fin, g).cone(0.6, -0.01, 0, 0.03, 0.46, acc, { ...g, rz: -Math.PI / 2, n: 5 });
      else B.quad([0.14, hy * 0.85, 0], [0.02, hy + 0.1 * big, 0], [-0.22, hy * 0.7 + 0.07 * big, 0], [-0.26, hy * 0.4, 0], fin, g);
      if (!eel) B.tri([-0.06, -hy * 0.8, 0], [-0.2, -hy - 0.07 * big, 0], [-0.26, -hy * 0.35, 0], fin, g);
      for (const s of [1, -1]) if (!eel) B.tri([0.12, -0.02, W * 0.42 * s], [-0.06, -0.05 - 0.04 * big, (W * 0.5 + 0.1) * s], [0.02, -0.12 - 0.04 * big, (W * 0.45 + 0.04) * s], fin, g);
      if (L === 'hammer') { B.box(0.37, 0.01, 0, 0.1, 0.07, 0.5, back, g); for (const s of [1, -1]) B.ball(0.39, 0.02, 0.25 * s, 0.07, 0.07, 0.05, '#15131f', { j: 0 }); }
      if (def.beast) { // gills, jaws and long side fins
        for (const s of [1, -1]) { for (let i = 0; i < 4; i++) B.box(0.2 - i * 0.022, -0.005, W * 0.485 * s, 0.007, 0.07, 0.012, acc, { j: 0 }); B.tri([0.12, -0.03, W * 0.42 * s], [-0.1, -0.14, (W * 0.5 + 0.17) * s], [0.0, -0.05, W * 0.45 * s], fin, g); }
        const jx = L === 'goblin' ? 0.36 : L === 'hammer' ? 0.29 : 0.33, jy = L === 'goblin' ? -0.065 : -hy * 0.36; B.box(jx, jy, 0, 0.13, 0.022, W * 0.5, '#3a1420', { j: 0 }); for (let i = 0; i < 5; i++) for (const s of [1, -1]) B.cone(jx + 0.055 - i * 0.026, jy + (i % 2 ? 0.012 : -0.012), W * 0.25 * s, 0.008, 0.032, '#ffffff', { j: 0, n: 4, rz: i % 2 ? Math.PI : 0 });
        if (L === 'goblin') B.box(0.46, 0.035, 0, 0.26, 0.028, 0.07, back, { ...g, rz: 0.06 }).cone(0.62, 0.044, 0, 0.026, 0.12, back, { ...g, rz: -Math.PI / 2 + 0.06, n: 5 }).box(0.4, -0.085, 0, 0.12, 0.03, W * 0.45, belly, g);
      }
      if (L === 'mola') B.tri([-0.12, hy * 0.7, 0], [-0.34, hy + 0.36, 0], [-0.34, hy * 0.5, 0], fin, g).tri([-0.12, -hy * 0.7, 0], [-0.34, -hy - 0.34, 0], [-0.34, -hy * 0.5, 0], fin, g);
      if (L === 'lion') { for (let i = 0; i < 8; i++) { const x = 0.2 - i * 0.058; B.box(x - 0.04, hy * 0.8 + 0.13, 0, 0.02, 0.34 - Math.abs(i - 3) * 0.025, 0.02, i % 2 ? acc : fin, { ...g, rz: 0.35 }); } for (const s of [1, -1]) for (let i = 0; i < 6; i++) B.box(0.02 - i * 0.05, -0.06 - i * 0.028, (W * 0.5 + 0.09) * s, 0.34, 0.022, 0.02, i % 2 ? acc : fin, { ...g, rz: 0.5 + i * 0.22, ry: 0.35 * s }); }
      if (L === 'spirit') { for (const s of [1, -1]) { B.box(0.36, 0.14, 0.04 * s, 0.02, 0.2, 0.02, acc, { g: -1.2, j: 0, rz: 0.5 }).box(0.36, 0.22, 0.05 * s, 0.1, 0.02, 0.02, acc, { g: -1.2, j: 0, rz: 0.4 }); B.box(0.5, -0.1, 0.05 * s, 0.02, 0.22, 0.015, acc, { g: -1.2, j: 0, rz: -0.5 }); B.tri([0.2, -0.03, 0.05 * s], [0.02, -0.26, 0.2 * s], [0.06, -0.04, 0.05 * s], fin, g).tri([-0.14, 0, 0.04 * s], [-0.34, -0.2, 0.16 * s], [-0.26, 0, 0.03 * s], fin, g); } for (let i = 0; i < 5; i++) B.ball(0.3 - i * 0.16, wav(0.2 + i * 0.16) + 0.01, 0.07, 0.05, 0.05, 0.04, acc, { g: -2.2, j: 0 }); }
      if (L === 'angel') B.tri([0, hy, 0], [-0.3, hy + 0.34, 0], [-0.16, hy * 0.6, 0], fin, g).tri([0, -hy, 0], [-0.3, -hy - 0.3, 0], [-0.16, -hy * 0.6, 0], fin, g);
      if (L === 'leaf') for (const [x, y, s] of [[0.2, hy, 1], [-0.02, hy, 1.2], [-0.2, hy * 0.6, 1], [0.1, -hy, -1.1], [-0.14, -hy, -1]]) B.quad([x, y, 0], [x + 0.05, y + 0.12 * s, 0.03], [x - 0.07, y + 0.2 * s, 0], [x - 0.08, y + 0.06 * s, -0.03], acc, g);
      if (L === 'crown') { for (let i = 0; i < 4; i++) B.cone(0.22 - i * 0.07, hy * 0.82 + 0.07, 0, 0.026, 0.17, acc, { ...g, g: -0.8 }); for (const s of [1, -1]) B.box(0.36, -0.06, W * 0.3 * s, 0.03, 0.16, 0.02, acc, { ...g, rz: 0.5 }); }
      if (L === 'cat' || def.id === 'koi' || L === 'koi') for (const s of [1, -1]) B.box(0.38, -hy * 0.45, W * 0.3 * s, 0.15, 0.016, 0.016, acc, { ...g, rz: -0.6, ry: 0.5 * s });
      if (L === 'puff') for (let i = 0; i < 16; i++) { const an = i * 2.4, yy = 1 - i / 8, rr = Math.sqrt(1 - Math.min(1, yy * yy)); B.cone(Math.cos(an) * rr * 0.3, yy * hy * 1.02, Math.sin(an) * rr * W * 0.5, 0.018, 0.1, acc, { ...g, rz: -Math.cos(an) * rr * 1.5 + (yy < 0 ? Math.PI : 0), n: 4 }); }
      if (L === 'fang' || L === 'angler') { B.box(half - 0.07, -hy * 0.42, 0, 0.2, 0.05, W * 0.6, '#120c16', { j: 0 }); for (let i = 0; i < 4; i++) for (const s of [1, -1]) B.cone(half - 0.02 - i * 0.045, -hy * 0.42 + (i % 2 ? 0.05 : -0.04), W * 0.3 * s, 0.013, 0.1, '#f7f0da', { j: 0, n: 4, rz: i % 2 ? Math.PI : 0 }); }
      if (L === 'angler') B.box(0.2, hy + 0.08, 0, 0.025, 0.2, 0.025, fin, { ...g, rz: -0.4 }).box(0.32, hy + 0.16, 0, 0.2, 0.02, 0.02, fin, g).ball(0.43, hy + 0.11, 0, 0.11, 0.11, 0.11, acc, { g: -3, j: 0 });
      if (L === 'moon') { for (const [x, y, r] of [[0.1, 0.2, 0.15], [-0.12, -0.05, 0.2], [0.06, -0.24, 0.11], [-0.18, 0.26, 0.09]]) B.ball(x, y, W * 0.42, r, r, 0.06, fin, { ...g, g: -0.3 }); tx = -0.38; }
      const th = L === 'spirit' ? 0.3 : L === 'mola' ? 0.3 : L === 'hammer' || L === 'shark' || L === 'bill' ? 0.28 : L === 'goblin' ? 0.2 : L === 'angel' || L === 'crown' || L === 'koi' ? 0.24 : L === 'eel' ? 0.07 : 0.17, tl = L === 'eel' ? 0.1 : L === 'mola' ? 0.07 : L === 'spirit' ? 0.42 : L === 'koi' || L === 'angel' ? 0.3 : 0.2; tx = -half + 0.03;
      const ty = wav(1), g2 = def.pat === 'glowline' ? { ...g, g: -0.9 } : g;
      T.tri([0.02, ty + 0.02, 0], [-tl, ty + th, 0], [-tl * 0.5, ty, 0], fin, g2).tri([0.02, ty - 0.02, 0], [-tl, ty - th * 0.9, 0], [-tl * 0.5, ty, 0], fin, g2).tri([0.02, ty + 0.03, 0], [-tl * 0.5, ty, 0], [0.02, ty - 0.03, 0], fin, g2);
    }
    if (mut === 'tiger') { // dark stripes wrap around the body and the tail
      for (const [b, off] of [[B, 0], [T, 0.45]]) for (let i = 0; i < b.p.length; i += 9) { const x = (b.p[i] + b.p[i + 3] + b.p[i + 6]) / 3 + off, y = (b.p[i + 1] + b.p[i + 4] + b.p[i + 7]) / 3, f = x * 5.4 + Math.abs(y) * 1.1 + 9; if (f - Math.floor(f) < 0.4 && b.c[i] > 0.35 && b.c[i + 2] < 0.6) for (let k = 0; k < 9; k += 3) { b.c[i + k] = 0.03; b.c[i + k + 1] = 0.018; b.c[i + k + 2] = 0.014; } }
    }
    return cache['f' + key] = { body: B.geo(), tail: tx > -5 ? T.geo() : null, tx };
  }
  const fishLen = (def, ratio) => def.beast ? def.size * Math.cbrt(ratio) : Math.min(5.6, 0.5 + 0.36 * Math.pow(def.kg, 0.4) * Math.cbrt(ratio)) * (def.look === 'eel' ? 1.5 : def.look === 'spirit' ? 1.45 : 1);
  function fishMesh(def, mut) {
    const g = new THREE.Group(), body = new THREE.Mesh(undefined, world), tail = new THREE.Mesh(undefined, world); g.add(body, tail); body.castShadow = true; g.userData = { body, tail };
    g.setFish = (d, m) => { const q = fishGeo(d, m); body.geometry = q.body; tail.visible = !!q.tail; if (q.tail) { tail.geometry = q.tail; tail.position.x = q.tx; } g.def = d; };
    g.wag = (t, amt) => { const L = g.def.look; tail.rotation.y = Math.sin(t) * 0.75 * amt; body.rotation.y = Math.sin(t - 1) * 0.12 * amt; if (L === 'horse') body.rotation.z = Math.sin(t * 0.3) * 0.1; else body.rotation.z = 0; if (L === 'jelly' || L === 'squid' || L === 'kraken') { const k = 1 + Math.sin(t * 0.45) * 0.12; body.scale.set(L !== 'jelly' ? k : 1 / k, L === 'jelly' ? k : 1, 1 / k); } else if (L === 'ray') body.scale.set(1, 1 + Math.sin(t * 0.4) * 0.3, 1); else body.scale.set(1, 1, 1); };
    if (def) g.setFish(def, mut); return g;
  }

  // ---- boats, facing +x ----------------------------------------------------
  function hull(B, L, W, H, col, trim, inner) {
    const n = 10, half = t => W / 2 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 0.86) / 1.14, 2.6)), 0.6) + 0.04, rim = t => H * 0.5 + Math.pow(Math.abs(t * 2 - 0.9), 3) * H * 0.4, keel = t => -H * 0.55 + Math.pow(Math.max(0, t * 2 - 1.1), 2) * H * 0.9;
    for (let i = 0; i < n; i++) {
      const t = i / n, u = (i + 1) / n, x = -L / 2 + t * L, y = -L / 2 + u * L;
      for (const s of [1, -1]) {
        const A = [x, rim(t), half(t) * s], Bq = [y, rim(u), half(u) * s], m1 = [x, (rim(t) + keel(t)) * 0.4, half(t) * 0.92 * s], m2 = [y, (rim(u) + keel(u)) * 0.4, half(u) * 0.92 * s], C = [y, keel(u), half(u) * 0.35 * s], D = [x, keel(t), half(t) * 0.35 * s];
        B.quad(A, Bq, m2, m1, col, { j: 0.02 }); B.quad(m1, m2, C, D, trim, { j: 0.02 });
        B.box((x + y) / 2, (rim(t) + rim(u)) / 2 + 0.02, (half(t) + half(u)) / 2 * s, L / n + 0.05, 0.07, 0.09, inner, { j: 0.03, rz: Math.atan2(rim(u) - rim(t), L / n), ry: -Math.atan2((half(u) - half(t)) * s, L / n) });
      }
      B.quad([x, 0.02, half(t) * 0.9], [y, 0.02, half(u) * 0.9], [y, 0.02, -half(u) * 0.9], [x, 0.02, -half(t) * 0.9], inner, { j: 0.1 });
      B.quad([x, keel(t), half(t) * 0.35], [y, keel(u), half(u) * 0.35], [y, keel(u), -half(u) * 0.35], [x, keel(t), -half(t) * 0.35], trim, { j: 0 });
    }
    B.quad([-L / 2, rim(0), half(0)], [-L / 2, rim(0), -half(0)], [-L / 2, keel(0), -half(0) * 0.35], [-L / 2, keel(0), half(0) * 0.35], col, { j: 0 });
  }
  const lamp = (B, x, y, z, s = 1) => B.box(x, y, z, 0.16 * s, 0.2 * s, 0.16 * s, '#ffd98a', { g: 4, j: 0 }).box(x, y + 0.13 * s, z, 0.22 * s, 0.06 * s, 0.22 * s, '#2c2a33', { j: 0 }).box(x, y - 0.12 * s, z, 0.2 * s, 0.05 * s, 0.2 * s, '#2c2a33', { j: 0 });
  const ringBuoy = (B, x, y, z) => { for (let i = 0; i < 8; i++) { const an = i / 8 * 6.283; B.box(x + Math.cos(an) * 0.17, y + Math.sin(an) * 0.17, z, 0.14, 0.11, 0.08, i % 2 ? '#ffffff' : '#e0563f', { rz: an + 1.57, j: 0 }); } };
  // stand: where the sailor stands; tip: how the deck sits above the waterline
  const BOAT = [
    () => { const B = new Builder(); hull(B, 3.4, 1.35, 0.85, '#c9503c', '#8a3328', '#d9b27a'); B.box(-0.2, 0.2, 0, 0.35, 0.08, 1.1, '#b98a52').box(0.9, 0.24, 0, 0.3, 0.08, 0.8, '#b98a52').box(1.35, 0.75, 0, 0.06, 0.8, 0.06, '#6a4a30'); lamp(B, 1.35, 1.15, 0); return { B, len: 3.4, deck: 0.05, stand: -0.15, lamp: [1.35, 1.15, 0.3], row: true, prow: 0.75 }; },
    () => { const B = new Builder(); hull(B, 4.3, 1.6, 1.05, '#3f8fa8', '#f2ead8', '#d9b27a'); B.box(0.75, 0.5, 0, 0.5, 0.75, 0.9, '#f2ead8').box(0.95, 0.98, 0, 0.1, 0.36, 0.9, '#a9dcea', { rz: 0.25, j: 0 }).box(0.6, 0.92, 0, 0.22, 0.08, 0.7, '#6a4a30'); B.box(-2.2, 0.45, 0, 0.34, 0.5, 0.4, '#2c2f3a', { j: 0 }).box(-2.25, 0.74, 0, 0.42, 0.12, 0.46, '#e0563f', { j: 0 }).box(-2.22, -0.1, 0, 0.12, 0.7, 0.14, '#2c2f3a'); B.box(1.6, 0.85, 0, 0.06, 0.7, 0.06, '#6a4a30'); lamp(B, 1.6, 1.25, 0); ringBuoy(B, 0.75, 0.5, 0.49); return { B, len: 4.3, deck: 0.05, stand: 0.05, lamp: [1.6, 1.25, 0.3], motor: -2.2, prow: 1.1 }; },
    () => { const B = new Builder(); hull(B, 6.6, 2.2, 1.5, '#2f7d5b', '#c9503c', '#c9a06a');
      B.box(1.35, 0.95, 0, 1.5, 1.8, 1.5, '#f4ead2').box(1.35, 1.95, 0, 1.9, 0.14, 1.85, '#c9503c').box(1.45, 1.35, 0.76, 0.9, 0.55, 0.04, '#ffe0a0', { g: 1.6, j: 0 }).box(1.45, 1.35, 0.79, 0.06, 0.55, 0.03, '#6a4a30').box(2.11, 1.35, 0, 0.04, 0.55, 1.1, '#bfe6ee', { g: 0.8, j: 0 });
      B.box(-1.6, 1.7, 0, 0.12, 3.3, 0.12, '#7a5636').box(-2.1, 2.7, 0, 1.5, 0.09, 0.09, '#7a5636', { rz: 0.5 }).box(-2.6, 0.45, 0.5, 0.7, 0.6, 0.6, '#d98a3c').box(-2.6, 0.76, 0.5, 0.76, 0.05, 0.66, '#a8642a').cyl(1, 2.25, -0.4, 0.14, 0.16, 0.7, '#2c2f3a').cyl(1, 2.5, -0.4, 0.17, 0.17, 0.14, '#e8b84a'); lamp(B, -1.6, 3.3, 0.12, 1.3); lamp(B, 2.2, 1.9, 0.5); ringBuoy(B, 0.82, 0.8, 0.8); return { B, len: 6.6, deck: 0.05, stand: -0.35, lamp: [-1.6, 3.2, 0.4], lamp2: [2.4, 1.8, 0.8], motor: -3.2, smoke: [1, 2.75, -0.4], prow: 1.2 }; },
    () => { const B = new Builder(); hull(B, 8, 2.4, 1.7, '#2a2f55', '#48c9bd', '#8a6a52');
      B.box(1.3, 1.0, 0, 2.2, 1.9, 1.6, '#e6e2f0').box(1.2, 2.02, 0, 2.6, 0.16, 1.95, '#2a2f55').box(1.0, 2.55, 0, 1.3, 0.95, 1.3, '#e6e2f0').box(1.0, 3.08, 0, 1.6, 0.13, 1.6, '#2a2f55').box(1.1, 2.62, 0.66, 0.9, 0.42, 0.04, '#9ff5ea', { g: 1.8, j: 0 });
      for (const x of [0.7, 1.4, 2.0]) B.ball(x, 1.15, 0.8, 0.4, 0.4, 0.08, '#ffe0a0', { g: 1.8, j: 0 });
      B.box(-1.9, 2.1, 0, 0.12, 4.1, 0.12, '#4a4460').box(-2.6, 3.3, 0, 1.9, 0.09, 0.09, '#4a4460', { rz: 0.4 }).box(1, 3.7, 0, 0.08, 1.2, 0.08, '#4a4460').box(0.8, 4.0, 0, 0.5, 0.24, 0.03, '#ff6f52', { j: 0 }).box(-3.1, 0.5, 0.5, 0.8, 0.7, 0.7, '#48c9bd').box(-3.1, 0.87, 0.5, 0.86, 0.05, 0.76, '#2f8f88'); lamp(B, -1.9, 4.15, 0.12, 1.5); lamp(B, 2.75, 2.0, 0.5, 1.3); ringBuoy(B, -0.2, 0.55, 1.18); return { B, len: 8, deck: 0.05, stand: -0.75, lamp: [-1.9, 4, 0.4], lamp2: [3, 1.9, 0.9], motor: -3.9, prow: 1.4 }; },
    () => { const B = new Builder(); hull(B, 2.9, 1.05, 0.8, '#f4f7fa', '#ff6f52', '#2c2f3a');
      B.box(-0.5, 0.55, 0, 1.05, 0.26, 0.4, '#2c2f3a', { j: 0 }).box(-1.02, 0.72, 0, 0.2, 0.2, 0.36, '#2c2f3a', { j: 0 }).box(0.5, 0.52, 0, 0.8, 0.36, 0.62, '#ff6f52', { rz: -0.18, j: 0 }).box(0.5, 0.71, 0, 0.6, 0.04, 0.2, '#ffd24f', { rz: -0.18, j: 0 }).box(0.3, 0.86, 0, 0.1, 0.4, 0.1, '#2c2f3a', { rz: 0.35, j: 0 }).box(0.22, 1.05, 0, 0.08, 0.08, 0.86, '#2c2f3a', { j: 0 }).box(0.5, 0.92, 0, 0.05, 0.26, 0.5, '#9fe3f2', { rz: 0.6, g: -0.2, j: 0 });
      for (const s of [1, -1]) B.box(0, 0.2, 0.53 * s, 1.5, 0.09, 0.05, '#2fb8d8', { g: 0.6, j: 0 }); B.box(-1.5, 0.12, 0, 0.16, 0.2, 0.3, '#2c2f3a', { j: 0 }); lamp(B, 1.0, 0.62, 0, 0.8); return { B, len: 2.9, deck: 0.05, stand: -0.42, lamp: [1.3, 0.8, 0.4], motor: -1.5, prow: 0.7, jet: true }; },
    () => { const B = new Builder(), c = '#f2b632', d = '#c98a1e'; B.cyl(0, -0.1, 0, 0.78, 0.78, 2.6, c, { rz: Math.PI / 2, n: 10, j: 0.02 }).ball(1.3, -0.1, 0, 1.5, 1.56, 1.56, c, { j: 0.02 }).cone(-1.85, -0.1, 0, 0.76, 1.2, d, { rz: Math.PI / 2, n: 10, j: 0.02 });
      for (const x of [-0.9, 0, 0.9]) B.cyl(x, -0.1, 0, 0.81, 0.81, 0.09, d, { rz: Math.PI / 2, n: 10, j: 0 }); for (const x of [-0.45, 0.45, 1.25]) B.cyl(x, 0, 0.74, 0.25, 0.25, 0.1, '#7a5a2a', { rx: 1.57, n: 9, j: 0 }).cyl(x, 0, 0.79, 0.18, 0.18, 0.08, '#bff2f5', { rx: 1.57, n: 9, g: -0.7, j: 0 });
      B.cyl(-0.1, 0.78, 0, 0.6, 0.66, 0.5, d, { n: 10, j: 0.02 }).cyl(-0.1, 1.04, 0, 0.66, 0.66, 0.08, '#7a5a2a', { n: 10, j: 0 }); B.quad([-1.2, 0.5, 0], [-2.1, 1.1, 0], [-2.3, 1.1, 0], [-2.1, 0.1, 0], d).quad([-1.5, -0.5, 0], [-2.1, -1, 0], [-2.3, -1, 0], [-2.1, -0.2, 0], d).box(0.4, -0.2, 0.86, 0.8, 0.06, 0.4, d, { rz: 0.1 }); for (let i = 0; i < 3; i++) B.box(-2.5, -0.1 + Math.cos(i * 2.1) * 0.25, Math.sin(i * 2.1) * 0.25, 0.08, 0.42, 0.16, '#7a5a2a', { rx: i * 2.1, j: 0 });
      lamp(B, 1.9, 0.3, 0.3, 1.2); return { B, len: 4.6, deck: 0.5, stand: -0.1, lamp: [2.4, 0.2, 0.7], motor: -2.5, prow: 0.8, sub: true }; },
  ];
  function boat(i) { const d = BOAT[i](), g = new THREE.Group(); g.add(mesh(d.B)); if (d.row) { g.oars = [1, -1].map(s => { const o = new THREE.Group(); o.position.set(0.15, 0.5, 0.62 * s); o.add(mesh(new Builder().box(-0.1, -0.12, 0.45 * s, 0.06, 0.06, 1.5, '#b98a52').box(-0.1, -0.12, 1.2 * s, 0.22, 0.04, 0.4, '#e0563f'))); g.add(o); return o; }); } delete d.B; g.info = d; if (d.sub) { const gl = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xbff2f5, transparent: true, opacity: 0.2, depthWrite: false })); gl.position.set(-0.1, 1.72, 0); gl.scale.set(0.95, 1.05, 0.8); gl.renderOrder = 4; g.add(gl); } return g; }

  // ---- rod: five joints that bend ------------------------------------------
  function rod(i) {
    if (i === 6) return grapple(); const R = TW.RODS[i], root = new THREE.Group(), joints = []; let at = root; const n = 5, l = 0.42;
    for (let k = 0; k < n; k++) { const j = new THREE.Group(); j.position.x = k ? l : 0; const w = 0.085 - k * 0.013; const B = new Builder().box(l / 2, 0, 0, l, w, w, k % 2 ? R.col[1] : R.col[0], { j: 0, g: i === 5 && k > 2 ? -1 : i === 7 && k % 2 ? -1.6 : 0 }); if (i === 7) { B.box(l * 0.8, w * 0.75, 0, 0.09, 0.1, 0.05, '#ffb13d', { g: -2, j: 0, rz: 0.6 }); if (!k) B.ball(0.2, -0.1, 0.08, 0.15, 0.15, 0.08, '#ffd24f', { g: -2, j: 0 }); } if (!k) B.box(-0.08, 0, 0, 0.3, 0.11, 0.11, '#3a2c28', { j: 0 }).cyl(0.2, -0.1, 0, 0.09, 0.09, 0.12, '#d8dbe2', { rx: 1.57, j: 0 }); j.add(mesh(B)); at.add(j); joints.push(j); at = j; }
    if (i === 8) { const c = new Builder(); for (let q = 0; q < 4; q++) c.ball(0.3 + Math.cos(q * 1.571 + 0.785) * 0.07, 0.12 + Math.sin(q * 1.571 + 0.785) * 0.07, 0.06, 0.11, 0.11, 0.05, '#5fd06a', { g: -0.7, j: 0.05 }); c.box(0.3, 0.12, 0.09, 0.05, 0.05, 0.03, '#f2d24a', { g: -1, j: 0 }); joints[0].add(mesh(c)); }
    const tip = new THREE.Object3D(); tip.position.x = l; at.add(tip); root.joints = joints; root.tip = tip; return root;
  }

  const claw = B => { B.cyl(0.1, 0, 0, 0.06, 0.08, 0.26, '#b9c2cc', { rz: Math.PI / 2, n: 6, j: 0 }); for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + 0.5, y = Math.cos(a), z = Math.sin(a); B.box(0.26, y * 0.1, z * 0.1, 0.22, 0.06, 0.06, '#d8dee6', { rz: y * 0.7, j: 0 }).box(0.36, y * 0.17, z * 0.17, 0.08, 0.06, 0.06, '#d8dee6', { rz: -y * 0.4, j: 0 }).cone(0.3, y * 0.2, z * 0.2, 0.04, 0.14, '#ff5a44', { rz: Math.PI / 2, n: 4, j: 0 }); } return B; };
  function grapple() { // the Beast Hunter: a thick launcher that hardly bends, with a claw in the mouth
    const root = new THREE.Group(), joints = []; let at = root; const l = 0.3;
    for (let k = 0; k < 5; k++) {
      const j = new THREE.Group(), B = new Builder(), w = [0.2, 0.22, 0.18, 0.17, 0.2][k]; j.position.x = k ? l : 0; B.box(l / 2, 0, 0, l + 0.01, w, w, ['#4a4f5c', '#b8352f', '#4a4f5c', '#5d6472', '#2f333d'][k], { j: 0 });
      if (!k) B.box(-0.2, -0.06, 0, 0.34, 0.2, 0.14, '#6a4630', { j: 0 }).box(0.06, -0.2, 0, 0.1, 0.24, 0.1, '#2f333d', { j: 0 }); if (k === 1) B.cyl(0.12, -0.2, 0, 0.17, 0.17, 0.22, '#d9a441', { rx: 1.57, n: 10, j: 0 }).cyl(0.12, -0.2, 0.13, 0.07, 0.07, 0.06, '#2f333d', { rx: 1.57, j: 0 }); if (k === 3) B.box(0.1, 0.12, 0, 0.1, 0.08, 0.04, '#ffd24f', { g: 0.6, j: 0 }); if (k === 4) claw(B);
      j.add(mesh(B)); at.add(j); joints.push(j); at = j;
    }
    const tip = new THREE.Object3D(); tip.position.x = l + 0.1; at.add(tip); root.joints = joints; root.tip = tip; root.stiff = 0.22; return root;
  }
  const clawMesh = () => mesh(claw(new Builder()), false);

  // ---- treasure and items --------------------------------------------------
  function chest(big) {
    const g = new THREE.Group(), lid = new THREE.Group(), w = big ? 1.25 : 1, c = big ? '#5a3f7a' : '#8a5a34', m = '#f2c94a';
    g.add(mesh(new Builder().box(0, 0.26, 0, w, 0.52, 0.66, c).box(0, 0.08, 0, w + 0.06, 0.1, 0.72, m, { g: -0.15 }).box(-w / 2 + 0.06, 0.28, 0, 0.12, 0.54, 0.71, m, { g: -0.15 }).box(w / 2 - 0.06, 0.28, 0, 0.12, 0.54, 0.71, m, { g: -0.15 }).box(0, 0.5, 0, w - 0.16, 0.06, 0.5, '#ffe27a', { g: -1.4, j: 0.2 }), false));
    lid.position.set(0, 0.53, -0.33); lid.add(mesh(new Builder().box(0, 0.1, 0.33, w, 0.2, 0.66, c).box(0, 0.23, 0.33, w * 0.97, 0.1, 0.46, c).box(-w / 2 + 0.06, 0.14, 0.33, 0.12, 0.3, 0.69, m, { g: -0.15 }).box(w / 2 - 0.06, 0.14, 0.33, 0.12, 0.3, 0.69, m, { g: -0.15 }).box(0, 0.02, 0.68, 0.2, 0.24, 0.06, m, { g: -0.4 }), false)); g.add(lid); g.lid = lid; return g;
  }
  function crate() { // what washes up in the first two seas
    const g = new THREE.Group(), lid = new THREE.Group(), B = new Builder().box(0, 0.3, 0, 0.84, 0.56, 0.6, '#a87a48', { j: 0.08 });
    for (const y of [0.12, 0.48]) B.box(0, y, 0, 0.9, 0.1, 0.66, '#7c5630'); for (const s of [1, -1]) B.box(0.39 * s, 0.3, 0, 0.1, 0.6, 0.68, '#7c5630'); B.ball(-0.3, 0.16, 0.34, 0.2, 0.16, 0.08, '#5fae6a'); g.add(mesh(B, false));
    lid.position.set(0, 0.58, -0.3); lid.add(mesh(new Builder().box(0, 0.05, 0.3, 0.92, 0.1, 0.68, '#b98a52').box(0, 0.11, 0.3, 0.2, 0.04, 0.68, '#7c5630'), false)); g.add(lid); g.lid = lid; return g;
  }
  // a sea mountain that breaks the surface. The lava is separate so it can light up
  function volcano(s) {
    const B = new Builder(), Lv = new Builder(), R = y => (y < 0 ? 4.7 - y * 0.2 : 1.1 + Math.pow(Math.max(0, 6 - y) / 6, 1.35) * 3.6), /* stays slim under water, so it never reaches the lane where boats and swimmers go */ g = new THREE.Group();
    for (let i = 0; i < 12; i++) { const y = -24 + i * 2.5, h = 2.5; B.cyl(0, y + h / 2, 0, R(y + h), R(y), h, y < -0.5 ? '#2c2a44' : ['#4a3a44', '#3d3038', '#56444a'][i % 3], { n: 11, j: 0.12 }); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; B.ball(Math.cos(a) * 1.1, 6 + (i % 3) * 0.14, Math.sin(a) * 1.1, 0.8, 0.5, 0.8, '#332830'); }
    Lv.cyl(0, 6.08, 0, 0.95, 0.95, 0.2, '#ffffff', { n: 10, j: 0 }); for (const [a, n, w] of [[0.25, 9, 0.42], [-0.55, 6, 0.3], [0.85, 12, 0.34], [-0.1, 4, 0.5]]) for (let k = 0; k < n; k++) { const y = 5.8 - k * 0.5, an = a + Math.sin(k * 1.3 + a * 5) * 0.12, r = R(y) + 0.06; Lv.box(Math.sin(an) * r, y, Math.cos(an) * r, w, 0.62, 0.2, '#ffffff', { j: 0, rz: Math.sin(k * 1.3) * 0.2, ry: an }); }
    g.add(mesh(B, false)); g.lava = new THREE.Mesh(Lv.geo(), new THREE.MeshBasicMaterial({ toneMapped: false })); g.add(g.lava); g.scale.set(s, s, s * 0.42); return g;
  }
  function wreck(b) {
    const B = new Builder(), w = ['', '#8a6a4c', '#6d5c3e', '#7c8592', '#4a3f66'][b], d = ['', '#6a4e36', '#4f4630', '#5f6876', '#352c50'][b];
    B.box(-0.4, 0.1, -0.6, 8, 0.34, 0.5, d, { rz: 0.05 }); for (let i = 0; i < 9; i++) { const x = -3.8 + i * 0.95, h = (1.9 - Math.abs(i - 4) * 0.12) * (i === 5 ? 0.45 : i === 6 ? 0.7 : 1); for (const s of [1, -1]) B.box(x, h * 0.45, -0.6 + s * 0.85, 0.2, h, 0.2, w, { rx: s * 0.42 }); }
    for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) if ((i * 3 + r * 5) % 7 > 1) B.box(-3.4 + i * 0.95, 0.35 + r * 0.38, -1.5 - r * 0.16, 0.98, 0.32, 0.1, r % 2 ? w : d, { j: 0.12 });
    B.box(1.1, 2, -0.8, 0.24, 4.6, 0.24, d, { rz: -0.42 }).box(1.9, 3.2, -0.8, 2.4, 0.14, 0.14, d, { rz: 0.5 }).quad([1, 3.2, -0.7], [2.6, 3.9, -0.7], [2.9, 2.2, -0.6], [1.6, 1.7, -0.6], '#b9b29c', { s: 0.06, y0: 1.5 }); B.box(-4.5, 1.1, -0.7, 0.3, 2.4, 1.3, w, { rz: 0.2 }).box(4.1, 0.9, -0.6, 1.7, 0.2, 0.2, w, { rz: 0.55 });
    for (let i = 0; i < 5; i++) B.ball(-3 + i * 1.5, 0.4 + (i % 2) * 0.5, -0.2, 0.45, 0.3, 0.35, ['', '#ff8fa8', '#7fae4a', '#dff3ff', '#48f0d8'][b], { g: b === 4 ? -1 : 0 }); return mesh(B);
  }
  const GOLD = '#f2c94a', totem = (c, e) => b => { b.cyl(0, 0.08, 0, 0.42, 0.48, 0.16, '#6b6672').box(0, 0.4, 0, 0.6, 0.5, 0.5, '#8d8790').box(0, 0.88, 0, 0.7, 0.46, 0.56, '#a39aa0').box(0, 1.2, 0, 0.5, 0.2, 0.44, '#8d8790'); for (const s of [1, -1]) b.box(0.15 * s, 0.94, 0.29, 0.13, 0.13, 0.04, c, { g: -1.5, j: 0 }).box(0.15 * s, 0.45, 0.26, 0.1, 0.18, 0.04, c, { g: -1.2, j: 0 }).box(0.46 * s, 0.98, 0, 0.26, 0.14, 0.2, '#8d8790', { rz: 0.5 * s }); b.box(0, 0.76, 0.29, 0.3, 0.06, 0.04, c, { g: -1.2, j: 0 }); e(b, c); };
  const ITEM = {
    gloves: b => { for (const s of [1, -1]) { b.box(0.36 * s, 0.3, 0, 0.5, 0.56, 0.2, '#2f7fd6').box(0.36 * s, -0.06, 0, 0.54, 0.16, 0.24, '#f4f7fa').box(0.08 * s, 0.26, 0, 0.14, 0.3, 0.16, '#2f7fd6', { rz: -0.4 * s }); for (let i = 0; i < 4; i++) b.box(0.18 * s + i * 0.12 * s, 0.68, 0, 0.1, 0.26, 0.16, '#256ab8'); } },
    fins: b => { for (const s of [1, -1]) b.box(0.3 * s, 0.05, 0, 0.26, 0.4, 0.2, '#2c2f3a', { rz: -0.2 * s }).quad([0.2 * s, 0.2, 0], [0.5 * s, 0.2, 0], [0.82 * s, 1.1, 0], [0.22 * s, 1.1, 0], '#f2c230', { j: 0 }).box(0.45 * s, 0.65, 0.02, 0.05, 0.8, 0.05, '#c9962a', { rz: -0.2 * s }); },
    flasher: b => { b.ball(0, 0.5, 0, 0.5, 0.9, 0.14, '#dbe8f5', { g: -0.2 }).ball(0.06, 0.5, 0.06, 0.2, 0.6, 0.1, '#ff5a44', { j: 0 }).box(0, 1, 0, 0.05, 0.2, 0.05, '#8c94a4').cyl(0, -0.05, 0, 0.03, 0.03, 0.3, '#8c94a4').box(0.1, -0.2, 0, 0.24, 0.05, 0.05, '#8c94a4').box(0.2, -0.1, 0, 0.05, 0.2, 0.05, '#8c94a4'); },
    tank: b => { for (const s of [1, -1]) b.cyl(0.24 * s, 0.5, 0, 0.21, 0.21, 0.9, '#f2c230', { n: 9 }).ball(0.24 * s, 0.95, 0, 0.42, 0.3, 0.42, '#f2c230').cyl(0.24 * s, 0.5, 0, 0.225, 0.225, 0.12, '#2c2f3a', { n: 9 }); b.box(0, 1.15, 0, 0.5, 0.08, 0.1, '#8c94a4').box(0.3, 1.2, 0.1, 0.14, 0.14, 0.1, '#d8483c'); },
    reel: b => { b.cyl(0, 0.5, 0, 0.48, 0.48, 0.2, '#3a3f52', { rx: 1.57, n: 12 }).cyl(0, 0.5, 0.12, 0.34, 0.34, 0.1, '#d8dbe2', { rx: 1.57, n: 12 }).cyl(0, 0.5, 0.19, 0.12, 0.12, 0.08, '#ff6f52', { rx: 1.57, n: 8 }).box(0.3, 0.62, 0.24, 0.6, 0.08, 0.06, '#8c94a4', { rz: 0.35 }).ball(0.58, 0.74, 0.3, 0.2, 0.2, 0.2, '#2c2f3a').box(0, 1.06, 0, 0.5, 0.1, 0.16, '#3a3f52'); },
    sonar: b => { b.box(0, 0.5, 0, 1, 0.9, 0.3, '#f08a3c').box(0, 0.58, 0.16, 0.76, 0.56, 0.04, '#0d2b22', { j: 0 }); for (const [x, y] of [[-0.2, 0.7], [0.1, 0.5], [0.22, 0.72]]) b.box(x, y, 0.19, 0.08, 0.08, 0.02, '#6dffb0', { g: -1.6, j: 0 }); b.box(0, 0.58, 0.185, 0.6, 0.03, 0.02, '#2a8f60', { g: -0.6 }).box(0.36, 1.1, 0, 0.06, 0.4, 0.06, '#2c2f3a').box(-0.2, 0.16, 0.17, 0.16, 0.1, 0.04, '#2c2f3a').box(0.1, 0.16, 0.17, 0.16, 0.1, 0.04, '#d8483c'); },
    scale: b => { b.cyl(0, 0.05, 0, 0.3, 0.36, 0.1, GOLD, { n: 10 }).box(0, 0.55, 0, 0.08, 1, 0.08, GOLD).box(0, 1.05, 0, 1.1, 0.07, 0.07, GOLD, { rz: 0.1 }); for (const s of [1, -1]) b.cyl(0.5 * s, 0.52 + 0.06 * s, 0, 0.26, 0.14, 0.1, '#e8b040', { n: 10 }).box(0.5 * s, 0.8 + 0.05 * s, 0, 0.02, 0.5, 0.02, '#c9962a'); },
    charm: b => { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; b.ball(Math.cos(a) * 0.42, 0.75 + Math.sin(a) * 0.4, 0, 0.13, 0.13, 0.13, i % 2 ? '#fff0e0' : '#ffc1a8'); } for (let i = 0; i < 5; i++) b.cyl((i - 2) * 0.1, 0.1, 0, 0.05, 0.08, 0.55, '#ff5f7d', { rz: -(i - 2) * 0.35, n: 5, g: -0.3 }); },
    ring: b => { for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; b.box(Math.cos(a) * 0.4, 0.4 + Math.sin(a) * 0.4, 0, 0.2, 0.12, 0.2, GOLD, { rz: a + 1.57, j: 0.03, g: -0.1 }); } b.box(0, 0.92, 0, 0.4, 0.14, 0.34, GOLD).ball(0, 1.05, 0, 0.34, 0.3, 0.3, '#3f6ff0', { g: -0.5 }); },
    idol: b => { b.cyl(0, 0.1, 0, 0.4, 0.46, 0.2, '#2f8f88', { n: 8 }).ball(0, 0.5, 0, 0.7, 0.7, 0.6, '#3fb8ae').ball(0, 0.95, 0, 0.5, 0.42, 0.46, '#3fb8ae'); for (const s of [1, -1]) b.ball(0.13 * s, 1, 0.2, 0.13, 0.13, 0.08, '#fff2a8', { g: -1.4 }).cone(0.2 * s, 1.25, 0, 0.08, 0.3, GOLD, { rz: -0.4 * s }); b.ball(0, 0.5, 0.3, 0.24, 0.24, 0.1, GOLD, { g: -0.6 }); },
    hook: b => { for (let i = 0; i < 9; i++) { const a = -0.4 - i / 8 * 3.1; b.ball(Math.cos(a) * 0.34, 0.35 + Math.sin(a) * 0.34, 0, 0.2 - i * 0.008, 0.2, 0.16, '#f4ead2'); } b.box(0.33, 0.75, 0, 0.16, 0.9, 0.14, '#f4ead2').box(0.33, 1, 0, 0.24, 0.12, 0.2, '#c9503c').cone(-0.36, 0.52, 0, 0.08, 0.3, '#fffaf0'); },
    pearl: b => { b.ball(0, 0.42, 0, 0.7, 0.7, 0.7, '#2c2648', { g: -0.25, j: 0.25 }).ball(-0.12, 0.56, 0.24, 0.2, 0.16, 0.12, '#b9a2ff', { g: -1 }).cyl(0, 0.82, 0, 0.16, 0.2, 0.12, GOLD); for (let i = 0; i < 9; i++) { const a = 0.2 + i / 8 * 2.74; b.ball(Math.cos(a) * 0.5, 0.95 + Math.sin(a) * 0.3, 0, 0.1, 0.1, 0.1, GOLD); } },
    chum: b => { b.cyl(0, 0.4, 0, 0.46, 0.34, 0.8, '#a8b6bd', { n: 10 }).cyl(0, 0.8, 0, 0.49, 0.49, 0.08, '#7f9098', { n: 10 }); for (let i = 0; i < 6; i++) b.ball(Math.cos(i) * 0.24, 0.88, Math.sin(i) * 0.24, 0.3, 0.2, 0.2, i % 2 ? '#d8604a' : '#8fb0c9'); b.box(0, 0.4, 0.4, 0.5, 0.2, 0.06, '#d8483c'); },
    tea: b => { b.cyl(0, 0.35, 0, 0.4, 0.34, 0.6, '#f4f7fa', { n: 10 }).cyl(0, 0.64, 0, 0.35, 0.35, 0.05, '#8fae3a', { n: 10 }).cyl(0, 0.35, 0, 0.41, 0.39, 0.12, '#2f7fd6', { n: 10 }).box(0.46, 0.4, 0, 0.2, 0.08, 0.1, '#f4f7fa').box(0.54, 0.3, 0, 0.08, 0.28, 0.1, '#f4f7fa').box(0.46, 0.2, 0, 0.2, 0.08, 0.1, '#f4f7fa'); for (let i = 0; i < 3; i++) b.box(-0.15 + i * 0.15, 0.9 + (i % 2) * 0.1, 0, 0.06, 0.24, 0.06, '#e8f6ff', { rz: 0.2 }); },
    luck: totem('#6dffb0', (b, c) => { for (let i = 0; i < 4; i++) b.ball(Math.cos(i * 1.57 + 0.78) * 0.14, 1.5 + Math.sin(i * 1.57 + 0.78) * 0.14, 0, 0.24, 0.24, 0.12, '#4fc96a', { g: -0.5 }); }),
    gild: totem('#ffd24f', b => { b.ball(0, 1.5, 0, 0.36, 0.36, 0.36, '#ffd24f', { g: -0.9 }); for (let i = 0; i < 6; i++) b.cone(Math.cos(i * 1.05) * 0.28, 1.5 + Math.sin(i * 1.05) * 0.28, 0, 0.06, 0.18, '#ffd24f', { rz: i * 1.05 - 1.57, g: -0.5 }); }),
    sky: totem('#8fb0ff', b => { b.ball(-0.12, 1.45, 0, 0.36, 0.28, 0.26, '#e8f0ff').ball(0.14, 1.48, 0, 0.4, 0.34, 0.28, '#e8f0ff').box(0.04, 1.28, 0.12, 0.08, 0.24, 0.05, '#ffe95c', { rz: 0.4, g: -1.4 }); }),
    tigerglove: b => { for (const s of [1, -1]) { b.box(0.36 * s, 0.3, 0, 0.5, 0.56, 0.2, '#f08a2e').box(0.36 * s, -0.08, 0, 0.56, 0.2, 0.26, '#fff0d8').box(0.08 * s, 0.26, 0, 0.14, 0.3, 0.16, '#f08a2e', { rz: -0.4 * s }); for (let i = 0; i < 4; i++) b.box(0.18 * s + i * 0.12 * s, 0.68, 0, 0.1, 0.26, 0.16, '#e0781e').cone(0.18 * s + i * 0.12 * s, 0.86, 0.04, 0.04, 0.14, '#fff6e0', { n: 4, j: 0 }); for (let i = 0; i < 3; i++) b.box((0.26 + (i % 2) * 0.16) * s, 0.12 + i * 0.16, 0.11, 0.26, 0.055, 0.03, '#2a1a16', { rz: 0.25 * s, j: 0 }); } },
    bell: b => { b.cyl(0, 0.45, 0, 0.2, 0.42, 0.6, GOLD, { n: 10 }).ball(0, 0.75, 0, 0.42, 0.26, 0.42, GOLD).cyl(0, 0.14, 0, 0.46, 0.48, 0.1, '#c9962a', { n: 10 }).ball(0, 0.04, 0, 0.18, 0.18, 0.18, '#7a5a2a').box(0, 0.95, 0, 0.1, 0.2, 0.08, '#e0563f'); },
    sporelamp: b => { b.cyl(0, 0.08, 0, 0.34, 0.4, 0.16, '#5a7a3a', { n: 8 }).ball(0, 0.5, 0, 0.6, 0.66, 0.6, '#b6f25a', { g: -1.5 }).cyl(0, 0.88, 0, 0.3, 0.34, 0.1, '#5a7a3a', { n: 8 }).box(0, 1.1, 0, 0.06, 0.34, 0.06, '#5a7a3a'); for (let i = 0; i < 4; i++) b.box(Math.cos(i * 1.57 + 0.78) * 0.32, 0.48, Math.sin(i * 1.57 + 0.78) * 0.32, 0.05, 0.7, 0.05, '#5a7a3a'); },
    frosthook: b => { for (let i = 0; i < 9; i++) { const a = -0.4 - i / 8 * 3.1; b.ball(Math.cos(a) * 0.34, 0.35 + Math.sin(a) * 0.34, 0, 0.2 - i * 0.008, 0.2, 0.16, '#bfe9ff', { g: -0.4 }); } b.box(0.33, 0.75, 0, 0.16, 0.9, 0.14, '#8fcdf2', { g: -0.3 }).cone(-0.36, 0.52, 0, 0.08, 0.3, '#ffffff', { g: -0.5 }); for (let i = 0; i < 3; i++) b.cone(0.45, 0.6 + i * 0.22, 0, 0.05, 0.2, '#ffffff', { n: 4, rz: -1.2, g: -0.5 }); },
    a1: b => { b.cyl(0, 0.5, 0, 0.5, 0.5, 0.12, GOLD, { rx: 1.57, n: 14 }).cyl(0, 0.5, 0.04, 0.4, 0.4, 0.1, '#ffe08a', { rx: 1.57, n: 14 }).box(0, 0.5, 0.1, 0.1, 0.5, 0.04, '#b8862a').box(0, 0.58, 0.1, 0.34, 0.1, 0.04, '#b8862a'); },
    a2: b => { b.cyl(0, 0.06, 0, 0.3, 0.36, 0.12, GOLD, { n: 10 }).cyl(0, 0.35, 0, 0.07, 0.1, 0.5, GOLD).cyl(0, 0.85, 0, 0.42, 0.22, 0.55, '#ff7a86', { n: 10 }).cyl(0, 1.1, 0, 0.44, 0.44, 0.08, GOLD, { n: 10 }); for (let i = 0; i < 4; i++) b.ball(Math.cos(i * 1.57) * 0.33, 0.85, Math.sin(i * 1.57) * 0.33, 0.14, 0.14, 0.14, '#48c9bd', { g: -0.6 }); },
    a3: b => { b.ball(0, 0.5, 0, 0.8, 0.95, 0.24, GOLD); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; b.cone(Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.56, -0.02, 0.1, 0.28, '#e89a2c', { rz: a - 1.57, n: 4 }); } for (const s of [1, -1]) b.box(0.16 * s, 0.6, 0.12, 0.18, 0.08, 0.06, '#2c1a14', { j: 0 }).box(0.26 * s, 0.4, 0.1, 0.1, 0.1, 0.06, '#48c9bd'); b.box(0, 0.28, 0.12, 0.26, 0.08, 0.05, '#2c1a14', { j: 0 }); },
    a4: b => { b.cyl(0, 0.5, 0, 0.24, 0.46, 0.7, '#c9963a', { n: 10 }).cyl(0, 0.16, 0, 0.48, 0.5, 0.12, '#a87826', { n: 10 }).ball(0, 0.86, 0, 0.48, 0.26, 0.48, '#c9963a').box(0, 1.05, 0, 0.2, 0.18, 0.1, '#6b5a3a').ball(0, 0.06, 0, 0.2, 0.2, 0.2, '#6b5a3a').ball(0.2, 0.5, 0.34, 0.2, 0.3, 0.08, '#5f9f7a'); },
    a5: b => { b.ball(0, 0.3, 0, 1, 0.6, 0.7, '#2f9e6e', { j: 0.15 }).ball(0, 0.14, 0, 0.9, 0.2, 0.62, '#bfe8a8').ball(0.6, 0.32, 0, 0.32, 0.28, 0.28, '#5fc98a').ball(0.68, 0.38, 0.12, 0.06, 0.06, 0.05, '#12201a'); for (const [x, z] of [[0.32, 0.32], [-0.32, 0.32]]) b.ball(x, 0.08, z, 0.34, 0.14, 0.2, '#5fc98a'); },
    a6: b => { b.box(0.16, 0.75, 0, 0.16, 0.6, 0.05, '#b5a08c', { rz: -0.12 }).box(0.28, 1.2, 0, 0.14, 0.5, 0.05, '#a88468', { rz: -0.35 }).box(0.06, 0.4, 0, 0.5, 0.09, 0.16, GOLD).box(0, 0.16, 0, 0.12, 0.44, 0.12, '#5a3424').ball(0, -0.08, 0, 0.18, 0.18, 0.18, GOLD).box(-0.2, 0.2, 0, 0.06, 0.4, 0.1, GOLD); },
    a7: b => { b.ball(0, 0.62, 0, 0.9, 0.9, 0.9, '#c98a4a', { j: 0.1 }).cyl(0, 0.16, 0, 0.42, 0.52, 0.2, '#a86c34', { n: 10 }).cyl(0, 0.64, 0.4, 0.27, 0.27, 0.14, '#8a5426', { rx: 1.57, n: 10 }).cyl(0, 0.64, 0.46, 0.2, 0.2, 0.08, '#9fe0ef', { rx: 1.57, n: 10, g: -0.3 }).box(0, 0.64, 0.52, 0.04, 0.4, 0.03, '#8a5426').cyl(0.4, 0.7, 0.1, 0.13, 0.13, 0.1, '#9fe0ef', { rz: 1.57 }); },
    a8: b => { for (let i = 0; i < 8; i++) { const a = i * 0.28; b.cyl(-0.5 + i * 0.15, 0.2 + a * a * 0.26, 0, 0.07 + i * 0.026, 0.06 + i * 0.026, 0.22, i % 3 === 1 ? GOLD : '#dff0fa', { rz: -1.2 + i * 0.13, n: 7 }); } },
    a9: b => { b.cone(0, 0.65, 0, 0.34, 1.2, '#fbf4e0', { n: 6, rz: 0.14 }).cyl(0.06, 0.04, 0, 0.36, 0.3, 0.26, '#b59a7a', { n: 6 }).box(0, 0.5, 0.2, 0.06, 0.4, 0.06, '#d8c8a0', { rz: 0.14 }); },
    a10: b => { b.ball(0, 0.62, 0, 0.74, 0.74, 0.74, '#4b5cf0', { g: -0.5, j: 0.3 }).cyl(0, 0.12, 0, 0.24, 0.36, 0.24, GOLD, { n: 8 }); for (let i = 0; i < 8; i++) b.box(Math.cos(i * 2.4) * 0.28, 0.62 + Math.sin(i * 3.1) * 0.28, 0.26, 0.06, 0.06, 0.04, '#ffffff', { g: -2, j: 0 }); },
    a11: b => { for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, x = Math.cos(a) * 0.46, z = Math.sin(a) * 0.4; b.box(x, 0.25, z, 0.26, 0.26, 0.14, GOLD, { ry: -a + 1.57 }).cone(x, i % 2 ? 0.55 : 0.64, z, 0.11, i % 2 ? 0.3 : 0.5, GOLD, { n: 4 }); if (i % 2) b.ball(x * 1.12, 0.26, z * 1.12, 0.12, 0.12, 0.12, i % 4 === 1 ? '#48f0d8' : '#ff5f8f', { g: -0.9 }); } },
    a12: b => { b.box(0, 0.55, 0, 0.86, 1.1, 0.18, '#4a4468', { rz: 0.04 }).box(0.36, 1.06, 0, 0.3, 0.2, 0.2, '#3a3556', { rz: 0.5 }); for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) if ((r * 3 + i * 5) % 4) b.box(-0.27 + i * 0.18, 0.25 + r * 0.2, 0.1, 0.1, (r + i) % 2 ? 0.04 : 0.11, 0.03, '#48f0d8', { g: -1.4, j: 0 }); },
  };
  const item = id => { const b = new Builder(); ITEM[id](b); return mesh(b, false); };

  return { crate, volcano, clawMesh, chest, wreck, item, dress, Builder, U, world, mesh, person, applyPose, LOOKS, fishGeo, fishMesh, fishLen, boat, rod, lamp, ringBuoy };
})();
