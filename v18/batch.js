import { THREE } from './world.js';
// 同じ材質の部品を、一回の命令でまとめて描く。元の部品は位置や表示の台帳としてそのまま使い、
// 描く瞬間だけこちらが引き受ける。引き受けられない状態（裏返し、知らない形、材質替え）の時は元の部品が自分で描く
const batches = []; let frame = 0;
const DROP = 0;
/* 形の持ち方をそろえ、全く同じ頂点はひとつにまとめる（見た目は一切変わらない） */
function norm(g, names) {
  const n = g.attributes.position.count, src = names.map(([k, s]) => { const a = g.attributes[k], o = new Float32Array(n * s); if (!a) { if (k === 'color') o.fill(1); return o; } for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) o[i * s + c] = a.getComponent(i, c); return o; });
  const w = names.reduce((q, [, s]) => q + s, 0), all = new Float32Array(n * w), bits = new Int32Array(all.buffer);
  for (let i = 0; i < n; i++) { let p = i * w; names.forEach(([, s], j) => { for (let c = 0; c < s; c++) all[p++] = src[j][i * s + c] + 0; }); }
  let cap = 1; while (cap < n * 2) cap <<= 1; const table = new Int32Array(cap).fill(-1), map = new Uint32Array(n), keep = []; 
  for (let i = 0; i < n; i++) { let h = 17; for (let c = 0; c < w; c++) h = Math.imul(h ^ bits[i * w + c], 0x9e3779b1) ^ (h >>> 15); h &= cap - 1;
    for (;;) { const j = table[h]; if (j < 0) { table[h] = keep.length; map[i] = keep.length; keep.push(i); break; } const b = keep[j]; let c = 0; while (c < w && bits[i * w + c] === bits[b * w + c]) c++; if (c === w) { map[i] = j; break; } h = (h + 1) & (cap - 1); } }
  const out = new THREE.BufferGeometry(); names.forEach(([k, s], j) => { const o = new Float32Array(keep.length * s); for (let i = 0; i < keep.length; i++) for (let c = 0; c < s; c++) o[i * s + c] = src[j][keep[i] * s + c]; out.setAttribute(k, new THREE.BufferAttribute(o, s)); });
  const m = g.index ? g.index.count : n, r = g.drawRange, a = r.start, b = Math.min(m, r.start + r.count), ix = new Uint32Array(b - a); for (let i = a; i < b; i++) ix[i - a] = map[g.index ? g.index.getX(i) : i]; out.setIndex(new THREE.BufferAttribute(ix, 1)); return out;
}
/* 三角形ごとにばらばらの頂点を、全く同じものどうし一つにする。形も色もそのまま */
export function compact(roots, geos = [], min = 1500) {
  const done = new Set(); let a = 0, b = 0;
  for (const root of [...roots, ...geos.map((g) => ({ traverse: (f) => f({ geometry: g, isMesh: true }) }))]) root.traverse((o) => { const g = o.geometry; if (!g || done.has(g) || o.isSkinnedMesh || o.isInstancedMesh || g.isInstancedBufferGeometry || g.index || !o.isMesh || !g.attributes.position || g.attributes.position.count < min || Object.keys(g.morphAttributes).length || Object.values(g.attributes).some((q) => q.isInterleavedBufferAttribute || q.normalized || !(q.array instanceof Float32Array) || q.usage !== THREE.StaticDrawUsage || q.count !== g.attributes.position.count)) return;
    done.add(g); const names = Object.entries(g.attributes).map(([k, q]) => [k, q.itemSize]), dr = { ...g.drawRange }, q = norm(g, names); a += g.attributes.position.count; g.setIndex(q.index); for (const [k] of names) g.setAttribute(k, q.attributes[k]); g.setDrawRange(0, Infinity); if (dr.start || dr.count !== Infinity) throw new Error('drawRange'); b += g.attributes.position.count; });
  return [a, b];
}
/* roots の下から、mats の材質を使う動かない形の部品を集める。extra はあとで差し替わる形 */
export function gather(scene, roots, mats, extra) {
  const set = new Set(mats), G = new Map();
  for (const root of roots) root.traverse((o) => { if (o.constructor !== THREE.Mesh || !set.has(o.material) || o.renderOrder || o.material.transparent || o.children.length > 40 || !o.geometry.attributes.position) return;
    const k = [o.material.id, o.layers.mask, +o.castShadow, +o.receiveShadow].join(); if (!G.has(k)) G.set(k, []); G.get(k).push(o); });
  for (const list of G.values()) { const src = list[0].material; if (list.length < 3) continue;
    const names = [['position', 3], ['normal', 3]]; if (src.vertexColors) names.push(['color', 3]); if (src.map) names.push(['uv', 2]);
    const geos = new Set([...list.map((o) => o.geometry), ...(extra.get(src) || [])]), N = new Map(); let nv = 0, ni = 0;
    for (const g of geos) { if (!g || !g.attributes.position || !g.attributes.normal) continue; const q = norm(g, names); N.set(g, q); nv += q.attributes.position.count; ni += q.index.count; }
    const m = src.clone(); m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey; m.userData = src.userData;
    const b = new THREE.BatchedMesh(list.length, nv, ni, m), ids = new Map(); for (const [g, q] of N) ids.set(g, b.addGeometry(q));
    b.castShadow = list[0].castShadow; b.receiveShadow = list[0].receiveShadow; b.layers.mask = list[0].layers.mask; b.frustumCulled = false; b.matrixAutoUpdate = false;
    const any = ids.values().next().value, items = list.map((o) => { const i = b.addInstance(ids.get(o.geometry) ?? any); b.setVisibleAt(i, false); return { o, i, mask: o.layers.mask, geo: null, on: false }; });
    scene.add(b); batches.push({ b, src, m, ids, items }); }
  return batches;
}
/* 影だけを描くための束。本画面では何も描かない */
export function shade(scene, root) {
  const G = new Map(); root.traverse((o) => { const m = o.material; if (o.constructor !== THREE.Mesh || !o.castShadow || Array.isArray(m) || !m.visible || m.alphaTest > 0 || !(o.layers.mask & 3)) return; if (!G.has(m.side)) G.set(m.side, []); G.get(m.side).push(o); });
  for (const [side, list] of G) { const N = new Map(); let nv = 0, ni = 0; for (const o of list) if (!N.has(o.geometry)) { const q = norm(o.geometry, [['position', 3]]); N.set(o.geometry, q); nv += q.attributes.position.count; ni += q.index.count; }
    const m = new THREE.MeshBasicMaterial({ side }), b = new THREE.BatchedMesh(list.length, nv, ni, m), ids = new Map(); for (const [g, q] of N) ids.set(g, b.addGeometry(q));
    b.castShadow = true; b.frustumCulled = false; b.matrixAutoUpdate = false; b.sortObjects = false; const real = b.onBeforeRender; b.onBeforeRender = () => { b._multiDrawCount = 0; }; b.onBeforeShadow = (r, o, c, sc, g, dm) => real.call(b, r, null, sc, g, dm); b.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    const items = list.map((o) => { const i = b.addInstance(ids.get(o.geometry)); b.setVisibleAt(i, false); return { o, i, geo: null, on: false }; }); scene.add(b); batches.push({ b, m, ids, items, shadow: true }); }
  const skin = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); scene.traverse((o) => { if (o.isSkinnedMesh && o.castShadow && !(o.material.alphaTest > 0)) o.customDepthMaterial = skin; });
  for (const q of batches) if (!q.shadow) q.b.castShadow = false;
}
function shown(o) { if (!o) return true; if (o.__f === frame) return o.__v; o.__f = frame; return (o.__v = o.visible && shown(o.parent)); }
/* 毎フレーム、描く直前に一度。元の部品の今の状態を写し取る */
export function sync() {
  frame++; if (window.__plain) { for (const { b, items, shadow } of batches) { b.visible = false; for (const t of items) if (shadow) t.o.castShadow = true; else t.o.layers.mask = t.mask; } return; }
  for (const { b, src, ids, items, shadow } of batches) { const D = b._matricesTexture.image.data; let moved = false, live = false;
    for (const t of items) { const { o } = t, id = shadow || o.material === src ? ids.get(o.geometry) : undefined, e = o.matrixWorld.elements, vis = shown(o);
      let on = vis && id !== undefined; if (on && e[0] * (e[5] * e[10] - e[6] * e[9]) - e[4] * (e[1] * e[10] - e[2] * e[9]) + e[8] * (e[1] * e[6] - e[2] * e[5]) <= 0) on = false;
      if (shadow) o.castShadow = !on; else o.layers.mask = on ? DROP : t.mask; if (on !== t.on) { t.on = on; b.setVisibleAt(t.i, on); } if (!on) continue; live = true;
      if (t.geo !== id) { t.geo = id; b.setGeometryIdAt(t.i, id); }
      const p = t.i * 16; for (let c = 0; c < 16; c++) if (D[p + c] !== Math.fround(e[c])) { for (c = 0; c < 16; c++) D[p + c] = e[c]; moved = true; } }
    if (moved) b._matricesTexture.needsUpdate = true; b.visible = live; }
}
/* 見えない枝は位置の計算を飛ばす。次に見えた時に、枝ごと計算し直す */
export function place(o, force) {
  if (!o.visible) { o.__s = true; return; } if (o.__s) { o.__s = false; force = true; }
  if (o.matrixAutoUpdate) o.updateMatrix();
  if (o.matrixWorldNeedsUpdate || force) { if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix); o.matrixWorldNeedsUpdate = false; force = true; if (o.isCamera) o.matrixWorldInverse.copy(o.matrixWorld).invert(); }
  if (o.isSkinnedMesh) { if (o.bindMode === THREE.DetachedBindMode) o.bindMatrixInverse.copy(o.bindMatrix).invert(); else o.bindMatrixInverse.copy(o.matrixWorld).invert(); }
  const c = o.children; for (let i = 0, l = c.length; i < l; i++) place(c[i], force);
}
export const info = () => batches.map(({ b, src, items }) => [src.id, items.length, b._multiDrawCount, b.castShadow]);
