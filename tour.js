// Harbor Boon show apartment: the walk. Adapted from advances-office/walk/office_v2.js (one storey, a night interior, no menus).
// The page hooks live in index.html's first script: window.tourReady (Promise), window.tourProgress / window.onTourProgress(p),
// window.startTour(). This module loads and warms everything up without touching input; startTour() turns the walk on.
import * as THREE from './lib187/three.module.js';
import { GLTFLoader } from './lib187/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from './lib187/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from './lib187/addons/loaders/KTX2Loader.js';
import { createFX } from './fx.js?v=7';
import { addPlaques, READ } from './plaques.js?v=1';

const T = window.__tour || (window.__tour = {});
const QS = new URLSearchParams(location.search);
// phones (iPhone Safari above all) get a lighter build: half-size lightmaps, 512 px textures
const MOB = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
const hintEl = document.getElementById('hint');
let failed = false, isReady = false;
function fail(msg, err) {
  if (failed) return; failed = true; console.error('tour:', msg, err || '');
  window.tourError = msg; hintEl.textContent = msg; hintEl.classList.add('on', 'err');
  if (T.reject) T.reject(err instanceof Error ? err : new Error(msg)); dispatchEvent(new CustomEvent('tourerror', { detail: msg }));
}
let progV = 0;
const setProg = f => { f = Math.max(progV, Math.min(1, f)); if (f === progV) return; progV = f; window.tourProgress = f;
  try { if (typeof window.onTourProgress === 'function') window.onTourProgress(f); } catch (e) { console.error(e); } };
// after the downloads the page still builds the model and every shader: each step has its own band of the progress, and inside a
// band it creeps toward the band's end (never past it) so it does not look stuck
let phaseT = 0; const phase = (a, b) => { clearInterval(phaseT); setProg(a); phaseT = setInterval(() => setProg(progV + (b - progV) * .06), 250); };

async function boot() {
const SUF = QS.get('d'); const L = { D: SUF ? `apt_${SUF}/` : 'apt/', LM: {}, groups: {} };          // ?d=r2 -> a trial bake in apt_r2/
L.V = await fetch(L.D + 'version.json', { cache: 'no-store' }).then(r => r.json()).catch(() => ({ v: 0 }));
L.Q = `?v=${L.V.v}`; L.META = await fetch(L.D + 'meta.json' + L.Q).then(r => r.json());
L.PJ = await fetch(L.D + 'probes.json' + L.Q).then(r => r.ok ? r.json() : null).catch(() => null);
const META = L.META, K = META.K;
// ---------------------------------------------------------------- renderer
const canvas = document.getElementById('view');
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('ذاكرة الرسوم في الجهاز امتلأت — أعد فتح الصفحة'); });
function noGL() {
  fail(MOB ? 'المتصفح أوقف الرسوم ثلاثية الأبعاد لهذه الصفحة. أغلق التبويب وافتح الرابط من جديد'
    : 'المتصفح لا يسمح بالرسوم ثلاثية الأبعاد الآن. فعّل «تسريع الأجهزة» في إعدادات المتصفح ثم أعد تشغيله');
  throw new Error('no webgl2');
}
const glp = canvas.getContext('webgl2') || canvas.getContext('webgl2', { powerPreference: 'low-power' }) || noGL(); const dbg = glp.getExtension('WEBGL_debug_renderer_info');
const GPU = dbg ? glp.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : ''; const HI = /nvidia|radeon rx|geforce|apple m\d/i.test(GPU);
const renderer = new THREE.WebGLRenderer({ canvas, context: glp, antialias: HI, powerPreference: 'high-performance' });
const TIER = QS.get('tier') || (MOB ? 'phone' : HI ? 'desktop' : 'laptop'); let PR = Math.min(devicePixelRatio, { phone: 2, desktop: 1.75, laptop: 1.25 }[TIER] || 1.25); renderer.setPixelRatio(PR); renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.2;     // used only without float render targets
renderer.setClearColor(0x000000, 1);
const LENS = +QS.get('lens') || .8;              // 0.8x: a slightly wider lens than a 1x phone camera, more of each room in view
const lensFov = base => 2 * Math.atan(Math.tan(base * Math.PI / 360) / LENS) * 180 / Math.PI;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0, 0, 0);
const cam = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, .05, 700); cam.rotation.order = 'YXZ';      // far: the neighbourhood seen from the terraces
{ // the sky the terraces look out on: the bake's blue-hour world gradient (blender/build.py SKY) on a dome, unlit like every glowing thing
  const SKY = [[0, .010, .010, .014], [.495, .016, .015, .020], [.505, .200, .120, .085], [.545, .085, .090, .150], [.68, .028, .042, .105], [1, .010, .017, .055]];
  const g = new THREE.SphereGeometry(600, 24, 160), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const t = (p.getY(i) / 600 + 1) / 2; let k = 1; while (k < SKY.length - 1 && t > SKY[k][0]) k++;
    const a = SKY[k - 1], b = SKY[k], f = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))); for (let c = 0; c < 3; c++) col[i * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * f; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const dome = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false, depthWrite: false, fog: false }));
  dome.name = 'sky'; dome.renderOrder = -10; dome.matrixAutoUpdate = false; scene.add(dome); }
const FX = createFX({ renderer, scene, cam, TIER, MOB });
// ---------------------------------------------------------------- load
const tl = new THREE.TextureLoader();
const loadTex = (url, srgb = true) => new Promise((res, rej) => tl.load(url, t => { t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; res(t); }, undefined, rej));
const draco = new DRACOLoader(); draco.setDecoderPath('./lib187/draco/'); const gl = new GLTFLoader(); gl.setDRACOLoader(draco);
const NOKTX = QS.get('ktx') === '0';
const ktx2 = new KTX2Loader().setTranscoderPath('./lib187/basis/').detectSupport(renderer); gl.setKTX2Loader(ktx2);
const glbName = L.V.ktx_model && !NOKTX ? 'apt_ktx.glb' : 'apt.glb';
const lmExt = L.V.ktx && !NOKTX ? 'ktx2' : 'jpg';
const lmName = g => `lm_${g}${MOB ? '_m' : ''}.${lmExt}`;
const LM2 = META.lm2 || {};                       // group -> its second lightmap (doors: the light of the closed pose)
const LMG = Object.keys(META.groups).filter(g => META.groups[g]).concat(Object.values(LM2));
// ---- the progress counts real bytes: the model and the light maps are nearly all of the download; their sizes come from
// version.json ("sizes", written by tools/add_sizes.py) and fetch is wrapped while loading so each file's bytes count as they stream in
const BYTES = { want: {}, got: {} }; { const S = L.V.sizes || {}; for (const f of [glbName, ...LMG.map(lmName)]) if (S[f]) BYTES.want[L.D + f] = S[f]; }
const BYTES_T = Object.values(BYTES.want).reduce((a, b) => a + b, 0); let part = 0;
const byteFrac = () => { let s_ = 0; for (const p_ in BYTES.want) s_ += Math.min(BYTES.got[p_] || 0, BYTES.want[p_]); return s_ / BYTES_T; };
const upd = () => setProg(BYTES_T ? .82 * byteFrac() : .8 * part);
const fetch0 = window.fetch;
if (BYTES_T) window.fetch = async function (u) {
  const r = await fetch0.apply(this, arguments); const path = new URL(u && u.url ? u.url : String(u), location.href).pathname;
  const p_ = Object.keys(BYTES.want).find(q => path.endsWith('/' + q)); if (!p_ || !r.ok || !r.body) return r;
  const rd = r.body.getReader(); BYTES.got[p_] = 0;
  return new Response(new ReadableStream({ async pull(c) { const { done, value } = await rd.read(); if (done) { c.close(); return; } BYTES.got[p_] += value.byteLength; upd(); c.enqueue(value); },
    cancel(e) { rd.cancel(e); } }), { status: r.status, statusText: r.statusText, headers: r.headers }); };
const loadGlb = () => new Promise((res, rej) => gl.load(L.D + glbName + L.Q, g => { part = 1; upd(); res(g); }, e => { if (e.total) { part = .8 * e.loaded / e.total; upd(); } }, rej));
const loadGrid = async () => { let img; for (let t = 0; !img; t++) img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = e => t < 2 ? setTimeout(() => res(null), 1500) : rej(new Error('grid.png')); i.src = `${L.D}grid.png${L.Q}${t ? '&r=' + t : ''}`; }); return img; };
const [gltf, gridImg] = await Promise.all([loadGlb(), loadGrid(),
  ...LMG.map(g => (lmExt === 'ktx2' ? ktx2.loadAsync(L.D + lmName(g) + L.Q) : loadTex(L.D + lmName(g) + L.Q)).then(t => { t.channel = 1; L.LM[g] = t; }).catch(e => console.warn('lightmap', g, e)))]);
