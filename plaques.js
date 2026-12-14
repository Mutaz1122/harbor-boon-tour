// Room plaques: a small dark sign on one wall of each room - its name, length, width, area and what belongs to it - hung where a
// visitor looks for it: beside the room's door on the side they come from (the bedrooms and baths in the corridor), on the first
// plain wall inside for the rooms one walks straight into, on the terrace wall for the terraces.
// Every number is the plan's (blender/arch.py: floors() and walls(), the vector plan to the centimetre); u, v are plan metres,
// n is the way the sign faces. Nothing here is baked: the sign takes the light of its own wall, measured once at start.
export const PLAQUES = [
  { id: 'sit', name: 'المجلس', u: .60, v: 0, n: [0, 1], len: 5.20, wid: 4.00, area: 20.8, notes: ['مدخل الشقة', 'دورة مياه للضيوف'] },
  { id: 'gwc', name: 'دورة مياه الضيوف', u: 2.62, v: 0, n: [0, 1], len: 2.85, wid: 1.05, area: 3.0, notes: ['مغسلة', 'مرحاض'] },
  { id: 'kit', name: 'المطبخ', u: 5.05, v: -.446, n: [0, 1], len: 6.46, wid: 1.20, area: 7.8, notes: ['مفتوح على المعيشة والطعام', 'فرن وميكروويف مدمجان', 'مكان للغسالة'] },
  { id: 'liv', name: 'المعيشة والطعام', u: 9.00, v: 4.1, n: [0, -1], len: 6.00, wid: 4.10, area: 24.6, notes: ['مطبخ مفتوح', 'بلكونة'] },
  { id: 'ter', name: 'بلكونة المعيشة', u: 8.759, v: 4.95, n: [-1, 0], len: 2.91, wid: 1.12, area: 3.3, notes: [] },
  { id: 'b1', name: 'غرفة النوم 1', u: 13.00, v: 1.1, n: [0, -1], len: 3.95, wid: 3.00, area: 11.9, notes: ['خزانة جدارية'] },
  { id: 'bath', name: 'الحمام', u: 12.82, v: 0, n: [0, 1], len: 2.95, wid: 1.05, area: 3.1, notes: ['دش', 'مغسلة', 'مرحاض'] },
  { id: 'b2', name: 'غرفة النوم 2', u: 14.37, v: 1.1, n: [0, -1], len: 3.95, wid: 3.00, area: 11.9, notes: ['خزانة جدارية'] },
  { id: 'mas', name: 'الغرفة الرئيسية', u: 15.75, v: 0, n: [0, 1], len: 5.20, wid: 3.07, area: 15.9, notes: ['حمام خاص', 'بلكونة', 'ركن تسريحة 2.4 م²'] },
  { id: 'mbath', name: 'حمام الغرفة الرئيسية', u: 17.52, v: 0, n: [0, 1], z: 1.64, len: 3.01, wid: 1.13, area: 3.4, notes: ['دش', 'مغسلة', 'مرحاض'] },
  { id: 'mter', name: 'بلكونة الغرفة الرئيسية', u: 20.72, v: 0, n: [0, 1], len: 3.20, wid: 1.40, area: 4.5, notes: [] },
];
const PLAN_L = 21.65;                              // plan u -> scene x = PLAN_L - u (blender/hb.py)
const W = .40, H = .56, T = .008, Z = 1.5;         // the sign: 40 x 56 cm, 8 mm proud of the wall, centre 1.5 m above the floor
export const READ = .72;                           // where a visitor stands to read one (metres off the wall)
const INK = '#221e1a', PAPER = '#f3ece0', MUTE = '#a79e90', SOFT = '#cfc6b8', ACCENT = '#e85c2a', FONT = '"IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif';

