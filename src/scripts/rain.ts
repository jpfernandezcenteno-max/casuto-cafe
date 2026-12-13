// Lluvia de granos de bienvenida: empieza con pocos granos y se va llenando; mientras caen,
// el contenido va apareciendo (clase `entrar` en <html>, ver "Entrada" en global.css).
// Se dibuja en un worker: aunque la página esté ocupada arrancando, la caída no se traba.
// No depende de ninguna librería para poder empezar apenas se abre la carta.

/** Cuándo empieza a entrar el contenido, en ms desde el primer grano */
const ENTER_AT = 350;

type Params = { W: number; H: number; dpr: number };

/** Autocontenida: se envía como texto al worker, no puede usar nada de afuera */
function draw(canvas: HTMLCanvasElement | OffscreenCanvas, sheet: CanvasImageSource, { W, H, dpr }: Params, say: (phase: 'cae' | 'fin') => void) {
  const COLS = 24;
  const ROWS = 4;
  const CELL = (sheet as ImageBitmap).width / COLS;
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  g.scale(dpr, dpr);

  const n = Math.round(Math.min(730, Math.max(390, W * 0.5)));
  const G = H * 1.5; // la caída dura lo mismo en celular y en computadora
  const unit = Math.min(17, Math.max(12, W / 75));
  // El final de la lluvia no es una línea: cada zona del ancho termina a su tiempo
  const p1 = rand(0, 6.3);
  const p2 = rand(0, 6.3);
  const endAt = (x: number) => 1.6 + 0.4 * Math.sin((x / W) * 8.2 + p1) + 0.25 * Math.sin((x / W) * 19.5 + p2);
  const beans = Array.from({ length: n }, (_, i) => {
    // Repartidos a lo ancho para que no queden huecos ni montones
    const x = ((i * 0.618) % 1) * W + rand(-20, 20);
    const near = Math.random() ** 1.7; // pocos grandes adelante, muchos pequeños atrás
    const r = unit * (0.7 + near * 1.15);
    return {
      r,
      near,
      x,
      y: -r * 2,
      vx: rand(-0.03, 0.03) * W,
      vy: H * (0.12 + near * 0.35),
      // De menos a más: cada vez salen más granos hasta el final
      // y unos pocos rezagados que caen después
      wait: Math.random() ** 0.45 * endAt(x) + (Math.random() < 0.07 ? rand(0.2, 0.9) : 0),
      row: i % ROWS,
      turn: rand(0, COLS),
      spin: rand(9, 26) * (Math.random() < 0.5 ? -1 : 1), // cuadros por segundo
      tilt: rand(-0.5, 0.5),
      roll: rand(-1.2, 1.2),
    };
  }).sort((a, b) => a.near - b.near);

  let last = 0;
  const frame = (now: number) => {
    if (!last) say('cae');
    const dt = last ? Math.min((now - last) / 1000, 0.034) : 0;
    last = now;
    let alive = 0;
    g.clearRect(0, 0, W, H);
    for (const b of beans) {
      if (b.y > H + b.r * 2) continue;
      alive++;
      if ((b.wait -= dt) > 0) continue;
      b.vy += G * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.turn = (b.turn + b.spin * dt + COLS) % COLS;
      b.tilt += b.roll * dt;
      const s = b.r * 1.8;
      const c = Math.cos(b.tilt) * dpr;
      const d = Math.sin(b.tilt) * dpr;
      g.setTransform(c, d, -d, c, b.x * dpr, b.y * dpr);
      g.drawImage(sheet, (b.turn | 0) * CELL, b.row * CELL, CELL, CELL, -s / 2, -s / 2, s, s);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (alive) requestAnimationFrame(frame);
    else say('fin');
  };
  requestAnimationFrame(frame);
}

const html = document.documentElement;
const enter = () => html.classList.add('entrar');
const finish = () => {
  enter();
  html.dataset.lluvia = 'fin';
  dispatchEvent(new Event('casuto:lluvia-fin'));
};

export async function startRain() {
  if (!html.classList.contains('lluvia')) return;
  let canvas = document.createElement('canvas');
  try {
    const img = new Image();
    img.src = '/img/granos.webp';
    await img.decode();
    const sheet = await createImageBitmap(img);

    const p: Params = { W: innerWidth, H: innerHeight, dpr: Math.min(devicePixelRatio, 2) };
    const mount = () => {
      canvas.remove();
      canvas = document.createElement('canvas');
      canvas.width = p.W * p.dpr;
      canvas.height = p.H * p.dpr;
      canvas.dataset.beanRain = '';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.className = 'pointer-events-none fixed inset-0 z-[60] size-full';
      document.body.append(canvas);
    };
    mount();

    let falling = false;
    const on = (phase: string) => {
      falling = true;
      // El contenido entra cuando ya pasó lo más tupido, contando desde el primer grano en pantalla
      if (phase === 'cae') return void setTimeout(enter, ENTER_AT);
      canvas.remove();
      finish();
    };
    // El worker solo en Chrome, Edge y similares; Safari y Firefox dibujan en la página, más confiable
    if ('userAgentData' in navigator && 'transferControlToOffscreen' in canvas) {
      const code = `onmessage=({data:[c,s,p]})=>(${draw})(c,s,p,(f)=>postMessage(f))`;
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      const worker = new Worker(url);
      worker.onmessage = (e) => {
        on(e.data);
        if (e.data === 'fin') worker.terminate();
      };
      // Si el worker no arranca, se dibuja en la página: la lluvia sale siempre
      const plan = () => {
        if (falling) return;
        worker.terminate();
        mount();
        draw(canvas, sheet, p, on);
      };
      worker.onerror = plan;
      setTimeout(plan, 1500);
      const off = canvas.transferControlToOffscreen();
      worker.postMessage([off, sheet, p], [off]);
    } else {
      draw(canvas, sheet, p, on);
    }
  } catch {
    canvas.remove();
    return finish();
  }

  // Si la persona quiere avanzar, el contenido entra de inmediato
  for (const ev of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(ev, enter, { once: true, passive: true });
}
