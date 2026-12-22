import { RETRO } from './retro.js';
import { place, sync } from './batch.js';
import { lights, THREE, canvasTex, glyphs, mirrorU, viewEye, floorMesh, ground } from './world.js';
// 描画: 本画面 → にじみ → 仕上げ（色収差・粒子・まぶた）。スマホの画面は別のカメラで描く。
export const canvas = document.getElementById('view');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.debug.checkShaderErrors = false;
export const cam = new THREE.PerspectiveCamera(68, 1, 0.04, 160); cam.rotation.order = 'YXZ'; cam.layers.enable(1);
export const pcam = new THREE.PerspectiveCamera(34, 0.56, 0.1, 160); pcam.layers.enable(2);
const HF = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
const rt = new THREE.WebGLRenderTarget(4, 4, { ...HF, samples: RETRO ? 0 : 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }), b1 = new THREE.WebGLRenderTarget(4, 4, { ...HF, depthBuffer: false }), b2 = b1.clone(), c1 = b1.clone(), c2 = b1.clone(), v1 = b1.clone(), v2 = b1.clone(), d1 = b1.clone(), d2 = b1.clone();
renderer.shadowMap.enabled = true; renderer.shadowMap.type = RETRO ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
export const Q = { vol: !RETRO };
export const prt = new THREE.WebGLRenderTarget(RETRO ? 216 : 288, RETRO ? 384 : 512, { ...HF, samples: RETRO ? 0 : 2 });
export let scale = Math.min(window.devicePixelRatio || 1, matchMedia('(pointer:coarse)').matches ? 1 : 1.35);
export const setScale = (s) => { scale = s; resize(); };
export function resize() {
  const w = innerWidth || 1, h = innerHeight || 1, k = RETRO ? Math.min(1, 512 / Math.min(w, h)) : scale, W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
  renderer.setSize(W, H, false); rt.setSize(W, H); for (const q of hist) q.setSize(W, H); b1.setSize(W >> 2, H >> 2); b2.setSize(W >> 2, H >> 2); rrt.setSize(W >> 1, H >> 1); for (const q of [v1, v2]) q.setSize(W >> 1, H >> 1); for (const q of [d1, d2]) q.setSize(W >> 2, H >> 2); c1.setSize(W >> 4 || 1, H >> 4 || 1); c2.setSize(W >> 4 || 1, H >> 4 || 1);
  cam.aspect = w / h; cam.fov = baseFov(); cam.updateProjectionMatrix();
}
// 縦長は広めに、超横長は左右がゆがまないよう上下を狭める。比率が変わっても急に飛ばない
export function baseFov() { const a = cam.aspect; return a < 1.3 ? 68 + 14 * Math.min(1, Math.max(0, (1.3 - a) / 0.4)) : a > 2.2 ? Math.atan(Math.tan(34 * Math.PI / 180) * 2.2 / a) * 360 / Math.PI : 68; }
addEventListener('resize', resize);
const vs = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.Camera();
const mat = (u, fs) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: 'varying vec2 v;' + fs, depthTest: false, depthWrite: false });
const blur = mat({ t: { value: null }, d: { value: new THREE.Vector2() }, th: { value: 0 } }, `uniform sampler2D t;uniform vec2 d;uniform float th;
void main(){vec3 s=vec3(0.);float w=0.;for(int i=-5;i<=5;i++){float f=float(i),k=exp(-f*f*.09);vec3 c=min(texture2D(t,v+d*f).rgb,vec3(12.));if(th>0.)c*=smoothstep(th,th*2.4,max(c.r,max(c.g,c.b)));s+=c*k;w+=k;}gl_FragColor=vec4(s/w,1.);}`);
export const fx = { cut: { value: 0 }, time: { value: 0 }, dread: { value: 0 }, lid: { value: 0 }, fade: { value: 0 }, red: { value: 0 }, wake: { value: 0 }, her: { value: new THREE.Vector4(0.5, 0.5, 0, 1) } };
/* 半分の解像度で、環境遮蔽(a)と、霧ににじむ光(rgb)を求める */
export const vl = { n: 7, pos: Array.from({ length: 7 }, () => new THREE.Vector3(0, -50, 0)), col: Array.from({ length: 7 }, () => new THREE.Vector3()) };
const vol = mat({ z: { value: rt.depthTexture }, ip: { value: cam.projectionMatrixInverse }, cw: { value: cam.matrixWorld }, o: { value: new THREE.Vector3() }, lp: { value: vl.pos }, lc: { value: vl.col }, px: { value: new THREE.Vector2() }, time: fx.time, k: { value: 1 } }, `uniform sampler2D z;uniform mat4 ip,cw;uniform vec3 o,lp[7],lc[7];uniform vec2 px;uniform float time,k;
vec3 vp(vec2 u){vec4 p=ip*vec4(vec3(u,texture2D(z,u).r)*2.-1.,1.);return p.xyz/p.w;}
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=i.xy+i.z*vec2(37.,17.);vec2 g=e+vec2(37.,17.);
 return mix(mix(mix(h(e),h(e+vec2(1,0)),f.x),mix(h(e+vec2(0,1)),h(e+vec2(1,1)),f.x),f.y),mix(mix(h(g),h(g+vec2(1,0)),f.x),mix(h(g+vec2(0,1)),h(g+vec2(1,1)),f.x),f.y),f.z);}
void main(){vec3 p=vp(v);float D=length(p);vec3 a=vp(v+vec2(px.x,0.))-p,a2=p-vp(v-vec2(px.x,0.)),b=vp(v+vec2(0.,px.y))-p,b2=p-vp(v-vec2(0.,px.y));
 vec3 N=normalize(cross(abs(a.z)<abs(a2.z)?a:a2,abs(b.z)<abs(b2.z)?b:b2));
 float occ=0.,R=.42,ang=h(gl_FragCoord.xy)*6.28;vec2 sc=vec2(px.y>0.?px.x/px.y:1.,1.)*R*.62/max(.35,-p.z);
 for(int i=0;i<14;i++){float f=(float(i)+.5)/14.;float t=ang+float(i)*2.4;vec2 u=v+vec2(cos(t),sin(t))*sc*sqrt(f);vec3 q=vp(u)-p;float l=length(q)+1e-4;occ+=max(0.,dot(N,q/l)-.12)*smoothstep(R*1.6,R*.2,l);}
 float ao=clamp(1.-occ/14.*3.1,0.,1.);ao=mix(ao,1.,smoothstep(12.,30.,D));
 vec3 d=normalize(mat3(cw)*p),s=vec3(0.);D=min(D,40.);
 for(int i=0;i<7;i++){vec3 L=lp[i]-o;float bb=dot(L,d),hh=sqrt(max(dot(L,L)-bb*bb,.02))+.22;s+=lc[i]*(atan((D-bb)/hh)+atan(bb/hh))/hh;}
 float t=min(D,3.);float sm=n3((o+d*t*.35)*2.6+vec3(0.,-time*.12,time*.2))*.6+n3((o+d*t*.8)*4.1+vec3(time*.15,0.,time*.33))*.4;
 gl_FragColor=vec4(s*(.35+1.3*sm*sm)*k,ao);}`);
