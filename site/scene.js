/* 3D hero: night over the Mount Lebanon villages, a signal tower on the ridge
   sending pulses and streams of light down to the houses. Built with three.js (MIT). */
import * as THREE from './three.module.min.js';

function init() {
  const host = document.getElementById('scene3d');
  if (!host) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { return; }
  if (!renderer.getContext()) return;
  const small = () => host.clientWidth < 760;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small() ? 1.5 : 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x123a60, 0.0135);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 260);

  /* ---------- deterministic noise ---------- */
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
  const smooth = t => t * t * (3 - 2 * t);
  const vnoise = (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z), xf = smooth(x - xi), zf = smooth(z - zi);
    const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
    return a + (b - a) * xf + (c - a) * zf + (a - b - c + d) * xf * zf;
  };
  const TOWER = { x: 11, z: -12 };
  const height = (x, z) => {
    let h = 7.5 * Math.exp(-((x - TOWER.x) ** 2 + (z - TOWER.z) ** 2) / 150);        // the ridge with the tower
    h += 5.5 * Math.exp(-((x + 18) ** 2 + (z + 20) ** 2) / 260);                     // far mountain on the left
    h += 2.6 * Math.sin(x * 0.17 + 1.3) * Math.cos(z * 0.13 - 0.4);
    h += 1.8 * (vnoise(x * 0.18, z * 0.18) - 0.5) + 0.7 * (vnoise(x * 0.5, z * 0.5) - 0.5);
    h += Math.max(0, -z) * 0.16;                                                      // rise toward the back
    h -= Math.max(0, z - 6) * 0.22;                                                   // valley toward the viewer
    return h;
  };

  /* ---------- terrain ---------- */
  const W = 110, D = 80;
  const geo = new THREE.PlaneGeometry(W, D, 150, 110);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = [];
  const cLow = new THREE.Color('#0d2d4b'), cMid = new THREE.Color('#1d5680'), cHigh = new THREE.Color('#3b7fa6'), cTop = new THREE.Color('#8fc2d8');
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = height(x, z);
    pos.setY(i, y);
    const t = THREE.MathUtils.clamp((y + 2) / 14, 0, 1);
    if (t < 0.45) tmp.copy(cLow).lerp(cMid, t / 0.45);
    else if (t < 0.8) tmp.copy(cMid).lerp(cHigh, (t - 0.45) / 0.35);
    else tmp.copy(cHigh).lerp(cTop, (t - 0.8) / 0.2);
    cols.push(tmp.r, tmp.g, tmp.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 }));
  scene.add(terrain);

  /* ---------- lights, moon, stars ---------- */
  scene.add(new THREE.HemisphereLight(0x4a7fae, 0x07182a, 1.1));
  const moonLight = new THREE.DirectionalLight(0xd6e6ff, 1.6);
  moonLight.position.set(-30, 40, 10);
  scene.add(moonLight);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(3.2, 32, 16), new THREE.MeshBasicMaterial({ color: 0xf6dc9a, fog: false }));
  moon.position.set(58, 20, -78);
  scene.add(moon);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(6, 32, 16), new THREE.MeshBasicMaterial({ color: 0xf6dc9a, transparent: true, opacity: 0.12, fog: false, depthWrite: false }));
  halo.position.copy(moon.position);
  scene.add(halo);
  const starPos = [];
  for (let i = 0; i < 700; i++) {
    const th = rnd() * Math.PI - Math.PI / 2, ph = rnd() * 0.5 + 0.08, r = 120;
    starPos.push(Math.sin(th) * Math.cos(ph) * r, Math.sin(ph) * r + 6, -Math.cos(th) * Math.cos(ph) * r - 20);
  }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3)),
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.55, sizeAttenuation: true, transparent: true, opacity: 0.8, fog: false, depthWrite: false }));
  scene.add(stars);

  /* ---------- villages ---------- */
  const villages = [[-16, -2], [-6, 2], [2, -4], [20, -2], [27, -10], [-22, -12], [6, 5], [-30, 0], [15, 4], [-10, -16]];
  const houses = [];
  villages.forEach(([vx, vz]) => {
    const n = 7 + Math.floor(rnd() * 8);
    for (let k = 0, tries = 0; k < n && tries < 60; tries++) {
      const x = vx + (rnd() - 0.5) * 7, z = vz + (rnd() - 0.5) * 6;
      if (Math.hypot(x - TOWER.x, z - TOWER.z) < 6) continue;
      if (houses.some(h => Math.hypot(h.x - x, h.z - z) < 1.4)) continue;
      const slope = Math.abs(height(x + 0.6, z) - height(x - 0.6, z)) + Math.abs(height(x, z + 0.6) - height(x, z - 0.6));
      if (slope > 1.6) continue;
      houses.push({ x, z, y: height(x, z), r: rnd() * Math.PI, s: 0.8 + rnd() * 0.5 });
      k++;
    }
  });
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.8, 1), new THREE.MeshStandardMaterial({ color: 0xe6edf3, roughness: 0.8 }), houses.length);
  const roofGeo = new THREE.ConeGeometry(0.85, 0.6, 4); roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.InstancedMesh(roofGeo, new THREE.MeshStandardMaterial({ color: 0xb4473a, roughness: 0.7, flatShading: true }), houses.length);
  const win = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.55, 0.28), new THREE.MeshBasicMaterial({ color: 0xffffff }), houses.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const amber = new THREE.Color(0xf5b04a), dim = new THREE.Color(0x3a3020);
  houses.forEach((h, i) => {
    q.setFromAxisAngle(up, h.r); sc.set(h.s, h.s, h.s);
    m.compose(p.set(h.x, h.y + 0.4 * h.s - 0.05, h.z), q, sc); body.setMatrixAt(i, m);
    m.compose(p.set(h.x, h.y + 1.1 * h.s - 0.05, h.z), q, sc); roof.setMatrixAt(i, m);
    const off = new THREE.Vector3(0, 0, 0.505 * h.s).applyQuaternion(q);
    m.compose(p.set(h.x + off.x, h.y + 0.42 * h.s, h.z + off.z), q, sc); win.setMatrixAt(i, m);
    h.lit = rnd() < 0.85;
    win.setColorAt(i, h.lit ? amber : dim);
  });
  scene.add(body, roof, win);

  /* ---------- tower ---------- */
  const ty = height(TOWER.x, TOWER.z);
  const tower = new THREE.Group();
  tower.position.set(TOWER.x, ty - 0.2, TOWER.z);
  const lattice = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 1.1, 8, 4, 7, true), new THREE.MeshBasicMaterial({ color: 0xdfe9f1, wireframe: true }));
  lattice.position.y = 4; tower.add(lattice);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.25, 12), new THREE.MeshStandardMaterial({ color: 0xdfe9f1 }));
  dish.position.set(0.35, 6.3, 0); dish.rotation.z = Math.PI / 2; tower.add(dish);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.38, 20, 12), new THREE.MeshBasicMaterial({ color: 0x5ff0e3 }));
  beacon.position.y = 8.3; tower.add(beacon);
  const red = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff4d4d }));
  red.position.y = 7.4; tower.add(red);
  const towerLight = new THREE.PointLight(0x3fe0d2, 60, 45, 1.6);
  towerLight.position.y = 8.3; tower.add(towerLight);
  scene.add(tower);
  const top = new THREE.Vector3(TOWER.x, ty - 0.2 + 8.3, TOWER.z);

  /* ---------- signal rings ---------- */
  const rings = [0, 1, 2].map(k => {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 72), new THREE.MeshBasicMaterial({ color: 0x7ff2e8, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    r.position.copy(top); r.userData.phase = k / 3; scene.add(r); return r;
  });

  /* ---------- data streams to houses ---------- */
  const targets = houses.filter(h => h.lit).sort(() => rnd() - 0.5).slice(0, 16);
  const curves = targets.map(h => {
    const end = new THREE.Vector3(h.x, h.y + 1.2 * h.s, h.z);
    const mid = top.clone().lerp(end, 0.5); mid.y += 4 + top.distanceTo(end) * 0.12;
    return new THREE.QuadraticBezierCurve3(top.clone(), mid, end);
  });
  const lineMat = new THREE.LineBasicMaterial({ color: 0x5ff0e3, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false });
  curves.forEach(c => scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(c.getPoints(40)), lineMat)));
  const PER = 3;
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 10, 6), new THREE.MeshBasicMaterial({ color: 0xb8fff8, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), curves.length * PER);
  const dotT = []; for (let i = 0; i < curves.length * PER; i++) dotT.push({ t: (i % PER) / PER + rnd() * 0.1, v: 0.18 + rnd() * 0.12 });
  scene.add(dots);

  /* ---------- camera, input, sizing ---------- */
  const target = new THREE.Vector3(), camPos = new THREE.Vector3();
  let mx = 0, my = 0, sx = 0, sy = 0, scrollK = 0, start = performance.now();
  const layout = () => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < 760 ? 46 : 36;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(layout).observe(host); layout();
  addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  addEventListener('scroll', () => { scrollK = Math.min(1, scrollY / Math.max(1, host.clientHeight)); }, { passive: true });

  const ease = t => 1 - Math.pow(1 - t, 3);
  const dummy = new THREE.Object3D();
  let last = performance.now(), visible = true, flickerT = 0;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = (now - start) / 1000, intro = reduce ? 1 : ease(Math.min(1, t / 2.8));
    sx += (mx - sx) * 0.04; sy += (my - sy) * 0.04;
    const wide = host.clientWidth >= 760;
    // Desktop: frame the tower on the right (text sits on the left). Phone: centred.
    target.set(wide ? -2 : 10, wide ? 5 : 13, -8 - scrollK * 2);
    camPos.set((wide ? -10 : 4) + sx * 4 + Math.sin(t * 0.08) * 2, (wide ? 15 : 13) + (1 - intro) * 16 - sy * 1.5 + scrollK * 4, (wide ? 44 : 50) + (1 - intro) * 26 - scrollK * 8);
    camera.position.copy(camPos); camera.lookAt(target);

    rings.forEach(r => {
      const k = ((t * 0.38 + r.userData.phase) % 1);
      r.scale.setScalar(1 + k * 9); r.material.opacity = (1 - k) * 0.45; r.lookAt(camera.position);
    });
    beacon.scale.setScalar(1 + Math.sin(t * 3) * 0.12);
    red.visible = Math.floor(t * 1.2) % 2 === 0;
    towerLight.intensity = 50 + Math.sin(t * 3) * 12;
    let i = 0;
    curves.forEach(c => { for (let k = 0; k < PER; k++, i++) {
      const d = dotT[i]; d.t = (d.t + d.v * dt) % 1;
      dummy.position.copy(c.getPoint(d.t)); const s = Math.sin(d.t * Math.PI) * 1.2 + 0.2; dummy.scale.setScalar(s);
      dummy.updateMatrix(); dots.setMatrixAt(i, dummy.matrix);
    } });
    dots.instanceMatrix.needsUpdate = true;
    flickerT += dt;
    if (flickerT > 0.7) {                       // a few windows switch on and off, like real evenings
      flickerT = 0;
      for (let n = 0; n < 2; n++) { const j = Math.floor(rnd() * houses.length); houses[j].lit = !houses[j].lit; win.setColorAt(j, houses[j].lit ? amber : dim); }
      win.instanceColor.needsUpdate = true;
    }
    stars.material.opacity = 0.65 + Math.sin(t * 0.7) * 0.15;
    renderer.render(scene, camera);
    if (!reduce && visible) requestAnimationFrame(frame);
  }
  new IntersectionObserver(([e]) => {
    const was = visible; visible = e.isIntersecting;
    if (visible && !was && !reduce) { last = performance.now(); requestAnimationFrame(frame); }
  }).observe(host);
  document.body.classList.add('has3d');
  requestAnimationFrame(frame);
}
init();