if (BYTES_T) window.fetch = fetch0;
phase(.84, .93);
const pmrem = new THREE.PMREMGenerator(renderer);
// until a room's probe is in (or when a bake has none): an even warm-grey surround, so metal and glass are never black holes
const ENV = (() => { const s = new THREE.Scene(); s.background = new THREE.Color(.3, .28, .25); return pmrem.fromScene(s, 0, .1, 10).texture; })();
// ---------------------------------------------------------------- reflection probes (one Cycles panorama per room, projected on the room box)
const HAS_PROBES = !!L.PJ && QS.get('probes') !== '0';
const PU = { uProbeGain: { value: 1 }, uBoxMin: { value: new THREE.Vector3(-1e3, -1e3, -1e3) }, uBoxMax: { value: new THREE.Vector3(1e3, 1e3, 1e3) }, uProbePos: { value: new THREE.Vector3() }, uProbeMean: { value: .3 } };
const PROBE_MATS = [];                       // { m, k }: k scales the probe radiance for that material
const CH = THREE.ShaderChunk;
const RV_ = CH.envmap_physical_pars_fragment.includes('transformDirectionByInverseViewMatrix( reflectVec') ? 'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );' : 'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );';
const ENV_PARS = CH.envmap_physical_pars_fragment.replace(RV_,
  RV_ + `
			{ // parallax correction: where does this reflection ray leave the room box, seen from the probe?
				vec3 a_ = ( uBoxMax - vWPos ) / reflectVec, b_ = ( uBoxMin - vWPos ) / reflectVec; vec3 f_ = max( a_, b_ );
				float d_ = min( min( f_.x, f_.y ), f_.z );
				bool in_ = all( greaterThan( vWPos, uBoxMin - 0.25 ) ) && all( lessThan( vWPos, uBoxMax + 0.25 ) );
				if ( in_ && d_ > 0.0 ) reflectVec = normalize( vWPos + reflectVec * d_ - uProbePos );
			}`);
// the bake already holds all diffuse light: the environment adds none where a lightmap exists; its reflection dims in dark corners
const LIGHT_MAPS = CH.lights_fragment_maps
  .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '#ifndef USE_LIGHTMAP\n\t\tiblIrradiance += getIBLIrradiance( geometryNormal );\n\t#endif')
  .replace(CH.lights_fragment_maps.includes('radiance += iblRadiance;') ? 'radiance += iblRadiance;' : 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );',
    `float pOcc_ = 1.0;
		#ifdef USE_LIGHTMAP
			pOcc_ = clamp( dot( texture2D( lightMap, vLightMapUv ).rgb, vec3( 0.3333 ) ) * lightMapIntensity / ( PI * uProbeMean ), 0.3, 1.25 );
		#endif
		` + (CH.lights_fragment_maps.includes('radiance += iblRadiance;') ? 'radiance += iblRadiance * pOcc_ * uProbeGain;' : 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * pOcc_ * uProbeGain;'));
if (!ENV_PARS.includes('uBoxMax') || !LIGHT_MAPS.includes('pOcc_')) console.error('probe shader patch did not apply to this three.js version');
function probePatch(shader) {
  Object.assign(shader.uniforms, PU);
  shader.vertexShader = 'varying vec3 vWPos;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n\tvWPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
  shader.fragmentShader = 'varying vec3 vWPos;\nuniform vec3 uBoxMin, uBoxMax, uProbePos;\nuniform float uProbeMean, uProbeGain;\n' + shader.fragmentShader
    .replace('#include <envmap_physical_pars_fragment>', ENV_PARS).replace('#include <lights_fragment_maps>', LIGHT_MAPS);
}
function useProbe(m, k = 1) { m.onBeforeCompile = sh => { probePatch(sh); FX.patch(sh, m); }; m.customProgramCacheKey = () => 'probe' + FX.key(m); PROBE_MATS.push({ m, k }); return m; }
// ---------------------------------------------------------------- materials
// glass: no body colour, only what it reflects (Fresnel, from the room's probe) added over what is behind it, and what is behind it
// dimmed by the pane's transmission (the material's opacity): out = reflection + behind * opacity
const glassMat = (name, transmission, gain) => { const m = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: .03, metalness: 0, envMap: ENV, envMapIntensity: gain, transparent: true, opacity: transmission, depthWrite: false,
  side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor }); m.name = name; return useProbe(m, gain); };
const GLASS = glassMat('glass_pane', .93, 1), GLASS_DARK = glassMat('glass_dark_pane', .32, 1);
// mirrors: a true mirror lit by the room's reflection probe (its bake would be a black hole)
const MIRROR = useProbe(Object.assign(new THREE.MeshStandardMaterial({ color: new THREE.Color(.92, .93, .93), metalness: 1, roughness: 0, envMap: ENV, envMapIntensity: 1, side: THREE.DoubleSide }), { name: 'mirror_probe' }), 1);
const EMAX = 16, EMIT = new Map();              // glowing things carry their real radiance (the bake's units), capped: they bloom and stay white
const emitMat = m => { const name = m.name || ''; if (EMIT.has(name)) return EMIT.get(name);
  const lit = m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0, c = (lit ? m.emissive : (m.color || new THREE.Color(1, 1, 1))).clone();
  const b = new THREE.MeshBasicMaterial({ color: c.multiplyScalar(FX.HDR ? Math.min(EMAX, Math.max(1, lit ? (m.emissiveIntensity || 1) : 1)) : 1), map: m.emissiveMap || null, toneMapped: false }); b.name = name; EMIT.set(name, b); return b; };
if (MOB) {                                     // textures down to 512 px before they reach the GPU
  const seen = new Set();
  gltf.scene.traverse(o => { if (!o.isMesh) return; for (const m of (Array.isArray(o.material) ? o.material : [o.material])) for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap']) {
    const t = m[k]; if (!t || seen.has(t) || !t.image || t.isCompressedTexture) continue; seen.add(t); const im = t.image, w = im.width, h = im.height, sc = 512 / Math.max(w, h);
    if (sc >= 1) continue; const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * sc)); c.height = Math.max(1, Math.round(h * sc));
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); if (im.close) im.close(); t.image = c; t.needsUpdate = true; } });
}
const root = gltf.scene; L.root = root; scene.add(root); root.updateMatrixWorld(true);
const VB = META.vbake || [], DOUBLE = META.double || [], MI = META.mats || {};
const PER = new Map(); const own = (m, grp) => { const key = m.uuid + '|' + grp; if (!PER.has(key)) PER.set(key, m.clone()); return PER.get(key); };
// library assets: unlit, their light is in the vertex colours (x K, the lightmaps' range)
const vcol = m => { const b = new THREE.MeshBasicMaterial({ map: m.map || null, color: (m.color ? m.color.clone() : new THREE.Color(1, 1, 1)).multiplyScalar(K), vertexColors: true,
  transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest || 0, side: m.side }); b.name = m.name; return b; };
