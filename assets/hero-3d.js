/**
 * Rova Premium — "Ruby Orbit" 3D hero
 * A faceted centre stone with a glowing heart, wrapped in an armillary of gold orbits
 * (one is a linked chain) carrying pearls, rubies and diamonds.
 *
 * - Intro: orbits spin up into place, the stone drops in and lands with a sparkle burst + floor ripple
 * - Pointer: whole rig tilts toward the cursor, a light follows the cursor across the facets
 * - Drag / swipe spins the stone with inertia, tap fires a burst
 * - Scroll: camera dollies into the stone while the orbits open out
 * - Pauses offscreen / hidden tab, lighter scene on phones, single static frame for reduced motion
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three-room-environment';

// 'full' normally; when the device asks for reduced motion: 'calm' (slow idle, no intro/scroll effects)
// unless the merchant chose to switch animations off, then 'static' (one still frame).
const osReduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const reducedSetting = (window.theme && window.theme.motion && window.theme.motion.reduced) || 'gentle';
const motionMode = !osReduce ? 'full' : (reducedSetting === 'off' ? 'static' : 'calm');
const reduceMotion = motionMode === 'static';
const calm = motionMode === 'calm';
const isSmall = window.matchMedia('(max-width: 749px)').matches;
const isTouch = window.matchMedia('(hover: none)').matches;

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) {
    return false;
  }
}

function rgba(hex, a) {
  const h = (hex || '#ffffff').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/* ---------- geometry ---------- */

