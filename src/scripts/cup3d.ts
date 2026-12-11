// Vaso 3D procedural (Three.js): plástico, café con leche, espuma, granos, gotas y logo.
// Se carga con import() dinámico para no bloquear la primera pintura.
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  CanvasTexture,
  DirectionalLight,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LOGO_INK, LOGO_WORD, logoMarkSvg } from './logo';

gsap.registerPlugin(ScrollTrigger);

/* ---------- Medidas del vaso ---------- */
const H = 3.2;
const Y0 = -1.6;
const Y_TOP = Y0 + H;
const Y_LIQ = 1.42; // nivel del café (la espuma sobresale un poco)
const R_BOT = 0.8;
const R_TOP = 1.08;
const SEG = 96;
const TAU = Math.PI * 2;

const radiusAt = (y: number) => R_BOT + (R_TOP - R_BOT) * ((y - Y0) / H);

/** Perfil para LatheGeometry. v de la textura va lineal en altura. */
function profile(scale: number, from: number, to: number, ridges: boolean, steps = 64) {
  const pts: Vector2[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = from + (to - from) * (i / steps);
    let r = radiusAt(y);
    if (ridges) {
      const t = y - Y0; // anillos marcados cerca de la base, como en el póster
      r += 0.028 * Math.exp(-((t - 0.26) ** 2) / 0.0016) + 0.022 * Math.exp(-((t - 0.5) ** 2) / 0.0016);
    }
    pts.push(new Vector2(r * scale, y));
  }
  return pts;
}
// phiStart = -π deja u = 0.5 mirando a la cámara (+z): ahí va el logo
const lathe = (pts: Vector2[], phiStart = -Math.PI, phiLength = TAU) => new LatheGeometry(pts, SEG, phiStart, phiLength);

/* ---------- Texturas dibujadas en canvas ---------- */
const canvas2d = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
};
const rand = (a: number, b: number) => a + Math.random() * (b - a);

function liquidTexture() {
  const [c, g] = canvas2d(1024, 1024);
  const grad = g.createLinearGradient(0, 1024, 0, 0);
  grad.addColorStop(0, '#b4733b');
  grad.addColorStop(0.45, '#c98a52');
  grad.addColorStop(0.78, '#d49b62');
  grad.addColorStop(1, '#dba56c');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 1024);

  // Hielo: cubos translúcidos bajo la espuma
  for (let i = 0; i < 14; i++) {
    g.save();
    g.translate(rand(0, 1024), rand(260, 560));
    g.rotate(rand(-0.6, 0.6));
    const s = rand(40, 75);
    g.fillStyle = 'rgba(120,68,30,0.28)';
    g.strokeStyle = 'rgba(255,238,210,0.3)';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(-s / 2, -s / 2, s, s * rand(0.8, 1.1), 10);
    g.fill();
    g.stroke();
    g.restore();
  }

  // Línea de separación + capa de espuma con burbujas
  const sep = g.createLinearGradient(0, 170, 0, 250);
  sep.addColorStop(0, 'rgba(150,95,50,0)');
  sep.addColorStop(0.5, 'rgba(150,95,50,0.35)');
  sep.addColorStop(1, 'rgba(150,95,50,0)');
  g.fillStyle = sep;
  g.fillRect(0, 170, 1024, 80);

  g.fillStyle = '#e6bd85';
  g.beginPath();
  g.moveTo(0, 0);
  for (let x = 0; x <= 1024; x += 32) g.lineTo(x, 200 + Math.sin(x * 0.03) * 8 + rand(-4, 4));
  g.lineTo(1024, 0);
  g.closePath();
  g.fill();
  for (let i = 0; i < 900; i++) {
    const r = rand(1.5, 7);
    g.beginPath();
    g.arc(rand(0, 1024), rand(0, 200), r, 0, TAU);
    g.fillStyle = `rgba(255,248,232,${rand(0.15, 0.45)})`;
    g.fill();
    g.strokeStyle = 'rgba(190,140,85,0.25)';
    g.lineWidth = 1;
    g.stroke();
  }
  return c;
}

