import { gather, compact, shade } from './batch.js';
import * as W from './world.js';
import * as A from './audio.js';
import * as R from './render.js';
import { human, seated, animate, stride, givePhone } from './people.js';
import * as H from './rooms.js';
const { THREE, V, rnd, world, doors, screens, seats, glyphs, scene } = W, { cam, fx, phone } = R;
const $ = (id) => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/* ───── 保存 ───── */
import { RETRO } from './retro.js';
const KEY = 'tsugi-tomarimasu';
const save = Object.assign({ retro: true, mark: true, keep: [], ch: 0, notes: [], ends: [], sens: 1, vol: 0.8, soft: matchMedia('(prefers-reduced-motion:reduce)').matches }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
if (!(save.ch >= 0 && save.ch < 6)) save.ch = 0; for (const k of ['notes', 'ends', 'keep']) if (!Array.isArray(save[k])) save[k] = [];
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 保存できない環境でも遊べる */ } };

/* ───── 状態 ───── */
const G = { t: 0, state: 'title', ch: 0, dread: 0, light: 1, flick: 1, phoneUp: false, phoneK: 0, bat: 41, eyes: false, lid: 0, eyesClosedFor: 0, read: {}, boardV: 0, boardT: '', gaze: 0, seat: null, lockMove: false, shake: 0, run: 0, card: false, hasCard: false };
const P = { x: 0, z: -3.4, yaw: 0, pitch: 0, eye: 1.6, step: 0 };
const keys = {}, stick = { x: 0, y: 0 };
scene.add(cam);

/* ───── 時間 ───── ゲーム内の時計で待つ。章をやり直すと、待っている処理は全部捨てる */
let waits = [];
const until = (fn, max = Infinity) => { const run = G.run, end = G.t + max; return new Promise((res, rej) => waits.push({ run, fn: () => fn() || G.t >= end, res: () => res(G.t < end), rej })); };
const sleep = (s) => { const e = G.t + s; return until(() => G.t >= e); };
const go = (p) => p.catch((e) => { if (e !== 'abort') { console.error(e); } });
function pump() { for (const w of [...waits]) if (w.run !== G.run) { waits.splice(waits.indexOf(w), 1); w.rej('abort'); } else if (w.fn()) { waits.splice(waits.indexOf(w), 1); w.res(); } }

/* ───── 画面の文字 ───── */
let subT = 0;
const sub = (text, dur = 3.6, cls = '') => { $('sub').textContent = text; $('sub').className = cls; subT = G.t + dur; if (text) transT = Math.min(transT, G.t); };
// 独り言は一つずつ。翻訳文や前のセリフを読み終わるまで待ってから出す
let sayT = 0, transT = 0, phoneZ = 0;
const say = async (text, dur) => { dur ??= 1.6 + text.length * 0.11; await until(() => G.t >= sayT && G.t >= transT && G.t >= subT); sayT = G.t + dur + 0.25; sub(text, dur); await sleep(dur + 0.25); };
const goal = (t, hint = '', need = '', at = null) => { G.need = t ? need : ''; G.at = at; G.goalT = G.t; $('goal').classList.remove('new'); void $('goal').offsetWidth; $('goal').classList.add('new');  $('goal').textContent = t; if (hint) { const s = document.createElement('span'); s.textContent = hint; $('goal').append(s); } };
const chapterCard = async (n) => { $('chap').innerHTML = n; $('chap').classList.add('on'); document.body.classList.add('chap'); await sleep(2.6); $('chap').classList.remove('on'); await sleep(0.7); document.body.classList.remove('chap'); };

/* ───── 表示器 ───── */
function board(glyph, text, alarm = false) {
  G.boardV++; G.boardT = text;
  screens.board.t.redraw((g, w, h) => {
    const F = '"Zen Kaku Gothic New",Arial,sans-serif', ink = alarm ? '#ffe9dc' : '#eef2f6', key = alarm ? '#ff6a4a' : '#f2b632', q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, alarm ? '#4a0d12' : '#15294a'); q.addColorStop(1, alarm ? '#22060a' : '#081120'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    // 上の帯: 系統番号、会社の名、時計
    g.fillStyle = alarm ? '#2c0508' : '#0a1526'; g.fillRect(0, 0, w, 72); g.fillStyle = key; g.fillRect(0, 72, w, 5); g.fillStyle = alarm ? '#ff6a4a' : '#b3262a'; g.beginPath(); g.roundRect(20, 13, 112, 47, 9); g.fill(); g.fillStyle = '#fff'; g.font = `700 36px ${F}`; g.textAlign = 'center'; g.fillText('N44', 76, 50); g.textAlign = 'left';
    g.fillStyle = g.strokeStyle = ink; glyphs(g, 'NORTU', 156, 52, 38, { weight: 0.004 }); g.textAlign = 'right'; g.fillStyle = ink; g.font = `500 40px ${F}`; g.fillText('2:44', w - 24, 51); g.textAlign = 'left';
    // 本文: 一行目を大きく。左に絵文字
    const L = glyph.split('/'), x0 = 118; g.fillStyle = g.strokeStyle = key; g.lineWidth = 6; if (alarm) { g.lineJoin = 'round'; g.beginPath(); g.moveTo(60, 104); g.lineTo(98, 170); g.lineTo(22, 170); g.closePath(); g.stroke(); g.fillRect(57, 124, 6, 24); g.fillRect(57, 153, 6, 7); } else { g.beginPath(); g.roundRect(28, 104, 62, 50, 9); g.stroke(); g.fillRect(28, 126, 62, 6); g.beginPath(); g.arc(43, 163, 6, 0, 7); g.arc(75, 163, 6, 0, 7); g.fill(); }
    L.forEach((l, i) => { g.fillStyle = g.strokeStyle = i ? ink : key; glyphs(g, l, x0, 152 + (i ? 14 + i * 56 : 0), i ? 43 : 56, { weight: 0.006 }); if (i) { g.globalAlpha = 0.18; g.fillStyle = ink; g.fillRect(x0, 166 + (i - 1) * 56 + 6, w - x0 - 24, 2); g.globalAlpha = 1; } });
    // 下の帯: 路線の現在地
    const y = h - 22; g.fillStyle = alarm ? '#17040699' : '#050b16cc'; g.fillRect(0, h - 44, w, 44); g.strokeStyle = key; g.lineWidth = 5; g.beginPath(); g.moveTo(30, y); g.lineTo(w - 30, y); g.stroke(); for (let i = 0; i < 9; i++) { const x = 30 + (i * (w - 60)) / 8; g.fillStyle = i === 3 ? key : '#0a1220'; g.strokeStyle = i === 3 ? '#fff' : ink; g.lineWidth = 4; g.beginPath(); g.arc(x, y, i === 3 ? 11 : 7, 0, 7); g.fill(); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.10)'; for (let i = 0; i < h; i += 4) g.fillRect(0, i, w, 1.4); const v = g.createLinearGradient(0, 0, w, h); v.addColorStop(0, 'rgba(255,255,255,.07)'); v.addColorStop(0.42, 'rgba(255,255,255,.02)'); v.addColorStop(0.43, 'rgba(255,255,255,0)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
  });
}
const led = (name, stop = false) => screens.led.t.redraw((g, w, h) => {
  g.fillStyle = '#070405'; g.fillRect(0, 0, w, h); g.fillStyle = stop ? 'rgba(130,40,24,.2)' : 'rgba(130,84,24,.2)'; for (let x = 4; x < w; x += 8) for (let y = 4; y < h; y += 8) { g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill(); }
  g.fillStyle = g.strokeStyle = stop ? '#e2452e' : '#d2972c'; if (name) glyphs(g, name, w / 2, 126, 108, { align: 'center', weight: RETRO ? 0.03 : 0.09 });
  g.fillStyle = `rgba(7,4,5,${RETRO ? 0.2 : 0.5})`; for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 2, h); for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 2);
});
{ const g = $('logoG').getContext('2d'); g.strokeStyle = g.fillStyle = '#ece7dc'; 'TIRKASELOM'.split('').forEach((c, i) => glyphs(g, c, 9, 36 + i * 43, 34, { weight: 0.1 })); }
glyphsOnCard($('cardC'), 'ORVELA'); { const g = $('cardA').getContext('2d'); g.strokeStyle = g.fillStyle = '#4a443c'; glyphs(g, 'SELTI NORUM KADA', 0, 26, 22, { gap: 0.8 }); glyphs(g, 'BRONA VESTI', 0, 58, 22, { gap: 0.8 }); }
function glyphsOnCard(c, name) { const g = c.getContext('2d'); g.fillStyle = g.strokeStyle = '#2a1c12'; glyphs(g, name, c.width / 2, c.height * 0.86, c.height * 0.72, { align: 'center' }); }

/* ───── 調べられるもの・訳せるもの ───── */
const acts = new Set(), reads = new Set();
const act = (o) => { acts.add(o); return o; }, dir = V(0, 0, 0), tmp = V(0, 0, 0), eye = V(0, 0, 0);
function aim(p, r, max) { tmp.copy(p).sub(eye); const d = tmp.length(); if (d > max) return 9; const a = Math.acos(clamp(tmp.dot(dir) / d, -1, 1)); return a < Math.atan(r / d) + 0.035 ? a : 9; }
const angle = (p) => { tmp.copy(p).sub(eye); return Math.acos(clamp(tmp.dot(dir) / tmp.length(), -1, 1)); };
reads.add({ id: 'board', pos: V(-0.74, 1.55, -4.11), r: 0.36, max: 7, text: () => G.boardT, ver: () => G.boardV });
reads.add({ id: 'map', pos: V(1.2, 2.04, -2.2), r: 0.55, max: 5, text: () => G.mapT, ver: () => G.mapT });
reads.add({ id: 'miss', pos: W.missingPos, r: 0.17, max: 4.5, text: () => 'さがしています\n\nエレナ・マルシェク（21）\nブローナ市の学生\n\n11月9日の深夜、\n44番のバスに乗ったのを\n最後に帰っていません。', ver: () => 'miss' });
reads.add({ id: 'led', pos: V(0.42, 2.12, -3.62), r: 0.45, max: 9, text: () => G.ledT, ver: () => G.ledT });
const didRead = (id) => G.read[id] !== undefined && G.read[id] === (id === 'board' ? G.boardV : id === 'map' ? G.mapT : id === 'miss' ? 'miss' : G.ledT);
for (const s of seats) act({ pos: V(s.x, 0.62, s.z), r: 0.2, max: 1.75, label: '座る', on: () => !G.seat && !s.who && !G.noSit && !W.scene.userData.note?.at(s), fn: () => sit(s) });
const sit = (s) => { G.seat = s; A.step(null, false, 0.2); };
const stand = () => { if (!G.seat || G.lockMove) return; const s = G.seat; G.seat = null; P.x = 0; P.z = clamp(s.z, -4.6, 4.05); };

/* エレナの忘れ物 */
const KEEP = [
  { from: 3, name: '学生証', at: [0.5, 1, 1], text: '学生証\n\nエレナ・マルシェク　看護学科 3年\n\n下の赤い字は、住んでいる場所らしい。\nバス停と同じ名前だ。', say: 'あの貼り紙の子だ。' },
  { from: 4, name: '編みかけのマフラー', at: [-0.5, 5, -1], text: '編みかけのマフラー\n\n札に「お母さんへ　11月10日」と書いてある。\n\n貼り紙の日付は、11月9日だった。', say: 'お母さんの誕生日の前の日だったんだ。' },
  { from: 5, name: '割れた携帯', at: [0.5, 3, 1], text: '割れた携帯\n\n着信　母　47件\n\n最後の伝言\n「起きて待ってるから。着いたら教えて。」\n\n画面の時計は、2時44分で止まっている。', say: 'ずっと待ってたんだ。うちの母さんも起きてるかな。' },
];
const keepMesh = [];
const knows = () => save.keep.includes(0) || save.notes.includes(4);
/* 前の乗客のメモ */
const NOTES = [
  '誰か読んでくれるかな。\nアルバイトの帰りに乗って、降りられなくなりました。\n\n夜間薬局の前を3回通ったら、もう普通の道じゃないです。\n時計もずっと2:44のままです。\n\n掲示板は信じて大丈夫。　エレナ',
  '外にいる人たちのこと\n\n目が合うと、次のバス停で待ってます。\n私のときは、私のコートを着てました。\n\n乗せたら自分の席がなくなります。',
  'スマホで見ると写らない人がいます。\nその人は降ろしていいです。\n\nあと、暗くなってからよく知ってる言葉で話しかけられても、返事しないで。\n私は、お母さんの声だったので返事しちゃいました。',
  '寝たら乗り過ごすので、ずっと立って外を見てます。\n40周までは数えてました。\n\n背伸びしすぎて首が痛い。\n最近、天井に頭がぶつかる。',
  'うちの前のバス停、この字です。\n表示に出たら、代わりにボタンを押してくれませんか。\n\nもう手がうまく動かないので。',
];
const noteAt = [[-0.5, 4, -1], [0.5, 2, 1], [-0.5, 6, -1], [0.5, 5, 1], [0, 9, 0]], noteMesh = [];
{
  const t = W.canvasTex(128, 160, (g) => { g.fillStyle = '#f0e6cc'; g.fillRect(0, 0, 128, 160); g.fillStyle = '#5a4a3a'; for (let i = 0; i < 8; i++) g.fillRect(14, 18 + i * 16, 60 + ((i * 37) % 40), 3); });
  noteAt.forEach(([x, row, side], i) => {
    const s = seats.find((q) => q.x === x && q.row === row && q.side === side), m = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.19), new THREE.MeshStandardMaterial({ map: t, emissive: 0x6a6048, emissiveIntensity: 0.6, side: THREE.DoubleSide }));
    m.position.set(x, 0.512, s.z); m.rotation.set(-Math.PI / 2, 0, 0.4 - i * 0.3); m.userData.seat = s; scene.add(m); noteMesh.push(m);
    act({ pos: m.position, r: 0.14, max: 1.8, label: 'メモを拾う', on: () => m.visible, fn: () => { save.notes.push(i); store(); syncNotes(); A.paper(); showNote(i); } });
  });
  scene.userData.note = { at: (s) => noteMesh.some((m) => m.visible && m.userData.seat === s) || keepMesh.some((k) => k.visible && k.userData.seat === s) };
}
function makeKeep() {
  KEEP.forEach((k, i) => {
    k.pic = R.portrait(640, 460, (s, c) => { s.background = new THREE.Color(0x15171a); s.add(new THREE.HemisphereLight(0xdfe6ea, 0x3a3630, 0.9)); const l = new THREE.DirectionalLight(0xfff0d8, 2.6); l.position.set(-1, 2, 0.8); s.add(l); const f = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshStandardMaterial({ color: 0x23282d, roughness: 0.95 })); f.rotation.x = -Math.PI / 2; s.add(f); s.add(W.keepsake(i)); const d = [0.36, 0.86, 0.42][i]; c.position.set(0.05 * d, d, d * 0.42); c.lookAt(0.02, 0, 0); });
    const o = W.keepsake(i), st = seats.find((q) => q.x === k.at[0] && q.row === k.at[1] && q.side === k.at[2]); o.userData.home = V(st.x, i === 1 ? 0.535 : 0.505, st.z - 0.02); o.position.copy(o.userData.home); o.rotation.y = 0.35 - i * 0.4; o.userData.seat = st; o.visible = false; scene.add(o); keepMesh.push(o);
    act({ pos: o.position, r: 0.17, max: 1.8, label: `${k.name}を手に取る`, on: () => o.visible, fn: () => { if (!save.keep.includes(i)) save.keep.push(i); store(); syncNotes(); A.paper(); showKeep(i); } });
  });
}
/* 母とのやりとり。途中から、送った覚えのない返事が混ざる */
const TALK = [
  { rows: [['d', '11月13日'], ['m', '着いた？'], ['m', 'ごはん、ちゃんと食べてる？'], ['d', '11月15日'], ['m', '膝のこと、早く言えばよかったね。ごめんね'], ['m', 'せっかくだから、ひとりで楽しんできて'], ['d', '今日　2:31'], ['x', 'ごめん。道に迷った。帰ったら電話する']] },
  { rows: [['x', 'ごめん。道に迷った。帰ったら電話する'], ['d', '今日　2:44'], ['i', '元気だよ'], ['i', 'もうすぐ帰る'], ['m', 'さっきは電話ありがとう'], ['m', '声が聞けて安心した']] },
  { rows: [['d', '今日　2:44'], ['i', 'いま下にいる'], ['i', '鍵あけて'], ['m', 'もう着いたの？　早かったね'], ['m', '起きて待ってたのよ。いま開けるね'], ['x', '開けないで　それ私じゃない']] },
];
function showTalk(i) {
  const p = $('paper'); p.className = 'talk'; p.textContent = ''; const h = document.createElement('h3'); h.textContent = '母'; p.append(h);
  for (const [k, s] of TALK[i].rows) { const e = document.createElement('div'); e.className = 'b ' + k; e.textContent = s; p.append(e); if (k === 'x') { const f = document.createElement('div'); f.className = 'f'; f.textContent = '圏外のため送信できませんでした'; p.append(f); } }
  G.state = 'note'; document.body.classList.add('sheet'); $('note').hidden = false; unlock(); $('bNote').textContent = 'スマホを閉じる'; $('bNote').focus(); p.scrollTop = 1e4;
}
async function message(i) {
  const pos = V(0, 0, 0); let open = false; const a = tact({ pos, r: 0.6, max: 3, label: 'スマホを見る', on: () => !open, fn: () => (open = true) }); let next = 0;
  if (i) goal('スマホが震えている', '圏外なのに母からメッセージが届いた', 'msg'); else goal('母のメッセージを読み返す', '', 'msg');
  await until(() => { pos.copy(eye).addScaledVector(dir, 0.6); if (i && G.t > next) { next = G.t + 5; A.vibe(); } return open; });
  acts.delete(a); temp.delete(a); goal(''); showTalk(i); await until(() => G.state === 'play'); await sleep(0.4);
}
function showKeep(i) { const p = $('paper'); p.className = 'item'; p.textContent = ''; const c = KEEP[i].pic; c.style.width = '100%'; p.append(c, document.createTextNode(KEEP[i].text)); G.state = 'note'; G.keepSay = KEEP[i].say; document.body.classList.add('sheet'); $('note').hidden = false; unlock(); $('bNote').textContent = '置く'; $('bNote').focus(); }
const syncNotes = () => { keepMesh.forEach((o) => o.position.copy(o.userData.home)); keepMesh.forEach((o, i) => (o.visible = !save.keep.includes(i) && G.ch >= KEEP[i].from && G.ch < 6 && G.state !== 'title')); noteMesh.forEach((m, i) => (m.visible = !save.notes.includes(i) && i < G.ch && G.state !== 'title')); };
function showNote(i) { const p = $('paper'); p.className = ''; $('bNote').textContent = 'メモを閉じる'; p.textContent = ''; { const c = document.createElement('canvas'); c.width = 760; c.height = 190; c.style.width = '100%'; const g = c.getContext('2d'); g.fillStyle = g.strokeStyle = '#2b3150'; ['SOVEN KARTU NELA VI', 'HUMA TIRKA OSTEN', 'LERI NAMOS KELTU BA'].forEach((l, k) => { g.save(); g.translate(8 + k * 5, 50 + k * 58); g.rotate(-0.012 + k * 0.007); glyphs(g, l.slice(i % 3) + l.slice(0, i % 3), 0, 0, 36, { weight: 0.01 }); g.restore(); }); p.append(c); const s = document.createElement('small'); s.textContent = 'スマホの翻訳'; p.append(s, document.createTextNode('\n' + NOTES[i])); } if (i === 4) { const c = document.createElement('canvas'); c.width = 520; c.height = 130; glyphsOnCard(c, 'TASMIN'); p.append(c); } G.state = 'note'; document.body.classList.add('sheet'); $('note').hidden = false; unlock(); $('bNote').focus(); }
$('bNote').onclick = () => { $('note').hidden = true; play(); A.paper(); if (G.keepSay) { const s = G.keepSay; G.keepSay = ''; go(say(s)); } };

