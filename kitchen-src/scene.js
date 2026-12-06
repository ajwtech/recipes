/* Kitchen Live depth layer: a quiet three.js scene behind the page.
   One glass composition per phase of the week; the camera drifts between them.
   Off for reduced motion, no WebGL, ?flat=1, or if three.js fails to load. The page works the same without it. */
const off = matchMedia('(prefers-reduced-motion: reduce)').matches || /[?&]flat=1/.test(location.search);
if (!off) start().catch(() => document.documentElement.classList.remove('has3d'));

async function start() {
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return;
  const THREE = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js');

  const canvas = document.createElement('canvas');
  canvas.className = 'depth';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 200);

  // Colours come from the page, so light and dark themes both hold.
  const sw = document.createElement('i');
  sw.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  document.body.append(sw);
  const css = v => { sw.style.color = `var(${v})`; return new THREE.Color(getComputedStyle(sw).color); };
  let INK = css('--ink'), ACC = css('--acc');
  scene.fog = new THREE.Fog(css('--bg'), 7, 26);

  // Shared materials, so a phase change is one colour tween.
  const fillM = new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.035, depthWrite: false, side: THREE.DoubleSide });
  const lineM = new THREE.LineBasicMaterial({ color: ACC, transparent: true, opacity: 0.5 });
  const faintM = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.16 });

  const slab = (w, h, d, line = lineM) => {
    const g = new THREE.Group(), geo = new THREE.BoxGeometry(w, h, d);
    g.add(new THREE.Mesh(geo, fillM), new THREE.LineSegments(new THREE.EdgesGeometry(geo), line));
    return g;
  };
  const ring = (r, seg = 96, line = lineM) => {
    const pts = []; for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
    return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), line);
  };

  // Stations, left to right in the order a week runs.
  const BUILD = {
    shop() { // orders: three parcels, slightly askew
      const g = new THREE.Group();
      [[-1.1, 0, 0, 1.5, .9, 1.1, .08], [.5, -.15, .4, 1.2, .7, 1, -.12], [-.2, .72, .1, 1, .55, .8, .2]]
        .forEach(([x, y, z, w, h, d, r]) => { const s = slab(w, h, d); s.position.set(x, y, z); s.rotation.y = r; g.add(s); });
      return g;
    },
    prep() { // the bags: slim panes in a row
      const g = new THREE.Group();
      for (let i = 0; i < 5; i++) { const s = slab(.78, 1.5, .04, i === 2 ? lineM : faintM); s.position.set((i - 2) * .62, 0, -Math.abs(i - 2) * .25); s.rotation.y = (i - 2) * -.12; g.add(s); }
      return g;
    },
    glance() { // a single quiet frame
      const g = new THREE.Group(); g.add(slab(2.2, 1.4, .03)); const r = ring(.42); r.rotation.x = Math.PI / 2; r.position.z = .05; g.add(r); return g;
    },
    pull() { // a cold block, a frame of frost
      const g = new THREE.Group(); g.add(slab(1.1, 1.1, 1.1)); const o = slab(1.5, 1.5, 1.5, faintM); o.rotation.set(.3, .5, 0); g.add(o); return g;
    },
    cook() { // a pan: rings at rest, one turning
      const g = new THREE.Group();
      [1.25, 1.0, .62].forEach((r, i) => { const l = ring(r, 128, i === 1 ? lineM : faintM); l.position.y = i * .05; g.add(l); });
      const d = new THREE.Mesh(new THREE.CircleGeometry(1, 96), fillM); d.rotation.x = -Math.PI / 2; g.add(d);
      g.rotation.x = .5; g.userData.spin = g.children[1];
      return g;
    },
    changes() { // two versions, offset
      const g = new THREE.Group(); const a = slab(1.6, 1.1, .03, faintM), b = slab(1.6, 1.1, .03); a.position.set(-.3, .2, -.35); b.position.set(.3, -.15, .25); g.add(a, b); return g;
    },
    done() { // closed: a level plane
      const g = new THREE.Group(); const s = slab(2.4, .05, 1.6); g.add(s); const r = ring(.5); r.position.y = .4; g.add(r); return g;
    }
  };
  const ORDER = ['shop', 'prep', 'glance', 'pull', 'cook', 'changes', 'done'];
  const ST = {};
  ORDER.forEach((k, i) => {
    const g = BUILD[k](); if (k === 'shop') g.scale.setScalar(.8); g.position.set(i * 9, Math.sin(i * 1.3) * .6, -Math.cos(i * .9) * 1.5); g.userData.base = g.position.clone();
    // Each piece gets its own line materials so the active one can brighten while the rest recede.
    const lm = lineM.clone(), fm = faintM.clone(), fl = fillM.clone();
    g.traverse(o => { if (o.material === lineM) o.material = lm; else if (o.material === faintM) o.material = fm; else if (o.material === fillM) o.material = fl; });
    Object.assign(g.userData, { lm, fm, fl, a: 0 });
    scene.add(g); ST[k] = g;
  });

  // A soft light behind the active piece.
  const halo = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: ACC, transparent: true, opacity: .14, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    s.scale.set(7, 7, 1); scene.add(s); return s;
  })();

  // Steam: a few slow points rising off the pan, only visible when cooking.
  const SN = 36, sp = new Float32Array(SN * 3), sl = new Float32Array(SN);
  for (let i = 0; i < SN; i++) sl[i] = Math.random();
  const sc = new Float32Array(SN * 4), sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.BufferAttribute(sc, 4));
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d');
    const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
  const steam = new THREE.Points(sg, new THREE.PointsMaterial({ color: ACC, map: dot, vertexColors: true, size: .22, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  steam.frustumCulled = false; scene.add(steam);

  // A floor of fine lines, and slow motes, for depth.
  const grid = new THREE.GridHelper(120, 60, INK, INK);
  grid.material.transparent = true; grid.material.opacity = .06; grid.material.depthWrite = false;
  grid.position.set(27, -2.4, 0); scene.add(grid);
  const N = 160, mp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { mp[i * 3] = Math.random() * 70 - 8; mp[i * 3 + 1] = Math.random() * 7 - 2.5; mp[i * 3 + 2] = Math.random() * -14 + 3; }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  const motes = new THREE.Points(mg, new THREE.PointsMaterial({ color: ACC, size: .045, transparent: true, opacity: .45, depthWrite: false }));
  scene.add(motes);

  // Framing: the active piece sits upper right on wide screens, above the content on tall ones.
  let wide = true;
  const resize = () => {
    const w = innerWidth, h = innerHeight; wide = w / h > 1.05;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer.setSize(w, h, false);
    cam.aspect = w / h; cam.fov = wide ? 38 : 50; cam.updateProjectionMatrix();
  };
  addEventListener('resize', resize); resize();

  const pos = new THREE.Vector3(), look = new THREE.Vector3(), wantP = new THREE.Vector3(), wantL = new THREE.Vector3();
  let mode = '';
  const aim = snap => {
    const g = ST[mode] || ST.shop, b = g.userData.base;
    // Place the piece at a fixed spot on screen whatever the window shape:
    // right of the reading column on wide screens, above it on tall ones.
    const dist = wide ? 10.5 : 11, th = Math.tan(cam.fov * Math.PI / 360), hw = dist * th * cam.aspect, hh = dist * th;
    const nx = wide ? Math.min(.66, .38 + (cam.aspect - 1.05) * .32) : 0, ny = wide ? .3 : .42;
    wantL.set(b.x - nx * hw, b.y - ny * hh, b.z);
    wantP.set(wantL.x + (wide ? .9 : 0), wantL.y + .9, b.z + dist);
    if (snap) { pos.copy(wantP); look.copy(wantL); }
  };
  const fromCol = ACC.clone(), toCol = ACC.clone(); let colT = 1;
  const setMode = () => {
    const m = document.body.dataset.mode || 'shop'; if (m === mode) return;
    const first = !mode; mode = m; aim(first);
    fromCol.copy(lineM.color); toCol.copy(css('--acc')); colT = first ? 1 : 0;
    if (first) { lineM.color.copy(toCol); motes.material.color.copy(toCol); }
  };
  new MutationObserver(setMode).observe(document.body, { attributes: true, attributeFilter: ['data-mode'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { INK = css('--ink'); fillM.color.copy(INK); faintM.color.copy(INK); grid.material.color.copy(INK); scene.fog.color.copy(css('--bg')); toCol.copy(css('--acc')); colT = 0; fromCol.copy(lineM.color); });
  setMode();

  // The pieces answer the sheet: lit panes for prep done, parcels for orders, rings for dinners cooked.
  const setLines = (grp, st, on) => grp.traverse(o => { if (o.isLineSegments || o.isLine) o.material = on ? st.userData.lm : st.userData.fm; });
  const applyState = d => {
    if (!d) return;
    const P = ST.prep, pn = d.prep && d.prep.n ? Math.round(5 * d.prep.d / d.prep.n) : -1;
    if (pn >= 0) P.children.forEach((c, i) => setLines(c, P, i < pn || (pn === 0 && i === 2)));
    const O = ST.shop, on = d.orders && d.orders.n ? d.orders : null;
    if (on) O.children.forEach((c, i) => { c.visible = i < Math.max(1, Math.min(3, on.n)); setLines(c, O, i < on.d || on.d === 0); });
    const C = ST.done, cn = d.cooked ? d.cooked.d : 0;
    C.children.forEach((c, i) => { if (i > 0) c.visible = i <= Math.max(1, cn); });
    while (cn > C.children.length - 1 && C.children.length < 6) { const r = ring(.5 - (C.children.length - 1) * .07, 96, C.userData.lm); r.position.y = .4 + (C.children.length - 1) * .18; C.add(r); }
  };
  addEventListener('kl:state', e => applyState(e.detail)); applyState(window.KL_STATE);

  // Glow adds light on a dark page; on a light page it would wash out, so it lays colour on instead.
  const glowMats = [halo.material, steam.material];
  const setBlend = () => { const b = css('--bg'), light = b.r * .3 + b.g * .59 + b.b * .11 > .5;
    glowMats.forEach(m => { m.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending; m.needsUpdate = true; });
    halo.userData.k = light ? .6 : 1; steam.material.size = light ? .15 : .22; steam.userData.k = light ? .6 : 1; };
  setBlend(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', setBlend);
  new MutationObserver(() => { INK = css('--ink'); fillM.color.copy(INK); faintM.color.copy(INK); grid.material.color.copy(INK); scene.fog.color.copy(css('--bg')); setBlend(); fromCol.copy(lineM.color); toCol.copy(css('--acc')); colT = 0; })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // A tick lifts the active piece's lines for a moment.
  let glow = 0; addEventListener('kl:tick', () => { glow = 1; });

  // Parallax, small.
  const par = { x: 0, y: 0, tx: 0, ty: 0 };
  let moved = 0; addEventListener('pointermove', e => { moved = performance.now(); par.tx = (e.clientX / innerWidth - .5); par.ty = (e.clientY / innerHeight - .5); }, { passive: true });

  document.documentElement.classList.add('has3d');
  let last = performance.now(), run = true;
  document.addEventListener('visibilitychange', () => { run = !document.hidden; if (run) { last = performance.now(); requestAnimationFrame(frame); } });
  addEventListener('resize', () => aim(false));

  const s0 = t => t / 1000;
  function frame(t) {
    if (!run) return;
    // Motion here is slow, so 60 frames a second is plenty, even on fast screens: saves battery.
    if (t - last < 15.5) { requestAnimationFrame(frame); return; }
    const dt = Math.min(.05, (t - last) / 1000); last = t;
    const k = 1 - Math.exp(-dt * 1.4); // slow, settled
    pos.lerp(wantP, k); look.lerp(wantL, k);
    if (t - moved > 4000) { par.tx = Math.sin(s0(t) * .09) * .22; par.ty = Math.sin(s0(t) * .061) * .12; }
    par.x += (par.tx - par.x) * (1 - Math.exp(-dt * 2)); par.y += (par.ty - par.y) * (1 - Math.exp(-dt * 2));
    cam.position.set(pos.x + par.x * .7, pos.y - par.y * .4, pos.z);
    cam.lookAt(look);
    if (colT < 1) { colT = Math.min(1, colT + dt / 1.6); lineM.color.copy(fromCol).lerp(toCol, colT); motes.material.color.copy(lineM.color); halo.material.color.copy(lineM.color); }
    glow = Math.max(0, glow - dt * .8);
    const ka = 1 - Math.exp(-dt * 1.2);
    for (const k2 of ORDER) { const u = ST[k2].userData; u.a += ((k2 === mode ? 1 : 0) - u.a) * ka;
      u.lm.color.copy(lineM.color); u.lm.opacity = .06 + u.a * (.59 + glow * .35); u.fm.opacity = .03 + u.a * .16; u.fl.color.copy(fillM.color); u.fl.opacity = .008 + u.a * .03; }
    const ag = ST[mode] || ST.shop; halo.position.lerp(ag.position, ka); halo.material.opacity = (.1 + glow * .12) * (halo.userData.k || 1);
    const s = t / 1000;
    for (const k2 of ORDER) { const g = ST[k2], b = g.userData.base; g.position.y = b.y + Math.sin(s * .35 + b.x) * .08; g.rotation.y = Math.sin(s * .12 + b.x) * .18; if (g.userData.spin) g.userData.spin.rotation.y = s * .25; }
    { const pan = ST.cook, u = pan.userData, a = sg.attributes.position.array;
      steam.material.opacity = .55 * u.a * (steam.userData.k || 1); steam.material.color.copy(lineM.color);
      if (u.a > .01) for (let i = 0; i < SN; i++) { sl[i] = (sl[i] + dt * .12) % 1; const r = .9 * (1 - sl[i] * .4), an = i * 2.4 + s * .1;
        a[i * 3] = pan.position.x + Math.cos(an) * r * .6 + Math.sin(s * .5 + i) * .1; a[i * 3 + 1] = pan.position.y + .1 + sl[i] * 1.25; a[i * 3 + 2] = pan.position.z + Math.sin(an) * r * .4;
        const f = Math.sin(Math.sqrt(sl[i]) * Math.PI); sc[i * 4] = sc[i * 4 + 1] = sc[i * 4 + 2] = 1; sc[i * 4 + 3] = f * f; }
      sg.attributes.color.needsUpdate = true;
      sg.attributes.position.needsUpdate = true; }
    motes.rotation.y = Math.sin(s * .03) * .04; motes.position.y = Math.sin(s * .2) * .1;
    renderer.render(scene, cam);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