// Round brilliant: alternate rings are rotated half a step so the faces become true triangular facets.
function brilliantGeometry(n = 16) {
  const rings = [[0, 0.46, 0], [0.56, 0.46, 0], [0.86, 0.27, 1], [1, 0.1, 0], [1, 0.04, 0], [0.62, -0.38, 1], [0, -1, 0]];
  const pts = rings.map(([r, y, off]) => {
    const row = [];
    for (let j = 0; j < n; j++) {
      const a = ((j + off * 0.5) / n) * Math.PI * 2;
      row.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    return row;
  });
  const pos = [];
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), cen = new THREE.Vector3();
  const tri = (a, b, c) => {
    ab.subVectors(b, a); ac.subVectors(c, a);
    const nrm = ab.clone().cross(ac);
    if (nrm.lengthSq() < 1e-10) return;
    cen.copy(a).add(b).add(c).divideScalar(3);
    if (nrm.dot(cen) < 0) pos.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
    else pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const A = pts[i], B = pts[i + 1];
    for (let j = 0; j < n; j++) {
      const j2 = (j + 1) % n;
      tri(A[j], B[j], A[j2]);
      tri(A[j2], B[j], B[j2]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// A circle of interlocking oval links (alternating 90°) lying in the XZ plane.
function chainRing(radius, mat) {
  const count = Math.round((Math.PI * 2 * radius) / 0.165);
  const mesh = new THREE.InstancedMesh(new THREE.TorusGeometry(0.075, 0.019, 8, 20), mat, count);
  const m = new THREE.Matrix4(), basis = new THREE.Matrix4(), q = new THREE.Quaternion();
  const s = new THREE.Vector3(1.55, 1, 1), p = new THREE.Vector3();
  const tangent = new THREE.Vector3(), radial = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), z = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    p.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    radial.set(Math.cos(a), 0, Math.sin(a));
    tangent.set(-Math.sin(a), 0, Math.cos(a));
    const y = i % 2 ? radial : up;
    z.crossVectors(tangent, y);
    basis.makeBasis(tangent, y, z);
    q.setFromRotationMatrix(basis);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
  }
  return mesh;
}

/* ---------- textures ---------- */

function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowTex = (inner, mid) => canvasTex(256, (ctx, s) => {
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, inner); g.addColorStop(0.3, mid); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
});
const sparkTex = () => canvasTex(64, (ctx, s) => {
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(255,235,240,.7)'); g.addColorStop(1, 'rgba(255,235,240,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(32, 1); ctx.lineTo(32, 63); ctx.moveTo(1, 32); ctx.lineTo(63, 32); ctx.stroke();
});
const dotTex = () => canvasTex(64, (ctx) => {
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
});
const rayTex = () => canvasTex(128, (ctx, s) => {
  const v = ctx.createLinearGradient(0, s, 0, 0);
  v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(0.25, 'rgba(255,255,255,.45)'); v.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, s, s);
  ctx.globalCompositeOperation = 'destination-in';
  const h = ctx.createLinearGradient(0, 0, s, 0);
  h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.5, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = h; ctx.fillRect(0, 0, s, s);
});

/* ---------- scene ---------- */

function initHero(section) {
  if (section.__hero) return;
  const canvas = section.querySelector('[data-hero-canvas]');
  if (!canvas || !webglAvailable()) {
    section.classList.add('is-fallback');
    return;
  }
  const ds = canvas.dataset;
  const gemHex = ds.gem || '#B0102A';
  const goldHex = ds.gold || '#D4A55A';
  const accentHex = ds.accent || '#F3A0B0';
  const isDiamond = ds.stone === 'diamond';
  const interactive = ds.interactive !== 'false';
  const showChain = ds.chain !== 'false';

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !isSmall, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    section.classList.add('is-fallback');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSmall ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const ac = new AbortController();
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 13);

  const gemC = new THREE.Color(gemHex);
  const goldC = new THREE.Color(goldHex);
  const accentC = new THREE.Color(accentHex);

  // Lights
  const key = new THREE.DirectionalLight(0xfff1e6, 2.4);
  key.position.set(4, 6, 6);
  scene.add(key);
  const fill = new THREE.DirectionalLight(accentC, 0.9);
  fill.position.set(-6, -2, 3);
  scene.add(fill);
  const cursorLight = new THREE.PointLight(0xffffff, 40, 14, 2);
  scene.add(cursorLight);
  const heartLight = new THREE.PointLight(gemC, 30, 9, 2);
  scene.add(heartLight);

  // Materials
  const gold = new THREE.MeshPhysicalMaterial({ color: goldC, metalness: 1, roughness: 0.17, clearcoat: 0.5, clearcoatRoughness: 0.1, envMapIntensity: 1.4 });
  const roseGold = gold.clone();
  roseGold.color = goldC.clone().lerp(new THREE.Color('#E8A3A0'), 0.45);
  const pearl = new THREE.MeshPhysicalMaterial({ color: 0xf8f0ea, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 1, sheenColor: new THREE.Color(0xffc9d2), iridescence: 0.5, envMapIntensity: 1.1 });
  const diamond = isSmall
    ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.2, roughness: 0, clearcoat: 1, flatShading: true, envMapIntensity: 3 })
    : new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0, transmission: 1, thickness: 1.5, ior: 2.42, flatShading: true, envMapIntensity: 3, iridescence: 0.6, iridescenceIOR: 1.8 });
  // Faceted ruby: flat-shaded facets catch the studio reflections, a little emissive keeps the red rich on dark backgrounds.
  const rubySolid = new THREE.MeshPhysicalMaterial({ color: gemC.clone().multiplyScalar(0.85), metalness: 0.78, roughness: 0.06, clearcoat: 0.6, clearcoatRoughness: 0.02, flatShading: true, envMapIntensity: 1.05, emissive: gemC, emissiveIntensity: 0.12 });
  const rubyHero = rubySolid.clone();
  rubyHero.emissiveIntensity = 0.2;
  rubyHero.iridescence = 0.15;
  const stoneMat = isDiamond ? diamond : rubyHero;

  const world = new THREE.Group();
  scene.add(world);
  const rig = new THREE.Group();
  world.add(rig);

  /* centre stone */
  const stoneGroup = new THREE.Group();
  rig.add(stoneGroup);
  const spinner = new THREE.Group();
  stoneGroup.add(spinner);
  const stone = new THREE.Mesh(brilliantGeometry(isSmall ? 12 : 16), stoneMat);
  stone.scale.setScalar(1.25);
  stone.rotation.x = 0.36;
  spinner.add(stone);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(rgba(accentHex, 0.9), rgba(gemHex, 0.45)), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
  glow.scale.setScalar(6.5);
  glow.position.z = -1.4;
  stoneGroup.add(glow);

  /* light rays (billboarded behind the stone) */
  const raysBill = new THREE.Group();
  const raysSpin = new THREE.Group();
  raysBill.add(raysSpin);
  scene.add(raysBill);
  const rTex = rayTex();
  const rays = [];
  const rayCount = isSmall ? 6 : 10;
  for (let i = 0; i < rayCount; i++) {
    const len = 4 + Math.random() * 4;
    const geo = new THREE.PlaneGeometry(0.35 + Math.random() * 0.5, len);
    geo.translate(0, len / 2, 0);
    const mat = new THREE.MeshBasicMaterial({ map: rTex, color: i % 2 ? accentC : gemC.clone().lerp(accentC, 0.5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const ray = new THREE.Mesh(geo, mat);
    ray.rotation.z = (i / rayCount) * Math.PI * 2 + Math.random() * 0.4;
    ray.position.z = -0.2;
    raysSpin.add(ray);
    rays.push({ mat, base: 0.08 + Math.random() * 0.12, speed: 0.6 + Math.random() * 1.2, phase: Math.random() * 6.28 });
  }

  /* armillary orbits */
  const orbitDefs = [
    { r: 2.35, tube: 0.03, tilt: [1.2, 0, 0.35], speed: 0.32, mat: gold, riders: [['pearl', 0], ['pearl', 2.1], ['pearl', 4.2]] },
    { r: 2.75, tube: 0.022, tilt: [0.42, 0, -0.62], speed: -0.22, mat: roseGold, chain: showChain, riders: [['ruby', 1.0], ['ruby', 4.1]] },
    { r: 3.15, tube: 0.026, tilt: [1.78, 0.5, 0.92], speed: 0.15, mat: gold, riders: [['diamond', 0.5], ['pearl', 2.6], ['diamond', 3.7]] }
  ];
  const smallGem = brilliantGeometry(12);
  const pearlGeo = new THREE.SphereGeometry(0.17, isSmall ? 20 : 32, isSmall ? 14 : 24);
  const orbits = orbitDefs.map((d) => {
    const tilt = new THREE.Group();
    tilt.rotation.set(d.tilt[0], d.tilt[1], d.tilt[2]);
    const spin = new THREE.Group();
    tilt.add(spin);
    rig.add(tilt);
    if (d.chain) {
      spin.add(chainRing(d.r, d.mat));
    } else {
      const band = new THREE.Mesh(new THREE.TorusGeometry(d.r, d.tube, 12, isSmall ? 140 : 240), d.mat);
      band.rotation.x = Math.PI / 2;
      spin.add(band);
    }
    const riders = d.riders.map(([type, a]) => {
      let m;
      if (type === 'pearl') m = new THREE.Mesh(pearlGeo, pearl);
      else { m = new THREE.Mesh(smallGem, type === 'ruby' ? rubySolid : diamond); m.scale.setScalar(0.24); }
      m.position.set(Math.cos(a) * d.r, 0, Math.sin(a) * d.r);
      m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      spin.add(m);
      return m;
    });
    tilt.scale.setScalar(0.0001);
    return { tilt, spin, riders, speed: d.speed, baseTilt: tilt.rotation.clone() };
  });

  /* floor glow + landing ripple */
  const floorY = -2.45;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex(rgba(accentHex, 0.55), rgba(gemHex, 0.35)), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = floorY;
  floor.scale.setScalar(9);
  world.add(floor);
  const ripple = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 96), new THREE.MeshBasicMaterial({ color: accentC, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.y = floorY + 0.01;
  world.add(ripple);
  let rippleLife = 0;

  /* drifting dust */
  const dustN = isSmall ? 45 : 110;
  const dustPos = new Float32Array(dustN * 3);
  const dustSpeed = new Float32Array(dustN);
  for (let i = 0; i < dustN; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 16;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * 12;
    dustPos[i * 3 + 2] = -6 + Math.random() * 8;
    dustSpeed[i] = 0.12 + Math.random() * 0.35;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ size: 0.09, map: dotTex(), color: accentC, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const dust = new THREE.Points(dustGeo, dustMat);
  world.add(dust);

  /* twinkling stars around the stone (per-point phase) */
  const sTex = sparkTex();
  const twN = isSmall ? 34 : 80;
  const twPos = new Float32Array(twN * 3), twPhase = new Float32Array(twN), twSize = new Float32Array(twN);
  for (let i = 0; i < twN; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(1.6 + Math.random() * 3.2);
    twPos.set([v.x * 1.25, v.y, v.z * 0.8], i * 3);
    twPhase[i] = Math.random();
    twSize[i] = 6 + Math.random() * 10;
  }
  const twGeo = new THREE.BufferGeometry();
  twGeo.setAttribute('position', new THREE.BufferAttribute(twPos, 3));
  twGeo.setAttribute('aPhase', new THREE.BufferAttribute(twPhase, 1));
  twGeo.setAttribute('aSize', new THREE.BufferAttribute(twSize, 1));
  const twMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uTex: { value: sTex }, uOpacity: { value: 0 }, uPR: { value: 1 }, uColor: { value: new THREE.Color(1, 0.93, 0.95) } },
    vertexShader: 'attribute float aPhase; attribute float aSize; uniform float uTime; uniform float uPR; varying float vA;\n' +
      'void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float tw = 0.5 + 0.5 * sin(uTime * 2.2 + aPhase * 6.2831);\n' +
      ' vA = tw * tw; gl_PointSize = aSize * uPR * (0.35 + tw) * (20.0 / -mv.z); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D uTex; uniform float uOpacity; uniform vec3 uColor; varying float vA;\n' +
      'void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(uColor * t.rgb, t.a * vA * uOpacity); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const twinkles = new THREE.Points(twGeo, twMat);
  rig.add(twinkles);

  /* sparkle burst */
  const bN = isSmall ? 50 : 110;
  const bPos = new Float32Array(bN * 3), bVel = new Float32Array(bN * 3);
  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  const bMat = new THREE.PointsMaterial({ size: 0.2, map: sTex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const burst = new THREE.Points(bGeo, bMat);
  burst.frustumCulled = false;
  scene.add(burst);
  let burstLife = 0;
  let flash = 0;
  const tmp = new THREE.Vector3();
  const dir = new THREE.Vector3();
  function triggerBurst(power = 1) {
    stone.getWorldPosition(tmp);
    for (let i = 0; i < bN; i++) {
      dir.randomDirection();
      const sp = (2 + Math.random() * 4.5) * power;
      bPos.set([tmp.x, tmp.y, tmp.z], i * 3);
      bVel.set([dir.x * sp, dir.y * sp, dir.z * sp], i * 3);
    }
    bGeo.attributes.position.needsUpdate = true;
    burstLife = 1;
    flash = 1;
    rippleLife = 1;
  }

  /* layout */
  let baseZ = 13;
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  function resize() {
    const w = section.clientWidth;
    const h = section.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    baseZ = Math.max(14, 7.6 / (2 * tanH * camera.aspect));
    const visH = 2 * tanH * baseZ;
    const wide = camera.aspect > 1.25;
    // Wide screens: sit right of centre, clear of the headline. Narrow screens: lift into the upper part, above the copy.
    world.position.x = wide ? visH * camera.aspect * 0.13 : 0;
    world.position.y = camera.aspect < 0.85 ? visH * 0.17 : visH * 0.06;
    camera.updateProjectionMatrix();
    twMat.uniforms.uPR.value = renderer.getPixelRatio();
    if (reduceMotion) frame();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(section);

  /* input */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  if (!isTouch) {
    window.addEventListener('pointermove', (e) => {
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true, signal: ac.signal });
  }
  let spinVel = 0;
  if (interactive && !reduceMotion) {
    section.classList.add('is-interactive');
    let dragging = false, lastX = 0, downX = 0, downT = 0;
    canvas.addEventListener('pointerdown', (e) => {
      dragging = true; lastX = downX = e.clientX; downT = performance.now();
      section.classList.add('is-dragging');
    }, { signal: ac.signal });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      spinVel = clamp(spinVel + dx * 0.012, -14, 14);
      if (Math.abs(e.clientX - downX) > 8) section.classList.add('has-dragged');
    }, { passive: true, signal: ac.signal });
    const end = (e) => {
      if (!dragging) return;
      dragging = false;
      section.classList.remove('is-dragging');
      if (e.type === 'pointerup' && Math.abs(e.clientX - downX) < 6 && performance.now() - downT < 320) {
        spinVel = clamp(spinVel + 7, -14, 14);
        triggerBurst(0.8);
      }
    };
    window.addEventListener('pointerup', end, { signal: ac.signal });
    window.addEventListener('pointercancel', end, { signal: ac.signal });
  }

  let scrollP = 0;
  function onScroll() {
    const r = section.getBoundingClientRect();
    scrollP = clamp(-r.top / (r.height || 1));
  }
  window.addEventListener('scroll', onScroll, { passive: true, signal: ac.signal });
  onScroll();

  /* loop */
  let running = false, raf = 0, t = 0, since = (reduceMotion || calm) ? 99 : 0, landed = reduceMotion || calm, lastWord = '';
  const clock = new THREE.Clock(false);

  function frame() {
    const dt = running ? Math.min(0.05, clock.getDelta()) : 0;
    t += dt; since += dt;
    pointer.x += (pointer.tx - pointer.x) * 0.05;
    pointer.y += (pointer.ty - pointer.y) * 0.05;
    const p = calm ? 0 : scrollP;
    const pace = calm ? 0.45 : 1;

    // stone: drop in, settle, bob, spin
    const kS = clamp((since - 0.55) / 1.5);
    stoneGroup.position.y = lerp(6.5, 0, easeOutCubic(kS)) + Math.sin(t * 1.1) * 0.08 * kS;
    stoneGroup.scale.setScalar(Math.max(0.0001, lerp(0.4, 1, kS <= 0 ? 0 : easeOutBack(kS))));
    if (!landed && kS >= 0.9) { landed = true; triggerBurst(1); }
    spinVel *= Math.pow(0.08, dt);
    spinner.rotation.y += (0.28 * pace + spinVel + Math.pow(1 - kS, 2) * 12) * dt;

    // orbits: spin up into place, open out on scroll
    orbits.forEach((o, i) => {
      const k = clamp((since - 0.15 - i * 0.18) / 1.3);
      const e = k <= 0 ? 0.0001 : easeOutBack(k);
      o.tilt.scale.setScalar(Math.max(0.0001, e * (1 + p * 0.45 * (i + 1) / 3)));
      o.tilt.rotation.x = o.baseTilt.x * (1 - p * 0.5);
      o.spin.rotation.y += (o.speed * pace * (1 + (1 - easeOutCubic(k)) * 14) + spinVel * 0.25) * dt;
      o.riders.forEach((m) => { m.rotation.y += dt * 1.4; m.rotation.x += dt * 0.6; });
    });

    // rig follows the cursor (gentle auto-sway on touch)
    const sway = isTouch ? Math.sin(t * 0.35 * pace) * 0.25 : 0;
    rig.rotation.y = lerp(rig.rotation.y, pointer.x * 0.5 + sway, 0.06);
    rig.rotation.x = lerp(rig.rotation.x, pointer.y * 0.3 + p * 0.5, 0.06);

    // camera dolly
    camera.position.set(pointer.x * 0.6, -pointer.y * 0.4 - p * 1.0, baseZ * (1 - p * 0.38));
    camera.lookAt(0, -p * 0.5, 0);

    // lights
    cursorLight.position.set(pointer.x * 6 + world.position.x, -pointer.y * 4 + world.position.y, 5);
    stone.getWorldPosition(tmp);
    heartLight.position.copy(tmp).add(dir.set(0, 0, -1.6));
    flash *= Math.pow(0.02, dt);
    const intro = clamp((since - 0.6) / 1);
    heartLight.intensity = (24 + Math.sin(t * 1.6) * 6 + flash * 60) * intro;

    // glow, rays, floor
    glow.material.opacity = (0.5 + Math.sin(t * 1.6) * 0.08 + flash * 0.5) * intro;
    glow.scale.setScalar(6.5 * (1 + flash * 0.5));
    raysBill.position.copy(tmp);
    raysBill.quaternion.copy(camera.quaternion);
    raysSpin.rotation.z += dt * 0.06;
    const rayIn = clamp((since - 2) / 1.2) * (1 - p);
    rays.forEach((r) => { r.mat.opacity = r.base * (0.55 + 0.45 * Math.sin(t * r.speed + r.phase)) * rayIn * (1 + flash); });
    floor.material.opacity = (0.5 + flash * 0.4) * intro;
    if (rippleLife > 0) {
      rippleLife = Math.max(0, rippleLife - dt * 0.8);
      ripple.scale.setScalar(lerp(0.6, 5.5, easeOutCubic(1 - rippleLife)));
      ripple.material.opacity = rippleLife * 0.7;
    }

    // particles
    for (let i = 0; i < dustN; i++) {
      let y = dustPos[i * 3 + 1] + dustSpeed[i] * dt;
      if (y > 6) y = -6;
      dustPos[i * 3 + 1] = y;
      dustPos[i * 3] += Math.sin(t * 0.5 + i) * 0.002;
    }
    dustGeo.attributes.position.needsUpdate = true;
    dustMat.opacity = 0.55 * clamp(since / 1.5);
    twMat.uniforms.uTime.value = t;
    twMat.uniforms.uOpacity.value = clamp((since - 1.6) / 1);
    twinkles.rotation.y += dt * 0.05;
    if (burstLife > 0) {
      burstLife = Math.max(0, burstLife - dt * 0.7);
      const damp = Math.pow(0.25, dt);
      for (let i = 0; i < bN * 3; i += 3) {
        bPos[i] += bVel[i] * dt; bPos[i + 1] += bVel[i + 1] * dt; bPos[i + 2] += bVel[i + 2] * dt;
        bVel[i] *= damp; bVel[i + 1] = bVel[i + 1] * damp - 0.6 * dt; bVel[i + 2] *= damp;
      }
      bGeo.attributes.position.needsUpdate = true;
    }
    bMat.opacity = burstLife;

    // backdrop word drifts against the cursor
    const word = `${(-pointer.x * 24).toFixed(1)}px ${(-pointer.y * 14 - p * 60).toFixed(1)}px`;
    if (word !== lastWord) { section.style.setProperty('--word-shift', word); lastWord = word; }

    renderer.render(scene, camera);
    if (running) raf = requestAnimationFrame(frame);
  }

  function play() {
    if (running || reduceMotion) return;
    running = true;
    clock.start();
    raf = requestAnimationFrame(frame);
  }
  function pause() {
    running = false;
    clock.stop();
    cancelAnimationFrame(raf);
  }

  resize();
  let io;
  if (reduceMotion) {
    frame();
  } else {
    io = new IntersectionObserver((entries) => entries.forEach((en) => (en.isIntersecting ? play() : pause())), { threshold: 0.01 });
    io.observe(section);
    document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()), { signal: ac.signal });
  }

  section.__hero = {
    dispose() {
      pause();
      ac.abort();
      ro.disconnect();
      if (io) io.disconnect();
      renderer.dispose();
      pmrem.dispose();
    }
  };
  section.classList.add('is-3d-ready');
}

function boot() {
  document.querySelectorAll('[data-hero3d]').forEach(initHero);
}
boot();
// Theme editor: re-init when the section is re-rendered, clean up when it is removed
document.addEventListener('shopify:section:load', boot);
document.addEventListener('shopify:section:unload', (e) => {
  const h = e.target && e.target.querySelector && e.target.querySelector('[data-hero3d]');
  if (h && h.__hero) h.__hero.dispose();
});
