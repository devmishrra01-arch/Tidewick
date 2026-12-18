// Tidewick: the sea, island, sky and light. Everything is drawn in 3D into a small
// picture, outlined and tone-mapped there, then enlarged into crisp pixels.
const WORLD = (() => {
  const { Builder, mesh, U, world, lamp } = MODELS;
  const TILT = 0.245, ST = Math.sin(TILT), CT = Math.cos(TILT), PPU = 20, BACK = -10, FRONT = 1.5;
  const api = { TILT, hour: 8, storm: 0, stars: 0, fog: 0, red: 0, flash: 0 };
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  api.lerp = lerp; api.clamp = clamp; api.smooth = smooth;
  const seeded = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hash = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  const noise = x => { const i = Math.floor(x), f = x - i; return lerp(hash(i), hash(i + 1), f * f * (3 - 2 * f)); };

  // ---- shape of the land ---------------------------------------------------
  const LAND = 1.3;
  function ground(x) {
    if (x < 0) { let h = LAND; if (x < -62) h += smooth(-62, -69, x) * 2.2; if (x < -79) h += smooth(-79, -83, x) * 12; return h; }
    if (x < 18) return lerp(LAND, -3.6, smooth(0, 18, x));
    let d = -3.6, prev = 3.6;
    for (const b of TW.BIOMES) { d = lerp(d, -b.depth, smooth(b.x0 + (b.x0 ? -6 : 18), b.x0 + (b.x0 ? 34 : 70), x)); }
    const rough = smooth(18, 60, x);
    return d + ((noise(x * 0.11) - 0.5) * 2.2 + (noise(x * 0.37 + 9) - 0.5) * 0.9) * rough;
  }
  const groundZ = (x, z) => ground(x) + (noise(x * 0.4 + z * 1.7 + 40) - 0.5) * 0.5 * smooth(1.2, 3, Math.abs(z)) + (x < 2 ? smooth(-5, -9.5, z) * 0.7 : smooth(-3, -10, z) * 1.6 * smooth(20, 60, x));
  api.ground = ground;
  const DOCK = { x0: 2, x1: 24, y: 1.0 }; api.DOCK = DOCK;

  function wave(x, z, t) { const A = 1 + api.storm * 2.1; return A * (Math.sin(x * 0.55 + t * 1.1) * 0.055 + Math.sin(x * 1.3 - t * 1.6 + z * 0.4) * 0.03 + Math.sin(x * 0.21 + t * 0.6 + z * 0.3) * 0.06); }
  api.wave = wave;
  const WAVE = `uniform float uStorm; float wave(vec2 p, float t) { return (1.0 + uStorm * 2.1) * (sin(p.x * 0.55 + t * 1.1) * 0.055 + sin(p.x * 1.3 - t * 1.6 + p.y * 0.4) * 0.03 + sin(p.x * 0.21 + t * 0.6 + p.y * 0.3) * 0.06); }`;

  // ---- renderer ------------------------------------------------------------
  let R, scene, cam, sun, hemi, bgRT, rt, b1, b2, fs, fsScene, fsCam, W = 480, H = 270, scale = 4;
  const pts = [], lampList = []; api.lamps = lampList;
  const N_LIGHT = 6, lp = Array.from({ length: N_LIGHT }, () => new THREE.Vector4()), lc = Array.from({ length: N_LIGHT }, () => new THREE.Vector3());
  const C = x => new THREE.Color(x), uc = x => ({ value: C(x) }), uf = x => ({ value: x });
  const NOISE = `float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p) { return vn(p) * 0.55 + vn(p * 2.1 + 7.0) * 0.28 + vn(p * 4.3 + 3.0) * 0.17; }`;

  // sky, far islands, and (below the sea) the deep water behind everything
  const sky = {
    uT: U.uT, uCam: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2(12, 7) }, uTop: uc(0), uMid: uc(0), uHor: uc(0), uSun: { value: new THREE.Vector3(0, 5, 1) }, uMoon: { value: new THREE.Vector3(0, 5, 0) }, uSunC: uc(0), uNight: U.uNight,
    uShal: uc(0), uDeep: uc(0), uLit: uf(1), uFar: uc(0), uPeak: { value: new THREE.Vector3(1, 1, 0) }, uStorm: U.uStorm, uCl: uf(0), uFog: uf(0), uRed: uf(0), uStars: uf(0), uAur: uf(0), uFlash: uf(0), uHz: uf(-BACK * ST), uPx: uf(0.05),
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: sky, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vU; void main(){ vU = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vU; uniform float uT, uCl, uFog, uRed, uNight, uLit, uStorm, uStars, uAur, uFlash, uHz, uPx; uniform vec2 uCam, uHalf; uniform vec3 uTop, uMid, uHor, uSun, uMoon, uSunC, uShal, uDeep, uFar, uPeak; ${NOISE}
    float ridge(float x, float s) { float n = vn(vec2(x * 0.16, s)) * 0.62 + vn(vec2(x * 0.5, s + 4.0)) * 0.26; float sp = abs(fract(x * 0.21 + s) - 0.5) * 2.0; float j = vn(vec2(x * 1.7, s + 9.0)) * 0.12; return mix(n, (1.0 - sp) * step(0.35, vn(vec2(floor(x * 0.21 + s), s))) * 0.9 + 0.05, uPeak.y) + j; }
    void main() {
      vec2 p = vU * uHalf; float s = p.y + uCam.y; float e = s - uHz; vec3 col;
      if (e > 0.0) {
        float k = e / 9.0; // gentle bands of colour, like painted steps
        float d = (h21(floor(gl_FragCoord.xy)) - 0.5) * 0.035; k += d;
        col = mix(uHor, uMid, smoothstep(0.0, 0.42, k)); col = mix(col, uTop, smoothstep(0.32, 1.0, k));
        vec2 sp = vec2(p.x, e);
        float sd = length(sp - uSun.xy); float up = smoothstep(-1.2, 0.3, uSun.y) * uSun.z;
        col += uSunC * (exp(-sd * 0.42) * 0.5 + exp(-sd * 1.3) * 0.5) * up * (1.0 - uStorm * 0.8);
        col += uSunC * step(sd, 0.85) * 5.0 * up * (1.0 - uStorm * 0.9);
        // stars
        float clear = uNight * (1.0 - uStorm);
        vec2 g = (vec2(p.x + uCam.x * 0.01, e)) / uPx; vec2 c = floor(g / 9.0), o = vec2(h21(c), h21(c + 5.0)) * 8.0; vec2 f = abs(floor(g - c * 9.0) - floor(o));
        float st = step(f.x + f.y, 0.5) * step(0.72, h21(c + 11.0)); col += vec3(0.9, 0.95, 1.1) * st * clear * (0.55 + 0.45 * sin(uT * 2.0 + h21(c) * 40.0)) * (0.4 + uStars) * smoothstep(0.3, 3.0, e);
        // moon with a bite out of it
        vec2 mq = sp - uMoon.xy; float md = length(mq); float m = step(md, 0.78 + uRed * 0.42) * max(uRed, step(0.62, length(mq - vec2(0.42, 0.2))));
        float cr = step(0.62, vn(mq * 4.0 + 3.0)) * 0.25; col += uNight * (1.0 - uStorm * 0.85) * (mix(vec3(1.5, 1.6, 1.75), vec3(1.5, 0.24, 0.12), uRed) * m * (1.0 - cr) + mix(vec3(0.16, 0.22, 0.38), vec3(0.5, 0.06, 0.04), uRed) * exp(-md * mix(0.5, 0.38, uRed)));
        // aurora over the ice, and over any starfall
        if (uAur * clear > 0.01) { float w = sin(p.x * 0.35 + uCam.x * 0.03 + uT * 0.12) * 1.1 + sin(p.x * 0.9 - uT * 0.2) * 0.4; float a = e - 3.6 - w; float cur = exp(-max(0.0, a) * 0.75) * smoothstep(-0.25, 0.1, a) * (0.55 + 0.45 * vn(vec2(p.x * 3.0 + uT * 0.5, 1.0))); col += mix(vec3(0.1, 0.85, 0.5), vec3(0.5, 0.2, 0.9), smoothstep(0.2, 2.4, a)) * cur * uAur * clear * 0.75; }
        // falling stars
        if (uStars > 0.01) for (int i = 0; i < 7; i++) { float fi = float(i); float per = 1.7 + fi * 0.37; float q = uT / per + fi * 0.31; float id = floor(q); float ph = fract(q); vec2 a = vec2((h21(vec2(id, fi)) * 2.4 - 0.9) * uHalf.x, 5.0 + h21(vec2(fi, id)) * 4.5); vec2 dr = normalize(vec2(-1.0, -0.62)); vec2 h = a + dr * ph * 9.0; vec2 r = sp - h; float al = dot(r, -dr); float pr = abs(dot(r, vec2(-dr.y, dr.x))); col += mix(vec3(1.0, 0.75, 1.2), vec3(0.5, 0.9, 1.3), h21(vec2(fi, 3.0))) * step(pr, uPx * 0.9) * step(0.0, al) * exp(-al * 1.1) * sin(ph * 3.14) * uStars * 2.4; }
        // clouds in three flat tones
        vec2 cp = vec2((p.x + uCam.x * 0.06) * 0.13 + uCl, e * 0.36);
        float cl = fbm(cp) * smoothstep(0.15, 1.8, e); float th = mix(0.53, 0.3, uStorm);
        float lit = fbm(cp + vec2(0.05, 0.14)); float a = smoothstep(th, th + 0.015, cl);
        vec3 cc = mix(uMid * 0.82, mix(uHor, vec3(1.0), 0.35) * (1.0 - uNight * 0.82) + uSunC * 0.28 * (1.0 - uNight), step(lit, cl + 0.005)); cc = mix(cc, cc * 1.12, step(th + 0.1, cl)); cc = mix(cc, vec3(0.16, 0.19, 0.25) * (1.0 - uNight * 0.65) * (0.7 + step(lit, cl) * 0.5), uStorm);
        col = mix(col, cc, a * mix(0.85, 0.95, uStorm));
        col += uFlash * vec3(0.6, 0.7, 1.0) * (0.3 + a);
        // two rows of far land
        for (int i = 0; i < 2; i++) { float fi = float(i); float px = p.x + uCam.x * (0.07 + fi * 0.09) + fi * 31.0; float h = (ridge(px, 3.0 + fi * 7.0) - 0.28) * uPeak.x * (2.7 - fi * 0.9); if (e < h) { vec3 rc = mix(uFar, uHor, 0.68 - fi * 0.3 + (1.0 - e / max(h, 0.1)) * 0.14); rc *= 1.0 + 0.12 * step(0.0, ridge(px + 0.25, 3.0 + fi * 7.0) - ridge(px, 3.0 + fi * 7.0)); col = rc; } }
        col = mix(col, uHor, exp(-e * 2.6) * 0.5);
        col = mix(col, mix(uHor, vec3(0.85, 0.9, 0.93) * (1.05 - uNight * 0.8), 0.65), uFog * (0.45 + 0.5 * exp(-e * 0.3)));
      } else {
        float dp = max(0.0, -s - 0.3); // the open water behind
        col = mix(uShal, uDeep, 1.0 - exp(-dp * 0.12)) * uLit * mix(1.0, 0.42, 1.0 - exp(-dp * 0.1));
        for (int i = 0; i < 2; i++) { float fi = float(i); float px = p.x + uCam.x * (0.45 + fi * 0.25) + fi * 17.0; float h = uPeak.z + 5.0 - fi * 2.2 + vn(vec2(px * 0.22, fi)) * 5.0 + vn(vec2(px * 0.9, fi + 2.0)) * 1.2; if (s < h - 4.0) col *= 0.8; }
      }
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
  });

  // the top of the sea
  const LIGHTS = `uniform vec4 uLP[${N_LIGHT}]; uniform vec3 uLC[${N_LIGHT}];`;
  const surfU = { uT: U.uT, uStorm: U.uStorm, uBg: { value: null }, uRes: { value: new THREE.Vector2() }, uHzUv: uf(0.5), uShal: sky.uShal, uDeep: sky.uDeep, uLit: sky.uLit, uSunC: sky.uSunC, uSunX: uf(0), uGl: uf(0), uHor: sky.uHor, uLP: { value: lp }, uLC: { value: lc }, uDx: uf(0) };
  const surfMat = new THREE.ShaderMaterial({
    uniforms: surfU, side: THREE.DoubleSide,
    vertexShader: `uniform float uT; varying vec3 vW; ${WAVE} void main(){ vec4 w = modelMatrix * vec4(position, 1.0); w.y += wave(w.xz, uT) * smoothstep(-10.0, -4.0, w.z); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; uniform float uT, uHzUv, uLit, uSunX, uGl, uStorm; uniform vec2 uRes; uniform sampler2D uBg; uniform vec3 uShal, uDeep, uSunC, uHor; ${LIGHTS} ${NOISE}
    void main() {
      float far = clamp((1.5 - vW.z) / 11.5, 0.0, 1.0); vec2 uv = gl_FragCoord.xy / uRes;
      vec2 q = vec2(vW.x * 0.75, vW.z * 2.4); float n = vn(q + vec2(uT * 0.5, uT * 0.35)) + vn(q * 2.2 - vec2(uT * 0.7, 0.0)) * 0.5 - 0.75;
      vec2 r = vec2(uv.x + n * 0.028 * (1.3 - far), 2.0 * uHzUv - uv.y + abs(n) * 0.045 * (1.2 - far) + (1.0 - far) * 0.06);
      vec3 ref = min(texture2D(uBg, clamp(r, 0.002, 0.998)).rgb, vec3(2.2));
      vec3 base = mix(uShal, uDeep, 0.25 + far * 0.35) * uLit;
      vec3 col = mix(base, ref, 0.3 + 0.5 * far + n * 0.16);
      float tr = step(0.36, n); col += (uHor * 0.16 + 0.02) * tr * (1.0 - far * 0.6); // bright crests
      float gl = step(0.46 + abs(vW.x - uSunX) * 0.07, n + h21(floor(gl_FragCoord.xy / 2.0) + floor(uT * 5.0)) * 0.36); col += uSunC * gl * uGl * 2.2; // sun or moon glitter
      for (int i = 0; i < ${N_LIGHT}; i++) { float dx = abs(vW.x - uLP[i].x); float w = max(0.12, 0.5 + (vW.z - uLP[i].z) * 0.05); float k = smoothstep(w, 0.0, dx) * step(-0.15, n) * 0.5 + exp(-dx * dx * 0.12) * 0.12; col += uLC[i] * k * uLP[i].w; }
      float fo = step(0.9 - uStorm * 0.25, vn(vec2(vW.x * 0.5 + uT * 0.2, vW.z * 1.6 - uT * 0.15)) + n * 0.3); col = mix(col, vec3(0.92, 0.98, 1.0) * (uLit * 0.9 + 0.08), fo * 0.6);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
  });
  // the glassy front cut of the sea
  const volU = { uT: U.uT, uStorm: U.uStorm, uShal: sky.uShal, uDeep: sky.uDeep, uLit: sky.uLit, uSunC: sky.uSunC, uRay: uf(1), uLP: { value: lp }, uLC: { value: lc }, uNight: U.uNight, uMurk: uf(0) };
  const volMat = new THREE.ShaderMaterial({
    uniforms: volU, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `uniform float uT; varying vec3 vW; varying float vTop; ${WAVE} void main(){ vec4 w = modelMatrix * vec4(position.x, 0.0, 0.0, 1.0); w.z = 1.46; vTop = wave(w.xz, uT); w.y = mix(-70.0, vTop, position.y); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; varying float vTop; uniform float uT, uLit, uRay, uNight, uMurk; uniform vec3 uShal, uDeep, uSunC; ${LIGHTS} ${NOISE}
    void main() {
      float d = max(0.0, vTop - vW.y); float f = 1.0 - exp(-d * 0.075);
      float a = mix(0.3, 0.66, f); vec3 col = mix(uShal, uDeep, 1.0 - exp(-d * 0.11)) * uLit; vec3 add = vec3(0.0);
      float rx = vW.x + vW.y * 0.42; float ray = vn(vec2(rx * 0.55 + uT * 0.05, uT * 0.12)) * vn(vec2(rx * 1.7 - uT * 0.09, 4.0 + uT * 0.1)); ray = floor(smoothstep(0.2, 0.62, ray) * 4.0 + 0.5) / 4.0;
      add += uSunC * ray * uRay * exp(-d * 0.15) * 0.34;
      a = mix(a, 0.993, uMurk * smoothstep(0.15, 2.4, d + vn(vec2(vW.x * 0.5 + uT * 0.12, vW.y * 0.9)) * 0.7 - 0.35)); // from a boat the water hides what is below
      for (int i = 0; i < ${N_LIGHT}; i++) { vec2 r = vW.xy - uLP[i].xy; r.y *= 0.8; float k = exp(-dot(r, r) * 0.085) * uLP[i].w * (1.0 - max(0.0, uMurk - 0.6) * 2.5); add += uLC[i] * k * 0.16 * mix(0.5, 1.0, uNight); a *= 1.0 - 0.45 * min(1.0, k); }
      float foam = step(d, 0.07); col = mix(col, vec3(0.9, 0.98, 1.0) * (uLit * 0.95 + 0.07), foam); a = mix(a, 0.95, foam);
      add += uShal * uLit * exp(-d * 3.2) * 0.3;
      gl_FragColor = vec4(col * a + add, a);
    }`,
  });

  const quadV = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const pass = (u, f) => new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: quadV, fragmentShader: 'varying vec2 vU; ' + f });
  const copyM = pass({ t: { value: null } }, 'uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, vU); }');
  const brightM = pass({ t: { value: null }, px: { value: new THREE.Vector2() } }, `uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, mod(float(i), 2.0) * 2.0 - 1.0); vec3 s = min(texture2D(t, vU + o * px).rgb, vec3(6.0)); c += s * smoothstep(0.85, 1.9, max(s.r, max(s.g, s.b))); } gl_FragColor = vec4(c * 0.25, 1.0); }`);
  const blurM = pass({ t: { value: null }, d: { value: new THREE.Vector2() } }, `uniform sampler2D t; uniform vec2 d; void main(){ vec3 c = texture2D(t, vU).rgb * 0.2; for (int i = 1; i < 5; i++) { float f = float(i); c += (texture2D(t, vU + d * f).rgb + texture2D(t, vU - d * f).rgb) * (0.19 - f * 0.036); } gl_FragColor = vec4(c, 1.0); }`);
  // outlines, glow, tone mapping, then a soft limit on colours with an ordered dither
  const finU = { t: { value: null }, z: { value: null }, g: { value: null }, px: { value: new THREE.Vector2() }, res: { value: new THREE.Vector2() }, uWarm: { value: new THREE.Vector3(1, 1, 1) }, uVig: uf(0.3), uHide: uf(0), uTopV: uf(0), uSoft: uf(0.1) };
  const finM = pass(finU, `uniform sampler2D t, z, g; uniform vec2 px, res; uniform vec3 uWarm; uniform float uVig, uHide, uTopV, uSoft;
    float dz(vec2 o){ return texture2D(z, vU + o * px).r * 119.9; }
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main(){ vec3 c = texture2D(t, vU).rgb; float d = dz(vec2(0.0)); float m = min(min(dz(vec2(1, 0)), dz(vec2(-1, 0))), min(dz(vec2(0, 1)), dz(vec2(0, -1))));
      float e = smoothstep(0.45, 1.1, d - m) * (1.0 - uHide * smoothstep(0.0, uSoft, uTopV - vU.y)); c *= 1.0 - e * 0.5; // the pixel just behind an edge goes dark
      c += texture2D(g, vU).rgb * 0.85; c *= uWarm; vec2 q = vU - 0.5; c *= 1.0 - dot(q, q) * uVig;
      c = aces(c * 0.82); c = pow(c, vec3(0.4545)); c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.14);
      vec2 b = mod(floor(vU * res), 4.0); float bx = mod(b.x, 2.0), by = mod(b.y, 2.0); float o = (mod(bx * 2.0 + by * 3.0, 4.0) * 4.0 + mod(floor(b.x / 2.0) * 2.0 + floor(b.y / 2.0) * 3.0, 4.0)) / 16.0 - 0.47;
      c = floor(clamp(c, 0.0, 1.0) * 34.0 + 0.5 + o * 0.8) / 34.0; gl_FragColor = vec4(c, 1.0); }`);
  const upM = pass({ t: { value: null }, off: { value: new THREE.Vector2() }, k: { value: new THREE.Vector2(1, 1) } }, 'uniform sampler2D t; uniform vec2 off, k; void main(){ gl_FragColor = vec4(texture2D(t, vU * k + off).rgb, 1.0); }');
  let frameNo = 0, finRT, low = 0, pw = 480, ph = 270; api.fit = 1; api.murk = 0; api.heat = 0; api.white = 0; api.bloom = 0;
  // for slower computers: bigger pixels and a smaller shadow map
  api.slower = () => { if (low > 1) return; if (++low > 1) return size(); sun.shadow.mapSize.set(512, 512); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } size(); };

  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr); if (w < 2 || h < 2) return;
    // how much of the sea you see depends only on the shape of the window, never on the pixel size
    const base = Math.min(h / 290, w / 300); scale = Math.max(1, Math.round(base)) + low; api.fit = scale / base; pw = w / scale; ph = h / scale;
    W = Math.ceil(w / scale) + 2; H = Math.ceil(h / scale) + 2;
    R.setPixelRatio(1); R.setSize(w, h, false); api.vw = w / base; api.vh = h / base;
    for (const r of [bgRT, rt, b1, b2, finRT]) if (r) r.dispose();
    const o = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
    bgRT = new THREE.WebGLRenderTarget(W, H, o); rt = new THREE.WebGLRenderTarget(W, H, { ...o, depthBuffer: true, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
    const l = { ...o, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; b1 = new THREE.WebGLRenderTarget(W >> 2, H >> 2, l); b2 = new THREE.WebGLRenderTarget(W >> 2, H >> 2, l);
    finRT = new THREE.WebGLRenderTarget(W, H, { ...o, type: THREE.UnsignedByteType });
    surfU.uBg.value = bgRT.texture; surfU.uRes.value.set(W, H); finU.px.value.set(1 / W, 1 / H); finU.res.value.set(W, H); brightM.uniforms.px.value.set(1 / W, 1 / H); upM.uniforms.k.value.set(w / scale / W, h / scale / H);
  }

  let surf, vol, rain, snow, parts;
  function init(canvas) {
    R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); R.autoClear = false; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.shadowMap.enabled = true; R.shadowMap.autoUpdate = false; /* shadows are the dearest part of a frame, so they refresh every other one */ R.shadowMap.type = THREE.PCFShadowMap; api.R = R;
    scene = api.scene = new THREE.Scene(); cam = api.cam3 = new THREE.OrthographicCamera(-12, 12, 7, -7, 0.1, 120);
    hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); scene.add(hemi);
    sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const s = sun.shadow.camera; s.left = -22; s.right = 22; s.top = 16; s.bottom = -16; s.near = 1; s.far = 90; sun.shadow.bias = -0.0016; sun.shadow.normalBias = 0.035; scene.add(sun, sun.target);
    for (let i = 0; i < N_LIGHT; i++) { const p = new THREE.PointLight(0xffb060, 0, 14, 1.3); pts.push(p); scene.add(p); }
    fsScene = new THREE.Scene(); fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); fs = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyM); fs.frustumCulled = false; fsScene.add(fs);
    const sg = new THREE.PlaneGeometry(64, 11.5, 128, 14); sg.rotateX(-Math.PI / 2); sg.translate(0, 0, (BACK + FRONT) / 2); surf = new THREE.Mesh(sg, surfMat); surf.frustumCulled = false; scene.add(surf);
    const vg = new THREE.PlaneGeometry(64, 1, 128, 1); vg.translate(0, 0.5, 0); vol = new THREE.Mesh(vg, volMat); vol.frustumCulled = false; vol.renderOrder = 10; scene.add(vol);
    buildIsland(); for (let c = -3; c < 27; c++) chunks.set(c, chunk(c)); wrecks(); volcanoes(); weather(); fogBanks(); particles(); size(); addEventListener('resize', size);
  }
  function blit(m, target) { fs.material = m; R.setRenderTarget(target); R.render(fsScene, fsCam); }

  // ---- the ground, in strips that are made when first needed ---------------
  const CH = 40, chunks = new Map();
  function chunk(ci) {
    const B = new Builder(), r = seeded(ci * 7919 + 13), x0 = ci * CH, zs = [FRONT, 0.8, 0, -1, -2.2, -3.6, -5.2, -7, -8.6, BACK];
    const colAt = (x, y, z) => {
      if (y < 0.75 && x > -2) { const b = TW.BIOMES[TW.biomeAt(x + (hash(Math.floor(x) + z) - 0.5) * 16)]; return x < 20 ? '#e6cf94' : b.sand; }
      if (x < -79) return '#8b8894'; if (x > -3) return '#e6cf94';
      if (Math.abs(z) < 1 && x > -66) return hash(x * 3 + z) > 0.5 ? '#c9a56c' : '#bf9a60'; return ['#74b355', '#69a84e', '#7fbd5c', '#70ae58'][Math.floor(hash(x * 1.7 + z * 5.3) * 4)];
    };
    for (let x = x0; x < x0 + CH; x++) {
      for (let k = 0; k < zs.length - 1; k++) { const z = zs[k], w = zs[k + 1], A = [x, groundZ(x, z), z], D = [x + 1, groundZ(x + 1, z), z], E = [x + 1, groundZ(x + 1, w), w], F = [x, groundZ(x, w), w]; B.quad(A, D, E, F, colAt(x + 0.5, (A[1] + E[1]) / 2, (z + w) / 2), { j: 0.03 }); }
      // the cut face, with layers of soil
      const a = groundZ(x, FRONT), b = groundZ(x + 1, FRONT), land = x < 0, bi = TW.BIOMES[TW.biomeAt(x)]; let t = 0, pw = 0, pw2 = 0;
      for (const [th, c] of land ? [[0.28, '#5d9a45'], [0.9, '#8a5f3c'], [1.6, '#75502f'], [70, '#57505c']] : [[0.35, x < 20 ? '#d6bd80' : bi.sand], [1.1, '#8f7a5c'], [70, '#4b4754']]) { const w = hash(x + th * 9) * 0.2, w2 = hash(x + 1 + th * 9) * 0.2, t2 = t + th; B.quad([x, a - t - pw, FRONT], [x + 1, b - t - pw2, FRONT], [x + 1, b - t2 - w2, FRONT], [x, a - t2 - w, FRONT], c, { j: 0.05 }); t = t2; pw = w; pw2 = w2; }
      if (r() < 0.5) B.rock(x + r(), a - 1.6 - r() * 4, FRONT - 0.1, 0.4 + r() * 0.5, 0.3 + r() * 0.3, 0.4, land ? '#8d8694' : '#6b6672');
    }
    decorate(B, x0, r); const m = mesh(B); m.position.x = 0; scene.add(m); return m;
  }
  function tree(B, x, y, z, k, kind) {
    if (kind === 'palm') { for (let i = 0; i < 6; i++) B.cyl(x + i * i * 0.035 * k, y + 0.3 + i * 0.55 * k, z, 0.1, 0.14, 0.6 * k, i % 2 ? '#a9794a' : '#96683c'); const tx = x + 0.9 * k, ty = y + 3.5 * k; for (let i = 0; i < 8; i++) { const an = i / 8 * 6.28, cx = Math.cos(an), cz = Math.sin(an); B.quad([tx, ty, z], [tx + cx * 0.8 - cz * 0.2, ty + 0.35, z + cz * 0.8 + cx * 0.2], [tx + cx * 1.7, ty - 0.5, z + cz * 1.7], [tx + cx * 0.8 + cz * 0.2, ty + 0.2, z + cz * 0.8 - cx * 0.2], i % 2 ? '#4f9e4a' : '#62b254', { s: 0.02, y0: y }); } B.ball(tx - 0.1, ty - 0.15, z + 0.15, 0.26, 0.26, 0.26, '#7a4c2c').ball(tx + 0.15, ty - 0.2, z + 0.1, 0.24, 0.24, 0.24, '#8a5a34'); }
    else if (kind === 'pine') { B.cyl(x, y + 0.5 * k, z, 0.13 * k, 0.18 * k, k, '#6e4a30'); for (let i = 0; i < 4; i++) B.cone(x, y + (1.2 + i * 0.75) * k, z, (1.15 - i * 0.25) * k, 1.25 * k, ['#2f6b4a', '#38794f', '#418758', '#4c9662'][i], { n: 8, s: 0.008, y0: y }); }
    else { B.cyl(x, y + 0.8 * k, z, 0.15 * k, 0.24 * k, 1.7 * k, '#7a5236'); const c = kind === 'pink' ? ['#f29ab8', '#f7b4ca', '#e583a6'] : ['#5fa548', '#74b955', '#4f9440']; for (const [a, b, d, s, i] of [[0, 2.3, 0, 1.9, 0], [0.75, 1.95, 0.25, 1.3, 1], [-0.75, 2, 0.15, 1.35, 2], [0.15, 3, 0.1, 1.3, 1], [-0.3, 2.2, 0.65, 1.1, 1]]) B.ball(x + a * k, y + b * k, z + d * k, s * k, s * 0.85 * k, s * k, c[i], { s: 0.01, y0: y, j: 0.08 }); }
  }
  function decorate(B, x0, r) {
    for (let i = 0; i < 46; i++) {
      const x = x0 + r() * CH; let z = -1.4 - r() * 8; const b = TW.biomeAt(x); if (x > -1 && x < 22) { if (r() < 0.3) B.rock(x, groundZ(x, z), z, 0.3 + r() * 0.5, 0.3, 0.4, '#a59a8c'); continue; }
      const y = groundZ(x, z);
      if (x < -1) { // grass and flowers
        if (x < -78) continue; if (r() < 0.2) z = 1.25; const yy = groundZ(x, z);
        if (z > 1 || z < -1.2) { const c = r() > 0.5 ? '#8ccb62' : '#5f9f48'; for (let k = 0; k < 4; k++) B.tri([x + k * 0.1, yy - 0.05, z], [x + k * 0.1 + 0.09, yy - 0.05, z], [x + k * 0.12, yy + 0.22 + r() * 0.2, z], c, { s: 0.12, y0: yy }); if (r() < 0.35) B.box(x + 0.1, yy + 0.32, z, 0.11, 0.11, 0.11, ['#fff3c4', '#ff8fa8', '#9fb8ff', '#ffc24a'][Math.floor(r() * 4)], { s: 0.12, y0: yy }); }
        continue;
      }
      const back = z < -3;
      if (b === 0) { if (r() < 0.6) for (let k = 0; k < 5; k++) { const h = 0.5 + r(); B.box(x + k * 0.13, y + h / 2, z + r() * 0.3, 0.06, h, 0.05, r() > 0.5 ? '#5fb05a' : '#3f8f55', { s: 0.14, y0: y }); } else if (r() < 0.6) B.rock(x, y + 0.1, z, 0.6 + r(), 0.5 + r() * 0.5, 0.7, '#8b8a94'); else B.cone(x, y + 0.08, z, 0.14, 0.2, '#ffc7b0', { n: 5, rx: 1 }); }
      else if (b === 1) {
        const c = ['#ff6f7d', '#ff9d4a', '#c06ae0', '#ffd24f', '#49c9b6', '#ff8fc0'][Math.floor(r() * 6)], q = r(), k = back ? 1.5 : 1;
        if (q < 0.36) { for (let j = 0; j < 7; j++) { const an = r() * 6.28, l = (0.5 + r() * 0.9) * k; B.cyl(x + Math.cos(an) * 0.28 * k, y + l / 2, z + Math.sin(an) * 0.28, 0.06, 0.1, l, c, { rz: -Math.cos(an) * 0.5, rx: Math.sin(an) * 0.5, n: 5 }).ball(x + Math.cos(an) * (0.28 + l * 0.25), y + l * 0.95, z + Math.sin(an) * (0.28 + l * 0.25), 0.17, 0.17, 0.17, '#ffffff', { g: 0.25 }); } }
        else if (q < 0.6) B.ball(x, y + 0.2, z, 1.1 * k, 0.8 * k, 1 * k, c, { j: 0.1 }).ball(x + 0.5 * k, y + 0.1, z + 0.2, 0.7, 0.5, 0.6, c, { j: 0.1 });
        else if (q < 0.8) { for (let j = 0; j < 6; j++) { const an = -1 + j * 0.4; B.box(x + Math.sin(an) * 0.45 * k, y + 0.55 * k * Math.cos(an * 0.7), z, 0.13, 1.05 * k, 0.05, c, { rz: -an * 0.7, s: 0.03, y0: y }); } }
        else { B.cyl(x, y + 0.15, z, 0.26, 0.3, 0.3, '#b5577a'); for (let j = 0; j < 9; j++) B.box(x + Math.cos(j * 0.7) * 0.2, y + 0.5, z + Math.sin(j * 0.7) * 0.2, 0.06, 0.45, 0.06, '#ffe0ea', { s: 0.25, y0: y + 0.3, g: 0.2 }); }
      } else if (b === 2) {
        if (r() < 0.62) { const h = (0.5 + r() * 0.45) * -y, c = r() > 0.5 ? '#6d9a3c' : '#4e7f3a', n = Math.ceil(h / 0.8); for (let k = 0; k < n; k++) { const yy = y + k * 0.8; B.box(x, yy + 0.4, z, 0.09, 0.86, 0.06, c, { s: 0.055, y0: y }); const s = k % 2 ? 1 : -1; B.quad([x, yy + 0.3, z], [x + 0.3 * s, yy + 0.5, z + 0.05], [x + 0.75 * s, yy + 0.35, z], [x + 0.28 * s, yy + 0.22, z + 0.05], k % 3 ? c : '#93bb4c', { s: 0.055, y0: y }); } }
        else if (r() < 0.7) B.rock(x, y + 0.2, z, 1 + r() * 1.6, 1 + r() * 1.5, 1.2, '#5f6a5c').ball(x, y + 0.8, z, 0.8, 0.3, 0.8, '#6d9a3c'); else B.cone(x, y + 0.1, z, 0.3, 0.3, '#e0653f', { n: 5 });
      } else if (b === 3) {
        const q = r(); if (q < 0.45) for (let j = 0; j < 4; j++) B.cone(x + j * 0.35 - 0.5, y + 0.6, z + r() * 0.5, 0.18 + r() * 0.2, 1 + r() * 2.2, j % 2 ? '#bfe9ff' : '#8fcdf2', { n: 5, rz: (r() - 0.5) * 0.7, g: 0.12 }); else if (q < 0.8) B.rock(x, y + 0.2, z, 1 + r() * 1.5, 0.8 + r(), 1.1, '#74839a').rock(x, y + 0.65, z, 1 + r(), 0.3, 0.9, '#e8f6ff'); else for (let k = 0; k < 4; k++) B.box(x + k * 0.16, y + 0.5, z, 0.08, 1 + r(), 0.06, '#7f8fd0', { s: 0.1, y0: y });
      } else {
        const q = r(), c = ['#48f0d8', '#c06bff', '#ff6fd0', '#6b8cff'][Math.floor(r() * 4)];
        if (q < 0.4) { const h = 0.7 + r() * 2.4; B.cyl(x, y + h / 2, z, 0.09, 0.16, h, '#5a4c86', { s: 0.02, y0: y }).shape(new THREE.SphereGeometry(0.5, 8, 4, 0, 6.3, 0, 1.6).toNonIndexed().attributes.position.array, x, y + h, z, 1.1, 0.8, 1.1, c, { g: -1.1, s: 0.02, y0: y }); }
        else if (q < 0.65) for (let j = 0; j < 5; j++) { const h = 0.5 + r() * 1.3; B.cyl(x + j * 0.22, y + h / 2, z + r() * 0.4, 0.09, 0.11, h, '#6c5b94').ball(x + j * 0.22, y + h, z + r() * 0.2, 0.2, 0.2, 0.2, c, { g: -2 }); }
        else if (q < 0.9) B.rock(x, y + 0.3, z, 1 + r() * 2, 1 + r() * 2.5, 1.4, '#3d3760'); else { B.cone(x, y + 0.5, z, 0.7, 1.4, '#2c2748', { n: 6 }); B.ball(x, y + 1.2, z, 0.35, 0.2, 0.35, '#ff7a3c', { g: -2.5 }); }
      }
    }
    // things that stand out of the water far behind
    for (let i = 0; i < 2; i++) {
      const x = x0 + 5 + r() * 30, z = -8.2 - r() * 1.2, b = TW.biomeAt(x), w = 1 + r() * 1.6; if (x < 60) continue;
      if (b === 0) B.rock(x, 0.2, z, w * 1.3, w * 1.2, 1.4, '#8d8790').rock(x + w * 0.6, 0, z + 0.4, w, w * 0.6, 1, '#7d7884').ball(x, 0.2 + w * 0.48, z, w * 0.8, 0.3, 1, '#74b355');
      if (b === 1) { B.ball(x, -0.2, z, 4.2, 1.1, 2, '#f2dfae'); tree(B, x - 0.6, 0.25, z, 0.65, 'palm'); tree(B, x + 0.5, 0.2, z, 0.45, 'palm'); }
      if (b === 2) { B.rock(x, 0.8, z, w * 1.1, w * 2.4, 1.6, '#5f665e').rock(x + 0.1, -0.15, z + 0.1, w * 1.7, w * 1.3, 2, '#565d57').rock(x - w * 0.6, -0.1, z + 0.4, w * 0.8, w * 0.7, 1.2, '#666d63').ball(x, 0.76 + w, z, w * 0.75, 0.5, 1.2, '#4e7f3a'); if (r() > 0.4) tree(B, x, 0.78 + w, z, 0.5, 'pine'); } // grass and tree sit on the real top of the rock
      if (b === 3) B.rock(x, 0.4, z, w * 2.3, w * 2, 1.8, '#e9f8ff').rock(x + w, 0.2, z + 0.5, w * 1.3, w * 1.3, 1.4, '#bfe4f7').rock(x, -1.6, z, w * 2.2, 3, 1.6, '#86c4ea');
      if (b === 4 || b === 2) { const g = groundZ(x, z), k = b === 4 ? 0.5 : 0.62; const R = [1, 0.86, 1.12, 1.02, 1.35, 1.7], h = (0.4 - g) / 5; for (let i = 0; i < 5; i++) B.cyl(x, 0.1 - h * (i + 0.5), z, w * k * R[i], w * k * R[i + 1], h + 0.02, (b === 4 ? ['#2c2748', '#352f56'] : ['#565d57', '#4c544e'])[i % 2], { n: 7, j: 0.12 }); } // solid rock all the way to the sea floor
      if (b === 4) B.cone(x, 1.2, z, w * 0.6, 4 + r() * 3, '#2c2748', { n: 5, rz: (r() - 0.5) * 0.5 }).cone(x + 0.7, 0.6, z, w * 0.4, 2.6, '#3d3760', { n: 5, rz: -0.3 }).ball(x + 0.1, 1.4, z + 0.6, 0.25, 0.25, 0.25, '#48f0d8', { g: 2.5 });
    }
    for (const b of TW.BIOMES) if (b.x0 > x0 && b.x0 <= x0 + CH) { // a lit buoy marks each border
      const x = b.x0; B.cyl(x, 0.1, -2.4, 0.5, 0.62, 0.7, '#e0563f', { n: 9 }).cyl(x, 0.5, -2.4, 0.44, 0.5, 0.16, '#ffffff', { n: 9 }).cyl(x, 1.1, -2.4, 0.1, 0.3, 1.2, '#e0563f', { n: 5 }); lamp(B, x, 1.9, -2.4, 1.5); lampList.push({ x, y: 1.9, z: -1.9, c: '#ff8a5c', i: 14 });
    }
  }

  // ---- Tidewick island -----------------------------------------------------
  const SPOTS = api.SPOTS = [
    { id: 'yard', x: -6.5, npc: 'inga', label: 'Shipyard', at: 'Inga' }, { id: 'market', x: -18, npc: 'sela', label: 'Fish market', at: 'Sela' }, { id: 'tackle', x: -29, npc: 'ravi', label: 'Tackle shop', at: 'Ravi' },
    { id: 'board', x: -38.5, label: 'Order board' }, { id: 'hatchery', x: -49, npc: 'nell', label: 'Hatchery', at: 'Nell' }, { id: 'home', x: -59, label: 'Your cottage' },
    { id: 'bo', x: 6, npc: 'bo', quest: 1 }, { id: 'mara', x: -23.4, npc: 'mara', quest: 1 }, { id: 'juno', x: -43, npc: 'juno', quest: 1 }, { id: 'finn', x: -66, npc: 'finn', quest: 1 },
    { id: 'tiger', x: -12.2, npc: 'tiger', quest: 1 }, { id: 'pip', x: -33.8, npc: 'pip', quest: 1 }, { id: 'rosa', x: -53.6, npc: 'rosa', quest: 1 }, { id: 'nils', x: -72.5, npc: 'nils', quest: 1 },
  ];
  function house(B, x, z, w, h, d, wall, roof, o = {}) {
    const y = LAND - 0.1, zf = z + d / 2, trim = o.trim || '#f7ecd2';
    B.box(x, y + 0.15, z, w + 0.3, 0.4, d + 0.3, '#8d8790').box(x, y + h / 2 + 0.2, z, w, h, d, wall, { j: 0 });
    for (let i = 1; i < h / 0.42; i++) B.box(x, y + 0.25 + i * 0.42, zf + 0.005, w, 0.04, 0.03, trim, { j: 0.02 });
    for (const s of [1, -1]) B.box(x + s * w / 2, y + h / 2 + 0.2, zf, 0.16, h, 0.16, trim, { j: 0 });
    const rh = o.rh || 1.5, e = 0.45; // gable roof in rows of tiles
    for (const s of [1, -1]) for (let i = 0; i < 5; i++) { const t = i / 5, t2 = (i + 1) / 5, y1 = y + h + 0.2 + t * rh, y2 = y + h + 0.2 + t2 * rh + 0.06, z1 = z + s * (d / 2 + e) * (1 - t), z2 = z + s * (d / 2 + e) * (1 - t2); for (let k = 0; k < Math.round(w + 0.8); k++) { const a = x - w / 2 - 0.4 + k * (w + 0.8) / Math.round(w + 0.8), b = a + (w + 0.8) / Math.round(w + 0.8); B.quad([a, y1, z1], [b, y1, z1], [b, y2, z2], [a, y2, z2], roof, { j: 0.11 }); } }
    for (const s of [1, -1]) B.tri([x + s * w / 2, y + h + 0.2, z + d / 2], [x + s * w / 2, y + h + 0.2, z - d / 2], [x + s * w / 2, y + h + 0.2 + rh * 0.9, z], wall, { j: 0 });
    for (const wx of o.win || []) { B.box(x + wx, y + h * 0.55 + 0.2, zf + 0.03, 0.95, 1, 0.08, trim, { j: 0 }).box(x + wx, y + h * 0.55 + 0.2, zf + 0.06, 0.75, 0.8, 0.06, '#ffd58a', { g: 2.2, j: 0 }).box(x + wx, y + h * 0.55 + 0.2, zf + 0.1, 0.07, 0.8, 0.04, trim, { j: 0 }).box(x + wx, y + h * 0.55 + 0.2, zf + 0.1, 0.75, 0.07, 0.04, trim, { j: 0 }).box(x + wx, y + h * 0.55 - 0.38, zf + 0.15, 1, 0.2, 0.25, '#8a5a38'); for (let k = 0; k < 4; k++) B.ball(x + wx - 0.36 + k * 0.24, y + h * 0.55 - 0.22, zf + 0.17, 0.22, 0.2, 0.2, ['#ff8fa8', '#ffd24f', '#ffffff', '#ff6f52'][k]); }
    if (o.door !== undefined) B.box(x + o.door, y + 1.05, zf + 0.03, 1.05, 1.9, 0.1, trim, { j: 0 }).box(x + o.door, y + 1, zf + 0.07, 0.85, 1.75, 0.08, o.doorCol || '#8a4b34').ball(x + o.door + 0.28, y + 1, zf + 0.13, 0.1, 0.1, 0.1, '#ffd98a').box(x + o.door, y + 0.1, zf + 0.4, 1.3, 0.2, 0.7, '#a39aa0');
    if (o.chim) B.box(x + o.chim, y + h + rh + 0.2, z - 0.4, 0.5, 1.3, 0.5, '#a5604a').box(x + o.chim, y + h + rh + 0.85, z - 0.4, 0.62, 0.16, 0.62, '#7c4535');
  }
  function awning(B, x, z, w, y, c1, c2) { const n = Math.round(w / 0.5); for (let i = 0; i < n; i++) { const a = x - w / 2 + i * w / n, b = a + w / n; B.quad([a, y, z], [b, y, z], [b, y - 0.5, z + 1.3], [a, y - 0.5, z + 1.3], i % 2 ? c1 : c2, { j: 0 }).quad([a, y - 0.5, z + 1.3], [b, y - 0.5, z + 1.3], [b, y - 0.72, z + 1.3], [a, y - 0.72, z + 1.3], i % 2 ? c1 : c2, { j: 0 }); } for (const s of [1, -1]) B.box(x + s * (w / 2 - 0.08), y - 1.4, z + 1.22, 0.1, 1.9, 0.1, '#7a5236'); }
  function crate(B, x, y, z, s, fill) { B.box(x, y + s * 0.3, z, s, s * 0.6, s, '#b98a52').box(x, y + s * 0.5, z + s * 0.5, s * 1.04, s * 0.12, 0.05, '#8a6238').box(x, y + s * 0.15, z + s * 0.5, s * 1.04, s * 0.12, 0.05, '#8a6238'); if (fill) for (let i = 0; i < 5; i++) B.ball(x - s * 0.34 + i * s * 0.17, y + s * 0.64, z + (i % 2) * s * 0.2, s * 0.36, s * 0.2, s * 0.22, fill[i % fill.length], { rz: 0.3 }); }
  function post(B, x, z, y = LAND) { B.box(x, y + 1.2, z, 0.12, 2.6, 0.12, '#4a3a38').box(x + 0.25, y + 2.45, z, 0.6, 0.08, 0.08, '#4a3a38'); lamp(B, x + 0.5, y + 2.2, z, 1.25); lampList.push({ x: x + 0.5, y: y + 2.2, z: z + 0.5, c: '#ffb45e', i: 17 }); }
  function buildIsland() {
    const B = new Builder(), y = LAND;
    // shipyard: an open shed with a half-built hull
    for (const [px, pz] of [[-11, -6.5], [-3.5, -6.5], [-11, -2.6], [-3.5, -2.6]]) B.box(px, y + 1.6, pz, 0.24, 3.4, 0.24, '#7a5236');
    for (let i = 0; i < 9; i++) B.quad([-11.6 + i * 0.97, y + 3.2, -2], [-10.63 + i * 0.97, y + 3.2, -2], [-10.63 + i * 0.97, y + 4.5, -7.2], [-11.6 + i * 0.97, y + 4.5, -7.2], i % 2 ? '#3f8fa8' : '#4a9db5', { j: 0.05 });
    B.box(-7.2, y + 3.15, -2.02, 8.8, 0.22, 0.12, '#f7ecd2').box(-7.3, y + 0.35, -4.6, 5, 0.2, 0.3, '#8a6238'); for (let i = 0; i < 6; i++) B.box(-9.4 + i * 0.85, y + 0.9, -4.6, 0.12, 1, 1.7 - Math.abs(i - 2.3) * 0.22, '#d9b27a'); B.box(-7.3, y + 0.75, -3.75, 5, 0.3, 0.1, '#c98f56').box(-7.3, y + 1.1, -3.7, 5.2, 0.12, 0.12, '#b5743f');
    for (let i = 0; i < 4; i++) B.box(-11.8, y + 0.15 + i * 0.17, -1.7 - (i % 2) * 0.1, 2, 0.13, 0.5, '#c98f56'); B.cyl(-4.4, y + 0.45, -2, 0.36, 0.36, 0.9, '#9a6a3e').cyl(-4.4, y + 0.6, -2, 0.39, 0.39, 0.08, '#4a4450'); lamp(B, -7.3, y + 2.8, -2, 1.3); lampList.push({ x: -7.3, y: y + 2.6, z: -1.2, c: '#ffc070', i: 15 });
    // fish market: stall, ice trays, hanging sign
    house(B, -18.5, -5.6, 5.2, 2.7, 3, '#e8705a', '#4a5f8a', { win: [-1.5, 1.5], door: 0, chim: 1.7 }); awning(B, -18.5, -4.1, 5.8, y + 2.7, '#ffffff', '#ff6f52');
    B.box(-18.5, y + 0.45, -2.2, 4.6, 0.9, 0.9, '#b98a52').box(-18.5, y + 0.93, -2.2, 4.8, 0.1, 1.05, '#f4ead2'); for (let i = 0; i < 4; i++) { B.box(-20.1 + i * 1.07, y + 1.03, -2.15, 0.95, 0.14, 0.8, '#dff3fa'); for (let k = 0; k < 4; k++) B.ball(-20.4 + i * 1.07 + k * 0.2, y + 1.14, -2.1 + (k % 2) * 0.16, 0.4, 0.15, 0.17, ['#6f95b8', '#e08a5a', '#8fb06a', '#d8a0b8'][(i + k) % 4], { rz: 0.15 }); }
    crate(B, -22, y, -2, 0.9, ['#6f95b8', '#a8c0d0']); crate(B, -15.1, y, -2.2, 0.8, ['#e08a5a', '#f0b080']); lamp(B, -15.7, y + 1.8, -2.8, 1.2); lampList.push({ x: -17.2, y: y + 2, z: -1.6, c: '#ffbe6a', i: 18 });
    // tackle shop
    house(B, -29.5, -5.8, 6, 3, 3.2, '#4f9f93', '#8a4b5c', { win: [-2, 2], door: 0, doorCol: '#e8b84a', rh: 1.9 }); B.box(-29.5, y + 3.3, -3.5, 3.1, 1.05, 0.14, '#7a5236', { j: 0 }).box(-29.5, y + 3.3, -3.42, 2.86, 0.82, 0.08, '#f7ecd2', { j: 0 }).ball(-29.85, y + 3.3, -3.35, 1.15, 0.5, 0.12, '#2f7fd6', { j: 0 }).tri([-30.3, y + 3.3, -3.33], [-30.75, y + 3.56, -3.33], [-30.75, y + 3.04, -3.33], '#2f7fd6', { j: 0 }).box(-29.5, y + 3.36, -3.27, 0.09, 0.09, 0.04, '#14161f', { j: 0 }).box(-28.6, y + 3.36, -3.34, 0.08, 0.5, 0.06, '#2c2a33', { j: 0 }).box(-28.74, y + 3.08, -3.34, 0.36, 0.08, 0.06, '#2c2a33', { j: 0 }).box(-28.9, y + 3.18, -3.34, 0.08, 0.2, 0.06, '#2c2a33', { j: 0 }); for (const s of [1, -1]) B.box(-29.5 + s * 1.2, y + 3.95, -3.6, 0.06, 0.4, 0.06, '#4a3a38');
    for (let i = 0; i < 5; i++) B.box(-33.4 + i * 0.22, y + 1.1, -3.4, 0.06, 2.1, 0.06, ['#c9503c', '#e8b84a', '#4f9f93', '#8a5a9c', '#b98a52'][i], { rx: -0.14 }); B.box(-32.95, y + 0.9, -3.45, 1.4, 0.1, 0.12, '#7a5236'); crate(B, -26.2, y, -3, 0.9, ['#ff6f52', '#ffffff']);
    // plaza: pink tree, bench, board, flags
    tree(B, -35.8, y, -5.5, 1.35, 'pink'); B.box(-35.6, y + 0.45, -2.2, 1.9, 0.12, 0.55, '#b98a52').box(-35.6, y + 0.85, -2.45, 1.9, 0.4, 0.08, '#b98a52').box(-36.3, y + 0.2, -2.2, 0.1, 0.45, 0.5, '#4a3a38').box(-34.9, y + 0.2, -2.2, 0.1, 0.45, 0.5, '#4a3a38');
    B.box(-39.6, y + 1, -1.9, 0.15, 2.2, 0.15, '#7a5236').box(-37.6, y + 1, -1.9, 0.15, 2.2, 0.15, '#7a5236').box(-38.6, y + 1.45, -1.9, 2.1, 1.25, 0.12, '#9a6a3e').box(-38.6, y + 2.2, -1.85, 2.5, 0.16, 0.5, '#e0563f'); for (const [a, b, c] of [[-39.2, 1.6, '#fff3df'], [-38.6, 1.35, '#ffe08a'], [-38.05, 1.6, '#fff3df']]) B.box(a, y + b, -1.8, 0.45, 0.6, 0.03, c).box(a, y + b + 0.22, -1.77, 0.08, 0.08, 0.03, '#e0563f');
    for (let i = 0; i < 12; i++) { const t = i / 11, fx = lerp(-26.1, -21.9, t), fy = y + 3.5 - Math.sin(t * 3.14) * 0.6; B.tri([fx, fy, -2.6], [fx + 0.3, fy, -2.6], [fx + 0.15, fy - 0.35, -2.6], ['#ff6f52', '#ffd24f', '#6fd0c8', '#ffffff'][i % 4], { s: 0.05, y0: fy - 2 }); }
    // hatchery: glass tanks full of eggs
    house(B, -49.5, -6, 6, 2.6, 3, '#b79adf', '#4f6f9a', { win: [2], door: 0.2, trim: '#f4efff', chim: -2 });
    for (let i = 0; i < 2; i++) { const tx = -51.9 + i * 1.75; B.box(tx, y + 0.2, -2.7, 1.4, 0.4, 1, '#6a5a7a').box(tx, y + 0.48, -2.7, 1.2, 0.2, 0.8, '#e6cf94').box(tx, y + 1.5, -2.7, 1.4, 0.12, 1, '#6a5a7a').box(tx, y + 0.98, -3.15, 1.3, 0.9, 0.05, '#6fe0d8', { g: -0.3, j: 0 }); for (const s of [1, -1]) B.box(tx + 0.64 * s, y + 0.98, -2.25, 0.07, 0.95, 0.07, '#6a5a7a'); for (let k = 0; k < 3; k++) B.box(tx - 0.4 + k * 0.4, y + 0.72, -2.9, 0.06, 0.4, 0.05, '#4fae6a', { s: 0.1, y0: y + 0.5 }); } lampList.push({ x: -51, y: y + 1.4, z: -1.8, c: '#5ff0dc', i: 9 });
    // cottage
    house(B, -59.2, -5.4, 4.8, 2.6, 3.2, '#f2dca6', '#c9503c', { win: [-1.4], door: 0.9, doorCol: '#4a7f9a', chim: -1.5, rh: 1.7 }); for (let i = 0; i < 12; i++) if (i !== 6 && i !== 7) B.box(-62.6 + i * 0.6, y + 0.35, -2.7, 0.12, 0.75, 0.08, '#fff8ea'); B.box(-60.8, y + 0.42, -2.7, 3.7, 0.09, 0.06, '#fff8ea').box(-56.8, y + 0.42, -2.7, 1.5, 0.09, 0.06, '#fff8ea').box(-56.2, y + 0.75, -3, 0.12, 1, 0.12, '#7a5236').box(-56.2, y + 1.35, -2.9, 0.4, 0.35, 0.55, '#e0563f'); lampList.push({ x: -60, y: y + 1.8, z: -2.4, c: '#ffb45e', i: 8 });
    // lighthouse on its hill
    const ly = ground(-73) - 0.1; for (let i = 0; i < 7; i++) B.cyl(-73, ly + 0.7 + i * 1.25, -5.5, 1.35 - i * 0.1 - 0.1, 1.35 - i * 0.1, 1.27, i % 2 ? '#e0563f' : '#fbf4e4', { n: 12, j: 0.01 }); B.cyl(-73, ly + 9.0, -5.5, 1.15, 1.15, 0.16, '#3a3844', { n: 12 }).cyl(-73, ly + 9.6, -5.5, 0.5, 0.5, 1.1, '#ffe9a8', { n: 9, g: 5, j: 0 }).cone(-73, ly + 10.6, -5.5, 0.95, 0.9, '#e0563f', { n: 12 }); for (let i = 0; i < 8; i++) B.box(-73 + Math.cos(i * 0.785) * 0.72, ly + 9.6, -5.5 + Math.sin(i * 0.785) * 0.72, 0.07, 1.1, 0.07, '#3a3844'); B.box(-73, ly + 0.95, -4.15, 0.9, 1.7, 0.2, '#4a7f9a').box(-73.1, ly + 4.4, -4.5, 0.5, 0.7, 0.12, '#ffd58a', { g: 2.4, j: 0 });
    api.beamAt = [-73, ly + 9.6, -5.5];
    // dock on posts, with rope, crates and lamps
    for (let x = DOCK.x0; x < DOCK.x1; x += 0.5) B.box(x + 0.25, DOCK.y - 0.07, -0.1, 0.46, 0.14, 2.5, '#b58a5a', { j: 0.12 }); for (let x = DOCK.x0 + 1; x <= DOCK.x1; x += 3.5) for (const z of [1.05, -1.3]) B.cyl(x, -2, z, 0.14, 0.16, 6.2 + (z < 0 ? 0.6 : 0), '#7a5236', { n: 6 }).cyl(x, DOCK.y + (z < 0 ? 0.75 : 0.15), z, 0.17, 0.17, 0.12, '#f4ead2', { n: 6 });
    B.box(13, DOCK.y - 0.2, 1.1, 22, 0.14, 0.12, '#8a6238'); crate(B, 9.5, DOCK.y, -0.95, 0.7, ['#8fb06a', '#a8c0d0']); B.cyl(4, DOCK.y + 0.4, -1, 0.3, 0.3, 0.8, '#9a6a3e').cyl(4, DOCK.y + 0.4, -1, 0.33, 0.33, 0.08, '#4a4450'); MODELS.ringBuoy(B, 16.5, DOCK.y + 0.6, -1.12); B.box(DOCK.x1 - 0.1, -0.1, 0.6, 0.1, 2.4, 0.08, '#8a6238').box(DOCK.x1 - 0.1, -0.1, 0.1, 0.1, 2.4, 0.08, '#8a6238'); for (let i = 0; i < 5; i++) B.box(DOCK.x1 - 0.08, -1 + i * 0.4, 0.35, 0.1, 0.08, 0.55, '#8a6238');
    post(B, 12, -1.25, DOCK.y - 0.1); post(B, 22.6, -1.25, DOCK.y - 0.1);
    for (const x of [-13, -24.8, -33.6, -45.4, -55, -64.6]) post(B, x, -1.7, ground(x));
    for (const [x, z, k, t] of [[-1.4, -4.5, 1, 'palm'], [1.3, -7.5, 0.85, 'palm'], [-13.4, -7.8, 1.2, ''], [-23.8, -8, 1.1, ''], [-25.2, -8.6, 1, 'pine'], [-34.1, -8.6, 1.2, 'pine'], [-41.5, -7.5, 1.25, ''], [-44.6, -8.4, 1.1, 'pine'], [-54.6, -7.6, 1.2, 'pink'], [-64.3, -8, 1.25, 'pine'], [-66.4, -6.6, 1, 'pine'], [-68.9, -8.4, 1.3, 'pine'], [-77.4, -7, 1.2, 'pine'], [-79.5, -4, 1, 'pine']]) tree(B, x, groundZ(x, z) - 0.1, z, k, t);
    for (const [x, z, s] of [[-42.2, -3, 1], [-14.4, -3.4, 0.9], [-54.2, -3, 0.8], [-69, -3, 1.3], [-76, -3, 1.1]]) B.ball(x, ground(x) + 0.25, z, 1.2 * s, 0.85 * s, 0.9 * s, '#5fa548', { j: 0.1 }).ball(x + 0.5, ground(x) + 0.15, z + 0.2, 0.8 * s, 0.6 * s, 0.7 * s, '#74b955', { j: 0.1 });
    scene.add(mesh(B));
    const cone = new THREE.BufferGeometry(); cone.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.35, 0, 34, 3.4, 0, 34, -3.4, 0, 0, 0.35, 0, 34, -3.4, 0, 0, -0.35, 0], 3));
    beam = new THREE.Mesh(cone, new THREE.ShaderMaterial({ uniforms: { a: uf(0) }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float x; void main(){ x = position.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float x; uniform float a; void main(){ gl_FragColor = vec4(vec3(1.0, 0.86, 0.55) * a * exp(-x * 0.09), 1.0); }' })); beam.position.set(...api.beamAt); beam.frustumCulled = false; scene.add(beam);
  }
  // one shipwreck rests in every sea from the Coral Gardens outward
  api.WRECKS = TW.BIOMES.map(b => b.x0 + (b.x1 - b.x0) * 0.56);
  function wrecks() { for (let b = 1; b < 5; b++) { const m = MODELS.wreck(b), x = api.WRECKS[b]; m.position.set(x, ground(x) - 0.15, -1.4); m.rotation.z = Math.atan2(ground(x + 3) - ground(x - 3), 6) + 0.05; scene.add(m); } }
  // the Hollow Deep's volcanoes sleep until the Volcano event
  api.VOLC = [[778, 0.8], [846, 1.25], [905, 0.75], [962, 1.1]]; const cones = [], LAV0 = C('#2e1714'), LAV1 = new THREE.Color(3.2, 0.75, 0.12);
  function volcanoes() { for (const [x, s] of api.VOLC) { const m = MODELS.volcano(s); m.position.set(x, 0, -7.2); m.visible = false; scene.add(m); cones.push(m); } }
  let beam; const fogs = [];
  function fogBanks() { // drifting banks of fog at three depths, so near things stay clear
    [[-7, 0.75], [-2.6, 0.5], [1.2, 0.3]].forEach(([z, a], i) => { const g = new THREE.PlaneGeometry(80, 11); g.translate(0, 5.4, 0); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uT: U.uT, uFog: sky.uFog, uHor: sky.uHor, uNight: U.uNight, a: uf(a), s: uf(i * 13) }, transparent: true, depthWrite: false, vertexShader: 'varying vec3 w; void main(){ vec4 q = modelMatrix * vec4(position, 1.0); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }', fragmentShader: `varying vec3 w; uniform float uT, uFog, uNight, a, s; uniform vec3 uHor; ${NOISE} void main(){ float n = fbm(vec2(w.x * 0.11 + uT * 0.05 + s, w.y * 0.32 - uT * 0.02)); float k = smoothstep(0.22, 0.75, n + 0.28 - w.y * 0.06) * smoothstep(-0.1, 0.6, w.y); gl_FragColor = vec4(mix(uHor, vec3(0.88, 0.93, 0.96) * (1.0 - uNight * 0.75), 0.6), floor(k * 7.0 + 0.5) / 7.0 * a * uFog); }` })); m.position.z = z; m.frustumCulled = false; m.renderOrder = 8 + i * 2; m.visible = false; scene.add(m); fogs.push(m); });
  }

  // ---- rain, snow and pixel particles --------------------------------------
  function weather() {
    const n = 420, p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = Math.random(), b = Math.random(), c = Math.random(); for (let k = 0; k < 2; k++) { p.set([a, b, c], i * 6 + k * 3); e[i * 2 + k] = k; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
    const V = `uniform float uT, uA; uniform vec2 uC; varying float vA; `;
    rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: { uT: U.uT, uA: uf(0), uC: { value: new THREE.Vector2() } }, transparent: true, depthWrite: false, vertexShader: V + 'attribute float e; void main(){ vec3 q = position; float f = fract(q.y - uT * (1.5 + q.z * 0.5)); float x = fract(q.x + f * 0.12 - uC.x / 44.0) * 44.0 - 22.0 + uC.x; float y = f * 16.0 + e * 0.8; vA = uA * step(q.z, uA); gl_Position = projectionMatrix * viewMatrix * vec4(x + e * 0.14, y, q.z * -9.0 + 1.0, 1.0); }', fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.62, 0.74, 0.9, vA * 0.5); }' })); rain.frustumCulled = false; scene.add(rain);
    const m = 260, p2 = new Float32Array(m * 3).map(() => Math.random()), g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(p2, 3));
    snow = new THREE.Points(g2, new THREE.ShaderMaterial({ uniforms: rain.material.uniforms.uT && { uT: U.uT, uA: uf(0), uC: { value: new THREE.Vector2() }, uL: sky.uLit }, transparent: true, depthWrite: false, vertexShader: V + 'void main(){ vec3 q = position; float f = fract(q.y - uT * (0.06 + q.z * 0.05)); float x = fract(q.x + sin(uT * 0.4 + q.z * 9.0) * 0.02 - uC.x / 44.0) * 44.0 - 22.0 + uC.x; vA = uA; gl_PointSize = q.z > 0.7 ? 2.0 : 1.0; gl_Position = projectionMatrix * viewMatrix * vec4(x, f * 14.0, q.z * -8.0 + 1.0, 1.0); }', fragmentShader: 'varying float vA; uniform float uL; void main(){ gl_FragColor = vec4(vec3(0.95, 0.98, 1.0) * (0.35 + uL * 0.7), vA); }' })); snow.frustumCulled = false; scene.add(snow);
  }
  const MAXP = 260, list = []; const pm = new THREE.Matrix4(), pq = new THREE.Quaternion(), pp = new THREE.Vector3(), ps = new THREE.Vector3(), pc = new THREE.Color();
  function particles() { parts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), MAXP); parts.setColorAt(0, pc); parts.frustumCulled = false; parts.count = 0; scene.add(parts); }
  // o: n how many, v speed, up, g gravity, life, size, c colours, spread, lit (glows through the night)
  api.burst = (x, y, z, o) => { for (let i = 0; i < (o.n || 8); i++) { if (list.length >= MAXP) list.shift(); const a = Math.random() * 6.283, v = (o.v || 1) * (0.4 + Math.random() * 0.8); list.push({ x: x + (Math.random() - 0.5) * (o.spread || 0.2), y: y + (Math.random() - 0.5) * (o.sy || 0.1), z: z + (Math.random() - 0.5) * 0.4, vx: Math.cos(a) * v + (o.vx || 0), vy: Math.abs(Math.sin(a)) * v + (o.up || 0), g: o.g === undefined ? 7 : o.g, t: 0, life: (o.life || 0.7) * (0.6 + Math.random() * 0.7), s: (o.size || 0.1) * (0.7 + Math.random() * 0.6), c: o.c[Math.floor(Math.random() * o.c.length)], lit: o.lit || 0, sea: o.sea }); } };
  api.splash = (x, big = 1) => { const y = wave(x, 0, api.t) + 0.05; api.burst(x, y, 0.3, { n: Math.round(10 * big), v: 1.7 * Math.sqrt(big), up: 2 * Math.sqrt(big), c: ['#ffffff', '#c9f2f5', '#8fdbe0'], size: 0.11, spread: 0.5 * big }); };
  function stepParts(dt, lit) {
    let k = 0; for (let i = list.length - 1; i >= 0; i--) { const p = list[i]; p.t += dt; if (p.t > p.life || (p.sea && p.y > wave(p.x, 0, api.t) - 0.1)) { list.splice(i, 1); continue; } p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    for (const p of list) { const s = p.s * Math.min(1, (1 - p.t / p.life) * 2.5); pm.compose(pp.set(p.x, p.y, p.z), pq, ps.set(s, s, s)); parts.setMatrixAt(k, pm); pc.set(p.c).multiplyScalar(p.lit ? p.lit : lit); parts.setColorAt(k++, pc); }
    parts.count = k; parts.instanceMatrix.needsUpdate = true; if (parts.instanceColor) parts.instanceColor.needsUpdate = true;
  }

  // ---- time of day ---------------------------------------------------------
  // hour, sky top, middle, horizon, light colour, light strength, shade colour, shade strength, night
  const DAY = [[0, '#070b22', '#101f42', '#234063', '#86a6ee', 0.95, '#3a558f', 0.75, 1], [4.4, '#0a1030', '#1b2850', '#3c4f7a', '#86a6ee', 0.7, '#3f5890', 0.75, 1], [5.4, '#24305f', '#75577f', '#f09a7a', '#ffa070', 0.35, '#6a6a9a', 0.85, 0.7], [6.4, '#4573b0', '#f0a888', '#ffd592', '#ffb06a', 2.2, '#9a92b0', 1, 0.2], [8, '#3c90d2', '#86cbe8', '#dcf2ea', '#ffe7bd', 3.1, '#a9c4dc', 1.15, 0], [12, '#2b82d4', '#70bfec', '#cdeff2', '#fff5de', 3.5, '#b4d0e4', 1.25, 0], [16, '#3a86cc', '#8cc6e0', '#f4ebc9', '#ffe2ac', 3.1, '#b0c0d6', 1.15, 0], [17.8, '#4a64a4', '#f0987a', '#ffcf7c', '#ff9c52', 2.5, '#a08cae', 1, 0.15], [19, '#28305f', '#9a527c', '#f5806a', '#ff7a58', 0.9, '#75699c', 0.9, 0.6], [20, '#10183c', '#2e2f60', '#6a5480', '#86a6ee', 0.5, '#465a92', 0.78, 0.95], [21, '#070b22', '#101f42', '#234063', '#86a6ee', 0.95, '#3a558f', 0.75, 1], [24, '#070b22', '#101f42', '#234063', '#86a6ee', 0.95, '#3a558f', 0.75, 1]].map(r => r.map((v, i) => (typeof v === 'string' ? C(v) : v)));
  const redT = C('#1c0610'), redM = C('#3d0d18'), redH = C('#8a2420'), redL = C('#ff6a52'), redA = C('#7a4058'), redS = C('#7a2a3c'), redD = C('#2a0c24'), heT = C('#2a1426'), heM = C('#6b2a2c'), heH = C('#ff8a3c'), heA = C('#b0706a'), heS = C('#a04a3c'), heD = C('#34122a'), blS = C('#7fe08a'), blD = C('#1c6a4a');
  const now = { top: C(0), mid: C(0), hor: C(0), li: C(0), lk: 1, am: C(0), ak: 1, night: 0 }, tc = C(0), grey = C('#39434f');
  // how far land looks in each biome: height, spikiness, sea floor line
  const PEAK = [[1, 0, 0, '#5f9a86'], [0.55, 0, -4, '#5fa58c'], [1.35, 0.35, -8, '#47675f'], [1.5, 0.8, -12, '#cfe6f2'], [0.9, 1, -20, '#3a3560']].map(p => [...p.slice(0, 3), C(p[3])]);
  const shal = TW.BIOMES.map(b => C(b.shal)), deep = TW.BIOMES.map(b => C(b.deep));
  let bio = 0;
  function light(cx, cy) {
    const h = api.hour; let i = 0; while (i < DAY.length - 2 && h >= DAY[i + 1][0]) i++; const a = DAY[i], b = DAY[i + 1], t = clamp((h - a[0]) / (b[0] - a[0])), st = api.storm;
    now.top.lerpColors(a[1], b[1], t); now.mid.lerpColors(a[2], b[2], t); now.hor.lerpColors(a[3], b[3], t); now.li.lerpColors(a[4], b[4], t); now.lk = lerp(a[5], b[5], t); now.am.lerpColors(a[6], b[6], t); now.ak = lerp(a[7], b[7], t); now.night = lerp(a[8], b[8], t);
    if (st > 0) { tc.copy(grey).multiplyScalar(1 - now.night * 0.72); now.top.lerp(tc, st * 0.85); now.mid.lerp(tc.multiplyScalar(1.25), st * 0.85); now.hor.lerp(tc.multiplyScalar(1.3), st * 0.8); now.lk *= 1 - st * 0.72; now.ak *= 1 - st * 0.2; now.night = Math.max(now.night, st * 0.62); }
    const rd = api.red * now.night; if (rd > 0.003) { now.top.lerp(redT, rd * 0.85); now.mid.lerp(redM, rd * 0.85); now.hor.lerp(redH, rd * 0.85); now.li.lerp(redL, rd * 0.85); now.am.lerp(redA, rd * 0.7); }
    const ht = api.heat; if (ht > 0.003) { now.top.lerp(heT, ht * 0.75); now.mid.lerp(heM, ht * 0.75); now.hor.lerp(heH, ht * 0.75); now.li.lerp(heH, ht * 0.5); now.am.lerp(heA, ht * 0.5); now.lk *= 1 - ht * 0.3; now.night = Math.max(now.night, ht * 0.45); }
    if (api.fog > 0.003) { now.lk *= 1 - api.fog * 0.45; now.ak *= 1 + api.fog * 0.15; } sky.uRed.value = api.red; sky.uFog.value = api.fog;
    U.uNight.value = now.night; U.uStorm.value = st; const day = h > 5.2 && h < 19.4;
    // the sun crosses the view from the sea side to the hills
    const an = day ? (h - 5.2) / 14.2 : ((h + 24 - 19.4) % 24) / 9.8; const sx = lerp(11, -11, an), sy = Math.sin(an * Math.PI) * 6.6 - 0.5;
    sky.uSun.value.set(sx, day ? sy : -5, day ? 1 : 0); sky.uMoon.value.set(sx * 0.8, day ? -6 : Math.sin(an * Math.PI) * 5.6 - 0.4);
    sun.color.copy(now.li); sun.intensity = now.lk * (1 + api.flash * 3); hemi.color.copy(now.am); hemi.groundColor.copy(now.am).multiplyScalar(0.62); hemi.intensity = now.ak * 1.5 + api.flash * 2;
    sun.target.position.set(cx, cy - 1, -3); sun.position.set(cx + sx * 1.5, cy - 1 + 12 + sy * 2.4, 17); sun.target.updateMatrixWorld();
    const tb = clamp(cx / 1000), bi = TW.biomeAt(Math.max(0, cx)), next = TW.BIOMES[bi + 1], k = next ? smooth(next.x0 - 26, next.x0 + 4, cx) : 0, q = bi + k; bio = q;
    const i0 = Math.floor(q), i1 = Math.min(4, i0 + 1), f = q - i0, A = PEAK[i0], Bp = PEAK[i1];
    sky.uShal.value.lerpColors(shal[i0], shal[i1], f); sky.uDeep.value.lerpColors(deep[i0], deep[i1], f); if (rd > 0.003) { sky.uShal.value.lerp(redS, rd * 0.6); sky.uDeep.value.lerp(redD, rd * 0.6); } if (ht > 0.003) { sky.uShal.value.lerp(heS, ht * 0.5); sky.uDeep.value.lerp(heD, ht * 0.5); } if (api.bloom > 0.003) { sky.uShal.value.lerp(blS, api.bloom * 0.5); sky.uDeep.value.lerp(blD, api.bloom * 0.5); } sky.uPeak.value.set(lerp(A[0], Bp[0], f), lerp(A[1], Bp[1], f), lerp(A[2], Bp[2], f)); sky.uFar.value.lerpColors(A[3], Bp[3], f);
    sky.uLit.value = lerp(1.0, 0.24, now.night) * (1 - st * 0.25) + api.flash * 0.5; sky.uTop.value.copy(now.top); sky.uMid.value.copy(now.mid); sky.uHor.value.copy(now.hor); sky.uFar.value.multiplyScalar(lerp(0.85, 0.16, now.night));
    sky.uSunC.value.copy(now.li).multiplyScalar(day ? Math.min(1, now.lk / 2.2) : 0.4); sky.uStars.value = api.stars; sky.uAur.value = Math.max(smooth(2.5, 3, q) * (1 - smooth(3.6, 4, q)) * 0.9, api.stars * 0.5); sky.uFlash.value = api.flash;
    surfU.uSunX.value = cx + (day ? sx : sx * 0.8); surfU.uGl.value = (day ? 1 - smooth(7.5, 10, h) * (1 - smooth(15, 17.5, h)) * 0.75 : 0.7) * (1 - st); U.uCaus.value = (1 - now.night * 0.9) * (1 - st * 0.8); volU.uRay.value = (1 - now.night * 0.72) * (1 - st * 0.85);
    finU.uWarm.value.set(lerp(1, 0.96, now.night), 1, lerp(1, 1.07, now.night)); finU.uVig.value = lerp(0.28, 0.6, now.night); api.night = now.night; api.lit = sky.uLit.value;
    api.snow = smooth(2.6, 3, q) * (1 - smooth(3.6, 3.95, q)) + api.white;
  }

  // extra lights: [x, y, z, colour, strength] given by the game (boat lamps, hook)
  function lamps(cx, cy, extra) {
    const all = extra.map(e => ({ x: e[0], y: e[1], z: e[2], c: e[3], i: e[4], d: -1 })); for (const l of lampList) { const d = Math.abs(l.x - cx); if (d < 21) all.push({ ...l, i: l.i * now.night * smooth(21, 14, d), d }); }
    all.sort((a, b) => a.d - b.d);
    for (let i = 0; i < N_LIGHT; i++) { const l = all[i], p = pts[i]; if (!l || l.i < 0.02) { p.intensity = 0; lc[i].set(0, 0, 0); lp[i].set(cx, -99, 0, 0); continue; } tc.set(l.c); p.position.set(l.x, l.y, l.z); p.color.copy(tc); p.intensity = l.i * (0.96 + 0.04 * Math.sin(api.t * 9 + l.x)); lp[i].set(l.x, l.y, l.z, Math.min(1, l.i / 12)); lc[i].set(tc.r, tc.g, tc.b); }
  }

  // ---- one frame. view: { x, y (look-at point), zoom } ---------------------
  function frame(dt, t, view, extra) {
    api.t = t; U.uT.value = t % 10000; U.uSw.value += dt * (1.5 + api.storm * 1.3); sky.uCl.value += dt * (0.008 + api.storm * 0.02);
    for (const f of fogs) { f.visible = api.fog > 0.01; f.position.x = view.x; } const z = view.zoom || 1, px = z / PPU * api.fit; const hw = W * px / 2, hh = H * px / 2;
    // the camera moves in whole pixels; what is left over shifts the finished picture
    const sx = Math.round(view.x / px) * px, sc = view.y * CT, ss = Math.round(sc / px) * px, rx = (view.x - sx) / px, ry = (sc - ss) / px, yy = ss / CT; api.view = { x: view.x, s: sc, px };
    cam.left = -hw; cam.right = hw; cam.top = hh; cam.bottom = -hh; cam.updateProjectionMatrix(); cam.position.set(sx, yy + ST * 60, CT * 60); cam.lookAt(sx, yy, 0); cam.updateMatrixWorld();
    light(sx, Math.max(yy, -20)); lamps(sx, yy, extra || []);
    const snap = 0.5; surf.position.x = Math.round(sx / snap) * snap; vol.position.x = surf.position.x; const wide = Math.max(1, hw / 30); surf.scale.x = vol.scale.x = wide;
    volU.uMurk.value = api.murk; finU.uHide.value = Math.min(1, api.murk * 1.2); finU.uTopV.value = (-1.46 * ST - 0.35 - ss + hh) / (2 * hh); finU.uSoft.value = 0.6 / (2 * hh); surf.visible = vol.visible = sx + hw > 3; sky.uCam.value.set(sx, ss); sky.uHalf.value.set(hw, hh); sky.uPx.value = px; surfU.uHzUv.value = (sky.uHz.value - ss + hh) / (2 * hh);
    rain.material.uniforms.uA.value = api.storm; rain.visible = api.storm > 0.02; rain.material.uniforms.uC.value.x = sx; snow.material.uniforms.uA.value = Math.min(1.6, api.snow * 0.9); for (const m of cones) { m.visible = Math.abs(m.position.x - sx) < hw + 9; if (m.visible) m.lava.material.color.lerpColors(LAV0, LAV1, api.heat * (0.8 + 0.2 * Math.sin(t * 2.1 + m.position.x))); } snow.visible = api.snow > 0.02; snow.material.uniforms.uC.value.x = sx;
    const ba = t * 0.5, bc = Math.cos(ba); beam.rotation.y = bc >= 0 ? 0 : Math.PI; beam.scale.x = Math.max(0.02, Math.abs(bc)); beam.material.uniforms.a.value = now.night * 0.36 * smooth(0, 0.35, Math.abs(bc)); beam.visible = now.night > 0.05 && sx < 30;
    // ground strips
    const c0 = Math.floor((sx - hw - 2) / CH), c1 = Math.floor((sx + hw + 2) / CH); for (let c = c0; c <= c1; c++) if (!chunks.has(c) && c >= -3 && c < 27) chunks.set(c, chunk(c)); for (const [c, m] of chunks) m.visible = c >= c0 && c <= c1;
    stepParts(dt, 0.5 + now.ak * 0.7 * (1 - now.night * 0.6));
    blit(skyMat, bgRT); copyM.uniforms.t.value = bgRT.texture; R.setRenderTarget(rt); R.clear(true, true, false); blit(copyM, rt); R.shadowMap.needsUpdate = frameNo++ % (low ? 3 : 2) === 0; R.render(scene, cam);
    brightM.uniforms.t.value = rt.texture; blit(brightM, b1); for (let i = 0; i < (low > 1 ? 1 : 2); i++) { blurM.uniforms.t.value = b1.texture; blurM.uniforms.d.value.set((1 + i) / b1.width, 0); blit(blurM, b2); blurM.uniforms.t.value = b2.texture; blurM.uniforms.d.value.set(0, (1 + i) / b1.height); blit(blurM, b1); }
    finU.t.value = rt.texture; finU.z.value = rt.depthTexture; finU.g.value = b1.texture; blit(finM, finRT);
    upM.uniforms.t.value = finRT.texture; upM.uniforms.off.value.set((1 + rx) / W, (1 + ry) / H); blit(upM, null);
  }
  // world point to CSS pixels
  api.toScreen = (x, y, z = 0) => { const v = api.view, s = y * CT - z * ST, k = scale / Math.min(window.devicePixelRatio || 1, 2); return [((x - v.x) / v.px + pw / 2) * k, (ph / 2 - (s - v.s) / v.px) * k]; };
  api.toWorld = (mx, my) => { const v = api.view, k = scale / Math.min(window.devicePixelRatio || 1, 2); return [(mx / k - pw / 2) * v.px + v.x, ((ph / 2 - my / k) * v.px + v.s) / CT]; };
  api.halfW = () => api.vw / PPU / 2;

  // ---- small pictures of models for menus ----------------------------------
  const icons = {}; let iS, iC, iRT, iSpin;
  api.icon = (key, make, w = 72, h = 48, turn = 0.35, wide = 0) => {
    if (icons[key]) return icons[key];
    if (!iS) { iS = new THREE.Scene(); iS.add(new THREE.HemisphereLight(0xffffff, 0x9aa4c0, 2.6)); const d = new THREE.DirectionalLight(0xfff0d8, 2.6); d.position.set(3, 5, 6); iS.add(d); iC = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60); iSpin = new THREE.Group(); iS.add(iSpin); }
    const o = make(); iSpin.add(o); iSpin.rotation.set(0.2, -turn, 0); iSpin.updateMatrixWorld(true); const bx = new THREE.Box3().setFromObject(o), c = bx.getCenter(new THREE.Vector3()), s = bx.getSize(new THREE.Vector3()), k = Math.max((wide || s.x) / w, s.y / h) * 0.54;
    iC.left = -w * k; iC.right = w * k; iC.top = h * k; iC.bottom = -h * k; iC.position.set(c.x, c.y, c.z + 30); iC.lookAt(c); iC.updateProjectionMatrix(); iRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType });
    const n = U.uNight.value, cs = U.uCaus.value; U.uNight.value = 0.5; U.uCaus.value = 0; R.setRenderTarget(iRT); R.setClearColor(0, 0); R.clear(); R.render(iS, iC); const px = new Uint8Array(w * h * 4); R.readRenderTargetPixels(iRT, 0, 0, w, h, px); R.setRenderTarget(null); U.uNight.value = n; U.uCaus.value = cs; iSpin.remove(o); iRT.dispose();
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), im = g.createImageData(w, h); const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : px[((h - 1 - y) * w + x) * 4 + 3]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = ((h - 1 - y) * w + x) * 4, b = (y * w + x) * 4; if (px[a + 3] > 60) { for (let q = 0; q < 3; q++) im.data[b + q] = 255 * Math.pow(Math.min(1, px[a + q] / 255), 0.4545); im.data[b + 3] = 255; } else if (at(x + 1, y) > 60 || at(x - 1, y) > 60 || at(x, y + 1) > 60 || at(x, y - 1) > 60) { im.data[b] = 18; im.data[b + 1] = 30; im.data[b + 2] = 38; im.data[b + 3] = 255; } }
    g.putImageData(im, 0, 0); return icons[key] = cv.toDataURL();
  };
  api.info = () => ({ calls: R.info.render.calls, W, H, scale, bio }); api.init = init; api.frame = frame;
  return api;
})();
