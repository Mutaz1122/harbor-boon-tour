// fx.js: the camera, light and finish layer of the walk (copied from advances-office/walk/fx_v2.js; the live sun, the wallpaper and
// the two-storey parts are gone: this flat is a night interior, all of its light is in the bake).
// The scene renders into a half-float target in scene light units; this module turns it into a photograph:
//   camera model (metered exposure that eases between rooms, AgX, contrast about mid-grey, dither), bicubic lightmaps, roughness
//   variation on glossy surfaces, "refine when still" (jittered frames accumulate while the visitor stands), a planar mirror on the
//   polished floor, small-radius ambient occlusion and bloom (desktop tier), the floor's direction map (the baked light knows
//   where it comes from, so the tile joints show relief), and true wall mirrors (the nearest one in view is drawn as a real reflection).
// Every feature can be switched off from the address bar to compare: ?mirror=0&wmirror=0&ao=0&bloom=0&refine=0&meter=0&dir=0&wear=0&bicubic=0
import * as THREE from './lib187/three.module.js';
import { GTAOPass } from './lib187/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from './lib187/addons/postprocessing/UnrealBloomPass.js';

const Q = new URLSearchParams(location.search);
const flag = (k, d) => (Q.has(k) ? Q.get(k) !== '0' : d);
const num = (k, d) => (Q.has(k) ? +Q.get(k) : d);

// ------------------------------------------------------------------ GLSL
const NOISE_GLSL = `
float fxHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float fxNoise( vec3 x ) { vec3 i = floor( x ); vec3 f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( mix( fxHash( i ), fxHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( fxHash( i + vec3( 0, 1, 0 ) ), fxHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
		mix( mix( fxHash( i + vec3( 0, 0, 1 ) ), fxHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( fxHash( i + vec3( 0, 1, 1 ) ), fxHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
`;
// B-spline bicubic from four bilinear taps (Sigg and Hadwiger): smooths the texel steps and the last of the bake noise
const BICUBIC_GLSL = `
vec4 fxCubic( float v ) { vec4 n = vec4( 1.0, 2.0, 3.0, 4.0 ) - v; vec4 s = n * n * n; float x = s.x; float y = s.y - 4.0 * s.x; float z = s.z - 4.0 * s.y + 6.0 * s.x;
	return vec4( x, y, z, 6.0 - x - y - z ) * ( 1.0 / 6.0 ); }
vec4 fxBicubic( sampler2D tex, vec2 uv ) {
	vec2 ts = vec2( textureSize( tex, 0 ) ); vec2 inv = 1.0 / ts; uv = uv * ts - 0.5; vec2 f = fract( uv ); uv -= f;
	vec4 xc = fxCubic( f.x ), yc = fxCubic( f.y ); vec4 c = uv.xxyy + vec2( -0.5, 1.5 ).xyxy;
	vec4 s = vec4( xc.xz + xc.yw, yc.xz + yc.yw ); vec4 o = ( c + vec4( xc.yw, yc.yw ) / s ) * inv.xxyy;
	vec4 s0 = texture2D( tex, o.xz ), s1 = texture2D( tex, o.yz ), s2 = texture2D( tex, o.xw ), s3 = texture2D( tex, o.yw );
	float sx = s.x / ( s.x + s.y ), sy = s.z / ( s.z + s.w );
	return mix( mix( s3, s2, sx ), mix( s1, s0, sx ), sy ); }
`;
// direction maps: three low-resolution bakes with the shading normal tilted to the Half-Life 2 basis, stored as ratios to their mean.
// For the normal map's own (tangent space) normal, the weighted ratio says how much more or less light that facet receives.
const DIR_GLSL = `
	#if defined( USE_DIRMAP ) && defined( USE_NORMALMAP_TANGENTSPACE )
	{
		vec3 nb_ = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0; nb_.xy *= abs( normalScale ); nb_ = normalize( nb_ );
		vec3 r_ = texture2D( uDirMap, vLightMapUv ).rgb * 2.0;
		vec3 w_ = max( vec3( dot( nb_, vec3( -0.4082483, -0.7071068, 0.5773503 ) ), dot( nb_, vec3( -0.4082483, 0.7071068, 0.5773503 ) ), dot( nb_, vec3( 0.8164966, 0.0, 0.5773503 ) ) ), 0.0 );
		w_ *= w_;
		lightMapIrradiance *= clamp( mix( 1.0, dot( w_, r_ ) / max( w_.x + w_.y + w_.z, 1e-4 ), uDirK ), 0.3, 2.5 );
	}
	#endif
`;
const MIRROR_GLSL = `
	vec3 ibl_ = iblRadiance * pOcc_ * uProbeGain;
	#ifdef USE_MIRROR
	if ( uMirrorOn > 0.5 && abs( vWPos.y - uMirrorY ) < 0.06 ) {
		vec4 mc_ = uMirrorMatrix * vec4( vWPos, 1.0 );
		vec2 muv_ = mc_.xy / mc_.w + ( normal.xy - normalize( vNormal ).xy ) * 0.05;
		vec3 mr_ = textureLod( uMirror, muv_, uMirrorLod * material.roughness ).rgb;
		float e_ = smoothstep( 0.0, 0.04, muv_.x ) * smoothstep( 1.0, 0.96, muv_.x ) * smoothstep( 0.0, 0.04, muv_.y ) * smoothstep( 1.0, 0.96, muv_.y ) * step( 0.0, mc_.w );
		ibl_ = mix( ibl_, mr_ * uProbeGain, e_ );
	}
	#endif
	radiance += ibl_;
`;
const QUAD_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