const vblur = mat({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'uniform sampler2D t;uniform vec2 d;void main(){vec4 s=vec4(0.);for(int i=-2;i<=2;i++)s+=texture2D(t,v+d*float(i));gl_FragColor=s/5.;}');
const fin = mat({ vo: { value: v1.texture }, df: { value: d1.texture }, z: { value: rt.depthTexture }, foc: { value: 0 }, sat: { value: 1 }, t: { value: rt.texture }, a: { value: b1.texture }, b: { value: c1.texture }, asp: { value: 1 }, ...fx }, `uniform sampler2D t,a,b,vo,df,z;uniform vec4 her;uniform float foc,sat,time,dread,lid,fade,red,asp,wake,cut;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 q=v-.5;float r2=dot(q,q);
 float wob=dread*.0007;vec2 u=v+vec2(sin(v.y*23.+time*3.)*wob,cos(v.x*19.+time*2.3)*wob)-q*r2*.05;vec2 hq=(v-her.xy)*vec2(her.w,1.);float hk=her.z*exp(-dot(hq,hq)*7.);u+=vec2(sin(v.y*61.+time*5.1)+.6*sin(v.y*143.-time*7.7),cos(v.x*47.-time*3.9))*hk*.0012;if(cut>0.){float b=floor(v.y*(9.+22.*h(vec2(floor(time*24.),2.)))),k=h(vec2(b,floor(time*24.)));u.x+=(k-.5)*cut*.5*step(.42,k);u.y+=step(.8,h(vec2(floor(time*24.),5.)))*cut*.08;}
 vec2 ca=q*(.0007+r2*.0032+dread*.004+hk*.006);
 vec3 c=vec3(texture2D(t,u+ca).r,texture2D(t,u).g,texture2D(t,u-ca).b);
 float dz=texture2D(z,u).r;dz=.04*160./(160.-dz*159.96);
 float coc=max(smoothstep(.75,.3,dz)*(1.-foc),smoothstep(9.,34.,dz)*.75+foc*.0);c=mix(c,texture2D(df,u).rgb,clamp(coc+smoothstep(.36,.62,r2)*.5,0.,1.));
 {vec2 px=1.2/vec2(textureSize(t,0));vec3 bl=(texture2D(t,u+vec2(px.x,0.)).rgb+texture2D(t,u-vec2(px.x,0.)).rgb+texture2D(t,u+vec2(0.,px.y)).rgb+texture2D(t,u-vec2(0.,px.y)).rgb)*.25;c+=clamp(c-bl,-.12,.12)*.45*(1.-coc);}
 vec4 vv=texture2D(vo,u);c*=mix(vec3(vv.a),vec3(1.),smoothstep(1.2,3.,max(c.r,max(c.g,c.b))))*mix(vec3(1.),vec3(.96,1.,1.04),1.-vv.a);c+=vv.rgb;
 vec2 an=vec2(.012,0.);vec3 fl=vec3(0.);for(int i=1;i<6;i++){float f=float(i);fl+=(texture2D(a,u+an*f*1.7).rgb+texture2D(a,u-an*f*1.7).rgb)/(f+1.);}
 c+=texture2D(a,u).rgb*.2+texture2D(b,u).rgb*.34;
 c*=1.28;c=mix(c,c*vec3(1.6,.3,.25),red);
 c=aces(c);float l=dot(c,vec3(.3,.59,.11));
 c=mix(vec3(l),c,(.86-dread*.22)*sat);
 c*=mix(vec3(.90,1.0,1.06),vec3(1.05,1.02,.93),smoothstep(.04,.6,l));c=mix(c,c*c*(3.-2.*c),.38);c+=vec3(.003,.006,.008)*(1.-l);
 c=pow(c,vec3(1./2.2));
 c+=(h(floor(gl_FragCoord.xy*.75)+fract(time)*31.)-.5)*(.02+dread*.03)*(1.-l*.55);
 c*=1.-smoothstep(.2,.95,r2*(1.4+dread*.9));
 float e=(1.-lid)*.78-q.x*q.x*.55*lid*2.;float m=smoothstep(e,e-.09,abs(q.y));if(lid<.01)m=1.;c*=m;c+=vec3(.022,.004,.004)*(1.-m)*(.7+.3*sin(time*1.3));
 gl_FragColor=vec4(c*(1.-fade),1.);}`);
/* レトロ画質の仕上げ: 横ににじむ信号、網点つきの16ビット色、走査線、ざらつき */
const hist = RETRO ? [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })) : [], copy = mat({ t: { value: null } }, 'uniform sampler2D t;void main(){gl_FragColor=vec4(texture2D(t,v).rgb,1.);}');
const old = mat({ pv: { value: null }, t: { value: rt.texture }, a: { value: b1.texture }, b: { value: c1.texture }, ...fx }, `uniform sampler2D t,a,b,pv;uniform vec4 her;uniform float time,dread,lid,fade,red,cut;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
float by(vec2 p){p=mod(floor(p),4.);vec2 q=mod(p,2.),r=floor(p/2.);return (4.*mod(2.*q.x+3.*q.y,4.)+mod(2.*r.x+3.*r.y,4.))/16.;}
void main(){vec2 q=v-.5;float r2=dot(q,q);vec2 px=1./vec2(textureSize(t,0)),u=v+vec2(sin(v.y*23.+time*3.),cos(v.x*19.+time*2.3))*dread*.0009;
 vec2 hq=(v-her.xy)*vec2(her.w,1.);float hk=her.z*exp(-dot(hq,hq)*7.);u+=vec2(sin(v.y*61.+time*5.1)+.6*sin(v.y*143.-time*7.7),cos(v.x*47.-time*3.9))*hk*.0013;if(cut>0.){float b=floor(v.y*(9.+22.*h(vec2(floor(time*24.),2.)))),k=h(vec2(b,floor(time*24.)));u.x+=(k-.5)*cut*.5*step(.42,k);u.y+=step(.8,h(vec2(floor(time*24.),5.)))*cut*.08;}
 vec3 c=texture2D(t,u).rgb*.62+texture2D(t,u-vec2(px.x,0.)).rgb*.25+texture2D(t,u+vec2(px.x,0.)).rgb*.13;
 c+=clamp(texture2D(t,u).rgb-c,-.3,.3)*.3;{vec2 ca=q*r2*(.012+hk*.05);vec3 g0=texture2D(t,u).rgb;c.r+=(texture2D(t,u+ca).r-g0.r)*.6;c.b+=(texture2D(t,u-ca).b-g0.b)*.6;c=max(c,0.);}
 c=min(c,vec3(4.));c+=texture2D(a,u).rgb*.07+texture2D(b,u).rgb*.26;c*=1.3;c=mix(c,c*vec3(1.6,.3,.25),red);c=aces(c);
 float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,(.78-dread*.2)*(1.-hk*.55));c*=1.-hk*.28;c*=mix(vec3(.92,1.02,1.),vec3(1.06,1.01,.88),smoothstep(.03,.55,l));
 c=pow(c,vec3(1./2.2));c=c*.95+vec3(.018,.02,.02);
 c+=(h(floor(gl_FragCoord.xy)+fract(time)*31.)-.5)*(.05+dread*.05)*(1.-l*.6);
 c*=1.-smoothstep(.25,1.,r2*(1.3+dread*.9));
 float e=(1.-lid)*.78-q.x*q.x*.55*lid*2.;float m=smoothstep(e,e-.09,abs(q.y));if(lid<.01)m=1.;c*=m;c*=1.-fade;
 c=mix(c,max(c*.6,texture2D(pv,v+vec2(sin(time*1.7),cos(time*1.3))*dread*.0012).rgb),clamp(.10+dread*.34+hk*.3,0.,.62)*(1.-fade));
 c=floor(c*31.+by(gl_FragCoord.xy))/31.;c*=.965+.035*mod(floor(gl_FragCoord.y),2.);
 gl_FragColor=vec4(c,1.);}`);