function face(p, logo, ppm) {                     // the sign's face, drawn in millimetres
  const c = document.createElement('canvas'); c.width = Math.round(W * ppm); c.height = Math.round(H * ppm);
  const x = c.getContext('2d'), k = c.width / 300; x.scale(k, k);      // the face is laid out on a 300 x 420 grid
  const R = 274, Lf = 26, font = (w, s) => { x.font = `${w} ${s}px ${FONT}`; };
  x.fillStyle = INK; x.fillRect(0, 0, 300, 420);
  { const g = x.createLinearGradient(0, 0, 0, 420); g.addColorStop(0, 'rgba(255,255,255,.055)'); g.addColorStop(.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.16)'); x.fillStyle = g; x.fillRect(0, 0, 300, 420); }   // a matte plate under a ceiling light
  x.strokeStyle = 'rgba(255,255,255,.11)'; x.lineWidth = .6; x.strokeRect(9, 9, 282, 402);
  x.direction = 'rtl'; x.textBaseline = 'alphabetic';
  // name: as large as fits the width, on two lines if it must
  let size = 34, lines = [p.name]; const fits = s => { font(600, s); return lines.every(t => x.measureText(t).width <= R - Lf); };
  while (size > 25 && !fits(size)) size -= 1;
  if (!fits(size)) { const w = p.name.split(' '), h = Math.ceil(w.length / 2); lines = [w.slice(0, h).join(' '), w.slice(h).join(' ')]; size = 30; while (size > 20 && !fits(size)) size -= 1; }
  font(600, size); x.fillStyle = PAPER; x.textAlign = 'right';
  let y = lines.length > 1 ? 62 : 78; for (const t of lines) { x.fillText(t, R, y); y += size * 1.28; }
  y = lines.length > 1 ? y - size * 1.28 + 18 : 96;
  x.fillStyle = ACCENT; x.fillRect(R - 44, y, 44, 1.8);
  // length, width, area
  const num = v => v.toFixed(2);
  const rows = [['الطول', num(p.len) + ' م'], ['العرض', num(p.wid) + ' م'], ['المساحة', p.area.toFixed(1) + ' م²']];
  y += 40;
  for (const [a, b] of rows) {
    font(400, 15.5); x.fillStyle = MUTE; x.textAlign = 'right'; x.fillText(a, R, y);
    font(500, 21); x.fillStyle = PAPER; x.textAlign = 'left'; x.fillText(b, Lf, y + .5);
    x.fillStyle = 'rgba(255,255,255,.13)'; x.fillRect(Lf, y + 12, R - Lf, .5); y += 38;
  }
  // what belongs to the room
  y += 5; font(400, 15);
  for (const t of p.notes) { x.fillStyle = ACCENT; x.beginPath(); x.arc(R - 2.2, y - 4.8, 1.8, 0, 7); x.fill(); x.fillStyle = SOFT; x.textAlign = 'right'; x.fillText(t, R - 11, y); y += 23.5; }
  // the marketer's mark
  if (logo) { const lw = 84, lh = lw * logo.height / logo.width; x.drawImage(logo, 150 - lw / 2, 394 - lh, lw, lh); }
  return c;
}
function shadowTex(THREE) {                       // soft dark halo the sign throws on its wall
  const c = document.createElement('canvas'); c.width = 128; c.height = 168; const x = c.getContext('2d');
  x.shadowColor = '#000'; x.shadowBlur = 14; x.shadowOffsetX = 400; x.fillStyle = '#000'; x.fillRect(-400 + 22, 22, 84, 124);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const img = url => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });

