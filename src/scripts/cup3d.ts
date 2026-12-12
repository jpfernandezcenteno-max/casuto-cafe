// Vaso de papel Casuto en 3D (Three.js): vaso blanco, faja kraft con el logotipo
// impreso y el logo dibujado en la espuma. Busca verse como foto de producto,
// no como objeto 3D: materiales mate, luz de estudio neutra y movimiento contenido.
// Se carga con import() dinámico para no bloquear la primera pintura.
import {
  CanvasTexture,
  DirectionalLight,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Raycaster,
  RepeatWrapping,
  RingGeometry,
  SphereGeometry,
  Scene,
  SRGBColorSpace,
  TorusGeometry,
  Euler,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LOGO_WORDMARK_VIEWBOX, logoWordmarkSvg } from './logo';
import { coffeeMaterial, createRipples } from './coffee';

gsap.registerPlugin(ScrollTrigger);

/* ---------- Medidas (proporción del vaso real de la foto) ---------- */
const H = 3.45;
const Y0 = -1.75;
const Y_TOP = Y0 + H;
const R_BOT = 0.76;
const R_TOP = 1.1;
const Y_COFFEE = Y_TOP - 0.3; // más abajo: el líquido se nivela y oscila sin tocar el borde
const SLEEVE_FROM = Y0 + H * 0.29;
const SLEEVE_TO = Y0 + H * 0.71;
const SEG = 128;
const TAU = Math.PI * 2;

const radiusAt = (y: number) => R_BOT + (R_TOP - R_BOT) * ((y - Y0) / H);

const profile = (scale: number, from: number, to: number, steps = 64) => {
  const pts: Vector2[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = from + (to - from) * (i / steps);
    pts.push(new Vector2(radiusAt(y) * scale, y));
  }
  return pts;
};
// phiStart = -π deja u = 0.5 mirando a la cámara (+z): ahí va el logo
const lathe = (pts: Vector2[]) => new LatheGeometry(pts, SEG, -Math.PI, TAU);

/* ---------- Texturas dibujadas en canvas ---------- */
const canvas2d = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
};
const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** Cede el hilo entre pasos pesados para que la página responda mientras se arma el vaso */
const breathe = () => new Promise<void>((r) => setTimeout(r));
/** Inclinación en reposo: la misma de la imagen que se ve antes del 3D */
const REST = { x: 0.05 + Math.sin(0.6) * 0.035, z: -0.16 + Math.sin(0.6) * 0.05 };

/** Ruido de grano fino (fibra de papel / cartón) */
function speckle(g: CanvasRenderingContext2D, w: number, h: number, n: number, colors: string[], size: [number, number]) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[(Math.random() * colors.length) | 0];
    g.fillRect(rand(0, w), rand(0, h), rand(size[0], size[1]), rand(size[0], size[1]));
  }
}

async function loadWordmark(color: string) {
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(logoWordmarkSvg(color));
  await img.decode();
  const [, , w, h] = LOGO_WORDMARK_VIEWBOX.split(' ').map(Number);
  return { img, ratio: w / h };
}

/** Papel blanco del vaso, con sombra de contacto horneada bajo/sobre la faja */
function paperTexture() {
  const W = 1024;
  const Hh = 1024;
  const [c, g] = canvas2d(W, Hh);
  g.fillStyle = '#f4f1eb';
  g.fillRect(0, 0, W, Hh);
  speckle(g, W, Hh, 9000, ['rgba(120,100,80,0.05)', 'rgba(255,255,255,0.5)'], [1, 2.5]);

  // y del canvas: 0 = borde superior del vaso
  const yOf = (y: number) => ((Y_TOP - y) / H) * Hh;
  const ao = (y: number, dir: 1 | -1, size: number, a: number) => {
    const y0 = yOf(y);
    const grd = g.createLinearGradient(0, y0, 0, y0 + dir * size);
    grd.addColorStop(0, `rgba(70,50,35,${a})`);
    grd.addColorStop(1, 'rgba(70,50,35,0)');
    g.fillStyle = grd;
    g.fillRect(0, Math.min(y0, y0 + dir * size), W, size);
  };
  ao(SLEEVE_TO, -1, 40, 0.16); // justo encima de la faja
  ao(SLEEVE_FROM, 1, 46, 0.2); // justo debajo de la faja
  ao(Y0, -1, 70, 0.12); // base
  ao(Y_TOP, 1, 30, 0.08); // bajo el borde enrollado

  // Costura vertical del vaso (queda atrás, u = 0)
  g.fillStyle = 'rgba(110,95,80,0.12)';
  g.fillRect(0, 0, 3, Hh);
  g.fillRect(W - 3, 0, 3, Hh);
  return c;
}