/* ───── 登場人物 ───── */
{ // 写真を撮る
  const lamp = (s, x, y, z, c, i) => { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); s.add(l); };
  const face = R.portrait(480, 540, (s, c) => { s.background = new THREE.Color(0x8d9496); s.add(new THREE.HemisphereLight(0xffffff, 0x777777, 1.2)); lamp(s, 1, 1.6, 2.5, 0xfff4e6, 2.4); const h = human('real'), y = h.userData.head.position.y; h.updateMatrixWorld(true); const p = h.userData.head.getWorldPosition(new THREE.Vector3()); h.userData.head.rotation.set(-0.03, 0.1, 0.04); s.add(h); c.position.set(0.02, p.y + 0.07, 1.25); c.lookAt(0, p.y + 0.04, 0); });
  const ad = R.portrait(512, 560, (s, c) => { s.background = new THREE.Color(0x6f7d84); s.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1.3)); lamp(s, -2, 2, 2.6, 0xfff0dc, 2.6); lamp(s, 3, 1.4, -1, 0xbfd4ff, 1.4); [['old', -0.27, 0.35], ['woman', 0.27, -0.3]].forEach(([k, x, r]) => { const h = human(k); h.position.x = x; h.rotation.y = r; h.userData.head.rotation.set(-0.04, -r * 0.7, 0); s.add(h); }); c.fov = 30; c.updateProjectionMatrix(); c.position.set(0, 1.42, 1.95); c.lookAt(0, 1.32, 0); });
  W.setPhotos(face, ad); makeKeep();
}
const mother = human('mother'); mother.visible = false; mother.userData.still = true; scene.add(mother);
const cast = {
  old: human('old', { mode: 'sit' }), woman: human('woman', { mode: 'sit' }), student: human('student', { mode: 'sit' }), extra: human('student', { mode: 'sit' }), driver: human('driver', { mode: 'sit' }), wet: human('man0', { mode: 'sit' }),
};
for (const k in cast) { const p = cast[k]; p.rotation.y = Math.PI; p.userData.nod = rnd(6); W.bus.add(p); }
cast.driver.position.set(-0.72, 0.08, -4.62); cast.driver.userData.drive = true; cast.driver.userData.grip = W.wheel;
{ const zs = (k) => -4.7 + k * 1.12; W.tram.add(seated([['old', 0.72, 0.81, zs(1), 0, 0.25, 0], ['wom0', 0.72, 0.81, zs(3), 0, 0.05, 0], ['man0', 0.7, 0.81, zs(4), 0.75, 0.12, 0.6], ['student', 0.72, 0.81, zs(6), 0, 0.45, 0], ['woman', 0.72, 0.81, zs(8), 0, 0.1, 0.2], ['man1', -0.72, 0.81, zs(2), 0, 0.1, 0], ['wom0', -0.72, 0.81, zs(5), 0, 0.2, 0], ['man0', -0.72, 0.81, zs(7), 0, 0, 0], ['driver', 0, 0.86, 5.95, 0, 0.05, 0]], 1.05, [1.0, 0.82, 0.58])); // すれ違う電車の客。一人だけ、こちらを向いている
  for (const [g, who] of [[W.traffic[0], 'man1'], [W.traffic[1], 'old']]) { const q = seated([[who, -0.33, -0.17, 0.1, Math.PI, 0.05, 0]], 0.62, [0.34, 0.32, 0.32]); q.rotation.y = Math.PI; g.add(q); } }
const mina = human('mina'); scene.add(mina); mina.visible = false;
const ghost = human('mina', { opacity: 0.8 }); scene.add(ghost); ghost.visible = false;
const minaReal = human('real'); minaReal.visible = false; scene.add(minaReal);
const runner = human('man0'); runner.userData.still = true; mina.userData.claw = true; runner.visible = false; scene.add(runner);
const scare = new THREE.Group(); { const t = human('scare', { mode: 'reach' }); scare.userData.h = t; scare.add(t); W.setLayer(scare, 1); cam.add(scare); scare.visible = false; }
for (let i = 0; i < 14; i++) { const p = human(['man0', 'wom0', 'man1'][i % 3]); p.userData.still = true; p.visible = false; scene.add(p); W.crowdPool.push(p); }
// ふつうの通行人。はじめの街にだけ歩いている
const walkers = ['old', 'real', 'student', 'woman', 'student', 'old'].map((k, i) => { const h = human(k, { mode: 'walk' }); h.userData.dir = i % 2 ? 1 : -1; h.userData.v = rnd(1.05, 1.45); h.position.set(rnd(3.6, 5.6), -0.46, rnd(-60, 20)); h.rotation.y = h.userData.dir > 0 ? 0 : Math.PI; h.visible = false; scene.add(h); return h; });
const allHumans = () => [...Object.values(cast), mina, ghost, minaReal, runner, ...walkers, mother, me, ...W.crowdVisible(), ...[...world.props].flatMap((p) => [...(p.userData.people || []), ...(p.userData.man ? [p.userData.man] : [])])];
function move(dt) {
  const v = world.speed / 9, sway = Math.sin(G.t * 0.83) * 1.6 * v + Math.sin(G.t * 2.9) * 0.5 * v;
  for (const h of walkers) { h.visible = world.mode === 'city' && G.walk === true; if (!h.visible) continue; const d = h.userData.v * dt; h.position.z += world.speed * dt + d * h.userData.dir; stride(h, d); if (h.position.z > 26) { h.position.z = -70 - rnd(30); h.position.x = rnd(3.5, 5.7); } if (h.position.z < -110) h.position.z = 24; }
  for (const h of allHumans()) if (h.visible) { const in_ = h.parent === W.bus || h === mina; animate(h, dt, G.t, in_ ? sway : 0); }
}
const place = (k, row, side, win = true) => { const s = seats.find((q) => q.row === row && q.side === side && Math.abs(q.x) > 0.7 === win), p = cast[k]; for (const q of seats) if (q.who === k) q.who = null; s.who = k; p.position.set(s.x - Math.sign(s.x) * (Math.abs(s.x) > 0.7 ? 0.045 : 0), 0.012, s.z - 0.02); p.visible = true; p.userData.head.rotation.set(0.35, 0, 0); return s; };
const remove = (k) => { cast[k].visible = false; for (const q of seats) if (q.who === k) q.who = null; };
const headPos = (o) => o.userData.head.getWorldPosition(V(0, 0, 0)).add(V(0, 0.1, 0));
function lookAtMe(o, k = 1, dt = 0.016) { const h = o.userData.head, p = h.getWorldPosition(V(0, 0, 0)), q = o.getWorldQuaternion(new THREE.Quaternion()).invert(), d = V(eye.x, eye.y - 0.1, eye.z).sub(p).applyQuaternion(q); const yaw = Math.atan2(d.x, d.z), pit = -Math.atan2(d.y, Math.hypot(d.x, d.z)), a = 1 - Math.exp(-dt * k); h.rotation.order = 'YXZ'; h.rotation.y += (yaw - h.rotation.y) * a; h.rotation.x += (pit - h.rotation.x) * a; }

/* ───── 演出 ───── */
const rel = (p) => { const v = V(p.x, p.y, p.z).sub(eye).applyQuaternion(cam.quaternion.clone().invert()); return [v.x, v.y, v.z]; };
async function flicker(n = 5) { for (let i = 0; i < n; i++) { G.flick = save.soft ? 0.55 : rnd(0.02, 0.3); A.buzz(); await sleep(save.soft ? 0.3 : rnd(0.04, 0.14)); G.flick = 1; await sleep(rnd(0.05, 0.25)); } }
const FRONT = V(0.7, 2, -4), MID = V(1.2, 1.2, 0.2);
async function announce(text, romaji, { bell = true, jp = false, bad = false } = {}) { if (bell) { (bad ? A.badChime : A.chime)(rel(FRONT)); await sleep(1.5); } const d = A.speak(romaji, { pos: rel(FRONT), pitch: jp ? 205 : 165 }) || 2; sub(text, Math.max(d + 0.8, 1.5 + text.length * 0.1), jp ? 'jp' : ''); await sleep(Math.max(d, 1.2)); }
function kill(cause, hint) {
  if (G.state !== 'play') return; G.run++; G.state = 'dead'; G.seat && (P.z = G.seat.z); G.eyes = false; G.phoneUp = false; scare.visible = true; G.shake = 1; G.deadT = G.t; fx.red.value = 0.4; A.scream(); $('hud').hidden = true;
  G.after = () => ending(null, cause, hint);
}
const ENDS = {
  A: ['降車', 'バスは行ってしまった。\n後ろの窓から、あの人がずっと外を見ていた。\n\n電波が戻った。2時45分。\n母に電話をかけた。\n\n「どうしたの、二階から。\nさっき、おやすみって言ったばかりじゃない」'],
  B: ['ただいま', '朝になって、チェックアウトをした。\n私の服を着た人が、私のパスポートで。\n\n母は玄関の明かりをつけて待っていた。\n「おかえり」\n「ただいま」\n\nカードの字は、ひとつ違っていた。'],
  C: ['立っている乗客', 'その人は、目を開けた。\n\n席がひとつ空いた。\nでも私は座らない。次で降りるから。\n\nポケットの中で、ずっとスマホが震えている。\n母からだ。四十七件目。'],
  D: ['二人ぶんの運賃', '電波が戻った。母は、起きて待っていた。\n「さっき玄関に誰か来たんだけどね。\n電話が鳴ったら、帰っていったよ」\n\n次の日、街の貼り紙は全部はがされていた。\n\nスマホに、撮った覚えのない写真が一枚あった。\nバスの窓際で寝ている私を、隣の席から写していた。'] };
async function ending(k, title, text) {
  const e = $('end'); G.run++; G.state = 'end'; $('hud').hidden = true; $('bPause').hidden = $('touch').hidden = true; unlock();
  if (k) { [title, text] = ENDS[k]; if (!save.ends.includes(k)) save.ends.push(k); save.ch = 0; if (k === 'D' || k === 'A') save.notes = k === 'D' ? [] : save.notes; store(); }
  e.dataset.e = k || 'X'; e.innerHTML = '<h2></h2><p></p><small></small><div class="row"></div>'; e.children[0].textContent = title; e.children[1].textContent = text;
  if (k === 'A' && G.left) e.children[1].textContent = 'バスは行ってしまった。\n後ろの窓で、エレナがこっちを見ていた。\n\n電波が戻った。2時45分。\n母に電話をかけた。誰も出なかった。\n\n次の日、貼り紙は新しいのに替わっていた。\n写真の横で、エレナのお母さんが頭を下げていた。';
  if (k === 'A') e.children[2].textContent = save.notes.length < 5 ? `拾ったメモ ${save.notes.length}/5` : (G.left ? '' : 'メモの五枚目の文字を、車内の表示で探してみる');
  const b = (t, f, m) => { const q = document.createElement('button'); q.textContent = t; if (m) q.className = 'main'; q.onclick = f; e.children[3].append(q); };
  if (k) b('タイトルへ', toTitle, 1); else { b('この章からもう一度', () => startCh(Math.max(0, G.ch - 1)), 1); b('タイトルへ', toTitle); }
  e.hidden = false; setTimeout(() => e.classList.add('on'), 30);
}

