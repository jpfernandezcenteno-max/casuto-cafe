// Cuerpo del vaso 3D: se arma como uno de verdad. Pared de papel con interior plastificado,
// labio enrollado con su empalme, base engrapada, y faja de cartón corrugado con grosor visible.
import {
  CanvasTexture,
  Color,
  DoubleSide,
  FrontSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  type BufferGeometry,
} from 'three';
import { LOGO_WORDMARK_VIEWBOX, logoWordmarkSvg } from './logo';

/* ---------- Medidas (proporción del vaso real de la foto) ---------- */
export const H = 3.45;
export const Y0 = -1.75;
export const Y_TOP = Y0 + H;
export const R_BOT = 0.76;
export const R_TOP = 1.1;
export const Y_COFFEE = Y_TOP - 0.3; // más abajo: el líquido se nivela y oscila sin tocar el borde
export const TAU = Math.PI * 2;
const SLEEVE_FROM = Y0 + H * 0.29;
const SLEEVE_TO = Y0 + H * 0.71;
const SEG = 160;
const WALL = 0.014; // grosor del papel
const GAP = 0.016; // aire entre vaso y faja
const BOARD = 0.034; // grosor del cartón corrugado
const FLUTES = 120; // canales del corrugado alrededor de la faja

export const radiusAt = (y: number) => R_BOT + (R_TOP - R_BOT) * ((y - Y0) / H);

/** Ningún vaso de papel es un cono perfecto: se ovala apenas al sujetarlo */
const warp = <T extends BufferGeometry>(geo: T): T => {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const a = Math.atan2(x, z);
    const k = 1 + 0.0035 * Math.sin(2 * a + 0.7) + 0.0018 * Math.sin(3 * a + y * 1.2);
    p.setXYZ(i, x * k, y, z * k);
  }
  return geo;
};
// phiStart = -π deja u = 0.5 mirando a la cámara (+z): ahí va el logo, y las costuras atrás
const lathe = (pts: [number, number][]) =>
  warp(
    new LatheGeometry(
      pts.map(([r, y]) => new Vector2(r, y)),
      SEG,
      -Math.PI,
      TAU,
    ),
  );
const wall = (offset: number, from: number, to: number, steps: number) =>
  Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const y = from + (to - from) * (i / steps);
    return [radiusAt(y) + offset, y];
  });

/* ---------- Texturas dibujadas en canvas ---------- */
const canvas2d = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
};
const rand = (a: number, b: number) => a + Math.random() * (b - a);

function speckle(g: CanvasRenderingContext2D, w: number, h: number, n: number, colors: string[], size: [number, number]) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[(Math.random() * colors.length) | 0];
    g.fillRect(rand(0, w), rand(0, h), rand(size[0], size[1]), rand(size[0], size[1]));
  }
}

