/* Kitchen Live world: the page lives inside a quiet 3D kitchen.
   Each part of the week is a station (pantry, prep counter, stove, fridge, calendar, board, table).
   The live screen stands at the station for the current mode, drawn 1:1 so text stays sharp and every
   control works; the camera glides between stations when the mode changes. Other stations show a sign you
   can tap to go there. Room shows the whole kitchen; Walk lets you move freely (WASD or arrows, drag to look).
   Off for reduced motion, ?flat=1, small windows, no WebGL, or if three.js fails to load. */
import * as THREE from 'three';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';

const why = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced motion' : /[?&]flat=1/.test(location.search) ? 'flat=1' :
  innerWidth < 900 || innerHeight < 560 ? 'small window' : !(() => { const c = document.createElement('canvas'); return c.getContext('webgl2') || c.getContext('webgl'); })() ? 'no WebGL' : '';
const note = t => { document.documentElement.dataset.world = t; if (/[?&]wdebug=1/.test(location.search)) { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9;background:#000;color:#fff;padding:4px 8px;font:12px monospace'; d.textContent = 'world: ' + t; document.body.append(d); } };
if (why) note('off: ' + why);
else try { start(); note('on'); } catch (e) { console.warn('world off', e); note('error: ' + (e && e.message)); document.documentElement.classList.remove('world'); }

function start() {
  const doc = document.documentElement, body = document.body;
  doc.classList.add('world');
  const $ = s => document.querySelector(s);
  const FOV = 46;
  // ---------- colours from the page ----------
  const sw = document.createElement('i'); sw.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; body.append(sw);
  const css = v => { sw.style.color = `var(${v})`; return new THREE.Color(getComputedStyle(sw).color); };

  // ---------- renderers ----------
  const canvas = document.createElement('canvas'); canvas.className = 'wgl'; canvas.setAttribute('aria-hidden', 'true');
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  gl.outputColorSpace = THREE.SRGBColorSpace;
  const css3 = new CSS3DRenderer(); css3.domElement.className = 'css3';
  body.prepend(css3.domElement); body.prepend(canvas);
  const scene = new THREE.Scene(), dom = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(FOV, 1, 10, 40000);

  // ---------- the room (units: px, 800 px ≈ 1 m) ----------
  const FLOOR = -1100, TOP = -380, X = 3600, Z = 2800, H = 2600, STOVE = 2750;
  const M = {};
  const mats = () => {
    const bg = css('--bg'), pan = css('--pan'), pan2 = css('--pan2'), edge = css('--edge'), ink = css('--ink'), acc = css('--acc');
    const dark = bg.r + bg.g + bg.b < 1.2;
    const std = (c, r = .9) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0 });
    M.wall = std(pan.clone().lerp(bg, .35)); M.floor = std(pan2.clone().lerp(bg, .2), .95);
    M.cab = std(pan2); M.top = std(edge.clone().lerp(ink, dark ? .08 : .12), .6);
    M.steel = new THREE.MeshStandardMaterial({ color: dark ? 0x8a8f94 : 0xc9ccd0, roughness: .35, metalness: .6 });
    M.dark = std(dark ? 0x1a1816 : 0x2b2725, .5); M.wood = std(dark ? 0x6b5038 : 0xb38a5e, .8);
    M.acc = new THREE.MeshStandardMaterial({ color: acc, roughness: .5, emissive: acc, emissiveIntensity: .25 });
    M.line = new THREE.LineBasicMaterial({ color: ink, transparent: true, opacity: dark ? .12 : .16 });
    M.bg = bg; M.dark_ = dark;
  };
  mats();
  const box = (w, h, d, x, y, z, m = M.cab, edges = true) => {
    const g = new THREE.BoxGeometry(w, h, d), o = new THREE.Mesh(g, m); o.position.set(x, y, z); scene.add(o);
    if (edges) { const l = new THREE.LineSegments(new THREE.EdgesGeometry(g), M.line); l.position.copy(o.position); scene.add(l); }
    return o;
  };
  const build = () => {
    scene.clear();
    scene.fog = new THREE.Fog(M.bg, 5200, 16000); scene.background = M.bg;
    scene.add(new THREE.HemisphereLight(0xfff4e6, M.dark_ ? 0x2a221a : 0xb9ad9c, M.dark_ ? 1.05 : 1.2));
    const sun = new THREE.DirectionalLight(0xfff1dc, M.dark_ ? 1.1 : 1.3); sun.position.set(-2000, 3000, 2500); scene.add(sun);
    // floor, walls, ceiling line
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(X * 2, Z * 2 + 2000), M.floor); fl.rotation.x = -Math.PI / 2; fl.position.set(0, FLOOR, 1000); scene.add(fl);
    const wall = (w, x, z, ry) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, H), M.wall); o.position.set(x, FLOOR + H / 2, z); o.rotation.y = ry; scene.add(o); };
    wall(X * 2, 0, -Z, 0); wall(Z * 2, -X, 0, Math.PI / 2); wall(Z * 2, X, 0, -Math.PI / 2);
    const tiles = new THREE.GridHelper(X * 2, 18, M.line.color, M.line.color); tiles.material.transparent = true; tiles.material.opacity = .08; tiles.position.y = FLOOR + 1; scene.add(tiles);
    // back counter run with upper cabinets
    const cd = 520, ch = TOP - FLOOR;
    const c0 = -X + 1120, cw = X - c0;
    box(cw, ch - 40, cd, c0 + cw / 2, FLOOR + (ch - 40) / 2, -Z + cd / 2);
    box(cw + 30, 40, cd + 30, c0 + cw / 2, TOP - 20, -Z + cd / 2 + 15, M.top);
    for (let x = c0 + 760; x < X - 200; x += 760) if (Math.abs(x - STOVE) > 560) box(6, ch - 140, 4, x, FLOOR + ch / 2 - 10, -Z + cd + 2, M.top, false);
    for (let x = c0 + 500; x < X - 300; x += 900) if (Math.abs(x - STOVE) > 900) box(860, 620, 300, x, TOP + 900, -Z + 150);
    // warm light under the upper cabinets, and pendants over the island
    const warm = new THREE.MeshBasicMaterial({ color: 0xffd9a8 });
    for (let x = c0 + 500; x < X - 300; x += 900) if (Math.abs(x - STOVE) > 900) box(820, 8, 30, x, TOP + 586, -Z + 290, warm, false);
    const strip = new THREE.PointLight(0xffcf96, M.dark_ ? 1.1 : .7, 2400, 0); strip.position.set(-300, TOP + 520, -Z + 500); scene.add(strip);
    const strip2 = new THREE.PointLight(0xffcf96, M.dark_ ? .9 : .5, 2200, 0); strip2.position.set(STOVE - 200, TOP + 700, -Z + 600); scene.add(strip2);
    [-700, 0, 700].forEach(dx => {
      box(4, 900, 4, dx, TOP + 1450, 300, M.dark, false);
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(70, 170, 160, 32, 1, true), M.dark); sh.position.set(dx, TOP + 930, 300); scene.add(sh);
      const b = new THREE.Mesh(new THREE.SphereGeometry(46, 16, 12), warm); b.position.set(dx, TOP + 880, 300); scene.add(b);
    });
    const pend = new THREE.PointLight(0xffd2a0, M.dark_ ? 1.3 : .8, 2600, 0); pend.position.set(0, TOP + 820, 300); scene.add(pend);
    // pantry: tall shelving at back-left, with jars and boxes
    box(1100, 2200, 520, -X + 560, FLOOR + 1100, -Z + 260);
    for (let i = 0; i < 4; i++) {
      box(1040, 24, 500, -X + 560, FLOOR + 420 + i * 460, -Z + 270, M.top, false);
      for (let j = 0; j < 5; j++) {
        const w = 120 + ((i * 7 + j * 3) % 4) * 30, h = 160 + ((i + j * 5) % 3) * 70;
        box(w, h, 140, -X + 160 + j * 190, FLOOR + 432 + i * 460 + h / 2, -Z + 430, j % 2 ? M.wood : M.cab);
      }
    }
    // prep: cutting board, bags, knife block
    box(900, 30, 380, -150, TOP + 15, -Z + 300, M.wood);
    for (let i = 0; i < 4; i++) box(260, 330, 14, -650 + i * 90, TOP + 165, -Z + 160 + i * 18, M.cab);
    box(140, 260, 160, 620, TOP + 130, -Z + 220, M.wood);
    // stove: cooktop, oven door, hood
    box(980, 20, 500, STOVE, TOP + 10, -Z + 260, M.dark);
    [[-230, -110], [230, -110], [-230, 120], [230, 120]].forEach(([dx, dz]) => {
      const r = new THREE.Mesh(new THREE.TorusGeometry(85, 9, 8, 40), M.steel); r.rotation.x = Math.PI / 2; r.position.set(STOVE + dx, TOP + 24, -Z + 260 + dz); scene.add(r);
    });
    box(940, 560, 20, STOVE, FLOOR + 380, -Z + cd + 8, M.dark); box(700, 24, 30, STOVE, FLOOR + 700, -Z + cd + 30, M.steel, false);
    box(1000, 380, 520, STOVE, TOP + 1050, -Z + 260, M.steel); box(260, 900, 260, STOVE, TOP + 1700, -Z + 130, M.steel);
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(150, 130, 70, 40), M.dark); pan.position.set(STOVE - 230, TOP + 70, -Z + 150); scene.add(pan);
    // fridge in the back-right corner, facing the room
    box(760, 1500, 620, X - 380, FLOOR + 750, -Z + 900, M.steel);
    box(16, 300, 30, X - 770, FLOOR + 1050, -Z + 700, M.dark, false); box(16, 300, 30, X - 770, FLOOR + 1050, -Z + 1100, M.dark, false);
    box(4, 2, 600, X - 762, FLOOR + 1260, -Z + 900, M.dark, false);
    // calendar wall (left): a big calendar grid
    const cal = new THREE.Group();
    for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) {
      const t = new THREE.Mesh(new THREE.PlaneGeometry(130, 110), r === 1 && c > 0 && c < 5 ? M.acc : M.cab);
      t.position.set(0, 250 - r * 130, -500 + c * 150); t.rotation.y = Math.PI / 2; cal.add(t);
    }
    cal.position.set(-X + 6, TOP + 600, -1900); scene.add(cal);
    // board (left, nearer): a cork board with pinned cards
    box(16, 900, 1400, -X + 10, TOP + 500, 1900, M.wood);
    for (let i = 0; i < 6; i++) box(6, 220, 300, -X + 22, TOP + 700 - (i % 2) * 330, 1400 + (i >> 1) * 380, i === 1 ? M.acc : M.cab, false);
    // table (right, nearer) with chairs
    box(1600, 50, 900, X - 1500, FLOOR + 740, 1700, M.wood); [[-700, -380], [700, -380], [-700, 380], [700, 380]].forEach(([dx, dz]) => box(50, 715, 50, X - 1500 + dx, FLOOR + 357, 1700 + dz, M.wood, false));
    [[-500, -650], [500, -650], [-500, 650], [500, 650]].forEach(([dx, dz]) => { box(420, 40, 420, X - 1500 + dx, FLOOR + 450, 1700 + dz, M.cab); box(420, 500, 30, X - 1500 + dx, FLOOR + 700, 1700 + dz + (dz > 0 ? 200 : -200), M.cab); });
    // island in the middle, low, so it never hides a screen
    box(2400, 700, 900, 0, FLOOR + 350, 300, M.cab); box(2460, 40, 960, 0, FLOOR + 720, 300, M.top);
    // the soft light at the live station
    glow = new THREE.PointLight(css('--acc'), 0, 2200, 0); scene.add(glow);
    if (ST) place();
  };
  let glow;

  // ---------- stations ----------
  // n = the wall normal the screen faces; p = screen centre on the floor plan; side = where the camera stands from.
  const ST = {
    shop: { name: 'Pantry', p: [-2100, -Z + 700], n: [0, 1] },
    prep: { name: 'Prep counter', p: [-150, -Z + 700], n: [0, 1] },
    cook: { name: 'Stove', p: [1850, -Z + 700], n: [0, 1] },
    pull: { name: 'Fridge', p: [X - 900, -Z + 1450], n: [-1, 0] },
    glance: { name: 'Calendar', p: [-X + 700, -900], n: [1, 0] },
    changes: { name: 'Board', p: [-X + 700, 1400], n: [1, 0] },
    done: { name: 'Table', p: [X - 700, 900], n: [-1, 0] }
  };
  const LINE = { shop: 'Orders and unpacking', prep: 'Prep day', cook: 'Tonight’s dinner', pull: 'Freezer to fridge', glance: 'This week', changes: 'What changed', done: 'Week recap' };

  // the live screen: the page's own heading, stage and footer, moved in
  const screen = document.createElement('div'); screen.className = 'screen';
  screen.append($('.head'), $('#stage'), $('#foot'));
  if ($('#tour')) body.append($('#tour'));
  const scrObj = new CSS3DObject(screen); dom.add(scrObj);
  // a sign at every other station
  const signs = {};
  for (const k in ST) {
    const el = document.createElement('button'); el.className = 'sign'; el.type = 'button'; el.dataset.station = k;
    el.innerHTML = `<span class="sk">${ST[k].name}</span><span class="sn"></span><span class="sl">${LINE[k]}</span>`;
    el.addEventListener('click', () => window.KL && window.KL.go(k));
    const o = new CSS3DObject(el); dom.add(o); signs[k] = { el, o };
  }
  // HUD buttons
  const hb = document.createElement('div'); hb.className = 'wbtns';
  hb.innerHTML = `<button type="button" id="w-room" aria-pressed="false">Room</button><button type="button" id="w-walk" aria-pressed="false">Walk</button>`;
  $('.top').append(hb);

  let SW = 1100, SH = 700, hud = 220;
  const size = () => {
    const W = innerWidth, Hh = innerHeight;
    hud = Math.round($('.wrap').getBoundingClientRect().height);
    SW = Math.round(Math.min(1120, Math.max(680, W * .6)));
    SH = Math.max(380, Math.round((Hh - hud) * .78));
    screen.style.width = SW + 'px'; screen.style.height = SH + 'px';
    for (const k in signs) { signs[k].el.style.width = Math.min(SW, 980) + 'px'; }
    gl.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75)); gl.setSize(W, Hh, false); css3.setSize(W, Hh);
    cam.aspect = W / Hh; cam.fov = FOV; cam.updateProjectionMatrix();
  };
  const P = () => innerHeight / 2 / Math.tan(cam.fov * Math.PI / 360); // distance at which 1 unit = 1 css px
  const place = () => {
    for (const k in ST) {
      const s = ST[k], [x, z] = s.p, [nx, nz] = s.n, ry = Math.atan2(nx, nz);
      const y = TOP + 40 + SH / 2;
      s.pos = new THREE.Vector3(x, y, z); s.ry = ry;
      signs[k].o.position.set(x, TOP + 520, z); signs[k].o.rotation.set(0, ry, 0);
    }
  };
  // the camera pose that shows a station's screen at exactly 1:1, just under the HUD
  const poseFor = k => {
    const s = ST[k], d = P(), [nx, nz] = s.n;
    const dy = hud + 18 + SH / 2 - innerHeight / 2; // put the screen just under the HUD, the counter showing below it
    const p = new THREE.Vector3(s.pos.x + nx * d, s.pos.y + dy, s.pos.z + nz * d);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s.ry, 0));
    return { p, q };
  };
  const roomPose = () => {
    const p = new THREE.Vector3(0, 2300, Z + 3200), q = new THREE.Quaternion();
    const m = new THREE.Matrix4().lookAt(p, new THREE.Vector3(0, TOP - 200, -400), new THREE.Vector3(0, 1, 0)); q.setFromRotationMatrix(m);
    return { p, q };
  };

  // ---------- motion ----------
  let mode = '', view = 'station', fly = null, dirty = true;
  const from = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const flyTo = (to, ms) => {
    from.p.copy(cam.position); from.q.copy(cam.quaternion);
    const mid = from.p.clone().lerp(to.p, .5); const back = Math.min(1800, from.p.distanceTo(to.p) * .35);
    // pull back toward the middle of the room on the way, so you see where you are going
    const toward = new THREE.Vector3(0, mid.y, 600).sub(mid).setY(0); if (toward.length() > 1) toward.setLength(back);
    const ctrl = mid.add(toward); ctrl.y += back * .35;
    fly = { to, ctrl, t0: performance.now(), ms: ms || Math.max(900, Math.min(2000, from.p.distanceTo(to.p) * .28)) };
    screen.classList.add('moving'); dirty = true;
  };
  const showMode = (snap) => {
    const m = body.dataset.mode || 'shop'; if (!ST[m]) return;
    const changed = m !== mode; mode = m;
    // the screen moves to the live station; that station's sign hides
    scrObj.position.copy(ST[m].pos); scrObj.rotation.set(0, ST[m].ry, 0);
    for (const k in signs) signs[k].el.classList.toggle('here', k === m);
    glow.color.copy(css('--acc')); glow.position.set(ST[m].pos.x + ST[m].n[0] * 500, TOP + 600, ST[m].pos.z + ST[m].n[1] * 500); glow.intensity = M.dark_ ? .9 : .6;
    if (view !== 'station') { if (changed && !snap) { setView('station'); return; } dirty = true; return; }
    const to = poseFor(m);
    if (snap || !changed && !fly) { cam.position.copy(to.p); cam.quaternion.copy(to.q); fly = null; screen.classList.remove('moving'); dirty = true; }
    else flyTo(to);
  };
  const setView = v => {
    view = v; $('#w-room').setAttribute('aria-pressed', v === 'room'); $('#w-walk').setAttribute('aria-pressed', v === 'walk');
    body.classList.toggle('walking', v === 'walk'); body.classList.toggle('inroom', v === 'room');
    if (v === 'room') flyTo(roomPose(), 1600);
    else if (v === 'station') flyTo(poseFor(mode));
    else { yaw = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ').y; pitch = 0; }
    dirty = true;
  };
  $('#w-room').addEventListener('click', () => setView(view === 'room' ? 'station' : 'room'));
  $('#w-walk').addEventListener('click', () => setView(view === 'walk' ? 'station' : 'walk'));

  // walking: WASD or arrows move, drag looks, Esc goes back to the station
  let yaw = 0, pitch = 0; const keys = new Set();
  addEventListener('keydown', e => {
    if (view !== 'walk') return;
    if (e.key === 'Escape') { setView('station'); return; }
    if (/^(w|a|s|d|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/i.test(e.key) && !/INPUT|TEXTAREA/.test(e.target.tagName)) { keys.add(e.key.toLowerCase()); e.preventDefault(); e.stopImmediatePropagation(); dirty = true; }
  }, true);
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()), true);
  let drag = null;
  addEventListener('pointerdown', e => { if (view !== 'walk' || e.target.closest('.screen,.sign,.wrap,button,input,a')) return; drag = { x: e.clientX, y: e.clientY }; });
  addEventListener('pointermove', e => { if (!drag) return; yaw -= (e.clientX - drag.x) * .004; pitch = Math.max(-.6, Math.min(.5, pitch - (e.clientY - drag.y) * .003)); drag = { x: e.clientX, y: e.clientY }; dirty = true; });
  addEventListener('pointerup', () => { drag = null; });

  // a new mode, from any source (time, a tap, a voice command)
  new MutationObserver(() => showMode(false)).observe(body, { attributes: true, attributeFilter: ['data-mode'] });
  // status lines on the signs
  const STATUS = st => ({
    shop: st.orders && st.orders.n ? `${st.orders.d} of ${st.orders.n} carts checked out · ${st.groc.d} of ${st.groc.n} unpacked` : `${st.groc.d} of ${st.groc.n} unpacked`,
    prep: `${st.prep.d} of ${st.prep.n} steps done`, cook: `${st.cooked.d} of ${st.cooked.n} dinners cooked`, done: `${st.cooked.d} of ${st.cooked.n} dinners cooked`
  });
  const applyState = st => { if (!st) return; const s = STATUS(st); for (const k in signs) signs[k].el.querySelector('.sn').textContent = s[k] || ''; dirty = true; };
  addEventListener('kl:state', e => applyState(e.detail)); applyState(window.KL_STATE);
  // the HUD can grow (a spoken answer, a note): keep the screen just under it
  new ResizeObserver(() => { const h = Math.round($('.wrap').getBoundingClientRect().height); if (Math.abs(h - hud) > 2) { size(); place(); showMode(true); } }).observe($('.wrap'));
  addEventListener('resize', () => { size(); place(); if (view === 'station') showMode(true); dirty = true; });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { mats(); build(); dirty = true; });
  // prep and cook steps: a small push forward or back, so a step change feels like moving along the counter
  addEventListener('kl:step', e => {
    if (view !== 'station' || fly) return;
    const to = poseFor(mode), d = (e.detail || 1) > 0 ? 1 : -1, r = new THREE.Vector3(1, 0, 0).applyQuaternion(to.q).multiplyScalar(d * 260);
    cam.position.copy(to.p).add(r); flyTo(to, 520);
  });

  // ---------- loop ----------
  let last = performance.now();
  const frame = t => {
    const dt = Math.min(50, t - last); last = t;
    if (fly) {
      const k = Math.min(1, (t - fly.t0) / fly.ms), e = ease(k), a = 1 - e;
      cam.position.set(a * a * from.p.x + 2 * a * e * fly.ctrl.x + e * e * fly.to.p.x, a * a * from.p.y + 2 * a * e * fly.ctrl.y + e * e * fly.to.p.y, a * a * from.p.z + 2 * a * e * fly.ctrl.z + e * e * fly.to.p.z);
      cam.quaternion.slerpQuaternions(from.q, fly.to.q, e);
      if (k >= 1) { cam.position.copy(fly.to.p); cam.quaternion.copy(fly.to.q); fly = null; screen.classList.remove('moving'); }
      dirty = true;
    } else if (view === 'walk') {
      const sp = dt * 2.2, f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), rgt = new THREE.Vector3(-f.z, 0, f.x);
      if (keys.has('w') || keys.has('arrowup')) cam.position.addScaledVector(f, sp);
      if (keys.has('s') || keys.has('arrowdown')) cam.position.addScaledVector(f, -sp);
      if (keys.has('a') || keys.has('arrowleft')) cam.position.addScaledVector(rgt, -sp);
      if (keys.has('d') || keys.has('arrowright')) cam.position.addScaledVector(rgt, sp);
      cam.position.x = Math.max(-X + 300, Math.min(X - 300, cam.position.x)); cam.position.z = Math.max(-Z + 900, Math.min(Z + 3000, cam.position.z));
      cam.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
      if (keys.size || drag) dirty = true;
    }
    if (dirty) {
      dirty = false;
      if (!fly && view === 'station') { cam.position.set(Math.round(cam.position.x), Math.round(cam.position.y), Math.round(cam.position.z)); }
      cam.updateMatrixWorld(); gl.render(scene, cam); css3.render(dom, cam);
    }
    requestAnimationFrame(frame);
  };
  size(); build(); place(); showMode(true);
  requestAnimationFrame(frame);
  window.KL_WORLD = { setView, get view() { return view; }, get mode() { return mode; } };
}