/* ───── 映画の画面 ───── 上下の黒帯と、台本どおりに動くカメラ */
const bars = (on) => document.body.classList.toggle('cine', on);
const outside = (on) => { world.noTrees = on; W.trees(!on); for (const o of W.mirrors) o.visible = !on; G.ext = on; world.streetHold = on; W.lights.street.shadow.intensity = on ? 0 : 1; };
const lerpV = (a, b, k) => a.clone().lerp(b, W.smooth(0, 1, k));
async function shot(sec, fn) { const t0 = G.t, my = G.run; G.cine = (dt) => { if (G.run === my) fn(clamp((G.t - t0) / sec, 0, 1), G.t - t0, dt); }; await until(() => G.skip, sec); return !G.skip; }
const camAt = (p, q, roll = 0) => { cam.position.copy(p); cam.lookAt(q); cam.rotateZ(roll); };
const hand = (k = 1) => V(Math.sin(G.t * 0.9) * 0.018 + Math.sin(G.t * 2.3) * 0.006, Math.sin(G.t * 1.3 + 1) * 0.014, Math.sin(G.t * 0.7) * 0.01).multiplyScalar(k);
async function intro() {
  bars(true); G.skip = false; G.inIntro = true; G.noWalk = true; world.oldTown = true; world.noTraffic = true; outside(true); W.redressAll('city'); crowdSeats(); led('BRONA'); const stop = W.addProp(W.busStop({ name: 'TELK' }), -78); world.speed = 0; world.target = 0; fx.fade.value = 1; G.fadeTo = 0;
  W.clearView(-90, -70); const lt = W.lights.street; lt.intensity = 0; const at = (x, y, z) => V(x, y, stop.position.z + z);
  $('place').classList.add('on'); setTimeout(() => $('place').classList.remove('on'), 7500); sub('夕飯を食べに出ただけなのに、ホテルへの帰り道がわからなくなった。', 4.4); await shot(4.6, (u, t) => { camAt(at(4.6 - u * 0.3, 0.5 + u * 0.15, -3.2).add(hand()), at(1.6, 1.5, 6)); });
  if (!G.skip) { sub('携帯は圏外。タクシーも人も通らない。', 4); await shot(4.4, (u) => camAt(at(3.6, 1.25, -5.2 + u * 0.4).add(hand()), at(3.4, 2.0, 2))); }
  world.speed = 9; W.stopIn(76); G.arrive = 1; A.horn([0, 0, -12]);
  if (!G.skip) await shot(6.6, (u, t) => { camAt(at(3.1, 0.35 + u * 0.55, -7.9).add(hand(1.4)), V(0.2, 0.9 + u * 0.3, -5.6)); });
  if (!G.skip) { sub('バスだ。まだ走ってるんだ。', 3); await shot(6.4, (u) => { camAt(lerpV(at(4.7, 1.0, -8.4), at(4.0, 1.15, -6.2), u).add(hand()), V(0.4, 1.05, -4.6 + u * 1.2)); }); }
  world.remaining = null; world.speed = world.target = 0; if (stop.position.z < -2.2) { const d = -2.0 - stop.position.z; stop.position.z += d; }
  doors.front.target = 1; A.hiss([0.5, 0, -1]); if (!G.skip) await shot(4.2, (u) => camAt(lerpV(V(3.7, 1.1, -5.6), V(1.0, 1.55, -4.45), u).add(hand(1.6)), lerpV(V(0.6, 1.3, -4.4), V(-0.3, 1.45, -4.2), u)));
  G.cine = null; G.noWalk = false; world.oldTown = world.noTraffic = false; $('place').classList.remove('on'); outside(false); bars(false); G.inIntro = false; G.skip = false; subT = 0; $('sub').textContent = '';
}
/* 降りたあと、走り去るバスを見送る */
async function leave(dawn) {
  outside(true); bars(true); W.dropProps(); if (!dawn) W.redressAll('void'); W.fogNow(); if (!dawn) { scene.fog.density = 0.05; }
  const stop = W.addProp(W.busStop({ name: 'ORVEL' }), -2); world.speed = 0; world.target = 0; doors.front.target = 0; doors.front.open = 0; G.light = 1; G.dread = dawn ? 0 : 0.3; G.eyes = false; G.lid = 0; G.phoneUp = false; G.phoneK = 0;
  mina.visible = !dawn; W.setLayer(mina, 0); mina.position.set(0.02, 0, 4.12); mina.rotation.y = 0; mina.userData.head.rotation.set(0.05, 0, 0.12); minaReal.visible = false; $('hud').hidden = $('touch').hidden = $('bPause').hidden = true; G.fadeTo = 0; G.skip = false; A.hiss([-1, 0, 0]);
  setTimeout(() => (world.target = 9), 900); await shot(9.5, (u) => { camAt(V(3.5, 1.05, stop.position.z + 9.2).add(hand()), lerpV(V(0.3, 1.5, 3), V(0, 1.4, 5), u)); }); G.fadeTo = 1; await sleep(1.4); G.cine = null; outside(false); bars(false);
}
/* ───── 結末: ただいま ───── 似た名前のホテルに降りてしまった。廊下を歩き、204号室の扉を開ける */
const me = human('queue'); me.visible = false; me.userData.still = true; scene.add(me);
const LIE = new THREE.Matrix4().makeBasis(V(0, 0, -1), V(-1, 0, 0), V(0, 1, 0));
function openRoom() {
  G.room = true; G.rects = H.HALL; H.set.visible = true; W.bus.visible = false; for (const o of W.mirrors) o.visible = false; W.dropProps(); mina.visible = ghost.visible = false; world.mode = 'void'; W.redressAll('void'); world.speed = world.target = 0; world.remaining = null; A.setEngine(false);
  for (const l of [...H.lamps, H.bedLamp]) l.on = l.k = 1; H.door204.rotation.y = 0; H.blanket.visible = true;
  me.visible = true; me.userData.mode = 'idle'; me.userData.head.rotation.set(0.12, 0, 0); me.quaternion.setFromRotationMatrix(LIE); me.position.set(H.OX - 3.6, 0.63, -11.95); W.setLayer(me, 1);
  G.seat = null; G.card = G.hasCard = false; P.x = G.px = H.OX; P.z = G.pz = -0.9; P.yaw = 0; P.pitch = 0;
}
function closeRoom() { if (!G.room) return; G.room = false; G.rects = null; H.set.visible = me.visible = false; W.bus.visible = true; for (const o of W.mirrors) o.visible = true; H.restore(W.lights); A.setEngine(true); G.px = G.pz = undefined; }
const swing = async (to, sec) => { const a = H.door204.rotation.y, t0 = G.t; await until(() => { const u = clamp((G.t - t0) / sec, 0, 1); H.door204.rotation.y = a + (to - a) * W.smooth(0, 1, u); return u >= 1; }); };
async function fakeHotel() {
  openRoom(); G.light = 1; G.dread = 0.12; G.fadeTo = 0; doors.front.target = 0;
  // 通りすぎた灯りが、うしろから順に消える
  go((async () => { for (const l of H.lamps.slice(0, 4)) { await until(() => P.z < l.z - 1.5 || !G.room); if (!G.room) return; l.on = 0; A.click(); A.buzz(); G.dread += 0.09; } })());
  await sleep(1.4); goal('204号室へ行く', '', 'walk', V(H.OX - 0.9, 1.72, -10.55)); await say('フロントの人、名前も聞かずに鍵をくれたな。');
  await until(() => P.z < -5); await say('部屋に着いたらすぐ母さんに電話しよう。');
  await until(() => P.z < -9); let open = false; const a = tact({ pos: V(H.OX - 0.9, 1.0, -10.85), r: 0.34, max: 1.7, label: '鍵を開ける', on: () => !open, fn: () => (open = true) }); goal('鍵を開ける', '', 'open', V(H.OX - 0.9, 1.05, -10.85)); await until(() => open); acts.delete(a); temp.delete(a); goal('');
  A.click(); await sleep(0.5); A.click(); await sleep(0.4); A.squeak([-0.6, 0, -0.4]); await swing(1.45, 1.8); G.rects = H.ROOM; await sleep(0.4); await say('電気がついてる。');
  goal('部屋に入る', '', 'walk', V(H.OX - 2.6, 1.1, -10.2)); await until(() => P.x < H.OX - 1.7); A.hush(6, 0.0); await say('私のスーツケース。部屋は合ってる。');
  goal('ベッドを見る', '', 'walk', V(H.OX - 4.6, 0.85, -11.7)); await until(() => P.x < H.OX - 2.9 && angle(V(H.OX - 4.8, 0.8, -11.9)) < 0.6); goal(''); await say('誰か寝てる。', 2); await say('……それ私の服。', 2.2);
  A.speak('okaeri', { pitch: 212, rate: 0.2, g: 0.4, radio: false, pos: rel(V(H.OX - 5, 0.8, -11.9)) }); sub('「おかえり」', 2.6, 'jp'); { const t0 = G.t; await until(() => { lookAtMe(me, 1.5, 1 / 60); return G.t - t0 > 2.6; }); }
  for (const l of [...H.lamps, H.bedLamp]) l.on = 0; A.click(); swing(0, 0.16).catch(() => {}); A.thud([1.4, 0, 0.6], 0.9); G.dread = 0.9; await sleep(2.2);
  // もう一度つくと、起きて座っている
  H.blanket.visible = false; me.quaternion.identity(); me.rotation.set(0, Math.atan2(eye.x - (H.OX - 4.3), eye.z + 11.45), 0); me.position.set(H.OX - 4.3, 0.1, -11.5); me.userData.mode = 'sit'; await sleep(0.8); lookAtMe(me, 99, 1); H.bedLamp.on = 1; A.sting(0.34); G.shake = 0.35; { const t0 = G.t; await until(() => { lookAtMe(me, 9, 1 / 60); return G.t - t0 > (save.soft ? 1.4 : 1.1); }); }
  H.bedLamp.on = 0; await sleep(0.9); A.breath([0.1, 0.05, -0.25], 0.9); await sleep(1.7); fx.fade.value = 1; G.fadeTo = 1; await sleep(1.2);
}
/* ───── 結末: 立っている乗客 ───── 降り損ねた。こんどは自分が、うしろに立つ側になる */
async function becomeStanding() {
  bars(true); goal(''); G.card = G.hasCard = false; G.skip = false; mina.visible = false; G.light = 0; doors.front.target = 0; world.mode = 'void'; await sleep(1.6);
  const F = cast.student, led2 = ['HUM', 'BRONA', 'HUM', 'TELK', 'HUM']; led('HUM'); G.light = 1; G.dread = 0.3; world.target = 9; A.buzz();
  const see = (y, z, k = 1) => V(Math.sin(G.t * 0.7) * 0.03 * k, y, z).add(hand(0.8));
  go((async () => { await sleep(0.6); await say('次の一周で降りよう。', 2.4); await say('見逃さないように立ってればいい。', 2.8); })());
  await shot(6.6, (u) => camAt(see(1.6 + u * 0.12, 3.7), V(0, 1.6, -4), Math.sin(G.t * 0.8) * 0.01));
  // 何周もするうちに、目の高さが上がっていく
  let y = 1.72; for (let i = 0; i < 5; i++) { G.light = 0; A.click(); await sleep(0.32); led(led2[i]); for (const k of ['old', 'woman', 'student']) remove(k); if (i % 2 === 0) place('old', 1 + i, -1); if (i !== 2) place('woman', 1 + (i % 3), 1); W.redressAll(['city', 'void', 'city', 'deep', 'void'][i]); G.light = 1; G.dread = 0.3 + i * 0.1; const y0 = y; y += 0.085; A.nails([0, -0.2, 0.05]); if (i === 1) sub('もう一周。', 1.6); if (i === 3) sub('天井ってこんなに低かったっけ。', 2.4); await shot(i === 3 ? 2.8 : 1.7, (u) => camAt(see(y0 + (y - y0) * u, 3.7 - i * 0.12), V(0, 1.5 - i * 0.06, -4), 0.03 * i * Math.sin(u * 3))); }
  // 新しい乗客
  for (const k of ['old', 'woman', 'student']) remove(k); W.redressAll('void'); world.target = 0; led('BRONA', true); A.brakes(); G.dread = 0.45; await shot(3, () => camAt(see(2.13, 3.1), V(0.1, 1.4, -4.2), 0.05)); A.hiss(rel(FRONT)); doors.front.target = 1;
  if (!F.userData.phoneMesh) givePhone(F); F.userData.phone = false; F.userData.phoneMesh.visible = false; F.visible = true; F.userData.mode = 'walk'; F.userData.head.rotation.set(0.1, 0, 0); F.position.set(1.5, 0, -4.45); let px = F.position.clone(); sub('人が乗ってきた。', 2.8);
  const path = [V(1.5, 0, -4.45), V(0.06, 0, -4.4), V(-0.05, 0, -2.4)]; await shot(5.2, (u, t, dt) => { const s = u * 2, a = path[Math.min(1, Math.floor(s))], b = path[Math.min(2, Math.floor(s) + 1)], q = V().lerpVectors(a, b, Math.min(1, s - Math.min(1, Math.floor(s)))), d = q.distanceTo(px); if (d > 0.0005) F.rotation.y = Math.atan2(q.x - px.x, q.z - px.z); stride(F, d); F.position.copy(q); px = q; camAt(see(2.13, 3.1), V(q.x * 0.6, 1.45, q.z), 0.07); });
  doors.front.target = 0; A.hiss(rel(FRONT)); world.target = 9; F.userData.mode = 'idle'; F.userData.speed = 1; F.userData.phone = true; F.userData.phoneMesh.visible = true; F.rotation.y = 0; await shot(3.4, (u) => { lookAtMe(F, 3, 1 / 60); camAt(see(2.13, 3.1 - u * 0.25), V(0, 1.5, -2.4), 0.07 + u * 0.05); });
  sub('こっちを見てる。やっと気づいてもらえた。', 3.2); await shot(3.6, (u) => { lookAtMe(F, 3, 1 / 60); camAt(see(2.11, 2.85 - u * 2.6), V(0, 1.5, -2.4), 0.12 + u * 0.1); });
  // 消灯。目を閉じた乗客のそばへ
  A.powerDown(); G.light = 0; await sleep(1.7); F.userData.phone = false; F.userData.phoneMesh.visible = false; F.userData.mode = 'sit'; place('student', 3, -1, false); F.rotation.y = Math.PI; F.userData.head.rotation.set(0.34, 0, 0); G.light = 0.5; G.dread = 0.6; const hd = () => headPos(F);
  go((async () => { for (let i = 0; i < 6; i++) { A.step([0, -1.5, 0.1], true, 0.4); await sleep(0.95); } })()); await shot(6.4, (u) => camAt(lerpV(V(0.02, 2.1, 1.7), V(0.02, 1.86, -0.9), u).add(hand()), hd().add(V(0, 0, -0.05)), 0.15 + u * 0.12));
  A.speak('nee kikoeteru desho', { pitch: 212, g: 0.5, radio: false, pos: [0, -0.1, -0.2] }); sub('「ねえ、聞こえてるでしょ？」', 3.2, 'jp'); await shot(3.6, (u) => camAt(lerpV(V(0.02, 1.86, -0.9), V(-0.2, 1.42, -1.34), u).add(hand(0.6)), hd(), 0.27 + u * 0.16));
  A.speak('yokatta me o aketeiiyo', { pitch: 212, g: 0.5, radio: false, pos: [0, -0.1, -0.2] }); sub('「よかった。目、開けていいよ」', 3.2, 'jp'); await shot(3.3, (u) => camAt(lerpV(V(-0.2, 1.42, -1.34), V(-0.34, 1.3, -1.3), u).add(hand(0.4)), hd(), 0.43));
  A.hush(4, 0); await shot(1.1, () => { lookAtMe(F, 7, 1 / 60); camAt(V(-0.34, 1.3, -1.3), hd(), 0.43); }); G.light = 0; fx.fade.value = 1; G.fadeTo = 1; A.boom(0.7); await sleep(2.4); G.cine = null; bars(false);
}
/* 窓いっぱいの顔 */
const colossus = (() => { const g = new THREE.Group(), t = human('mina'); t.position.y = -1.96; g.add(t); g.scale.setScalar(13); g.visible = false; scene.add(g); g.userData.t = t; return g; })();
async function colossusPass() {
  A.hush(7); world.target = 0.6; G.dread = 0.75; goal(''); await sleep(2); A.groan([2, 1, -2]); await say('急に遅くなった。', 2.2); bars(true); colossus.visible = true; colossus.position.set(3.7, 0.95, -13); colossus.rotation.y = -Math.PI / 2; world.fill = 1; A.riser(5, 0.07);
  const t0 = G.t; await until(() => { const u = (G.t - t0) / 6; colossus.position.z = THREE.MathUtils.lerp(-13, eye.z, W.smooth(0, 1, u)); return u >= 1; }); A.groan([1.5, 0, 0]); G.shake = 0.5; await sleep(1.6); A.boom(1); colossus.userData.stare = true; await sleep(3.4); await flicker(6); colossus.visible = colossus.userData.stare = false; world.fill = 0; bars(false); world.target = 9; await say('もう窓の外を見るのはやめよう。');
}

/* ───── 予告のない異変 ───── 台本とは別に、忘れたころに一つだけ起こす。説明も効果音も付けないものを混ぜる */
let nextH = 16, lastH = ''; const riders = () => ['old', 'woman', 'student'].map((k) => cast[k]).filter((p) => p.visible);
const HAUNT = {
  // 見ていないあいだだけ、全員がこちらを向く。見ると、ゆっくり前へ戻る
  turn: { from: 1, ok: () => riders().length > 1 && !G.headsOnMe, async run() { G.turned = 1; await sleep(9); await until(() => riders().every((p) => angle(headPos(p)) > 0.9), 8); G.turned = 0; } },
  // 立ち止まったあと、足音が一歩だけ多い
  extra: { from: 1, ok: () => !G.seat, async run() { const s = P.step + world.dist * 0; let x = P.x, z = P.z; await until(() => Math.hypot(P.x - x, P.z - z) > 1, 12); await until(() => { const st = P.x === x && P.z === z; x = P.x; z = P.z; return st; }, 10); await sleep(0.38); A.step([0.1, -1.4, 1.1], true, 0.45); } },
  // スマホの画面にだけ、奥に誰かが立っている
  phone: { from: 2, ok: () => !mina.visible && G.ch < 4, async run() { mina.visible = true; W.setLayer(mina, 2); mina.position.set(0, 0, 4.0); mina.rotation.y = Math.PI; await until(() => G.phoneK > 0.9 && angle(V(0, 1.6, 4)) < 0.35, 26); await sleep(1.6); mina.visible = false; W.setLayer(mina, 0); } },
  // 窓に映る自分の後ろを、誰かが横切る
  pass: { from: 1, ok: () => !ghost.visible && !G.ghostOn, async run() { ghost.visible = true; ghost.rotation.y = Math.PI; const t0 = G.t; await until(() => { const u = (G.t - t0) / 5.2; lookAtMe(ghost, 1.2, 1 / 60); ghost.position.set(eye.x > 0 ? 2.5 : -2.5, 0, eye.z - 1.1); ghost.rotation.y = eye.x > 0 ? -Math.PI / 2 : Math.PI / 2; return u >= 1; }); ghost.visible = false; ghost.userData.mode = 'idle'; } },
  knock: { from: 2, ok: () => world.speed > 5, async run() { A.knock([G.seat ? Math.sign(G.seat.x) * 0.4 : 1, 0.1, 0.5], 3); await sleep(2.4); A.knock([G.seat ? Math.sign(G.seat.x) * 0.4 : 1, 0.1, 0.2], 1); } },
  cough: { from: 1, ok: () => riders().length > 0, async run() { A.cough(rel(headPos(riders()[0]))); } },
  nails: { from: 3, ok: () => true, async run() { A.nails([-0.4, 0.9, 1.4]); } },
  // つり革がいっせいに止まる
  still: { from: 2, ok: () => true, async run() { world.freeze = true; A.hush(3.4, 0.0); await sleep(3.4); world.freeze = false; A.boom(0.25); } },
  name: { from: 3, ok: () => true, async run() { A.speak('nee', { whisper: true, radio: false, g: 0.55, rate: 0.3, pos: [Math.random() < 0.5 ? -0.3 : 0.3, 0.05, 0.25] }); } },
  dim: { from: 1, ok: () => true, async run() { for (const k of [0.7, 0.45, 0.3, 0.55, 1]) { G.flick = save.soft ? Math.max(0.6, k) : k; await sleep(0.5); } } },
};
function haunt(dt) {
  if (G.room || G.state !== 'play' || G.cine || G.inIntro || document.body.classList.contains('cine') || G.lid > 0.3 || G.chase || G.lockMove || world.remaining !== null || doors.front.target || doors.mid.target) return;
  nextH -= dt; if (nextH > 0) return; const l = Object.keys(HAUNT).filter((k) => k !== lastH && HAUNT[k].from <= G.ch && HAUNT[k].ok()); if (!l.length) return; lastH = l[Math.floor(Math.random() * l.length)]; nextH = rnd(11, 22) - G.ch; go(HAUNT[lastH].run());
}

