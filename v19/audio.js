// 効果音はすべて WebAudio の合成音。音声ファイルは使わない。
let ac, master, fxIn, beds, hall, music, patter = 0, wiper = 0, rattle = 3, nextNote = 6, lastDread = 0, noiseBuf, engine, rainG, droneG, humG, drones = [];
let vol = 0.8;
export const now = () => (ac ? ac.currentTime : 0);

export function start() {
  if (ac) { ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  // 車内の響き
  const ir = ac.createBuffer(2, ac.sampleRate * 1.6, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 4.5; }
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 6;
  master = ac.createGain(); master.gain.value = vol;
  master.connect(comp); comp.connect(ac.destination);
  fxIn = ac.createGain(); const cv = ac.createConvolver(), wet = ac.createGain(); cv.buffer = ir; wet.gain.value = 0.5; fxIn.connect(master); fxIn.connect(cv); cv.connect(wet); wet.connect(master);
  beds = ac.createGain(); beds.connect(master);
  // 音楽用の、長く暗い残響
  const L = Math.floor(ac.sampleRate * 6), ih = ac.createBuffer(2, L, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const q = ih.getChannelData(c); let lp = 0; for (let i = 0; i < L; i++) { const k = i / L, cut = 0.5 * (1 - k) + 0.04; lp += ((Math.random() * 2 - 1) - lp) * cut; q[i] = lp * (1 - k) ** 2.6 * Math.min(1, i / 900); } }
  hall = ac.createGain(); const hc = ac.createConvolver(), hg = ac.createGain(); hc.buffer = ih; hg.gain.value = 1.5; hall.connect(hc); hc.connect(hg); music = ac.createGain(); hg.connect(music); music.connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // エンジン
  const g = ac.createGain(); g.gain.value = 0.16;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 150;
  const o1 = ac.createOscillator(), o2 = ac.createOscillator();
  o1.type = o2.type = 'sawtooth'; o1.frequency.value = 41; o2.frequency.value = 61.7;
  o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(beds); o1.start(); o2.start();
  const road = loop('bandpass', 260, 0.7), rg = ac.createGain(); rg.gain.value = 0.05;
  road.connect(rg); rg.connect(beds);
  engine = { o1, o2, lp, g, rg };
  // 雨
  rainG = ac.createGain(); rainG.gain.value = 0.02;
  loop('highpass', 3200, 0.3).connect(rainG); rainG.connect(beds);
  // 蛍光灯
  humG = ac.createGain(); humG.gain.value = 0.006;
  const h = ac.createOscillator(); h.type = 'square'; h.frequency.value = 100;
  h.connect(humG); humG.connect(beds); h.start();
  // 不協和のうなり
  droneG = ac.createGain(); droneG.gain.value = 0;
  const dl = ac.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 420;
  droneG.connect(beds); dl.connect(droneG);
  for (const f of [36.7, 55, 58.4, 82.9, 87.6]) {
    const o = ac.createOscillator(), a = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain();
    o.type = 'triangle'; o.frequency.value = f; a.gain.value = 0.18;
    l.frequency.value = 0.05 + Math.random() * 0.17; lg.gain.value = 0.12;
    l.connect(lg); lg.connect(a.gain); o.connect(a); a.connect(dl); o.start(); l.start(); drones.push(o);
  }
}
export const setEngine = (on) => { if (engine) engine.g.gain.setTargetAtTime(on ? 0.16 : 0, ac.currentTime, 0.4); };
export const suspend = () => ac && ac.suspend();
export const resume = () => ac && ac.resume();
export function setVolume(v) { vol = v; if (master) master.gain.setTargetAtTime(v, ac.currentTime, 0.05); }

function loop(type, f, q) {
  const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q;
  s.connect(b); s.start(0, Math.random() * 2); return b;
}
// 位置は聞き手から見た相対座標 [x, y, z]
function out(pos) {
  if (!pos) return fxIn;
  const p = ac.createPanner(); p.panningModel = 'HRTF'; p.refDistance = 1; p.rolloffFactor = 1.1;
  p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2];
  p.connect(fxIn); return p;
}
function env(g, t, a, peak, d) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
function burst({ type = 'bandpass', f = 800, f2, q = 1, a = 0.005, d = 0.2, g = 0.3, pos, delay = 0 }) {
  if (!ac) return;
  const t = ac.currentTime + delay, s = ac.createBufferSource(); s.buffer = noiseBuf;
  const b = ac.createBiquadFilter(), e = ac.createGain();
  b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t);
  if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + a + d);
  env(e, t, a, g, d); s.connect(b); b.connect(e); e.connect(out(pos));
  s.start(t, Math.random() * 2, a + d + 0.1);
}
function tone({ f = 440, f2, type = 'sine', a = 0.005, d = 0.4, g = 0.2, pos, delay = 0 }) {
  if (!ac) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), e = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
  env(e, t, a, g, d); o.connect(e); e.connect(out(pos)); o.start(t); o.stop(t + a + d + 0.05);
}