// ---------------------------------------------------------------- doors (meta.json "doors"): each is one node of the model, its origin at the hinge.
// t: 0 closed .. 1 open, to: where it is going; c / o: the node's [x, y, rotation in degrees] closed / open, in plan metres;
// seg: the leaf's centre line in the node's frame, th: its thickness; s: that line in plan metres where the leaf stands now
const RAD = .2;                                   // the walker's radius: a flat's bathroom doors leave about 0.7 m clear
const DOORS = [], PART = {};                      // PART: the name of a door's mesh -> { grp: the group it was baked with, D }
const ease = t => t * t * (3 - 2 * t);
for (const d of META.doors || []) {
  const node = root.getObjectByName(d.node); if (!node) { console.warn('door: no node', d.node, 'for', d.name); continue; }
  const open = d.state === 'open', sw = Math.abs(d.open[2] - d.closed[2]), run = Math.hypot(d.open[0] - d.closed[0], d.open[1] - d.closed[1]);
  const D = { name: d.name, kind: d.kind, node, c: d.closed, o: d.open, seg: d.seg, th: d.t, R: RAD + d.t / 2, t: open ? 1 : 0, to: open ? 1 : 0, u: { value: open ? 1 : 0 },
    s: [0, 0, 0, 0], so: [0, 0, 0, 0], wait: 0, esc: null, meshes: [], dur: Math.max(.5, .7 * Math.sqrt(sw / 90), .85 * run) };      // a quarter turn in 0.7 s
  for (const k in d.parts) PART[k] = { grp: d.parts[k], D }; DOORS.push(D);
}
root.traverse(o => {
  if (META.groups.hasOwnProperty(o.name)) L.groups[o.name] = o;
  if (!o.isMesh) return;
  let g = o; while (g && !META.groups.hasOwnProperty(g.name) && !PART[g.name]) g = g.parent;
  const part = g && PART[g.name], grp = part ? part.grp : g ? g.name : ''; const mats = Array.isArray(o.material) ? o.material : [o.material];
  if (part) { o.userData.door = part.D; part.D.meshes.push(o); }
  const out = mats.map(m0 => { let m = m0; const name = (m.name || '').replace(/\.\d+$/, '');
    if (/glass/i.test(name) || grp === 'glass') return /dark|smoke|tint/i.test(name) ? GLASS_DARK : GLASS;
    if (/^em_/.test(name) || grp === 'emit') return emitMat(m);
    if (/^mirror/.test(name)) return MIRROR;
    if (VB.includes(grp)) return vcol(m);
    m = own(m, part ? grp + '|' + part.D.name : grp);         // a door's materials are its own: each leaf blends its two lightmaps by its own travel
    if (L.LM[grp]) { m.lightMap = L.LM[grp]; m.lightMapIntensity = K * Math.PI; }
    if (part && L.LM[grp] && L.LM[LM2[grp]]) (m.userData.fx = m.userData.fx || {}).door = { lm2: L.LM[LM2[grp]], t: part.D.u };
    const info = MI[name]; if (info && info.rm !== undefined && m.roughnessMap) m.roughness = info.rm;      // the map's factor (the glTF export drops it)
    m.envMap = ENV; m.envMapIntensity = 1; if (!m.userData.probe) { m.userData.probe = 1; useProbe(m, 1); }
    m.side = DOUBLE.includes(grp) ? THREE.DoubleSide : THREE.FrontSide;
    FX.material(m, name, grp, L); return m; });
  if (VB.includes(grp) && o.geometry.attributes.color) {      // foliage with alpha / translucent shaders bakes to black: a plain dim colour instead
    const ca = o.geometry.attributes.color; let s_ = 0, n_ = 0;
    for (let i = 0; i < ca.count; i += 3) { s_ += ca.getX(i) + ca.getY(i) + ca.getZ(i); n_ += 3; }
    if (n_ && s_ / n_ < .012 / K * 4) for (const m of out) if (m.vertexColors) { m.vertexColors = false; m.color.multiplyScalar(.48 / K); m.needsUpdate = true; }
  }
  o.material = Array.isArray(o.material) ? out : out[0];
  o.matrixAutoUpdate = false; o.updateMatrix();
});
// mirrors: the mirror faces are split by plane; each large plane can show a true reflection (fx.js draws the nearest one in view)
{ const todo = []; root.traverse(o => { if (o.isMesh && o.material === MIRROR && !o.userData.door) todo.push(o); });      // a mirror on a door keeps the probe's soft reflection: it moves
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (const o of todo) {
    const pos = o.geometry.attributes.position, idx = o.geometry.index, T_ = (idx ? idx.count : pos.count) / 3, planes = new Map();
    for (let t = 0; t < T_; t++) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, idx ? idx.getX(t * 3 + k) : t * 3 + k).applyMatrix4(o.matrixWorld);
      n.crossVectors(e1.subVectors(v[1], v[0]), e2.subVectors(v[2], v[0])); const a = n.length() / 2; if (a < 1e-9) continue; n.normalize();
      const key = [Math.round(n.x * 40), Math.round(n.y * 40), Math.round(n.z * 40), Math.round(n.dot(v[0]) * 50)].join(',');      // 2 cm plane bins
      let pl = planes.get(key); if (!pl) planes.set(key, pl = { n: n.clone(), pts: [], area: 0 });
      for (let k = 0; k < 3; k++) pl.pts.push(v[k].x, v[k].y, v[k].z); pl.area += a;
    }
    for (const pl of planes.values()) {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pl.pts, 3)); geo.computeVertexNormals(); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, MIRROR); m.name = 'mirror_plane'; m.matrixAutoUpdate = false; scene.add(m);
      if (pl.area > .05) FX.addMirror(m, geo.boundingSphere.center.clone(), pl.n, geo.boundingSphere.radius);
    }
    o.visible = false;
  } }
// ---------------------------------------------------------------- collision grid (5 cm cells; red > 127 = blocked)
{ const img = gridImg, c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const dd = x.getImageData(0, 0, img.width, img.height).data; const a = new Uint8Array(img.width * img.height);
  for (let i = 0; i < a.length; i++) a[i] = dd[i * 4] > 127 ? 1 : 0;
  // distance (in cells) from every cell to the nearest blocked one: an exact clearance test instead of sampling a few points round the walker
  const w = img.width, h = img.height, D = new Float32Array(w * h), R2 = Math.SQRT2;
  for (let q = 0; q < D.length; q++) D[q] = a[q] ? 0 : 1e6;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i; if (!D[q]) continue; let d = D[q];
    if (i > 0) d = Math.min(d, D[q - 1] + 1); else d = Math.min(d, 1);
    if (j > 0) { d = Math.min(d, D[q - w] + 1); if (i > 0) d = Math.min(d, D[q - w - 1] + R2); if (i < w - 1) d = Math.min(d, D[q - w + 1] + R2); } else d = Math.min(d, 1);
    D[q] = d; }
  for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) { const q = j * w + i; if (!D[q]) continue; let d = D[q];
    if (i < w - 1) d = Math.min(d, D[q + 1] + 1); else d = Math.min(d, 1);
    if (j < h - 1) { d = Math.min(d, D[q + w] + 1); if (i < w - 1) d = Math.min(d, D[q + w + 1] + R2); if (i > 0) d = Math.min(d, D[q + w - 1] + R2); } else d = Math.min(d, 1);
    D[q] = d; }
  L.G = { a, D, w, h, res: META.grid.res, x0: META.grid.x0 || 0, y0: META.grid.y0 || 0 }; }
const G = L.G;
// x, y: plan metres (the Blender scene's x, y); three.js is (x, up, -y)
// freeS: the baked grid alone (walls, furniture; no door is in it). freeAt: the grid and every door leaf where it stands now.
function freeS(x, y, rad = RAD) {
  const i = Math.floor((x - G.x0) * G.res), j = G.h - 1 - Math.floor((y - G.y0) * G.res);
  if (i < 0 || j < 0 || i >= G.w || j >= G.h) return false;
  return (G.D[j * G.w + i] - .5) / G.res >= rad;                         // nearest blocked cell's edge no closer than the walker's radius
}
const segD = (s, x, y) => { const dx = s[2] - s[0], dy = s[3] - s[1], l2 = dx * dx + dy * dy, u = l2 ? Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / l2)) : 0; return Math.hypot(x - s[0] - dx * u, y - s[1] - dy * u); };
const doorAt = (x, y, rad = RAD) => { for (const D of DOORS) if (segD(D.s, x, y) < rad + D.th / 2) return D; return null; };
function freeAt(x, y, rad = RAD) { return freeS(x, y, rad) && !doorAt(x, y, rad); }
// the leaf's centre line with the door e of the way open (e: eased travel, 0 closed .. 1 open)
function doorSeg(D, e, out) {
  const x = D.c[0] + (D.o[0] - D.c[0]) * e, y = D.c[1] + (D.o[1] - D.c[1]) * e, r = (D.c[2] + (D.o[2] - D.c[2]) * e) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), q = D.seg;
  out[0] = x + q[0] * c - q[1] * s; out[1] = y + q[0] * s + q[1] * c; out[2] = x + q[2] * c - q[3] * s; out[3] = y + q[2] * s + q[3] * c; return out;
}
function doorSet(D) {
  const e = ease(D.t), n = D.node; n.position.x = D.c[0] + (D.o[0] - D.c[0]) * e; n.position.z = -(D.c[1] + (D.o[1] - D.c[1]) * e);
  n.rotation.set(0, (D.c[2] + (D.o[2] - D.c[2]) * e) * Math.PI / 180, 0); n.updateMatrixWorld(true); doorSeg(D, e, D.s); D.u.value = e; FX.touch();
}
for (const D of DOORS) {                          // the model must stand where meta.json says the built pose is
  const p0 = D.node.position.clone(), q0 = D.node.quaternion.clone(); doorSet(D); doorSeg(D, 1, D.so);
  if (p0.distanceTo(D.node.position) > .003 || q0.angleTo(D.node.quaternion) > .004) console.warn('door', D.name, 'the model and meta.json disagree on its built pose', p0.distanceTo(D.node.position), q0.angleTo(D.node.quaternion));
}
// A door may open less far for the visitor than it was built (meta "open_walk"): a leaf that, wide open, would stand across a way out
for (const D of DOORS) { const d = (META.doors || []).find(x => x.name === D.name); if (d && d.open_walk) { D.o = d.open_walk; if (D.t === 1) doorSet(D); doorSeg(D, 1, D.so); } }
// The visit starts with every door closed, whatever pose the model was built in: a door opens when the visitor walks at it and
// closes again behind them (a door they opened or closed by hand stays as they left it). ?doors=open keeps the built pose (QA).
if (QS.get('doors') !== 'open') for (const D of DOORS) { D.t = D.to = 0; doorSet(D); }
for (const D of DOORS) { D.sc = doorSeg(D, 0, [0, 0, 0, 0]); D.auto = false; D.away = 0; }
// the least distance from (x, y) to the leaf anywhere between t0 and t1 of its travel (what it sweeps)
const _s = [0, 0, 0, 0];
function sweepD(D, x, y, t0, t1) { const e0 = ease(t0), e1 = ease(t1); let m = 1e9; for (let i = 0; i <= 24; i++) m = Math.min(m, segD(doorSeg(D, e0 + (e1 - e0) * i / 24, _s), x, y)); return m; }
// ---------------------------------------------------------------- probes at runtime
const PROBE_CACHE = MOB ? 4 : 6, PROBE_W = TIER === 'desktop' ? 2048 : 1024;
let probeCur = null, probeWant = null; const probeCache = new Map();
const PROBES = HAS_PROBES ? L.PJ.probes.map(p => { const z = p.zone || [p.box[0], p.box[1], p.box[3], p.box[4]];
  return { id: p.id, room: p.room, url: L.D + p.file + L.Q, kp: L.PJ.kp, mean: p.mean, x: p.pos[0], y: p.pos[1], zone: z, area: (z[2] - z[0]) * (z[3] - z[1]),
    pos: new THREE.Vector3(p.pos[0], p.pos[2], -p.pos[1]), min: new THREE.Vector3(p.box[0], p.box[2], -p.box[4]), max: new THREE.Vector3(p.box[3], p.box[5], -p.box[1]) }; }) : [];