/* ───── 案内 ───── やることの場所に目印を出し、押すキーを画面の下に出す */
const BOARD = V(-0.74, 1.9, -4.08), MAPP = V(1.2, 1.99, -2.2), LEDP = V(0.42, 2.12, -3.62), LEDM = V(0.42, 1.88, -3.62), EXIT = V(1.2, 1.15, -4.45), gp = V(0, 0, 0);
const freeSeat = (right) => () => { let b = null, bd = 99; for (const s of seats) { if (s.who || (right && s.x < 0.7) || (right && s.z > -1) || scene.userData.note.at(s)) continue; const d = Math.abs(s.z - eye.z) + Math.abs(s.x) * 0.2; if (d < bd) { bd = d; b = s; } } return b && V(b.x, 0.75, b.z); };
const NEED = { read: ['F', 'スマホを出す', 'tPhone'], sit: ['E', '座る', 'tAct'], hold: ['E', '長押しで閉める', 'tAct'], eyes: ['Space', '長押しで目を閉じる', 'tEye'], count: ['F', 'スマホで乗客を見る', 'tPhone'], press: ['E', '赤いボタンを押す', 'tAct'], exit: ['E', '降りる', 'tAct'], open: ['E', '鍵を開ける', 'tAct'], pick: ['E', '手に取る', 'tAct'], msg: ['E', 'スマホを見る', 'tAct'] };
const cue = W.sprite(1, 0.8, 0.42, 0.5); cue.visible = false; cue.renderOrder = 6; W.bus.add(cue); let cueKey = '';
// 押したボタンは沈んで、ゆっくり戻る
const push = (q) => { q.userData.t = G.t; };
const sink = () => { for (const q of [doors.front.btn, doors.mid.btn, ...W.rowButtons.map((b) => b.mesh)]) if (q.userData.t != null) { const e = G.t - q.userData.t, k = e < 0 ? 0 : e < 0.05 ? e / 0.05 : Math.max(0, 1 - (e - 0.16) / 0.14); q.position.x = q.userData.x + q.userData.s * 0.006 * Math.min(1, k); if (e > 0.4 || e < 0) q.userData.t = null; } };
function lead(p) {
  const on = p && G.need && save.mark && !G.room && ['read', 'sit', 'hold', 'walk', 'exit', 'pick', 'press'].includes(G.need), pulse = 0.5 + 0.5 * Math.sin(G.t * 3.1);
  const bd = on && G.need === 'read' && p === BOARD, mp = on && G.need === 'read' && p === MAPP; screens.board.m.color.setScalar(0.95 + (bd ? 0.34 * pulse : 0)); screens.map.m.color.setRGB(0.55 + (mp ? 0.42 * pulse : 0), 0.55 + (mp ? 0.38 * pulse : 0), 0.62 + (mp ? 0.2 * pulse : 0));
  cue.visible = !!on && !bd && !mp && G.phoneK < 0.5; if (cue.visible) { cue.position.copy(p); if (G.need === 'walk') cue.position.y = 0.9; const k = (0.1 + 0.16 * pulse) * clamp(p.distanceTo(eye) - 0.5, 0.25, 1); cue.material.color.setRGB(k, k * 0.8, k * 0.42); cue.scale.setScalar(G.need === 'exit' || G.need === 'walk' ? 1.1 : 0.55); }
  const key = on ? $('goal').textContent : ''; if (key !== cueKey) { cueKey = key; if (key) A.cue(rel(p)); }
}
function guide() {
  fx.cut.value = G.cutT != null && G.t - G.cutT < 0.5 ? 0.35 + 0.65 * Math.min(1, (G.t - G.cutT) / 0.3) : 0;
  sink(); if (G.need === 'press' && G.canPress && save.mark) for (const b of W.rowButtons) b.mat.emissiveIntensity = 0.55 + 0.45 * Math.sin(G.t * 3.1);
  const on = G.state === 'play' && !G.cine && !document.body.classList.contains('cine'); let msg = '', key = '', btn = '';
  const p = on && G.at ? (typeof G.at === 'function' ? G.at() : G.at) : null, mk = $('mark'); lead(p);
  if (on && G.need && G.lid < 0.5) {
    const n = G.need; [key, msg, btn] = NEED[n] || ['', '', ''];
    if (n === 'read' && G.phoneUp) { key = btn = ''; msg = scanO ? (G.read[scanO.id] === scanO.ver() ? '' : 'そのまま動かさない') : '目印の文字をスマホの画面に入れる'; }
    if (n === 'count' && G.phoneUp) { key = btn = ''; msg = '席にいるのに画面に写らない人を探す'; }
    if (n === 'back') { [key, msg, btn] = G.phoneUp ? ['', '後ろの席を写す', ''] : ['F', 'スマホを出す', 'tPhone']; }
    if (n === 'look') { msg = $('goal').textContent.includes('映っている') ? '窓ガラスを見る' : '窓の外を見る'; key = isTouch ? '' : 'マウス'; }
    if (n === 'walk') { key = 'WASD'; msg = '目印まで歩く'; }
    if (p && ['sit', 'hold', 'exit', 'open', 'pick', 'msg'].includes(n) && p.distanceTo(eye) > 2.0) { key = 'WASD'; msg = '目印まで歩く'; btn = 'stick'; }
    if (n === 'sit' && G.seat) msg = key = '';
    if (isTouch && key) key = { F: 'カメラ', E: '調べる', Space: '目を閉じる', WASD: '左の丸' }[key] || '';
  }
  if (!$('prompt').hidden || G.phoneK > 0.5) msg = ''; $('keys').hidden = !msg; if (msg) { const h = (key ? `<kbd>${key}</kbd>` : '') + msg; if ($('keys').dataset.h !== h) { $('keys').dataset.h = h; $('keys').innerHTML = h; } }
  for (const id of ['tAct', 'tPhone', 'tEye', 'stick']) $(id).classList.toggle('need', btn === id);
  mk.hidden = !p || G.lid > 0.5 || !save.mark || (G.phoneK > 0.5 && scanO); if (mk.hidden) return;
  gp.copy(p).applyMatrix4(cam.matrixWorldInverse); const w = innerWidth, h = innerHeight, back = gp.z > -0.05, f = h / 2 / Math.tan((cam.fov * Math.PI) / 360); let x = (gp.x / Math.max(0.05, Math.abs(gp.z))) * f, y = (-gp.y / Math.max(0.05, Math.abs(gp.z))) * f; const X = w / 2 - 54, Y = h / 2 - 125, off = back || Math.abs(x) > X || Math.abs(y) > Y;
  if (off) { if (back) { x = gp.x >= 0 ? X : -X; y = clamp(y, -Y * 0.4, Y * 0.4); } else { const k = Math.max(Math.abs(x) / X, Math.abs(y) / Y); x /= k; y /= k; } }
  mk.className = off ? 'off' : ''; mk.style.transform = `translate(${(w / 2 + x).toFixed(1)}px,${(h / 2 + y).toFixed(1)}px)`; mk.firstElementChild.style.transform = off ? `rotate(${Math.atan2(y, x)}rad)` : '';
  mk.lastElementChild.textContent = off ? '' : `${Math.max(1, Math.round(p.distanceTo(eye)))}m`;
}

/* ───── 各章 ───── */
function base(o = {}) {
  G.run++; for (const s of temp) acts.delete(s); temp.clear(); W.dropProps(); world.crowd = 0; world.remaining = null; doors.front.target = doors.mid.target = 0; doors.front.open = doors.mid.open = 0;
  for (const k in cast) if (k !== 'driver') remove(k); for (const k in cast) W.setLayer(cast[k], 0); W.mirrorLook(0); mina.visible = ghost.visible = runner.visible = minaReal.visible = scare.visible = false; W.setLayer(mina, 0);
  goal(''); world.rainZ = 0; world.freeze = false; G.turned = 0; nextH = 14; colossus.visible = false; world.fill = 0; bars(false); outside(false); G.cine = null; G.inIntro = false;
  closeRoom(); scene.add(mother, minaReal); mother.visible = false; if (world.fill === 3) world.fill = 0; G.pity = G.left = false; G.fast = 1; G.said = 0; mina.userData.mode = 'idle'; mina.userData.twitch = 0; G.noWalk = false; world.oldTown = false;
  Object.assign(G, { dread: 0.05, light: 1, flick: 1, gaze: 0, seat: null, lockMove: false, noSit: false, stare: false, chase: false, phoneUp: false, shake: 0, headsOnMe: 0, eyes: false, read: {}, ledT: '', mapT: '', gazeRule: false, hasCard: false, card: false }, o);
  fx.red.value = 0; W.glassU.hands.value = 0; W.glassU.mist.value = 0.1; world.speed = world.target = 9; P.pitch = 0; led(''); syncNotes(); subT = sayT = transT = 0; $('sub').textContent = ''; document.body.classList.remove('chap'); $('chap').classList.remove('on'); doors.front.btnMat.emissiveIntensity = doors.mid.btnMat.emissiveIntensity = 0.3;
}
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const temp = new Set(), tact = (o) => { temp.add(o); return act(o); };
const crowdSeats = () => { place('old', 2, -1); place('woman', 3, 1); place('student', 7, -1); };
const MAP0 = '路線図\n\nテルク ― ブローナ\n― 環状 ― 環状\n\n夜間は同じ道を\n回ります', needBoard = () => until(() => didRead('board'));
let passes = 0;
function loopShop(near, face) {
  const g = new THREE.Group(), t = W.canvasTex(512, 160, (c) => { c.strokeStyle = c.fillStyle = '#fff'; glyphs(c, 'HUMEN', 256, 128, 100, { align: 'center' }); }), m = new THREE.MeshBasicMaterial({ map: t, transparent: true }); m.color.setRGB(1.7, 0.2, 0.16);
  m.color.setRGB(0.7, 0.78, 0.7); const s = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.9), m); s.position.set(6.22, 2.36, 0.4); s.rotation.y = -Math.PI / 2; g.add(s);
  const add = (w1, h1, d1, x, y, z, mat) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w1, h1, d1), mat); o.position.set(x, y, z); g.add(o); return o; }, B = (r, a, b) => { const q = new THREE.MeshBasicMaterial(); q.color.setRGB(r, a, b); return q; }, dk = new THREE.MeshStandardMaterial({ color: 0x23302a, roughness: 0.5 });
  add(0.12, 0.78, 5.2, 6.3, 2.36, 0, dk); add(0.1, 2.5, 5.2, 6.34, 0.72, 0, dk); const gl = B(0.4, 0.46, 0.43); add(0.02, 1.7, 3.1, 6.27, 0.86, -0.75, gl); for (let k = 0; k < 4; k++) add(0.03, 0.03, 3.1, 6.25, 0.25 + k * 0.42, -0.75, dk); { const pm = [0x5b6a66, 0x7c7462, 0x44525c, 0x6d4a44, 0x8a887c].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })); for (let r = 0; r < 4; r++) for (let z = -2.24; z < 0.74;) { const wd = 0.05 + Math.random() * 0.07, h1 = 0.1 + Math.random() * 0.2; if (Math.random() < 0.88) add(0.05, h1, wd, 6.235, 0.05 + r * 0.42 + h1 / 2 + (r ? 0 : 0), z + wd / 2, pm[Math.floor(Math.random() * 5)]); z += wd + 0.012; } } for (const z of [-2.3, -0.75, 0.8]) add(0.05, 1.75, 0.05, 6.24, 0.86, z, dk); add(0.02, 2.1, 0.95, 6.27, 0.62, 1.7, B(0.3, 0.34, 0.32));
  const cr = B(0.25, 2.6, 0.8); add(0.5, 0.17, 0.09, 5.75, 2.75, 2.3, cr); add(0.17, 0.5, 0.09, 5.75, 2.75, 2.3, cr); add(0.4, 0.05, 0.05, 6.1, 2.75, 2.3, dk); { const q = W.sprite(0.05, 0.42, 0.14, 2.6); q.position.set(5.7, 2.75, 2.3); g.add(q); const f = W.sprite(0.16, 0.19, 0.17, 5); f.position.set(5.6, 1.0, -0.6); g.add(f); }
  const p = human('man0'); p.position.set(near, -0.46, 0); p.rotation.y = face ? -Math.PI / 2 : Math.PI / 2; g.add(p); g.userData.man = p; { const o = world.oldTown; world.oldTown = true; for (const c of W.chunks) if (Math.abs(c.g.position.z + 62) < 20) W.dress(c); world.oldTown = o; } return W.addProp(g, -62);
}

