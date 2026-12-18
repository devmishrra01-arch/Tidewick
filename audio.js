// Tidewick: every sound is made here, there are no audio files.
const AUDIO = (() => {
  let A, out, mus, sea, rain, wind, nb, last = {}, next = 0, step = 0;
  const S = () => GAME.S;
  function wake() {
    if (A) { if (A.state === 'suspended') A.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; A = new C(); out = A.createGain(); out.gain.value = 0.55; out.connect(A.destination); mus = A.createGain(); mus.gain.value = 0.16; const d = A.createDelay(1), f = A.createGain(); d.delayTime.value = 0.42; f.gain.value = 0.35; mus.connect(out); mus.connect(d); d.connect(f); f.connect(d); f.connect(out);
    nb = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const q = nb.getChannelData(0); for (let i = 0; i < q.length; i++) q[i] = Math.random() * 2 - 1;
    const bed = (type, fr, g) => { const s = A.createBufferSource(), b = A.createBiquadFilter(), v = A.createGain(); s.buffer = nb; s.loop = true; b.type = type; b.frequency.value = fr; v.gain.value = g; s.connect(b); b.connect(v); v.connect(out); s.start(); return { v, b }; };
    sea = bed('lowpass', 420, 0.05); rain = bed('highpass', 2600, 0); wind = bed('bandpass', 300, 0);
  }
  const tone = (f, t, d, v = 0.2, type = 'triangle', to, dest) => { const o = A.createOscillator(), g = A.createGain(), s = A.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, s + d); g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(v, s + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, s + d); o.connect(g); g.connect(dest || out); o.start(s); o.stop(s + d + 0.05); };
  const hiss = (t, d, v, fr, to, type = 'bandpass') => { const s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(), c = A.currentTime + t; s.buffer = nb; b.type = type; b.frequency.setValueAtTime(fr, c); b.frequency.exponentialRampToValueAtTime(to || fr, c + d); g.gain.setValueAtTime(v, c); g.gain.exponentialRampToValueAtTime(0.0001, c + d); s.connect(b); b.connect(g); g.connect(out); s.start(c, Math.random()); s.stop(c + d); };
  const run = (n, gap, d, v, type) => n.forEach((f, i) => tone(f, i * gap, d, v, type));
  const SFX = {
    click: () => tone(520, 0, 0.07, 0.1, 'square'), no: () => run([210, 160], 0.09, 0.14, 0.12, 'square'), step: () => hiss(0, 0.05, 0.07, 700, 300), jump: () => tone(240, 0, 0.14, 0.1, 'triangle', 420), climb: () => { hiss(0, 0.08, 0.12, 500, 250); hiss(0.12, 0.08, 0.12, 600, 250); },
    cast: () => hiss(0, 0.28, 0.22, 900, 3200), plop: () => { tone(520, 0, 0.13, 0.18, 'sine', 130); hiss(0.02, 0.14, 0.08, 1500, 700); }, splash: () => { hiss(0, 0.45, 0.28, 1800, 420); tone(190, 0, 0.2, 0.12, 'sine', 70); }, reel: () => { for (let i = 0; i < 6; i++) tone(1300, i * 0.035, 0.02, 0.05, 'square'); }, tick: () => tone(1100 + Math.random() * 240, 0, 0.018, 0.035, 'square'),
    pearl: () => run([1175, 1568, 2093], 0.045, 0.16, 0.13, 'square'), warn: () => run([415, 415], 0.09, 0.07, 0.1, 'square'), dash: () => hiss(0, 0.22, 0.2, 500, 2600), combo: () => run([784, 988, 1319], 0.05, 0.14, 0.1), spot: () => run([294, 440, 587, 880], 0.09, 0.5, 0.14, 'sine'), grapple: () => { hiss(0, 0.16, 0.4, 260, 2400); tone(120, 0, 0.2, 0.25, 'sawtooth', 60); for (let i = 0; i < 7; i++) tone(700 + i * 40, 0.08 + i * 0.03, 0.02, 0.06, 'square'); }, roar: () => { tone(92, 0, 1.1, 0.3, 'sawtooth', 46); tone(138, 0.05, 0.9, 0.14, 'square', 60); hiss(0, 0.9, 0.3, 600, 120, 'lowpass'); },
    rumble: () => { hiss(0, 2.6, 0.5, 160, 45, 'lowpass'); tone(46, 0, 2.2, 0.3, 'sawtooth', 34); }, bloom: () => run([392, 523, 659, 784, 1047], 0.13, 0.9, 0.1, 'sine'), whiteout: () => hiss(0, 2.4, 0.35, 500, 1700),
    bite: () => run([880, 1320], 0.08, 0.16, 0.2, 'square'), hook: () => { tone(330, 0, 0.12, 0.18, 'square', 660); hiss(0, 0.2, 0.18, 1400, 600); }, snap: () => { hiss(0, 0.06, 0.3, 3200, 900); tone(300, 0.03, 0.35, 0.12, 'triangle', 110); },
    catch: () => run([523, 659, 784], 0.08, 0.26, 0.15), big: () => run([523, 659, 784, 1047, 1319], 0.09, 0.5, 0.17), coin: () => run([988, 1319], 0.07, 0.22, 0.12, 'square'), buy: () => run([392, 523, 659, 784], 0.06, 0.2, 0.12, 'square'), quest: () => run([587, 740, 880, 1175], 0.1, 0.4, 0.14), egg: () => run([660, 880, 1100], 0.06, 0.24, 0.12, 'sine'),
    chest: () => { hiss(0, 0.25, 0.2, 500, 200); tone(140, 0, 0.25, 0.14, 'sawtooth', 220); run([659, 784, 988, 1319, 1568], 0.08, 0.5, 0.13, 'square'); }, totem: () => { run([330, 440, 554, 880], 0.1, 0.9, 0.14, 'sine'); hiss(0, 0.9, 0.08, 400, 4000); }, hover: () => tone(760, 0, 0.03, 0.03, 'square'), open: () => run([392, 587], 0.04, 0.08, 0.07, 'square'), level: () => { run([523, 659, 784, 1047], 0.07, 0.3, 0.14, 'square'); run([1319, 1568], 0.12, 0.7, 0.1, 'sine'); }, fog: () => { tone(98, 0, 1.6, 0.22, 'sawtooth', 92); tone(147, 0, 1.6, 0.1, 'triangle', 139); }, red: () => { run([220, 208, 165], 0.35, 1.4, 0.14, 'triangle'); hiss(0, 1.8, 0.12, 200, 90, 'lowpass'); }, myth: () => run([659, 831, 988, 1319, 1661, 1976, 2637], 0.12, 1.2, 0.13, 'sine'),
    thunder: () => { hiss(0, 2.4, 0.5, 320, 50, 'lowpass'); hiss(0.05, 0.4, 0.2, 900, 150); }, stars: () => run([1047, 1319, 1568, 2093, 1568, 2637], 0.14, 0.9, 0.08, 'sine'),
  };
  const gaps = { tick: 0.045, step: 0.12, splash: 0.1 };
  function play(n) { if (!A || !S().sound || !SFX[n]) return; const t = A.currentTime; if (t - (last[n] || -9) < (gaps[n] || 0.03)) return; last[n] = t; SFX[n](); }
  // quiet plucked notes over slow chords, darker at night
  const DAYC = [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]], NIGHTC = [[9, 12, 16, 19], [5, 9, 12, 16], [2, 5, 9, 12], [4, 7, 11, 14]];
  function tick() {
    if (!A || A.state !== 'running') return; const t = A.currentTime, st = WORLD.storm || 0, on = S().sound ? 1 : 0; sea.v.gain.value = on * (0.045 + 0.02 * Math.sin(t * 0.6)) * (1 + st); sea.b.frequency.value = GAME.p.under ? 180 : 420 + 120 * Math.sin(t * 0.6); rain.v.gain.value = on * st * 0.05 * (GAME.p.under ? 0.2 : 1); const bv = GAME.p.on === 'boat' ? Math.abs(GAME.p.vx) : 0; wind.b.frequency.value = 300 + bv * 14; wind.v.gain.value = on * (st * 0.12 + Math.min(0.14, bv * bv * 0.00012) + (WORLD.snow || 0) * 0.07) * (0.7 + 0.3 * Math.sin(t * 0.9));
    if (!S().music || !S().sound) { next = t + 0.2; return; } if (next < t) next = t + 0.05;
    while (next < t + 0.15) { const night = (WORLD.night || 0) > 0.5, set = night ? NIGHTC : DAYC, ch = set[Math.floor(step / 16) % 4], root = 196, f = n => root * Math.pow(2, n / 12), w = next - t; if (step % 16 === 0) for (const n of ch) tone(f(n - 12), w, 4.4, 0.16, 'sine', 0, mus); if (step % 2 === 0 ? Math.random() < 0.62 : Math.random() < 0.18) tone(f(ch[Math.floor(Math.random() * 4)] + (Math.random() < 0.35 ? 12 : 0)), w, 1.1, 0.3, 'triangle', 0, mus); step++; next += night ? 0.34 : 0.28; }
  }
  return { wake, play, tick };
})();
