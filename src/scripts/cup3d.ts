// Vaso de papel Casuto en 3D (Three.js): vaso blanco, faja kraft con el logotipo
// impreso y café líquido (coffee.ts). Busca verse como foto de producto,
// no como objeto 3D: materiales mate, luz de estudio neutra y movimiento contenido.
// Se carga con import() dinámico para no bloquear la primera pintura.
import {
  CanvasTexture,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Raycaster,
  RingGeometry,
  SphereGeometry,
  Scene,
  SRGBColorSpace,
  Euler,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { buildCup, H, R_BOT, R_TOP, radiusAt, studio, TAU, Y0, Y_COFFEE } from './cup-body';
import { coffeeMaterial, createRipples } from './coffee';

gsap.registerPlugin(ScrollTrigger);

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
  // Revisar errores de shader obliga a esperar a la GPU: en producción se omite
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  // El lienzo sube por encima del vaso (lo que haya hasta el borde del hero, con tope) para que
  // la gota caiga desde arriba; la cámara se desplaza para que el vaso quede igual que en la imagen
  const hero = document.querySelector<HTMLElement>('[data-hero]') ?? host;
  const frame = () => {
    const r = host.getBoundingClientRect();
    const extra = Math.round(Math.max(0, Math.min(r.top - hero.getBoundingClientRect().top, r.height * 0.35)));
    return { width: r.width, height: r.height, extra };
  };
  // Tamaño definitivo antes de cualquier trabajo en la GPU: cambiarlo después también la hace esperar
  {
    const { width, height, extra } = frame();
    if (width && height) renderer.setSize(width, height + extra, false);
  }
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const canvas = renderer.domElement;
  canvas.className = 'pointer-events-none absolute inset-x-0 bottom-0 w-full';
  host.classList.add('cursor-grab', 'touch-pan-y', 'active:cursor-grabbing');
  canvas.setAttribute('aria-label', 'Vaso de café Casuto. Arrástralo para girarlo.');
  canvas.setAttribute('role', 'img');
  canvas.style.opacity = '0';
  host.append(canvas);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio(), 0.02, 0.1, 50).texture;
  scene.environmentIntensity = 0.92;
  const roomEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; // reflejos del café
  await breathe();

  const camera = new PerspectiveCamera(19.4, 1, 0.1, 100);
  camera.position.set(0, 5.4, 13.6);
  camera.lookAt(0, -0.3, 0);

  // Luz directa: la misma ventana de la izquierda, con sombras suaves sobre el propio vaso
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const key = new DirectionalLight(0xfff7ee, 2.3);
  key.position.set(-5, 6.5, 4.5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(innerWidth < 768 ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 2, far: 16 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 5;
  const back = new DirectionalLight(0xf4f7ff, 0.7);
  back.position.set(4, 3, -5);
  scene.add(key, back);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tex = (c: HTMLCanvasElement, color = true) => {
    const t = new CanvasTexture(c);
    if (color) t.colorSpace = SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  };
  // Jerarquía: root (altura, scroll) > tilt (inclinación) > spin (giro)
  const root = new Group();
  const tilt = new Group();
  const spin = new Group();
  root.add(tilt);
  tilt.add(spin);
  scene.add(root);

  spin.add(await buildCup(maxAniso, breathe));

  // Café líquido: se mantiene nivelado (el vaso se inclina, el líquido no),
  // se mece con retraso y tiene un oleaje suave.
  const coffeeGeo = new RingGeometry(0.0001, 1, 96, 20);
  const cPos = coffeeGeo.attributes.position;
  const polar = Array.from({ length: cPos.count }, (_, i) => {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    return { a: Math.atan2(y, x), r: Math.hypot(x, y) };
  });
  const ripples = createRipples();
  const liquid = coffeeMaterial(ripples.texture, roomEnv);
  const coffee = new Mesh(coffeeGeo, liquid.material);
  coffee.frustumCulled = false;
  coffee.receiveShadow = true;
  root.add(coffee);
  const R0 = radiusAt(Y_COFFEE) - 0.018;
  const SLOPE = (R_TOP - R_BOT) / H;
  const q = { coffee: new Quaternion(), rel: new Quaternion(), inv: new Quaternion(), flat: new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0)) };
  const qYaw = new Quaternion();
  const qLevel = new Quaternion();
  const UP = new Vector3(0, 1, 0);
  const tmp = new Vector3();
  // Gotas que caen de vez en cuando y abren anillos en la superficie
  const drop = new Mesh(new SphereGeometry(1, 20, 14), new MeshPhysicalMaterial({ color: 0x4a2412, roughness: 0.08, ior: 1.36, transparent: true }));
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
    // Pose fija (no al azar): tiene que coincidir con las imágenes de los granos del hero
    m.rotation.set(((i * 2.4 + 0.7) % 1) * TAU, ((i * 1.3 + 0.2) % 1) * TAU, ((i * 3.7 + 0.5) % 1) * TAU);
    root.add(m);
    return { m, fx, y, z, k: k * 0.17, ph: i * 1.7, spd: (0.25 + ((i * 0.37) % 1) * 0.25) * (i % 2 ? 1 : -1) };
  });

  await breathe();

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
    const { width, height, extra } = frame();
    if (!width || !height) return;
    renderer.setSize(width, height + extra, false);
    canvas.style.height = `${height + extra}px`;
    camera.aspect = width / height;
    camera.setViewOffset(width, height, 0, -extra, width, height + extra);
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
    bt: 0, // reloj propio de los granos: sigue el mismo vaivén que traían las imágenes
  };

  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const nx = (e.clientX / innerWidth) * 2 - 1;
    const ny = (e.clientY / innerHeight) * 2 - 1;
    s.tz = -nx * 0.05;
    s.tx = ny * 0.04;
    s.look = nx * 0.25;
  });
  hero.addEventListener('pointerleave', () => (s.tz = s.tx = s.look = 0));

  host.addEventListener('pointerdown', (e) => {
    s.dragging = true;
    s.lastX = e.clientX;
    s.vel = 0;
    host.setPointerCapture(e.pointerId);
  });
  host.addEventListener('pointermove', (e) => {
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
  host.addEventListener('pointermove', stir);
  host.addEventListener('pointerdown', stir);
  host.addEventListener('pointerup', release);
  host.addEventListener('pointercancel', release);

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
      // Nace justo por encima del borde superior del cuadro: se la ve caer desde arriba
      const x = coffee.position.x + Math.cos(a) * d;
      const z = Math.sin(a) * d;
      let y = 3.4;
      while (y < 14 && root.localToWorld(tmp.set(x, y, z)).project(camera).y < 1.06) y += 0.2;
      drop.position.set(x, y, z);
    }
    fall.vy = Math.max(-7, fall.vy - 9 * dt); // con tope: desde tan alto llegaría demasiado rápida
    drop.position.y += fall.vy * dt;
    // Aparece suave al cruzar el borde de arriba, sin corte
    const ndc = root.localToWorld(tmp.copy(drop.position)).project(camera).y;
    (drop.material as MeshPhysicalMaterial).opacity = Math.min(1, Math.max(0, (1.02 - ndc) / 0.12));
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
      // Donde la onda baja, el vaso es más angosto: el borde se recoge para no asomar por la pared
      const fit = 1 + Math.min(0, wave) * SLOPE * 1.5;
      cPos.setXYZ(i, px * fit, py * fit, wave);
    }
    cPos.needsUpdate = true;

    // Granos: flotan a su ritmo, giran lento y siguen un poco al cursor
    const halfH = Math.tan((camera.fov * Math.PI) / 360);
    if (!reduced) s.bt += dt;
    for (const bn of beans) {
      const halfW = halfH * (camera.position.z - bn.z) * camera.aspect;
      bn.m.position.set(bn.fx * halfW + s.look * bn.z * 0.06 * s.live, bn.y + Math.sin(s.bt * 0.9 + bn.ph) * 0.09, bn.z);
      bn.m.rotation.x += bn.spd * dt * s.live;
      bn.m.rotation.y += bn.spd * 0.6 * dt * s.live;
      bn.m.scale.setScalar(bn.k);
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
  // Los granos del hero son imágenes que ya flotan; se espera a que terminen de brotar
  const grains = [...host.querySelectorAll<HTMLElement>('[data-grano]')];
  const entering = [poster, ...grains].flatMap((el) => el?.getAnimations() ?? []).filter((a) => a instanceof CSSAnimation && a.animationName !== 'grano-flota');
  await Promise.all(entering.map((a) => a.finished.catch(() => {})));
  // Mismo punto del vaivén que las imágenes: todas arrancan juntas (el desfase va en su delay)
  const float = grains[0]?.getAnimations().find((a) => a instanceof CSSAnimation && a.animationName === 'grano-flota');
  if (float?.currentTime != null) s.bt = Number(float.currentTime) / 1000;
  tick(0, 0); // ya dibujado antes de mostrarse: sin parpadeo
  const fade = reduced ? 0 : 0.25;
  gsap.to(canvas, { opacity: 1, duration: fade, ease: 'none' });
  gsap.to([poster, ...grains], { autoAlpha: 0, duration: fade, delay: fade, ease: 'none' });
  if (!reduced) gsap.to(s, { live: 1, duration: 1.2, delay: fade, ease: 'power1.inOut' });

  // Con ?granos captura cada grano por separado para regenerar public/img/granos-vaso.webp y los
  // <span data-grano> de Hero.astro (si cambian los granos 3D, hay que regenerarlos)
  if (location.search.includes('granos')) {
    const others = [...root.children, ...scene.children].filter((o) => !beans.some((b) => b.m === o) && o !== root && o.type !== 'DirectionalLight');
    others.forEach((o) => (o.visible = false));
    s.bt = 0;
    const out = [];
    for (const [i, bn] of beans.entries()) {
      beans.forEach((b, j) => (b.m.visible = i === j));
      tick(0, 0);
      const p0 = bn.m.position.clone().project(camera);
      const p1 = bn.m.position.clone().setY(bn.m.position.y + 0.09).project(camera);
      out.push({ img: canvas.toDataURL('image/png'), z: bn.z, ph: bn.ph, amp: (p1.y - p0.y) / 2 });
    }
    (window as any).__granos = out;
  }
}