/** Manchas suaves de tono: ningún papel es parejo */
function clouds(g: CanvasRenderingContext2D, w: number, h: number, n: number, colors: string[], size: [number, number]) {
  for (let i = 0; i < n; i++) {
    const x = rand(0, w);
    const y = rand(0, h);
    const r = rand(...size);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    const c = colors[i % colors.length];
    grd.addColorStop(0, c);
    grd.addColorStop(1, c.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = grd;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

/** Degradado horizontal: sombra que nace en `y` y se apaga a `size` px hacia `dir` */
function fade(g: CanvasRenderingContext2D, w: number, y: number, dir: 1 | -1, size: number, rgb: string, a: number) {
  const grd = g.createLinearGradient(0, y, 0, y + dir * size);
  grd.addColorStop(0, `rgba(${rgb},${a})`);
  grd.addColorStop(0.35, `rgba(${rgb},${a * 0.42})`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd;
  g.fillRect(0, Math.min(y, y + dir * size), w, size);
}

async function loadWordmark(color: string) {
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(logoWordmarkSvg(color));
  await img.decode();
  const [, , w, h] = LOGO_WORDMARK_VIEWBOX.split(' ').map(Number);
  return { img, ratio: w / h };
}

/** Papel por fuera. y del canvas: 0 = borde superior del vaso */
function outerTexture() {
  const W = 1024;
  const Hh = 1024;
  const [c, g] = canvas2d(W, Hh);
  g.fillStyle = '#fbfaf7';
  g.fillRect(0, 0, W, Hh);
  clouds(g, W, Hh, 50, ['rgba(214,202,186,0.10)', 'rgba(255,255,255,0.16)'], [50, 190]);
  speckle(g, W, Hh, 5000, ['rgba(130,110,90,0.035)', 'rgba(255,255,255,0.3)'], [1, 2]);

  const yOf = (y: number) => ((Y_TOP - y) / H) * Hh;
  fade(g, W, yOf(SLEEVE_TO), -1, 46, '74,50,30', 0.34); // la faja ensombrece y tiñe el papel
  fade(g, W, yOf(SLEEVE_FROM), 1, 60, '74,50,30', 0.42);
  fade(g, W, yOf(Y_TOP - 0.03), 1, 34, '70,55,42', 0.28); // bajo el labio
  fade(g, W, yOf(Y0), -1, 90, '80,66,54', 0.2);

  // Base: canal del engrapado y estrías del rodillo que la prensa
  const crimp = yOf(Y0 + 0.17);
  g.fillStyle = 'rgba(96,78,62,0.22)';
  g.fillRect(0, crimp, W, 2);
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.fillRect(0, crimp + 2, W, 2);
  g.fillStyle = 'rgba(110,92,74,0.05)';
  for (let x = 0; x < W; x += 5) g.fillRect(x, crimp + 5, 2, Hh);

  // Costura vertical: el canto del papel montado sobre sí mismo
  g.fillStyle = 'rgba(105,88,72,0.35)';
  g.fillRect(18, 0, 2, Hh);
  g.fillStyle = 'rgba(105,88,72,0.07)';
  g.fillRect(20, 0, 9, Hh);
  return c;
}

/** Interior plastificado: más oscuro hacia abajo, teñido por el café, con la marca que deja al mecerse */
function innerTexture() {
  const W = 1024;
  const Hh = 512; // cubre solo los 0.75 de arriba
  const [c, g] = canvas2d(W, Hh);
  g.fillStyle = '#fbf9f5';
  g.fillRect(0, 0, W, Hh);
  const yOf = (y: number) => ((Y_TOP - y) / 0.75) * Hh;
  const level = yOf(Y_COFFEE);
  g.fillStyle = 'rgba(120,72,38,0.3)';
  g.fillRect(0, level + 60, W, Hh);
  fade(g, W, level + 60, -1, 230, '120,72,38', 0.3); // rebote cálido del café en la pared
  fade(g, W, 0, 1, 40, '80,62,46', 0.12);
  // Película de café: borde irregular por encima del nivel
  for (const [lift, a] of [
    [34, 0.1],
    [20, 0.14],
  ]) {
    const p1 = rand(0, TAU);
    const p2 = rand(0, TAU);
    const edge = new Path2D();
    for (let x = 0; x <= W; x += 4) {
      const t = (x / W) * TAU;
      edge.lineTo(x, level - lift - 9 * Math.sin(2 * t + p1) - 5 * Math.sin(5 * t + p2) - 2 * Math.sin(17 * t));
    }
    const film = new Path2D(edge);
    film.lineTo(W, Hh);
    film.lineTo(0, Hh);
    g.fillStyle = `rgba(126,74,36,${a})`;
    g.fill(film);
    g.strokeStyle = `rgba(104,58,26,${a * 1.5})`;
    g.lineWidth = 1.5;
    g.stroke(edge);
  }
  // Costura por dentro
  g.fillStyle = 'rgba(110,90,70,0.16)';
  g.fillRect(W - 16, 0, 2, Hh);
  return c;
}

/** Faja de cartón kraft con el logotipo impreso */
async function sleeveTexture() {
  const W = 2048;
  const Hh = 480;
  const [c, g] = canvas2d(W, Hh);
  g.fillStyle = '#b98f66';
  g.fillRect(0, 0, W, Hh);
  clouds(g, W, Hh, 70, ['rgba(216,174,126,0.10)', 'rgba(132,90,52,0.09)'], [40, 170]);

  // Canales del corrugado: se adivinan bajo la cara lisa
  for (let i = 0; i < FLUTES; i++) {
    const x = (i / FLUTES) * W;
    const w = W / FLUTES;
    const grd = g.createLinearGradient(x, 0, x + w, 0);
    grd.addColorStop(0, 'rgba(92,60,32,0.10)');
    grd.addColorStop(0.5, 'rgba(236,200,154,0.08)');
    grd.addColorStop(1, 'rgba(92,60,32,0.10)');
    g.fillStyle = grd;
    g.fillRect(x, 0, w + 0.5, Hh);
  }
  // Fibras: trazos cortos, casi todos a lo largo
  for (let i = 0; i < 5200; i++) {
    const x = rand(0, W);
    const y = rand(0, Hh);
    const a = rand(-0.6, 0.6);
    const l = rand(3, 15);
    g.lineWidth = rand(0.5, 1.2);
    g.strokeStyle = Math.random() > 0.5 ? 'rgba(236,204,162,0.24)' : 'rgba(98,62,34,0.2)';
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 + rand(-2, 2), x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  speckle(g, W, Hh, 2200, ['rgba(66,42,22,0.34)', 'rgba(244,218,182,0.3)'], [0.8, 2]);

  // Logotipo impreso en tinta casi negra
  const { img, ratio } = await loadWordmark('#2a211b');
  const lh = Hh * 0.46;
  const lw = lh * ratio;
  g.globalAlpha = 0.9;
  g.drawImage(img, W / 2 - lw / 2, Hh / 2 - lh / 2, lw, lh);
  g.globalAlpha = 1;
  // La fibra absorbe parte de la tinta: imperfecciones encima
  speckle(g, W, Hh, 3200, ['rgba(181,136,91,0.3)'], [0.7, 1.8]);

  // Solapa pegada (queda atrás)
  g.fillStyle = 'rgba(70,44,22,0.45)';
  g.fillRect(70, 0, 2.5, Hh);
  g.fillStyle = 'rgba(70,44,22,0.12)';
  g.fillRect(72, 0, 12, Hh);

  // El corte deja los bordes un poco aplastados y oscuros
  fade(g, W, 0, 1, 16, '84,54,28', 0.4);
  fade(g, W, Hh, -1, 16, '84,54,28', 0.4);
  return c;
}

/** Canto del cartón: dos caras lisas y la onda en medio, con sus huecos oscuros */
function edgeTexture() {
  const [c, g] = canvas2d(128, 64);
  g.fillStyle = '#4d311a';
  g.fillRect(0, 0, 128, 64);
  g.strokeStyle = '#b98c60';
  g.lineWidth = 11;
  g.beginPath();
  for (let x = -4; x <= 132; x += 2) g.lineTo(x, 32 + 17 * Math.sin((x / 128) * TAU * 2));
  g.stroke();
  g.fillStyle = '#c69a6c';
  g.fillRect(0, 0, 128, 13);
  g.fillRect(0, 51, 128, 13);
  speckle(g, 128, 64, 260, ['rgba(60,36,16,0.3)', 'rgba(240,212,174,0.3)'], [1, 2]);
  return c;
}

/** Relieve del papel: ruido fino en dos escalas */
function paperBump() {
  const S = 512;
  const [c, g] = canvas2d(S, S);
  const [s, t] = canvas2d(128, 128);
  const noise = (ctx: CanvasRenderingContext2D, n: number, amp: number) => {
    const d = ctx.createImageData(n, n);
    for (let i = 0; i < d.data.length; i += 4) {
      d.data[i] = d.data[i + 1] = d.data[i + 2] = 128 + rand(-amp, amp);
      d.data[i + 3] = 255;
    }
    ctx.putImageData(d, 0, 0);
  };
  noise(g, S, 34);
  noise(t, 128, 70);
  g.globalAlpha = 0.5;
  g.drawImage(s, 0, 0, S, S);
  return c;
}

/** Relieve de la faja: canales verticales, fibra y la solapa */
function sleeveBump() {
  const W = 2048;
  const Hh = 256;
  const [c, g] = canvas2d(W, Hh);
  const d = g.createImageData(W, Hh);
  const row = Array.from({ length: W }, (_, x) => 128 + 26 * Math.cos((x / W) * TAU * FLUTES) + (x < 70 ? 40 : 0));
  for (let y = 0; y < Hh; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = row[x] + rand(-13, 13);
      d.data[i + 3] = 255;
    }
  }
  g.putImageData(d, 0, 0);
  return c;
}

/* ---------- Luz de estudio ---------- */
/** Lo que el vaso refleja: ventana grande a la izquierda, techo suave, tira de contorno y mesa crema */
export function studio() {
  const scene = new Scene();
  const glow = (hex: string, k: number) => new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(k), side: DoubleSide });
  const room = new Mesh(new SphereGeometry(20, 24, 16), glow('#c4c2bf', 0.6));
  room.material.side = DoubleSide;
  scene.add(room);
  const panel = (w: number, h: number, at: [number, number, number], hex: string, k: number) => {
    const m = new Mesh(new PlaneGeometry(w, h), glow(hex, k));
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  panel(9, 13, [-11, 4, 5], '#fff8f0', 6); // ventana
  panel(12, 9, [-2, 14, 2], '#ffffff', 2.2); // techo
  panel(2.6, 14, [11, 3, -7], '#f2f6ff', 5.5); // tira de contorno
  panel(7, 8, [10, 1, 9], '#eef2f8', 1); // relleno
  panel(5, 14, [4, 1, 15], '#5d564f', 0.5); // bandera oscura: da volumen al frente
  panel(30, 30, [0, -12, 0], '#fff5ea', 1.1); // la mesa devuelve luz cálida
  return scene;
}

/* ---------- Armado ---------- */
export async function buildCup(maxAniso: number, breathe: () => Promise<void>) {
  const tex = (c: HTMLCanvasElement, color = true) => {
    const t = new CanvasTexture(c);
    if (color) t.colorSpace = SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  };
  const cup = new Group();
  const add = (geo: BufferGeometry, mat: MeshStandardMaterial) => {
    const m = new Mesh(geo, mat);
    mat.shadowSide = FrontSide;
    m.castShadow = m.receiveShadow = true;
    cup.add(m);
    return m;
  };

  const grain = tex(paperBump(), false);
  grain.wrapS = grain.wrapT = RepeatWrapping;
  grain.repeat.set(5, 4);

  // Pared exterior, con el canal del engrapado marcado cerca de la base.
  // v de la textura va por índice de punto: los pasos son parejos para que calce
  const steps = 120;
  const outer = wall(0, Y0, Y_TOP, steps).map(([r, y], i): [number, number] => {
    const groove = 0.007 * Math.exp(-(((y - (Y0 + 0.17)) / 0.018) ** 2));
    return [i === 0 ? r - 0.014 : r - groove, y];
  });
  add(
    lathe(outer),
    new MeshPhysicalMaterial({ map: tex(outerTexture()), roughness: 0.62, bumpMap: grain, bumpScale: 0.35, sheen: 0.25, sheenRoughness: 0.8, sheenColor: new Color('#fff6ea') }),
  );
  // Aro de apoyo y fondo hundido
  add(
    lathe([
      [0, Y0 + 0.15],
      [R_BOT - 0.05, Y0 + 0.15],
      [R_BOT - 0.05, Y0 + 0.004],
      [R_BOT - 0.014, Y0],
    ]),
    new MeshStandardMaterial({ color: 0xe9e4dc, roughness: 0.8, side: DoubleSide }),
  );
  await breathe();

  // Interior: de arriba hacia abajo para que las caras miren hacia adentro
  const inner = lathe(wall(-WALL, Y_TOP, Y_TOP - 0.75, 24));
  const uv = inner.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  add(inner, new MeshPhysicalMaterial({ map: tex(innerTexture()), roughness: 0.36, bumpMap: grain, bumpScale: 0.12 }));

  // Labio enrollado: más alto que ancho, al ras por dentro, con el salto del empalme atrás
  const lip = lathe(
    Array.from({ length: 21 }, (_, i): [number, number] => {
      const a = Math.PI + (i / 20) * TAU; // arranca por dentro
      return [R_TOP - WALL + 0.033 + Math.cos(a) * 0.033, Y_TOP + Math.sin(a) * 0.04];
    }),
  );
  const lp = lip.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const a = Math.atan2(lp.getX(i), lp.getZ(i));
    const d = Math.PI - Math.abs(a); // 0 en la costura
    const k = 0.1 * Math.exp(-((d / 0.05) ** 2));
    lp.setY(i, Y_TOP + (lp.getY(i) - Y_TOP) * (1 + k * 2));
  }
  add(lip, new MeshPhysicalMaterial({ color: 0xfbf9f5, roughness: 0.5, bumpMap: grain, bumpScale: 0.15 }));
  await breathe();

  // Faja: cara exterior, interior y los dos cantos corrugados
  const kraftMap = tex(await sleeveTexture());
  await breathe();
  const r0 = GAP;
  const r1 = GAP + BOARD;
  add(lathe(wall(r1, SLEEVE_FROM, SLEEVE_TO, 24)), new MeshStandardMaterial({ map: kraftMap, roughness: 0.88, bumpMap: tex(sleeveBump(), false), bumpScale: 0.45 }));
  add(lathe(wall(r0, SLEEVE_TO, SLEEVE_FROM, 4)), new MeshStandardMaterial({ color: 0x8d6540, roughness: 0.95 }));
  const edge = tex(edgeTexture());
  edge.wrapS = RepeatWrapping;
  edge.repeat.set(FLUTES / 2, 1);
  const edgeMat = new MeshStandardMaterial({ map: edge, roughness: 0.95 });
  add(
    lathe([
      [radiusAt(SLEEVE_TO) + r1, SLEEVE_TO],
      [radiusAt(SLEEVE_TO) + r0, SLEEVE_TO],
    ]),
    edgeMat,
  );
  add(
    lathe([
      [radiusAt(SLEEVE_FROM) + r0, SLEEVE_FROM],
      [radiusAt(SLEEVE_FROM) + r1, SLEEVE_FROM],
    ]),
    edgeMat,
  );
  return cup;
}