export async function addPlaques({ THREE, scene, root, renderer, HDR, MOB, only }) {
  const list = PLAQUES.filter(p => !only || only.includes(p.id));
  const [logo] = await Promise.all([img('brand/vera_dark.png'),
    Promise.race([document.fonts ? Promise.all([document.fonts.load(`600 30px ${FONT}`, 'غرفة'), document.fonts.load(`400 14px ${FONT}`, 'غرفة'), document.fonts.load(`500 20px ${FONT}`, '5.20 م')]) : 0, new Promise(r => setTimeout(r, 2500))]).catch(() => 0)]);
  const ppm = MOB ? 1500 : 2400, aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  // ---- the light on each wall where its sign will hang: a tiny orthographic view of that patch, averaged (linear radiance)
  const rt = new THREE.WebGLRenderTarget(8, 8, { type: HDR ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true });
  const oc = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, .01, .4), ray = new THREE.Raycaster(), buf = HDR ? new Uint16Array(256) : new Uint8Array(256);
  const mk = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
  const group = new THREE.Group(); group.name = 'plaques'; const meshes = [], sh = shadowTex(THREE);
  const shGeo = new THREE.PlaneGeometry(W * 128 / 84, H * 168 / 124), boxGeo = new THREE.BoxGeometry(W, H, T), faceGeo = new THREE.PlaneGeometry(W, H);
  for (const p of list) {
    const pos = new THREE.Vector3(PLAN_L - p.u, p.z || Z, -p.v), n = new THREE.Vector3(-p.n[0], 0, -p.n[1]).normalize();
    // the wall itself: its colour, and how far it really stands from the plan line (cladding, a lining)
    let albedo = .78, off = 0;
    ray.set(pos.clone().addScaledVector(n, .3), n.clone().negate()); ray.far = .6;
    for (const h of ray.intersectObject(root, true)) { const m = Array.isArray(h.object.material) ? h.object.material[0] : h.object.material; if (!h.object.visible || !m || m.transparent) continue;
      off = .3 - h.distance; if (m.color && !m.vertexColors) albedo = (.2126 * m.color.r + .7152 * m.color.g + .0722 * m.color.b) * (m.map ? .8 : 1); break; }
    albedo = Math.min(.95, Math.max(.25, albedo)); pos.addScaledVector(n, off);
    oc.position.copy(pos).addScaledVector(n, .25); oc.up.set(0, 1, 0); oc.lookAt(pos); oc.updateMatrixWorld(); oc.updateProjectionMatrix();
    const E = new THREE.Color(.4, .38, .35);
    try {
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, oc); renderer.readRenderTargetPixels(rt, 0, 0, 8, 8, buf);
      let r = 0, g = 0, b = 0; const f = HDR ? THREE.DataUtils.fromHalfFloat : v => v / 255;
      for (let i = 0; i < 64; i++) { r += f(buf[i * 4]); g += f(buf[i * 4 + 1]); b += f(buf[i * 4 + 2]); }
      if (r + g + b > 1e-4 && isFinite(r + g + b)) E.setRGB(r / 64 / albedo, g / 64 / albedo, b / 64 / albedo);
    } catch (e) { console.warn('plaque light', p.id, e); }
    renderer.setRenderTarget(null);
    const tex = mk(face(p, logo, 420));          // from afar: a small face; the full one is drawn when the visitor comes near (near())
    const g = new THREE.Group(); g.position.copy(pos); g.rotation.y = Math.atan2(n.x, n.z); g.name = 'plaque_' + p.id;
    const s = new THREE.Mesh(shGeo, new THREE.MeshBasicMaterial({ map: sh, color: 0x000000, transparent: true, opacity: .62, depthWrite: false })); s.position.set(0, -.016, .0012); s.renderOrder = 1;
    const body = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(INK).multiply(E).multiplyScalar(1.5) })); body.position.z = T / 2 + .0015;
    const front = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ map: tex, color: E })); front.position.z = T + .002;
    g.add(s, body, front); g.traverse(o => { o.matrixAutoUpdate = false; o.updateMatrix(); }); group.add(g);
    front.userData.plaque = body.userData.plaque = p; meshes.push(front, body);
    p.x = pos.x; p.y = -pos.z; p.h = pos.y; p.nx = n.x; p.ny = -n.z; p.E = E; p.front = front; p.far = tex; p.full = null;         // plan metres, for the walk
  }
  rt.dispose(); scene.add(group); group.updateMatrixWorld(true);
  // hit(ray): the sign a ray lands on, with the distance along the ray
  const hit = r => { const h = r.intersectObjects(meshes, false)[0]; return h ? { plaque: h.object.userData.plaque, distance: h.distance } : null; };
  // near(x, y): the signs within 5 m of the visitor carry their full-size face (one drawn a call), those beyond 7 m give it back
  const near = (x, y) => { let made = false; for (const p of list) { const d = Math.hypot(p.x - x, p.y - y);
    if (d < 5 && !p.full && !made) { p.full = mk(face(p, logo, ppm)); p.front.material.map = p.full; made = true; }
    else if (d > 7 && p.full) { p.front.material.map = p.far; p.full.dispose(); p.full = null; } } return made; };
  return { list, group, meshes, hit, near };
}