export function createFX({ renderer, scene, cam, TIER, MOB }) {
	const OPT = {
		mirror: flag('mirror', TIER === 'desktop'), wmirror: flag('wmirror', TIER !== 'phone'), ao: flag('ao', TIER === 'desktop'), bloom: flag('bloom', TIER === 'desktop'),
		refine: flag('refine', true), dyn: num('dyn', TIER === 'desktop' ? 1 : TIER === 'laptop' ? .6 : .72), meter: flag('meter', true), dir: flag('dir', true), wear: flag('wear', true), bicubic: flag('bicubic', true),
	};
	const GRADE = { exposure: num('ev', 1.15), contrast: num('contrast', 1.18), saturation: num('sat', 1.0), meterK: num('meterk', .94), lcal: num('lcal', -1.6), tau: 1.2 };
	const HDR = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
	const size = new THREE.Vector2(1, 1);
	const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
	const qScene = new THREE.Scene(); qScene.add(quad);
	const drawQuad = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(qScene, quadCam); };
	const RT = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });

	// ---------------------------------------------------------------- render targets
	const samples = TIER === 'desktop' ? 4 : 0;
	const rtMain = RT(1, 1, OPT.ao ? { depthBuffer: true, samples, depthTexture: new THREE.DepthTexture(1, 1) } : { depthBuffer: true, samples });
	// motion target: while the camera moves the scene is drawn at OPT.dyn of full size and upscaled; still frames go back to full size and refine
	const rtLow = OPT.dyn < 1 ? RT(1, 1, { depthBuffer: true }) : null;
	const acc = [RT(1, 1), RT(1, 1)]; let accI = 0, accN = 0; const ACC_MAX = MOB ? 8 : 16;
	const meterRT = RT(64, 36, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
	const avgRT = RT(1, 1), adapt = [RT(1, 1), RT(1, 1)]; let adI = 0, adFirst = 1;
	const mirrorRT = OPT.mirror ? RT(1, 1, { depthBuffer: true, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }) : null;
	const wallRT = OPT.wmirror && HDR ? RT(1, 1, { depthBuffer: true }) : null;

	// ---------------------------------------------------------------- passes
	const accMat = new THREE.ShaderMaterial({ uniforms: { tCur: { value: null }, tPrev: { value: null }, uW: { value: 1 } }, vertexShader: QUAD_VS, depthTest: false, depthWrite: false,
		fragmentShader: 'uniform sampler2D tCur, tPrev; uniform float uW; varying vec2 vUv; void main() { gl_FragColor = mix( texture2D( tPrev, vUv ), texture2D( tCur, vUv ), uW ); }' });
	// meter: log luminance, centre-weighted; windows and glints are held to a ceiling so a bright minority of the frame does not darken the room
	const meterMat = new THREE.ShaderMaterial({ uniforms: { tSrc: { value: null } }, vertexShader: QUAD_VS, depthTest: false, depthWrite: false,
		fragmentShader: `uniform sampler2D tSrc; varying vec2 vUv;
			void main() { vec3 c = vec3( 0.0 );
				for ( int i = 0; i < 4; i ++ ) { vec2 o = ( vec2( float( i & 1 ), float( i >> 1 ) ) - 0.5 ) / vec2( 128.0, 72.0 ); c += texture2D( tSrc, vUv + o ).rgb; }
				float l = clamp( log2( max( dot( c * 0.25, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-4 ) ), -7.0, 1.2 );
				float w = 1.0 - 0.55 * smoothstep( 0.15, 0.75, length( ( vUv - 0.5 ) * vec2( 1.6, 1.0 ) ) );
				gl_FragColor = vec4( l * w, w, 0.0, 1.0 ); }` });
	const avgMat = new THREE.ShaderMaterial({ uniforms: { tMeter: { value: meterRT.texture } }, vertexShader: QUAD_VS, depthTest: false, depthWrite: false,
		fragmentShader: 'uniform sampler2D tMeter; varying vec2 vUv; void main() { vec4 m = textureLod( tMeter, vec2( 0.5 ), 10.0 ); gl_FragColor = vec4( m.x / max( m.y, 1e-4 ), 0.0, 0.0, 1.0 ); }' });
	// exposure eases towards the metered target (log2 domain): partial compensation, at most 1.3 stops either way
	const adaptMat = new THREE.ShaderMaterial({ uniforms: { tAvg: { value: avgRT.texture }, tPrev: { value: null }, uBase: { value: 0 }, uK: { value: GRADE.meterK }, uCal: { value: GRADE.lcal }, uA: { value: 1 }, uOn: { value: 1 } },
		vertexShader: QUAD_VS, depthTest: false, depthWrite: false,
		fragmentShader: `uniform sampler2D tAvg, tPrev; uniform float uBase, uK, uCal, uA, uOn; varying vec2 vUv;
			void main() { float avg = texture2D( tAvg, vec2( 0.5 ) ).r; float t = uBase + uOn * clamp( uK * ( uCal - avg ), -1.5, 1.5 );
				float p = texture2D( tPrev, vec2( 0.5 ) ).r; gl_FragColor = vec4( mix( p, t, uA ), avg, 0.0, 1.0 ); }` });
	const outMat = new THREE.ShaderMaterial({
		uniforms: { tSrc: { value: null }, tAdapt: { value: null }, tAO: { value: null }, uAO: { value: 0 }, uContrast: { value: GRADE.contrast }, uSat: { value: GRADE.saturation },
			uFrame: { value: 0 }, toneMappingExposure: { value: 1 } },
		vertexShader: QUAD_VS, depthTest: false, depthWrite: false, toneMapped: false,
		fragmentShader: `#include <common>
			#include <tonemapping_pars_fragment>
			uniform sampler2D tSrc, tAdapt, tAO; uniform float uAO, uContrast, uSat, uFrame; varying vec2 vUv;
			vec3 fxOETF( vec3 c ) { return mix( c * 12.92, 1.055 * pow( c, vec3( 0.41666 ) ) - 0.055, step( vec3( 0.0031308 ), c ) ); }
			void main() {
				vec3 c = texture2D( tSrc, vUv ).rgb;
				if ( uAO > 0.0 ) c *= mix( 1.0, texture2D( tAO, vUv ).r, uAO );
				c *= exp2( texture2D( tAdapt, vec2( 0.5 ) ).r );
				vec3 m = AgXToneMapping( max( c, 0.0 ) );
				float l = dot( m, vec3( 0.2126, 0.7152, 0.0722 ) ); m = max( mix( vec3( l ), m, uSat ), 0.0 );
				m = min( pow( m / 0.18, vec3( uContrast ) ) * 0.18, 1.0 );
				vec3 o = fxOETF( m );
				float n = fract( sin( dot( gl_FragCoord.xy + uFrame * 7.13, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) + fract( sin( dot( gl_FragCoord.xy * 1.37 + uFrame * 3.1, vec2( 39.346, 11.135 ) ) ) * 24634.6345 ) - 1.0;
				gl_FragColor = vec4( o + n / 255.0, 1.0 ); }` });

	let gtao = null, bloom = null;
	if (OPT.ao && HDR) {
		gtao = new GTAOPass(scene, cam, 2, 2, { depthTexture: rtMain.depthTexture });
		gtao.output = GTAOPass.OUTPUT.Off;
		gtao.updateGtaoMaterial({ radius: .32, distanceExponent: 1.5, thickness: 1, scale: 1, samples: 12, distanceFallOff: 1 });
		gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
	}
	if (OPT.bloom && HDR) bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), .14, .55, 3.0);

	function setSize(w, h) {
		rtMain.setSize(w, h); if (rtLow) rtLow.setSize(Math.max(2, Math.round(w * OPT.dyn)), Math.max(2, Math.round(h * OPT.dyn))); acc[0].setSize(w, h); acc[1].setSize(w, h); accN = 0;
		if (mirrorRT) { const s = TIER === 'desktop' ? .5 : .33; mirrorRT.setSize(Math.max(2, Math.round(w * s)), Math.max(2, Math.round(h * s))); }
		if (wallRT) { const s = TIER === 'desktop' ? 1 : .7; wallRT.setSize(Math.max(2, Math.round(w * s)), Math.max(2, Math.round(h * s))); }
		if (gtao) gtao.setSize(Math.round(w / 2), Math.round(h / 2));
		if (bloom) bloom.setSize(Math.round(w / 2), Math.round(h / 2));
	}

	// ---------------------------------------------------------------- materials
	const DUMMY = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); DUMMY.needsUpdate = true;
	const MIR = { uMirror: { value: mirrorRT ? mirrorRT.texture : null }, uMirrorMatrix: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 }, uMirrorY: { value: 0 }, uMirrorLod: { value: num('mlod', 5) } };
	const DIRK = { value: num('dirk', .8) };
	const tl = new THREE.TextureLoader(); const texCache = new Map();
	const linTex = url => { if (!texCache.has(url)) { const t = tl.load(url); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; texCache.set(url, t); } return texCache.get(url); };
	const maxAniso = renderer.capabilities.getMaxAnisotropy(); const ANISO = MOB ? Math.min(4, maxAniso) : Math.min(TIER === 'desktop' ? 16 : 8, maxAniso);
	function material(m, name, grp, L) {
		const u = m.userData.fx = m.userData.fx || {};
		for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (m[k]) m[k].anisotropy = ANISO;
		const info = (L.META.mats || {})[name], rough = info ? info.r : m.roughness;       // the roughness the build asked for (a mapped material's factor says little)
		if (OPT.mirror && grp === 'floor' && rough < .35) u.mirror = 1;                      // the polished floor mirrors the room (desktop tier)
		if (OPT.wear && rough < .5) u.gloss = 1;
		if (OPT.dir && L.META.dirmaps && L.META.dirmaps.includes(grp) && m.normalMap) u.dirMap = linTex(`${L.D}dir_${grp}.png${L.Q}`);
	}
	function patch(shader, m) {
		const u = (m.userData && m.userData.fx) || {};
		let fs = shader.fragmentShader, head = NOISE_GLSL;
		if (OPT.bicubic) { head += BICUBIC_GLSL; fs = fs.replace('vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );', 'vec4 lightMapTexel = fxBicubic( lightMap, vLightMapUv );'); }
		if (u.dirMap) { shader.uniforms.uDirMap = { value: u.dirMap }; shader.uniforms.uDirK = DIRK; head += 'uniform sampler2D uDirMap; uniform float uDirK;\n#define USE_DIRMAP\n'; fs = fs.replace('irradiance += lightMapIrradiance;', DIR_GLSL + '\t\tirradiance += lightMapIrradiance;'); }
		// a door's light is baked twice (closed / open): the two maps are blended by how far the leaf has travelled
		if (u.door) { shader.uniforms.uLM2 = { value: u.door.lm2 }; shader.uniforms.uDoorT = u.door.t; head += 'uniform sampler2D uLM2; uniform float uDoorT;\n';
			fs = fs.replace(/vec4 lightMapTexel = (\w+)\( lightMap, vLightMapUv \);/, 'vec4 lightMapTexel = mix( $1( uLM2, vLightMapUv ), $1( lightMap, vLightMapUv ), uDoorT );'); }
		if (u.mirror) { Object.assign(shader.uniforms, MIR); head += 'uniform sampler2D uMirror; uniform mat4 uMirrorMatrix; uniform float uMirrorOn, uMirrorY, uMirrorLod;\n#define USE_MIRROR\n'; }
		fs = fs.replace('radiance += iblRadiance * pOcc_ * uProbeGain;', MIRROR_GLSL);
		if (u.gloss) fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor *= mix( 0.72, 1.35, fxNoise( vWPos * 1.7 ) * 0.6 + fxNoise( vWPos * 7.3 ) * 0.4 );');
		shader.fragmentShader = head + fs;
	}
	const key = m => { const u = (m.userData && m.userData.fx) || {}; return (OPT.bicubic ? 'b' : '') + (u.dirMap ? 'd' : '') + (u.mirror ? 'm' : '') + (u.gloss ? 'g' : '') + (u.door ? 'D' : ''); };
	let LVref = null;
	function setup(L) { LVref = L; }

	// ---------------------------------------------------------------- planar mirror (as three's Reflector: a virtual camera below the floor, an oblique near plane at it)
	const vcam = new THREE.PerspectiveCamera(); const tmp = { r: new THREE.Matrix4(), look: new THREE.Vector3(), plane: new THREE.Plane(), clip: new THREE.Vector4(), q: new THREE.Vector4(),
		bias: new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), up: new THREE.Vector3() };
	let ctx = null;
	const _v = new THREE.Vector3();
	// the camera mirrored in the plane through c with unit normal n (n points to the side that reflects); texM takes a world position to
	// the mirror image's uv. False when the camera is behind the plane.
	function planeCam(c, n, texM) {
		const cp = cam.position, d = _v.subVectors(cp, c).dot(n); if (d < .05) return false;
		vcam.copy(cam, false); vcam.position.copy(cp).addScaledVector(n, -2 * d);
		tmp.r.extractRotation(cam.matrixWorld);
		tmp.look.set(0, 0, -1).applyMatrix4(tmp.r).add(cp); tmp.look.addScaledVector(n, -2 * _v.subVectors(tmp.look, c).dot(n));
		tmp.up.set(0, 1, 0).applyMatrix4(tmp.r); tmp.up.addScaledVector(n, -2 * tmp.up.dot(n));
		vcam.up.copy(tmp.up); vcam.lookAt(tmp.look); vcam.updateMatrixWorld();
		vcam.projectionMatrix.copy(cam.projectionMatrix);
		texM.copy(tmp.bias).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
		tmp.plane.setFromNormalAndCoplanarPoint(n, c).applyMatrix4(vcam.matrixWorldInverse);
		const k = tmp.clip.set(tmp.plane.normal.x, tmp.plane.normal.y, tmp.plane.normal.z, tmp.plane.constant), pm = vcam.projectionMatrix.elements, q = tmp.q;
		q.x = (Math.sign(k.x) + pm[8]) / pm[0]; q.y = (Math.sign(k.y) + pm[9]) / pm[5]; q.z = -1; q.w = (1 + pm[10]) / pm[14];
		k.multiplyScalar(2 / k.dot(q)); pm[2] = k.x; pm[6] = k.y; pm[10] = k.z + 1 - .003; pm[14] = k.w;
		vcam.projectionMatrixInverse.copy(vcam.projectionMatrix).invert(); return true;
	}
	const FLOOR_N = new THREE.Vector3(0, 1, 0), FLOOR_C = new THREE.Vector3(0, 0, 0);
	function renderMirror() {
		const floor = LVref.groups.floor;
		if (!planeCam(FLOOR_C, FLOOR_N, MIR.uMirrorMatrix.value)) { MIR.uMirrorOn.value = 0; return; }
		const fv = floor ? floor.visible : true; if (floor) floor.visible = false; MIR.uMirrorOn.value = 0; MIR.uMirror.value = DUMMY;      // no floor samples the image being drawn
		renderer.setRenderTarget(mirrorRT); renderer.clear(); renderer.render(scene, vcam);
		if (floor) floor.visible = fv; MIR.uMirrorOn.value = 1; MIR.uMirrorY.value = 0; MIR.uMirror.value = mirrorRT.texture;
	}
	// ---------------------------------------------------------------- wall mirrors: the nearest one in view shows a true reflection (one more
	// drawing of the scene, from behind the glass); the others keep the room probe's soft one
	const WM = { list: [], cur: null };
	const wmMat = new THREE.ShaderMaterial({ uniforms: { tM: { value: DUMMY }, uM: { value: new THREE.Matrix4() }, uTint: { value: new THREE.Vector3(.93, .94, .94) } },
		vertexShader: 'uniform mat4 uM; varying vec4 vP; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vP = uM * w; gl_Position = projectionMatrix * viewMatrix * w; }',
		fragmentShader: 'uniform sampler2D tM; uniform vec3 uTint; varying vec4 vP; void main() { gl_FragColor = vec4( texture2DProj( tM, vP ).rgb * uTint, 1.0 ); }' });
	wmMat.name = 'mirror_planar';
	function addMirror(mesh, c, n, r) { if (wallRT) WM.list.push({ mesh, c, n, base: mesh.material, sph: new THREE.Sphere(c.clone(), r) }); }
	const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4();
	function renderWall() {
		cam.updateMatrixWorld(); _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm);
		let best = null, bd = 9;
		for (const m of WM.list) { const dist = cam.position.distanceTo(m.c); if (dist > bd || _v.subVectors(cam.position, m.c).dot(m.n) < .05 || !_fr.intersectsSphere(m.sph)) continue; bd = dist; best = m; }
		if (best !== WM.cur) { if (WM.cur) WM.cur.mesh.material = WM.cur.base; WM.cur = best; if (best) best.mesh.material = wmMat; }
		if (!best || !planeCam(best.c, best.n, wmMat.uniforms.uM.value)) return;
		const on = MIR.uMirrorOn.value; MIR.uMirrorOn.value = 0; best.mesh.visible = false; wmMat.uniforms.tM.value = DUMMY;      // inside the mirror the floor keeps its probe reflection
		renderer.setRenderTarget(wallRT); renderer.clear(); renderer.render(scene, vcam);
		best.mesh.visible = true; MIR.uMirrorOn.value = on; wmMat.uniforms.tM.value = wallRT.texture;
	}

	// ---------------------------------------------------------------- frame
	const H2 = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
	const lastM = new Float64Array(33); let lastT = performance.now(), frameN = 0;
	function signature() {
		return ctx.PU.uProbeGain.value * 13.7 + (MIR.uMirrorOn.value || 0) * .01 + (WM.cur ? WM.list.indexOf(WM.cur) + 1 : 0) * 3.1;
	}
	function still() {
		// the camera's world matrix is only refreshed inside renderer.render: once the refine has finished nothing renders the scene, so
		// without this the matrix stayed old, the view counted as still for good and the picture froze while the walker moved on
		// (2026-12-06, the user: "it still freezes and I cannot move")
		cam.updateMatrixWorld();
		const e = cam.matrixWorld.elements, p = cam.projectionMatrix.elements, s = signature(); let same = true;
		for (let i = 0; i < 16; i++) { if (Math.abs(e[i] - lastM[i]) > 1e-6) same = false; lastM[i] = e[i]; }
		for (let i = 0; i < 16; i++) { const v = i === 8 || i === 9 ? 0 : p[i]; if (Math.abs(v - lastM[16 + i]) > 1e-7) same = false; lastM[16 + i] = v; }
		if (Math.abs(s - lastM[32]) > 1e-6) same = false; lastM[32] = s; return same;
	}
	function renderScene(rt = rtMain) {
		if (wallRT && WM.list.length) renderWall();
		if (OPT.mirror && mirrorRT) renderMirror();
		renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
		if (gtao && OPT.ao) gtao.render(renderer, null, rtMain);
		if (bloom && OPT.bloom) bloom.render(renderer, null, rtMain, 0, false);
	}
	function render(dt) {
		if (!HDR) { renderer.setRenderTarget(null); renderer.render(scene, cam); return; }
		renderer.getDrawingBufferSize(size); if (size.x !== rtMain.width || size.y !== rtMain.height) setSize(size.x, size.y);
		const st = OPT.refine && still() && !moved; moved = false; if (!st) accN = 0;
		let src;
		if (st) {
			if (accN < ACC_MAX) {
				const jx = accN === 0 ? 0 : H2(accN, 2) - .5, jy = accN === 0 ? 0 : H2(accN, 3) - .5;
				if (accN) cam.setViewOffset(size.x, size.y, jx, jy, size.x, size.y);
				renderScene(); if (accN) cam.clearViewOffset();
				accMat.uniforms.tCur.value = rtMain.texture; accMat.uniforms.tPrev.value = acc[accI].texture; accMat.uniforms.uW.value = 1 / (accN + 1);
				drawQuad(accMat, acc[1 - accI]); accI = 1 - accI; accN++;
			}
			src = acc[accI].texture;
		} else {
			const low = rtLow && !(gtao && OPT.ao) && !(bloom && OPT.bloom);
			if (low) { renderScene(rtLow); src = rtLow.texture; } else { renderScene(); src = rtMain.texture; }
		}
		// meter -> average -> eased exposure (all on the GPU, no read-back)
		meterMat.uniforms.tSrc.value = src; drawQuad(meterMat, meterRT); drawQuad(avgMat, avgRT);
		const now = performance.now(); const realDt = Math.min(.25, (now - lastT) / 1000); lastT = now;
		adaptMat.uniforms.uBase.value = Math.log2(GRADE.exposure); adaptMat.uniforms.uOn.value = OPT.meter ? 1 : 0; adaptMat.uniforms.uK.value = GRADE.meterK; adaptMat.uniforms.uCal.value = GRADE.lcal;
		adaptMat.uniforms.uA.value = adFirst ? 1 : 1 - Math.exp(-Math.max(dt || 0, realDt) / GRADE.tau); adFirst = 0;
		adaptMat.uniforms.tPrev.value = adapt[adI].texture; drawQuad(adaptMat, adapt[1 - adI]); adI = 1 - adI;
		outMat.uniforms.tSrc.value = src; outMat.uniforms.tAdapt.value = adapt[adI].texture; outMat.uniforms.uFrame.value = ++frameN % 64;
		outMat.uniforms.uAO.value = gtao && OPT.ao ? .55 : 0; outMat.uniforms.tAO.value = gtao ? gtao.pdRenderTarget.texture : null;
		outMat.uniforms.uContrast.value = GRADE.contrast; outMat.uniforms.uSat.value = GRADE.saturation;
		drawQuad(outMat, null);
	}
	function bind(c) { ctx = c; }
	// something in the scene moved (a door) while the camera stood still: the refined picture starts again
	let moved = false; function touch() { moved = true; }
	function readMeter() { const b = new Uint16Array(4); renderer.readRenderTargetPixels(adapt[adI], 0, 0, 1, 1, b); const f = THREE.DataUtils.fromHalfFloat; return { exposureLog2: f(b[0]), meterLog2: f(b[1]), exposure: 2 ** f(b[0]) }; }
	function reset() { accN = 0; adFirst = 1; }
	return { OPT, GRADE, HDR, DIRK, MIR, WM, ACC_MAX, material, patch, key, setup, bind, addMirror, render, readMeter, reset, touch, get accN() { return accN; } };
}
