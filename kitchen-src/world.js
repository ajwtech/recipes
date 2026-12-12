/* Kitchen Live world: the page lives inside a 3D kitchen, built phone first.
   Each part of the week is a station (pantry, prep counter, stove, fridge, calendar, board, table).
   The live screen stands at the station for the current mode, drawn 1:1 at rest so text stays sharp;
   the camera glides between stations when the mode changes. Nothing scrolls: the wheel or a pinch zooms
   toward the pointer, a drag moves along the screen, and Room shows the whole kitchen with labels you can tap.
   Walk moves freely (WASD or arrows and drag; on a phone, drag up to walk and sideways to turn).
   Surfaces use small textures drawn in the browser (oak, walnut, stone, tile, brushed steel); nothing is downloaded.
   The prep counter holds one ingredient per prep step: whole until the step is done, then bagged with a tick.
   Off for reduced motion, ?flat=1, tiny windows, no WebGL, or if three.js fails to load. */
import * as THREE from 'three';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const why = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced motion' : /[?&]flat=1/.test(location.search) ? 'flat=1' :
  innerWidth < 300 || innerHeight < 420 ? 'small window' : !(() => { const c = document.createElement('canvas'); return c.getContext('webgl2') || c.getContext('webgl'); })() ? 'no WebGL' : '';
