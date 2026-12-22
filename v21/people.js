import * as THREE from 'three';
import { RETRO } from './retro.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
// 人体モデル: MakeHuman (CC0) をもとに、体型・服を組み合わせて書き出したもの。
// 全身23本の骨を、呼吸・歩き・走り・着席などの動きに合わせて毎フレーム曲げる。
const loader = new THREE.TextureLoader(), cache = {};
const tex = (n, srgb = true) => (cache[n] ??= (() => { const t = loader.load(new URL('tex/' + n, import.meta.url).href); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })());
const SM = THREE.MeshStandardMaterial;
const LOOK = {
  old: { skin: 's_old.jpg', hair: ['short02.webp', 0x9a968e], cloth: 0x9a958a }, woman: { skin: 's_wom.jpg', hair: ['ponytail01.webp', 0x9a8878], cloth: 0x9a5a5e }, student: { skin: 's_stu.jpg', hair: ['short04.webp', 0x8a8480], cloth: 0x8b9ab5 },
  mother: { body: 'woman', skin: 's_wom.jpg', hair: ['ponytail01.webp', 0x5c5450], cloth: 0x4a5a66 },
  driver: { skin: 's_drv.jpg', hair: ['short04.webp', 0x8f8a84], cloth: 0x7f8aa6 },
  mina: { skin: 's_mina.jpg', skinColor: 0xc2c4c2, wet: 1, hair: ['long01.webp', 0x1c1b1e], cloth: 0x17181b, eye: 0x070606 }, scare: { skin: 's_scare.jpg', skinColor: 0xc0c2c0, wet: 1, hair: ['long01.webp', 0x1c1b1e], cloth: 0x15161a, eye: 0x080505 },
  real: { skin: 's_real.jpg', hair: ['long01.webp', 0x55483f], cloth: 0x7a7480 }, man0: { skin: 's_blankm.jpg', hair: ['short04.webp', 0x555555], cloth: 0xffffff }, man1: { skin: 's_blankm.jpg', hair: ['short02.webp', 0x6a645c], cloth: 0x7a7a74 },
  wom0: { skin: 's_blankf.jpg', hair: ['bob02.webp', 0x2e2622], cloth: 0x77747c }, queue: { skin: 's_blankf.jpg', hair: ['bob02.webp', 0x241d1a], cloth: 0x8fa0c0 },
};
const NORMAL = new Set(['female_elegantsuit01', 'male_casualsuit01', 'male_casualsuit03', 'male_casualsuit05', 'shoes01', 'shoes04']);
const weave = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#8080ff'; g.fillRect(0, 0, 128, 128); for (let y = 0; y < 128; y += 4) for (let x = 0; x < 128; x += 4) { g.fillStyle = (x + y) % 8 ? '#9080f4' : '#7094f4'; g.fillRect(x, y, 3, 3); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(26, 26); return t; })();
const mats = {};
function material(who, k) {
  const key = who + k; if (mats[key]) return mats[key]; if (RETRO) { const m = material0(who, k); m.bumpMap = m.normalMap = null; return m; } return material0(who, k);
}
function material0(who, k) {
  const key = who + k; const L = LOOK[who];
  const hairy = (n, color, rough) => new SM({ map: tex(n), color, roughness: rough, alphaTest: 0.32, alphaToCoverage: true, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  let m;
  if (k === 'skin') { m = new SM({ map: tex(L.skin), color: L.skinColor ?? 0xffffff, roughness: L.wet ? 0.36 : 0.5, bumpMap: tex(L.skin), bumpScale: L.wet ? 1.6 : 1.0 });
    // 皮膚の下で光が散る感じ: 影のきわを、わずかに赤く回り込ませる
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float fr=pow(1.-saturate(dot(normalize(vViewPosition),normal)),2.5);outgoingLight+=diffuseColor.rgb*reflectedLight.indirectDiffuse*vec3(.55,.2,.14)*${L.wet ? '.3' : '1.'}+diffuseColor.rgb*vec3(.5,.16,.1)*fr*length(reflectedLight.directDiffuse)*.35;\n#include <opaque_fragment>`); }; }
  else if (k === 'hair') m = hairy(L.hair[0], L.hair[1], L.wet ? 0.34 : 0.55);
  else if (k === 'eye') m = L.eye ? new SM({ color: L.eye, roughness: 0.04, metalness: 0.1 }) : new SM({ map: tex('eye.jpg'), roughness: 0.08 });
  else if (k === 'lash') m = hairy('lash.webp', 0x111111, 0.8); else if (k === 'brow') m = hairy('brow.webp', L.hair[1], 0.8);
  else if (k === 'dress') { m = new SM({ color: 0x101113, roughness: 0.62, normalMap: weave, side: THREE.DoubleSide }); // 裾は裂け、泥水を吸っている
    m.onBeforeCompile = (s) => { s.vertexShader = 'varying vec3 op;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nop=position;'); s.fragmentShader = `varying vec3 op;float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\nfloat an=atan(op.z,op.x);float tear=nn(vec2(an*9.,op.y*2.2))*.7+nn(vec2(an*31.,op.y*5.))*.3;if(op.y<.55&&tear>.42+op.y*.75)discard;float mud=smoothstep(.75,.05,op.y+nn(vec2(an*5.,op.y*7.))*.25);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.046,.036),mud*.8);`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.28,mud*.7);'); }; }
  else m = new SM({ map: tex(k + '.jpg'), color: k.includes('suit') ? L.cloth : k === 'fedora' ? 0x8a8a8a : 0xb0b0b0, roughness: k.includes('shoes') ? 0.4 : 0.85, normalMap: !RETRO && NORMAL.has(k) ? tex(k + '_n.jpg', false) : null, side: THREE.DoubleSide });
  return (mats[key] = m);
}
const models = {}; let RIG = [];
const raw = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
export async function loadPeople(onProgress) {
  const r = await fetch(new URL('people.json', import.meta.url)); if (!r.ok) throw new Error('people.json ' + r.status); const rd = r.body.getReader(), ch = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; onProgress(Math.min(1, n / 4.03e6)); }
  { const q = await (await fetch(new URL('grip.json', import.meta.url))).json(), f = (l, n) => new THREE.Float32BufferAttribute(l, n); HOLD = new THREE.BufferGeometry(); HOLD.setAttribute('position', f(q.p, 3)); HOLD.setAttribute('normal', f(q.n, 3)); HOLD.setAttribute('uv', f(q.uv, 2)); HOLD.setIndex(q.i); WR = q.w; }
  const J = JSON.parse(await new Blob(ch).text()); RIG = J._rig; delete J._rig;
  for (const who in J) models[who] = { joints: J[who].joints, parts: J[who].parts.map((p) => {
    const q = raw(p.p, Uint16Array), c = q.length / 3, P = new Float32Array(c * 3); for (let i = 0; i < c; i++) for (let a = 0; a < 3; a++) P[i * 3 + a] = p.mn[a] + (q[i * 3 + a] / 65535) * (p.mx[a] - p.mn[a]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(raw(p.n, Int8Array), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(raw(p.uv, Float32Array), 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(raw(p.si, Uint8Array), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(raw(p.sw, Uint8Array), 4, true)); g.setIndex(new THREE.BufferAttribute(raw((RETRO && p.r) || p.i, Uint16Array), 1)); return { k: p.k, g };
  }) };
  await Promise.all(Object.keys(models).flatMap((w) => models[w].parts.map((p) => material(w, p.k))).flatMap((m) => [m.map, m.normalMap]).filter((t) => t && t !== weave).map((t) => new Promise((res) => { const f = () => (t.image ? res() : setTimeout(f, 30)); f(); setTimeout(res, 15000); })));
}
const ball = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.7);
export function human(who, { opacity = 1, mode = 'idle' } = {}) {
  const M = models[LOOK[who].body || who], g = new THREE.Group(), B = {}, list = [], V = (i) => new THREE.Vector3(...M.joints[i]);
  RIG.forEach(([n, p], i) => { const b = new THREE.Bone(); B[n] = b; list.push(b); b.position.copy(V(i)); if (p) { b.position.sub(V(RIG.findIndex((r) => r[0] === p))); B[p].add(b); } else g.add(b); });
  g.updateMatrixWorld(true); const sk = new THREE.Skeleton(list), own = [];
  for (const p of M.parts) { let m = material(who, p.k); if (opacity < 1) { m = m.clone(); m.transparent = true; m.opacity = opacity; own.push(m); } const o = new THREE.SkinnedMesh(p.g, m); o.bind(sk, new THREE.Matrix4()); o.castShadow = o.receiveShadow = opacity === 1; o.boundingSphere = ball; g.add(o); }
  if (who === 'mina' || who === 'scare') { // 顔に貼りつく濡れ髪と、しずく
    const l = [], rn = (a, b) => a + Math.random() * (b - a), P = (x, y, z) => new THREE.Vector3(x, y, z);
    for (let i = 0; i < 46; i++) { const side = i % 2 ? 1 : -1, c = i < 9, x0 = c ? rn(-0.045, 0.02) : side * rn(0.035, 0.07), x1 = c ? x0 + rn(-0.016, 0.012) : side * rn(0.045, 0.078), L = rn(0.12, 0.46), cv = new THREE.CatmullRomCurve3([P(x0 * 0.5, 0.17, 0.02), P(x0 * 0.85, 0.15, 0.084 - Math.abs(x0) * 0.45), P(x1, 0.085, 0.112 - Math.abs(x1) * 0.62), P(x1 * 0.96, 0.02, 0.108 - Math.abs(x1) * 0.55), P(x1 * 1.02 + rn(-0.012, 0.012), -L * 0.55, 0.088 - Math.abs(x1) * 0.3), P(x1 + rn(-0.025, 0.025), -L, 0.075 + rn(-0.02, 0.02))]); const g2 = new THREE.TubeGeometry(cv, 18, rn(0.0011, 0.0026), 4), q = g2.attributes.position; for (let k = 0; k < q.count; k++) { const t = Math.floor(k / 5) / 18; if (t > 0.7) { const o = cv.getPointAt(Math.min(1, t)), f = (1 - t) / 0.3; q.setXYZ(k, o.x + (q.getX(k) - o.x) * f, o.y + (q.getY(k) - o.y) * f, o.z + (q.getZ(k) - o.z) * f); } } l.push(g2); }
    const sc = who === 'mina' ? 1 : 1, hm = new THREE.Mesh(mergeGeometries(l), new SM({ color: 0x0a0a0b, roughness: 0.22, transparent: opacity < 1, opacity })); hm.scale.setScalar(sc); hm.castShadow = opacity === 1; B.head.add(hm);
    const dn = 18, dp = new Float32Array(dn * 3), ds = Array.from({ length: dn }, (_, i) => { dp.set([rn(-0.16, 0.16), rn(0.05, 1.75), rn(-0.06, 0.16)], i * 3); return rn(0, 1); }), d = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dp, 3)), new THREE.PointsMaterial({ color: 0xcfd6d8, size: 0.007, transparent: true, opacity: 0.55 * opacity, depthWrite: false })); d.frustumCulled = false; g.add(d); g.userData.drip = { d, dp, ds };
  }
  if (['man0', 'man1', 'wom0', 'queue'].includes(who)) { // 顔のない頭の、耳の後ろとあごの下をふさぐ
    const sk = new SM({ color: who === 'man0' || who === 'man1' ? 0x9c7058 : 0xa87a64, roughness: 0.7 }); for (const [r, sx, sy, sz, y, z] of [[0.06, 0.98, 1.05, 1.12, 0.05, -0.006], [0.054, 0.95, 1.4, 1.0, -0.035, -0.014]]) { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12).scale(sx, sy, sz), sk); o.position.set(0, y, z); B.head.add(o); } }
  if (who === 'real' || who === 'wom0') for (const S of 'LR') { // スカートの裾の下で脚が途切れないように、ももを足す
    const e = B['shin' + S].position, L = e.length(), sk = mats[who + 'leg'] ??= new SM({ color: who === 'real' ? 0xe0ab94 : 0xd8a086, roughness: 0.6 }), o = new THREE.Mesh(mergeGeometries([new THREE.CylinderGeometry(0.066, 0.045, L * 0.66, 14, 1, true).translate(0, -L * 0.67, 0), new THREE.SphereGeometry(0.044, 14, 10).scale(1, 1.6, 1).translate(0, -L * 1.0, -0.006)]), sk); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), e.clone().normalize()); o.position.z += 0.006; B['thigh' + S].add(o); }
  B.head.rotation.order = 'YXZ';
  const twist = {}; for (const S of 'LR') twist['t' + S] = V(RIG.findIndex((r) => r[0] === 'hand' + S)).sub(V(RIG.findIndex((r) => r[0] === 'fore' + S))).normalize();
  const ank = V(RIG.findIndex((r) => r[0] === 'footL')).y, leg = V(RIG.findIndex((r) => r[0] === 'thighL')).y - ank;
  g.userData = { drip: g.userData.drip, twist, head: B.head, bones: B, mats: own, mode, phase: Math.random() * 6, seed: Math.random() * 100, speed: 1, ank, leg, base: B.root.position.y, tw: 0, twT: 2, drop: 0 }; animate(g, 0, 0, 0); return g;
}