const pass = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(qs, qc); };

/* スマートフォン */
export const phone = new THREE.Group();
const ui = canvasTex(576, 1024, () => {}); let uiKey = '';
{
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); phone.add(o); return o; };
  add(new THREE.BoxGeometry(0.116, 0.222, 0.008), new THREE.MeshStandardMaterial({ color: 0x08080c, roughness: 0.25, metalness: 0.6 }), 0, 0, -0.005);
  const live = new THREE.ShaderMaterial({ uniforms: { t: { value: prt.texture }, time: fx.time }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 v;uniform sampler2D t;uniform float time;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}void main(){vec3 c=texture2D(t,v).rgb;c=c/(1.+c*.55);c=c*1.5+vec3(.012,.016,.022);c+=(h(floor(v*vec2(144.,256.))+fract(time)*17.)-.5)*.035;gl_FragColor=vec4(c,1.);}' });
  add(new THREE.PlaneGeometry(0.106, 0.2), live, 0, 0, 0.0005);
  add(new THREE.PlaneGeometry(0.106, 0.2), new THREE.MeshBasicMaterial({ map: ui, transparent: true, fog: false }), 0, 0, 0.001);
  phone.traverse((o) => { o.layers.set(1); o.renderOrder = 20; o.frustumCulled = false; }); cam.add(phone); phone.visible = false;
}
/* 翻訳カメラの画面。枠を見つける → 文字を読み取る → 訳を元の場所に重ねる */
const JP = 'のにをはがでとしまかなれらいうえおきくけこさすせたちつてねひふへほみむめもやゆよわん見間降乗席窓夜人';
let uiT = 0, wasSt = 0; document.fonts.addEventListener?.('loadingdone', () => (uiKey = ''));
// 訳文の組み方: 文ごとに行を改め、言葉の途中では折らない。行の長さもなるべくそろえる
const seg = (() => { try { return new Intl.Segmenter('ja', { granularity: 'word' }); } catch { return null; } })(), foldMemo = new Map();
const phrases = (s) => { // 読みの切れ目（文節ふう）に分ける
  const w = seg ? [...seg.segment(s)].map((x) => x.segment) : (s.match(/[一-龥々]+[ぁ-ん]*|[ァ-ヶー]+[ぁ-ん]*|[ぁ-ん]+|[A-Za-z0-9]+|./gs) || []), o = []; let open = false;
  for (const t of w) { const last = o[o.length - 1] || '', glue = o.length && !/[、。？！]$/.test(last) && (/^[ぁ-んー]+$/.test(t) && !/^(ください|ほか|すべて|いちばん|とても|よく|もう|まだ|ここ|そこ|その|この|あなた)$/.test(t) || /^[、。，．？！）」』…：]/.test(t) || open || /[（「『]$/.test(last) || (/^[人回分時日月階番個つ枚目]$/.test(t) && /[0-9一二三四五六七八九十]$/.test(last)) || (/^[ァ-ヶー]+$/.test(t) && /[ァ-ヶー]$/.test(last)) || (/^[0-9]+$/.test(last) && /^[月日時分番]/.test(t))); if (glue) o[o.length - 1] += t; else o.push(t); if (/[（「『]/.test(t)) open = true; if (/[）」』]/.test(t)) open = false; }
  return o; };
