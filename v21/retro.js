import * as THREE from 'three';
// 2000年代はじめの家庭用ゲーム機ふうの描き方。人物の面を減らし、質感を鈍らせ、粗い画面に描く
export const RETRO = (() => { try { return (JSON.parse(localStorage.getItem('tsugi-tomarimasu')) || {}).retro !== false; } catch { return true; } })();
if (RETRO) {
  const C = THREE.ShaderChunk;
  C.map_fragment = '#ifdef STANDARD\n#define TB .7\n#else\n#define TB -.25\n#endif\n' + C.map_fragment.replace('texture2D( map, vMapUv )', 'texture2D( map, vMapUv, TB )'); // 光る表示の文字だけは、読めるように鈍らせない
  C.normal_fragment_maps = ''; // 細かな凹凸は持たない
  C.lights_physical_fragment = 'roughnessFactor=max(roughnessFactor,.58);metalnessFactor*=.35;\n' + C.lights_physical_fragment;
}