/* ───── 動き ───── 数値は度。x: 前後、y: ひねり、z: 左右 */
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }, D = Math.PI / 180, w0 = new THREE.Vector3(), w1 = new THREE.Vector3();
const noise = (t, s) => Math.sin(t * 1.0 + s) * 0.5 + Math.sin(t * 2.3 + s * 1.7) * 0.3 + Math.sin(t * 4.1 + s * 2.9) * 0.2;
export function animate(h, dt, t, sway = 0) {
  if (h.userData.drip && dt) { const { d, dp, ds } = h.userData.drip; for (let i = 0; i < ds.length; i++) { ds[i] += dt * 2.6; dp[i * 3 + 1] -= dt * ds[i] * 1.6; if (dp[i * 3 + 1] < 0) { dp[i * 3] = (Math.random() - 0.5) * 0.36; dp[i * 3 + 1] = 0.7 + Math.random() * 1.0; ds[i] = 0; } } d.geometry.attributes.position.needsUpdate = true; }
  const u = h.userData, B = u.bones, s = u.seed, T = {}, set = (b, ...r) => (T[b] = r); const m = u.mode; u.phase += dt * u.speed;
  let ph = u.phase, y = 0; const br = Math.sin(t * 1.35 + s), n1 = noise(t * 0.5, s), n2 = noise(t * 0.4, s + 9);
  if (m === 'sit') {
    const l = Math.sin(t * 7.3 + s) * 0.35 * Math.abs(sway) + sway;
    set('hips', ['z', l * 0.5]); set('spine', ['x', 4 + br * 0.5], ['z', l]); set('chest', ['x', 5 + br * 1.1], ['z', l * 1.1], ['y', n1 * 2]); set('neck', ['z', -l * 1.4], ['x', 3]);
    for (const [S, k] of [['L', 1], ['R', -1]]) { set('thigh' + S, ['x', -84 + n2 * 0.8], ['y', k * (u.drive ? 4 : -4)]); set('shin' + S, ['x', 80 - n2 * 1.5]); set('foot' + S, ['x', 4]); set('arm' + S, ['z', -34 * k], ['x', -5 + br * 0.7]); set('fore' + S, ['t' + S, 66 * k], ['x', -20], ['y', -26 * k + n1 * 1.5]); set('hand' + S, ['z', 6 * k], ['x', 6]); set('fing' + S, ['z', -14 * k]); if (u.drive) { const w = Math.sin(t * 0.7) * 5; set('arm' + S, ['z', -26 * k], ['x', -16 + w * k]); set('fore' + S, ['t' + S, 60 * k], ['x', -22], ['y', -10 * k]); set('fing' + S, ['z', -88 * k]); } set('clav' + S, ['z', k * br * 0.7]); }
  } else if (m === 'walk' || m === 'run' || m === 'stalk') {
    const run = m === 'run', st = m === 'stalk'; if (st) ph += 0.42 * Math.sin(ph * 2 + 0.6); const A = run ? 42 : st ? 17 : 25, K = run ? 88 : st ? 20 : 46, sn = Math.sin(ph), cs = Math.cos(ph);
    y = run ? Math.abs(cs) * 0.07 - 0.05 : -0.022 + Math.abs(cs) * 0.022; set('hips', ['y', sn * (st ? 3 : 6)], ['z', cs * (st ? 3.5 : 2)]); set('spine', ['x', run ? 9 : st ? 5 : 2], ['y', -sn * 4]); set('chest', ['x', (run ? 9 : st ? 7 : 2) + br], ['y', -sn * (run ? 9 : 5)], ['z', st ? cs * 3 - 5 : 0]);
    for (const [S, k] of [['L', 1], ['R', -1]]) { const a = sn * k, c = cs * k; const drag = st && k < 0 ? 0.45 : 1; set('thigh' + S, ['x', -A * a * drag - (run ? 14 : 3)], ['z', k * (st ? -1.5 : run ? 1 : -3)], ['y', st && k < 0 ? -5 : 0]); set('shin' + S, ['x', 5 + K * Math.pow(Math.max(0, c), 1.4)]); set('foot' + S, ['x', -8 * a + 12 * Math.max(0, -a) - 4]);
      set('arm' + S, ['z', (st ? -39 : -40) * k], ['x', (run ? 34 : st ? 3 : 19) * a + (st ? -9 : 4)]); set('fore' + S, ['t' + S, (st ? -40 : 28) * k], ['x', run ? -78 : st ? 12 : 6 - 14 * Math.max(0, -a)], ['z', -5 * k]); set('hand' + S, ['z', st ? 14 * k : 0]); set('fing' + S, ['z', (st ? 9 : -24) * k]); }
  } else if (m === 'reach') { // 両手をのばして迫る
    const j = Math.sin(t * 9 + s) * 1.1; set('spine', ['x', 14]); set('chest', ['x', 12 + j]); set('neck', ['x', -14]);
    for (const [S, k] of [['L', 1], ['R', -1]]) { set('thigh' + S, ['x', -8 * k]); set('shin' + S, ['x', 10]); set('clav' + S, ['x', -14], ['y', -8 * k]); set('arm' + S, ['z', -30 * k], ['x', -96 + j * k], ['y', 10 * k]); set('fore' + S, ['x', -14 + j], ['y', -14 * k]); set('hand' + S, ['z', 16 * k]); set('fing' + S, ['z', -26 * k + j * 3]); }
  } else { // 立っている。重心が左右へゆっくり移る
    const wt = Math.sin(t * 0.31 + s) * (u.still ? 0.2 : 1), l = sway * 0.8; set('hips', ['z', wt * 2.2 + l * 0.4], ['y', wt * 2]); set('spine', ['z', -wt * 2.6 + l], ['x', 1 + br * 0.4]); set('chest', ['x', 2 + br * 1.0], ['z', -wt * 0.8]); set('neck', ['z', wt * 1.2 - l]); y = -Math.abs(wt) * 0.006;
    for (const [S, k] of [['L', 1], ['R', -1]]) { set('thigh' + S, ['z', -wt * 2.2 - k * (u.claw ? 0 : 2.4)], ['x', -Math.max(0, wt * k) * 4]); set('shin' + S, ['x', Math.max(0, wt * k) * 8]); set('foot' + S, ['z', wt * 1.2], ['x', -Math.max(0, wt * k) * 3]); set('arm' + S, ['z', (u.claw ? -36 : -39) * k + br * 0.5 * k], ['x', 4 + n1 * 2]); set('fore' + S, ['t' + S, (u.claw ? -65 : 28) * k], ['x', 7 - n2 * 2], ['z', -1 * k]); set('fing' + S, ['z', -(u.claw ? -6 : 20) * k]); set('clav' + S, ['z', k * br * 0.7]); }
  }
  if (u.phone) { set('armR', ['z', 30], ['x', -34]); set('foreR', ['tR', 70], ['x', -66], ['y', 16]); set('handR', ['z', -8]); set('fingR', ['z', 34]); }
  if (u.twitch) { u.twT -= dt; if (u.twT < 0) { u.twG = (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 11) * u.twitch; u.twT = 2.2 + Math.random() * 4; } u.tw += ((u.twG || 0) - u.tw) * Math.min(1, dt * (Math.abs((u.twG || 0) - u.tw) > 5 ? 16 : 1.2)); set('neck', ['z', u.tw], ['x', Math.abs(u.tw) * 0.3]); set('chest', ...(T.chest || []), ['z', -u.tw * 0.35]); }
  set('neck2', ['y', (B.head.rotation.y / D) * 0.22], ['x', (B.head.rotation.x / D) * 0.2]);
  const k = dt ? (m === 'stalk' ? 1 : 1 - Math.exp(-dt * 14)) : 1;
  for (const b in B) { if (b === 'head' || b === 'root') continue; q1.identity(); for (const [a, d] of T[b] || []) q1.premultiply(q2.setFromAxisAngle(AX[a] || u.twist[a], d * D)); B[b].quaternion.slerp(q1, k); }
  if (m === 'sit') { const want = -(u.leg - 0) + 0.46 * (u.leg / 0.78) + 0.0; u.drop += (want - u.drop) * (dt ? Math.min(1, dt * 6) : 1); } else u.drop += (0 - u.drop) * (dt ? Math.min(1, dt * 6) : 1);
  B.root.position.y = u.base + y + u.drop; if (u.grip) grip(h);
}
/* 縁を握った手。人体モデルの手の関節を、縁に触れるまで曲げて書き出したもの。r: 縁から外側、t: 縁に沿って上、z: 運転手の側 */
let HOLD = null, WR = [0, -0.04, 0.1];
/* ハンドルの縁に、両手を届かせる（肩・ひじ・手首を解く） */
const gA = new THREE.Vector3(), gT = new THREE.Vector3(), gE = new THREE.Vector3(), gD = new THREE.Vector3(), gP = new THREE.Vector3(), gR = new THREE.Vector3(), gQ = new THREE.Quaternion(), gQ2 = new THREE.Quaternion();
function grip(h) {
  const u = h.userData, B = u.bones, w = u.grip; h.updateMatrixWorld(true); w.updateMatrixWorld(true);
  if (!u.fists) { u.fists = {}; const g = HOLD, m = material('driver', 'skin'); for (const [S, k] of [['L', 1], ['R', -1]]) { const an = k > 0 ? Math.PI - 0.42 : 0.42, c = Math.cos(an), s = Math.sin(an), o = new THREE.Mesh(g, m), t = k > 0 ? -1 : 1; o.matrixAutoUpdate = false; o.matrix.makeBasis(new THREE.Vector3(c, s, 0), new THREE.Vector3(-s * t, c * t, 0), new THREE.Vector3(0, 0, 1)).setPosition(c * 0.225, s * 0.225, 0); o.castShadow = true; w.userData.spin.add(o); u.fists[S] = o; B['hand' + S].scale.setScalar(0.02);
      const f = B['fore' + S], e = B['hand' + S].position, L = e.length(), sl = new THREE.Group(), tube = (r0, r1, a, b, col) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, b - a, 16, 1).translate(0, (a + b) / 2, 0), new SM({ color: col, roughness: 0.85 })); q.scale.z = 0.86; q.castShadow = true; sl.add(q); }; // 袖口
      tube(0.036, 0.044, L - 0.10, L - 0.006, 0x15171c); tube(0.036, 0.0405, L - 0.05, L + 0.008, 0x4a5d7c); sl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), e.clone().normalize()); f.add(sl); } }
  w.updateMatrixWorld(true);
  for (const [S, k] of [['L', 1], ['R', -1]]) {
    const arm = B['arm' + S], fore = B['fore' + S], hand = B['hand' + S], a = fore.position.length(), b = hand.position.length(); arm.getWorldPosition(gA);
    u.fists[S].localToWorld(gT.set(...WR));
    gD.copy(gT).sub(gA); let d = Math.min(gD.length(), (a + b) * 0.985); gD.normalize(); gT.copy(gA).addScaledVector(gD, d); const c = (a * a + d * d - b * b) / (2 * d), hgt = Math.sqrt(Math.max(0, a * a - c * c));
    gP.set(k * -0.55, -1, 0.1).addScaledVector(gD, -gP.dot(gD)).normalize(); gE.copy(gA).addScaledVector(gD, c).addScaledVector(gP, hgt);
    arm.parent.getWorldQuaternion(gQ); arm.quaternion.setFromUnitVectors(gR.copy(fore.position).normalize(), gP.copy(gE).sub(gA).normalize().applyQuaternion(gQ2.copy(gQ).invert()));
    gQ.multiply(arm.quaternion); fore.quaternion.setFromUnitVectors(gR.copy(hand.position).normalize(), gP.copy(gT).sub(gE).normalize().applyQuaternion(gQ2.copy(gQ).invert())); fore.quaternion.multiply(gQ2.setFromAxisAngle(u.twist['t' + S], 1.1 * k)); hand.quaternion.identity();
  }
}
/* 手にスマホを持たせる */
export function givePhone(h) { const u = h.userData, s = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.148, 0.009), [0, 1, 2, 3, 4, 5].map((i) => (i === 5 ? new THREE.MeshBasicMaterial({ color: 0x9fb4c4 }) : new SM({ color: 0x0a0a0c, roughness: 0.3 })))); s.position.copy(u.twist.tR).multiplyScalar(0.1); s.position.z += 0.03; s.rotation.set(-0.5, 0, -0.7); u.bones.handR.add(s); u.phone = true; u.phoneMesh = s; }
/* 移動した距離に合わせて脚を出す（足が滑らない） */
export const stride = (h, dist, m = 'walk') => { h.userData.mode = m; h.userData.speed = 0; h.userData.phase += (dist / (m === 'run' ? 2.5 : m === 'stalk' ? 0.8 : 1.36)) * Math.PI * 2; };