const fold = (g, text, W) => { const key = g.font + W + text; if (foldMemo.has(key)) return foldMemo.get(key); if (foldMemo.size > 200) foldMemo.clear();
  if (text.includes('\n\n')) { const o = text.split('\n\n').flatMap((q) => q.split('\n').map((t, i) => ({ t, first: i === 0 }))); o.wide = Math.max(...o.map((l) => g.measureText(l.t).width)) > W; return o; } // 改行を手で決めてある文
  const paras = text.replace(/、\n/g, '、').split('\n').flatMap((l) => l.split(/(?<=[。？！])(?=[^）」』])/)).map((l) => l.trim()).filter(Boolean), out = [];
  for (const q of paras) { const u = [], mw = (t) => g.measureText(t).width; for (let f of phrases(q)) { while (mw(f) > W) { let n = f.length; while (n > 1 && mw(f.slice(0, n)) > W) n--; u.push(f.slice(0, n)); f = f.slice(n); } if (f) u.push(f); }
    const n = u.length, best = Array(n + 1).fill(1e9), at = Array(n + 1).fill(0); best[n] = 0; let few = 0, w0 = 0; for (const f of u) { if (w0 + mw(f) > W + 1) { few++; w0 = 0; } w0 += mw(f); } few++;
    const goal = Math.min(W, (mw(q) / few) * 1.12); for (let a = n - 1; a >= 0; a--) { let l = ''; for (let b = a; b < n; b++) { l += u[b]; const wd = mw(l); if (wd > W + 1 && b > a) break; const last = b === n - 1, d = (goal - wd) / W, c = (last && wd < goal ? d * d * 0.5 : d * d) + 0.35 - (/、$/.test(l) && !last ? 0.06 : 0) + (last && l.length < 4 && a > 0 ? 0.4 : 0) + best[b + 1]; if (c < best[a]) { best[a] = c; at[a] = b + 1; } } }
    for (let a = 0; a < n; a = at[a]) out.push({ t: u.slice(a, at[a]).join(''), first: a === 0 }); }
  foldMemo.set(key, out); return out; };