function probeFor(x, y) {                         // the room you stand in (the smallest zone that holds you), else the nearest probe
  let best = null;
  for (const p of PROBES) if (x >= p.zone[0] && x <= p.zone[2] && y >= p.zone[1] && y <= p.zone[3] && (!best || p.area < best.area)) best = p;
  if (best) return best;
  let nd = 1e9; for (const p of PROBES) { const d = Math.hypot(p.x - x, p.y - y); if (d < nd) { nd = d; best = p; } }
  return best;
}
function probeApply(p, tex) {
  probeCur = p; PU.uBoxMin.value.copy(p.min); PU.uBoxMax.value.copy(p.max); PU.uProbePos.value.copy(p.pos); PU.uProbeMean.value = Math.max(.05, p.mean);
  for (const { m, k } of PROBE_MATS) { m.envMap = tex; m.envMapIntensity = p.kp * k; }
}
function probeLoad(p) {
  if (probeCache.has(p.id)) return Promise.resolve(probeCache.get(p.id));
  // decoded off the main thread (an <img> is decoded at upload, inside the frame); laptops and phones take the panorama at half size
  const small = L.PJ.w && L.PJ.w > PROBE_W ? { resizeWidth: PROBE_W, resizeHeight: PROBE_W / 2, resizeQuality: 'high' } : {};
  return fetch(p.url).then(r => r.blob()).then(b => createImageBitmap(b, { imageOrientation: 'flipY', ...small })).then(bmp => {
    if (probeCache.has(p.id)) { bmp.close(); return probeCache.get(p.id); }
    const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; t.needsUpdate = true;
    const rt = pmrem.fromEquirectangular(t); t.dispose(); bmp.close(); probeCache.set(p.id, rt.texture); rt.texture.userData.rt = rt;
    if (probeCache.size > PROBE_CACHE) for (const [id, tx] of probeCache) { if (probeCur && id === probeCur.id || id === p.id) continue; tx.userData.rt.dispose(); probeCache.delete(id); break; }
    return rt.texture; }).catch(e => { console.warn('probe', p.room, e); return null; });
}
let probeT = 0, probeNext = null, probeIdle = 0;          // probeNext = { p, tex }: loaded, waiting for the fade-out to finish
function probes(dt) {
  if (!PROBES.length) return;
  const g = PU.uProbeGain;                             // reflections dip for a quarter second while the probe changes: no pop at doorways
  if (probeNext) { g.value = Math.max(0, g.value - dt / .12); if (g.value === 0) { probeApply(probeNext.p, probeNext.tex); probeNext = null; } }
  else if (g.value < 1) g.value = Math.min(1, g.value + dt / .25);
  if ((probeT -= dt) > 0) return; probeT = .2;
  const p = probeFor(P.x, P.y);
  if (p && p !== probeCur && p !== probeWant && !(probeNext && probeNext.p === p)) {
    probeWant = p; probeLoad(p).then(tex => { if (tex && probeWant === p) probeNext = { p, tex }; if (probeWant === p) probeWant = null; }); return; }
  // standing still: prefilter the nearest probes not yet cached, so the next doorway is instant
  probeIdle = Math.hypot(P.vx, P.vy) < .05 ? probeIdle + .2 : 0;
  if (probeIdle > .6 && !probeWant && !probeNext) {
    let best = null, bd = 12; for (const q of PROBES) { if (probeCache.has(q.id)) continue; const d = Math.hypot(q.x - P.x, q.y - P.y); if (d < bd) { bd = d; best = q; } }
    if (best && probeCache.size < PROBE_CACHE) { probeIdle = .3; probeLoad(best); }
  }
}
// ---------------------------------------------------------------- player
const ST = META.start || { x: 0, y: 0, az: 0, eye: 1.6 }, EYE = ST.eye || 1.6;
const P = { x: ST.x, y: ST.y, yaw: 0, pitch: -.04, tyaw: 0, tpitch: -.04, bob: 0, vx: 0, vy: 0 };
const setYawFromAz = az => { P.yaw = P.tyaw = -az * Math.PI / 180; }; setYawFromAz(ST.az);          // az 0 looks +y, -90 looks -x
const nearestFree = (x, y) => { const m = RAD + .06; if (freeAt(x, y, m)) return [x, y];
  for (let r = .1; r <= 2.5; r += .1) for (let a = 0; a < 6.283; a += .1 / r) { const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (freeAt(px, py, m)) return [px, py]; } return [x, y]; };
// (the doors are not in the grid, so REACH below holds every room, whatever is open or closed at the moment)
[P.x, P.y] = nearestFree(P.x, P.y);
// where the walker can get to from the start (its own radius, not the grid's bare cells): tap-to-walk only ever aims there, so a tap
// on a sofa never picks the gap behind it
const REACH = new Uint8Array(G.w * G.h);
{ const lim = (RAD + .01) * G.res + .5, q0 = (G.h - 1 - Math.floor((P.y - G.y0) * G.res)) * G.w + Math.floor((P.x - G.x0) * G.res), st = [q0]; REACH[q0] = 1;
  while (st.length) { const q = st.pop(), i = q % G.w; for (const n of [q - 1, q + 1, q - G.w, q + G.w]) {
    if (n < 0 || n >= REACH.length || REACH[n] || G.D[n] < lim || Math.abs(n % G.w - i) > 1) continue; REACH[n] = 1; st.push(n); } } }
const reach = (x, y) => { const i = Math.floor((x - G.x0) * G.res), j = G.h - 1 - Math.floor((y - G.y0) * G.res); return i >= 0 && j >= 0 && i < G.w && j < G.h && REACH[j * G.w + i] === 1; };
// thru: there is floor to walk on both sides of the door. Only such a door opens by walking at it (a door onto nothing still answers a tap)
for (const D of DOORS) { const s = doorSeg(D, 0, [0, 0, 0, 0]), mx = (s[0] + s[2]) / 2, my = (s[1] + s[3]) / 2, len = Math.hypot(s[2] - s[0], s[3] - s[1]) || 1, nx = -(s[3] - s[1]) / len, ny = (s[2] - s[0]) / len;
  const side = k => [.3, .45, .6, .8].some(q => reach(mx + nx * q * k, my + ny * q * k)); D.thru = side(1) && side(-1); }