/** Faja de cartón kraft con el logotipo impreso */
async function sleeveTexture() {
  const W = 2048;
  const Hh = 480;
  const [c, g] = canvas2d(W, Hh);
  g.fillStyle = '#b98b5d';
  g.fillRect(0, 0, W, Hh);

  // Manchas suaves de tono (el kraft nunca es parejo)
  for (let i = 0; i < 60; i++) {
    const x = rand(0, W);
    const y = rand(0, Hh);
    const r = rand(40, 160);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    const light = Math.random() > 0.5;
    grd.addColorStop(0, light ? 'rgba(214,170,120,0.08)' : 'rgba(140,95,55,0.07)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Fibras: trazos cortos
  g.lineWidth = 1;
  for (let i = 0; i < 2600; i++) {
    const x = rand(0, W);
    const y = rand(0, Hh);
    const a = rand(-0.5, 0.5);
    const l = rand(4, 16);
    g.strokeStyle = Math.random() > 0.5 ? 'rgba(232,196,150,0.22)' : 'rgba(110,72,40,0.2)';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  speckle(g, W, Hh, 1600, ['rgba(70,45,25,0.35)', 'rgba(240,210,170,0.3)'], [1, 2.2]);

  // Logotipo impreso en tinta casi negra
  const { img, ratio } = await loadWordmark('#2a211b');
  const lh = Hh * 0.46;
  const lw = lh * ratio;
  g.globalAlpha = 0.93;
  g.drawImage(img, W / 2 - lw / 2, Hh / 2 - lh / 2, lw, lh);
  g.globalAlpha = 1;
  // La tinta absorbe parte de la fibra: imperfecciones de impresión encima
  speckle(g, W, Hh, 1400, ['rgba(185,139,93,0.35)'], [1, 2]);

  // Bordes ligeramente más oscuros (corte del cartón)
  for (const [y, d] of [
    [0, 1],
    [Hh, -1],
  ] as const) {
    const grd = g.createLinearGradient(0, y, 0, y + d * 14);
    grd.addColorStop(0, 'rgba(90,60,35,0.35)');
    grd.addColorStop(1, 'rgba(90,60,35,0)');
    g.fillStyle = grd;
    g.fillRect(0, Math.min(y, y + d * 14), W, 14);
  }
  return c;
}

/** Logotipo en espuma, con bordes suaves: solo se usa la transparencia (ver coffee.ts) */
async function foamTexture() {
  const S = 1024;
  const [c, g] = canvas2d(S, S);
  const m = S / 2;
  const { img, ratio } = await loadWordmark('#ffffff');
  const lw = S * 0.6;
  const lh = lw / ratio;
  g.shadowColor = 'rgba(255,255,255,0.9)';
  g.shadowBlur = 14;
  g.globalAlpha = 0.95;
  g.drawImage(img, m - lw / 2, m - lh / 2 - S * 0.09, lw, lh);
  return c;
}

/** Sombra de contacto (degradado radial) */
function shadowTexture() {
  const [c, g] = canvas2d(256, 256);
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(45,40,40,0.5)');
  grd.addColorStop(0.42, 'rgba(45,40,40,0.32)');
  grd.addColorStop(0.6, 'rgba(45,40,40,0.08)');
  grd.addColorStop(1, 'rgba(35,40,50,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  return c;
}

/** Relieve fino para papel y cartón */
function bumpTexture() {
  const [c, g] = canvas2d(512, 512);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 512, 512);
  speckle(g, 512, 512, 12000, ['rgba(255,255,255,0.25)', 'rgba(0,0,0,0.25)'], [1, 2]);
  return c;
}

/** Grano de café: elipsoide con cara plana y surco en S */
function beanGeometry() {
  const geo = new SphereGeometry(1, 40, 28);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) * 0.62;
    let y = p.getY(i) * 0.48;
    const z = p.getZ(i) * 0.85;
    if (y > 0) y *= 0.62; // cara plana
    const c = 0.1 * Math.sin(z * 2.4); // el surco serpentea
    const along = Math.max(0, 1 - (z / 0.85) ** 2);
    const crease = 0.3 * Math.exp(-((x - c) ** 2) / 0.008) * Math.min(1, Math.max(0, y / 0.12)) * along;
    y -= crease;
    x += (x - c) * crease * 0.6;
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/* ---------- Escena ---------- */
export async function initCup(reduced: boolean) {
  const host = document.querySelector<HTMLElement>('[data-cup]');
  if (!host) return;
  const poster = host.querySelector<HTMLElement>('[data-cup-poster]');

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return; // sin WebGL se queda la imagen
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const canvas = renderer.domElement;
  canvas.className = 'absolute inset-0 size-full cursor-grab touch-pan-y active:cursor-grabbing';
  canvas.setAttribute('aria-label', 'Vaso de café Casuto. Arrástralo para girarlo.');
  canvas.setAttribute('role', 'img');
  canvas.style.opacity = '0';
  host.append(canvas);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  await breathe();

  const camera = new PerspectiveCamera(18.5, 1, 0.1, 100);
  camera.position.set(0, 5.4, 13.6);
  camera.lookAt(0, -0.3, 0);

  // Luz de estudio: ventana suave a la izquierda, relleno frío a la derecha
  const key = new DirectionalLight(0xfff4e8, 2.1);
  key.position.set(-5, 6, 5);
  const fill = new DirectionalLight(0xdfe8f2, 0.55);
  fill.position.set(5, 1, 3);
  const back = new DirectionalLight(0xffffff, 0.8);
  back.position.set(2, 4, -5);
  scene.add(key, fill, back);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tex = (c: HTMLCanvasElement, color = true) => {
    const t = new CanvasTexture(c);
    if (color) t.colorSpace = SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  };
  const bump = tex(bumpTexture(), false);
  bump.wrapS = bump.wrapT = RepeatWrapping;
  bump.repeat.set(4, 3);

  // Jerarquía: root (altura, scroll) > tilt (inclinación) > spin (giro)
  const root = new Group();
  const tilt = new Group();
  const spin = new Group();
  root.add(tilt);
  tilt.add(spin);
  scene.add(root);

  // Vaso de papel (abierto arriba, con fondo; se ve el interior blanco)
  const cupPts = [new Vector2(0, Y0 + 0.03), new Vector2(R_BOT - 0.04, Y0 + 0.03), new Vector2(R_BOT, Y0 + 0.07), ...profile(1, Y0 + 0.07, Y_TOP)];
  const paper = new MeshStandardMaterial({
    map: tex(paperTexture()),
    roughness: 0.82,
    bumpMap: bump,
    bumpScale: 0.25,
    side: DoubleSide,
  });
  const cup = new Mesh(lathe(cupPts), paper);
  spin.add(cup);

  await breathe();

  // Borde enrollado
  const rim = new Mesh(new TorusGeometry(R_TOP + 0.01, 0.048, 16, SEG), new MeshStandardMaterial({ color: 0xf6f3ee, roughness: 0.6 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = Y_TOP;
  spin.add(rim);

  // Café líquido: se mantiene nivelado (el vaso se inclina, el líquido no),
  // se mece con retraso y tiene un oleaje suave. El logo en espuma gira con desfase.
  const coffeeGeo = new RingGeometry(0.0001, 1, 96, 20);
  const cPos = coffeeGeo.attributes.position;
  const polar = Array.from({ length: cPos.count }, (_, i) => {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    return { a: Math.atan2(y, x), r: Math.hypot(x, y) };
  });
  const ripples = createRipples();
  const liquid = coffeeMaterial(tex(await foamTexture(), false), ripples.texture, scene.environment);
  const coffee = new Mesh(coffeeGeo, liquid.material);
  coffee.frustumCulled = false;
  root.add(coffee);
  const R0 = radiusAt(Y_COFFEE) - 0.014;
  const SLOPE = (R_TOP - R_BOT) / H;
  const q = { coffee: new Quaternion(), rel: new Quaternion(), inv: new Quaternion(), flat: new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0)) };
  const qYaw = new Quaternion();
  const qLevel = new Quaternion();
  const UP = new Vector3(0, 1, 0);
  const tmp = new Vector3();
  // Gotas que caen de vez en cuando y abren anillos en la superficie
  const drop = new Mesh(new SphereGeometry(1, 20, 14), new MeshPhysicalMaterial({ color: 0x4a2412, roughness: 0.08, ior: 1.36 }));
  drop.visible = false;
  root.add(drop);
  const fall = { wait: 1.2, vy: 0, size: 0, bounced: false };
  const slosh = { x: REST.x, z: REST.z, vx: 0, vz: 0, yaw: 0 };

  // Granos de café flotando alrededor (x = fracción del ancho visible a esa profundidad)
  const beanGeo = beanGeometry();
  const beanMat = new MeshPhysicalMaterial({ color: 0x4a2713, roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.35 });
  const beans = (
    [
      [-0.8, 1.2, 0.6, 1],
      [0.8, 1.45, -0.9, 0.85],
      [0.84, -0.35, 1.3, 1.15],
      [-0.84, -0.95, -0.5, 0.9],
      [-0.66, 0.15, 1.9, 1.25],
      [0.5, -1.7, 0.5, 0.8],
      [-0.15, 1.5, -1.6, 0.75],
    ] as const
  ).map(([fx, y, z, k], i) => {
    const m = new Mesh(beanGeo, beanMat);
    m.rotation.set(rand(0, TAU), rand(0, TAU), rand(0, TAU));
    root.add(m);
    return { m, fx, y, z, k: k * 0.17, ph: i * 1.7, spd: rand(0.25, 0.5) * (i % 2 ? 1 : -1), pop: reduced ? 1 : 0 };
  });

  await breathe();

  // Faja kraft (un poco despegada del vaso) con cantos de cartón
  const kraft = new MeshStandardMaterial({ map: tex(await sleeveTexture()), roughness: 0.9, bumpMap: bump, bumpScale: 0.6 });
  const SLEEVE_R = 1.028;
  const sleeve = new Mesh(lathe(profile(SLEEVE_R, SLEEVE_FROM, SLEEVE_TO, 24)), kraft);
  spin.add(sleeve);
  const edgeMat = new MeshStandardMaterial({ color: 0x9c7149, roughness: 0.95 });
  for (const y of [SLEEVE_FROM, SLEEVE_TO]) {
    const edge = new Mesh(new TorusGeometry(radiusAt(y) * SLEEVE_R - 0.006, 0.011, 6, SEG), edgeMat);
    edge.rotation.x = Math.PI / 2;
    edge.position.y = y;
    spin.add(edge);
  }

  // Sombra de contacto en el "suelo" (no gira ni se inclina)
  const shadow = new Mesh(
    new PlaneGeometry(3, 3),
    new MeshBasicMaterial({ map: tex(shadowTexture()), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = Y0 - 0.45; // el vaso flota sobre ella
  scene.add(shadow);
  const shadowMat = shadow.material as MeshBasicMaterial;

  /* ---------- Tamaño ---------- */
  const resize = () => {
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  /* ---------- Interacción ---------- */
  const s = {
    spin: 0,
    vel: 0,
    tiltX: 0,
    tiltZ: 0,
    tx: 0,
    tz: 0,
    look: 0,
    scroll: 0,
    scrollTarget: 0,
    live: reduced ? 1 : 0, // 0 = quieto como la imagen, 1 = flotando
    dragging: false,
    lastX: 0,
    t: 0,
  };

  const hero = document.querySelector<HTMLElement>('[data-hero]') ?? host;
  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const nx = (e.clientX / innerWidth) * 2 - 1;
    const ny = (e.clientY / innerHeight) * 2 - 1;
    s.tz = -nx * 0.05;
    s.tx = ny * 0.04;
    s.look = nx * 0.25;
  });
  hero.addEventListener('pointerleave', () => (s.tz = s.tx = s.look = 0));

  canvas.addEventListener('pointerdown', (e) => {
    s.dragging = true;
    s.lastX = e.clientX;
    s.vel = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!s.dragging) return;
    const d = (e.clientX - s.lastX) * 0.01;
    s.lastX = e.clientX;
    s.spin += d;
    s.vel = d * 60;
  });
  const release = () => (s.dragging = false);

  // Pasar el cursor (o tocar) sobre el café lo agita
  const ray = new Raycaster();
  const touch = new Vector2();
  let lastPoke = 0;
  const stir = (e: PointerEvent) => {
    if (reduced || e.timeStamp - lastPoke < 40) return;
    lastPoke = e.timeStamp;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(touch.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    const uv = ray.intersectObject(coffee)[0]?.uv;
    if (uv) ripples.poke(uv.x * 2 - 1, uv.y * 2 - 1, e.type === 'pointerdown' ? 0.05 : 0.014, 0.14);
  };
  canvas.addEventListener('pointermove', stir);
  canvas.addEventListener('pointerdown', stir);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  ScrollTrigger.create({
    trigger: hero,
    start: 'top top',
    end: 'bottom top',
    onUpdate: (self) => (s.scrollTarget = self.progress),
  });

  /** La gota cae, toca el café (anillos), salta una más chica y vuelve a caer */
  const dripping = (dt: number) => {
    if (!drop.visible) {
      if ((fall.wait -= dt) > 0) return;
      drop.visible = true;
      fall.size = rand(0.05, 0.065);
      fall.vy = -1.5;
      fall.bounced = false;
      const a = rand(0, TAU);
      const d = Math.sqrt(Math.random()) * 0.5;
      drop.position.set(coffee.position.x + Math.cos(a) * d, 3.4, Math.sin(a) * d);
    }
    fall.vy -= 9 * dt;
    drop.position.y += fall.vy * dt;
    const stretch = 1 + Math.min(0.7, Math.abs(fall.vy) * 0.12);
    drop.scale.set(fall.size / Math.sqrt(stretch), fall.size * stretch, fall.size / Math.sqrt(stretch));
    if (fall.vy > 0) return;
    tmp.copy(drop.position).sub(coffee.position).applyQuaternion(q.inv.copy(coffee.quaternion).invert());
    if (tmp.z > 0) return;
    ripples.poke(tmp.x / R0, tmp.y / R0, fall.bounced ? 0.05 : 0.13, fall.bounced ? 0.09 : 0.12);
    if (fall.bounced) {
      drop.visible = false;
      fall.wait = rand(2.2, 4);
    } else {
      fall.bounced = true;
      fall.vy = 1.7;
      fall.size *= 0.6;
    }
  };

  /* ---------- Bucle ---------- */
  const tick = (_time: number, deltaMs: number) => {
    const dt = Math.min(deltaMs / 1000, 0.05);
    s.t += dt * s.live;
    const ease = (k: number) => 1 - Math.exp(-dt * k);

    if (!s.dragging) {
      s.spin += s.vel * dt;
      s.vel *= Math.exp(-dt * 3);
      if (Math.abs(s.vel) < 0.5) {
        // Vuelve a mostrar el logo, con un vaivén muy lento
        const front = Math.round(s.spin / TAU) * TAU + (reduced ? 0 : Math.sin(s.t * 0.45) * 0.14) + s.look;
        s.spin += (front - s.spin) * ease(2);
      }
    }
    s.tiltX += (s.tx - s.tiltX) * ease(3);
    s.tiltZ += (s.tz - s.tiltZ) * ease(3);
    s.scroll += (s.scrollTarget - s.scroll) * ease(8);

    // Flotación: sube y baja lento, inclinado en diagonal y meciéndose
    const bob = reduced ? 0 : Math.sin(s.t * 1.1);
    const sway = reduced ? 0 : Math.sin(s.t * 0.8 + 0.6);
    root.position.y = bob * 0.1 + s.scroll * 0.3;
    tilt.rotation.set(0.05 + sway * 0.035 + s.tiltX + s.scroll * 0.12, 0, -0.16 + sway * 0.05 + s.tiltZ - s.scroll * 0.06);
    // La sombra se achica y aclara cuando el vaso sube
    const lift = (bob + 1) / 2;
    shadow.scale.setScalar(1 - lift * 0.12);
    shadowMat.opacity = Math.max(0, 0.85 - lift * 0.25 - s.scroll);
    spin.rotation.y = s.spin + s.scroll * 0.7;

    // Líquido: el ángulo del vaso se persigue con un resorte poco amortiguado (chapoteo)
    const k = 38;
    slosh.vx += (tilt.rotation.x - slosh.x) * k * dt;
    slosh.vz += (tilt.rotation.z - slosh.z) * k * dt;
    slosh.vx *= Math.exp(-dt * 1.1);
    slosh.vz *= Math.exp(-dt * 1.1);
    slosh.x += slosh.vx * dt;
    slosh.z += slosh.vz * dt;
    slosh.yaw += (spin.rotation.y - slosh.yaw) * ease(1.6); // el líquido gira con retraso
    // Además se mece solo, como recién servido
    const rock = reduced ? 0 : 0.6 + 0.4 * Math.sin(s.t * 0.37);
    const rx = rock * 0.03 * Math.sin(s.t * 2.3);
    const rz = rock * 0.042 * Math.sin(s.t * 1.9);
    qLevel.setFromEuler(new Euler(tilt.rotation.x - slosh.x + rx, 0, tilt.rotation.z - slosh.z + rz));
    qYaw.setFromAxisAngle(UP, slosh.yaw);
    q.coffee.copy(qLevel).multiply(qYaw).multiply(q.flat);
    coffee.quaternion.copy(q.coffee);
    coffee.position.set(0, Y_COFFEE, 0).applyQuaternion(tilt.quaternion);
    // Ajusta cada vértice a la pared cónica y suma el oleaje
    q.rel.copy(q.inv.copy(tilt.quaternion).invert()).multiply(q.coffee);
    const w = reduced ? 0 : 1;
    if (!reduced) {
      ripples.push((slosh.vz - rz) * dt * 0.02, (rx - slosh.vx) * dt * 0.02);
      dripping(dt * s.live);
      ripples.update(dt * s.live);
      liquid.uniforms.uTime.value = s.t;
    }
    liquid.uniforms.uYaw.value = slosh.yaw;
    for (let i = 0; i < cPos.count; i++) {
      const { a, r } = polar[i];
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      tmp.set(dx, dy, 0).applyQuaternion(q.rel);
      const b = Math.hypot(tmp.x, tmp.z);
      const sr = (r * R0) / (b - r * SLOPE * tmp.y);
      const px = dx * sr;
      const py = dy * sr;
      const wave = w * (0.008 * Math.sin(sr * 9 - s.t * 2.4) * sr + 0.005 * Math.sin(px * 4 + s.t * 1.7) * Math.sin(py * 3.4 - s.t * 1.3)) + w * ripples.heightAt(dx * r, dy * r);
      cPos.setXYZ(i, px, py, wave);
    }
    cPos.needsUpdate = true;

    // Granos: flotan a su ritmo, giran lento y siguen un poco al cursor
    const halfH = Math.tan((camera.fov * Math.PI) / 360);
    for (const bn of beans) {
      const halfW = halfH * (camera.position.z - bn.z) * camera.aspect;
      bn.m.position.set(bn.fx * halfW + s.look * bn.z * 0.06, bn.y + w * Math.sin(s.t * 0.9 + bn.ph) * 0.09, bn.z);
      bn.m.rotation.x += bn.spd * dt * w;
      bn.m.rotation.y += bn.spd * 0.6 * dt * w;
      bn.m.scale.setScalar(bn.k * bn.pop);
    }
    renderer.render(scene, camera);
  };

  // Compila los materiales sin congelar la página
  await renderer.compileAsync(scene, camera);

  // Solo renderiza cuando el hero está en pantalla
  let running = false;
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !running) gsap.ticker.add(tick);
    if (!entry.isIntersecting && running) gsap.ticker.remove(tick);
    running = entry.isIntersecting;
  }).observe(host);

  /* ---------- Relevo: el 3D aparece encima de la imagen en la misma pose y recién ahí cobra vida ---------- */
  await Promise.all(poster?.getAnimations().map((a) => a.finished.catch(() => {})) ?? []);
  tick(0, 0); // ya dibujado antes de mostrarse: sin parpadeo
  const fade = reduced ? 0 : 0.25;
  gsap.to(canvas, { opacity: 1, duration: fade, ease: 'none' });
  if (poster) gsap.to(poster, { autoAlpha: 0, duration: fade, delay: fade, ease: 'none' });
  if (!reduced) {
    gsap.to(s, { live: 1, duration: 1.2, delay: fade, ease: 'power1.inOut' });
    gsap.to(beans, { pop: 1, duration: 1.1, ease: 'back.out(2)', stagger: 0.07, delay: 0.1 });
  }
}
