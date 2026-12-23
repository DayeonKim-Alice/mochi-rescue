'use strict';
/* =========================================================
   3D 세계 — 기본 도형(상자·원기둥·구·원뿔)을 레고처럼 쌓아서 만든 배경과 보스
   캐릭터는 직접 그린 그림(art/*.png)을 3D 공간에 세워서 표시
   게임 로직(game.js)의 2D 좌표 → 3D 좌표 : 1 유닛 = 40px
   ========================================================= */
window.W3 = (function () {
  const T = window.THREE;
  const glc = document.getElementById('gl');
  if (!T || !glc) return null;
  let RD;
  try { RD = new T.WebGLRenderer({ canvas: glc, antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  if (!RD.getContext()) return null;
  RD.shadowMap.enabled = true; RD.shadowMap.type = T.PCFSoftShadowMap;
  RD.outputEncoding = T.sRGBEncoding;

  const U = 40, GY = 440, PXS = 180;
  const X3 = px => px / U, Y3 = sy => (GY - sy) / U;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(46, 16 / 9, 0.1, 500);
  const hemi = new T.HemisphereLight(0xffffff, 0x998899, 0.5); scene.add(hemi);
  const amb = new T.AmbientLight(0xffffff, 0.18); scene.add(amb);
  const sun = new T.DirectionalLight(0xfff4e0, 0.95); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 1024);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 14, bottom: -8, near: 1, far: 90 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  scene.add(sun); scene.add(sun.target);

  /* ---------- 재료/도형 ---------- */
  const matC = {};
  function M(col, o) {
    const k = col + (o ? JSON.stringify(o) : '');
    if (matC[k]) return matC[k];
    return (matC[k] = new T.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.72, metalness: 0.04 }, o || {})));
  }
  const glow = (col, k = 0.9) => M(col, { emissive: col, emissiveIntensity: k, roughness: 0.4 });
  const G = {
    box: new T.BoxGeometry(1, 1, 1), sph: new T.SphereGeometry(0.5, 22, 16), cyl: new T.CylinderGeometry(0.5, 0.5, 1, 18),
    cone: new T.ConeGeometry(0.5, 1, 18), pyr: new T.ConeGeometry(0.71, 1, 4), ico: new T.IcosahedronGeometry(0.5, 0),
    dode: new T.DodecahedronGeometry(0.5, 0), oct: new T.OctahedronGeometry(0.5, 0), ring: new T.TorusGeometry(0.5, 0.06, 8, 40),
    arc: new T.TorusGeometry(1, 0.1, 8, 40, Math.PI), hemi: new T.SphereGeometry(0.5, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    disc: new T.CylinderGeometry(0.5, 0.5, 1, 32), plane: new T.PlaneGeometry(1, 1),
  };
  G.box.translate(0, 0.5, 0); G.cyl.translate(0, 0.5, 0); G.cone.translate(0, 0.5, 0); G.pyr.translate(0, 0.5, 0); G.pyr.rotateY(Math.PI / 4);
  function shapeStar(r1, r2) { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? r2 : r1; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); return s; }
  function shapeHeart() { const s = new T.Shape(); s.moveTo(0, -0.42); s.bezierCurveTo(-0.62, 0.02, -0.44, 0.5, 0, 0.24); s.bezierCurveTo(0.44, 0.5, 0.62, 0.02, 0, -0.42); return s; }
  const EX = { depth: 0.16, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3, curveSegments: 10 };
  G.star = new T.ExtrudeGeometry(shapeStar(0.4, 0.18), EX); G.star.center();
  G.heart = new T.ExtrudeGeometry(shapeHeart(), EX); G.heart.center();
  // 번개 모양 (아래 끝이 땅에 닿아요: 높이 0~1, 가로 -0.5~0.5)
  function shapeBolt() { const s = new T.Shape(), p = [[0.12, 1], [-0.42, 0.46], [-0.04, 0.46], [-0.24, 0], [0.42, 0.58], [0.04, 0.58], [0.36, 1]]; s.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) s.lineTo(p[i][0], p[i][1]); s.closePath(); return s; }
  G.bolt = new T.ExtrudeGeometry(shapeBolt(), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 2 }); G.bolt.translate(0, 0, -0.06);

  function put(g, geo, mat, x, y, z, sx, sy, sz, cast) {
    const m = new T.Mesh(geo, typeof mat === 'string' ? M(mat) : mat);
    m.position.set(x, y, z); m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz);
    m.castShadow = !!cast; m.receiveShadow = true; g.add(m); return m;
  }
  // 바닥 기준(y0) 상자/원기둥/원뿔, 중심 기준 구
  const box = (g, c, x, y0, z, w, h, d, cast = true) => put(g, G.box, c, x, y0, z, w, h, d, cast);
  const cyl = (g, c, x, y0, z, r, h, cast = true) => put(g, G.cyl, c, x, y0, z, r * 2, h, r * 2, cast);
  const cone = (g, c, x, y0, z, r, h, cast = true) => put(g, G.cone, c, x, y0, z, r * 2, h, r * 2, cast);
  const sph = (g, c, x, y, z, r, cast = true) => put(g, G.sph, c, x, y, z, r * 2, r * 2, r * 2, cast);

  /* ---------- 텍스처 ---------- */
  const texC = {};
  function canvasTex(key, w, h, draw, rep) {
    if (texC[key]) return texC[key];
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; }
    return (texC[key] = t);
  }
  function winTex(wall, win, lit) {
    return canvasTex('w' + wall + win, 64, 128, (x, w, h) => {
      x.fillStyle = wall; x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(0,0,0,.08)'; for (let r = 0; r < 128; r += 4) x.fillRect(0, r, 64, 1);
      for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) {
        x.fillStyle = 'rgba(60,40,70,.25)'; x.fillRect(5 + q * 20, 6 + r * 24, 15, 18);
        x.fillStyle = (r * 3 + q) % 5 === 0 ? lit : win; x.fillRect(6 + q * 20, 7 + r * 24, 13, 15);
        x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(6 + q * 20, 7 + r * 24, 13, 3);
        x.fillStyle = 'rgba(60,40,70,.3)'; x.fillRect(12 + q * 20, 7 + r * 24, 1, 15);
      }
    });
  }
  const bldMat = {};
  function buildingMats(wall, win) {
    const k = wall + win; if (bldMat[k]) return bldMat[k];
    const side = new T.MeshStandardMaterial({ map: winTex(wall, win, '#fff3b0'), roughness: 0.8 });
    const top = M(new T.Color(wall).multiplyScalar(0.85).getStyle());
    return (bldMat[k] = [side, side, top, top, side, side]);
  }
  function brickTex(col, line) {
    return canvasTex('b' + col + line, 128, 128, (x, w, h) => {
      x.fillStyle = col; x.fillRect(0, 0, w, h);
      x.strokeStyle = line; x.lineWidth = 4;
      for (let r = 0; r < 4; r++) {
        x.beginPath(); x.moveTo(0, r * 32); x.lineTo(128, r * 32); x.stroke();
        for (let q = 0; q < 3; q++) { const xx = q * 64 + (r % 2 ? 32 : 0); x.beginPath(); x.moveTo(xx, r * 32); x.lineTo(xx, r * 32 + 32); x.stroke(); }
      }
      x.fillStyle = 'rgba(255,255,255,.18)'; for (let r = 0; r < 4; r++) x.fillRect(0, r * 32 + 3, 128, 5);
    }, true);
  }
  function stripeTex(a, b) {
    return canvasTex('s' + a + b, 64, 64, (x, w, h) => {
      x.fillStyle = a; x.fillRect(0, 0, w, h); x.fillStyle = b;
      for (let i = -64; i < 128; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 16, 0); x.lineTo(i + 16 + 64, 64); x.lineTo(i + 64, 64); x.closePath(); x.fill(); }
    }, true);
  }
  const shadowTex = canvasTex('shadow', 64, 64, (x) => {
    const g = x.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(40,20,50,.55)'); g.addColorStop(1, 'rgba(40,20,50,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  });
  const shadowMat = new T.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
  function skyTex(top, bot) {
    return canvasTex('sky' + top + bot, 4, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, top); g.addColorStop(1, bot); x.fillStyle = g; x.fillRect(0, 0, 4, 256); });
  }

  /* ---------- 캐릭터 그림 (직접 그린 스프라이트) ---------- */
  const SPR = {};
  const SPR_NAMES = ['mochi_excited', 'mochi_heart', 'mochi_sleep', 'mochi_peek', 'mochi_back2', 'blue_front', 'blue_smile', 'blue_wow', 'blue_sleep', 'blue_peek', 'blue_bouquet', 'blue_walk',
    'byeoli_front', 'byeoli_star', 'byeoli_angry', 'byeoli_sleep', 'byeoli_peek', 'byeoli_back2',
    'gomsun_angry', 'rose_angry', 'boogie_angry', 'bamtol_angry', 'olly_angry'];
  const loader = new T.TextureLoader();
  for (const n of SPR_NAMES) loader.load('art/' + n + '.png', t => { t.encoding = T.sRGBEncoding; t.anisotropy = 4; SPR[n] = { tex: t, w: t.image.width, h: t.image.height }; });
  const PX_UNIT = 1.6 / 215; // 그림 215px = 1.6 유닛
  function makeChar() {
    const g = new T.Group();
    const geo = new T.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
    const mat = new T.MeshBasicMaterial({ transparent: true, alphaTest: 0.35, side: T.DoubleSide });
    const mesh = new T.Mesh(geo, mat); g.add(mesh);
    const sh = new T.Mesh(G.plane, shadowMat); sh.rotation.x = -Math.PI / 2; sh.renderOrder = 1;
    scene.add(g); scene.add(sh);
    return { g, mesh, mat, sh, name: '' };
  }
  function setChar(c, name, x, y, z, mul, o) {
    const s = SPR[name];
    c.g.visible = !!s && !o.hide; c.sh.visible = c.g.visible && !o.noShadow;
    if (!s) return;
    if (c.name !== name) { c.mat.map = s.tex; c.mat.needsUpdate = true; c.name = name; }
    const k0 = o.hgt ? o.hgt / (s.h * PX_UNIT) : mul, w = s.w * PX_UNIT * k0, h = s.h * PX_UNIT * k0;
    c.g.position.set(x, y, z);
    c.mesh.scale.set(w * (o.flip ? -1 : 1) * (o.sx || 1), h * (o.sy || 1), 1);
    c.mesh.rotation.z = o.rot || 0;
    c.mat.color.set(o.tint || '#ffffff');
    c.mat.opacity = o.alpha == null ? 1 : o.alpha; c.mat.transparent = true;
    const hgt = Math.max(0, y - (o.floor || 0)), k = Math.max(0.3, 1 - hgt / 6);
    c.sh.position.set(x, (o.floor || 0) + 0.02, z); c.sh.scale.set(w * 1.1 * k, w * 0.6 * k, 1);
  }
  const chars = { mochi: null, blue: null, byeoli: null, chaser: null };

  /* ---------- 보스 : 도형을 쌓아 만든 레고 보스 ---------- */
  function buildBoss(type) {
    const g = new T.Group(), L = [];
    const body = new T.Group(); g.add(body);
    const metal = c => M(c, { metalness: 0.45, roughness: 0.35 });
    if (type === 'robot') {
      box(body, metal('#e8edf6'), 0, -1.3, 0, 2.8, 2.6, 2.2);
      box(body, M('#2e3550', { roughness: 0.2 }), 0, -0.55, 1.1, 2.1, 1.35, 0.05);
      L.push(sph(body, glow('#7fe0ff', 1.4), -0.5, 0.15, 1.15, 0.2)); L.push(sph(body, glow('#7fe0ff', 1.4), 0.5, 0.15, 1.15, 0.2));
      const b1 = box(body, M('#2e3550'), -0.5, 0.45, 1.15, 0.5, 0.1, 0.05); b1.rotation.z = -0.3;
      const b2 = box(body, M('#2e3550'), 0.5, 0.45, 1.15, 0.5, 0.1, 0.05); b2.rotation.z = 0.3;
      box(body, glow('#ff9ec4', 0.6), 0, -0.4, 1.13, 0.7, 0.12, 0.05);
      cyl(body, metal('#9aa6c2'), 0, 1.3, 0, 0.06, 0.8); L.push(sph(body, glow('#ff4f7a', 1.5), 0, 2.15, 0, 0.2));
      for (const s of [-1, 1]) { cyl(body, metal('#c9d2e4'), s * 1.65, -1.2, 0, 0.22, 1.6).rotation.z = s * 0.3; sph(body, metal('#ffb3d1'), s * 1.95, -1.4, 0, 0.35); }
      for (const s of [-1, 1]) { const w = cyl(body, M('#5b6380'), s * 0.9, -1.9, -0.6, 0.45, 1.2); w.rotation.x = Math.PI / 2; }
      box(body, metal('#ffd66b'), 0, -1.05, 1.1, 0.5, 0.35, 0.08);
    } else if (type === 'ufo') {
      const disk = put(body, G.disc, metal('#ffb3d1'), 0, 0, 0, 5, 0.55, 5, true);
      put(body, G.disc, metal('#c9b8ff'), 0, -0.35, 0, 3, 0.3, 3, true);
      const dome = put(body, G.hemi, M('#bfefff', { transparent: true, opacity: 0.45, roughness: 0.05, metalness: 0.2 }), 0, 0.25, 0, 2.6, 2.6, 2.6);
      sph(body, M('#b8f06a'), 0, 0.85, 0, 0.55); sph(body, glow('#ffe066', 1), -0.2, 0.95, 0.48, 0.1); sph(body, glow('#ffe066', 1), 0.2, 0.95, 0.48, 0.1);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; L.push(sph(body, glow(i % 2 ? '#ffe066' : '#ffffff', 1.2), Math.cos(a) * 2.45, 0, Math.sin(a) * 2.45, 0.14)); }
      const beam = put(body, G.cone, M('#fff6a8', { transparent: true, opacity: 0.18, emissive: '#fff6a8', emissiveIntensity: 0.6, depthWrite: false }), 0, -4.5, 0, 3.2, 4.2, 3.2);
      beam.rotation.x = Math.PI; beam.position.y = -0.3; beam.castShadow = false;
    } else if (type === 'octo') {
      put(body, G.hemi, M('#c9b4ff', { transparent: true, opacity: 0.85, emissive: '#8f6fff', emissiveIntensity: 0.35, roughness: 0.15 }), 0, -0.2, 0, 3.6, 3, 3.2, true);
      sph(body, glow('#fff3ff', 0.6), -0.7, 0.8, 0.9, 0.25);
      for (let i = 0; i < 6; i++) {
        const tg = new T.Group(); tg.position.set(-1.25 + i * 0.5, -0.25, 0.2 + (i % 2) * 0.3); body.add(tg);
        for (let k = 0; k < 6; k++) sph(tg, M('#a58cf0', { transparent: true, opacity: 0.9 }), 0, -k * 0.32, 0, 0.2 - k * 0.022);
        L.push(tg);
      }
      sph(body, M('#2a1830'), -0.45, 0.35, 1.45, 0.14); sph(body, M('#2a1830'), 0.45, 0.35, 1.45, 0.14);
    } else if (type === 'golem') {
      const rock = M('#a59bc7', { roughness: 0.9, flatShading: true });
      put(body, G.dode, rock, 0, -0.5, 0, 3.2, 3.2, 3.2, true);
      put(body, G.dode, rock, 0, 1.45, 0.2, 1.8, 1.8, 1.8, true);
      for (const s of [-1, 1]) { put(body, G.dode, rock, s * 1.9, -0.3, 0.3, 1.1, 1.1, 1.1, true); put(body, G.dode, rock, s * 2.3, -1.2, 0.5, 1.2, 1.2, 1.2, true); }
      L.push(sph(body, glow('#ffe066', 1.6), -0.35, 1.55, 1.0, 0.16)); L.push(sph(body, glow('#ffe066', 1.6), 0.35, 1.55, 1.0, 0.16));
      for (let i = 0; i < 5; i++) put(body, G.oct, glow(['#ff9ec4', '#9fd3ff', '#ffe066'][i % 3], 0.8), -1 + i * 0.5, -0.4 + (i % 2) * 0.6, 1.4, 0.3, 0.5, 0.3);
    } else {
      // 외계 대왕 주르
      const cape = put(body, G.cone, M('#8a56c9'), 0, -2.3, -0.4, 4, 3.2, 2.2, true);
      sph(body, M('#b8f06a', { roughness: 0.45 }), 0, 0, 0, 1.55);
      for (const s of [-1, 1]) {
        const a = cyl(body, M('#9cdc5a'), s * 0.5, 1.2, 0, 0.06, 1.2); a.rotation.z = -s * 0.4;
        L.push(sph(body, glow('#ff7ad1', 1.3), s * 0.95, 2.35, 0, 0.2));
      }
      for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; cone(body, M('#ffd34d', { metalness: 0.6, roughness: 0.3 }), Math.cos(a) * 0.55, 1.25, Math.sin(a) * 0.55, 0.16, 0.55); }
      put(body, G.ring, M('#ffd34d', { metalness: 0.6, roughness: 0.3 }), 0, 1.3, 0, 1.2, 1.2, 3).rotation.x = Math.PI / 2;
      sph(body, glow('#ff6b8b', 1), 0, 1.55, 0.6, 0.12);
      L.push(sph(body, glow('#ffe066', 1.5), -0.55, 0.3, 1.35, 0.2)); L.push(sph(body, glow('#ffe066', 1.5), 0.55, 0.3, 1.35, 0.2)); L.push(sph(body, glow('#ffe066', 1.5), 0, 0.75, 1.42, 0.16));
      box(body, M('#3a2a3a'), 0, -0.55, 1.42, 0.8, 0.22, 0.1);
      for (const s of [-1, 1]) sph(body, M('#9cdc5a'), s * 1.6, -0.6, 0.4, 0.45);
    }
    g.userData = { lights: L, body, type };
    g.traverse(o => { if (o.isMesh && o.castShadow !== false) o.castShadow = true; });
    return g;
  }

  /* ---------- 월드 분위기 ---------- */
  // 달리는 길 무늬 (세계마다 달라요)
  function laneTex(wi) {
    return canvasTex('lane' + wi, 128, 128, (x, w, h) => {
      let sd = 7 + wi * 13; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      if (wi === 0) {   // 보도블록
        x.fillStyle = '#b3a596'; x.fillRect(0, 0, w, h);
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const k = rnd(); x.fillStyle = k < 0.2 ? '#f2c4d0' : k < 0.34 ? '#c6dcf2' : '#e6dac8'; x.fillRect(c * 32 + 2, r * 32 + 2, 28, 28); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(c * 32 + 2, r * 32 + 2, 28, 4); }
      } else if (wi === 1) {   // 흙길
        x.fillStyle = '#ecd3a8'; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 46; i++) { x.fillStyle = rnd() < 0.5 ? '#d9bb8c' : '#f6e2bf'; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 2 + rnd() * 5, 1.5 + rnd() * 3, rnd() * 3, 0, 7); x.fill(); }
        for (let i = 0; i < 10; i++) { x.fillStyle = '#c4a57a'; x.beginPath(); x.arc(rnd() * w, rnd() * h, 2.5, 0, 7); x.fill(); }
      } else if (wi === 2) {   // 놀이터 고무 매트
        const cs = ['#9fd8ff', '#ffc2d6', '#bdf0c8', '#ffe08a'];
        for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) { x.fillStyle = cs[(r * 2 + c + r) % 4]; x.fillRect(c * 64, r * 64, 64, 64); }
        x.strokeStyle = '#ffffff'; x.lineWidth = 4; x.strokeRect(0, 0, 64, 64); x.strokeRect(64, 0, 64, 64); x.strokeRect(0, 64, 64, 64); x.strokeRect(64, 64, 64, 64);
        x.fillStyle = 'rgba(255,255,255,.28)'; for (let i = 0; i < 60; i++) { x.beginPath(); x.arc(rnd() * w, rnd() * h, 1.4, 0, 7); x.fill(); }
      } else if (wi === 4) {   // 달빛 돌길
        x.fillStyle = '#3a3f6a'; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 14; i++) { const cx = rnd() * w, cy = rnd() * h, r = 10 + rnd() * 9; x.fillStyle = rnd() < 0.5 ? '#6a72a8' : '#5a6298'; x.beginPath(); x.ellipse(cx, cy, r, r * 0.75, rnd() * 3, 0, 7); x.fill(); x.fillStyle = 'rgba(200,210,255,.25)'; x.beginPath(); x.ellipse(cx - 2, cy - 3, r * 0.6, r * 0.35, 0, 0, 7); x.fill(); }
        for (let i = 0; i < 8; i++) { x.fillStyle = '#fff6a8'; x.beginPath(); x.arc(rnd() * w, rnd() * h, 1.3, 0, 7); x.fill(); }
      } else {   // 벽돌 길
        x.fillStyle = '#a8766c'; x.fillRect(0, 0, w, h);
        for (let r = 0; r < 4; r++) for (let c = -1; c < 3; c++) { x.fillStyle = rnd() < 0.5 ? '#d49a88' : '#c8877a'; x.fillRect(c * 64 + (r % 2 ? 32 : 0) + 2, r * 32 + 2, 60, 28); }
      }
    }, true);
  }
  function frontTex(wi) {   // 길 앞쪽 벽
    return canvasTex('front' + wi, 128, 128, (x, w, h) => {
      let sd = 3 + wi * 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      if (wi === 0) { x.fillStyle = '#b8b0c6'; x.fillRect(0, 0, w, h); for (let r = 0; r < 2; r++) for (let c = -1; c < 2; c++) { x.fillStyle = rnd() < 0.5 ? '#cfc6dc' : '#c2b8d2'; x.fillRect(c * 128 / 1.5 + (r % 2 ? 42 : 0) + 3, r * 64 + 3, 128 / 1.5 - 6, 58); } }
      else if (wi === 1) { x.fillStyle = '#b98c62'; x.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { x.fillStyle = '#a47a52'; x.fillRect(0, i * 32 + 20, w, 4); } for (let i = 0; i < 24; i++) { x.fillStyle = rnd() < 0.5 ? '#d6b48c' : '#8f6a48'; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 3 + rnd() * 4, 2 + rnd() * 3, 0, 0, 7); x.fill(); } }
      else if (wi === 2) { x.fillStyle = '#b8875a'; x.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) { x.fillStyle = r % 2 ? '#e0b07a' : '#d8a46c'; x.fillRect(0, r * 32 + 2, w, 28); x.fillStyle = '#a8784a'; x.beginPath(); x.arc(10, r * 32 + 16, 2.5, 0, 7); x.arc(118, r * 32 + 16, 2.5, 0, 7); x.fill(); } }
      else if (wi === 4) { x.fillStyle = '#3a2e3e'; x.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) { x.fillStyle = r % 2 ? '#5a4652' : '#4e3c48'; x.fillRect(0, r * 32 + 3, w, 26); x.fillStyle = '#2a2030'; for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(rnd() * w, r * 32 + 16, 3, 0, 7); x.fill(); } } }
      else { x.fillStyle = '#6f6488'; x.fillRect(0, 0, w, h); for (let r = 0; r < 3; r++) for (let c = -1; c < 3; c++) { x.fillStyle = rnd() < 0.5 ? '#9488ae' : '#8a7ea4'; x.fillRect(c * 56 + (r % 2 ? 28 : 0) + 3, r * 43 + 3, 50, 37); } }
    }, true);
  }
  // 길 앞 가장자리 : 연석 · 풀 · 나무 말뚝 · 연석
  const LIP = [
    { geo: 'box', col: '#f4f1f7', sc: [0.56, 0.3, 0.5], y: -0.2 },
    { geo: 'sph', col: '#86cf86', sc: [0.66, 0.5, 0.55], y: -0.1 },
    { geo: 'cyl', col: '#c98a5a', sc: [0.3, 0.55, 0.3], y: -0.3 },
    { geo: 'box', col: '#e6d6e6', sc: [0.56, 0.3, 0.5], y: -0.2 },
    { geo: 'sph', col: '#4a7a6a', sc: [0.62, 0.42, 0.55], y: -0.15 },
  ];
  const PAL = [
    { lane: '#ffc93a', lip: '#fff3c4', side: '#eeb13a', terrain: '#a8dc8f', cliff: '#8f6f88', platBody: '#eeb13a', platTop: '#ffd65c' },   // 모찌네 동네 (노란 길)
    { lane: '#f3d9b1', lip: '#fff6e6', side: '#c9a27a', terrain: '#9fd68a', cliff: '#8a6f5a', platBody: '#c9a27a', platTop: '#f6e2bf' },   // 놀이터 가는 길 (흙길)
    { lane: '#9fd3ff', lip: '#e8f4ff', side: '#6fa8d8', terrain: '#f1dca8', cliff: '#a58a6f', platBody: '#6fa8d8', platTop: '#bfe3ff' },   // 놀이터 (파란 매트)
    { lane: '#c9b8ff', lip: '#f0e8ff', side: '#8a7ab8', terrain: '#7fae8a', cliff: '#4a3f6a', platBody: '#8a7ab8', platTop: '#ddd0ff' },   // 주민회관 가는 길 (저녁)
    { lane: '#5a6298', lip: '#c8d0ff', side: '#3a2e3e', terrain: '#2f4a4a', cliff: '#1f2440', platBody: '#5a64a0', platTop: '#aab4ff' },   // 마을 입구 가는 밤길
  ];
  const SKY = [
    { top: '#6cc4ff', bot: '#eefaff', fog: '#dff1ff', sun: 0xfff6e0, si: 1.1, hemi: [0xf4fbff, 0xa9c4a0], amb: 0.22 },    // 맑은 아침 하늘
    { top: '#7fdcd8', bot: '#f6ffe6', fog: '#e6f7e8', sun: 0xffffff, si: 1.05, hemi: [0xf4fff4, 0x9fc090], amb: 0.22 },    // 연두빛 산책길 하늘
    { top: '#6fbfff', bot: '#fff3c8', fog: '#fff0d8', sun: 0xfff0c8, si: 1.1, hemi: [0xfff8e8, 0xc8b090], amb: 0.22 },
    { top: '#4a3f86', bot: '#ffb08a', fog: '#c99aa8', sun: 0xffc8a0, si: 0.85, hemi: [0xffd8c8, 0x5a4a6a], amb: 0.3 },
    { top: '#0e1238', bot: '#3a4486', fog: '#2a3266', sun: 0xb8c8ff, si: 0.75, hemi: [0xc8d4ff, 0x2a2a4a], amb: 0.42 },   // 깜깜한 밤
  ];
  let curWorld = -1;
  const skyGroup = new T.Group(); scene.add(skyGroup);
  const starGeo = new T.BufferGeometry(); {
    const p = []; for (let i = 0; i < 900; i++) p.push((Math.random() - 0.5) * 360, Math.random() * 120 + 5, -120 - Math.random() * 60);
    starGeo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  }
  const stars = new T.Points(starGeo, new T.PointsMaterial({ color: 0xfff6d0, size: 0.9, sizeAttenuation: true, transparent: true, opacity: 0.9, fog: false }));
  scene.add(stars);
  function applyWorld(wi) {
    curWorld = wi; const s = SKY[wi];
    scene.background = skyTex(s.top, s.bot);
    scene.fog = new T.Fog(s.fog, 62, 210);
    sun.color.setHex(s.sun); sun.intensity = s.si; hemi.color.setHex(s.hemi[0]); hemi.groundColor.setHex(s.hemi[1]); amb.intensity = s.amb * 0.5;
    stars.visible = wi >= 3;
    skyGroup.clear();
    const add = (o) => { skyGroup.add(o); o.traverse(m => { if (m.material) { m.material = m.material.clone(); m.material.fog = false; } }); return o; };
    if (wi <= 2) { const g = new T.Group(); sph(g, glow('#fff3b0', 1.2), 0, 0, 0, 6, false); add(g); g.position.set(40, 45, -150); }
    if (wi === 3) {   // 노을 해 + 멀리 보이는 주민회관
      const g = new T.Group(); sph(g, glow('#ffb36b', 1.3), 0, 0, 0, 7, false); add(g); g.position.set(55, 14, -160);
      const h = new T.Group();
      box(h, '#f3e6d6', 0, 0, 0, 26, 9, 8, false); put(h, G.pyr, M('#b06a7a'), 0, 9, 0, 30, 6, 10, false);
      for (let i = -2; i <= 2; i++) cyl(h, '#ffffff', i * 4.6, 0, 4.2, 0.5, 8, false);
      for (let i = -3; i <= 3; i++) box(h, glow('#ffe9a0', 0.9), i * 3.4, 4.5, 4.05, 1.5, 2, 0.1, false);
      const sign = new T.Mesh(G.plane, new T.MeshBasicMaterial({ map: canvasTex('hallSign', 256, 64, (x, w, hh) => { x.fillStyle = '#fff6e8'; x.fillRect(0, 0, w, hh); x.strokeStyle = '#7a4a3a'; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, hh - 6); x.fillStyle = '#7a4a3a'; x.font = 'bold 40px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('주민회관', w / 2, hh / 2 + 2); }) }));
      sign.scale.set(10, 2.5, 1); sign.position.set(0, 10.6, 5.2); h.add(sign);
      cyl(h, '#ffffff', 11, 9, 0, 0.12, 8, false); box(h, M('#ff9ec4', { side: T.DoubleSide }), 12.3, 15, 0, 2.6, 1.6, 0.1, false);
      add(h); h.position.set(-10, -1, -110);
    }
    if (wi === 4) {   // 커다란 달 + 멀리 보이는 마을 입구 문
      const g = new T.Group(); sph(g, glow('#fff6d0', 1.4), 0, 0, 0, 8, false); add(g); g.position.set(-45, 40, -160);
      const gate = new T.Group();
      for (const dx of [-9, 9]) { cyl(gate, '#6a4a3a', dx, 0, 0, 0.9, 13, false); sph(gate, glow('#ffd27a', 1.2), dx, 14, 0, 1.2, false); }
      box(gate, '#7a5a42', 0, 11.5, 0, 22, 1.6, 1.2, false);
      const sign = new T.Mesh(G.plane, new T.MeshBasicMaterial({ map: canvasTex('gateSign', 256, 64, (x, w, hh) => { x.fillStyle = '#fff6e8'; x.fillRect(0, 0, w, hh); x.strokeStyle = '#6a4a3a'; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, hh - 6); x.fillStyle = '#6a4a3a'; x.font = 'bold 40px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('마을 입구', w / 2, hh / 2 + 2); }) }));
      sign.scale.set(9, 2.3, 1); sign.position.set(0, 9.2, 0.8); gate.add(sign);
      add(gate); gate.position.set(30, -1, -120);
    }
  }

  /* ---------- 배경 청크 (월드별 레고 배경) ---------- */
  const CH = 24, chunks = new Map();
  function rngOf(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  function tree(g, r, x, z, s, leaf) {
    cyl(g, '#a57a5c', x, -0.4, z, 0.14 * s, 1.3 * s);
    sph(g, leaf, x, -0.4 + 1.6 * s, z, 0.75 * s); sph(g, leaf, x - 0.45 * s, -0.4 + 1.25 * s, z + 0.2, 0.55 * s); sph(g, leaf, x + 0.45 * s, -0.4 + 1.3 * s, z - 0.1, 0.55 * s);
  }
  function lamp(g, x, z, col) {
    cyl(g, '#7a6a8a', x, -0.4, z, 0.07, 3.1); box(g, '#7a6a8a', x + 0.25, 2.6, z, 0.6, 0.08, 0.08);
    sph(g, glow(col || '#fff3b0', 1.3), x + 0.5, 2.5, z, 0.22, false);
  }
  function waterTower(g, x, y, z) {
    for (const dx of [-0.55, 0.55]) for (const dz of [-0.55, 0.55]) cyl(g, '#8a6a5a', x + dx, y, z + dz, 0.06, 1.3);
    cyl(g, '#c99a7a', x, y + 1.3, z, 0.95, 1.4); box(g, '#a57a5c', x, y + 1.7, z, 1.95, 0.08, 1.95, false);
    cone(g, '#8a5f4a', x, y + 2.7, z, 1.05, 0.8);
  }
  function house(g, r, x, z, w) {
    const wall = pick(r, ['#fff0d0', '#dceeff', '#ffe0ec', '#e2f7d6', '#ece2ff']), roof = pick(r, ['#ff6f9e', '#6fa8ff', '#ffaa3b', '#9a7ae6', '#4fc48f']);
    const h = 2 + r() * 1.2;
    box(g, wall, x, -0.4, z, w, h, 2.6);
    put(g, G.pyr, roof, x, -0.4 + h, z, w + 0.5, 1.4, 3.1, true);
    box(g, '#c99a7a', x - w * 0.25, -0.4, z + 1.31, 0.6, 1.1, 0.06, false);
    for (const dx of [0.15, 0.32]) box(g, glow('#fff3b0', 0.35), x + w * dx, -0.4 + h * 0.5, z + 1.31, 0.45, 0.45, 0.06, false);
    if (r() < 0.6) box(g, '#c98a8a', x + w * 0.3, -0.4 + h + 0.3, z - 0.4, 0.35, 1.0, 0.35);
    // 우체통·꽃
    box(g, '#ff7a8a', x + w * 0.45 + 0.4, -0.4, z + 1.6, 0.3, 0.75, 0.3);
    for (let i = 0; i < 4; i++) sph(g, pick(r, ['#ff9ec4', '#ffe066', '#c9b8ff']), x - w / 2 + 0.3 + i * 0.35, -0.25, z + 1.55, 0.14, false);
  }
  function building(g, r, x, z, w, h, d) {
    const wall = pick(r, ['#ffb3cf', '#ffd59e', '#a9d4ff', '#c9b8ff', '#a8e6c4', '#ffe08a', '#ff9fb0']);
    const m = new T.Mesh(G.box, buildingMats(wall, pick(r, ['#9fd3ff', '#b9c8ff', '#a8e6ff'])));
    m.position.set(x, -0.4, z); m.scale.set(w, h, d); m.castShadow = true; m.receiveShadow = true; g.add(m);
    box(g, new T.Color(wall).multiplyScalar(0.8).getStyle(), x, -0.4 + h, z, w + 0.2, 0.25, d + 0.2);
    const top = -0.4 + h + 0.25;
    const k = r();
    if (k < 0.45) waterTower(g, x + (r() - 0.5) * w * 0.4, top, z);
    else if (k < 0.7) { box(g, '#bfe8a8', x, top, z, w * 0.8, 0.3, d * 0.8); tree(g, r, x - w * 0.2, z, 0.6, '#8fd18f'); tree(g, r, x + w * 0.2, z + 0.4, 0.5, '#ffb7d5'); }
    else { box(g, '#c9c2d6', x - w * 0.2, top, z, 1, 0.7, 1); cyl(g, '#9a90b0', x + w * 0.25, top, z, 0.05, 2.2); sph(g, glow('#ff6b8b', 1.2), x + w * 0.25, top + 2.25, z, 0.12, false); }
    // 간판
    if (r() < 0.4) { const sc = pick(r, ['#ff9ec4', '#ffd66b', '#9fd3ff']); box(g, glow(sc, 0.5), x - w / 2 - 0.05, 2 + r() * 3, z + d / 2 - 0.6, 0.12, 1.6, 0.7); }
  }
  function cloudPuff(g, x, y, z, s, col = '#ffffff') {
    const m = M(col, { roughness: 0.95 });
    sph(g, m, x, y, z, 1.2 * s, false); sph(g, m, x - 1.2 * s, y - 0.3 * s, z, 0.85 * s, false); sph(g, m, x + 1.2 * s, y - 0.25 * s, z, 0.9 * s, false); sph(g, m, x + 0.4 * s, y + 0.6 * s, z - 0.2, 0.8 * s, false);
  }
  function buildChunk(g, wi, x0, x1, r) {
    const Wd = WORLDS[wi], cx = (x0 + x1) / 2, L = x1 - x0 + 0.05;
    // 트랙 뒤쪽 땅 + 낭떠러지 아래
    const P = PAL[wi];
    box(g, P.terrain, cx, -0.9, -16, L, 0.5, 24.5, false);
    box(g, P.cliff, cx, -12, -16, L, 11.1, 24.5, false);
    box(g, new T.Color(P.cliff).multiplyScalar(0.5).getStyle(), cx, -14, 0, L, 1, 12, false);
    // 앞쪽 전경 (카메라 가까이)
    for (let x = x0 + r() * 3; x < x1; x += 3 + r() * 5) {
      const fx = x, fz = 5 + r() * 2.5;
      if (wi === 2) { put(g, G.hemi, M('#f1dca8', { roughness: 1 }), fx, -0.75, fz, 1.6 + r(), 0.5, 1.2, false); if (r() < 0.5) sph(g, pick(r, ['#ff9ec4', '#9fd3ff', '#ffe066']), fx + 0.4, -0.35, fz, 0.22, false); }
      else { const leaf = pick(r, wi === 4 ? ['#2f5a52', '#3a6a5a'] : wi === 3 ? ['#6f9a7a', '#5f8a70'] : ['#8fd18f', '#7cc48a', '#a6dc9a']); sph(g, leaf, fx, -0.6, fz, 0.6 + r() * 0.5, false); sph(g, leaf, fx + 0.6, -0.7, fz + 0.2, 0.45, false); for (let k = 0; k < 3; k++) sph(g, pick(r, ['#ff9ec4', '#ffe066', '#fff']), fx - 0.3 + k * 0.35, -0.1, fz + 0.5, 0.12, false); }
    }
    const fence = (z, col) => { for (let x = x0; x < x1; x += 0.8) box(g, col, x, -0.5, z, 0.12, 0.7, 0.12, false); box(g, col, cx, -0.05, z, L, 0.08, 0.08, false); box(g, col, cx, -0.3, z, L, 0.08, 0.08, false); };
    const hydrant = (x, z) => { cyl(g, '#ff5a5a', x, -0.7, z, 0.2, 0.7); sph(g, '#ff5a5a', x, 0, z, 0.2); box(g, '#ff8a8a', x, -0.4, z, 0.55, 0.12, 0.12, false); };
    const mailbox = (x, z) => { cyl(g, '#a57a5c', x, -0.7, z, 0.05, 1.1); box(g, '#ff7a9a', x, 0.35, z, 0.55, 0.38, 0.4); };
    const bench = (x, z) => { box(g, '#c98a5a', x, -0.2, z, 1.6, 0.1, 0.5); box(g, '#c98a5a', x, 0, z - 0.25, 1.6, 0.45, 0.08); for (const dx of [-0.65, 0.65]) box(g, '#6f5a4a', x + dx, -0.7, z, 0.1, 0.5, 0.45, false); };
    const hill = (x, z, rr, col) => put(g, G.hemi, M(col, { roughness: 1 }), x, -1, z, rr * 2, rr * 0.9, rr * 1.4, false);
    if (wi === 0) {   // 모찌네 집 앞과 동네
      box(g, '#f3c6d8', cx, -0.65, -4.6, L, 0.3, 1.8, false);                       // 보도
      fence(-3.75, '#ffffff');
      for (let x = x0 + 1 + r() * 2; x < x1; x += 7 + r() * 2) lamp(g, x, -4.9);
      for (let x = x0 + 3 + r() * 2; x < x1; x += 5 + r() * 3) { if (r() < 0.5) hydrant(x, -5); else mailbox(x, -5); }
      box(g, '#a99cbd', cx, -0.7, -7.6, L, 0.2, 4.2, false);                        // 골목길
      for (let x = x0; x < x1; x += 2.4) box(g, '#ffffff', x + 0.6, -0.49, -7.6, 1.2, 0.02, 0.18, false);
      for (let x = x0 + 1; x < x1; ) { const w = 2.8 + r() * 1.4; house(g, r, x + w / 2, -11.5, w); x += w + 0.8 + r() * 1.5; }
      for (let x = x0 + 1; x < x1; x += 2.5 + r() * 2) tree(g, r, x, -14.5 - r() * 2, 0.9 + r() * 0.4, pick(r, ['#8fd18f', '#ffb7d5', '#a6dc9a']));
      for (let x = x0; x < x1; ) { const w = 2.8 + r() * 1.4; house(g, r, x + w / 2, -19 - r() * 2, w); x += w + 1 + r() * 2; }
      for (let i = 0; i < 3; i++) hill(x0 + r() * L, -40 - r() * 10, 10 + r() * 8, pick(r, ['#b9e3a8', '#c8ecb4', '#a8d898']));
      if (r() < 0.8) cloudPuff(g, cx + (r() - 0.5) * 20, 13 + r() * 5, -30 - r() * 10, 1.6 + r());
      if (x0 === 0) {   // 출발 지점 : 모찌네 집
        const hx = 1.5, hz = -6.4;
        box(g, '#fff6ea', hx, -0.4, hz, 4.6, 3.4, 3.2); put(g, G.pyr, M('#ff8a8a'), hx, 3, hz, 5.4, 2, 3.8, true);
        box(g, '#c99a7a', hx - 0.2, -0.4, hz + 1.61, 1.1, 2, 0.08, false); sph(g, '#ffe066', hx + 0.2, 0.6, hz + 1.7, 0.08, false);
        for (const dx of [-1.5, 1.3]) box(g, glow('#fff3b0', 0.4), hx + dx, 1.1, hz + 1.61, 0.8, 0.8, 0.06, false);
        box(g, '#c98a8a', hx + 1.4, 3.2, hz - 0.5, 0.5, 1.4, 0.5);
        const sign = new T.Mesh(G.plane, new T.MeshBasicMaterial({ transparent: true, map: canvasTex('mochiHouse', 256, 80, (x, w, h) => { x.fillStyle = '#fffaf0'; x.beginPath(); x.roundRect ? x.roundRect(4, 4, w - 8, h - 8, 30) : x.rect(4, 4, w - 8, h - 8); x.fill(); x.strokeStyle = '#a57a5c'; x.lineWidth = 6; x.stroke(); x.fillStyle = '#7a4a3a'; x.font = 'bold 38px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Mochi House', w / 2, h / 2 + 2); }) }));
        sign.scale.set(2.2, 0.7, 1); sign.position.set(hx, 2.4, hz + 1.65); g.add(sign);
        put(g, G.hemi, M('#e8c8a0'), hx - 3.2, -0.7, hz + 1.8, 1.4, 0.5, 1, true);    // 강아지 방석
      }
    } else if (wi === 1) {   // 놀이터 가는 길 (공원 산책길)
      for (let x = x0; x < x1; x += 1.4) put(g, G.box, M('#7cc48a', { roughness: 0.9 }), x + 0.7, -0.7, -4.2, 1.3, 0.8, 0.9, false);   // 산울타리
      for (let x = x0 + r() * 2; x < x1; x += 1.2 + r()) sph(g, pick(r, ['#ff9ec4', '#ffe066', '#c9b8ff', '#ffffff']), x, 0.15, -4.2 + (r() - 0.5) * 0.6, 0.14, false);
      for (let x = x0 + 2 + r() * 3; x < x1; x += 8 + r() * 4) bench(x, -5.6);
      for (let x = x0 + 4 + r() * 2; x < x1; x += 7 + r() * 2) lamp(g, x, -5.2);
      for (let x = x0 + 1; x < x1; x += 2.2 + r() * 2.5) tree(g, r, x, -8 - r() * 6, 1 + r() * 0.5, pick(r, ['#ffb7d5', '#8fd18f', '#ffc8e0', '#a6dc9a']));
      for (let i = 0; i < 4; i++) { const fx = x0 + r() * L, fz = -6.5 - r() * 3; for (let k = 0; k < 6; k++) sph(g, pick(r, ['#ff6f9e', '#ffd34d', '#ffffff', '#c9b8ff']), fx + (k % 3) * 0.35, -0.45, fz + Math.floor(k / 3) * 0.35, 0.18, false); box(g, '#a57a5c', fx + 0.35, -0.7, fz + 0.18, 1.3, 0.2, 0.9, false); }
      if (r() < 0.45) { house(g, r, x0 + r() * L, -16, 3.2); }    // 꽃집 · 가게
      for (let i = 0; i < 3; i++) hill(x0 + r() * L, -36 - r() * 12, 9 + r() * 9, pick(r, ['#a8dc8f', '#bfe8a8', '#98d088']));
      if (r() < 0.8) cloudPuff(g, cx + (r() - 0.5) * 20, 12 + r() * 6, -30 - r() * 10, 1.5 + r());
    } else if (wi === 2) {   // 놀이터
      fence(-3.8, '#ffd6a0');
      const slide = (x, z) => { box(g, '#ffd34d', x, -0.7, z, 0.9, 2.6, 0.9); for (let k = 0; k < 4; k++) box(g, '#9fd3ff', x - 0.55, -0.4 + k * 0.6, z, 0.1, 0.08, 0.9, false); const sl = box(g, '#ff9ec4', x + 1.7, 0.4, z, 3.6, 0.15, 0.9); sl.rotation.z = -0.55; };
      const swing = (x, z) => { for (const dz of [-1.2, 1.2]) for (const dx of [-0.6, 0.6]) { const p = cyl(g, '#c98a5a', x + dx * 0.4, -0.7, z + dz, 0.07, 3); p.rotation.x = dx * 0.15; } box(g, '#c98a5a', x, 2.25, z, 0.16, 0.16, 2.6); for (const dz of [-0.5, 0.5]) { cyl(g, '#8a7a6a', x, 0.3, z + dz, 0.015, 1.95, false); box(g, '#ff9ec4', x, 0.25, z + dz, 0.5, 0.06, 0.25); } };
      const sandbox = (x, z) => { box(g, '#c98a5a', x, -0.7, z, 3, 0.35, 2.2); box(g, '#ffe6a8', x, -0.55, z, 2.7, 0.25, 1.9, false); sph(g, '#ff7a8a', x + 0.6, -0.2, z, 0.2, false); };
      const tunnel = (x, z) => { ['#ff9ec4', '#ffe066', '#9fd3ff'].forEach((c, k) => { const t = cyl(g, c, x + k * 0.9, -0.05, z, 0.7, 0.85); t.rotation.z = Math.PI / 2; }); };
      const seesaw = (x, z) => { cyl(g, '#6fa8d8', x, -0.7, z, 0.2, 0.5); const b = box(g, '#ffd34d', x, -0.2, z, 3.2, 0.12, 0.4); b.rotation.z = 0.18; };
      const kinds = [slide, swing, sandbox, tunnel, seesaw];
      for (let x = x0 + 2 + r() * 3; x < x1; x += 6 + r() * 4) pick(r, kinds)(x, -7.5 - r() * 3);
      for (let x = x0 + 1 + r() * 4; x < x1; x += 7 + r() * 5) pick(r, kinds)(x, -14 - r() * 3);
      for (let x = x0 + 1; x < x1; x += 3 + r() * 3) tree(g, r, x, -19 - r() * 4, 1.1 + r() * 0.4, pick(r, ['#8fd18f', '#a6dc9a', '#ffb7d5']));
      for (let x = x0 + 3 + r() * 2; x < x1; x += 9 + r() * 3) lamp(g, x, -4.9);
      for (let i = 0; i < 3; i++) hill(x0 + r() * L, -40 - r() * 10, 10 + r() * 8, pick(r, ['#b9e3a8', '#c8ecb4']));
      if (r() < 0.8) cloudPuff(g, cx + (r() - 0.5) * 20, 13 + r() * 5, -30 - r() * 10, 1.6 + r());
    } else if (wi === 4) {   // 마을 입구 가는 밤길 (달빛 숲)
      for (let x = x0 + 1 + r() * 2; x < x1; x += 6 + r() * 3) lamp(g, x, -4.6, '#ffd27a');
      for (let x = x0; x < x1; x += 1.6) put(g, G.box, M('#5a4652'), x + 0.8, -0.6, -3.9, 0.14, 0.9, 0.14, false);   // 나무 울타리
      box(g, '#5a4652', cx, -0.25, -3.9, L, 0.08, 0.08, false);
      for (let x = x0 + 1; x < x1; x += 1.6 + r() * 1.8) tree(g, r, x, -7 - r() * 9, 1.1 + r() * 0.7, pick(r, ['#2f5a52', '#3a6a5a', '#24484a', '#3f5a78']));
      for (let i = 0; i < 6; i++) { const mx = x0 + r() * L, mz = -5 - r() * 4; cyl(g, '#f0e6d6', mx, -0.7, mz, 0.06, 0.3, false); put(g, G.hemi, glow(pick(r, ['#9fe6ff', '#ff9ccf', '#c9b8ff']), 0.9), mx, -0.4, mz, 0.4, 0.25, 0.4, false); }   // 빛나는 버섯
      for (let i = 0; i < 10; i++) sph(g, glow('#f4ff9a', 1.6), x0 + r() * L, 0.5 + r() * 3.5, -3 - r() * 10, 0.07, false);   // 반딧불
      for (let x = x0 + 1; x < x1; x += 3 + r() * 3) tree(g, r, x, -19 - r() * 4, 1.4 + r() * 0.5, pick(r, ['#1f3a44', '#243a5a']));
      for (let i = 0; i < 3; i++) hill(x0 + r() * L, -42 - r() * 10, 10 + r() * 8, pick(r, ['#1f2a50', '#28305a']));
    } else {   // 주민회관 가는 길 (노을 진 저녁 동네)
      box(g, '#d8b8c8', cx, -0.65, -4.6, L, 0.3, 1.8, false);
      fence(-3.75, '#f0e0ff');
      for (let x = x0 + 1 + r() * 2; x < x1; x += 5 + r() * 2) lamp(g, x, -4.9, '#ffd27a');
      box(g, '#8a7a9a', cx, -0.7, -7.6, L, 0.2, 4.2, false);
      for (let x = x0; x < x1; x += 2.4) box(g, '#ffe9c8', x + 0.6, -0.49, -7.6, 1.2, 0.02, 0.18, false);
      for (let x = x0 + 1; x < x1; ) { const w = 2.8 + r() * 1.4; house(g, r, x + w / 2, -11.5, w); x += w + 0.8 + r() * 1.5; }
      if (r() < 0.5) {   // 밤톨이네 빵집
        const bx = x0 + 4 + r() * (L - 8), bz = -16;
        box(g, '#ffe8c8', bx, -0.4, bz, 4, 2.8, 2.6); put(g, G.pyr, M('#c98a5a'), bx, 2.4, bz, 4.6, 1.4, 3.1, true);
        box(g, glow('#ffd27a', 0.7), bx - 0.8, 0.4, bz + 1.31, 1.4, 1, 0.06, false);
        put(g, G.sph, M('#d9a060'), bx + 0.9, 2.1, bz + 1.4, 1.2, 0.6, 0.4, false);   // 빵 간판
      }
      for (let x = x0 + 1; x < x1; x += 2.5 + r() * 2) tree(g, r, x, -20 - r() * 3, 1 + r() * 0.4, pick(r, ['#6f9a7a', '#8a7aa8', '#5f8a70']));
      for (let i = 0; i < 3; i++) hill(x0 + r() * L, -42 - r() * 10, 10 + r() * 8, pick(r, ['#7a8aa0', '#8a7aa8']));
    }
  }
  function ensureChunks(wi, camX) {
    if (curWorld !== wi) { for (const g of chunks.values()) scene.remove(g); chunks.clear(); applyWorld(wi); }
    const a = Math.floor((camX - 22) / CH), b = Math.floor((camX + 40) / CH);
    for (let i = a; i <= b; i++) if (!chunks.has(i)) { const g = new T.Group(); buildChunk(g, wi, i * CH, (i + 1) * CH, rngOf(wi * 100003 + i * 7919 + 17)); scene.add(g); chunks.set(i, g); }
    for (const [i, g] of chunks) if (i < a - 1 || i > b + 1) { scene.remove(g); chunks.delete(i); }
  }

  /* ---------- 트랙(달리는 길) ---------- */
  const segPool = [];
  function getSeg(i, wi) {
    if (!segPool[i]) {
      const g = new T.Group();
      const tex = brickTex('#ffffff', '#000000').clone(); tex.needsUpdate = true;
      const side = new T.MeshStandardMaterial({ map: tex, roughness: 0.8 });
      const body = new T.Mesh(G.box, [side, side, side, side, side, side]); body.receiveShadow = true; body.castShadow = true; g.add(body);
      const ttex = laneTex(0).clone(); ttex.needsUpdate = true;
      const top = new T.Mesh(G.box, new T.MeshStandardMaterial({ map: ttex, roughness: 0.85 })); top.receiveShadow = true; g.add(top);
      const lip = new T.InstancedMesh(G.sph, M('#ffffff'), 80); lip.receiveShadow = true; lip.castShadow = true; g.add(lip);
      scene.add(g); segPool[i] = { g, body, top, lip, tex, ttex, side, wi: -1 };
    }
    const s = segPool[i];
    if (s.wi !== wi) {
      const Wd = WORLDS[wi];
      const P = PAL[wi];
      s.tex.image = frontTex(wi).image; s.tex.needsUpdate = true;
      s.ttex.image = laneTex(wi).image; s.ttex.needsUpdate = true;
      const lp = LIP[wi] || LIP[0]; s.lip.geometry = G[lp.geo]; s.lip.material = M(lp.col); s.lp = lp; s.wi = wi;
    }
    return s;
  }
  const _m4 = new T.Matrix4();
  function drawTrack(camX, gaps, wi) {
    const a0 = camX - 16, end = camX + 34;
    const segs = []; let cur = a0;
    for (const g of gaps) { const g0 = g.x0 / U, g1 = g.x1 / U; if (g1 < a0 || g0 > end) continue; if (g0 > cur) segs.push([cur, g0]); cur = Math.max(cur, g1); }
    if (cur < end) segs.push([cur, end]);
    let i = 0;
    for (const [a, b] of segs) {
      const s = getSeg(i++, wi), L = b - a; s.g.visible = true;
      s.body.position.set((a + b) / 2, -6, -0.6); s.body.scale.set(L, 6, 5.6);
      s.tex.repeat.set(L / 3, 2);
      s.ttex.repeat.set(L / 1.6, 5.7 / 1.6);
      s.top.position.set((a + b) / 2, -0.32, -0.6); s.top.scale.set(L + 0.06, 0.34, 5.7);
      let n = 0; const st = Math.ceil(a / 0.6) * 0.6, lp = s.lp || LIP[0];
      for (let x = st; x < b - 0.1 && n < 80; x += 0.6) { _m4.makeScale(lp.sc[0], lp.sc[1], lp.sc[2]); _m4.setPosition(x, lp.y, 2.25); s.lip.setMatrixAt(n++, _m4); }
      s.lip.count = n; s.lip.instanceMatrix.needsUpdate = true;
    }
    for (; i < segPool.length; i++) segPool[i].g.visible = false;
  }

  /* ---------- 게임 오브젝트 ---------- */
  const entObjs = new Map(), shotObjs = new Map(), bshotObjs = new Map();
  let bossObj = null, bossType = '', shieldObj = null;
  function makeEnt(e, wi) {
    const Wd = WORLDS[wi], g = new T.Group();
    switch (e.type) {
      case 'coin': put(g, G.star, M('#ffd34d', { emissive: '#8a6400', emissiveIntensity: 0.45, metalness: 0.35, roughness: 0.3 }), 0, 0, 0, 1.15, 1.15, 1.15, true); break;
      case 'spike': {
        if (e.rock) {
          if (e.pot) { cyl(g, '#d98a6a', 0.5, 0, 0, 0.42, 0.55); put(g, G.cyl, M('#c4704f'), 0.5, 0.5, 0, 0.98, 0.14, 0.98, true); sph(g, '#8fd18f', 0.5, 0.7, 0, 0.32); sph(g, '#ff9ec4', 0.62, 0.92, 0.1, 0.14, false); }
          else { put(g, G.dode, M('#8a7f9a', { flatShading: true, emissive: '#ff6a3a', emissiveIntensity: 0.15 }), 0.5, 0.35, 0, 0.95, 0.8, 0.95, true); for (let k = 0; k < 3; k++) cone(g, '#6f6580', 0.2 + k * 0.3, 0.4, 0.2, 0.12, 0.5); }
          break;
        }
        cone(g, M(Wd.spike, { roughness: 0.35 }), 0, 0, 0, 0.45, 0.9);
        put(g, G.ring, M('#ffffff'), 0, 0.3, 0, 0.62, 0.62, 2).rotation.x = Math.PI / 2;
        sph(g, '#ffffff', 0, 0.9, 0, 0.08, false); break;
      }
      case 'bar': {
        const tex = stripeTex('#ffffff', Wd.spike).clone(); tex.needsUpdate = true; tex.repeat.set(1, 8);
        const m = new T.Mesh(G.cyl, new T.MeshStandardMaterial({ map: tex, roughness: 0.4 })); m.scale.set(1.3, 14, 1.3); m.castShadow = true; g.add(m);
        sph(g, M('#ffffff', { roughness: 0.4 }), 0, 0, 0, 0.66);
        box(g, glow('#ffffff', 0.2), 0, 0.9, 0.7, 0.55, 0.45, 0.05, false);
        break;
      }
      case 'slime': {
        const b = put(g, G.sph, M(Wd.slime, { transparent: true, opacity: 0.9, roughness: 0.18, emissive: Wd.slime, emissiveIntensity: 0.12 }), 0, 0.42, 0, 1.15, 0.9, 1.0, true);
        sph(g, '#2a1830', -0.18, 0.55, 0.45, 0.07, false); sph(g, '#2a1830', 0.18, 0.55, 0.45, 0.07, false);
        sph(g, M('#ffffff', { transparent: true, opacity: 0.7 }), -0.22, 0.72, 0.35, 0.1, false);
        g.userData.body = b; break;
      }
      case 'popper': {
        const mound = put(g, G.hemi, M('#a58a6f', { roughness: 1 }), 0, -0.05, 0, 1.3, 0.5, 1.1, false);
        for (let k = 0; k < 4; k++) put(g, G.dode, M('#8f775f', { flatShading: true }), Math.cos(k * 1.6) * 0.6, 0, Math.sin(k * 1.6) * 0.5, 0.25, 0.2, 0.25, false);
        const bd = new T.Group(); g.add(bd);
        put(bd, G.sph, M('#ff9a5a', { roughness: 0.25, emissive: '#ff6a2a', emissiveIntensity: 0.15 }), 0, 0.45, 0, 1.0, 0.9, 0.95, true);
        sph(bd, '#2a1830', -0.17, 0.6, 0.42, 0.07, false); sph(bd, '#2a1830', 0.17, 0.6, 0.42, 0.07, false);
        for (let k = 0; k < 3; k++) cone(bd, '#ffe066', -0.25 + k * 0.25, 0.82, 0, 0.08, 0.25);
        g.userData.body = bd; g.userData.mound = mound; break;
      }
      case 'hopper': {
        const bd = new T.Group(); g.add(bd);
        put(bd, G.sph, M('#b8f06a', { transparent: true, opacity: 0.9, roughness: 0.18, emissive: '#7ab83a', emissiveIntensity: 0.15 }), 0, 0.42, 0, 1.05, 0.95, 0.95, true);
        sph(bd, '#2a1830', -0.17, 0.58, 0.42, 0.07, false); sph(bd, '#2a1830', 0.17, 0.58, 0.42, 0.07, false);
        for (const s of [-1, 1]) put(bd, G.sph, M('#9cdc5a'), s * 0.3, 0.05, 0.2, 0.35, 0.18, 0.4, false);
        g.userData.body = bd; break;
      }
      case 'flyer': {
        sph(g, M('#8f7fd8', { roughness: 0.4 }), 0, 0, 0, 0.42);
        sph(g, glow('#ffe066', 1.2), -0.15, 0.08, 0.38, 0.08, false); sph(g, glow('#ffe066', 1.2), 0.15, 0.08, 0.38, 0.08, false);
        const wl = new T.Group(), wr = new T.Group(); g.add(wl); g.add(wr);
        put(wl, G.star, M('#c9b8ff', { side: T.DoubleSide }), -0.55, 0, 0, 0.9, 0.6, 0.3, false);
        put(wr, G.star, M('#c9b8ff', { side: T.DoubleSide }), 0.55, 0, 0, 0.9, 0.6, 0.3, false);
        g.userData.wings = [wl, wr]; break;
      }
      case 'turret': {
        cyl(g, M('#9a90b0', { metalness: 0.4, roughness: 0.4 }), 0, 0, 0, 0.5, 0.45);
        sph(g, M('#c9c2d6', { metalness: 0.4, roughness: 0.35 }), 0, 0.7, 0, 0.45);
        const br = put(g, G.cyl, M('#5b6380', { metalness: 0.5 }), 0, 0.75, 0, 0.26, 0.8, 0.26, true); br.rotation.z = Math.PI / 2; br.position.x = 0;
        g.userData.lamp = sph(g, glow('#ff4f7a', 1.4), 0, 1.15, 0, 0.1, false); g.scale.setScalar(1.3);
        break;
      }
      case 'roller': {
        const rk = put(g, G.dode, M('#a48f7a', { flatShading: true, roughness: 0.95 }), 0, 0.65, 0, 1.3, 1.3, 1.3, true);
        g.userData.rock = rk; break;
      }
      case 'gate': {
        for (const z of [-1.4, 1.4]) { cyl(g, M('#5f52a3', { metalness: 0.4 }), 0.33, 0, z, 0.12, 2.1); sph(g, glow('#3a9bff', 1), 0.33, 2.15, z, 0.16, false); }
        g.userData.beam = put(g, G.box, M('#3a9bff', { emissive: '#3a9bff', emissiveIntensity: 1.8, transparent: true, opacity: 0.85 }), 0.33, 0, 0, 0.5, 0.42, 2.8, false);
        break;
      }
      case 'heal': put(g, G.heart, M('#ff6b8b', { emissive: '#ff3060', emissiveIntensity: 0.35, roughness: 0.3 }), 0, 0, 0, 1.2, 1.2, 1.2, true); break;
      case 'lflower': {   // 레이저 꽃
        const hy = (e.tall ? 52 : 26) / U, by = (e.tall ? 52 : 24) / U;
        cyl(g, '#5fb86a', 0, 0, 0, 0.1, hy);
        for (const d of [-1, 1]) { const l = put(g, G.sph, M('#7cd07a'), d * 0.22, hy * 0.35, 0.05, 0.42, 0.14, 0.22, false); l.rotation.z = d * 0.5; }
        const head = new T.Group(); head.position.set(0, hy, 0.05); head.scale.setScalar(1.45); g.add(head);
        for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; sph(head, M('#ff8fd0', { roughness: 0.45 }), Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0, 0.15, false); }
        const core = new T.MeshStandardMaterial({ color: '#ffe066', emissive: '#ff4fd8', emissiveIntensity: 0.3, roughness: 0.4 });
        sph(head, core, 0, 0, 0.06, 0.15, false);
        const bm = new T.MeshBasicMaterial({ color: '#ff2fb8', fog: false }), bc = new T.MeshBasicMaterial({ color: '#ffd6f0', fog: false });
        const beams = [-1, 1].map(d => { const b = put(g, G.box, bm, d * (190 / U / 2 + 0.15), by - 0.07, 0.3, 190 / U, 0.14, 0.2, false); put(b, G.box, bc, 0, 0.3, 0.6, 1, 0.4, 0.2, false); return b; });
        const halo = sph(g, M('#ff4fd8', { emissive: '#ff4fd8', emissiveIntensity: 1.5, transparent: true, opacity: 0.35 }), 0, hy, 0.05, 0.42, false);
        g.userData = { head, core, beams, halo }; break;
      }
      case 'gum': {   // 분홍 껌
        const w = e.w / U;
        put(g, G.sph, M('#ff9ccf', { roughness: 0.22 }), w / 2, 0.03, 0.2, w, 0.16, 1.6, false);
        for (let k = 0; k < 3; k++) sph(g, M('#ffd1e8', { roughness: 0.2 }), w * (0.25 + k * 0.25), 0.08, 0.2 + (k - 1) * 0.35, 0.09, false);
        const bub = sph(g, M('#ffb6dc', { transparent: true, opacity: 0.8, roughness: 0.1 }), w / 2, 0.5, 0.2, 0.4, false); bub.visible = false;
        g.userData = { bub }; break;
      }
      case 'potion': {   // 약병
        sph(g, M('#b8f0ff', { transparent: true, opacity: 0.75, roughness: 0.05, emissive: '#7fd8ff', emissiveIntensity: 0.6 }), 0, -0.1, 0, 0.42);
        sph(g, glow('#ff7ad1', 1.3), 0, -0.15, 0, 0.3, false);
        cyl(g, M('#b8f0ff', { transparent: true, opacity: 0.8 }), 0, 0.22, 0, 0.13, 0.35); cyl(g, '#c98a5a', 0, 0.55, 0, 0.15, 0.18);
        put(g, G.ring, glow('#ffe066', 1.4), 0, -0.1, 0, 1.5, 1.5, 3, false).rotation.x = Math.PI / 2;
        g.userData.ring = g.children[g.children.length - 1]; g.scale.setScalar(1.3); break;
      }
      case 'plat': {
        const w = e.w / U;
        const pb = PAL[wi].platBody || Wd.near, pt = PAL[wi].platTop || Wd.top;
        box(g, M(pb), w / 2, -0.55, 0, w, 0.55, 2.4); box(g, M(pt), w / 2, -0.06, 0, w + 0.1, 0.14, 2.5);
        for (let x = 0.3; x < w; x += 0.6) sph(g, M(pt), x, -0.1, 1.2, 0.2, false);
        break;
      }
      case 'goal': {
        cyl(g, '#ffffff', 0, 0, 0, 0.12, 5.3); sph(g, M('#ffd34d', { metalness: 0.5, roughness: 0.3 }), 0, 5.4, 0, 0.3);
        const f = box(g, M('#a9c8ff', { side: T.DoubleSide }), 1.1, 3.9, 0, 2.2, 1.3, 0.06); g.userData.flag = f;
        put(g, G.heart, M('#ff9ec4'), 1.1, 4.55, 0.1, 0.6, 0.6, 0.6, false);
        box(g, '#c9b8ff', 0, 0, 0, 1.2, 0.3, 1.2);
        break;
      }
      default: return null;
    }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(g); return g;
  }
  // 로즈의 꽃 환각 : 별 ↔ 장애물 모습이 바뀌어 보여요
  const altObjs = new Map(), HALLU = new Set(['spike', 'slime', 'hopper', 'flyer', 'roller']);
  function makeAlt(e) {
    const g = new T.Group();
    if (e.type === 'coin') { cone(g, M('#ff6f9e', { roughness: 0.35 }), 0, -0.45, 0, 0.45, 0.9); put(g, G.ring, M('#ffffff'), 0, -0.15, 0, 0.62, 0.62, 2).rotation.x = Math.PI / 2; }
    else put(g, G.star, M('#ffd34d', { emissive: '#8a6400', emissiveIntensity: 0.45, metalness: 0.35, roughness: 0.3 }), 0, 0, 0, 1.15, 1.15, 1.15, true);
    scene.add(g); return g;
  }
  function syncEnts(R, wi) {
    const seen = new Set(), hal = R.halluc > 0;
    for (const e of R.ents) {
      const sx = e.x - R.cam; if (sx < -260 || sx > 1300) continue;
      let o = entObjs.get(e);
      if (o === undefined) { o = makeEnt(e, wi); entObjs.set(e, o); }
      if (!o) continue;
      seen.add(e);
      const swap = hal && (e.type === 'coin' || (HALLU.has(e.type) && !e.rock));
      let alt = altObjs.get(e);
      if (swap && !alt) { alt = makeAlt(e); altObjs.set(e, alt); }
      if (alt) { alt.visible = swap; if (swap) { const yy = e.type === 'coin' ? Y3(e.y) : e.type === 'flyer' ? Y3(e.y) : 0.75; alt.position.set(X3(e.x) + (e.type === 'spike' ? 0.5 : 0), yy, 0); alt.rotation.y = R.t * 3; } }
      o.visible = !swap;
      const x = X3(e.x);
      switch (e.type) {
        case 'coin': o.position.set(x, Y3(e.y) + Math.sin(R.t * 4 + e.x) * 0.06, 0); o.rotation.y = R.t * 3 + e.x * 0.05; break;
        case 'spike': o.position.set(x + 0.5, 0, 0); break;
        case 'bar': o.position.set(x + 0.7, Y3(GY - 46), 0); break;
        case 'slime': o.position.set(x, 0, 0); { const s = Math.sin(e.t * 8) * 0.08; o.scale.set(1 - s, 1 + s, 1); } break;
        case 'popper': o.position.set(x, 0, 0); o.userData.body.position.y = e.st === 1 ? e.jy / U : -0.75 + (e.st === 0 ? Math.abs(Math.sin(e.t * 18)) * 0.08 : 0); o.userData.mound.scale.x = 1.3 + (e.st === 0 ? Math.sin(e.t * 20) * 0.06 : 0); break;
        case 'hopper': o.position.set(x, 0, 0); { o.userData.body.position.y = e.jy / U; const s = e.jy > 0 ? 0.1 : -0.08; o.userData.body.scale.set(1 - s, 1 + s, 1); } break;
        case 'flyer': o.position.set(x, Y3(e.y + Math.sin(e.t * 5) * 8), 0); o.userData.wings[0].rotation.y = Math.sin(e.t * 18) * 0.7; o.userData.wings[1].rotation.y = -Math.sin(e.t * 18) * 0.7; break;
        case 'turret': o.position.set(x, 0, 0); o.userData.lamp.material.emissiveIntensity = e.t < 0.35 ? 3 : 1; break;
        case 'roller': o.position.set(x, 0, 0); o.userData.rock.rotation.z = -(e.rot || 0); break;
        case 'gate': o.position.set(x, 0, 0); o.userData.beam.position.y = (e.low ? 18 : 51) / U - 0.21; break;
        case 'heal': o.position.set(x, Y3(e.y) + Math.sin(R.t * 4) * 0.12, 0); o.rotation.y = R.t * 2; break;
        case 'lflower': {
          o.position.set(x, 0, 0); const u = o.userData;
          u.beams.forEach(b => { b.visible = e.st === 2; b.scale.y = 0.2 * (0.8 + Math.abs(Math.sin(R.t * 40)) * 0.5); });
          u.halo.visible = e.st === 1; u.halo.scale.setScalar(0.84 * (0.6 + ((e.t % 2.3) - 1.2) / 0.55 * 0.8));
          u.core.emissiveIntensity = e.st === 1 ? 2.5 + Math.sin(R.t * 30) : e.st === 2 ? 3 : 0.3;
          u.head.rotation.z = R.t * (e.st === 1 ? 8 : 1); break;
        }
        case 'gum': {
          o.position.set(x, 0, 0); const b = o.userData.bub;
          b.visible = e.used && R.stuck > 0; if (b.visible) b.scale.setScalar(0.5 + (1.5 - R.stuck) * 0.9);
          break;
        }
        case 'potion': o.position.set(x, Y3(e.y) + Math.sin(R.t * 3) * 0.15, 0); o.rotation.y = Math.sin(R.t * 2) * 0.5; o.userData.ring.rotation.z = R.t * 2; break;
        case 'plat': o.position.set(x, Y3(e.y), 0); break;
        case 'goal': o.position.set(x, 0, 0); if (o.userData.flag) o.userData.flag.rotation.y = Math.sin(R.t * 4) * 0.25; break;
      }
    }
    for (const [e, o] of entObjs) if (!seen.has(e)) { if (o) scene.remove(o); entObjs.delete(e); }
    for (const [e, o] of altObjs) if (!seen.has(e)) { scene.remove(o); altObjs.delete(e); }
  }
  function syncShots(R, wi) {
    const seen = new Set();
    for (const s of R.shots) {
      let o = shotObjs.get(s);
      if (!o) { o = new T.Group(); put(o, G.heart, M('#ff6b8b', { emissive: '#ff3a6e', emissiveIntensity: 0.9 }), 0, 0, 0, 0.75, 0.75, 0.75, false); scene.add(o); shotObjs.set(s, o); }
      seen.add(s); o.position.set(X3(s.x), Y3(s.y), 0.3); o.rotation.y = s.t * 12;
    }
    for (const [s, o] of shotObjs) if (!seen.has(s)) { scene.remove(o); shotObjs.delete(s); }
    const seenB = new Set(), col = (WORLDS[R.boss ? R.boss.wi : wi] || WORLDS[0]).shot;
    for (const b of R.bshots) {
      let o = bshotObjs.get(b);
      if (!o) {
        o = new T.Group();
        if (b.k === 'beam') {
          o.userData.warn = box(o, M('#3a9bff', { transparent: true, opacity: 0.6, emissive: '#3a9bff', emissiveIntensity: 1 }), 0, -0.04, 0, 1, 0.08, 0.08, false);
          o.userData.core = box(o, glow('#ffffff', 2), 0, -0.13, 0, 1, 0.26, 0.26, false);
          o.userData.halo = box(o, M('#3a9bff', { transparent: true, opacity: 0.8, emissive: '#3a9bff', emissiveIntensity: 1.6, depthWrite: false }), 0, -0.3, 0, 1, 0.6, 0.6, false);
        } else if (b.k === 'high') {
          const c = put(o, G.cyl, glow(col, 0.8), -0.4, 0, 0, 0.6, 0.8, 0.6, true); c.rotation.z = Math.PI / 2; c.position.set(0.4, 0, 0);
          sph(o, glow(col, 0.8), -0.4, 0, 0, 0.3); sph(o, glow(col, 0.8), 0.4, 0, 0, 0.3); sph(o, '#2a1830', -0.45, 0.08, 0.26, 0.06, false);
        } else if (b.k === 'claw') {   // 곰순이의 흰 발톱
          for (let k = 0; k < 3; k++) { const c = put(o, G.cone, M('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.5, roughness: 0.3 }), 0, 0, (k - 1) * 0.22, 0.2, 0.75, 0.2, true); c.rotation.z = -Math.PI / 2 - 0.35; c.position.set(-0.1 + Math.abs(k - 1) * -0.12, (k - 1) * 0.18, (k - 1) * 0.22); }
          put(o, G.ring, glow('#ffffff', 0.8), -0.25, 0, 0, 0.8, 0.8, 2, false);
        } else if (b.k === 'flower') {   // 로즈의 독꽃
          for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; sph(o, M('#ff8fc8', { emissive: '#ff5aa8', emissiveIntensity: 0.5 }), Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0, 0.2); }
          sph(o, glow('#b8f06a', 1), 0, 0, 0.08, 0.16);
        } else if (b.k === 'letter') {   // 부기의 편지
          box(o, M('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.25 }), 0, -0.3, 0, 0.95, 0.6, 0.08, true);
          put(o, G.heart, glow('#ff6b8b', 0.8), 0, 0, 0.06, 0.32, 0.32, 0.32, false);
        } else if (b.k === 'ring') {   // 올리의 음파 링 (옆에서 비스듬히 보이게)
          const mk = (rad, op) => new T.Mesh(new T.TorusGeometry(1, rad, 8, 48), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: op, fog: false, depthWrite: false }));
          const r1 = mk(0.075, 0.95), r2 = mk(0.2, 0.25), r3 = mk(0.045, 0.5);
          r3.scale.setScalar(0.78); o.add(r1); o.add(r2); o.add(r3); o.userData.rings = [r1, r2, r3];
        } else if (b.k === 'thorn') {   // 밤톨이의 가시
          for (let k = 0; k < 4; k++) { const c = put(o, G.cone, M('#8a5a3a', { roughness: 0.6 }), 0, 0, 0, 0.14, 0.85, 0.14, true); c.rotation.z = -Math.PI / 2 + (k - 1.5) * 0.22; c.position.set(0, (k - 1.5) * 0.12, (k % 2) * 0.15); }
        } else if (b.k === 'drop' || b.k === 'bolt') {
          const mk = put(o, G.ring, M('#ff4f7a', { emissive: '#ff4f7a', emissiveIntensity: 1.5 }), 0, 0, 0, 1.4, 1.4, 4, false); mk.rotation.x = Math.PI / 2; o.userData.mark = mk;
          const dot = put(o, G.disc, M('#ff4f7a', { transparent: true, opacity: 0.35, emissive: '#ff4f7a', emissiveIntensity: 1, depthWrite: false }), 0, 0, 0, 1.3, 0.02, 1.3, false); o.userData.dot = dot;
          if (b.k === 'drop') {
            const m = new T.Group(); o.add(m); o.userData.obj = m;
            if (b.pot) { cyl(m, '#d98a6a', 0, -0.3, 0, 0.35, 0.5); sph(m, '#8fd18f', 0, 0.3, 0, 0.3); }
            else { put(m, G.dode, M('#8a7f9a', { flatShading: true, emissive: '#ff6a3a', emissiveIntensity: 0.6 }), 0, 0, 0, 0.9, 0.9, 0.9, true); const tr = put(m, G.cone, M('#ffb36b', { transparent: true, opacity: 0.5, emissive: '#ff7a3a', emissiveIntensity: 1.2, depthWrite: false }), 0, 0.3, 0, 0.7, 1.6, 0.7, false); tr.rotation.z = 0.5; }
          } else {
            o.userData.obj = put(o, G.bolt, M('#fff6a8', { emissive: '#fff6a8', emissiveIntensity: 2.5, transparent: true, opacity: 0.9 }), 0.25, 0, 0, 3, 7, 2, false);
          }
        } else {
          const big = b.k === 'split' ? 1.25 : 1, c2 = b.k === 'homing' ? '#ff7ad1' : b.k === 'roll' ? '#a48f7a' : b.k === 'split' ? '#ffffff' : col;
          if (b.k === 'roll') put(o, G.dode, M(c2, { flatShading: true }), 0, 0, 0, b.r / U * 2.1, b.r / U * 2.1, b.r / U * 2.1, true);
          else { const s = sph(o, glow(c2, b.k === 'split' ? 1.4 : 0.8), 0, 0, 0, b.r / U * 1.05 * big); if (b.k === 'shock') s.scale.y *= 0.55; }
          put(o, G.ring, glow(b.k === 'homing' ? '#ffe066' : '#ffffff', 1), 0, 0, 0, b.r / U * 1.6 * big, b.r / U * 1.6 * big, 3, false);
        }
        scene.add(o); bshotObjs.set(b, o);
      }
      seenB.add(b);
      if (b.k === 'beam') {
        const x0 = R.cam, x1 = R.cam + (R.boss ? R.boss.sx - 60 : 960), L = (x1 - x0) / U;
        o.position.set(X3(x0) + L / 2, Y3(b.y), 0);
        const on = b.warn <= 0;
        o.userData.warn.visible = !on; o.userData.warn.scale.x = L; o.userData.warn.material.opacity = 0.35 + 0.35 * Math.sin(R.t * 30);
        o.userData.core.visible = on; o.userData.core.scale.x = L; o.userData.halo.visible = on; o.userData.halo.scale.x = L;
      } else if (b.k === 'drop' || b.k === 'bolt') {
        o.position.set(X3(b.x), 0.04, 0);
        const fl = 0.6 + 0.4 * Math.sin(R.t * 24);
        o.userData.mark.scale.set(1.4 + fl * 0.2, 1.4 + fl * 0.2, 4); o.userData.dot.material.opacity = 0.2 + fl * 0.25;
        if (b.k === 'drop') { o.userData.obj.visible = b.warn <= 0; o.userData.obj.position.y = Y3(b.y); o.userData.obj.rotation.z = b.rot; }
        else { o.userData.obj.visible = b.warn <= 0; o.userData.obj.position.y = 1.05; o.userData.mark.visible = true; }   // 번개는 땅에서 떠 있고, 링은 계속 보여서 그 사이로 기어가요
      } else if (b.k === 'ring') {
        const s = b.R / U; o.position.set(X3(b.x), Y3(b.y), 0); o.scale.set(s, s, s); o.rotation.set(0, 1.12, 0);
        const p = 0.5 + 0.5 * Math.sin(R.t * 30); o.userData.rings[1].material.opacity = 0.15 + p * 0.2; o.userData.rings[2].scale.setScalar(0.72 + p * 0.1);
      } else if (b.k === 'claw' || b.k === 'thorn') { o.position.set(X3(b.x), Y3(b.y), 0.1); o.rotation.z = Math.sin(R.t * 20) * 0.08; }
      else if (b.k === 'letter') { o.position.set(X3(b.x), Y3(b.y), 0.1); o.rotation.z = b.rot * 0.3; o.rotation.y = Math.sin(b.rot) * 0.6; }
      else { o.position.set(X3(b.x), Y3(b.y), 0); o.rotation.z = b.rot || 0; }
    }
    for (const [b, o] of bshotObjs) if (!seenB.has(b)) { scene.remove(o); bshotObjs.delete(b); }
  }
  function clearPlayObjs() {
    for (const o of entObjs.values()) if (o) scene.remove(o); entObjs.clear();
    for (const o of shotObjs.values()) scene.remove(o); shotObjs.clear();
    for (const o of bshotObjs.values()) scene.remove(o); bshotObjs.clear();
    if (bossObj) { scene.remove(bossObj); bossObj = null; bossType = ''; }
  }

  /* ---------- 카메라 ---------- */
  function placeCamera(px3, shake) {
    const sx = shake ? (Math.random() - 0.5) * shake : 0, sy = shake ? (Math.random() - 0.5) * shake : 0;
    camera.position.set(px3 + 7.3 + sx, 6.4 + sy, 15.5);
    camera.lookAt(px3 + 7.5 + sx, 3.6 + sy, 0);
    sun.position.set(px3 - 8, 24, 20); sun.target.position.set(px3 + 6, 0, -3);
    skyGroup.position.x = px3 * 0.92; stars.position.x = px3 * 0.9;
  }
  const _v = new T.Vector3();
  let lastRun = null;
  let charWorldTint = '#ffffff';

  return {
    ok: true,
    resize(x, y, w, h, dpr) {
      RD.setPixelRatio(Math.min(dpr, 1.75));
      RD.setSize(w, h, false);
      glc.style.left = x + 'px'; glc.style.top = y + 'px'; glc.style.width = w + 'px'; glc.style.height = h + 'px';
      camera.aspect = w / h; camera.updateProjectionMatrix();
    },
    // 로직 화면좌표(sx: 화면 x, sy: 화면 y) → 실제 화면 좌표
    proj(sx, sy, cam) {
      _v.set(X3(cam + sx), Y3(sy), 0).project(camera);
      return [(_v.x + 1) / 2 * 960, (1 - _v.y) / 2 * 540];
    },
    spriteReady: n => !!SPR[n],
    render(view) {
      const R = view.run, wi = view.wi;
      ensureChunks(wi, X3(view.cam + PXS));
      charWorldTint = wi >= 2 ? '#e6e0f8' : '#ffffff';
      for (const g of chunks.values()) g.traverse(o => { if (o.userData.spin) o.rotation.y += 0.01 * o.userData.spin; });
      if (R !== lastRun) { clearPlayObjs(); lastRun = R; }
      if (!chars.mochi) { chars.mochi = makeChar(); chars.blue = makeChar(); chars.byeoli = makeChar(); chars.chaser = makeChar(); }
      if (!R) {
        drawTrack(X3(view.cam + PXS), [], wi);
        for (const k in chars) if (chars[k]) { chars[k].g.visible = false; chars[k].sh.visible = false; }
        if (shieldObj) shieldObj.visible = false;
        placeCamera(X3(view.cam + PXS), 0);
        RD.render(scene, camera); return;
      }
      const P = R.player, px3 = X3(R.cam + PXS), t = R.t;
      drawTrack(px3, R.gaps, wi);
      syncEnts(R, wi); syncShots(R, wi);
      // 보스
      const B = R.boss;
      if (B) {
        if (!bossObj || bossType !== B.type) { if (bossObj) scene.remove(bossObj); bossObj = buildBoss(B.type); bossType = B.type; scene.add(bossObj); }
        bossObj.visible = true;
        bossObj.position.set(X3(R.cam + B.sx), Y3(B.y) - 0.2, -0.3);
        const ud = bossObj.userData;
        if (B.dead) { const k = Math.max(0.01, 1 - B.deadT / 1.4); bossObj.scale.setScalar(k); bossObj.rotation.z = B.deadT * 3; }
        else { bossObj.scale.setScalar(1); bossObj.rotation.z = Math.sin(B.t * 1.3) * 0.06; bossObj.rotation.y = -0.35 + Math.sin(B.t * 0.8) * 0.12; }
        const enr = B.hp < B.maxHp * 0.5;
        ud.lights.forEach((l, i) => {
          if (l.isGroup) { l.children.forEach((c, k) => { c.position.x = Math.sin(B.t * 4 + i + k * 0.7) * 0.1 * k; }); return; }
          l.material.emissiveIntensity = (enr ? 2.2 : 1.2) + Math.sin(B.t * 8 + i) * 0.5;
        });
        ud.body.traverse(o => { if (o.isMesh && o.material && o.material.emissive && !o.material.__keep) { } });
        bossObj.children[0].position.x = B.hurt > 0 ? (Math.random() - 0.5) * 0.25 : 0;
      } else if (bossObj) { bossObj.visible = false; }
      // 캐릭터 (직접 그린 그림)
      const hb = R.hist[8] || { y: P.y, s: false, g: true }, hc = R.hist[16] || hb;
      const inGap = x => R.gaps.some(g => x > g.x0 + 8 && x < g.x1 - 8);
      const runAnim = (on, ph) => on ? { rot: -0.06 + Math.sin(ph) * 0.05, sy: 1 + Math.abs(Math.sin(ph)) * 0.05, bob: Math.abs(Math.sin(ph)) * 0.12 } : { rot: 0, sy: 1, bob: 0 };
      const fail = R.failT >= 0;
      // 별이
      let a = runAnim(hc.g && !fail, t * 14 + 2);
      const solo = !!R.solo;
      setChar(chars.byeoli, hc.s ? 'byeoli_sleep' : fail ? 'byeoli_peek' : !hc.g ? 'byeoli_star' : 'byeoli_front', px3 - 2.8, Y3(hc.y) + a.bob, -1.3, 0.95, { rot: a.rot, sy: a.sy, tint: charWorldTint, noShadow: inGap(R.cam + PXS - 112), hide: solo });
      a = runAnim(hb.g && !fail, t * 14 + 1);
      setChar(chars.blue, hb.s ? 'blue_sleep' : fail ? 'blue_peek' : !hb.g ? 'blue_wow' : (R.clearT >= 0 ? 'blue_smile' : 'blue_front'), px3 - 1.45, Y3(hb.y) + a.bob, -0.65, 1.0, { rot: a.rot, sy: a.sy, tint: charWorldTint, noShadow: inGap(R.cam + PXS - 58), hide: solo });
      a = runAnim(P.onGround && !fail, t * 14);
      const blink = P.inv > 0 && Math.floor(P.inv * 14) % 2 === 0;
      const mName = P.slide ? 'mochi_sleep' : (fail || P.hurtT > 0) ? 'mochi_peek' : (R.clearT >= 0 || (!P.onGround && P.jumps === 2)) ? 'mochi_heart' : 'mochi_excited';
      setChar(chars.mochi, mName, px3, Y3(P.y) + a.bob, 0.15, 1.1, { rot: P.dash > 0 ? -0.25 : a.rot, sy: a.sy, alpha: blink ? 0.35 : 1, tint: charWorldTint, noShadow: inGap(R.cam + PXS) });
      // 쫓아오는 이웃 (뒤) / 도망가는 부기 (앞)
      const C = R.chase;
      if (C && C.on) {
        const hop = Math.abs(Math.sin(t * (C.front ? 9 : 11))) * 0.18;
        setChar(chars.chaser, C.img, X3(R.cam + C.sx), hop, C.front ? -0.2 : -0.5, 1, { hgt: C.hgt || 2.5, flip: !!C.flip, tint: C.stun > 0 ? '#ffb0c0' : charWorldTint, rot: Math.sin(t * 11) * 0.04, alpha: C.alpha == null ? 1 : C.alpha });
      } else { chars.chaser.g.visible = false; chars.chaser.sh.visible = false; }
      // 보호막
      if (!shieldObj) { shieldObj = sph(scene, M('#a9c8ff', { transparent: true, opacity: 0.28, emissive: '#7fa8ff', emissiveIntensity: 0.6, depthWrite: false }), 0, 0, 0, 1.15, false); }
      shieldObj.visible = P.shield > 0; shieldObj.position.set(px3, Y3(P.y) + 0.8, 0.15); shieldObj.material.opacity = 0.22 + 0.1 * Math.sin(t * 10);
      placeCamera(px3, R.shake * 0.6);
      RD.render(scene, camera);
    },
  };
})();