const keys = {}; let drag = null, started = false;
const joy = document.getElementById('joy'), knob = joy.querySelector('i'); const J = { x: 0, y: 0, id: null, cx: 0, cy: 0, t: 0, mx: 0 };
const JR = 58;                                   // joystick radius (px)
let hintT = 0, hintHold = 0; const hideHint = force => { if (!failed && (force === true || performance.now() > hintHold)) hintEl.classList.remove('on'); };
// a short line in the hint bar; it stays at least 1.8 s even while keys are held (every key repeat hides the hint otherwise)
const say = (txt, ms = 2400) => { if (failed) return; hintEl.textContent = txt; hintEl.classList.add('on'); hintHold = performance.now() + 1800; clearTimeout(hintT); hintT = setTimeout(() => hideHint(true), ms); };
function joyMove(e) {
  const dx = (e.clientX - J.cx) / JR, dy = (e.clientY - J.cy) / JR, l = Math.hypot(dx, dy) || 1e-6; J.mx = Math.max(J.mx, l * JR);
  const m = Math.max(0, Math.min(1, (Math.min(l, 1) - .12) / .88));          // small dead zone, full speed at the rim
  J.x = dx / l * m; J.y = dy / l * m; const kl = Math.min(l, 1); knob.style.transform = `translate(${dx / l * kl * JR * .62}px,${dy / l * kl * JR * .62}px)`;
}
function attachInput() {
  addEventListener('keydown', e => { keys[e.code] = true; hideHint(); });
  addEventListener('keyup', e => keys[e.code] = false);
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  canvas.addEventListener('pointerdown', e => {
    hideHint();
    if (e.pointerType === 'touch' && J.id === null) {
      // phones and tablets: the stick is on screen from the start, bottom left; a touch on it (or just around it) takes it, any other
      // touch looks around or taps. Touch screens of laptops keep the stick that appears under the thumb on the left of the screen
      const fixed = document.body.classList.contains('touch'), r = fixed ? joy.getBoundingClientRect() : null;
      const cx = fixed ? r.left + r.width / 2 : e.clientX, cy = fixed ? r.top + r.height / 2 : e.clientY;
      if (fixed ? Math.hypot(e.clientX - cx, e.clientY - cy) < JR * 1.45 : e.clientX < innerWidth * .45) {
        J.id = e.pointerId; J.cx = cx; J.cy = cy; J.t = performance.now(); J.mx = 0; J.x = J.y = 0; J.fixed = fixed;
        if (fixed) joyMove(e); else { joy.style.left = cx + 'px'; joy.style.top = cy + 'px'; knob.style.transform = ''; }
        joy.classList.add('on'); try { canvas.setPointerCapture(e.pointerId); } catch (_) {} stopAuto(); return;
      }
    }
    if (drag) return;
    HOV.xy = null; if (HOV.on) { HOV.on = false; canvas.style.cursor = ''; }
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, t: performance.now(), mx: 0 }; canvas.classList.add('drag'); try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId === J.id) { joyMove(e); return; }
    if (!drag && e.pointerType === 'mouse') { HOV.xy = [e.clientX, e.clientY]; return; }
    if (!drag || e.pointerId !== drag.id) return; const k = (e.pointerType === 'touch' ? .0048 : .0038);
    drag.mx += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y);
    P.tyaw += (e.clientX - drag.x) * k; P.tpitch = Math.max(-1.2, Math.min(1.2, P.tpitch + (e.clientY - drag.y) * k)); drag.x = e.clientX; drag.y = e.clientY; });
  const endPtr = e => {
    if (e.pointerId === J.id) { const tap = !J.fixed && J.mx < 8 && performance.now() - J.t < 300; J.id = null; J.x = J.y = 0; knob.style.transform = ''; joy.classList.remove('on'); if (tap) tapAt(e); return; }
    if (drag && e.pointerId === drag.id) { if (drag.mx < 7 && performance.now() - drag.t < 350) tapAt(e); drag = null; canvas.classList.remove('drag'); }
  };
  canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', endPtr);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
}
// ---------------------------------------------------------------- walk-to (tap the floor or a piece of furniture)
const ray = new THREE.Raycaster();
const DOOR_REACH = 2.5;                           // a door answers a tap from this far (plan metres); from farther the tap walks to it
// what a tap or the mouse lands on: the first thing that is not clear glass; a door within reach counts even when it is glass
function pick(cx, cy) {
  cam.updateMatrixWorld(); ray.far = Infinity; ray.setFromCamera(new THREE.Vector2(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1), cam);
  for (const h of ray.intersectObject(root, true)) {
    if (!h.object.visible) continue; const D = h.object.userData.door;
    if (D && Math.hypot(h.point.x - P.x, -h.point.z - P.y) <= DOOR_REACH) return { D, h };
    if (h.object.material && h.object.material.transparent) continue; return { h };
  }
  return null;
}
// a room plaque in front of whatever else the ray meets (pick has just aimed the ray)
const plaqueAt = r => { const q = PLQ.hit(ray); return q && (!r || q.distance < r.h.distance + .05) ? q.plaque : null; };
function lookTo(f) { const dx = f.x - P.x, dy = f.y - P.y; let da = Math.atan2(-dx, dy) - P.tyaw; da = Math.atan2(Math.sin(da), Math.cos(da)); P.tyaw += da;
  P.tpitch = Math.max(-.09, Math.min(.09, Math.atan2(f.h - EYE, Math.hypot(dx, dy) || 1))); }      // nearly level: the walls stay upright