export function phoneUI(bat, st, prog, text = '', hint = '') {
  const time = fx.time.value; if (st !== wasSt) { uiT = time; wasSt = st; } const el = time - uiT, k = `${Math.ceil(bat)}|${st}|${st === 1 ? Math.floor(time * 24) : st === 2 ? Math.min(12, Math.floor(el * 20)) + text : Math.floor(time * 3) + hint}`; if (k === uiKey) return; uiKey = k;
  ui.redraw((g, w, h) => {
    g.scale(2, 2); w /= 2; h /= 2;
    const F = '"Zen Kaku Gothic New","Hiragino Sans",sans-serif', rr = (x, y, a, b, c) => { g.beginPath(); g.roundRect(x, y, a, b, c); }; g.textAlign = 'left';
    g.fillStyle = 'rgba(6,8,10,.95)'; g.fillRect(0, 0, w, 66); g.fillStyle = '#e8eaec'; g.font = `500 20px ${F}`; g.fillText('2:44', 10, 24); g.textAlign = 'right'; g.font = `500 19px ${F}`; g.fillText(`圏外  ${Math.ceil(bat)}%`, w - 40, 24);
    g.strokeStyle = '#e8eaec'; g.lineWidth = 1.5; rr(w - 33, 10, 22, 14, 3); g.stroke(); g.fillStyle = bat < 15 ? '#e0503f' : '#e8eaec'; g.fillRect(w - 30.5, 12.5, 17 * (bat / 100), 9); g.fillStyle = '#e8eaec'; g.fillRect(w - 10.5, 14, 3, 6);
    g.textAlign = 'center'; g.font = `500 21px ${F}`; g.fillStyle = '#fff'; g.fillText('自動検出  →  日本語', w / 2, 56);
    g.fillStyle = 'rgba(6,8,10,.95)'; g.fillRect(0, h - 74, w, 74); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(w / 2, h - 37, 23, 0, 7); g.stroke(); g.fillStyle = st === 1 ? '#e8b04a' : '#fff'; g.beginPath(); g.arc(w / 2, h - 37, 17, 0, 7); g.fill();
    g.lineWidth = 2; g.strokeStyle = '#cfd4d8'; rr(38, h - 51, 27, 27, 5); g.stroke(); g.beginPath(); g.moveTo(41, h - 29); g.lineTo(49, h - 40); g.lineTo(55, h - 33); g.lineTo(59, h - 38); g.lineTo(63, h - 31); g.stroke(); g.beginPath(); g.moveTo(w - 48, h - 53); g.lineTo(w - 58, h - 35); g.lineTo(w - 51, h - 35); g.lineTo(w - 54, h - 21); g.lineTo(w - 42, h - 41); g.lineTo(w - 50, h - 41); g.closePath(); g.stroke();
    const x = 26, y = 150, W = w - 52, H = 180, cy = y + H / 2;
    if (st === 0) { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3; const c = 20, d = Math.sin(time * 2) * 2; g.beginPath(); for (const [a, b, p, q] of [[x - d, y - d, 1, 1], [x + W + d, y - d, -1, 1], [x - d, y + H + d, 1, -1], [x + W + d, y + H + d, -1, -1]]) { g.moveTo(a + p * c, b); g.lineTo(a, b); g.lineTo(a, b + q * c); } g.stroke(); g.fillStyle = 'rgba(6,8,10,.6)'; rr(w / 2 - 122, h - 122, 244, 38, 8); g.fill(); g.fillStyle = '#fff'; g.font = `500 21px ${F}`; g.fillText(hint, w / 2, h - 95); }
    if (st === 1) {
      const rows = 4, rh = H / rows, sy = y + H * ((prog * 2.2) % 1); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 66, w, y - 66 - 8); g.fillRect(0, y + H + 8, w, h - 74 - y - H - 8);
      for (let i = 0; i < rows; i++) { const seen = prog * rows * 1.25 - i; if (seen < 0) continue; const x0 = x + ((i * 37) % 22), rw = W - ((i * 53) % 74) - 20, yy = y + i * rh + 5, n = Math.floor((rw - 6) / 25); g.globalAlpha = Math.min(1, seen * 3); g.strokeStyle = seen > 0.9 ? '#e8b04a' : 'rgba(255,255,255,.8)'; g.lineWidth = 1.6; g.strokeRect(x0, yy, rw, rh - 10);
        g.fillStyle = 'rgba(8,10,12,.55)'; g.fillRect(x0, yy, rw * Math.min(1, seen), rh - 10); g.font = `500 24px ${F}`; g.textAlign = 'left'; g.fillStyle = '#fff'; for (let c = 0; c < n * Math.min(1, seen); c++) g.fillText(JP[(c * 7 + i * 13 + Math.floor(time * 14 + c * 0.7)) % JP.length], x0 + 5 + c * 25, yy + 27); }
      g.globalAlpha = 1; const q = g.createLinearGradient(0, sy - 26, 0, sy); q.addColorStop(0, 'rgba(232,176,74,0)'); q.addColorStop(1, 'rgba(232,176,74,.42)'); g.fillStyle = q; g.fillRect(x - 6, sy - 26, W + 12, 26); g.fillStyle = '#ffd98a'; g.fillRect(x - 6, sy, W + 12, 2);
      g.fillStyle = 'rgba(6,8,10,.75)'; rr(w / 2 - 122, h - 128, 244, 44, 8); g.fill(); g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `500 21px ${F}`; g.fillText(`${prog < 0.55 ? '読み取り中' : '翻訳中'}  ${Math.round(prog * 100)}%`, w / 2, h - 102); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(w / 2 - 104, h - 93, 208, 4); g.fillStyle = '#e8b04a'; g.fillRect(w / 2 - 104, h - 93, 208 * prog, 4);
    }
    if (st === 2) { // 訳は画面いっぱいの紙面に。長い文は字を少し小さくして、最後まで入れる
      const e = Math.min(1, el * 2.4), top = 76, room = h - 84 - top; let fs = 27, L; for (; fs > 15; fs--) { g.font = `700 ${fs}px ${F}`; L = fold(g, text, w - 38); L.h = L.length * fs * 1.4 + (L.filter((l) => l.first).length - 1) * fs * 0.5 + 28; if (L.h <= room && !L.wide) break; }
      const lh = fs * 1.4, bh = L.h, y0 = top + (room - bh) / 2; g.globalAlpha = e; g.fillStyle = 'rgba(6,8,10,.45)'; g.fillRect(0, 66, w, h - 140); g.fillStyle = 'rgba(190,186,174,.98)'; rr(7, y0, w - 14, bh, 6); g.fill(); g.fillStyle = '#050607'; g.textAlign = 'left'; { let yy = y0 + 14; L.forEach((l, i) => { if (l.first && i) yy += fs * 0.5; g.fillText(l.t, 18, yy + lh * 0.76); yy += lh; }); } g.globalAlpha = 1; }
  });
}
/* 床・路面の映り込み。面の下に鏡のカメラを置いて、半分の解像度で一度描く */
const rrt = new THREE.WebGLRenderTarget(4, 4, { ...HF, samples: 0 }), rc = new THREE.PerspectiveCamera(), clip = new THREE.Vector4(), pl = new THREE.Plane(), qv = new THREE.Vector4(); rc.layers.enable(1);
mirrorU.tR.value = rrt.texture;
export const plane = { y: 0 };
function reflect(scene) {
  const y = plane.y; if (!Q.vol || cam.position.y < y) { mirrorU.kR.value = 0; return; } mirrorU.kR.value = 1;
  const e = cam.matrixWorld.elements, f = new THREE.Vector3(-e[8], -e[9], -e[10]), up = new THREE.Vector3(e[4], e[5], e[6]), p = new THREE.Vector3(e[12], e[13], e[14]);
  rc.position.set(p.x, 2 * y - p.y, p.z); rc.up.set(up.x, -up.y, up.z).negate(); rc.up.set(-up.x, up.y, -up.z); rc.lookAt(p.x + f.x, 2 * y - p.y - f.y, p.z + f.z); rc.updateMatrixWorld(); rc.projectionMatrix.copy(cam.projectionMatrix);
  mirrorU.mR.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
  pl.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, y + 0.005, 0)).applyMatrix4(rc.matrixWorldInverse); clip.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const m = rc.projectionMatrix.elements;
  qv.set((Math.sign(clip.x) + m[8]) / m[0], (Math.sign(clip.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); clip.multiplyScalar(2 / clip.dot(qv)); m[2] = clip.x; m[6] = clip.y; m[10] = clip.z + 1; m[14] = clip.w; rc.projectionMatrixInverse.copy(rc.projectionMatrix).invert();
  floorMesh.visible = ground.visible = false; const ph = phone.visible; phone.visible = false; viewEye.copy(rc.position); renderer.setRenderTarget(rrt); renderer.render(scene, rc); floorMesh.visible = ground.visible = true; phone.visible = ph;
}
export function draw(scene) {
  scene.matrixWorldAutoUpdate = false; if (window.__plain) scene.updateMatrixWorld(); else place(scene, false); sync(); { const l = lights.street; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = l.intensity > 0 && l.shadow.intensity > 0; } cam.updateMatrixWorld(); reflect(scene); viewEye.setFromMatrixPosition(cam.matrixWorld);
  if (phone.visible) { cam.updateMatrixWorld(); pcam.position.setFromMatrixPosition(cam.matrixWorld); pcam.quaternion.copy(cam.getWorldQuaternion(new THREE.Quaternion())); pcam.updateMatrixWorld(); renderer.setRenderTarget(prt); renderer.render(scene, pcam); }
  renderer.setRenderTarget(rt); renderer.render(scene, cam);
  const s = (src, d, to, th = 0) => { blur.uniforms.t.value = src.texture; blur.uniforms.d.value.set(...d); blur.uniforms.th.value = th; pass(blur, to); };
  const w = b1.width, h = b1.height, W = c1.width, H = c1.height;
  if (Q.vol) { vol.uniforms.px.value.set(1 / v1.width, 1 / v1.height); vol.uniforms.o.value.setFromMatrixPosition(cam.matrixWorld); pass(vol, v1); vblur.uniforms.t.value = v1.texture; vblur.uniforms.d.value.set(1 / v1.width, 0); pass(vblur, v2); vblur.uniforms.t.value = v2.texture; vblur.uniforms.d.value.set(0, 1 / v1.height); pass(vblur, v1); }
  fin.uniforms.foc.value = phone.visible || Q.near ? 1 : 0;
  if (!RETRO) { s(rt, [0.6 / w, 0], d2); s(d2, [0, 0.6 / h], d1); }
  s(rt, [1 / w, 0], b2, 0.95); s(b2, [0, 1 / h], b1); s(b1, [1 / W, 0], c2); s(c2, [0, 1 / H], c1);
  if (RETRO) { old.uniforms.pv.value = hist[1].texture; pass(old, hist[0]); copy.uniforms.t.value = hist[0].texture; pass(copy, null); hist.reverse(); } else pass(fin, null);
}
/* 画面を固めずに、必要な描画プログラムを裏で用意する */
export async function warm(scene) {
  const pause = () => new Promise((r) => setTimeout(r, 0)); renderer.setRenderTarget(rt);
  await renderer.compileAsync(scene, cam); await pause();
  for (const m of RETRO ? [blur, old, copy] : [blur, vol, vblur, fin]) { quad.material = m; renderer.setRenderTarget(m === fin || m === copy ? null : b1); await renderer.compileAsync(qs, qc); await pause(); }
  renderer.setRenderTarget(null);
}
export function lowQuality() { Q.vol = false; mirrorU.kR.value = 0; renderer.setRenderTarget(v1); const c = new THREE.Color(); renderer.getClearColor(c); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.setClearColor(c, 1); renderer.setRenderTarget(null); }
/* 登場人物の写真を撮る（広告・尋ね人の貼り紙に使う） */
export function portrait(w, h, setup) {
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(24, w / h, 0.05, 20), t = new THREE.WebGLRenderTarget(w, h, { samples: 4 }), px = new Uint8Array(w * h * 4); t.texture.colorSpace = THREE.SRGBColorSpace; setup(s, c); s.updateMatrixWorld(true); const cl = renderer.getClearColor(new THREE.Color()).clone(); renderer.setRenderTarget(t); renderer.render(s, c); renderer.readRenderTargetPixels(t, 0, 0, w, h, px); renderer.setRenderTarget(null); renderer.setClearColor(cl); t.dispose();
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), im = g.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); const k = im.data; let mx = 0; for (let i = 0; i < k.length; i += 4) mx = Math.max(mx, k[i]); for (let i = 0; i < k.length; i++) if (i % 4 < 3) { const v = k[i] / 255; k[i] = 255 * Math.pow(v, mx < 140 ? 0.55 : 0.92); } else k[i] = 255; g.putImageData(im, 0, 0); return cv;
}
export { glyphs };