function footprints(g) { // 店の前から車道まで、濡れた足跡が続く
  const q = new THREE.CircleGeometry(0.5, 14).rotateX(-Math.PI / 2), t = new THREE.MeshBasicMaterial({ color: 0x030405, transparent: true, opacity: 0.72, depthWrite: false });
  for (let i = 0; i < 9; i++) for (const [dx, r, l] of [[0.045, 0.1, 0.17], [-0.1, 0.075, 0.09]]) { const o = new THREE.Mesh(q, t); o.scale.set(l, 1, r); o.position.set(5.5 - i * 0.33 - dx, -0.45, 0.05 + (i % 2 ? 0.11 : -0.11)); g.add(o); }
}
/* 乗ってきた客。うしろの席 → 灯りが切れるたびに近づき、最後は隣に座っている */
async function wetRider() {
  goal(''); const w1 = cast.wet, me1 = () => G.seat || { x: 0.5, z: P.z }, drip = (n) => { for (let i = 0; i < n; i++) setTimeout(() => G.state === 'play' && w1.visible && A.drip(rel(w1.position)), i * 620); };
  const put = (x, z) => { w1.position.set(x, 0.012, z - 0.02); w1.visible = true; w1.userData.head.rotation.set(0.78, 0, 0.06); };
  await sleep(1.2); const s = me1(), sx = Math.sign(s.x) || 1, far = seats.filter((q) => !q.who && Math.sign(q.x) === -sx && q.z < s.z + 0.3 && q.z > s.z - 2.6).sort((a, b) => b.z - a.z || Math.abs(b.x) - Math.abs(a.x))[0] || { x: -sx * 0.5, z: s.z };
  A.hiss(rel(MID)); await sleep(1.4); A.step(rel(V(0, 0, far.z)), true, 0.35); await sleep(0.8); A.step(rel(V(0.2, 0, far.z)), true, 0.3); await sleep(1); put(far.x, far.z); drip(5); sub('（すぐ近くで水が垂れている）', 3.4); goal('', '', 'look'); G.at = () => headPos(w1);
  let n = 0; const saw = await until(() => { if (++n % 220 === 0) drip(4); return angle(headPos(w1)) < 0.34; }, 15); G.at = null; G.need = ''; if (saw) { A.hush(6, 0.05); G.dread = 0.5; await sleep(1.7); }
  A.buzz(); G.light = 0; await sleep(save.soft ? 0.9 : 0.55); { const q = me1(), nx = Math.abs(q.x) > 0.7 ? Math.sign(q.x) * 0.5 : Math.sign(q.x || 1) * 0.95; put(nx, q.z); } drip(3); await sleep(0.5); G.light = 0.34; G.dread = 0.9; $('sub').textContent = ''; A.breath([Math.abs(me1().x) > 0.7 ? -0.5 : 0.5, 0, 0], 0.6);
  await until(() => angle(headPos(w1)) < 0.5, 5); await sleep(save.soft ? 0.8 : 1.15); G.light = 0; A.powerDown(); await sleep(0.8); w1.visible = false; G.light = 1; G.dread = 0.3; await sleep(1); await say('隣の席がびしょびしょだ。'); await say('いつ乗ってきたの。どこも停まってないのに。', 3.2);
}
const CH = [
  { name: '一　車窓', async run() {
    base({ bat: 41 }); if (G.playIntro) { G.playIntro = false; await intro(); P.pitch = 0; doors.front.open = 1; } W.redressAll('city'); crowdSeats(); P.x = 0.1; P.z = -2.1; P.yaw = 0.05; led('BRONA'); G.ledT = 'つぎは　ブローナ'; G.mapT = MAP0;
    board('NORTU HUMENA/ORELTI KANTO/BIRESA TOMU/SELK', '夜間循環　N44系統\n\n降りるときは\n停留所の手前で\nボタンを押してください。\n\nお立ちのお客様は\n手すりに\nおつかまりください。');
    world.speed = 0; world.target = 0; doors.front.open = 1; await sleep(0.6); A.hiss(rel(FRONT)); doors.front.target = 0; await sleep(1.2); world.target = 9;
    chapterCard('一　車窓').catch(() => {}); await sleep(2.2);
    await say('乗っちゃったけど、ホテルの近く通るかな。'); await say('雨の中を歩くよりはいいか。');
    goal('運転席の後ろにある掲示板を翻訳する', 'スマホのカメラを文字に向けると日本語になる', 'read', BOARD); await needBoard(); await sleep(1.2); await say('ちゃんと訳せる。助かった。'); goal('下の貼り紙も翻訳する', '', 'read', V(-1.0, 1.24, -4.1)); await until(() => didRead('miss')); await say('行方不明の人か。44番ってこのバスだ。');
    goal('窓ぎわの席に座る', '', 'sit', freeSeat(true)); await until(() => G.seat); await message(0); await say('母さんがずっと来たがってた街なのに、けんかして一人で来た。'); await say('三日も返事してない。ホテルに帰ったら電話しよう。'); await say('電池もうあんまりないな。');
    goal('窓の外を見て待つ', '', 'look', () => (G.watch ? headPos(G.watch) : V(4, 1.4, eye.z - 1))); passes = 0;
    for (const [x, f] of [[5.4, false], [4.7, false], [3.7, true]]) {
      const s = loopShop(x, false); G.watch = f ? null : s.userData.man; G.turn = false; if (f) { s.userData.man.visible = false; footprints(s); G.at = () => V(4.2, 0.4, s.position.z); } await until(() => s.position.z > -13);
      if (f) { world.target = 2.6; A.hush(9, 0.15); G.dread = 0.3; }
      await until(() => angle(headPos(s.userData.man)) < 0.3 && s.position.z > -12, f ? 12 : 4); if (f) { await until(() => s.position.z > eye.z - 5.5); await say('……いない。', 1.8); await say('濡れた足跡だけがこのバスまで続いてる。', 3.4); } await until(() => s.position.z > (f ? eye.z + 5 : 14)); world.target = 9; passes++;
      if (passes === 1) await say('薬局の前に誰か立ってる。傘もささないで。'); if (passes === 2) { await sleep(3); await say('あれ、さっきの薬局だ。あの人もまだいる。'); }
      if (passes === 3) await wetRider();
      await sleep(2.5);
    }
    G.watch = G.at = null; A.ding(rel(FRONT)); board('VESTI OMU/NELA TIRKA/SOVU ENTAL/HUM HUM', '窓の外の人と目を\n合わせないでください。\n\nむこうもこちらを\n見つけます。', true); goal('掲示板の文字が変わった。もう一度翻訳する', '', 'read', BOARD); await needBoard(); await sleep(2.5);
  } },
  { name: '二　見ないで', async run() {
    base({ bat: 36, dread: 0.18, gazeRule: true }); crowdSeats(); W.redressAll('city'); world.mode = 'stare'; world.crowd = 1; P.z = -1; P.yaw = 0; led('HUM'); G.ledT = 'つぎは　環状'; G.mapT = '路線図\n\n環状 ― 環状\n― 環状 ― 環状\n\n停留所で\n待っています';
    board('VESTI OMU/NELA TIRKA/SOVU ENTAL', '窓の外の人と目を\n合わせないでください。\n\nむこうもこちらを\n見つけます。', true);
    await chapterCard('二　見ないで'); await say('窓の外に人が立ってる。さっきまで誰もいなかったのに。'); await say('みんなバスの中の私を見てる。', 2.8); goal('窓の上の路線図を翻訳する', '窓の外の人の顔を見続けると見つかる', 'read', MAPP);
    await sleep(3); world.crowd = 2; go((async () => { await sleep(9); G.runnerOn = true; runner.userData.n = 0; runner.position.set(3.9, -0.46, W.lampU.lPh.value - 12 * Math.round((W.lampU.lPh.value - eye.z + 26) / 12) + 1.8); runner.visible = true; await sleep(6); await say('……外のあの人、さっきも立ってた。'); await sleep(5); await say('だんだんバスに近づいてきてない？'); })());
    await until(() => didRead('map')); W.mirrorLook(1); await sleep(1); await say('環状しか書いてない。どこで降りればいいの。'); goal('次の停留所まで待つ', '窓の外の人の顔を見ない。床や反対側を見る'); world.crowd = 3; world.mode = 'flip'; G.dread = 0.4;
    await sleep(7); A.squeak([1.2, 0, 0]); await sleep(4); await say('外の景色が上下逆になってない？', 3); await sleep(7); runner.visible = false; A.thud([0, 1.6, 0.6], 0.8); G.shake = 0.3; await say('バスの屋根に何か乗った。'); await sleep(3); await flicker(4);
  } },
  { name: '三　停留所', async run() {
    base({ bat: 31, dread: 0.25 }); crowdSeats(); W.redressAll('flip'); world.mode = 'void'; P.z = -2.4; P.yaw = 0; led('HUM', true); G.ledT = 'つぎ、とまります'; G.mapT = '路線図\n\n待っています\n待っています';
    board('TIRKA SELOM/NADU VERIM/OSTA KELP/BIRESA', 'この停留所では誰も\n乗せないでください。\n\n扉の横の緑のボタンを\n押しつづけると\n閉まります。\n\n扉は二つあります。', true);
    await chapterCard('三　停留所'); goal('掲示板を翻訳する', '', 'read', BOARD); await needBoard(); goal(''); await say('誰も乗せるなってこと？　緑のボタンで扉を閉めればいいんだ。'); await say('誰も降車ボタンを押してないのに停まるの？', 3.2);
    const stop = W.addProp(W.busStop({ people: 7 }), -48); W.stopIn(46.2); goal('前の扉の横へ行く', '着いたら誰も乗ってこないように扉を閉める', 'walk', V(1.16, 1.28, -3.85)); const q = stop.userData.people; world.fill = 2; await until(() => world.speed === 0 && world.remaining === null); await sleep(0.8); await say('外で待ってる人が私の服を着てる。ホテルに置いてきたスーツケースまで。', 3);
    for (const [k, time] of [['front', 13], ['mid', 12]]) {
      const d = doors[k], p = q[k === 'front' ? 0 : 4]; let done = false; if (k === 'mid') sub('うしろの扉！', 2.5, 'jp'); A.hiss(rel(k === 'front' ? FRONT : MID)); d.target = 1; d.btnMat.emissiveIntensity = 2.5; goal(k === 'front' ? '前の扉を閉める' : '真ん中の扉を閉める', '乗られる前に緑のボタンを長押し', 'hold', d.btn.getWorldPosition(V(0, 0, 0)));
      const a = tact({ pos: d.btn.getWorldPosition(V(0, 0, 0)), r: 0.13, max: 1.6, label: '押しつづけて閉める', hold: 2.4, on: () => !done, fn: () => { done = true; push(d.btn); } }), t0 = G.t, from = p.position.clone(), to = V(1.98, -0.46, d.z - stop.position.z); let last = 0;
      p.userData.face = true; await until(() => { const u = clamp((G.t - t0 - 1.5) / time, 0, 1), n = Math.floor(u * 9); G.dread = 0.3 + u * 0.6; { const nx = V().lerpVectors(from, to, u), dd = nx.distanceTo(p.position); p.position.copy(nx); if (u > 0 && u < 1) stride(p, dd, 'stalk'); else p.userData.mode = 'idle'; p.userData.twitch = 0.5; } if (n > last) { last = n; A.step(rel(p.getWorldPosition(V(0, 0, 0))), true, 0.6); G.flick = save.soft ? 0.7 : 0.35; setTimeout(() => (G.flick = 1), 90); } if (u >= 1 && !done) { kill('相席', '扉の横の緑のボタンを長押しすると閉まる。'); return false; } return done; });
      temp.delete(a); acts.delete(a); d.target = 0; d.btnMat.emissiveIntensity = 0.3; A.hiss(rel(MID)); await sleep(1); A.thud(rel(k === 'front' ? FRONT : MID)); await sleep(0.6);
    }
    world.fill = 0; G.dread = 0.4; world.target = 9; goal(''); await sleep(1.5); W.mirrorLook(2); await say('閉まった。大丈夫、誰も乗ってない。'); for (let i = 0; i < 6; i++) { A.squeak([rnd(-1, 1), 0, rnd(-1, 1)]); W.glassU.hands.value = (i + 1) / 6; W.glassU.mist.value = 0.1 + i * 0.15; await sleep(0.55); }
    await say('窓に手の跡がついてる。'); await say('拭いたら消えた。外じゃなくて車内側についてるんだ。'); W.glassU.mist.value = 0.3; W.glassU.hands.value = 0.6; G.ghostOn = true; ghost.visible = true; goal('窓ぎわの席に座る', '', 'sit', freeSeat(true)); await until(() => G.seat); goal('窓に映っている車内を見る', '', 'look', () => headPos(ghost)); await until(() => angle(headPos(ghost)) < 0.42, 14); A.hush(4); await sleep(0.5); A.sting(0.12); G.dread = 0.7; G.shake = 0.2; await sleep(1.4); await say('後ろに誰か', 1.8); await flicker(5); ghost.visible = G.ghostOn = false; await say('誰もいない。窓には映ってたのに。'); await sleep(1.2); await message(1); await say('電話なんてしてない。'); await say('この返事、書いたの私じゃない。'); await sleep(0.8);
  } },
  { name: '四　頭数', async run() {
    base({ bat: 25, dread: 0.3 }); W.redressAll('void'); world.mode = 'deep'; W.glassU.hands.value = 0.7; W.glassU.mist.value = 0.4; P.z = 0; P.yaw = 0; led('HUM'); G.ledT = 'ご乗車　ありがとうございます'; let miss = 0;
    await chapterCard('四　頭数'); board('KANTO SOREL/TRES NOMA/OSTA KELP VI/BIRESA SELK', '本日の乗客は\nあなたのほかに三人です。\n\n四人いたら\nカメラに写らない一人を\nさがし、席の横の\n赤いボタンで\n降ろしてください。\n\n三人のときは\n押さないでください。', true);
    const mix = (l) => l.map((v) => [Math.random(), v]).sort((p, q) => p[0] - q[0]).map((v) => v[1]), full = ['old', 'woman', 'student', 'extra'];
    for (let r = 0; r < 3; r++) {
      const same = r === 2, odd = same ? null : r ? pick(['old', 'woman', 'extra']) : 'extra', spots = mix([[1, -1], [3, -1], [5, -1], [7, -1], [1, 1], [3, 1], [5, 1]]), cs = {}; for (const k of full) { W.setLayer(cast[k], 0); remove(k); }
      for (const k of same ? ['old', 'woman', 'student'] : [...full.filter((q) => q !== odd), odd]) { cs[k] = spots.pop(); place(k, ...cs[k]); } if (odd) W.setLayer(cast[odd], 1); if (r) G.headsOnMe = same ? 2 : 1;
      if (!r) { goal('掲示板を翻訳する', '', 'read', BOARD); await needBoard(); goal(''); await say('私のほかに三人のはずなのに四人乗ってる。スマホに写らない人が偽物なんだ。'); } else await say(same ? 'お客さんたちがまだ私を見てる。今度は何人乗ってる？' : 'また四人乗ってる。みんな私を見てる。');
      goal(same ? '車内の客の数を確かめる' : 'カメラに写らない客を降ろす', same ? '自分のほかに四人なら一人を降ろす。三人なら押さずに待つ' : '見つけたらその席の横の赤いボタンを押す', 'count'); let hit = null; const bs = [];
      for (const k in cs) { const b = W.rowButtons.find((q) => q.row === cs[k][0] && q.side === cs[k][1]); b.mat.emissiveIntensity = 0.9; bs.push([b, tact({ pos: b.mesh.position, r: 0.09, max: 1.5, label: 'この席の人を降ろす', on: () => !hit && cast[k].visible, fn: () => { hit = k; push(b.mesh); A.ding(null); } })]); }
      while (hit !== odd || same) {
        hit = null; if (!(await until(() => hit, same ? 16 : 1e9))) break; led('HUM', true); await sleep(0.8);
        if (hit !== odd) { const k = hit; miss++; A.powerDown(); G.light = 0; await sleep(1.2); A.speak('iya', { pitch: 300, rate: 0.5, pos: [0, 0, -1] }); await sleep(1); remove(k); G.light = 1; G.dread += 0.25; if (miss > 1) { mina.visible = true; mina.position.set(P.x, 0, P.z + 0.5); await sleep(0.3); kill('本物の客を降ろした', same ? '三人そろっているときは押さずに待つ。' : 'カメラを向けて画面に写らない一人を探す。'); await sleep(9); } await say(same ? '三人で合ってたのに、本物の人を降ろしちゃった。' : '今降ろした人はスマホに写ってた。間違えた。'); hit = null; if (same) break; }
      }
      if (same) { for (const [b, a] of bs) { b.mat.emissiveIntensity = 0.03; acts.delete(a); temp.delete(a); } goal(''); if (!miss) await say('三人。これで合ってるはず。'); A.chime(rel(FRONT)); await sleep(1.6); break; }
      A.powerDown(); G.light = 0; await sleep(0.9); A.step([0.5, -1, -0.6], true); await sleep(0.5); A.step([0.8, -1, -1.2], true); await sleep(0.6); A.hiss(rel(MID)); remove(odd); await sleep(1); G.light = 1; led('HUM'); for (const [b, a] of bs) { b.mat.emissiveIntensity = 0.03; acts.delete(a); temp.delete(a); } await say(r ? 'これで三人。合ってる。' : 'シートがびしょびしょだ。'); await sleep(1.5); if (!r) { await colossusPass(); if (!save.keep.includes(1)) { await say('席に何か置いてある。'); goal('席の忘れ物を見る', '', 'pick', () => V(keepMesh[1].position.x, 0.62, keepMesh[1].position.z)); await until(() => save.keep.includes(1)); goal(''); await sleep(1.2); } }
    }
    G.headsOnMe = 0; goal('スマホでいちばん後ろの席を写す', '', 'back', V(0, 1.5, 4.05)); for (const k of full) W.setLayer(cast[k], 1); mina.visible = true; mina.position.set(0, 0, 4.05); mina.rotation.y = Math.PI; W.setLayer(mina, 2);
    await until(() => G.phoneK > 0.9 && angle(V(0, 1.5, 4.05)) < 0.3); A.hush(3); await sleep(0.4); A.sting(0.2); G.zoom = 1; G.dread = 0.85; await sleep(2.6); await say('残った三人もスマホに写ってない。'); await say('じゃあ、いちばん後ろに立ってるのは誰？'); G.phoneUp = false; A.hush(4, 0); await sleep(1.3); G.light = 0; A.click(); await sleep(1.1); W.setLayer(mina, 0); { const f = V(dir.x, 0, dir.z).normalize(); mina.position.set(clamp(eye.x + f.x * 0.8, -0.3, 0.3), 0, eye.z + f.z * 0.95); mina.rotation.y = Math.atan2(-f.x, -f.z); } mina.userData.head.rotation.set(0.35, 0, 0.32); G.light = 0.8; A.sting(0.42); G.shake = 0.55; G.dread = 1; await sleep(save.soft ? 0.7 : 0.42); G.light = 0; await sleep(0.7); mina.visible = false; G.light = 1; A.ringing(5); G.dread = 0.7; await say('今のなに。');
  } },
  { name: '五　消灯', async run() {
    base({ bat: 17, dread: 0.4 }); world.mode = 'void'; W.redressAll('void'); W.glassU.hands.value = 0.6; W.glassU.mist.value = 0.5; P.z = -1; P.yaw = 0; led(''); G.ledT = ''; crowdSeats(); G.headsOnMe = 0.6;
    W.mirrorLook(3);
    board('SOVU NERATI/LUMA OSTEK/VEST ORIM/HUM TASK NEI', 'まもなく消灯します。\n\n座って\n目を閉じてください。\n\n鐘が二つ鳴るまで\n開けないでください。\n\nお客様の国の言葉が\n聞こえても、それは\n当社の放送では\nありません。', true);
    await chapterCard('五　消灯'); goal('掲示板を翻訳する', '', 'read', BOARD); await needBoard(); goal(''); await say('座って、鐘が二つ鳴るまで目を閉じてればいいのね。'); goal('近くの席に座る', '', 'sit', freeSeat(false)); await until(() => G.seat); G.lockMove = true; goal('目を閉じる', '鐘が二つ続けて鳴るまで離さない', 'eyes'); await sleep(2.5); await flicker(4); A.powerDown(); G.light = 0; world.target = 3;
    if (!(await until(() => G.lid > 0.95, 6))) { kill('目が合った', '電気が消えたらすぐに目を閉じる。'); return; }
    goal(''); for (const k of ['old', 'woman', 'student']) remove(k); let ok = false, from = 5.4, safe = 0; const z = G.seat.z, x = G.seat.x, at = { z: from };
    mina.visible = true; mina.position.set(0, 0, 4.15);
    const guard = until(() => { if (ok) return true; if (G.lid < 0.5) { safe += 1 / 60; if (safe > 0.12) { kill('まだ鳴っていない', '鐘が二回続けて鳴るまで開けない。日本語で話しかけられても無視する。'); } } return false; }); guard.catch(() => {});
    const walk = async (to, n, gap) => { const s = at.z; for (let i = 1; i <= n; i++) { at.z = s + ((to - s) * i) / n; A.step([0 - x, -1, at.z - z], true, 0.55); G.dread = clamp(1.1 - Math.abs(at.z - z) * 0.2, 0.3, 1); await sleep(gap + rnd(0.2)); } };
    // 目を閉じているあいだの音は、座席の向き（前向き）を基準に鳴らす
    P.yaw = 0; await sleep(1.5); await walk(z + 2, 6, 0.95); await sleep(1.6); await walk(z + 0.1, 4, 1.25); A.breath([-Math.sign(x) * 0.35, 0.15, 0.1], 0.7); sub('（すぐ横で息をしている）', 3); await sleep(4);
    await announce('お客様。ホテルに到着しました。目を開けてください。', 'okyakusama hoteru ni toutyaku shimashita me o akete kudasai', { jp: true, bad: true }); await sleep(2.2);
    A.speak('okaasan yo samui kara akete', { pitch: 176, rate: 0.86, g: 0.75, pos: [-Math.sign(x) * 0.3, 0.05, 0.25], radio: false }); sub('お母さんよ。寒いから、ここを開けて。', 3.6, 'jp'); await sleep(4.4);
    A.breath([-Math.sign(x) * 0.25, 0.1, -0.2], 0.8); await sleep(3); A.speak('nee kikoeteru desho', { whisper: true, g: 0.9, pos: [-Math.sign(x) * 0.25, 0.1, -0.1], radio: false }); sub('ねえ、聞こえてるでしょ？', 3.6, 'jp'); await sleep(4.6); A.speak('yokatta me o akete', { whisper: true, g: 0.9, pos: [-Math.sign(x) * 0.25, 0.1, -0.1], radio: false }); sub('よかったあ。目、開けていいよ。', 3.4, 'jp'); await sleep(4.4);
    A.ding(rel(FRONT)); sub('（鐘が一つ）', 2.4); await sleep(4.2); await walk(z - 2.4, 5, 0.7); A.chime(rel(FRONT)); ok = true; sub('（鐘が二つ）', 3); goal('もう目を開けていい', isTouch ? '指を離す' : 'Space を離す'); mina.position.set(0.1, 0, -3.3); mina.rotation.y = Math.PI; G.light = 0.35; G.dread = 0.5; await until(() => G.lid < 0.1); await sleep(0.8); await say('通路に誰か立ってる。', 2.6); await flicker(4); mina.visible = false; G.light = 1; world.target = 9; await say('ほかのお客さんがみんな消えてる。', 3.5); { const o = keepMesh[1], s = G.seat; if (s) { o.position.set(s.x, 0.66, s.z - 0.3); o.rotation.y = Math.PI / 2; o.visible = true; } await say('私の膝にさっきのマフラーがかかってる。'); await say('さっき隣にいたのはあの子だったのかな。'); } await sleep(0.8); await message(2); await say('母さん、玄関を開けちゃだめ。それ私じゃない。', 2.6); await say('早くこのバスを降りて母さんに電話しないと。'); G.lockMove = false; await sleep(1.5);
  } },
  { name: '六　つぎ、とまります', async run() {
    base({ bat: 9, dread: 0.4, noSit: true, hasCard: true }); world.mode = 'deep'; W.redressAll('deep'); W.glassU.hands.value = 0.5; W.glassU.mist.value = 0.25; P.z = -1.2; P.yaw = 0; led('');
    board('ORELTI KANTO/VI SOLA NOMA/KARDU EST/BIRESA TOMU', 'お降りの停留所でだけ\nボタンを押してください。\n\n名前はカードの文字と\nよくお確かめください。\n\n似た名前の停留所には\n似たものがあります。', true); await chapterCard('六　つぎ、とまります'); goal('掲示板を翻訳する', '', 'read', BOARD); await needBoard();
    G.card = true; await say('そうだ、ホテルのカード。同じ字のバス停で降りればいいんだ。');
    mina.visible = true; mina.position.set(0, 0, 4.1); mina.rotation.y = Math.PI; G.chase = true; G.dread = 0.6; A.sting(0.16); G.shake = 0.25; await say('後ろに立ってる人は、見てないと近づいてくる。', 3.2);
    const near = ['OR~VELA', 'ORVLEA', 'OVRELA', 'ORVEIA', 'ORVELLA'].map((n) => [Math.random(), n]).sort((p, q) => p[0] - q[0]).map(([, n]) => ({ n, f: 1 })), tail = [near[1], { n: 'ORVELA', r: 1 }]; if (Math.random() < 0.5) tail.reverse(); if (tail[0].r) tail.push(near[2]);
    const order = [near[0], { n: 'TASMIN', m: 1 }, ...tail, { n: 'HUM', x: 1 }]; let pressed = false, freed = false;
    for (const b of W.rowButtons) { b.mat.emissiveIntensity = 0.45; tact({ pos: b.mesh.position, r: 0.09, max: 1.5, label: '降車ボタンを押す', on: () => G.canPress && !pressed, fn: () => { pressed = true; push(b.mesh); A.ding(null); G.ledStop(); } }); }
    for (const s of order) {
      if (freed && s.f) continue; pressed = false; led(s.n); G.ledT = s.m ? 'つぎは　タスミン' : s.x ? '終点は　ございません' : 'つぎは　ホテル前'; G.ledStop = () => led(s.n, true); A.chime(rel(FRONT)); A.speak(s.m ? 'tasumina oruta' : 'oruvera humena', { pos: rel(FRONT) }); G.canPress = true;
      goal('前の表示とカードの字を見比べる', '同じなら席の横の赤いボタン。違えば押さずに待つ', 'press', LEDM); if (s.x) break;
      if (s.m && knows()) { G.pity = true; mina.userData.twitch = 0; goal('エレナの家の停留所だ', '赤いボタンを押せば降ろしてあげられる。待てば通りすぎる', 'press', LEDM); sub(save.keep.includes(0) ? '学生証にあった字だ。あの子の家の前。' : 'メモにあった字だ。あの子の家の前。', 4.2); } G.real = !!s.r; await until(() => pressed, s.m ? 17 : 14); G.canPress = false; G.pity = false; if (!pressed && s.m && knows()) { // 通りすぎる。停留所で母親が待っている
        G.left = true; const st = W.addProp(W.busStop({ name: 'TASMIN', lit: true }), -46); mother.visible = true; mother.position.set(3.5, -0.46, 0.4); mother.rotation.y = -Math.PI / 2; st.add(mother); world.target = 4.5; goal(''); sub('停留所に誰か立ってる。エレナのお母さんだ。', 4); await until(() => st.position.z > 1); A.groan(rel(mina.position)); A.speak('mama', { pitch: 240, rate: 0.55, radio: false, g: 0.6, pos: rel(mina.position) }); await until(() => st.position.z > 14); world.target = 9; scene.add(mother); mother.visible = false; await say('……ごめん。'); G.fast = 1.4; continue; }
      if (!pressed) { A.hush(1.6, 0); G.light = 0; await sleep(0.9); mina.position.z = Math.max(P.z + 1.5, mina.position.z - 0.9); G.light = 1; A.boom(0.4); await sleep(0.6); continue; }
      sub('つぎ、とまります', 2.6); let prop = W.addProp(s.f ? W.hotel({ name: s.n }) : W.busStop({ name: s.n.replace('~', ''), lit: true }), -44); W.stopIn(s.f ? 44 - 4.4 + 4.4 : 41); await until(() => world.remaining === null); A.hiss(rel(FRONT)); doors.front.target = 1;
      let out = false; const a = tact({ pos: V(1.15, 1.2, -4.45), r: 0.4, max: 1.9, label: '降りる', on: () => !out && !freeing, fn: () => (out = true) }); let freeing = !!s.m;
      if (s.m) { // エレナの停留所
        G.chase = false; goal(''); G.card = false; G.dread = 0.25; world.streetHold = true;
        const stp = [...world.props].find((q) => q === prop), wx = 3.5, wz = -4.9 - stp.position.z; mother.visible = true; mother.rotation.set(0, -Math.PI / 2, 0); mother.position.set(wx, -0.46, wz - 0.25); stp.add(mother); await say('扉が開いたよ。あなたの停留所。', 3);
        // 狭い通路を、すぐ横を通って降りていく
        bars(true); G.skip = false; A.hush(16, 0.12); let mz = Math.max(mina.position.z, eye.z + 1.1); const z0 = mz, side = eye.z, k = V(0.72, 1.42, clamp(side, -2.4, 0.4)), e0 = eye.clone(); mina.rotation.y = Math.PI; let last = mz, stepD = 0;
        await shot(10.5, (u, t, dt) => { const pz = THREE.MathUtils.lerp(z0, -4.35, W.smooth(0.06, 1, u)), near = Math.exp(-(((pz - k.z) / 0.5) ** 2)); const d = Math.max(0, last - pz); last = pz; mina.position.set(-0.08, 0, pz); stride(mina, d, 'stalk'); stepD += d; if (stepD > 0.45) { stepD = 0; A.step(rel(mina.position), true, 0.4); } const hr = mina.userData.head.rotation; if (near > 0.25) lookAtMe(mina, 3, dt); else { hr.y += (0 - hr.y) * dt * 2; hr.x += (0.18 - hr.x) * dt * 2; } hr.z += ((1 - u) * 0.3 - hr.z) * dt; camAt(lerpV(e0, k, Math.min(1, u * 5)).add(hand(0.8)), V(-0.08, 1.75 - u * 0.25, pz)); });
        // 段を降りると、もとの背丈に戻っている
        G.light = 0.12; A.click(); await sleep(0.9); mina.visible = false; minaReal.visible = true; minaReal.position.set(2.2, -0.46, -4.45); world.fill = 3; G.dread = 0.05; minaReal.rotation.y = Math.PI / 2; minaReal.userData.mode = 'idle'; let rx = 2.5; G.light = 0.75;
        await shot(11.5, (u, t) => { const x = 2.2 + 0.85 * W.smooth(0.08, 0.36, u), d = x - rx; rx = x; if (d > 0.0004) stride(minaReal, d); else minaReal.userData.mode = 'idle'; minaReal.position.x = x; const turn = W.smooth(0.55, 0.72, u); minaReal.rotation.y = Math.PI / 2 + 0.55 * W.smooth(0.3, 0.42, u) - (Math.PI + 0.3) * turn; if (u > 0.4 && u < 0.55) mother.rotation.y += (-Math.PI / 2 + 0.55 - mother.rotation.y) * 0.05; if (u > 0.62) lookAtMe(minaReal, 2.4, 1 / 60); camAt(lerpV(V(0.55, 1.52, -4.4), V(1.0, 1.45, -4.45), W.smooth(0, 1, u)).add(hand(0.7)), V(3.2, 1.0, -4.72)); if (t > 8 * 0.94 && !G.said) { G.said = 1; sub('行方不明の貼り紙と同じ顔だ。', 1.4); } if (t > 9 && G.said === 1) { G.said = 2; A.speak('hvalena sovu', { pitch: 215, radio: false, g: 0.4, pos: [1, -0.1, -1.4] }); sub('（言葉はわからないけどお礼を言われた気がした）', 3.4); } });
        G.said = 0; G.cine = null; bars(false); doors.front.target = 0; A.hiss(rel(FRONT)); await sleep(1.4); { const zz = minaReal.position.z; stp.attach(minaReal); } freed = true; world.fill = 0; world.streetHold = false; G.light = 1; G.dread = 0.05; W.glassU.hands.value = 0; W.glassU.mist.value = 0.05; world.mode = 'dawn'; world.target = 9; acts.delete(a); G.card = true; await sleep(5); await say('明るくなってきた。'); scene.add(mother, minaReal); mother.visible = minaReal.visible = false; continue;
      }
      goal('前の扉から降りる', '', 'exit', EXIT); if (await until(() => out, 14)) { G.chase = false; G.fadeTo = 1; await sleep(1.8); if (s.f) await fakeHotel(); else await leave(freed); ending(s.f ? 'B' : freed ? 'D' : 'A'); return; }
      acts.delete(a); doors.front.target = 0; A.hiss(rel(FRONT)); world.target = 9; sub('扉が閉まった。', 2); await sleep(3); mina.position.z = Math.max(P.z + 1.4, mina.position.z - 0.8);
    }
    G.canPress = false; G.chase = false; await say('今のが私の降りるバス停だった。'); A.powerDown(); await becomeStanding(); ending('C');
  } },
];