// tapped a plaque: walk up to it and turn to read it (already in front of it: just turn)
function readPlaque(p) {
  stopAuto(); let sx = p.x + p.nx * READ, sy = p.y + p.ny * READ;
  // the place to read it from: straight in front; where furniture stands there, the nearest free floor a little back or to one side
  find: for (const d of [READ, .95, 1.2, 1.5]) for (const o of [0, -.2, .2, -.4, .4, -.6, .6]) { const x = p.x + p.nx * d - p.ny * o, y = p.y + p.ny * d + p.nx * o;
    if (freeS(x, y, RAD + .06) && reach(x, y)) { sx = x; sy = y; break find; } }
  if (Math.hypot(sx - P.x, sy - P.y) > .3 && walkTo(sx, sy)) AUTO.face = p; else lookTo(p);
}
function tapAt(e) {
  const r = pick(e.clientX, e.clientY), pl = plaqueAt(r); if (pl) { readPlaque(pl); return; }
  if (!r) return;
  if (r.D) { stopAuto(); DTIP.done = true; doorGo(r.D, !r.D.to, 'tap'); return; }
  AUTO.face = null; walkTo(r.h.point.x, -r.h.point.z);
}
// desktop: the pointer shows which door a click would move. The door meshes are tried first (a few hundred triangles); the whole
// model is only searched, for something in front of the door, while the mouse is on one
const HOV = { xy: null, t: 0, on: false }; const DMESH = []; for (const D of DOORS) DMESH.push(...D.meshes);
function hover(dt) {
  if (!HOV.xy || (HOV.t -= dt) > 0) return; HOV.t = .12; let on = false;
  if (!drag && (DMESH.length || PLQ.meshes.length)) { cam.updateMatrixWorld(); ray.far = Infinity; ray.setFromCamera(new THREE.Vector2(HOV.xy[0] / innerWidth * 2 - 1, -(HOV.xy[1] / innerHeight) * 2 + 1), cam);
    if (ray.intersectObjects(DMESH, false).length) { const r = pick(HOV.xy[0], HOV.xy[1]); on = !!(r && r.D); }
    if (!on && PLQ.meshes.length && PLQ.hit(ray)) on = !!plaqueAt(pick(HOV.xy[0], HOV.xy[1])); }
  if (on !== HOV.on) { HOV.on = on; canvas.style.cursor = on ? 'pointer' : ''; }
}
const AUTO = { path: null, i: 0, stuck: 0, lastD: 0, goal: null, replan: 0, face: null };      // face: the plaque to turn to on arrival
const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
const ring = new THREE.Mesh(new THREE.RingGeometry(.16, .21, 40), ringMat); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 5; ring.visible = false; scene.add(ring);
function stopAuto() { AUTO.path = null; AUTO.replan = 0; AUTO.face = null; }
function walkTo(tx, ty, M_ = 5, PRAD = RAD + .08, C = .1) { // M_: search margin around start and goal, widened when the way round leaves that box; PRAD: planning clearance
  // C: planning cells, finer than the narrowest doorway's free strip (and half that for the last try, see below)
  const x0 = Math.min(P.x, tx) - M_, y0 = Math.min(P.y, ty) - M_, nx = Math.ceil((Math.max(P.x, tx) + M_ - x0) / C), ny = Math.ceil((Math.max(P.y, ty) + M_ - y0) / C);
  const cache = new Int8Array(nx * ny).fill(-1);
  // plan with a margin (the walk itself uses RAD) so a planned path never grazes a jamb; a doorway narrower than that margin is retried tight
  // doors: an open leaf is an obstacle where it stands; a closed one is no obstacle at all (the walk opens it on the way, and the
  // path is planned again around the leaf once it is on its way open)
  const fp = (x, y) => { if (!freeS(x, y, PRAD)) return false; for (const D of DOORS) if (D.to === 1 && segD(D.so, x, y) < PRAD + D.th / 2) return false; return true; };
  const si = Math.floor((P.x - x0) / C), sj = Math.floor((P.y - y0) / C);
  const ok = (i, j) => { if (i < 0 || j < 0 || i >= nx || j >= ny) return false; const k = j * nx + i;
    if (cache[k] < 0) { const x = x0 + (i + .5) * C, y = y0 + (j + .5) * C; cache[k] = (Math.abs(i - si) <= 2 && Math.abs(j - sj) <= 2 ? freeS(x, y) : fp(x, y)) ? 1 : 0; }   // near the start: the walker's own radius
    return cache[k] === 1; };
  // goal: the free cell nearest the tapped point (furniture / walls: stop next to it)
  let gi = Math.floor((tx - x0) / C), gj = Math.floor((ty - y0) / C), best = null;
  for (let r = 0; r <= Math.round(1.4 / C) && !best; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !ok(gi + di, gj + dj) || !reach(x0 + (gi + di + .5) * C, y0 + (gj + dj + .5) * C)) continue; const d = Math.hypot(di, dj); if (!best || d < best[2]) best = [gi + di, gj + dj, d]; }
  if (!best) return false; gi = best[0]; gj = best[1];
  // A* (octile)
  const N = nx * ny, g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N); const start = sj * nx + si; g[start] = 0;
  const hf = (i, j) => { const dx = Math.abs(i - gi), dy = Math.abs(j - gj); return Math.max(dx, dy) + .414 * Math.min(dx, dy); };
  const H = [[hf(si, sj), si, sj]];               // binary heap of [f, i, j]
  const push = v => { H.push(v); let c = H.length - 1; while (c) { const p_ = (c - 1) >> 1; if (H[p_][0] <= H[c][0]) break; [H[p_], H[c]] = [H[c], H[p_]]; c = p_; } };
  const pop = () => { const top = H[0], last = H.pop(); if (H.length) { H[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < H.length && H[l][0] < H[m][0]) m = l; if (r < H.length && H[r][0] < H[m][0]) m = r; if (m === c) break; [H[m], H[c]] = [H[c], H[m]]; c = m; } } return top; };
  let found = false, it = 0;
  while (H.length && it++ < 700000) {
    const [, ci, cj] = pop(); const ck = cj * nx + ci; if (closed[ck]) continue; closed[ck] = 1;
    if (ci === gi && cj === gj) { found = true; break; }
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const ni = ci + di, nj = cj + dj; if (!ok(ni, nj)) continue;
      if (di && dj && (!ok(ci + di, cj) || !ok(ci, cj + dj))) continue;
      const nk = nj * nx + ni, ng = g[ck] + (di && dj ? 1.414 : 1);
      if (ng < g[nk]) { g[nk] = ng; from[nk] = ck; push([ng + hf(ni, nj), ni, nj]); }
    }
  }
  if (!found) { if (C < .06) return false; if (M_ < 30) return walkTo(tx, ty, 30, PRAD); if (PRAD > RAD + .02) return walkTo(tx, ty, 30, RAD + .01);   // tight retry: a door free for the walker but not for the margin
    return walkTo(tx, ty, 8, RAD + .01, .05); }        // last: half-size cells, for a way left only a hand wide (past the end of an open leaf)
  let pts = []; for (let k = gj * nx + gi; k !== -1 && k !== start; k = from[k]) pts.push([x0 + (k % nx + .5) * C, y0 + (Math.floor(k / nx) + .5) * C]);
  pts.reverse();
  // smooth: keep a point only when the straight line to the next one would hit something
  const los = (a, b) => { const Ln = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(Ln / .05); for (let q = 1; q <= n; q++) if (!fp(a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n)) return false; return true; };
  const sm = []; let cur = [P.x, P.y], q = 0;
  while (q < pts.length) { let far = q; for (let r = pts.length - 1; r > q; r--) if (los(cur, pts[r])) { far = r; break; } sm.push(pts[far]); cur = pts[far]; q = far + 1; }
  if (!sm.length) return false;                 // tapped where you already stand: nothing to walk
  AUTO.path = sm; AUTO.i = 0; AUTO.stuck = 0; AUTO.lastD = 1e9; AUTO.goal = [tx, ty]; AUTO.replan = 0;
  const end = sm[sm.length - 1]; ring.position.set(end[0], .02, -end[1]); ringMat.opacity = .85; ring.visible = true; return true;
}
// ---------------------------------------------------------------- movement
// ---- doors in the walk. The rules, in the order they matter:
//   a leaf blocks where it stands (a closed door closes its opening, an open one is a thin wall);
//   whoever overlaps a leaf (it swung over them, or they were put there) may always step away from it: nobody is ever shut in;
//   walking into a closed door opens it; a door never closes onto the visitor (asked to, it refuses; already closing, it opens again);
//   a door that opens towards the visitor waits a moment while they step out of its way (stepAside), then swings.
let hitDoor = null, nudged = false;              // the door that stopped the last tryMove; a door moved the walker this step
function doorOK(x, y) {
  for (const D of DOORS) {
    if (D.kind === 'slide' && D.t === 1 && D.to === 1) continue;     // a sliding leaf fully open is parked along a fixed pane or inside its wall: the grid already keeps the walker off that, and the leaf's end must not narrow the way through
    const d1 = segD(D.s, x, y);
    if (d1 >= D.R) {                             // clear of the leaf; but not into the way of a door that is swinging open
      if (D.to > D.t && sweepD(D, x, y, D.t, 1) < D.R && sweepD(D, P.x, P.y, D.t, 1) >= D.R) { hitDoor = D; return false; }
      continue;
    }
    const d0 = segD(D.s, P.x, P.y); if (d0 < D.R && d1 >= d0 - 1e-6) continue;       // already overlapping it: any step that is not deeper
    hitDoor = D; return false;
  }
  return true;
}
function doorGo(D, open, why) {                   // why: 'tap' | 'walk' | 'api'. False when it must not move.
  const to = open ? 1 : 0; if (D.to === to) return true;
  if (!to) { const dm = sweepD(D, P.x, P.y, D.t, 0);          // closing: refused when the leaf would come at the visitor (not when it swings away from them)
    if (dm < D.R + .1 && dm < segD(D.s, P.x, P.y) - .01) { if (why === 'tap') say('ابتعد قليلًا عن الباب ليُغلق'); return false; } }
  D.to = to; D.wait = 0; D.esc = null; D.auto = why === 'walk' && to === 1; D.away = 0; if (AUTO.path) AUTO.replan = 1; return true;
}
const crosses = (ax, ay, bx, by, s) => { const o = (px, py, qx, qy, rx, ry) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  return o(ax, ay, bx, by, s[0], s[1]) !== o(ax, ay, bx, by, s[2], s[3]) && o(s[0], s[1], s[2], s[3], ax, ay) !== o(s[0], s[1], s[2], s[3], bx, by); };
// a spot out of the way of a door that is opening: free floor, a straight free step away, not through the leaf. A step straight
// back from the leaf is tried first (as one steps back to pull a door: the way through stays ahead), then the nearest spot all round
function findEsc(D) {
  const s = D.s, dx = s[2] - s[0], dy = s[3] - s[1], l2 = dx * dx + dy * dy, u = l2 ? Math.max(0, Math.min(1, ((P.x - s[0]) * dx + (P.y - s[1]) * dy) / l2)) : 0;
  const back = Math.atan2(P.y - s[1] - dy * u, P.x - s[0] - dx * u);
  const good = (a, r) => { const c = Math.cos(a), sn = Math.sin(a), x = P.x + c * r, y = P.y + sn * r;
    if (!freeS(x, y, RAD + .02) || crosses(P.x, P.y, x, y, D.s)) return 0; const d = sweepD(D, x, y, D.t, 1); if (d < D.R + .06) return 0;
    let ok = !DOORS.some(E => E !== D && segD(E.s, x, y) < E.R); for (let q = .05; q < r && ok; q += .05) ok = freeS(P.x + c * q, P.y + sn * q, RAD * .8);
    return ok ? d : 0; };
  for (let r = .05; r <= 1.3; r += .05) for (const o of [0, -.2, .2, -.4, .4, -.6, .6]) if (good(back + o, r)) return [P.x + Math.cos(back + o) * r, P.y + Math.sin(back + o) * r];
  for (let r = .05; r <= 1.8; r += .05) { let best = null, bd = 0;
    for (let a = 0; a < 6.283; a += Math.max(.06, .05 / r)) { const d = good(a, r); if (d > bd) { bd = d; best = [P.x + Math.cos(a) * r, P.y + Math.sin(a) * r]; } }
    if (best) return best; }
  return false;
}
function stepAside(D, dt) {
  if (D.esc === null) D.esc = findEsc(D);
  if (!D.esc) return; const dx = D.esc[0] - P.x, dy = D.esc[1] - P.y, d = Math.hypot(dx, dy); if (d < .005) return;
  const st = Math.min(d, 1.9 * dt), nx = P.x + dx / d * st, ny = P.y + dy / d * st;
  if (freeS(nx, ny, RAD * .8)) { P.x = nx; P.y = ny; } P.vx = P.vy = 0; nudged = true;
}
function doorsStep(dt) {
  nudged = false;
  for (const D of DOORS) {
    if (D.auto && D.t === 1 && D.to === 1) {       // a door that opened for the visitor closes once they are well clear of it (2.2 m from the doorway, for 1.5 s)
      D.away = Math.min(segD(D.sc, P.x, P.y), segD(D.s, P.x, P.y)) > 2.2 ? D.away + dt : 0;
      if (D.away > 1.5 && !doorGo(D, 0, 'walk')) D.away = 0; }
    if (D.t === D.to) continue;
    const dir = D.to > D.t ? 1 : -1, tn = Math.max(0, Math.min(1, D.t + dir * dt / D.dur));
    if (dir > 0 && sweepD(D, P.x, P.y, D.t, 1) < D.R + .03) stepAside(D, dt);
    const dn = segD(doorSeg(D, ease(tn), _s), P.x, P.y), hit = dn < D.R && dn < segD(D.s, P.x, P.y) - 1e-5;      // the leaf would touch the visitor (moving away from them is never a hit)
    if (hit && dir < 0) { D.to = 1; D.auto = true; D.away = 0; continue; }                          // closing onto the visitor: it opens again
    if (hit && (D.wait += dt) < (D.esc ? 1.5 : .3)) continue;            // opening onto the visitor: it waits for them to step aside (not for ever)
    D.t = tn; doorSet(D); if (D.t === D.to) { D.wait = 0; D.esc = null; }
  }
}
const doorMoving = () => DOORS.some(D => D.t !== D.to);
// one line of help, once: the first time the visitor stands within reach of a door and looks its way (gone for good once they tap a door)
const DTIP = { done: false, t: 7, touch: false };
function doorTip(dt) {
  if (DTIP.done || (DTIP.t -= dt) > 0) return; DTIP.t = .4; const fx = -Math.sin(P.yaw), fy = Math.cos(P.yaw);
  for (const D of DOORS) { const mx = (D.s[0] + D.s[2]) / 2 - P.x, my = (D.s[1] + D.s[3]) / 2 - P.y, d = Math.hypot(mx, my);
    if (d < 2.2 && d > .3 && (mx * fx + my * fy) / d > .75) { DTIP.done = true; say(DTIP.touch ? 'المس الباب ليُفتح أو يُغلق' : 'انقر على الباب ليُفتح أو يُغلق', 4000); return; } }
}
// true when the open leaves and the walls leave the walker less than 1.5 m2 of floor: the pocket behind a door that opened beside them
function enclosed() {
  const lim = (RAD + .01) * G.res + .5, open = DOORS.filter(D => D.to === 1);
  const ok = q => { if (G.D[q] < lim) return false; const x = G.x0 + (q % G.w + .5) / G.res, y = G.y0 + (G.h - 1 - Math.floor(q / G.w) + .5) / G.res; for (const D of open) if (segD(D.s, x, y) < D.R) return false; return true; };
  const q0 = (G.h - 1 - Math.floor((P.y - G.y0) * G.res)) * G.w + Math.floor((P.x - G.x0) * G.res), seen = new Set(), st = [];
  for (const n of [q0, q0 - 1, q0 + 1, q0 - G.w, q0 + G.w, q0 - G.w - 1, q0 - G.w + 1, q0 + G.w - 1, q0 + G.w + 1]) if (n >= 0 && n < G.D.length && ok(n)) { seen.add(n); st.push(n); }
  while (st.length) { const q = st.pop(), i = q % G.w; for (const n of [q - 1, q + 1, q - G.w, q + G.w]) { if (n < 0 || n >= G.D.length || seen.has(n) || Math.abs(n % G.w - i) > 1 || !ok(n)) continue; seen.add(n); if (seen.size > 600) return false; st.push(n); } }
  return true;
}
// keys / joystick: a closed door the walker is heading for, about a second ahead with nothing in between, opens before they reach it
function doorsToward() {
  const v = Math.hypot(P.vx, P.vy); if (v < .4) return; const ux = P.vx / v, uy = P.vy / v, far = Math.max(1.5, v * .9);
  for (let q = .1; q <= far; q += .05) { const x = P.x + ux * q, y = P.y + uy * q; if (!freeS(x, y, .05)) return;
    for (const D of DOORS) if (D.to === 0 && D.thru && segD(D.s, x, y) < D.th / 2 + .18) doorGo(D, 1, 'walk'); }
}
// walk-to: the closed doors the path crosses in the next 1.4 m start to open before the walker reaches them
function doorsAhead() {
  let px = P.x, py = P.y, left = 1.4;
  for (let i = AUTO.i; i < AUTO.path.length && left > 0; i++) { const w = AUTO.path[i], len = Math.hypot(w[0] - px, w[1] - py), n = Math.ceil(Math.min(len, left) / .05);
    for (let q = 1; q <= n; q++) { const k = Math.min(1, q * .05 / (len || 1)), x = px + (w[0] - px) * k, y = py + (w[1] - py) * k;
      for (const D of DOORS) if (D.to === 0 && segD(D.s, x, y) < D.th / 2 + .06) doorGo(D, 1, 'walk'); }
    left -= len; px = w[0]; py = w[1]; }
}
function tryMove(nx, ny) {
  hitDoor = null;
  if ((freeS(nx, ny) || (!freeS(P.x, P.y) && freeS(nx, ny, RAD * .6))) && doorOK(nx, ny)) { P.x = nx; P.y = ny; return true; }
  const D = hitDoor;
  if (D && D.to === 0) {                          // walked into a closed (or closing) door, heading at it: it opens
    const s = D.s, dx = s[2] - s[0], dy = s[3] - s[1], l2 = dx * dx + dy * dy, u = l2 ? Math.max(0, Math.min(1, ((P.x - s[0]) * dx + (P.y - s[1]) * dy) / l2)) : 0;
    const vx = s[0] + dx * u - P.x, vy = s[1] + dy * u - P.y, mx = nx - P.x, my = ny - P.y;
    if (D.thru && vx * mx + vy * my > .7 * Math.hypot(vx, vy) * Math.hypot(mx, my)) doorGo(D, 1, 'walk');
  } else if (D && D.t === 1 && D.to === 1 && enclosed()) doorGo(D, 0, 'walk');      // shut in behind an open leaf: walking at it pushes it closed (it swings away from them)
  if (nx !== P.x && freeS(nx, P.y) && doorOK(nx, P.y)) { P.x = nx; hitDoor = D; return true; }            // slide along the wall
  if (ny !== P.y && freeS(P.x, ny) && doorOK(P.x, ny)) { P.y = ny; hitDoor = D; return true; }
  hitDoor = D || hitDoor; return false;
}
// one bad frame must never stop the walk: an error in the step is logged once and the walk goes on
const step = dt => { try { stepCore(dt); } catch (e) { stopAuto(); if (!step.err) console.error(e); step.err = 1; } };
const stepCore = dt => {
  doorsStep(dt); hover(dt); if (DOORS.length) doorTip(dt);
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - J.y;
  const s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + J.x;
  if (keys.ArrowLeft) P.tyaw += 1.6 * dt; if (keys.ArrowRight) P.tyaw -= 1.6 * dt;
  const sp = (keys.ShiftLeft || keys.ShiftRight ? 3.0 : 1.7);
  let f_ = f, s_ = s;
  if (f || s || J.id !== null) stopAuto();
  if (AUTO.path && AUTO.replan && !nudged) { const g = AUTO.goal; if (!walkTo(g[0], g[1])) stopAuto(); }      // a door on the way started to move, or moved the walker: plan again
  if (AUTO.path && !AUTO.path[AUTO.i]) stopAuto();   // never steer toward a waypoint that is not there
  if (AUTO.path) doorsAhead();
  if (AUTO.path) {                                     // walk-to: head for the next waypoint, turn the view gently the same way
    const w = AUTO.path[AUTO.i], dx = w[0] - P.x, dy = w[1] - P.y, d = Math.hypot(dx, dy);
    if (d < .12) { AUTO.i++; if (AUTO.i >= AUTO.path.length) { const fc = AUTO.face; stopAuto(); if (fc) { lookTo(fc); P.vx = P.vy = 0; } } }      // stops dead to read: no drifting on into the door beside the sign
    else {
      const az = Math.atan2(-dx, dy); let da = az - P.tyaw; da = Math.atan2(Math.sin(da), Math.cos(da)); P.tyaw += da * Math.min(1, dt * 3.2);
      const fx_ = -Math.sin(P.yaw), fy_ = Math.cos(P.yaw), rx_ = Math.cos(P.yaw), ry_ = Math.sin(P.yaw), sl = Math.min(1, d / .5);
      f_ = (dx * fx_ + dy * fy_) / d * sl; s_ = (dx * rx_ + dy * ry_) / d * sl;
      AUTO.stuck = d < AUTO.lastD - .002 || doorMoving() ? 0 : AUTO.stuck + dt; AUTO.lastD = d;      // waiting for a door is not being stuck
      if (AUTO.stuck > .45) {                     // held by something the smoothed path grazed: plan again from where the walker really stands (seven tries a goal)
        // first ease the walker a hand's width towards the open side (the middle of a narrow doorway), where the new plan has room
        const cl = (x, y) => { const i = Math.floor((x - G.x0) * G.res), j = G.h - 1 - Math.floor((y - G.y0) * G.res); return i < 0 || j < 0 || i >= G.w || j >= G.h ? 0 : G.D[j * G.w + i]; }, e = 1 / G.res;
        // and away from the end of an open leaf it is brushing
        for (let q = 0; q < 6; q++) { let gx = cl(P.x + e, P.y) - cl(P.x - e, P.y), gy = cl(P.x, P.y + e) - cl(P.x, P.y - e), gl = Math.hypot(gx, gy); if (gl) { gx /= gl; gy /= gl; }
          for (const D of DOORS) { if (D.t === 0 || (D.kind === 'slide' && D.t === 1)) continue; const s = D.s, dx = s[2] - s[0], dy = s[3] - s[1], l2 = dx * dx + dy * dy, u = l2 ? Math.max(0, Math.min(1, ((P.x - s[0]) * dx + (P.y - s[1]) * dy) / l2)) : 0;
            const vx = P.x - s[0] - dx * u, vy = P.y - s[1] - dy * u, vl = Math.hypot(vx, vy); if (vl > 1e-4 && vl < D.R + .1) { gx += 2 * vx / vl; gy += 2 * vy / vl; } }
          gl = Math.hypot(gx, gy); if (!gl) break;
          const ax = P.x + gx / gl * .02, ay = P.y + gy / gl * .02; if (!freeS(ax, ay) || !doorOK(ax, ay)) break; P.x = ax; P.y = ay; }
        const g = AUTO.goal, key = g[0] + ',' + g[1]; if (AUTO.tkey !== key) { AUTO.tkey = key; AUTO.tries = 0; }
        if (++AUTO.tries > 7 || !walkTo(g[0], g[1])) { stopAuto(); AUTO.tkey = null; } }
    }
  }
  ringMat.opacity = AUTO.path ? Math.min(.85, ringMat.opacity + dt * 3) : Math.max(0, ringMat.opacity - dt * 2.5); ring.visible = ringMat.opacity > .01;
  const fx = -Math.sin(P.yaw), fy = Math.cos(P.yaw), rx = Math.cos(P.yaw), ry = Math.sin(P.yaw);
  let tvx = (fx * f_ + rx * s_) * sp, tvy = (fy * f_ + ry * s_) * sp; const l = Math.hypot(tvx, tvy); if (l > sp) { tvx *= sp / l; tvy *= sp / l; }
  const a = 1 - Math.exp(-dt * 9); P.vx += (tvx - P.vx) * a; P.vy += (tvy - P.vy) * a;
  if (nudged) P.vx = P.vy = 0;                    // stepping out of a door's way comes first
  else if (!AUTO.path && DOORS.length) doorsToward();
  const moving = Math.hypot(P.vx, P.vy) > .05;
  if (moving) { const n = Math.ceil(Math.hypot(P.vx, P.vy) * dt / .04); for (let i = 0; i < n; i++) if (!tryMove(P.x + P.vx * dt / n, P.y + P.vy * dt / n)) { P.vx *= .5; P.vy *= .5; break; } }
  else { P.vx = P.vy = 0; }
  P.bob += moving ? dt * 7.5 * Math.hypot(P.vx, P.vy) / 1.9 : 0;
  const k = 1 - Math.exp(-dt * 14); P.yaw += (P.tyaw - P.yaw) * k; P.pitch += (P.tpitch - P.pitch) * k;
  if (Math.abs(P.tyaw - P.yaw) < 1e-5) P.yaw = P.tyaw; if (Math.abs(P.tpitch - P.pitch) < 1e-5) P.pitch = P.tpitch;      // settle exactly, so the still view can refine
  probes(dt); if ((plqT -= dt) < 0) { plqT = .25; if (PLQ.near(P.x, P.y)) FX.touch(); }
};
function place() { cam.position.set(P.x, EYE + Math.sin(P.bob) * .018, -P.y); cam.rotation.set(P.pitch, P.yaw, 0); }
const tp = (x, y, az = 0, pitch = -.04) => { stopAuto(); P.x = x; P.y = y; P.vx = P.vy = 0; P.bob = 0; setYawFromAz(az); P.pitch = P.tpitch = pitch; };
FX.setup(L); FX.bind({ P, PU });
// ---------------------------------------------------------------- room plaques (plaques.js): not in the bake, lit by their own wall
let PLQ = { list: [], meshes: [], hit: () => null, near: () => false }, plqT = 0;
// ---------------------------------------------------------------- warm-up
phase(.93, .995); await new Promise(r => setTimeout(r, 40));          // let the page paint before the long synchronous compile
scene.traverse(o => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { for (const k of ['map', 'lightMap', 'normalMap', 'roughnessMap']) if (m[k]) renderer.initTexture(m[k]); }); });
if (PROBES.length) { const p0 = probeFor(P.x, P.y); if (p0) { const t0 = await probeLoad(p0); if (t0) probeApply(p0, t0); } }
if (QS.get('plaques') !== '0') try { PLQ = await addPlaques({ THREE, scene, root, renderer, HDR: FX.HDR, MOB }); } catch (e) { console.warn('plaques', e); }
const onResize = () => { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = lensFov(innerWidth < innerHeight ? 80 : 70); cam.updateProjectionMatrix(); preN = 0; };
let preN = 0; onResize(); addEventListener('resize', onResize);
place(); renderer.compile(scene, cam);
// draw EVERY mesh once before the tour opens (culling off): Chrome on Windows (ANGLE / Direct3D) builds each shader on its first draw,
// and on an integrated GPU that took seconds per new material in the walk. Done here, the walk itself never stalls on a shader.
{ const fc = []; scene.traverse(o => { if (o.frustumCulled) { fc.push(o); o.frustumCulled = false; } }); const rv = ring.visible; ring.visible = true; FX.render(1 / 30); ring.visible = rv; for (const o of fc) o.frustumCulled = true; }
FX.render(1 / 30);
// ---------------------------------------------------------------- loop
let last = performance.now(), slowT = 0, slowN = 0, slowSum = 0, RUN0 = 0;
const PRE_FRAMES = FX.ACC_MAX + 8;               // before startTour(): the start view is drawn until it has refined, then the page idles
function frame(now) { requestAnimationFrame(frame); const raw = (now - last) / 1000; const dt = Math.min(.05, raw); last = now;
  if (failed) return;
  if (!started) { if (preN < PRE_FRAMES) { preN++; place(); FX.render(dt); } return; }
  if (!RUN0) RUN0 = performance.now();
  if (raw < .5 && performance.now() - RUN0 > 6000) { slowSum += raw; slowN++; slowT += raw; if (slowT > 2.5) { const avg = slowSum / slowN; slowT = slowSum = slowN = 0;      // long frames: render fewer pixels
    if (avg > .036 && PR > .8) { PR = Math.max(.8, PR - .2); renderer.setPixelRatio(PR); renderer.setSize(innerWidth, innerHeight, false); } } }
  step(dt); place(); FX.render(dt); }