const note = t => { document.documentElement.dataset.world = t; if (/[?&]wdebug=1/.test(location.search)) { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:8px;top:50%;z-index:9;background:#000;color:#fff;padding:4px 8px;font:12px monospace'; d.textContent = 'world: ' + t; document.body.append(d); } };
if (why) note('off: ' + why);
else {
  // where the page's parts live before the 3D view borrows them, so a failed start can put them back
  const parts = ['.head', '#stage', '#foot', '#jumps'].map(s => document.querySelector(s)).filter(Boolean).map(e => [e, e.parentNode, e.nextSibling]);
  try { start(); note('on'); } catch (e) {
    console.error('Kitchen Live 3D view failed, showing the flat page', e); note('error: ' + (e && e.message));
    document.documentElement.classList.remove('world', 'phone');
    document.querySelectorAll('.wgl,.css3,.wlabels,.wbtns').forEach(x => x.remove());
    for (const [el, par, next] of parts.slice().reverse()) par.insertBefore(el, next && next.parentNode === par ? next : null);
  }
}

function start() {
  const doc = document.documentElement, body = document.body;
  doc.classList.add('world');
  const $ = s => document.querySelector(s);
  const phone = () => innerWidth < 760;
  const sw = document.createElement('i'); sw.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; body.append(sw);
  const css = v => { sw.style.color = `var(${v})`; return new THREE.Color(getComputedStyle(sw).color); };
  let dirty = true;

  // ---------- renderers ----------
  const canvas = document.createElement('canvas'); canvas.className = 'wgl'; canvas.setAttribute('aria-hidden', 'true');
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'default' });
  gl.outputColorSpace = THREE.SRGBColorSpace; gl.toneMapping = THREE.ACESFilmicToneMapping;
  const css3 = new CSS3DRenderer(); css3.domElement.className = 'css3';
  body.prepend(css3.domElement); body.prepend(canvas);
  const scene = new THREE.Scene(), dom = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(46, 1, 10, 60000);
  const pm = new THREE.PMREMGenerator(gl); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();
  const ANI = Math.min(8, gl.capabilities.getMaxAnisotropy());

  // ---------- textures, drawn once in small canvases ----------
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tex = (n, draw, srgb = true) => {
    const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); seed = 7 + n; draw(g, n);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANI; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const wood = (base, line, planks) => tex(512, (g, n) => {
    g.fillStyle = base; g.fillRect(0, 0, n, n);
    const pw = n / planks;
    for (let p = 0; p < planks; p++) {
      g.fillStyle = `rgba(0,0,0,${.03 + rnd() * .07})`; g.fillRect(p * pw, 0, pw, n);
      for (let i = 0; i < 26; i++) {
        const x0 = p * pw + rnd() * pw, a = 2 + rnd() * 5, f = .004 + rnd() * .01, ph = rnd() * 6;
        g.strokeStyle = line; g.globalAlpha = .05 + rnd() * .12; g.lineWidth = .6 + rnd() * 1.6; g.beginPath();
        for (let y = 0; y <= n; y += 8) { const x = x0 + Math.sin(y * f + ph) * a; y ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      }
      g.globalAlpha = .35; g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(p * pw, 0, 1.5, n);
      g.fillRect(p * pw, rnd() * n, pw, 1.2); g.globalAlpha = 1;
    }
  });
  const stone = (base, vein, veins = 7) => tex(512, (g, n) => {
    g.fillStyle = base; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 3200; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '0,0,0'},${rnd() * .05})`; g.fillRect(rnd() * n, rnd() * n, 2, 2); }
    g.strokeStyle = vein;
    for (let v = 0; v < veins; v++) {
      g.globalAlpha = .08 + rnd() * .16; g.lineWidth = .5 + rnd() * 2; g.beginPath();
      let x = rnd() * n, y = 0; g.moveTo(x, y);
      while (y < n) { x += (rnd() - .5) * 30; y += 10 + rnd() * 20; g.lineTo(x, y); }
      g.stroke();
    }
    g.globalAlpha = 1;
  });
  const tiles = (face, grout) => tex(512, (g, n) => {
    g.fillStyle = grout; g.fillRect(0, 0, n, n);
    const rows = 8, h = n / rows, w = n / 4;
    for (let r = 0; r < rows; r++) for (let c = -1; c < 5; c++) {
      const x = c * w + (r % 2 ? w / 2 : 0) + 2, y = r * h + 2;
      g.fillStyle = face; g.globalAlpha = .9 + rnd() * .1; g.fillRect(x, y, w - 4, h - 4);
      g.globalAlpha = .2; g.fillStyle = '#fff'; g.fillRect(x, y, w - 4, 3); g.globalAlpha = 1;
    }
  });
  const brushed = () => tex(256, (g, n) => {
    g.fillStyle = '#8c8c8c'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 900; i++) { const v = 120 + rnd() * 80 | 0; g.fillStyle = `rgba(${v},${v},${v},.35)`; g.fillRect(0, rnd() * n, n, rnd() * 1.4); }
  }, false);
  const plaster = base => tex(256, (g, n) => {
    g.fillStyle = base; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 2400; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '60,40,20'},${rnd() * .035})`; const s = 1 + rnd() * 5; g.fillRect(rnd() * n, rnd() * n, s, s); }
  });
  // scale a box's UVs to its size, so a texture keeps the same grain on every face
  const uvBox = (geo, w, h, d, u) => {
    const uv = geo.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / u, uv.getY(k) * dims[f][1] / u); }
    return geo;
  };

  // ---------- the room (units: px, about 800 px to a metre) ----------
  const FLOOR = -1100, TOP = -380, X = 3600, Z = 2800, H = 2600, STOVE = 2750;
  const M = {};
  const T = {
    oak: wood('#b48a5c', '#5a3b1e', 4), walnut: wood('#6e4a30', '#2a170b', 3), stone: stone('#ece8e1', '#8f8a84'), cork: stone('#b48c5e', '#6e4c2c', 0),
    tile: tiles('#f1ede6', '#c9c2b6'), steel: brushed(), wall: plaster('#d9cfc1'), cab: plaster('#5d6b63')
  };
  const mats = () => {
    const bg = css('--bg'), dark = bg.r + bg.g + bg.b < 1.2;
    const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: .8, metalness: 0 }, o));
    M.floor = std({ map: T.oak, roughness: .55 }); M.wall = std({ map: T.wall, roughness: .95 });
    M.cab = std({ map: T.cab, roughness: .6 }); M.top = std({ map: T.stone, roughness: .28 });
    M.tile = std({ map: T.tile, roughness: .25 }); M.wood = std({ map: T.walnut, roughness: .5 }); M.cork = std({ map: T.cork, roughness: .95 });
    M.steel = std({ color: 0xd2d5d8, roughnessMap: T.steel, roughness: .5, metalness: .9 });
    M.dark = std({ color: 0x1b1a19, roughness: .25, metalness: .3 }); M.glass = std({ color: 0x0e0e0e, roughness: .08, metalness: .2 });
    M.brass = std({ color: 0xc8a165, roughness: .3, metalness: 1 });
    M.acc = std({ color: css('--acc'), emissive: css('--acc'), emissiveIntensity: .25, roughness: .5 });
    M.paper = std({ color: 0xf6f2ea, roughness: .9 });
    M.line = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: .18 });
    M.bg = bg; M.isDark = dark;
    gl.toneMappingExposure = dark ? .8 : 1.05; scene.environmentIntensity = dark ? .35 : .6;
  };
  mats();
  const box = (w, h, d, x, y, z, m = M.cab, edges = true, u = 900) => {
    const g = uvBox(new THREE.BoxGeometry(w, h, d), w, h, d, u), o = new THREE.Mesh(g, m); o.position.set(x, y, z); scene.add(o);
    if (edges) { const l = new THREE.LineSegments(new THREE.EdgesGeometry(g), M.line); l.position.copy(o.position); scene.add(l); }
    return o;
  };
  const plane = (w, h, m, u) => { const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / u, uv.getY(i) * h / u); return new THREE.Mesh(g, m); };
  let glow;
  const fogFar = () => innerWidth < innerHeight ? 32000 : 18000;
  const build = () => {
    scene.clear();
    scene.fog = new THREE.Fog(M.bg, 7000, fogFar()); scene.background = M.bg;
    scene.add(new THREE.HemisphereLight(0xfff4e6, 0x3a2c20, M.isDark ? .35 : .7));
    const sun = new THREE.DirectionalLight(0xfff1dc, M.isDark ? .5 : 1.2); sun.position.set(-2000, 3000, 2500); scene.add(sun);
    // floor, walls
    const fl = plane(X * 2, Z * 2 + 2000, M.floor, 1800); fl.rotation.x = -Math.PI / 2; fl.position.set(0, FLOOR, 1000); scene.add(fl);
    const wall = (w, x, z, ry) => { const o = plane(w, H, M.wall, 1400); o.position.set(x, FLOOR + H / 2, z); o.rotation.y = ry; scene.add(o); };
    wall(X * 2, 0, -Z, 0); wall(Z * 2, -X, 0, Math.PI / 2); wall(Z * 2, X, 0, -Math.PI / 2);
    // back counter run: painted cabinets, stone top, tile backsplash, brass pulls, upper cabinets
    const cd = 520, ch = TOP - FLOOR, c0 = -X + 1120, cw = X - c0;
    box(cw, ch - 140, cd, c0 + cw / 2, FLOOR + 100 + (ch - 140) / 2, -Z + cd / 2);
    box(cw, 100, cd - 60, c0 + cw / 2, FLOOR + 50, -Z + (cd - 60) / 2, M.dark, false);
    box(cw + 30, 40, cd + 30, c0 + cw / 2, TOP - 20, -Z + cd / 2 + 15, M.top);
    const bs = plane(cw, 590, M.tile, 520); bs.position.set(c0 + cw / 2, TOP + 295, -Z + 2); scene.add(bs);
    for (let x = c0 + 380; x < X - 200; x += 760) if (Math.abs(x - STOVE) > 560) { box(3, ch - 260, 3, x, FLOOR + ch / 2, -Z + cd + 2, M.dark, false); box(140, 14, 22, x + 200, TOP - 140, -Z + cd + 12, M.brass, false); }
    const warm = new THREE.MeshBasicMaterial({ color: 0xffdcae });
    for (let x = c0 + 500; x < X - 300; x += 900) if (Math.abs(x - STOVE) > 900) {
      box(860, 620, 340, x, TOP + 900, -Z + 170); box(14, 140, 20, x + 360, TOP + 700, -Z + 350, M.brass, false);
      box(820, 8, 30, x, TOP + 586, -Z + 300, warm, false); // light strip under each upper cabinet
    }
    const pl = (c, i, d, x, y, z) => { const l = new THREE.PointLight(c, i, d, 0); l.position.set(x, y, z); scene.add(l); };
    pl(0xffcf96, M.isDark ? 1.0 : .5, 2400, -300, TOP + 520, -Z + 500); pl(0xffcf96, M.isDark ? .8 : .4, 2200, STOVE - 200, TOP + 700, -Z + 600);
    // pendants over the island
    [-700, 0, 700].forEach(dx => {
      box(4, 900, 4, dx, TOP + 1450, 300, M.dark, false);
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(70, 170, 160, 32, 1, true), M.brass); sh.position.set(dx, TOP + 930, 300); scene.add(sh);
      const b = new THREE.Mesh(new THREE.SphereGeometry(46, 16, 12), warm); b.position.set(dx, TOP + 880, 300); scene.add(b);
    });
    pl(0xffd2a0, M.isDark ? 1.2 : .6, 2800, 0, TOP + 820, 300);
    // pantry: tall walnut shelving at back-left, with jars and boxes
    box(1100, 2200, 520, -X + 560, FLOOR + 1100, -Z + 260, M.wood, true, 1200);
    for (let i = 0; i < 4; i++) {
      box(1040, 24, 500, -X + 560, FLOOR + 420 + i * 460, -Z + 270, M.wood, false);
      for (let j = 0; j < 5; j++) {
        const w = 120 + ((i * 7 + j * 3) % 4) * 30, h = 160 + ((i + j * 5) % 3) * 70;
        if ((i + j) % 3 === 0) { const m = new THREE.Mesh(new THREE.CylinderGeometry(w / 2.4, w / 2.4, h, 20), M.glass); m.position.set(-X + 160 + j * 190, FLOOR + 432 + i * 460 + h / 2, -Z + 430); scene.add(m); }
        else box(w, h, 140, -X + 160 + j * 190, FLOOR + 432 + i * 460 + h / 2, -Z + 430, j % 2 ? M.paper : M.cab, false);
      }
    }
    // prep: end-grain board in the middle of the counter
    box(900, 30, 380, -150, TOP + 15, -Z + 300, M.wood, true, 600);
    // stove: glass cooktop, rings, oven door, steel hood, a pan
    box(980, 20, 500, STOVE, TOP + 10, -Z + 260, M.glass);
    [[-230, -110], [230, -110], [-230, 120], [230, 120]].forEach(([dx, dz]) => {
      const r = new THREE.Mesh(new THREE.TorusGeometry(85, 9, 8, 40), M.steel); r.rotation.x = Math.PI / 2; r.position.set(STOVE + dx, TOP + 24, -Z + 260 + dz); scene.add(r);
    });
    box(940, 560, 20, STOVE, FLOOR + 380, -Z + cd + 8, M.glass); box(700, 24, 30, STOVE, FLOOR + 700, -Z + cd + 30, M.steel, false);
    box(1000, 380, 520, STOVE, TOP + 1050, -Z + 260, M.steel); box(260, 900, 260, STOVE, TOP + 1700, -Z + 130, M.steel);
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(150, 130, 70, 40), M.dark); pan.position.set(STOVE - 230, TOP + 70, -Z + 150); scene.add(pan);
    // fridge in the back-right corner, facing the room
    box(760, 1500, 620, X - 380, FLOOR + 750, -Z + 900, M.steel);
    box(16, 300, 30, X - 770, FLOOR + 1050, -Z + 700, M.dark, false); box(16, 300, 30, X - 770, FLOOR + 1050, -Z + 1100, M.dark, false);
    box(4, 2, 600, X - 762, FLOOR + 1260, -Z + 900, M.dark, false);
    // calendar wall (left)
    const cal = new THREE.Group();
    for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) {
      const t = new THREE.Mesh(new THREE.PlaneGeometry(130, 110), r === 1 && c > 0 && c < 5 ? M.acc : M.paper);
      t.position.set(0, 250 - r * 130, -500 + c * 150); t.rotation.y = Math.PI / 2; cal.add(t);
    }
    cal.position.set(-X + 6, TOP + 600, -1900); scene.add(cal);
    // cork board (left, nearer) with pinned cards
    box(16, 900, 1400, -X + 10, TOP + 500, 1900, M.cork, true, 700);
    for (let i = 0; i < 6; i++) box(6, 220, 300, -X + 22, TOP + 700 - (i % 2) * 330, 1400 + (i >> 1) * 380, i === 1 ? M.acc : M.paper, false);
    // table (right, nearer) with chairs
    box(1600, 50, 900, X - 1500, FLOOR + 740, 1700, M.wood, true, 1200); [[-700, -380], [700, -380], [-700, 380], [700, 380]].forEach(([dx, dz]) => box(50, 715, 50, X - 1500 + dx, FLOOR + 357, 1700 + dz, M.wood, false));
    [[-500, -650], [500, -650], [-500, 650], [500, 650]].forEach(([dx, dz]) => { box(420, 40, 420, X - 1500 + dx, FLOOR + 450, 1700 + dz, M.wood); box(420, 500, 30, X - 1500 + dx, FLOOR + 700, 1700 + dz + (dz > 0 ? 200 : -200), M.wood); });
    // island in the middle, low, so it never hides a screen: walnut base, stone top
    box(2400, 700, 900, 0, FLOOR + 350, 300, M.wood, true, 1200); box(2460, 40, 960, 0, FLOOR + 720, 300, M.top);
    glow = new THREE.PointLight(css('--acc'), 0, 2200, 0); scene.add(glow);
    scene.add(ING);
  };
  // ---------- ingredients on the prep counter: one per prep step, whole until it is done, then bagged with a tick ----------
  const ING = new THREE.Group(); let ingKey = '';
  const G = {
    sph: new THREE.SphereGeometry(1, 14, 10), lsph: new THREE.IcosahedronGeometry(1, 0), cyl: new THREE.CylinderGeometry(1, 1, 1, 16), box: new THREE.BoxGeometry(1, 1, 1),
    cone: new THREE.ConeGeometry(1, 1, 5), tick: new THREE.CylinderGeometry(1, 1, 1, 24)
  };
  const IM = {}; const im = (c, o) => IM[c] || (IM[c] = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .6 }, o)));
  const clear = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: .28, roughness: .15, metalness: 0, depthWrite: false });
  const KIND = [
    [/chicken|raw 1|raw 2/i, 'chicken'], [/sausage|raw 3|raw 4/i, 'sausage'], [/turkey|boost/i, 'turkey'], [/broccoli/i, 'broccoli'], [/brussels/i, 'sprouts'],
    [/lemon/i, 'lemon'], [/chive/i, 'chives'], [/artichoke/i, 'can'], [/bacon/i, 'bacon'], [/panko|crumb/i, 'crumbs'], [/parmesan/i, 'cheese'],
    [/glaze|small bags/i, 'bottle'], [/liquid|sauce|cream|broth/i, 'carton'], [/pasta|orzo|penne/i, 'pasta'], [/season|spice/i, 'spice'],
    [/fridge|freezer|pack/i, 'bag'], [/label|supplies/i, 'marker'], [/scan/i, 'scan'], [/clean/i, 'sponge']
  ];
  const COL = { chicken: 0xf0b9a8, sausage: 0xc98a78, turkey: 0xb98d6c, broccoli: 0x3f7d3a, sprouts: 0x6f9b3f, lemon: 0xf2d04a, chives: 0x4f8f3a, can: 0xb9c3c8, bacon: 0xa8513a,
    crumbs: 0xe6c98f, cheese: 0xf1dc8e, bottle: 0x3a2018, carton: 0xf4f1ea, pasta: 0xe9c983, spice: 0x9c5a2c, bag: 0xdfe6ea, marker: 0x222222, scan: 0xd8d2c4, sponge: 0xe8c547, bowl: 0xe8e2d8 };
  const add = (g, geo, m, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
  const whole = kind => {
    const g = new THREE.Group(), c = im(COL[kind] || COL.bowl);
    switch (kind) {
      case 'chicken': case 'turkey': add(g, G.sph, c, 60, 22, 40, 0, 22, 0); add(g, G.sph, c, 46, 18, 30, 30, 18, 20, 0, .6); break;
      case 'sausage': for (let i = 0; i < 3; i++) add(g, G.cyl, c, 14, 110, 14, -24 + i * 24, 15, 0, Math.PI / 2, .2 * i, 0); break;
      case 'broccoli': for (let i = 0; i < 4; i++) { add(g, G.cyl, im(0x8fb36a), 7, 40, 7, -20 + i * 14, 20, (i % 2) * 18 - 9); add(g, G.lsph, c, 24, 20, 24, -20 + i * 14, 48, (i % 2) * 18 - 9); } break;
      case 'sprouts': for (let i = 0; i < 6; i++) add(g, G.sph, c, 16, 15, 16, -28 + (i % 3) * 28, 15, (i > 2 ? 16 : -16)); break;
      case 'lemon': add(g, G.sph, c, 34, 28, 28, 0, 28, 0); add(g, G.sph, c, 9, 7, 7, 34, 28, 0); break;
      case 'chives': for (let i = 0; i < 7; i++) add(g, G.cyl, c, 2.5, 120, 2.5, 0, 5 + (i % 2) * 4, -18 + i * 6, Math.PI / 2, 0, Math.PI / 2); break;
      case 'can': add(g, G.cyl, c, 34, 90, 34, 0, 45, 0); add(g, G.cyl, im(0x7a9a4a), 34.5, 50, 34.5, 0, 45, 0); break;
      case 'bacon': for (let i = 0; i < 3; i++) add(g, G.box, c, 100, 6, 22, 0, 4 + i * 6, -26 + i * 26, 0, .1 * i); break;
      case 'crumbs': add(g, G.box, c, 70, 100, 40, 0, 50, 0); add(g, G.box, im(0xb0322a), 71, 30, 41, 0, 70, 0); break;
      case 'cheese': add(g, G.cone, c, 46, 40, 46, 0, 20, 0, 0, 0, 0); break;
      case 'bottle': add(g, G.cyl, c, 18, 110, 18, 0, 55, 0); add(g, G.cyl, c, 7, 40, 7, 0, 125, 0); break;
      case 'carton': add(g, G.box, c, 56, 120, 56, 0, 60, 0); add(g, G.cone, c, 40, 30, 40, 0, 135, 0, 0, Math.PI / 4); add(g, G.box, im(0x3a6ea5), 57, 26, 57, 0, 70, 0); break;
      case 'pasta': add(g, G.box, im(0x2b4f8f), 80, 110, 30, 0, 55, 0); add(g, G.box, c, 50, 40, 31, 0, 60, 0); break;
      case 'spice': for (let i = 0; i < 3; i++) { add(g, G.cyl, im(0xf3efe7, { transparent: true, opacity: .6 }), 14, 55, 14, -30 + i * 30, 27, 0); add(g, G.cyl, c, 14.5, 12, 14.5, -30 + i * 30, 58, 0); } break;
      case 'marker': add(g, G.cyl, c, 6, 90, 6, 0, 6, 0, 0, 0, Math.PI / 2); add(g, G.box, im(0xdfe6ea, { transparent: true, opacity: .5 }), 110, 4, 90, 0, 2, 30); break;
      case 'scan': add(g, G.box, c, 70, 90, 45, 0, 45, 0); for (let i = 0; i < 6; i++) add(g, G.box, im(0x111111), 2 + (i % 3), 22, 1, -14 + i * 6, 40, 23); break;
      case 'sponge': add(g, G.box, c, 70, 26, 44, 0, 13, 0); add(g, G.box, im(0x2f7a4a), 70, 8, 44, 0, 30, 0); break;
      case 'bag': add(g, G.box, clear, 100, 14, 90, 0, 7, 0); add(g, G.box, im(0xf0b9a8), 84, 8, 74, 0, 6, 0); break;
      default: add(g, G.sph, im(COL.bowl), 50, 26, 50, 0, 26, 0, Math.PI, 0, 0);
    }
    return g;
  };
  const bagged = kind => {
    const g = new THREE.Group();
    add(g, G.box, clear, 104, 18, 96, 0, 9, 0);
    add(g, G.box, im(COL[kind] || COL.bowl), 86, 9, 78, 0, 6, 0);
    add(g, G.box, im(0x1a1a1a), 46, 1, 6, 0, 18.6, 30);
    return g;
  };
  const tickMark = () => {
    const g = new THREE.Group(), ok = im(0x3f8f5a, { emissive: 0x3f8f5a, emissiveIntensity: .35 }), w = im(0xffffff, { emissive: 0xffffff, emissiveIntensity: .4 });
    add(g, G.tick, ok, 22, 4, 22, 0, 0, 0);
    add(g, G.box, w, 14, 3, 5, -5, 3, 3, 0, -Math.PI / 4); add(g, G.box, w, 24, 3, 5, 6, 3, -1, 0, Math.PI / 3.2);
    return g;
  };
  // two blocks on the counter, either side of the cutting board, so the screen never hides all of them
  const slot = i => {
    const per = 10, rows = 3, blk = Math.floor(i / (per * rows)), k = i % (per * rows), r = Math.floor(k / per), c = k % per;
    const x0 = blk % 2 ? 520 : -2300, z = -Z + 110 + r * 140;
    return new THREE.Vector3(x0 + c * 150 + (r % 2) * 40, TOP, z);
  };
  const ring = new THREE.Mesh(new THREE.TorusGeometry(80, 5, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  ring.rotation.x = Math.PI / 2;
  const drawIngredients = st => {
    const steps = (st && st.steps) || [], key = JSON.stringify(steps) + '|' + (st && st.pi);
    if (key === ingKey) return; ingKey = key;
    ING.clear();
    steps.slice(0, 60).forEach((s, i) => {
      const kind = (KIND.find(([re]) => re.test(s.s)) || [0, 'bowl'])[1], p = slot(i);
      const g = s.d ? bagged(kind) : whole(kind);
      g.position.copy(p); g.rotation.y = ((i * 37) % 11 - 5) * .04; ING.add(g);
      if (s.d) { const t = tickMark(); t.position.set(p.x + 40, TOP + 24, p.z + 36); ING.add(t); }
      if (i === st.pi) { ring.material.color.copy(css('--acc')); ring.position.set(p.x, TOP + 3, p.z); ING.add(ring); if (!s.d) g.position.y += 12; }
    });
    dirty = true;
  };

  // ---------- stations ----------
  const ST = {
    shop: { name: 'Pantry', p: [-2100, -Z + 700], n: [0, 1] },
    prep: { name: 'Prep counter', p: [-150, -Z + 700], n: [0, 1] },
    cook: { name: 'Stove', p: [1850, -Z + 700], n: [0, 1] },
    pull: { name: 'Fridge', p: [X - 900, -Z + 1450], n: [-1, 0] },
    glance: { name: 'Calendar', p: [-X + 700, -900], n: [1, 0] },
    changes: { name: 'Board', p: [-X + 700, 850], n: [1, 0] },
    done: { name: 'Table', p: [X - 700, 900], n: [-1, 0] }
  };
  const LINE = { shop: 'Orders and unpacking', prep: 'Prep day', cook: 'Tonight’s dinner', pull: 'Freezer to fridge', glance: 'This week', changes: 'What changed', done: 'Week recap' };

  // the live screen: the page's own heading, stage and footer, moved in
  const screen = document.createElement('div'); screen.className = 'screen';
  screen.append($('.head'), $('#stage'), $('#foot'));
  if ($('#tour')) body.append($('#tour'));
  const scrObj = new CSS3DObject(screen); dom.add(scrObj);
  // labels: flat HTML, sharp at any distance, pinned to each station
  const lab = document.createElement('div'); lab.className = 'wlabels'; body.append(lab);
  const labels = {};
  for (const k in ST) {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'wlab'; el.dataset.station = k;
    el.innerHTML = `<b>${ST[k].name}</b><span class="sl">${LINE[k]}</span><span class="sn"></span>`;
    // the station you're already on: fly back in to it (after zooming out or going to the room view the
    // page's own mode hasn't changed, so asking the page to go there again would do nothing)
    el.addEventListener('click', () => { if (k === mode) home(); else if (window.KL) window.KL.go(k); });
    lab.append(el); labels[k] = el;
  }
  const hb = document.createElement('div'); hb.className = 'wbtns';
  hb.innerHTML = `<button type="button" id="w-room" aria-pressed="false">Room</button><button type="button" id="w-walk" aria-pressed="false">Walk</button>`;
  $('.top').append(hb);
  const jumps = $('#jumps'), jumpsHome = jumps.parentNode, jumpsNext = jumps.nextSibling;

  // ---------- sizes ----------
  // the bottom bar's height on a phone; the demo's tour bar sits just above it there, so the 3D view stops above both
  const barH = () => {
    if (!phone()) return 0;
    const tb = $('#tour'), jh = Math.round(jumps.getBoundingClientRect().height);
    return jh + (tb && !tb.hidden && tb.classList.contains('mini') ? Math.round(tb.getBoundingClientRect().height) + 10 : 0);
  };
  let SW = 1100, AV = 700, Hs = 700, hud = 220, bot = 0, MG = 18, VH = 700;
  const size = () => {
    const W = innerWidth, Hh = innerHeight, ph = phone();
    doc.classList.toggle('phone', ph);
    if (ph && jumps.parentNode !== body) body.append(jumps); else if (!ph && jumps.parentNode === body) jumpsHome.insertBefore(jumps, jumpsNext);
    hud = Math.round($('.wrap').getBoundingClientRect().height);
    doc.style.setProperty('--jh', (ph ? Math.round(jumps.getBoundingClientRect().height) : 0) + 'px');
    bot = barH();
    MG = ph ? 10 : 18;
    SW = ph ? W - 2 * MG : Math.round(Math.min(1120, Math.max(680, W * .6)));
    // the 3D view gets only the space between the header and the bottom bar, so nothing in it sits behind them
    VH = Math.max(200, Hh - hud - bot);
    AV = Math.max(260, VH - 2 * MG);
    doc.style.setProperty('--bot', bot + 'px'); doc.style.setProperty('--hud', hud + 'px'); doc.style.setProperty('--vh', VH + 'px');
    screen.style.width = SW + 'px';
    gl.setPixelRatio(Math.min(devicePixelRatio || 1, ph ? 2 : 1.75)); gl.setSize(W, VH, false); css3.setSize(W, VH);
    cam.aspect = W / VH; cam.fov = W < Hh ? 58 : 46; cam.updateProjectionMatrix();
    if (scene.fog) scene.fog.far = fogFar();
  };
  const P = () => VH / 2 / Math.tan(cam.fov * Math.PI / 360); // distance at which 1 unit = 1 css px
  // every screen hangs with its top at the same height, so a long page grows downward
  const place = () => {
    for (const k in ST) {
      const s = ST[k], [x, z] = s.p, [nx, nz] = s.n;
      s.ry = Math.atan2(nx, nz); s.top = TOP + 40 + AV; s.x = x; s.z = z;
      s.right = new THREE.Vector3(Math.cos(s.ry), 0, -Math.sin(s.ry));
      s.anchor = new THREE.Vector3(x - nx * 120, TOP + 1100, z - nz * 120);
    }
    if (ST[mode]) scrObj.position.set(ST[mode].x, ST[mode].top - Hs / 2, ST[mode].z);
  };
  // the camera at a station: d = distance from the screen, lx = sideways, cy = height
  const look = { d: 1, lx: 0, cy: 0 };
  const base = k => ({ d: P(), lx: 0, cy: ST[k].top - (VH / 2 - MG) });
  const poseOf = (k, v) => {
    const s = ST[k], [nx, nz] = s.n;
    const p = new THREE.Vector3(s.x + nx * v.d, v.cy, s.z + nz * v.d).addScaledVector(s.right, v.lx);
    return { p, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s.ry, 0)) };
  };
  const clampLook = () => {
    const s = ST[mode]; if (!s) return; const W = innerWidth, r = look.d / P();
    const topCam = s.top - (VH / 2 - MG) * r, botCam = s.top - Hs + (VH / 2 - MG) * r;
    look.cy = Math.min(Math.max(topCam, botCam), Math.max(Math.min(topCam, botCam), look.cy));
    const half = Math.abs(SW / 2 - (W / 2 - MG) * r) + (r > 1 ? 400 * (r - 1) : 0);
    look.lx = Math.max(-half, Math.min(half, look.lx));
  };
  const applyLook = () => { if (view !== 'station' || fly || !ST[mode]) return; clampLook(); const t = poseOf(mode, look); cam.position.copy(t.p); cam.quaternion.copy(t.q); dirty = true; };

  // the whole room from the front and above; on a tall phone, from higher up so it all fits
  const room = { a: 0, z: 1 };
  const roomPose = () => {
    const asp = innerWidth / VH, t = Math.max(0, Math.min(1, (1.3 - asp) / .85));
    const off = new THREE.Vector3(0, 2880 + t * 4300, 6400 + t * 1400).multiplyScalar(room.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), room.a);
    const tgt = new THREE.Vector3(0, TOP - 200 - t * 300, -400 + t * 200), p = tgt.clone().add(off);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(p, tgt, new THREE.Vector3(0, 1, 0)));
    return { p, q };
  };

  // ---------- motion ----------
  let mode = '', view = 'station', fly = null;
  const from = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const flyTo = (to, ms) => {
    from.p.copy(cam.position); from.q.copy(cam.quaternion);
    const mid = from.p.clone().lerp(to.p, .5); const back = Math.min(1800, from.p.distanceTo(to.p) * .35);
    const toward = new THREE.Vector3(0, mid.y, 600).sub(mid).setY(0); if (toward.length() > 1) toward.setLength(back);
    const ctrl = mid.add(toward); ctrl.y += back * .35;
    fly = { to, ctrl, t0: performance.now(), ms: ms || Math.max(900, Math.min(2000, from.p.distanceTo(to.p) * .28)) };
    screen.classList.add('moving'); dirty = true;
  };
  const showMode = snap => {
    const m = body.dataset.mode || 'shop'; if (!ST[m]) return;
    const changed = m !== mode; mode = m;
    scrObj.position.set(ST[m].x, ST[m].top - Hs / 2, ST[m].z); scrObj.rotation.set(0, ST[m].ry, 0);
    for (const k in labels) labels[k].classList.toggle('here', k === m);
    glow.color.copy(css('--acc')); glow.position.set(ST[m].x + ST[m].n[0] * 500, TOP + 600, ST[m].z + ST[m].n[1] * 500); glow.intensity = M.isDark ? .9 : .5;
    if (view !== 'station') { if (changed && !snap) { setView('station'); return; } dirty = true; return; }
    if (changed || snap) Object.assign(look, base(m));
    const to = poseOf(m, look);
    if (snap || (!changed && !fly)) { cam.position.copy(to.p); cam.quaternion.copy(to.q); fly = null; screen.classList.remove('moving'); dirty = true; }
    else flyTo(to);
  };
  const setView = v => {
    view = v; $('#w-room').setAttribute('aria-pressed', v === 'room'); $('#w-walk').setAttribute('aria-pressed', v === 'walk');
    body.classList.toggle('walking', v === 'walk'); body.classList.toggle('inroom', v === 'room');
    if (v === 'room') { room.a = 0; room.z = 1; flyTo(roomPose(), 1600); }
    else if (v === 'station') { Object.assign(look, base(mode)); flyTo(poseOf(mode, look)); }
    else { yaw = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ').y; pitch = 0; }
    dirty = true;
  };
  $('#w-room').addEventListener('click', () => setView(view === 'room' ? 'station' : 'room'));
  $('#w-walk').addEventListener('click', () => setView(view === 'walk' ? 'station' : 'walk'));

  // ---------- zoom and drag: nothing on the page scrolls ----------
  let outPush = 0;
  const zoomAt = (f, cx, cy) => {
    if (fly) return;
    if (view === 'room') {
      if (room.z <= .45 && f < 1) { setView('station'); return; }
      room.z = Math.max(.45, Math.min(1.5, room.z * f));
      const t = roomPose(); cam.position.copy(t.p); cam.quaternion.copy(t.q); dirty = true; return;
    }
    if (view !== 'station') return;
    const p0 = P(), d0 = look.d; let d1 = Math.max(p0 * .45, Math.min(p0 * 3.4, d0 * f));
    if ((d0 - p0) * (d1 - p0) < 0) d1 = p0; // a soft stop at 1:1, where text is sharpest
    if (d0 >= p0 * 3.39 && f > 1) { if ((outPush += f - 1) > .3) { outPush = 0; setView('room'); } return; }
    outPush = 0;
    const ox = cx - innerWidth / 2, oy = cy - (hud + VH / 2);
    look.lx += ox * (d0 - d1) / p0; look.cy -= oy * (d0 - d1) / p0; look.d = d1; applyLook();
  };
  const panBy = (dx, dy) => {
    if (view === 'room') { room.a = Math.max(-1.1, Math.min(1.1, room.a - dx * .004)); const t = roomPose(); cam.position.copy(t.p); cam.quaternion.copy(t.q); dirty = true; return; }
    if (view !== 'station' || fly) return;
    const r = look.d / P(); look.lx -= dx * r; look.cy += dy * r; applyLook();
  };
  const reset = () => { Object.assign(look, base(mode)); applyLook(); };
  const home = () => { if (view !== 'station') { setView('station'); return; } if (fly) return; Object.assign(look, base(mode)); flyTo(poseOf(mode, look)); };
  addEventListener('wheel', e => {
    if (e.target.closest('dialog,.wrap,#jumps,#tour')) return;
    e.preventDefault();
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
    zoomAt(Math.exp(Math.max(-60, Math.min(60, dy)) * (e.ctrlKey ? .01 : .002)), e.clientX, e.clientY);
  }, { passive: false });
  const ptr = new Map(); let drag = null, pinch = null, moved = false, walkDrag = null, walkPush = 0;
  const free = t => !t.closest('dialog,.wrap,#jumps,#tour,input,select,textarea,[contenteditable]');
  // taps on a touch screen: the page decides what was tapped and presses it on pointerup, instead of
  // trusting the browser's own click. Android Chrome moves taps to a "nearby" target and hit-tests the
  // 3D screen differently from iPhone Safari, so its clicks on the screen's buttons could get lost.
  const CTL = 'button,a[href],a[data-pi],a[data-go],input:not([type=range]),textarea,select';
  const tapZone = t => !t.closest('dialog,input,select,textarea,label,[contenteditable]');
  const ctlAt = (t, x, y) => {
    const c = t.closest(CTL); if (c) return c;
    if (screen.classList.contains('moving') || t.closest('.screen,.wrap,#jumps,.wlabels,dialog,#tour')) return null;
    // the tap missed the 3D screen in the browser's own hit test: look for a control under the finger
    if (y < hud || y > hud + VH) return null; // under the header or the bottom bar, where the screen is hidden
    for (const el of screen.querySelectorAll(CTL)) { const r = el.getBoundingClientRect(); if (r.width && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return el; }
    return null;
  };
  // a mouse click is left to the browser, except when its own hit test missed the 3D screen (the click
  // lands on the 3D canvas behind it): then the page finds the button under the pointer and presses it
  let tap = null, synth = 0;
  const mouseMiss = e => e.button === 0 && !e.target.closest('.screen,.wrap,#jumps,.wlabels,dialog,#tour,.wbtns');
  addEventListener('pointerdown', e => {
    tap = e.isPrimary && tapZone(e.target) && (e.pointerType !== 'mouse' || mouseMiss(e)) ? { id: e.pointerId, x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse', el: ctlAt(e.target, e.clientX, e.clientY) } : null;
    if (tap && tap.mouse && !tap.el) tap = null;
    // a new gesture starts clean: no click swallowed for an old drag, no finger left over from one
    moved = false; synth = 0; if (e.isPrimary) { ptr.clear(); pinch = null; drag = null; }
  }, true);
  addEventListener('pointerup', e => {
    const t = tap; tap = null;
    if (!t || t.id !== e.pointerId || moved || Math.hypot(e.clientX - t.x, e.clientY - t.y) > (t.mouse ? 8 : 14)) return;
    const el = ctlAt(e.target, e.clientX, e.clientY) || t.el;
    if (!el || el !== t.el || el.disabled || !el.isConnected) return;
    synth = performance.now();
    if (el.matches('input,textarea,select') && !/^(checkbox|radio|button|submit)$/.test(el.type)) el.focus(); else el.click();
  }, true);
  addEventListener('pointercancel', () => { tap = null; }, true);
  addEventListener('pointerdown', e => {
    if (view === 'walk') { if (!e.target.closest('.wlab,.wrap,#jumps,dialog,#tour')) walkDrag = { x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' }; return; }
    if (!free(e.target)) return;
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptr.size === 1) { drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }; moved = false; }
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; drag = null; moved = true; }
  });
  addEventListener('pointermove', e => {
    if (walkDrag) {
      const dx = e.clientX - walkDrag.x, dy = e.clientY - walkDrag.y; walkDrag.x = e.clientX; walkDrag.y = e.clientY;
      yaw -= dx * .004;
      if (walkDrag.touch) walkPush -= dy * 4; else pitch = Math.max(-.6, Math.min(.5, pitch - dy * .003));
      dirty = true; return;
    }
    if (!ptr.has(e.pointerId)) return;
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && ptr.size >= 2) {
      const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (d > 10) zoomAt(pinch.d / d, mx, my);
      panBy(mx - pinch.mx, my - pinch.my); pinch = { d, mx, my }; return;
    }
    if (!drag) return;
    if (!moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < (e.pointerType === 'mouse' ? 8 : 14)) return;
    moved = true; panBy(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY;
  });
  const up = e => { walkDrag = null; ptr.delete(e.pointerId); if (ptr.size < 2) pinch = null; if (!ptr.size) drag = null; };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  // a drag is not a tap: swallow the click that ends it
  // and the browser's own click after a tap the page already pressed is dropped, so nothing fires twice
  addEventListener('click', e => {
    if (!e.isTrusted) return;
    if (moved || (synth && performance.now() - synth < 800 && tapZone(e.target))) { moved = false; synth = 0; e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  addEventListener('dblclick', e => { if (view === 'station' && free(e.target) && !e.target.closest('button,a')) reset(); });
  // keyboard: Page Up and Down, Up and Down and Space move along the screen, + and - zoom, 0 resets
  addEventListener('keydown', e => {
    if (view !== 'station' || e.target.closest('input,textarea,select,dialog,button,a,[contenteditable]')) return;
    const k = e.key, cx = innerWidth / 2, cy = hud + VH / 2;
    if (k === 'PageDown' || k === ' ') panBy(0, -AV * .8); else if (k === 'PageUp') panBy(0, AV * .8);
    else if (k === 'ArrowDown') panBy(0, -90); else if (k === 'ArrowUp') panBy(0, 90);
    else if (k === '+' || k === '=') zoomAt(.85, cx, cy); else if (k === '-') zoomAt(1.18, cx, cy);
    else if (k === '0') reset(); else return;
    e.preventDefault();
  });

  // walking: WASD or arrows and drag; on a phone, drag up to walk and sideways to turn. Esc goes back.
  let yaw = 0, pitch = 0; const keys = new Set();
  addEventListener('keydown', e => {
    if (view !== 'walk') return;
    if (e.key === 'Escape') { setView('station'); return; }
    if (/^(w|a|s|d|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/i.test(e.key) && !/INPUT|TEXTAREA/.test(e.target.tagName)) { keys.add(e.key.toLowerCase()); e.preventDefault(); e.stopImmediatePropagation(); dirty = true; }
  }, true);
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()), true);

  // a new mode, from any source (time, a tap, a voice command)
  new MutationObserver(() => showMode(false)).observe(body, { attributes: true, attributeFilter: ['data-mode'] });
  // keep the current chip in view in the phone's bottom bar
  new MutationObserver(() => { const c = jumps.querySelector('.cur'); if (c && phone()) c.scrollIntoView({ inline: 'center', block: 'nearest' }); }).observe(jumps, { childList: true });
  // status lines on the labels, ingredients on the counter
  const STATUS = st => ({
    shop: st.orders && st.orders.n ? `${st.orders.d} of ${st.orders.n} carts checked out · ${st.groc.d} of ${st.groc.n} unpacked` : `${st.groc.d} of ${st.groc.n} unpacked`,
    prep: `${st.prep.d} of ${st.prep.n} steps done`, cook: `${st.cooked.d} of ${st.cooked.n} dinners cooked`, done: `${st.cooked.d} of ${st.cooked.n} dinners cooked`
  });
  const applyState = st => { if (!st) return; const s = STATUS(st); for (const k in labels) labels[k].querySelector('.sn').textContent = s[k] || ''; drawIngredients(st); dirty = true; };
  addEventListener('kl:state', e => applyState(e.detail));
  // the HUD, the bottom bar or the page can change size
  const relayout = () => { size(); fit(true); place(); if (view === 'station') showMode(true); else if (view === 'room' && !fly) { const t = roomPose(); cam.position.copy(t.p); cam.quaternion.copy(t.q); } dirty = true; };
  let lastHud = 0, lastBot = 0;
  const watchBars = () => { const h = Math.round($('.wrap').getBoundingClientRect().height), b = barH(); if (Math.abs(h - lastHud) > 2 || Math.abs(b - lastBot) > 2) { lastHud = h; lastBot = b; relayout(); } };
  new ResizeObserver(watchBars).observe($('.wrap')); new ResizeObserver(watchBars).observe(jumps); if ($('#tour')) new ResizeObserver(watchBars).observe($('#tour'));
  new ResizeObserver(() => { const h = screen.offsetHeight; if (h && h !== Hs) { fit(false); Hs = screen.offsetHeight; place(); applyLook(); dirty = true; } }).observe(screen);
  addEventListener('resize', relayout);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { mats(); build(); showMode(true); });
  // prep and cook steps: a small push sideways, so a step change feels like moving along the counter
  // the camera stays put (no jump back to the top); only the new step's words slide in
  addEventListener('kl:step', e => {
    const el = $('#cstep') || $('.screen .step h2'); if (!el || !el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const d = (e.detail || 1) > 0 ? 1 : -1;
    el.animate([{ opacity: 0, transform: `translateX(${d * 24}px)` }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
  });
  // the cook and prep screens fit the view with no dragging: long steps get smaller type
  const stage = screen.querySelector('#stage'); let fitF = 1; // the screen isn't in the page until the first render
  const setFit = f => { fitF = f; screen.style.setProperty('--fit', f); };
  // A step screen that fits keeps one fixed height, so moving between steps never moves the view.
  // Text shrinks first (--fit, down to 60%); a step still too tall is zoomed smaller as a whole (--z) inside the
  // same box, so the box itself never changes size or moves.
  const setZ = z => { if (+(screen.style.getPropertyValue('--z') || 1) !== z) screen.style.setProperty('--z', z); };
  const fit = reset => {
    if (!/^(cook|prep)$/.test(body.dataset.mode || '')) { if (fitF !== 1) setFit(1); setZ(1); if (screen.style.height) screen.style.height = ''; return; }
    if (reset && fitF !== 1) setFit(1);
    screen.style.height = ''; setZ(1);
    while (screen.offsetHeight > AV && fitF > .6) setFit(+(fitF - .05).toFixed(2));
    for (let z = 1; screen.offsetHeight > AV && z > .5;) { z = +(z - .05).toFixed(2); setZ(z); }
    if (screen.offsetHeight <= AV) screen.style.height = AV + 'px';
  };
  new MutationObserver(recs => fit(recs.some(r => r.target === stage))).observe(stage, { childList: true, subtree: true });

  // ---------- loop ----------
  const v3 = new THREE.Vector3();
  const drawLabels = () => {
    const show = view !== 'station' || !!fly || look.d > P() * 1.6, W = innerWidth;
    lab.classList.toggle('on', show); lab.classList.toggle('st', view === 'station' && !fly);
    if (!show) return;
    // place every label above its station, then nudge overlapping ones down so none hide another,
    // all kept inside the 3D view: below the header, above the phone's bottom bar
    const box = [], top = hud + 6, floor = hud + VH - 6;
    for (const k in labels) {
      const el = labels[k]; v3.copy(ST[k].anchor).project(cam);
      const vis = v3.z < 1 && Math.abs(v3.x) < 1.25 && Math.abs(v3.y) < 1.1 && getComputedStyle(el).display !== 'none';
      el.style.visibility = vis ? '' : 'hidden';
      if (!vis) continue;
      const w = el.offsetWidth, h = el.offsetHeight, cx = (v3.x + 1) / 2 * W, by = hud + (1 - v3.y) / 2 * VH;
      box.push({ el, w, h, x: Math.max(6, Math.min(W - w - 6, cx - w / 2)), y: Math.max(top, Math.min(floor - h, by - h)), cx });
    }
    box.sort((a, b) => a.cx - b.cx);
    const placed = [];
    for (const b of box) {
      for (let n = 0; n < 6; n++) {
        const hit = placed.find(o => b.x < o.x + o.w + 6 && o.x < b.x + b.w + 6 && b.y < o.y + o.h + 6 && o.y < b.y + b.h + 6);
        if (!hit) break; b.y = hit.y + hit.h + 6;
      }
      // pushed past the bottom: slide sideways off the label it hit instead of hiding under the bar
      if (b.y + b.h > floor) {
        b.y = Math.max(top, floor - b.h);
        for (let n = 0; n < 6; n++) {
          const hit = placed.find(o => b.x < o.x + o.w + 6 && o.x < b.x + b.w + 6 && b.y < o.y + o.h + 6 && o.y < b.y + b.h + 6);
          if (!hit) break; b.x = b.cx < hit.x + hit.w / 2 ? hit.x - b.w - 6 : hit.x + hit.w + 6;
          b.x = Math.max(6, Math.min(W - b.w - 6, b.x));
        }
      }
      placed.push(b);
      b.el.style.transform = `translate(${Math.round(b.x)}px,${Math.round(b.y)}px)`;
    }
  };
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
      if (walkPush) { cam.position.addScaledVector(f, walkPush); walkPush = 0; }
      cam.position.x = Math.max(-X + 300, Math.min(X - 300, cam.position.x)); cam.position.z = Math.max(-Z + 900, Math.min(Z + 3000, cam.position.z));
      cam.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
      if (keys.size || walkDrag) dirty = true;
    }
    if (dirty) {
      dirty = false;
      if (!fly && view === 'station' && Math.abs(look.d - P()) < .5) cam.position.set(Math.round(cam.position.x), Math.round(cam.position.y), Math.round(cam.position.z));
      cam.updateMatrixWorld(); gl.render(scene, cam); css3.render(dom, cam); drawLabels();
    }
    requestAnimationFrame(frame);
  };
  css3.render(dom, cam); // puts the screen (title, steps, buttons) in the page now, before the first frame
  size(); fit(true); build(); place(); showMode(true); applyState(window.KL_STATE);
  lastHud = hud; lastBot = bot;
  requestAnimationFrame(frame);
  window.KL_WORLD = { setView, get view() { return view; }, get mode() { return mode; } };
}