export function update(speed, dread, light, muffled) {
  if (!ac) return;
  const t = ac.currentTime, k = speed / 9;
  engine.o1.frequency.setTargetAtTime(27 + k * 17, t, 0.3);
  engine.o2.frequency.setTargetAtTime(40.6 + k * 24, t, 0.3);
  engine.lp.frequency.setTargetAtTime(muffled ? 70 : 100 + k * 90, t, 0.2);
  engine.rg.gain.setTargetAtTime(0.06 * k, t, 0.2);
  rainG.gain.setTargetAtTime(muffled ? 0.006 : 0.02, t, 0.2);
  humG.gain.setTargetAtTime(0.006 * light, t, 0.03);
  droneG.gain.setTargetAtTime(0.02 + dread * 0.34, t, 1);
}
/* 怖がらせる直前に環境音を引く */
export function hush(sec = 2, to = 0.04) { if (!ac) return; const t = ac.currentTime; beds.gain.cancelScheduledValues(t); beds.gain.setTargetAtTime(to, t, 0.12); beds.gain.setTargetAtTime(1, t + sec, 0.5); music.gain.cancelScheduledValues(t); music.gain.setTargetAtTime(0.0, t, 0.25); music.gain.setTargetAtTime(1, t + sec, 1.2); nextNote = sec + 3; }
export function riser(sec = 4, g = 0.12) { if (!ac) return; for (const f of [92, 97.5, 184, 277]) tone({ f, f2: f * 2.6, type: 'sawtooth', a: sec, d: 0.08, g: g * 0.4 }); burst({ f: 300, f2: 4200, q: 1.4, a: sec, d: 0.06, g }); }
export const boom = (g = 0.9) => { tone({ f: 74, f2: 21, d: 2.8, g }); tone({ f: 37, f2: 19, type: 'triangle', d: 3.4, g: g * 0.7 }); burst({ type: 'lowpass', f: 420, f2: 60, d: 1.6, g: g * 0.8 }); };
export const groan = (pos) => { for (const f of [46, 49, 71]) tone({ f, f2: f * 0.6, type: 'sawtooth', a: 1.4, d: 3.4, g: 0.16, pos }); burst({ f: 140, f2: 70, q: 3, a: 1.2, d: 3, g: 0.6, pos }); };
export const horn = (pos) => { for (const f of [311, 370]) tone({ f, type: 'square', a: 0.05, d: 0.7, g: 0.03, pos }); };
/* ───── 雰囲気の音 ───── 毎フレーム呼び、雨粒・ワイパー・車体のきしみ・まばらな音楽を鳴らす */
const R = (a, b) => a + Math.random() * (b - a);
function pluck(f, g, d = 3.2) { // 錆びたオルゴールに近い音
  for (const [k, a] of [[1, 1], [2.01, 0.35], [3.98, 0.22], [6.7, 0.08]]) { const t = ac.currentTime, o = ac.createOscillator(), e = ac.createGain(); o.frequency.setValueAtTime(f * k * R(0.996, 1.004), t); o.frequency.linearRampToValueAtTime(f * k * 0.992, t + d); env(e, t, 0.004, g * a, d / k ** 0.7); o.connect(e); e.connect(hall); o.start(t); o.stop(t + d + 0.1); }
}
export function bow(f = R(140, 260), g = 0.05, d = 5) { // 金属を弓でこする
  if (!ac) return; const t = ac.currentTime, s = ac.createBufferSource(), e = ac.createGain(); s.buffer = noiseBuf; s.loop = true;
  for (const k of [1, 2.76, 5.4, 8.9]) { const b = ac.createBiquadFilter(), a = ac.createGain(); b.type = 'bandpass'; b.Q.value = 160; b.frequency.setValueAtTime(f * k, t); b.frequency.linearRampToValueAtTime(f * k * R(0.93, 1.05), t + d); a.gain.value = 9 / k ** 0.8; s.connect(b); b.connect(a); a.connect(e); }
  env(e, t, d * 0.55, g, d * 0.45); e.connect(hall); s.start(t); s.stop(t + d + 0.2);
}
export function ambience(dt, { speed, dread, inside, rain, calm }) {
  if (!ac || ac.state !== 'running') return; const v = speed / 9;
  if (rain) { patter -= dt; if (patter < 0) { patter = R(0.015, 0.09); burst({ type: 'bandpass', f: R(1800, 5200), q: 5, a: 0.001, d: R(0.012, 0.035), g: R(0.01, 0.045) * (inside ? 1 : 1.6), pos: [R(-1.5, 1.5), R(0.5, 1.4), R(-2, 2)] }); }
    wiper -= dt; if (inside && wiper < 0) { wiper = 1.9; burst({ f: 520, f2: 900, q: 2.5, a: 0.25, d: 0.3, g: 0.028, pos: [0, 0, -4] }); burst({ type: 'lowpass', f: 210, d: 0.07, g: 0.09, pos: [0, -0.3, -4], delay: 0.62 }); } }
  rattle -= dt * (0.25 + v); if (inside && rattle < 0) { rattle = R(0.6, 4.5); const p = [R(-1.2, 1.2), R(-1, 1), R(-3, 3)], k = Math.random();
    if (k < 0.45) for (let i = 0; i < 3 + Math.random() * 4; i++) burst({ f: R(1500, 3400), q: 9, a: 0.001, d: 0.03, g: R(0.02, 0.06), pos: p, delay: i * R(0.035, 0.06) });
    else if (k < 0.75) tone({ f: R(240, 420), f2: R(180, 300), type: 'triangle', a: 0.12, d: R(0.2, 0.5), g: 0.014, pos: p }); else burst({ type: 'lowpass', f: 120, d: 0.22, g: 0.3 * v, pos: [p[0], -1, p[2]] }); }
  nextNote -= dt; if (nextNote < 0) { // 使う音は五つだけ。怖さが増すほど半音ずれ、間隔が詰まる
    const S = [220, 261.6, 311.1, 329.6, 415.3], f = S[Math.floor(Math.random() * 5)] * (Math.random() < 0.3 ? 2 : 1); nextNote = calm ? R(3.5, 9) : R(2, 6) * (1.4 - dread);
    if (dread < 0.55) { pluck(f, 0.05); if (Math.random() < 0.4) setTimeout(() => pluck(f * (dread > 0.25 ? 1.0595 : 1.1892), 0.035), R(300, 1100)); } else bow(f / 2, 0.035 + dread * 0.05, R(3, 6));
  }
  if (dread > lastDread + 0.25) { bow(98, 0.09, 4); lastDread = dread; } lastDread += (dread - lastDread) * dt * 0.3;
}
export const splash = (side) => { burst({ type: 'highpass', f: 900, f2: 2800, a: 0.12, d: 0.9, g: 0.09, pos: [side * 2, -1, -1] }); burst({ type: 'lowpass', f: 300, a: 0.05, d: 0.5, g: 0.12, pos: [side * 2, -1, 0] }); };
export const brakes = () => { tone({ f: 2350, f2: 1900, type: 'triangle', a: 0.7, d: 1.3, g: 0.02, pos: [0, -1, 0] }); tone({ f: 1720, f2: 1480, type: 'sawtooth', a: 0.9, d: 1.1, g: 0.006, pos: [0, -1, 1] }); burst({ type: 'highpass', f: 3000, a: 0.02, d: 0.35, g: 0.12, pos: [0, -1, 2], delay: 2.4 }); };
export const ringing = (d = 5) => { tone({ f: 6200, a: 0.02, d, g: 0.02 }); tone({ f: 6230, a: 0.02, d, g: 0.015 }); };
export const knock = (pos, n = 3) => { for (let i = 0; i < n; i++) { burst({ type: 'bandpass', f: 420, q: 3, a: 0.001, d: 0.07, g: 0.7, pos, delay: i * 0.24 }); burst({ type: 'bandpass', f: 1900, q: 6, a: 0.001, d: 0.04, g: 0.16, pos, delay: i * 0.24 }); } };
export const cough = (pos) => { for (const [t, g] of [[0, 0.3], [0.32, 0.22]]) { burst({ f: 620, f2: 380, q: 1.4, a: 0.012, d: 0.16, g, pos, delay: t }); burst({ f: 1500, f2: 900, q: 2, a: 0.01, d: 0.1, g: g * 0.5, pos, delay: t }); } };
export const nails = (pos) => { for (let i = 0; i < 9; i++) burst({ f: 2600 + i * 90, q: 14, a: 0.01, d: 0.1, g: 0.09, pos, delay: i * 0.085 + Math.random() * 0.03 }); };
export const chime = (pos) => { [988, 784].forEach((f, i) => { tone({ f, d: 1.4, g: 0.16, pos, delay: i * 0.42 }); tone({ f: f * 2.01, d: 0.6, g: 0.04, pos, delay: i * 0.42 }); }); };
export const badChime = (pos) => { [988, 739].forEach((f, i) => tone({ f, f2: f * 0.94, type: 'triangle', d: 1.5, g: 0.14, pos, delay: i * 0.5 })); };
export const ding = (pos) => { tone({ f: 1320, d: 0.9, g: 0.16, pos }); tone({ f: 2640, d: 0.3, g: 0.04, pos }); };
export const hiss = (pos) => { burst({ type: 'highpass', f: 2600, f2: 900, a: 0.03, d: 0.9, g: 0.22, pos }); burst({ f: 180, d: 0.18, g: 0.5, pos, delay: 0.95 }); };
export const click = () => burst({ f: 2400, q: 4, d: 0.04, g: 0.12 });
export const scan = () => tone({ f: 1500, d: 0.05, g: 0.03 });
export const scanned = () => { tone({ f: 1200, d: 0.08, g: 0.06 }); tone({ f: 1800, d: 0.14, g: 0.06, delay: 0.09 }); };
export const paper = () => { for (let i = 0; i < 4; i++) burst({ type: 'highpass', f: 2500 + Math.random() * 2000, d: 0.09, g: 0.09, delay: i * 0.07 }); };
export const step = (pos, wet, g = 0.4) => { burst({ type: 'lowpass', f: 190, d: 0.12, g, pos }); if (wet) burst({ f: 900, f2: 380, q: 3, a: 0.02, d: 0.16, g: g * 0.6, pos, delay: 0.05 }); };
export const heart = (g) => { tone({ f: 62, f2: 38, d: 0.16, g }); tone({ f: 56, f2: 34, d: 0.2, g: g * 0.7, delay: 0.22 }); };
export const breath = (pos, g = 0.4) => { burst({ f: 700, f2: 1300, q: 2, a: 0.7, d: 0.5, g, pos }); burst({ f: 1000, f2: 420, q: 2.5, a: 0.3, d: 1.2, g: g * 1.2, pos, delay: 1.5 }); };
export const cue = (pos) => { tone({ f: 620, a: 0.03, d: 0.9, g: 0.05, pos }); tone({ f: 932, a: 0.03, d: 0.7, g: 0.022, pos, delay: 0.09 }); };
export const vibe = () => { for (const d of [0, 0.62]) { tone({ f: 172, type: 'square', a: 0.02, d: 0.42, g: 0.035, delay: d, pos: [0.1, -0.5, -0.3] }); tone({ f: 86, type: 'triangle', a: 0.02, d: 0.42, g: 0.12, delay: d, pos: [0.1, -0.5, -0.3] }); } };
export const buzz = () => { burst({ f: 3000, q: 1, d: 0.06, g: 0.12 }); tone({ f: 100, type: 'square', d: 0.1, g: 0.05 }); };
export const powerDown = () => { tone({ f: 220, f2: 24, type: 'sawtooth', d: 1.6, g: 0.16 }); burst({ f: 200, d: 0.2, g: 0.5 }); };
export const thud = (pos, g = 0.7) => { burst({ type: 'lowpass', f: 160, d: 0.3, g, pos }); tone({ f: 70, f2: 30, d: 0.3, g, pos }); };
export const squeak = (pos) => tone({ f: 900, f2: 1500, type: 'triangle', a: 0.1, d: 0.35, g: 0.05, pos });
export const sting = (g = 0.2) => { boom(g * 3); for (const f of [311, 329, 466, 494, 698, 739]) tone({ f, f2: f * 1.03, type: 'sawtooth', a: 0.02, d: 1.8, g: g * 0.35 }); tone({ f: 48, f2: 30, d: 1.6, g: g * 2 }); };
export const scream = () => { boom(1); ringing(6); for (const f of [520, 566, 811, 1130, 1490]) tone({ f, f2: f * 0.55, type: 'sawtooth', a: 0.01, d: 1.5, g: 0.2 }); burst({ type: 'bandpass', f: 1900, f2: 600, q: 0.6, d: 1.4, g: 0.9 }); tone({ f: 60, f2: 25, d: 1.3, g: 0.8 }); };