requestAnimationFrame(frame);
// ---------------------------------------------------------------- hooks
T.start = () => {
  if (started) return; started = true; attachInput();
  const [sx, sy] = nearestFree(ST.x, ST.y); tp(sx, sy, ST.az);
  const touch = MOB || matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('touch', touch);
  hintEl.textContent = touch ? 'حرّك العصا للمشي · اسحب الشاشة للتلفّت · المس الأرض لتمشي إليها' : 'اسحب للتلفّت · W A S D أو الأسهم للمشي · انقر على الأرض للذهاب إليها';
  DTIP.touch = touch; DTIP.t = 7;                 // the door tip waits for this line to go
  hintEl.classList.add('on'); clearTimeout(hintT); hintT = setTimeout(hideHint, 6000);
};
// debug / QA: the page's rAF may be throttled in a background pane; drive with __walk.step(dt) loops and __walk.draw()
const draw = (dt = 1 / 30) => { place(); FX.render(dt); };
const doorInfo = D => ({ name: D.name, kind: D.kind, state: D.t === D.to ? (D.to ? 'open' : 'closed') : D.to ? 'opening' : 'closing', t: +D.t.toFixed(3), thru: D.thru });
window.__walk = window.tourDebug = { FX, P, L, G, META, keys, step, place, draw, tp, walkTo, AUTO, tryMove, freeAt, freeS, freeLevel: (x, y, rad) => freeAt(x, y, rad), nearestFree, reach, RAD,
  // doors: the list (t: 0 closed .. 1 open); door(name) toggles, door(name, true | false) opens / closes, door(name, open, true) at once.
  // Returns the door's entry, false when it refuses (it would close onto the walker), null for an unknown name. pick(x, y): what a tap there lands on.
  get doors() { return DOORS.map(doorInfo); }, DOORS, doorsStep, pick, enclosed, get plaques() { return PLQ; }, readPlaque,
  door: (name, open, now) => { const D = DOORS.find(d => d.name === name); if (!D) return null; if (!doorGo(D, open === undefined ? !D.to : !!open, 'api')) return false;
    if (now) { D.t = D.to; doorSet(D); } return doorInfo(D); },
  renderer, scene, cam, ktx2, TIER, GPU, get PR() { return PR; }, PROBES, PROBE_MATS, PU, probeFor, get probe() { return probeCur; }, get started() { return started; },
  // settle(n): n still frames (the refine accumulates), for a clean screenshot
  settle: (n = FX.ACC_MAX + 2) => { for (let i = 0; i < n; i++) draw(.05); return FX.accN; },
  // route([[x, y], ...]): walk straight lines with tryMove in 4 cm steps, as a visitor would; reports where it stops short
  // Doors move in walking time (1.7 m/s). A leg stopped by a door that then opens waits for it and goes on, and lists it in "opened";
  // wait = false: no waiting, the leg just reports where the door stopped it ("door").
  route: (pts, stepLen = .04, wait = true) => { const out = [];
    for (const [tx, ty] of pts) { let n = 0, ok = true, door; const opened = [];
      while (Math.hypot(tx - P.x, ty - P.y) > stepLen) { const d = Math.hypot(tx - P.x, ty - P.y), ox = P.x, oy = P.y;
        const moved = tryMove(P.x + (tx - P.x) / d * stepLen, P.y + (ty - P.y) / d * stepLen), D = hitDoor;
        if (wait && doorMoving()) doorsStep(stepLen / 1.7);
        if (!moved || Math.hypot(tx - P.x, ty - P.y) > d - stepLen * .2 || ++n > 4000) {
          if (!nudged) { P.x = ox; P.y = oy; }
          if (D && wait && D.to === 1 && D.t < 1 && !opened.includes(D.name)) { opened.push(D.name); for (let k = 0; k < 400 && D.t !== D.to; k++) doorsStep(.02); continue; }
          if (D) door = D.name; ok = false; break; } }
      out.push({ to: [tx, ty], at: [+P.x.toFixed(2), +P.y.toFixed(2)], ok, ...(opened.length ? { opened } : {}), ...(door ? { door } : {}) }); if (!ok) break; }
    return out; } };
clearInterval(phaseT); isReady = true; setProg(1);
if (T.resolve) T.resolve(window.__walk);
dispatchEvent(new CustomEvent('tourready'));
if (QS.get('auto') === '1') { const intro = document.getElementById('intro'); if (intro && !intro.children.length) intro.style.display = 'none'; T.start(); }
}
boot().catch(e => { clearInterval(phaseT); fail('تعذّر تحميل الجولة — أعد فتح الصفحة', e); });