function foamTexture() {
  const [c, g] = canvas2d(512, 512);
  const grad = g.createRadialGradient(256, 256, 20, 256, 256, 256);
  grad.addColorStop(0, '#f1d3a0');
  grad.addColorStop(1, '#dfb57a');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 500; i++) {
    g.beginPath();
    g.arc(rand(0, 512), rand(0, 512), rand(1, 5), 0, TAU);
    g.fillStyle = `rgba(255,250,236,${rand(0.15, 0.4)})`;
    g.fill();
  }
  // Canela espolvoreada, más concentrada al centro
  for (let i = 0; i < 380; i++) {
    const a = rand(0, TAU);
    const d = Math.abs(rand(-1, 1) * rand(0, 1)) * 200;
    g.beginPath();
    g.arc(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, rand(0.8, 3), 0, TAU);
    g.fillStyle = `rgba(110,52,22,${rand(0.4, 0.85)})`;
    g.fill();
  }
  return c;
}

async function decalTexture() {
  const W = 2048;
  const [c, g] = canvas2d(W, 1024);

  // Logo centrado en u = 0.5 (frente)
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(logoMarkSvg(LOGO_INK));
  await Promise.all([img.decode(), document.fonts.load('700 90px "Space Grotesk Variable"').catch(() => {})]);
  const cx = W / 2;
  const top = 400;
  const markH = 330;
  const markW = markH * (230 / 250);
  g.drawImage(img, cx - markW / 2, top, markW, markH);
  g.fillStyle = LOGO_INK;
  g.font = '700 96px "Space Grotesk Variable", "Space Grotesk", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  if ('letterSpacing' in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '4px';
  g.fillText(LOGO_WORD, cx + 4, top + markH + 105);

  // Gotas de condensación
  for (let i = 0; i < 320; i++) {
    const x = rand(0, W);
    const y = rand(240, 1000);
    const rx = rand(2.5, 9);
    const ry = rx * rand(1.1, 1.5);
    const grd = g.createRadialGradient(x - rx * 0.3, y - ry * 0.35, 0, x, y, ry);
    grd.addColorStop(0, 'rgba(255,255,255,0.85)');
    grd.addColorStop(0.35, 'rgba(255,248,235,0.25)');
    grd.addColorStop(0.85, 'rgba(120,70,30,0.12)');
    grd.addColorStop(1, 'rgba(120,70,30,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, TAU);
    g.fill();
  }
  return c;
}

/** Degradado vertical para los brillos fijos del plástico */
function streakTexture() {
  const [c, g] = canvas2d(64, 512);
  const grad = g.createLinearGradient(0, 512, 0, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.2, 'rgba(255,255,255,0.7)');
  grad.addColorStop(0.75, 'rgba(255,255,255,0.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0.2)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 512);
  return c;
}

/* ---------- Escena ---------- */
export async function initCup(reduced: boolean) {
  const host = document.querySelector<HTMLElement>('[data-cup]');
  if (!host) return;
  const fallback = host.querySelector<HTMLElement>('[data-cup-fallback]');
  const shadow = host.querySelector<HTMLElement>('[data-cup-shadow]');

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    fallback?.removeAttribute('hidden');
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  const canvas = renderer.domElement;
  canvas.className = 'absolute inset-0 size-full cursor-grab touch-pan-y active:cursor-grabbing';
  canvas.setAttribute('aria-label', 'Vaso de Ice Cappuccino en 3D. Arrástralo para girarlo.');
  canvas.setAttribute('role', 'img');
  canvas.style.opacity = '0';
  host.append(canvas);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.7;

  const camera = new PerspectiveCamera(28, 1, 0.1, 100);
  camera.position.set(0, 2.3, 11);
  camera.lookAt(0, -0.05, 0);

  const key = new DirectionalLight(0xfff1e0, 2.4);
  key.position.set(3, 5, 4);
  const rim = new DirectionalLight(0xe8a87c, 3);
  rim.position.set(-4, 2, -3);
  const fill = new DirectionalLight(0x9fc3e0, 0.7);
  fill.position.set(-3, -1, 3);
  scene.add(key, rim, fill);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tex = (c: HTMLCanvasElement) => {
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  };

  // Jerarquía: root (altura, flotación, scroll) > tilt (inclinación) > spin (giro: lo asimétrico)
  const root = new Group();
  const tilt = new Group();
  const spin = new Group();
  root.add(tilt);
  tilt.add(spin);
  scene.add(root);

  // Café
  const liquid = new Mesh(
    lathe(profile(0.962, Y0 + 0.06, Y_LIQ, false, 48)),
    new MeshStandardMaterial({ map: tex(liquidTexture()), roughness: 0.55 }),
  );
  spin.add(liquid);

  // Espuma en domo con UV planas (vista desde arriba)
  const rLiq = radiusAt(Y_LIQ) * 0.962;
  const foamGeo = new SphereGeometry(rLiq, 64, 16, 0, TAU, 0, Math.PI / 2);
  const pos = foamGeo.attributes.position;
  const uv = foamGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / rLiq / 2 + 0.5, pos.getZ(i) / rLiq / 2 + 0.5);
  const foam = new Mesh(foamGeo, new MeshStandardMaterial({ map: tex(foamTexture()), roughness: 0.9 }));
  foam.scale.y = 0.2;
  foam.position.y = Y_LIQ;
  spin.add(foam);

  // Granos de café sobre la espuma
  const beanMat = new MeshStandardMaterial({ color: 0x3b2112, roughness: 0.32 });
  const beanGeo = new SphereGeometry(0.13, 24, 16);
  [
    [-0.32, 0.1, 0.4],
    [0.05, -0.28, -0.3],
    [0.38, 0.22, 1.2],
  ].forEach(([x, z, ry]) => {
    const bean = new Mesh(beanGeo, beanMat);
    const d = Math.hypot(x, z) / rLiq;
    bean.scale.set(1, 0.5, 0.72);
    bean.position.set(x, Y_LIQ + rLiq * 0.2 * Math.sqrt(1 - d * d) + 0.035, z);
    bean.rotation.set(0.1, ry, 0);
    // Surco del grano
    const groove = new Mesh(new TorusGeometry(0.075, 0.012, 6, 24, Math.PI), new MeshStandardMaterial({ color: 0x1a0d06, roughness: 0.6 }));
    groove.rotation.x = -Math.PI / 2;
    groove.position.y = 0.06;
    bean.add(groove);
    spin.add(bean);
  });

  // Logo + gotas impresos sobre el plástico
  const decal = new Mesh(
    lathe(profile(1.006, Y0, Y_TOP, false)),
    new MeshStandardMaterial({ map: tex(await decalTexture()), transparent: true, roughness: 0.3, depthWrite: false }),
  );
  decal.renderOrder = 1;
  spin.add(decal);

  // Plástico transparente (simétrico: va en tilt, no gira)
  const plastic = new MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.05,
    transparent: true,
    opacity: 0.09,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    side: DoubleSide,
    depthWrite: false,
    envMapIntensity: 1.6,
  });
  const shell = new Mesh(lathe(profile(1, Y0, Y_TOP, true)), plastic);
  shell.renderOrder = 2;
  const lip = new Mesh(new TorusGeometry(R_TOP + 0.01, 0.04, 12, SEG), plastic.clone());
  (lip.material as MeshPhysicalMaterial).opacity = 0.55;
  lip.rotation.x = Math.PI / 2;
  lip.position.y = Y_TOP;
  lip.renderOrder = 2;
  tilt.add(shell, lip);

  // Brillos verticales fijos respecto a la luz
  const streakMat = new MeshBasicMaterial({
    map: new CanvasTexture(streakTexture()),
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    opacity: 0.32,
  });
  const streakA = new Mesh(lathe(profile(1.012, Y0 + 0.15, Y_TOP - 0.05, false, 16), -0.72, 0.2), streakMat);
  const streakB = new Mesh(lathe(profile(1.012, Y0 + 0.3, Y_TOP - 0.1, false, 16), 0.62, 0.07), streakMat.clone());
  (streakB.material as MeshBasicMaterial).opacity = 0.2;
  streakA.renderOrder = streakB.renderOrder = 3;
  tilt.add(streakA, streakB);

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
    introY: 0,
    introSpin: 0,
    dragging: false,
    lastX: 0,
    t: 0,
  };

  const hero = document.querySelector<HTMLElement>('[data-hero]') ?? host;
  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const nx = (e.clientX / innerWidth) * 2 - 1;
    const ny = (e.clientY / innerHeight) * 2 - 1;
    s.tz = -nx * 0.12;
    s.tx = ny * 0.08;
    s.look = nx * 0.45;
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
    const d = (e.clientX - s.lastX) * 0.012;
    s.lastX = e.clientX;
    s.spin += d;
    s.vel = d * 60;
  });
  const release = () => (s.dragging = false);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  ScrollTrigger.create({
    trigger: hero,
    start: 'top top',
    end: 'bottom top',
    onUpdate: (self) => (s.scrollTarget = self.progress),
  });

  /* ---------- Bucle ---------- */
  const tick = (_time: number, deltaMs: number) => {
    const dt = Math.min(deltaMs / 1000, 0.05);
    s.t += dt;
    const ease = (k: number) => 1 - Math.exp(-dt * k);

    if (!s.dragging) {
      s.spin += s.vel * dt;
      s.vel *= Math.exp(-dt * 2.5);
      if (Math.abs(s.vel) < 0.6) {
        // Vuelve a mostrar el logo, con un vaivén suave
        const front = Math.round(s.spin / TAU) * TAU + (reduced ? 0 : Math.sin(s.t * 0.6) * 0.3) + s.look;
        s.spin += (front - s.spin) * ease(2.2);
      }
    }
    s.tiltX += (s.tx - s.tiltX) * ease(4);
    s.tiltZ += (s.tz - s.tiltZ) * ease(4);
    s.scroll += (s.scrollTarget - s.scroll) * ease(8);

    const float = reduced ? 0 : Math.sin(s.t * 1.3) * 0.09;
    root.position.y = s.introY + float + s.scroll * 0.4; // dentro del cuadro: movimiento contenido
    root.scale.setScalar(1 - s.scroll * 0.06);
    tilt.rotation.set(0.06 + s.tiltX + s.scroll * 0.25, 0, s.tiltZ - s.scroll * 0.2);
    spin.rotation.y = s.spin + s.introSpin + s.scroll * Math.PI * 0.9;

    if (shadow) {
      const k = 1 - float * 1.6 - s.introY * 0.12;
      shadow.style.scale = String(Math.max(0.3, k));
      shadow.style.opacity = String(Math.max(0, 0.9 - s.scroll * 1.5 - s.introY * 0.2));
    }
    renderer.render(scene, camera);
  };

  // Solo renderiza cuando el hero está en pantalla
  let running = false;
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !running) gsap.ticker.add(tick);
    if (!entry.isIntersecting && running) gsap.ticker.remove(tick);
    running = entry.isIntersecting;
  }).observe(host);

  /* ---------- Entrada ---------- */
  gsap.to(canvas, { opacity: 1, duration: reduced ? 0 : 0.6 });
  if (!reduced) {
    gsap.fromTo(s, { introY: 4.5, introSpin: -TAU * 1.25 }, { introY: 0, introSpin: 0, duration: 2.1, ease: 'expo.out' });
  }
}