const VOWEL = { a: [800, 1250], i: [300, 2300], u: [340, 1250], e: [490, 1900], o: [480, 860] };
// ローマ字を母音フォルマントで「しゃべる」。車内放送と、偽の声に使う。
export function speak(romaji, { pitch = 170, pos, rate = 0.135, g = 0.3, whisper = false, radio = true } = {}) {
  if (!ac) return 1;
  let t = ac.currentTime + 0.05; const t0 = t;
  const dst = out(pos), bus = ac.createGain(); bus.gain.value = g;
  if (radio) { const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 0.5; bus.connect(bp); bp.connect(dst); } else bus.connect(dst);
  for (const m of romaji.toLowerCase().match(/[^aiueo\s]*[aiueo]|\s|n/g) || []) {
    if (m === ' ') { t += rate * 1.1; continue; }
    const v = VOWEL[m.slice(-1)] || [280, 1100], cons = m.length > 1, len = rate * (0.9 + Math.random() * 0.25);
    let src;
    if (whisper) { src = ac.createBufferSource(); src.buffer = noiseBuf; } else {
      src = ac.createOscillator(); src.type = 'sawtooth';
      const p = pitch * (1 + Math.sin((t - t0) * 2.1) * 0.08);
      src.frequency.setValueAtTime(p * 1.02, t); src.frequency.linearRampToValueAtTime(p * 0.97, t + len);
    }
    const e = ac.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(1, t + 0.03);
    e.gain.setValueAtTime(1, t + len * 0.7); e.gain.linearRampToValueAtTime(0, t + len);
    for (const [i, f] of [v[0], v[1], 2700].entries()) {
      const b = ac.createBiquadFilter(), a = ac.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 9;
      a.gain.value = [1, 0.6, 0.18][i] * (whisper ? 1.6 : 1); src.connect(b); b.connect(a); a.connect(e);
    }
    e.connect(bus); src.start(t); src.stop(t + len + 0.02);
    if (cons && /[skthpcz]/.test(m[0])) {
      const n = ac.createBufferSource(), ng = ac.createGain(), hp = ac.createBiquadFilter(); n.buffer = noiseBuf;
      hp.type = 'highpass'; hp.frequency.value = m[0] === 's' ? 3800 : 1800;
      ng.gain.setValueAtTime(0.25, t - 0.03); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      n.connect(hp); hp.connect(ng); ng.connect(bus); n.start(Math.max(0, t - 0.03), Math.random(), 0.09);
    }
    t += len;
  }
  return t - t0;
}

export const drip = (pos) => { tone({ f: 1180 + Math.random() * 500, f2: 520, a: 0.002, d: 0.07, g: 0.13, pos }); tone({ f: 1900, f2: 900, a: 0.002, d: 0.045, g: 0.05, pos, delay: 0.05 }); };
export const cut = () => { hush(1.5, 0); for (let i = 0; i < 5; i++) { burst({ type: 'highpass', f: 1400 + i * 700, d: 0.05, g: 0.2, delay: i * 0.06 }); tone({ f: 60 + (i % 2) * 940, type: 'square', d: 0.05, g: 0.06, delay: i * 0.06 }); } };