/* すれ違う乗り物の中の人。座った姿を一枚の動かない形に焼いて、少ない手間で描く。cut より下は窓の下で見えないので省く */
export function seated(list, cut, tint) {
  const G = new Map(), v = new THREE.Vector3(), out = new THREE.Group();
  for (const [who, x, y, z, ry, hx, hy] of list) { const h = human(who, { mode: 'sit' }); h.position.set(x, y, z); h.rotation.y = ry; h.userData.head.rotation.set(hx, hy, 0); h.updateMatrixWorld(true);
    h.traverse((o) => { if (!o.isMesh) return; const s = o.geometry, n = s.attributes.position.count, P = new Float32Array(n * 3), U = new Float32Array(n * 2), m = o.material; for (let i = 0; i < n; i++) { v.fromBufferAttribute(s.attributes.position, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); v.toArray(P, i * 3); if (s.attributes.uv) { U[i * 2] = s.attributes.uv.getX(i); U[i * 2 + 1] = s.attributes.uv.getY(i); } }
      const ix = [], src = s.index; for (let i = 0, c = src ? src.count : n; i < c; i += 3) { const t = [0, 1, 2].map((k) => (src ? src.getX(i + k) : i + k)); if (t.some((k) => P[k * 3 + 1] > cut)) ix.push(...t); } if (!ix.length) return;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(ix); g.computeVertexNormals(); const N = g.attributes.normal, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const f = 0.3 + 0.75 * Math.max(0, N.getY(i)) + 0.3 * Math.max(0, -N.getX(i)) + 0.12 * Math.abs(N.getZ(i)); C[i * 3] = m.color.r * f; C[i * 3 + 1] = m.color.g * f; C[i * 3 + 2] = m.color.b * f; } g.setAttribute('color', new THREE.BufferAttribute(C, 3));
      const k = [m.map ? m.map.uuid : '-', m.alphaTest, m.side].join(); if (!G.has(k)) G.set(k, { m, l: [] }); G.get(k).l.push(g); }); }
  for (const { m, l } of G.values()) { const q = new THREE.MeshBasicMaterial({ map: m.map, alphaTest: m.alphaTest, side: m.side, vertexColors: true }); q.color.setRGB(...tint); out.add(new THREE.Mesh(mergeGeometries(l), q)); } return out;
}