async function startCh(i) {
  $('end').hidden = true; $('end').classList.remove('on'); $('title').hidden = true; $('hud').hidden = false; $('note').hidden = true; for (const id of ['goal', 'sub']) $(id).textContent = ''; $('chap').classList.remove('on');
  G.ch = i + 1; save.ch = i; store(); play(); G.runnerOn = G.ghostOn = false; fx.fade.value = 1; G.fadeTo = 0;
  const p = CH[i].run(), my = G.run; syncNotes();
  try { await p; if (G.run !== my || G.state === 'end') return; if (!save.soft && (i === 0 || i === 1 || i === 3)) { const t0 = G.t; A.cut(); G.cutT = t0; await sleep(0.34); G.cutT = null; fx.fade.value = 1; G.fadeTo = 1; await sleep(0.9); } else { G.fadeTo = 1; await sleep(1.4); } if (i + 1 < CH.length) go(startCh(i + 1)); } catch (e) { if (e !== 'abort') console.error(e); }
}
function toTitle() {
  base(); G.state = 'title'; syncNotes(); G.fadeTo = 0; fx.fade.value = 0; W.redressAll('city'); $('end').hidden = true; $('end').classList.remove('on'); $('hud').hidden = $('touch').hidden = $('bPause').hidden = $('pause').hidden = true; $('title').hidden = false; $('sub').textContent = '';
  G.noWalk = true; world.oldTown = true; W.redressAll('city'); outside(true); world.speed = world.target = 0; W.addProp(W.busStop({ name: 'TELK' }), -4.4); W.clearView(-16, -3); W.clearFront(-9); W.noNeon(); doors.front.open = doors.front.target = 1; G.tt = 7; G.ts = 0; mina.visible = save.ends.length > 0; mina.position.set(0.55, 0, 3.4); mina.rotation.y = Math.PI / 2; mina.userData.head.rotation.set(0.1, 0, 0.09); led('HUM'); board('NORTU HUMENA/ORELTI KANTO', ''); W.glassU.mist.value = 0.08;
  $('bCont').hidden = !save.ch; $('bCont').textContent = `つづきから（${CH[save.ch].name}）`; const n = { A: '降車', B: 'ただいま', C: '立っている乗客', D: '二人ぶんの運賃' };
  $('ends').innerHTML = save.ends.length ? `見た結末 ${save.ends.length}/4：` + Object.keys(n).map((k) => (save.ends.includes(k) ? `<b>${n[k]}</b>` : '？？？')).join('、') : ''; $('bNew').className = save.ch ? '' : 'main'; $('bCont').className = 'main';
}

