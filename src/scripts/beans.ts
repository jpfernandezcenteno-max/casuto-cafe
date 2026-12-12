// Granos de café: la forma 3D (la usa también el vaso) y la lluvia de bienvenida.
import {
  AmbientLight,
  DirectionalLight,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  OrthographicCamera,
  Quaternion,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { gsap } from 'gsap';

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Grano de café: elipsoide con cara plana y surco en S */
export function beanGeometry(w = 40, h = 28) {
  const geo = new SphereGeometry(1, w, h);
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

/**
 * Lluvia de granos al abrir la carta: caen, rebotan en el borde de abajo y se van.
 * No bloquea nada (se puede tocar y bajar a través de ella) y se elimina sola al terminar.
 */
export async function beanRain() {
  const W = innerWidth;
  const H = innerHeight;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(W, H);
  const canvas = renderer.domElement;
  canvas.dataset.beanRain = '';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'pointer-events-none fixed inset-0 z-[60]';
  document.body.append(canvas);

  // 1 unidad = 1 px, con el origen abajo a la izquierda
  const scene = new Scene();
  const camera = new OrthographicCamera(0, W, H, 0, -200, 200);
  const key = new DirectionalLight(0xfff4e8, 3.4);
  key.position.set(-3, 5, 5);
  const fill = new DirectionalLight(0xdfe8f2, 1);
  fill.position.set(5, 1, 3);
  scene.add(key, fill, new AmbientLight(0xffffff, 1.1));

  const n = Math.round(gsap.utils.clamp(38, 90, W / 15));
  const geo = beanGeometry(32, 22);
  const mat = new MeshStandardMaterial({ color: 0x5a3119, roughness: 0.42 });
  const mesh = new InstancedMesh(geo, mat, n);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const G = H * 2.1; // la caída dura lo mismo en celular y en computadora
  const unit = gsap.utils.clamp(11, 17, W / 70);
  const beans = Array.from({ length: n }, (_, i) => {
    const near = Math.random() ** 1.6; // pocos grandes adelante, muchos pequeños atrás
    const r = unit * (0.75 + near * 1.1);
    return {
      r,
      // Repartidos a lo ancho para que no queden huecos ni montones
      x: ((i * 0.618) % 1) * W + rand(-20, 20),
      y: H + r * 2,
      z: near * 100,
      vx: rand(-0.03, 0.03) * W,
      vy: -H * (0.15 + near * 0.35),
      wait: rand(0, 1.3),
      bounces: Math.random() < 0.35 ? 2 : 1,
      q: new Quaternion().setFromAxisAngle(new Vector3().randomDirection(), rand(0, 6)),
      axis: new Vector3().randomDirection(),
      spin: rand(2, 7),
    };
  });

  const m4 = new Matrix4();
  const pos = new Vector3();
  const size = new Vector3();
  const dq = new Quaternion();

  const tick = (_t: number, deltaMs: number) => {
    const dt = Math.min(deltaMs / 1000, 0.034);
    let alive = 0;
    beans.forEach((b, i) => {
      if (b.wait > 0) b.wait -= dt;
      else if (b.y > -b.r * 2) {
        b.vy -= G * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        const floor = b.r * 0.6;
        if (b.y < floor && b.vy < 0 && b.bounces > 0) {
          b.bounces--;
          b.y = floor;
          b.vy *= -rand(0.28, 0.45);
          b.vx += rand(-0.12, 0.12) * W * 0.6;
          b.axis.randomDirection();
          b.spin = rand(5, 11);
        }
        b.q.premultiply(dq.setFromAxisAngle(b.axis, b.spin * dt));
      }
      if (b.y > -b.r * 2) alive++;
      mesh.setMatrixAt(i, m4.compose(pos.set(b.x, b.y, b.z), b.q, size.setScalar(b.r)));
    });
    mesh.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
    if (!alive) end();
  };
  const end = () => {
    gsap.ticker.remove(tick);
    canvas.remove();
    mesh.dispose();
    geo.dispose();
    mat.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
  await renderer.compileAsync(scene, camera);
  gsap.ticker.add(tick);
}
