// Opening scene: the marketer's cover (name and logo, one button), then a slow descent from above Al Khobar onto the site (satellite
// imagery), down the real facade to the show apartment, then one marker, one card, one button. Talks to the viewer only through window.tourReady / tourProgress / startTour().
// The viewer module is loaded from here once the descent is over (at once with ?auto=1), so its warm-up never stutters the flight;
// the model file itself is fetched during the flight (data-warm) so it is already in the browser cache by then.
const root = document.getElementById('intro');
const Q = new URLSearchParams(location.search);
const AUTO = Q.has('auto');                                   // QA: index.html?auto=1 skips the opening scene
let tourAsked = false;
function loadTour() {
  if (tourAsked || !root.dataset.tour) return; tourAsked = true;
  import(new URL(root.dataset.tour, location.href).href).catch(e => { console.error(e); const T = window.__tour; if (T && T.reject) T.reject(e); });
}
function warm() { if (Q.has('d')) return; for (const u of (root.dataset.warm || '').split(',')) if (u.trim()) fetch(u.trim()).then(r => r.arrayBuffer()).catch(() => {}); }

// ---------------------------------------------------------------- the place
const SITE = { lat: 26.3259164, lng: 50.2122767 };            // the building, from its Google Maps listing
const PLACES = [                                              // named on the way down (coordinates from their Google Maps listings), by priority
  { n: 'الكورنيش', lat: 26.3256532, lng: 50.2218529 },
  { n: 'الراشد مول', lat: 26.2900117, lng: 50.1804128 },
  { n: 'إثراء', lat: 26.3354262, lng: 50.1209593 },
  { n: 'جامعة الملك فهد', lat: 26.304659, lng: 50.1486011 },
  { n: 'مجمع الظهران', lat: 26.3061045, lng: 50.1550672 },
  { n: 'مطار الملك فهد الدولي', s: 'مطار الملك فهد', lat: 26.4699659, lng: 49.7984353 },
  { n: 'جسر الملك فهد', lat: 26.1749453, lng: 50.3888334, far: true },   // the listing sits mid-causeway: named, no distance
];
const rad = d => d * Math.PI / 180;
function km(p) {                                               // straight-line distance from the site
  const a = Math.sin(rad(p.lat - SITE.lat) / 2) ** 2 + Math.cos(rad(SITE.lat)) * Math.cos(rad(p.lat)) * Math.sin(rad(p.lng - SITE.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}
const kmText = p => { const d = km(p); return (d < 1.5 ? '1' : String(Math.round(d))) + ' كم'; };
const near = PLACES.filter(p => !p.far).sort((a, b) => km(a) - km(b));

if (AUTO) { root.hidden = true; loadTour(); }
else root.classList.add('covered'), root.innerHTML = `
  <canvas class="sky" aria-hidden="true"></canvas>
  <div class="veil"></div>
  <div class="places" aria-hidden="true"></div>
  <div class="photo">
    <img src="intro/exterior.jpg" alt="واجهة مبنى هاربر بون في حي البستان بالخبر" draggable="false">
    <button class="pin" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="hbCard"><i></i><span>شقة العرض</span></button>
  </div>
  <div class="shade"></div>
  <p class="brand"><b>هاربر بون</b><small>رصف 6</small></p>
  <button class="skip" type="button">تخطي</button>
  <div class="where" aria-live="polite"><small></small><b></b></div>
  <p class="credit" dir="ltr">Esri · Maxar · Earthstar Geographics</p>
  <div class="lead">
    <p class="eyebrow">شقة العرض · الدور الأول</p>
    <h1>تجوّل داخل الشقة من مكانك</h1>
    <p class="hint"><i></i>اضغط العلامة على المبنى</p>
  </div>
  <section class="cover" aria-labelledby="hbCoverTitle">
    <img class="mark" src="brand/vera_outline.png" alt="" aria-hidden="true" draggable="false">
    <div class="in">
      <img class="logo" src="brand/vera_dark.png" width="960" height="306" alt="فيرا العقارية — Vera Real Estate" draggable="false">
      <p class="who">شركة فيرا العقارية <span>تقدّم</span></p>
      <h1 id="hbCoverTitle">هاربر بون <small>رصف 6</small></h1>
      <p class="what">جولة ثلاثية الأبعاد داخل شقة العرض · حي البستان، الخبر</p>
      <button class="go" type="button">استكشف المشروع</button>
    </div>
  </section>
  <section class="card" id="hbCard" role="dialog" aria-labelledby="hbCardTitle" tabindex="-1">
    <button class="x" type="button" aria-label="إغلاق البطاقة">×</button>
    <div class="scroll">
      <p class="eyebrow">هاربر بون · رصف 6</p>
      <h2 id="hbCardTitle">شقة العرض</h2>
      <p class="sum">الدور الأول · شارع 11، حي البستان، الخبر</p>
      <ul class="facts">
        <li><b>3</b>غرف نوم</li>
        <li><b>3</b>دورات مياه</li>
        <li><b>2</b>بلكونتان</li>
        <li><b>110</b>م² تقريباً</li>
      </ul>
      <dl class="rooms">
        <div><dt>المجلس</dt><dd>4.0 × 5.2 م · دورة ضيوف</dd></div>
        <div><dt>المعيشة والطعام</dt><dd>6.0 × 4.1 م · بلكونة</dd></div>
        <div><dt>المطبخ</dt><dd>مفتوح على الصالة</dd></div>
        <div><dt>الغرفة الرئيسية</dt><dd>3.1 × 5.2 م · حمام وبلكونة</dd></div>
        <div><dt>غرفتا نوم</dt><dd>3.0 × 3.95 م لكل غرفة</dd></div>
      </dl>
      <h3>حول المشروع <small>مسافة مباشرة تقريبية</small></h3>
      <ul class="near">${near.map(p => `<li><span>${p.s || p.n}</span><b>${kmText(p)}</b></li>`).join('')}</ul>
      <a class="by" href="https://vera.com.sa" target="_blank" rel="noopener"><span>التسويق العقاري</span><img src="brand/vera_light.png" width="720" height="229" alt="فيرا العقارية" draggable="false"></a>
    </div>
    <div class="act">
      <button class="start" type="button"><span class="fill"></span><span class="t">ابدأ الجولة</span></button>
      <p class="foot">
        <a href="https://maps.app.goo.gl/BxcKtA9wY1PHrVc17" target="_blank" rel="noopener">الموقع على الخريطة</a><span class="sep">·</span><a href="tel:+966562442581" dir="ltr">056 244 2581</a><span class="sep">·</span><a href="https://vera.com.sa" target="_blank" rel="noopener" dir="ltr">vera.com.sa</a>
      </p>
    </div>
  </section>`;

if (!AUTO) init();
function init() {
const $ = s => root.querySelector(s);
const pin = $('.pin'), card = $('.card'), start = $('.start'), label = start.querySelector('.t'), fill = start.querySelector('.fill');
const cv = $('.sky'), ctx = cv.getContext('2d', { alpha: false }), placesEl = $('.places'), whereEl = $('.where'), photo = $('.photo');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
let ready = false, wanted = false, gone = false, landed = false;
const coverEl = $('.cover'), goBtn = $('.go'); let held = true;        // the cover is up: the first view loads behind it, nothing moves yet

// ---------------------------------------------------------------- layout: the square photo always covers the screen, the marker stays in view
let vw = 1, vh = 1, dpr = 1, lod = 0, tilt = 0;
function layout() {
  vw = root.clientWidth || innerWidth; vh = root.clientHeight || innerHeight; dpr = Math.min(2, window.devicePixelRatio || 1); lod = dpr >= 2 ? .3 : 0;
  cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const S = Math.max(vw, vh), L = clamp(vw * .5 - .385 * S, vw - S, 0), T = clamp(vh * .6 - .76 * S, vh - S, 0);
  tilt = -T;
  root.style.setProperty('--S', S + 'px'); root.style.setProperty('--L', L + 'px'); root.style.setProperty('--T', T + 'px');
  plan(); dirty = true;
}

// ---------------------------------------------------------------- the descent: satellite tiles on a 2D canvas, camera locked on the site
const TILE = (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
const ZMAX = 19, DUR = 15000;                                   // deepest level with imagery here; flight time in ms when the line keeps up
const mx = lng => (lng + 180) / 360, my = lat => { const r = rad(lat); return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2; };
const SX = mx(SITE.lng), SY = my(SITE.lat), MPP0 = 156543.03392 * Math.cos(rad(SITE.lat));
let Z0 = 11, Z1 = 19, OFF = { x: 0, y: 0 }, dirty = true;
function plan() {                                               // start high enough to hold the whole coast: about 58 km across the screen
  Z0 = clamp(Math.log2(MPP0 / (58000 / Math.max(vw, vh))), 10.4, 12.6); OFF = { x: -vw * .06, y: -vh * .04 };
  Z1 = clamp(Math.log2(MPP0 / (150 / Math.min(vw, vh))), 18.3, 19.3);      // end with about 150 m across the short side: the block of buildings, still sharp
}
const ease = t => .5 - .5 * Math.cos(Math.PI * t);
function cam(t) { const e = ease(clamp(t, 0, 1)); return { z: Z0 + (Z1 - Z0) * e, ox: OFF.x * (1 - e), oy: OFF.y * (1 - e) }; }

const cache = new Map(), queue = []; let pending = 0;
function tile(z, x, y) {
  const k = z + '/' + x + '/' + y; let t = cache.get(k);
  if (!t) { t = { z, x, y, ok: false, img: null, q: false }; cache.set(k, t); }
  return t;
}
function pump() {
  while (pending < 12 && queue.length) {
    const t = queue.shift(); pending++;
    const im = t.img = new Image(); im.decoding = 'async';
    im.onload = () => { t.ok = true; dirty = true; pending--; pump(); }; im.onerror = () => { pending--; pump(); };
    im.src = TILE(t.z, t.x, t.y);
  }
}
function cover(L, c) {                                          // the level-L tiles on screen for camera c
  const s = Math.pow(2, c.z - L), n = 256 * Math.pow(2, L);
  const cx = SX * n - (vw / 2 + c.ox) / s, cy = SY * n - (vh / 2 + c.oy) / s;
  return { s, cx, cy, x0: Math.floor(cx / 256), x1: Math.floor((cx + vw / s) / 256), y0: Math.floor(cy / 256), y1: Math.floor((cy + vh / s) / 256) };
}
function level(z) { const zz = z + lod, L = clamp(Math.floor(zz), 2, ZMAX); return { L, f: zz - L }; }
function want(c) {
  const { L, f } = level(c.z);
  for (const lv of (L < ZMAX && f > .42 ? [L, L + 1] : [L])) {
    const g = cover(lv, c);
    for (let y = g.y0; y <= g.y1; y++) for (let x = g.x0; x <= g.x1; x++) { const t = tile(lv, x, y); if (!t.q) { t.q = true; queue.push(t); } }
  }
}
function loadedShare(c) {
  const { L } = level(c.z), g = cover(L, c); let n = 0, ok = 0;
  for (let y = g.y0; y <= g.y1; y++) for (let x = g.x0; x <= g.x1; x++) { n++; if (tile(L, x, y).ok) ok++; }
  return ok / n;
}
function drawLevel(L, c, alpha, fallback) {
  const g = cover(L, c); ctx.globalAlpha = alpha;
  for (let y = g.y0; y <= g.y1; y++) for (let x = g.x0; x <= g.x1; x++) {
    const dx = (x * 256 - g.cx) * g.s, dy = (y * 256 - g.cy) * g.s, d = 256 * g.s;
    const X0 = Math.floor(dx), Y0 = Math.floor(dy), W = Math.ceil(dx + d) - X0, H = Math.ceil(dy + d) - Y0;
    const t = cache.get(L + '/' + x + '/' + y);
    if (t && t.ok) { ctx.drawImage(t.img, X0, Y0, W, H); continue; }
    if (!fallback) continue;
    for (let up = 1; up <= 8 && L - up >= 0; up++) {            // nearest loaded ancestor, cropped to this tile
      const a = cache.get((L - up) + '/' + (x >> up) + '/' + (y >> up));
      if (a && a.ok) { const q = 256 / (1 << up); ctx.drawImage(a.img, (x - ((x >> up) << up)) * q, (y - ((y >> up) << up)) * q, q, q, X0, Y0, W, H); break; }
    }
  }
  ctx.globalAlpha = 1;
}
function render(c) {
  ctx.fillStyle = '#16130f'; ctx.fillRect(0, 0, vw, vh); ctx.imageSmoothingQuality = 'high';
  const { L, f } = level(c.z);
  drawLevel(L, c, 1, true);
  if (L < ZMAX && f > .5) drawLevel(L + 1, c, smooth(.5, .92, f), false);     // the next level fades in before it takes over: nothing pops
}

// ---------------------------------------------------------------- what is named on the way down
const lab = PLACES.map(p => {
  const el = document.createElement('div'); el.className = 'place';
  el.innerHTML = `<i></i><span><b>${p.n}</b>${p.far ? '' : `<small>${kmText(p)}</small>`}</span>`; placesEl.append(el);
  return { el, x: mx(p.lng), y: my(p.lat), on: false };
});
const siteEl = document.createElement('div'); siteEl.className = 'place site'; siteEl.innerHTML = '<i></i><span><b>هاربر بون</b></span>'; placesEl.append(siteEl);
const STEPS = [[0, 'المنطقة الشرقية', 'الخبر'], [13, 'الخبر', 'حي البستان'], [15.6, 'حي البستان', 'شارع 11'], [17.8, 'رصف 6', 'هاربر بون']];
let step = -1;
function hud(c, t) {
  const W = 256 * Math.pow(2, c.z), cx = vw / 2 + c.ox, cy = vh / 2 + c.oy, taken = [[cx - 80, cy - 56, cx + 80, cy + 16]];
  const top = 84, bottom = vh - Math.max(150, vh * .24);
  for (const p of lab) {
    const x = cx + (p.x - SX) * W, y = cy + (p.y - SY) * W;
    let on = t > .02 && t < .97 && x > 70 && x < vw - 70 && y > top && y < bottom && Math.hypot(x - cx, y - cy) > 96;
    const r = [x - 78, y - 54, x + 78, y + 10];
    if (on && taken.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) on = false;
    if (on) taken.push(r);
    p.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    if (on !== p.on) { p.on = on; p.el.classList.toggle('on', on); }
  }
  siteEl.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0)`; siteEl.classList.toggle('on', t > .02 && t < .985);
  let s = 0; for (let i = 0; i < STEPS.length; i++) if (c.z >= STEPS[i][0]) s = i;
  if (s !== step) {
    const first = step < 0; step = s;
    const put = () => { whereEl.firstElementChild.textContent = STEPS[step][1]; whereEl.lastElementChild.textContent = STEPS[step][2]; whereEl.classList.remove('swap'); };
    if (first) put(); else { whereEl.classList.add('swap'); setTimeout(put, 280); }
  }
}

let ft = 0, last = 0, speed = 1, wall0 = 0, flying = false, raf = 0, ending = false;
function frame(now) {
  if (!flying) return;
  const dt = Math.min(100, now - last); last = now;
  const share = loadedShare(cam(Math.min(1, ft / DUR + .04)));           // slow down rather than fly over tiles that have not arrived
  speed += ((share > .85 ? 1 : share > .5 ? .45 : .12) - speed) * Math.min(1, dt / 320);
  ft = now - wall0 > 34000 ? DUR : Math.min(DUR, ft + dt * speed);
  const t = ft / DUR, c = cam(t);
  render(c); hud(c, t);
  if (t >= 1 && !ending) { ending = true; setTimeout(land, 700); }
  raf = requestAnimationFrame(frame);
}
function fly() {
  for (let i = 0; i <= 64; i++) want(cam(i / 64));               // every tile of the route, queued in the order the flight needs them
  pump(); warm();
  const c0 = cam(0); let t0 = performance.now(), was = held; hud(c0, 0);
  (function hold() {                                           // take off once the first view is sharp (or after 4 s on a slow line)
    if (landed || flying) return;
    if (dirty) { dirty = false; render(c0); }
    if (held) return requestAnimationFrame(hold);              // waiting behind the cover
    if (was) { was = false; t0 = performance.now() - 500; }    // the cover takes its time to lift
    const el = performance.now() - t0;
    if (loadedShare(c0) === 1 && el > 1100 || el > 4000) { root.classList.add('fly'); flying = true; wall0 = last = performance.now(); raf = requestAnimationFrame(frame); }
    else requestAnimationFrame(hold);
  })();
}
function uncover(focus) {
  if (!held) return; held = false; root.classList.remove('covered'); coverEl.setAttribute('aria-hidden', 'true'); goBtn.tabIndex = -1;
  setTimeout(() => { coverEl.hidden = true; }, 1300);
  if (focus) $('.skip').focus({ preventScroll: true });
}
goBtn.addEventListener('click', () => { uncover(true); if (STILL) { warm(); land(); } });
function land() {
  uncover();
  if (landed) return; landed = true; flying = false; cancelAnimationFrame(raf);
  root.classList.add('fly'); root.dataset.phase = 'land'; loadTour();
  setTimeout(() => { root.classList.add('set'); if (!gone && !root.classList.contains('open') && document.activeElement === document.body) pin.focus({ preventScroll: true }); },
    CALM ? 0 : tilt > 40 ? 3300 : 1500);
}
$('.skip').addEventListener('click', land);

// ---------------------------------------------------------------- marker, card, start
function open(v) {
  root.classList.toggle('open', v); pin.setAttribute('aria-expanded', String(v));
  if (v) setTimeout(() => start.focus({ preventScroll: true }), 350); else pin.focus({ preventScroll: true });
}
pin.addEventListener('click', () => open(!root.classList.contains('open')));
$('.x').addEventListener('click', () => open(false));
root.addEventListener('keydown', e => { if (e.key === 'Escape' && root.classList.contains('open')) open(false); });
photo.querySelector('img').addEventListener('click', () => { if (root.classList.contains('open')) open(false); });

function progress(p) {
  if (ready || !wanted) return;
  const pct = clamp(Math.round((p || 0) * 100), 0, 99);
  fill.style.transform = `scaleX(${pct / 100})`; label.textContent = `جارٍ تجهيز الشقة ${pct}%`;
}
function enter() {
  if (gone) return; gone = true;
  root.classList.add('go'); document.body.classList.add('touring');
  setTimeout(() => { try { window.startTour && window.startTour(); } catch (e) { console.error(e); } }, 450);
  setTimeout(() => { root.hidden = true; }, 1700);
}
start.addEventListener('click', () => {
  if (ready) return enter();
  wanted = true; start.classList.add('wait'); start.setAttribute('aria-busy', 'true'); progress(window.tourProgress);
});
const prev = window.onTourProgress;
window.onTourProgress = p => { if (prev) prev(p); progress(p); };
(function wait() {
  if (!window.tourReady) return setTimeout(wait, 80);
  const tick = setInterval(() => progress(window.tourProgress), 200);
  Promise.resolve(window.tourReady).then(() => {
    clearInterval(tick); ready = true; start.classList.remove('wait'); start.removeAttribute('aria-busy'); label.textContent = 'ابدأ الجولة'; fill.style.transform = 'scaleX(0)';
    if (wanted) enter();
  }).catch(e => { clearInterval(tick); label.textContent = 'تعذّر تحميل الجولة — أعد تحميل الصفحة'; console.error(e); });
})();

root.addEventListener('scroll', () => { root.scrollTop = 0; root.scrollLeft = 0; });
addEventListener('resize', () => { layout(); if (!landed) { const c = cam(ft / DUR); want(c); pump(); render(c); hud(c, ft / DUR); } });
layout();
const STILL = Q.get('fly') === '0' || CALM;                    // no flight: the cover lifts straight onto the building
requestAnimationFrame(() => root.classList.add('up'));
if (Q.get('cover') === '0') uncover();
if (STILL) { if (!held) { warm(); land(); } } else fly();

// QA hooks: introGo() lifts the cover, introFly(t) draws the descent at t = 0..1 (the pane throttles rAF), introLand(), introOpen(v), introEnter()
window.introGo = () => goBtn.click();
window.introFly = t => {
  uncover(); flying = false; landed = false; cancelAnimationFrame(raf); root.classList.add('fly'); delete root.dataset.phase;
  const c = cam(t); want(c); pump(); render(c); hud(c, t);
  return { z: +c.z.toFixed(2), level: level(c.z), share: +loadedShare(c).toFixed(2), tiles: cache.size, loaded: [...cache.values()].filter(x => x.ok).length, pending, queued: queue.length };
};
window.introLand = land; window.introOpen = open; window.introEnter = () => { wanted = true; ready ? enter() : start.click(); };
}