/* ───── 操作 ───── */
let isTouch = matchMedia('(pointer:coarse)').matches, drag = null;
const locked = () => document.pointerLockElement === R.canvas;
const unlock = () => { if (locked()) document.exitPointerLock(); };
const lock = () => { if (isTouch || locked()) return; try { R.canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* 使えないときはドラッグで視点を動かす */ } };
function play() { G.state = 'play'; document.body.classList.remove('sheet'); $('touch').hidden = !isTouch; $('bPause').hidden = false; document.body.classList.toggle('touch', isTouch); lock(); }
const HOW = [['移動', 'WASD / 左のスティック'], ['視点', 'マウス / 画面をなぞる'], ['調べる', 'E・クリック / 調べる（長押しもあり）'], ['翻訳カメラ', 'F・右クリック / 翻訳カメラ。文字に向けて少し待つ'], ['目を閉じる', 'Space 長押し / 目を閉じる'], ['カード', 'Q / カード（六章から）'], ['席を立つ', '移動の操作']];
$('how').innerHTML = HOW.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
let from = 'title';
function pause() { if (G.state !== 'play') return; from = 'play'; G.state = 'pause'; document.body.classList.add('sheet'); $('pause').hidden = false; $('bRetry').hidden = $('bTitle').hidden = false; unlock(); A.suspend(); for (const k in keys) keys[k] = false; G.eyes = false; }
$('bPause').onclick = pause;
$('bHow').onclick = () => { from = 'title'; $('pause').hidden = false; $('bRetry').hidden = $('bTitle').hidden = true; };
$('bBack').onclick = () => { $('pause').hidden = true; A.resume(); if (from === 'play') play(); };
$('bRetry').onclick = () => { $('pause').hidden = true; A.resume(); startCh(G.ch - 1); }; $('bTitle').onclick = () => { A.resume(); G.run++; toTitle(); };
$('sSens').value = save.sens; $('sVol').value = save.vol; $('sFlash').checked = save.soft; A.setVolume(+save.vol);
$('sSens').oninput = (e) => { save.sens = +e.target.value; store(); }; $('sVol').oninput = (e) => { save.vol = +e.target.value; A.setVolume(save.vol); store(); }; $('sMark').checked = save.mark; $('sMark').onchange = (e) => { save.mark = e.target.checked; store(); };
$('sRetro').checked = RETRO; $('sRetro').onchange = (e) => { save.retro = e.target.checked; store(); location.reload(); };
$('sFlash').onchange = (e) => { save.soft = e.target.checked; store(); };
$('bNew').onclick = () => { A.start(); A.powerDown(); A.boom(0.6); save.notes = []; save.keep = []; G.playIntro = true; startCh(0); }; $('bCont').onclick = () => { A.start(); startCh(save.ch); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); A.suspend(); } else if (G.state !== 'pause') A.resume(); });
R.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); pause(); A.suspend(); window.__fail?.('画面の描画が止まりました。', '読み込み直すと、この章の始めから続けられます。'); });
addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
let wasLocked = false; document.addEventListener('pointerlockchange', () => { if (!locked() && wasLocked && G.state === 'play') pause(); wasLocked = locked(); lockAt = performance.now(); });
const look = (dx, dy, k) => { if (G.state !== 'play') return; P.yaw -= dx * k * save.sens; P.pitch = clamp(P.pitch - dy * k * save.sens, -1.25, 1.2); };
let lockAt = 0; addEventListener('mousemove', (e) => { if (locked() && performance.now() - lockAt > 80 && Math.abs(e.movementX) < 300 && Math.abs(e.movementY) < 300) look(clamp(e.movementX, -150, 150), clamp(e.movementY, -150, 150), 0.0021); });
R.canvas.addEventListener('pointerdown', (e) => {
  if (G.state !== 'play') return; if (e.pointerType === 'touch' && !isTouch) { isTouch = true; play(); }
  if (G.inIntro) { keys.act = true; return; }
  if (e.button === 2) { togglePhone(); return; } if (locked()) { keys.act = true; return; }
  if (!isTouch) lock(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, m: 0 }; R.canvas.setPointerCapture(e.pointerId);
});
R.canvas.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id || locked()) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; look(-dx, -dy, isTouch ? -0.0052 : -0.0036); });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { keys.act = false; if (drag?.id === e.pointerId) drag = null; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('pointerdown', () => { if (G.state === 'title') A.start(); }, true); addEventListener('keydown', (e) => { if (G.state === 'title') { A.start(); if (e.code === 'Enter' && document.activeElement === document.body && !$('bNew').disabled && $('pause').hidden) (save.ch ? $('bCont') : $('bNew')).click(); } });
const togglePhone = () => { if (G.state === 'play' && G.lid < 0.5) { G.phoneUp = !G.phoneUp; A.click(); } }, toggleCard = () => { if (G.hasCard) { G.card = !G.card; A.paper(); } };
addEventListener('keydown', (e) => { if (G.state === 'note') { if (!e.repeat && ['KeyE', 'Escape'].includes(e.code)) $('bNote').click(); return; } if (G.state !== 'play') return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); if (e.repeat) return; keys[e.code] = true; if (e.code === 'KeyE') keys.act = true; if (e.code === 'KeyF') togglePhone(); if (e.code === 'KeyQ') toggleCard(); if (e.code === 'Escape' || e.code === 'KeyP') pause(); });
addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'KeyE') keys.act = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
{ const hold = (id, k) => { const b = $(id); b.addEventListener('pointerdown', (e) => { e.preventDefault(); keys[k] = true; b.setPointerCapture(e.pointerId); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => (keys[k] = false)); }; hold('tAct', 'act'); hold('tEye', 'Space'); $('tPhone').addEventListener('pointerdown', togglePhone); $('tCard').addEventListener('pointerdown', toggleCard);
  const s = $('stick'); s.style.pointerEvents = 'auto'; const mv = (e) => { const r = s.getBoundingClientRect(); let x = (e.clientX - r.left - 56) / 44, y = (e.clientY - r.top - 56) / 44; const l = Math.max(1, Math.hypot(x, y)); stick.x = x / l; stick.y = y / l; s.firstElementChild.style.transform = `translate(${stick.x * 36}px,${stick.y * 36}px)`; };
  s.addEventListener('pointerdown', (e) => { s.setPointerCapture(e.pointerId); mv(e); }); s.addEventListener('pointermove', (e) => s.hasPointerCapture(e.pointerId) && mv(e)); for (const n of ['pointerup', 'pointercancel']) s.addEventListener(n, () => { stick.x = stick.y = 0; s.firstElementChild.style.transform = ''; }); }

/* ───── 毎フレーム ───── */
const RECTS = [[-0.17, 0.17, -5.0, 4.15], [-0.17, 0.98, -4.95, -3.72], [-0.17, 0.98, -0.95, 1.15]], inside = (x, z) => (G.rects || RECTS).some(([a, b, c, d]) => x >= a && x <= b && z >= c && z <= d);
let hold = 0, holdO = null, actWas = false, scanO = null, scanT = 0, heartT = 0, sitMove = 0;
const E = new THREE.Euler();
function control(dt) {
  let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x, mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + stick.y; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
  if (G.seat) { sitMove = l > 0.4 ? sitMove + dt : 0; if (sitMove > 0.18) { sitMove = 0; stand(); } }
  else if (l > 0.05 && G.lid < 0.6) { const v = 1.75 * dt, c = Math.cos(P.yaw), s = Math.sin(P.yaw), nx = P.x + (mx * c + mz * s) * v, nz = P.z + (mz * c - mx * s) * v; const ox = P.x, oz = P.z, block = mina.visible && mina.layers && G.chase && nz > mina.position.z - 0.5; if (G.rects) { if (inside(nx, P.z)) P.x = nx; if (inside(P.x, nz)) P.z = nz; } else { if (inside(nx, P.z)) P.x = nx; else if (Math.abs(nx) < Math.abs(P.x)) P.x = nx; if (inside(P.x, nz) && !block) P.z = nz; else if (Math.abs(P.x) > 0.17 && Math.abs(nz - P.z) > 0.004) { P.x -= Math.sign(P.x) * v * 0.8; } } P.step += Math.hypot(P.x - ox, P.z - oz); if (P.step > 0.68) { P.step = 0; A.step(null, false, 0.13); } }
  G.eyes = !!keys.Space; if (G.eyes) G.phoneUp = false;
  G.lid += clamp((G.eyes ? 1 : 0) - G.lid, -dt * 4, dt * 5);
}
function place3(dt) {
  const s = G.seat, tx = s ? s.x : P.x, tz = s ? s.z - 0.04 : P.z, ty = s ? 1.17 : 1.6, k = 1 - Math.exp(-dt * 9), v = world.speed / 9;
  if (G.cine) { G.cine(dt); cam.updateMatrixWorld(); eye.copy(cam.position); cam.getWorldDirection(dir); world.rainZ = cam.position.z; return; } world.rainZ = 0;
  if (G.state === 'title') { const n = cam.aspect < 1, s = Math.sin(G.t * 0.11), t = Math.sin(G.t * 0.17); cam.position.set((n ? 3.9 : 4.35) + s * 0.12, 0.62 + t * 0.05, (n ? -13.4 : -11.3) + Math.min(1, G.t * 0.01) * 0.6); cam.lookAt(n ? 1.0 : 1.9 + s * 0.05, n ? 1.7 : 1.32, -4.6); world.rainZ = -8; }
  else { G.px = (G.px ?? tx) + (tx - (G.px ?? tx)) * k; G.pz = (G.pz ?? tz) + (tz - (G.pz ?? tz)) * k; P.eye += (ty - P.eye) * k; const bob = Math.sin(P.step * 9.2) * 0.012, j = Math.sin(G.t * 21) * Math.sin(G.t * 3.7) * 0.0035 * v, sh = G.shake * 0.05; cam.position.set(G.px + rnd(-sh, sh), P.eye + bob + j + rnd(-sh, sh), G.pz + rnd(-sh, sh)); cam.rotation.set(P.pitch + j * 0.4, P.yaw, Math.sin(G.t * 0.9) * 0.006 * v + rnd(-sh, sh) * 0.6); }
  { const bf = R.baseFov() - fx.dread.value * 7 - (G.canPress && !G.phoneUp && angle(LEDP) < 0.24 ? 30 : 0); if (Math.abs(cam.fov - bf) > 0.02) { cam.fov += (bf - cam.fov) * Math.min(1, dt * (G.canPress ? 5 : 1.5)); cam.updateProjectionMatrix(); } cam.position.y += Math.sin(G.t * (1.3 + fx.dread.value * 1.6)) * (0.003 + fx.dread.value * 0.004); }
  cam.updateMatrixWorld(); eye.copy(cam.position); cam.getWorldDirection(dir); G.shake = Math.max(0, G.shake - dt * (G.state === 'dead' ? 0.3 : 0.9));
}
const IDLE = { read: 'まずあの文字を訳さないと。', sit: '座ったほうがよさそう。', hold: '扉を閉めないと。', count: 'スマホで一人ずつ見てみよう。', back: 'いちばん後ろの席を写してみよう。', walk: '目印のところへ行ってみよう。', look: '窓の外を見てみよう。', exit: '降りないと。' };
function interact(dt) {
  if (G.need && IDLE[G.need] && !G.cine && !$('sub').textContent && G.t - G.goalT > 28) { G.goalT = G.t; sub(IDLE[G.need], 3); }
  if (G.cine) { $('prompt').hidden = true; $('dot').className = ''; $('keys').hidden = !G.inIntro || G.t < 2; if (G.inIntro) { const t = isTouch ? '画面をタップで飛ばす' : '<kbd>E</kbd>飛ばす'; if ($('keys').dataset.h !== t) { $('keys').dataset.h = t; $('keys').innerHTML = t; } } if (G.inIntro && G.t - (G.introT ?? G.t) > 0.5 && keys.act) G.skip = true; G.introT ??= G.t; return; } G.introT = undefined;
  let best = null, ba = 8; if (!G.phoneUp && G.lid < 0.4) for (const o of acts) { if (o.on && !o.on()) continue; const a = aim(o.pos, o.r, o.max + (G.seat ? 0.2 : 0)); if (a < ba) { ba = a; best = o; } }
  $('dot').className = best ? 'on' : ''; const pr = $('prompt'); pr.hidden = !best; if (best) { const t = (isTouch ? '' : 'E  ') + best.label; if (pr.textContent !== t) pr.textContent = t; }
  if (best && best.hold) { if (keys.act) { if (holdO !== best) { holdO = best; hold = 0; A.click(); } hold += dt; if (hold >= best.hold) { hold = 0; holdO = null; best.fn(); } } else { hold = Math.max(0, hold - dt * 2); holdO = null; } } else { hold = 0; if (best && keys.act && !actWas) { A.click(); best.fn(); } } actWas = !!keys.act;
  $('ring').style.opacity = hold > 0 ? 1 : 0; if (hold > 0 && best?.hold) $('ring').style.background = `conic-gradient(#fff ${(hold / best.hold) * 360}deg,#fff3 0)`;
}
function phoneStep(dt) {
  if (G.cine) { G.phoneUp = false; G.phoneK = 0; }
  G.phoneK += clamp((G.phoneUp ? 1 : 0) - G.phoneK, -dt * 4, dt * 4); const e = W.smooth(0, 1, G.phoneK); phone.visible = G.phoneK > 0.01; const nar = cam.aspect < 0.8;
  if (!G.phoneUp) transT = Math.min(transT, G.t); const reading = G.phoneUp && G.t < transT; phoneZ += ((reading ? 1 : 0) - phoneZ) * Math.min(1, dt * 7); // 読むあいだは手前に寄せる
  phone.position.set((1 - e) * 0.08, -0.24 + e * (nar ? 0.246 : isTouch ? 0.246 : 0.241) - e * phoneZ * (nar ? 0.001 : isTouch ? 0.006 : 0.003), nar ? -0.24 + phoneZ * 0.035 : (isTouch ? -0.245 : -0.24) + phoneZ * 0.052); phone.rotation.set(-0.9 * (1 - e), 0, 0.25 * (1 - e)); { const k = cam.aspect > 2.2 ? 2.2 / cam.aspect : 1; phone.scale.setScalar(k); phone.position.x *= k; phone.position.y *= k; } document.body.classList.toggle('phone', G.phoneK > 0.4);
  if (!phone.visible) { G.transV = ''; return; } G.bat = Math.max(2, G.bat - dt * 0.11);
  let best = null, ba = 8; if (e > 0.95) for (const o of reads) if (o.text()) { const a = aim(o.pos, o.r, o.max); if (a < ba) { ba = a; best = o; } }
  let st = 0; if (best) { const done = G.read[best.id] === best.ver(); let show = false; if (scanO !== best) { scanO = best; scanT = 0; show = done; } if (!done) { scanT += dt; st = 1; if (Math.floor(scanT * 8) !== Math.floor((scanT - dt) * 8)) A.scan(); if (scanT > 1.25) { G.read[best.id] = best.ver(); A.scanned(); show = true; } } if (G.read[best.id] === best.ver()) { st = 2; G.transV = best.text(); if (show) { transT = G.t + 1.8 + best.text().length * 0.075; subT = Math.min(subT, G.t); $('sub').textContent = ''; } } } else { scanO = null; scanT = 0; }
  if (st !== 2 && reading && G.transV) st = 2; R.phoneUI(G.bat, st, clamp(scanT / 1.25, 0, 1), st === 2 ? G.transV : '', G.need === 'count' ? '写らない人を探す' : G.need === 'back' ? 'いちばん後ろの席を写す' : '文字にカメラを向ける');
}
const dn = V(0, 0, 0);
function actors(dt) {
  move(dt);
  for (const k in cast) { const p = cast[k], h = p.userData.head; if (!p.visible) continue; if (G.headsOnMe && k !== 'driver') lookAtMe(p, G.headsOnMe * 1.6, dt); else if (G.turned && k !== 'driver' && angle(headPos(p)) > 0.75) lookAtMe(p, 4, dt); else if (G.turned && k !== 'driver') { h.rotation.y *= 1 - dt * 0.35; } else if (k !== 'driver') { h.rotation.x += (0.35 + Math.sin(G.t * 0.7 + p.userData.nod) * 0.05 - h.rotation.x) * dt; h.rotation.y += (0 - h.rotation.y) * dt; } }
  if (G.chase || G.pity) W.mirrorLook(mina.position.z - P.z > 3.6 ? 2 : mina.position.z - P.z > 2.4 ? 3 : 4);
  if (G.watch) W.clearFront(G.watch.parent.position.z); if (G.watch && G.turn) lookAtMe(G.watch, 6, dt);
  for (const p of world.props) for (const q of p.userData.people || []) if (q.userData.face) lookAtMe(q, 3, dt);
  let staring = false;
  if (G.gazeRule) { const see = (p, m) => { const h = headPos(p); if (h.distanceTo(eye) < 13 && h.x > 1.3 && h.z > eye.z - 12 && angle(h) < m && G.lid < 0.5) staring = true; }; for (const p of W.crowdVisible()) { lookAtMe(p, 9, dt); see(p, 0.075); }
    if (runner.visible) { runner.position.z += world.speed * dt; if (runner.position.z > eye.z + 7) { runner.userData.n = (runner.userData.n || 0) + 1; runner.position.set([3.9, 3.9, 2.35, 2.1, 1.95][Math.min(4, runner.userData.n)], runner.userData.n > 1 ? -0.6 : -0.46, W.lampU.lPh.value - 12 * Math.round((W.lampU.lPh.value - eye.z + 22) / 12) + 1.8); } runner.rotation.y = Math.atan2(eye.x - runner.position.x, eye.z - runner.position.z); lookAtMe(runner, 12, dt); see(runner, 0.2); }
    G.gaze = clamp(G.gaze + (staring ? dt : -dt * 0.45), 0, 9); if (staring && G.gaze > 0.8 && Math.floor(G.gaze * 2) !== Math.floor((G.gaze - dt) * 2)) A.speak('mitsuketa', { whisper: true, g: 0.3 + G.gaze * 0.3, rate: 0.09, pos: [1, 0, -0.4] }); if (G.gaze > 2.7) kill('窓の外の人に見つかった', '路線図は窓より上にある。窓の外の人の顔を見続けない。'); }
  { const a = Math.sin(G.t * 0.7) * 0.1 + Math.sin(G.t * 1.9) * 0.035; cast.driver.userData.steer = W.wheel.userData.spin.rotation.z = a * Math.min(1, world.speed / 4); }
  if (G.ghostOn) { ghost.position.set(2.5, 0, eye.z + (G.seat && G.seat.x > 0 ? -0.75 : -0.6)); ghost.rotation.y = -Math.PI / 2; if (eye.x < 0) ghost.position.x = -2.5, ghost.rotation.y = Math.PI / 2; lookAtMe(ghost, 5, dt); }
  if (mina.visible && G.state === 'play') { if (G.chase) { mina.rotation.y = Math.PI; lookAtMe(mina, 8, dt); dn.set(mina.position.x, 1.5, mina.position.z); const seen = angle(dn) < 0.62 && G.lid < 0.5 && G.flick > 0.2; mina.userData.twitch = clamp(1.3 - (mina.position.z - eye.z) * 0.3, 0, 1); if (!seen) { const s = 0.62 * dt * (world.speed < 0.5 ? 0.75 : 1) * (G.pity ? 0 : G.fast || 1); mina.position.z -= s; stride(mina, s, 'stalk'); mina.userData.w = (mina.userData.w || 0) + s; if (mina.userData.w > 0.42) { mina.userData.w = 0; A.step(rel(mina.position), true, 0.75); } } const d = mina.position.z - eye.z; G.dread = clamp(1.05 - d * 0.14, 0.25, 1); mina.userData.head.rotation.z = clamp((3.2 - d) * 0.22, 0, 0.5); if (d < 2.4 && G.t > (G.brT ?? 0)) { G.brT = G.t + 4.2; A.breath(rel(headPos(mina)), 0.5); } if (d < 0.62) kill('席が空いていた', '後ろに立っている人は見ている間は動かない。'); } }
  if (colossus.visible) { const h = colossus.userData.t.userData.head; if (colossus.userData.stare) lookAtMe(colossus.userData.t, 2.5, dt); else h.rotation.set(0.25, 0, 0.1); }
  // 霧に光をにじませる光源
  const vp = R.vl.pos, vc = R.vl.col, L = G.lv ?? 1, S = (i, x, y, z, r, g, b, k) => { vp[i].set(x, y, z); vc[i].set(r * k, g * k, b * k); }, haze = G.ext ? 0.3 : G.state === 'title' ? 0.55 : 0.5 + G.dread * 0.05;
  for (let i = 0; i < 3; i++) S(i, 0, 2.15, -3.2 + i * 3.3, 0.0085, 0.0088, 0.0078, L * haze); S(3, -0.7, 1.1, -5.1, 0.004, 0.003, 0.0015, L); S(4, 0, 1.4, 5.0, 0.03, 0.003, 0.004, 1 - L);
  const sl = W.lights.street; S(5, sl.position.x * 0.62, 2.6, sl.position.z, 0.019, 0.014, 0.0085, G.ext ? 0 : sl.intensity / 46);
  if (G.ext && G.state !== 'end') { sl.position.set(5.4, 4.6, G.state === 'title' ? -7.5 : eye.z + 1); sl.target.position.set(0, 0.6, -4); sl.intensity = 34; sl.angle = 1.2; }
  if (G.ext) S(6, 0, 0.2, -6.4, 0.4, 0.37, 0.29, G.state === 'title' ? 0.1 : clamp((eye.z + 6.4) ** 2 / 500 + 0.07, 0.07, 0.9)); else S(6, 0, -50, 0, 0, 0, 0, 0);
  { const h = fx.her.value, o = scare.visible ? null : mina.visible && mina.layers ? mina : ghost.visible ? ghost : null; let k = 0; if (o && G.state !== 'title' && !(o === mina && o.children[0]?.layers.mask === 4 && G.phoneK < 0.5)) { const p = headPos(o).project(cam); if (p.z < 1) { h.x = p.x / 2 + 0.5; h.y = p.y / 2 + 0.42; k = clamp(1.25 - headPos(o).distanceTo(eye) * 0.16, 0, 1) * (0.7 + 0.3 * Math.sin(G.t * 2.3)); } } h.z += (k - h.z) * Math.min(1, dt * 3); h.w = cam.aspect; }
  const fl = W.lights.face; if (scare.visible) { fl.position.copy(cam.localToWorld(V(0.16, -0.2, -0.02))); fl.intensity = 1.3; } else if (mina.visible) { mina.localToWorld(fl.position.set(0.12, 1.66, 0.55)); fl.intensity = G.state === 'title' ? 0.45 : 0.42; } else if (ghost.visible) { ghost.localToWorld(fl.position.set(0.12, 1.66, 0.55)); fl.intensity = 0.5; } else fl.intensity = 0;
  R.plane.y = G.ext ? -0.62 : 0;
  R.Q.near = G.state === 'dead';
  if (world.fill === 2) { sl.position.set(4.0, 1.9, -2.6); sl.target.position.set(3.1, 0, -2.6); sl.intensity = 26; sl.angle = 1.25; world.streetHold = true; sl.shadow.intensity = 0; S(5, 3.7, 1.8, -2.6, 0.06, 0.07, 0.1, 1); }
  else if (world.fill === 3) { sl.position.set(1.5, 2.7, -3.5); sl.target.position.set(3.3, 0.7, -4.75); sl.intensity = 24; sl.color.set(0xffe2bd); sl.angle = 0.9; world.streetHold = true; sl.shadow.intensity = 0; S(5, 3.6, 2, -4.6, 0.02, 0.018, 0.014, 1); }
  else if (world.fill) { sl.position.set(1.5, 0.9, colossus.position.z - 2.4); sl.target.position.set(4, 1.9, colossus.position.z); sl.intensity = 8; sl.color.set(0xb8c6e8); sl.angle = 1.3; world.streetHold = true; sl.shadow.intensity = 0; S(5, 0, -50, 0, 0, 0, 0, 0); } else if (!G.ext) { world.streetHold = false; sl.color.set(0xffcf9c); sl.angle = 1.05; sl.shadow.intensity = 1; sl.position.x = 4.2; sl.position.y = 4.3; sl.target.position.set(-0.6, 0.6, sl.target.position.z); }
  // 題字の画面: 雨の停留所で、誰も乗っていないバスが待っている
  if (G.state === 'title') { G.tt -= dt; G.flick = G.tt < 0.5 ? (save.soft ? 0.5 : Math.sin(G.tt * 61) > 0.2 || G.tt < 0.2 ? 0.03 : 0.7) : 1; if (G.tt < 0) { G.tt = rnd(6, 13); G.ts++; A.buzz(); if (G.ts % 3 === 2) { doors.front.target = 0; A.hiss([2, 0, -2]); } else if (!doors.front.target) { doors.front.target = 1; A.hiss([2, 0, -2]); } }
    $('logo').style.setProperty('--lv', (0.25 + 0.75 * (G.lv ?? 1)).toFixed(2));
  }
}
export function tick(dt) {
  if (G.state === 'pause' || G.state === 'note') return; G.t += dt; fx.time.value = G.t;
  W.updateWorld(G.state === 'end' ? dt * 0.4 : dt, G.t); if (G.state === 'play' && !G.cine) control(dt); place3(dt);
  if (G.state === 'play') { interact(dt); phoneStep(dt); } else phone.visible = false; actors(dt); pump();
  if (G.state === 'dead') { const u = G.t - G.deadT; const s = Math.min(1, u * 7); { const h = scare.userData.h; animate(h, dt, G.t, 0); h.position.set(0, 0, 0); h.updateMatrixWorld(true); const q = scare.worldToLocal(h.userData.head.getWorldPosition(V())); h.position.set(-q.x, -q.y - 0.08, -q.z); h.userData.head.rotation.set(-0.12 + Math.sin(u * 29) * 0.05, Math.sin(u * 37) * 0.06, Math.sin(u * 23) * 0.14); } scare.position.set(Math.sin(u * 47) * 0.012, Math.sin(u * 39) * 0.012, -1.25 + s * 0.8); scare.rotation.z = Math.sin(u * 31) * 0.06; if (u > 1.25) { fx.fade.value = 1; scare.visible = false; if (G.after) { const f = G.after; G.after = null; f(); } } }
  if (G.t > subT && $('sub').textContent) $('sub').textContent = ''; const lv = clamp(G.light * G.flick, 0, 1); G.lv = (G.lv ?? 1) + (lv - (G.lv ?? 1)) * Math.min(1, dt * 26); W.setLight(G.lv); W.storm.soft = save.soft; if (W.storm.f) W.lights.hemi.intensity += W.storm.f * 1.6; if (W.storm.far && G.state !== 'title' && !G.room) { W.storm.far -= dt; if (W.storm.far <= 0) { W.storm.far = 0; A.boom(0.16); } } if (G.room) { H.light(W.lights, eye, G.lv); for (let i = 0; i < 7; i++) R.vl.col[i].set(0, 0, 0); R.vl.pos[0].copy(W.lights.amber.position); R.vl.col[0].set(0.006, 0.004, 0.002).multiplyScalar(G.lv); }
  fx.dread.value += (G.dread + G.gaze * 0.25 - fx.dread.value) * Math.min(1, dt * 2); fx.lid.value = G.lid; if (G.fadeTo !== undefined && G.state !== 'dead') fx.fade.value += clamp(G.fadeTo - fx.fade.value, -dt * 0.7, dt * 0.8);
  if (G.state === 'end') { fx.fade.value = 1; }
  guide(); document.body.classList.toggle('carded', G.card && G.state === 'play');
  $('card').hidden = !(G.card && G.state === 'play'); $('tCard').hidden = !G.hasCard; heartT -= dt; if (G.state === 'play' && fx.dread.value > 0.45 && heartT < 0) { heartT = 1.25 - fx.dread.value * 0.6; A.heart(0.25 + fx.dread.value * 0.4); }
  A.ambience(dt, { speed: world.speed, dread: G.state === 'title' ? 0.1 : fx.dread.value, inside: !G.ext && !G.room, rain: !['deep', 'dawn', 'void'].includes(world.mode), calm: G.state === 'title' || G.ext });
  if (Math.floor(world.dist / 47) !== G.puddle) { G.puddle = Math.floor(world.dist / 47); if (world.mode !== 'dawn') A.splash(G.puddle % 3 ? 1 : -1); }
  if (world.remaining !== null && world.remaining < 14 && !G.braked) { G.braked = true; A.brakes(); } if (world.remaining === null) G.braked = false;
  haunt(dt);
  A.update(world.speed, G.state === 'end' ? 0.1 : fx.dread.value, G.lv, G.lid > 0.5);
}
let last = 0, slow = 0, frames = 0;
function frame(t) { requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; if (window.__bus.stop) return; if (raw > 0 && raw < 0.5) { frames++; if (raw > 0.03) slow++; if (frames > 90) { if (slow > 45 && R.scale > 0.55 && !RETRO) { R.setScale(R.scale * 0.8); if (R.scale < 0.75 && R.Q.vol) R.lowQuality(); } frames = slow = 0; } } meter(raw); tick(clamp(raw, 0, 0.05)); if (!document.hidden) R.draw(scene); }
/* 動きが重い状態が続いたら、隅に小さく一度だけ知らせる。直し方は、開いた人にだけ見せる */
let lowN = 0, seenS = 0, told = false, fpsNow = 0;
function watch(f) {
  fpsNow = f; if (told || !['title', 'play'].includes(G.state) || !$('pause').hidden) { lowN = 0; return; }
  if (++seenS < 4) return; lowN = f < 25 ? lowN + 1 : 0; if (lowN < (G.state === 'title' ? 3 : 6)) return;
  told = true; $('slowP').hidden = $('slowQ').hidden = false; if (G.state === 'play' && !isTouch) { const t = $('slowM'); t.hidden = false; setTimeout(() => t.classList.add('on'), 30); setTimeout(() => t.classList.remove('on'), 9000); setTimeout(() => (t.hidden = true), 10500); }
}
$('slowP').onclick = $('slowQ').onclick = () => slowHelp(fpsNow);
function slowHelp(f) {
  const ua = navigator.userAgent, soft = soft3D.test(gpu), edge = /Edg\//.test(ua), fox = /Firefox\//.test(ua), chrome = !edge && /Chrome\//.test(ua), url = isTouch ? '' : edge ? 'edge://settings/system' : chrome ? 'chrome://settings/system' : '';
  const d = $('slow'), L = isTouch ? ['省電力モードを切る', 'ほかのアプリやタブを閉じる'] : url ? ['下のアドレスをコピーして、新しいタブのアドレス欄に貼る', '「グラフィック アクセラレーションが使用可能な場合は使用する」をオンにする', 'ブラウザを再起動する'] : fox ? ['設定の「一般」から「パフォーマンス」を開く', '「推奨のパフォーマンス設定を使用する」を外し、「ハードウェアアクセラレーション機能を使用する」をオンにする', 'ブラウザを再起動する'] : ['ブラウザの設定で「ハードウェア アクセラレーション」をオンにする', 'ブラウザを再起動する'];
  $('slowT').textContent = `いま約${f}fpsです。` + (isTouch ? '次のことを試すと、軽くなる場合があります。' : soft ? 'グラフィックボード（GPU）が使われていません。次の設定で軽くなります。' : '次の設定がオフだと重くなります。');
  $('slowL').innerHTML = L.map((t) => `<li>${t}</li>`).join(''); $('slowU').textContent = url; $('slowU').hidden = $('slowC').hidden = !url; $('slowC').textContent = 'アドレスをコピー';
  $('slowN').textContent = isTouch ? '' : (soft ? 'オンにしても直らないときは、グラフィックボードのドライバーを更新してください。' : 'オンになっているときは、ほかのタブやアプリを閉じ、ブラウザの省エネ機能を切ってみてください。');
  const close = () => { d.hidden = true; };
  $('slowC').onclick = async () => { try { await navigator.clipboard.writeText(url); $('slowC').textContent = 'コピーしました'; } catch { const r = document.createRange(); r.selectNodeContents($('slowU')); const q = getSelection(); q.removeAllRanges(); q.addRange(r); $('slowC').textContent = 'Ctrl+C でコピー'; } };
  $('slowB').onclick = close; d.hidden = false; $('slowB').focus();
}
/* 設定画面に、使っている描画装置と実際の速さを出す。重い時の原因がわかるように */
let mN = 0, mT = 0; const soft3D = /swiftshader|llvmpipe|software|basic render/i, gpu = (() => { try { const g = R.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); } catch { return ''; } })(), gpuName = gpu.replace(/^ANGLE \((.*)\)$/, '$1').replace(/\s*(Direct3D|\(0x|OpenGL|Metal|vs_|, D3D).*$/i, '').replace(/^[^,]+,\s*/, '').replace(/^ANGLE Metal Renderer: /, '');
function meter(raw) { if (raw <= 0 || raw > 2 || document.hidden) return; mN++; mT += raw; if (mT < 1) return; const f = Math.round(mN / mT); mN = mT = 0; watch(f); $('perf').textContent = soft3D.test(gpu) ? `動作 ${f} fps（グラフィックボード未使用）` : `動作 ${f} fps${gpuName ? `（${gpuName.slice(0, 60)}）` : ''}`; }
window.__bus = { dir, showTalk, message, mother, runner, keepMesh, fakeHotel, becomeStanding, ending, me, H, HAUNT, go, G, P, W, R, keys, tick, startCh, toTitle, mina, cast, until, save, acts, stand, sit, eye };
W.lights.street.castShadow = !isTouch; R.resize(); W.makeEnv(R.renderer); toTitle();
{ const [r, m, x] = W.batchPlan(); shade(scene, W.bus); gather(scene, r, m, x); window.__cmp = compact([W.bus, ...W.chunks.map((c) => c.g), ...W.traffic], [...W.carGeos, W.vanGeo]); } // 描画命令をまとめる
// 初めて出る物の準備で画面が止まらないよう、全部を一度だけ描いておく。失敗しても遊べるので先へ進む
try { const all = [colossus, scare, ghost, runner, minaReal, phone, me, H.set, ...Object.values(cast), ...W.crowdPool], was = all.map((o) => [o, o.visible, o.frustumCulled]), cull = []; scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; cull.push(o); } }); for (const o of all) o.visible = true; tick(0.001); for (const o of all) o.visible = true; { let n = 0; const b = $('bNew'), t = setInterval(() => (b.textContent = '準備中' + '…'.repeat(1 + (n++ % 3))), 450); b.textContent = '準備中…'; const t0 = performance.now(); try { await Promise.race([R.warm(scene), new Promise((r) => setTimeout(r, 60000))]); } finally { clearInterval(t); } window.__warm = performance.now() - t0; } { const l = W.lights.street, i = l.intensity; l.intensity = 1; R.draw(scene); l.intensity = i; } R.draw(scene); for (const o of cull) o.frustumCulled = true; for (const [o, v] of was) o.visible = v; phone.visible = scare.visible = false; } catch (e) { console.warn(e); }
$('bNew').textContent = 'はじめる'; $('bNew').disabled = false; window.__ready = true; requestAnimationFrame(frame); 
