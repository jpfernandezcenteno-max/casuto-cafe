// Interruptores de opciones: el botón se estira como una gota de café hacia la opción
// tocada y, al llegar, se aplasta contra la pared HACIA ADENTRO (nunca sale de la pista).
// Cada opción suelta su detalle: vapor, nieve, gotas de leche, azúcar u hojitas de stevia.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { icon } from './icons';

gsap.registerPlugin(ScrollTrigger);

type Edges = { l: number; r: number; tl?: gsap.core.Timeline; touched?: boolean };
const state = new WeakMap<HTMLElement, Edges>();

const svg = (box: string, w: number, body: string) =>
  `<svg width="${w}" viewBox="${box}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const dot = (s: number, radius: string) => `<i style="display:block;width:${s}px;height:${s}px;border-radius:${radius};background:currentColor"></i>`;

type Fx = { html: string; from: gsap.TweenVars; to: gsap.TweenVars };
const steam: Fx = { html: svg('0 0 8 18', 7, '<path d="M4 17C0 12 8 7 4 1"/>'), from: { y: 14, scaleY: 0.5 }, to: { y: -20, scaleY: 1.1, ease: 'sine.out' } };
const snow: Fx = { html: icon('snow', 'size-2.5'), from: { y: -20, rotation: -60 }, to: { y: 18, rotation: 120, ease: 'sine.in' } };
const milk: Fx = { html: dot(5, '50% 50% 50% 50% / 62% 62% 40% 40%'), from: { y: -20, scaleY: 1.5 }, to: { y: 16, scaleY: 0.8, ease: 'power2.in' } };
const sugar: Fx = { html: dot(4, '1px'), from: { y: -20, rotation: 0 }, to: { y: 12, rotation: 200, ease: 'bounce.out' } };
const leaf: Fx = { html: svg('0 0 12 12', 10, '<path d="M2 10C1 5 5 2 11 1c0 6-3 10-9 9zM2 10l4-4"/>'), from: { y: -20, rotation: -70 }, to: { y: 18, rotation: 60, ease: 'sine.inOut' } };
const FX: Record<string, Fx> = { caliente: steam, frio: snow, normal: milk, deslactosada: milk, con: milk, azucar: sugar, stevia: leaf };

const inputsOf = (seg: HTMLElement) => [...seg.querySelectorAll<HTMLInputElement>('input')];
const edgesFor = (i: number, n: number) => ({ l: i / n, r: (n - 1 - i) / n });

function paint(thumb: HTMLElement, e: Edges) {
  // Tope duro: pase lo que pase con la animación, los bordes no salen de la pista
  thumb.style.setProperty('--l', String(Math.max(0, e.l)));
  thumb.style.setProperty('--r', String(Math.max(0, e.r)));
}

function slide(seg: HTMLElement, input: HTMLInputElement) {
  const inputs = inputsOf(seg);
  const thumb = seg.querySelector<HTMLElement>('.seg-thumb')!;
  const e = state.get(seg)!;
  const goal = edgesFor(inputs.indexOf(input), inputs.length);
  const right = goal.l > e.l;
  const lead = right ? { r: goal.r } : { l: goal.l }; // borde que llega primero
  const trail = right ? { l: goal.l } : { r: goal.r }; // borde que lo alcanza y se pasa hacia adentro
  e.touched = true;
  e.tl?.kill();
  gsap.killTweensOf(e);

  const update = () => paint(thumb, e);
  e.tl = gsap
    .timeline({ onUpdate: update, onComplete: () => (thumb.style.removeProperty('--l'), thumb.style.removeProperty('--r')) })
    .to(e, { ...lead, duration: 0.22, ease: 'power3.out' }, 0)
    .to(e, { ...trail, duration: 0.62, ease: 'back.out(1.6)' }, 0.1)
    .fromTo(thumb, { scaleY: 1 }, { scaleY: 0.72, duration: 0.14, ease: 'power2.out' }, 0)
    .to(thumb, { scaleY: 1, duration: 0.5, ease: 'elastic.out(1, 0.5)', clearProps: 'transform' }, 0.2);

  // La palabra elegida da un saltito
  gsap.fromTo(input.nextElementSibling, { y: 4, scale: 0.92 }, { y: 0, scale: 1, duration: 0.6, delay: 0.12, ease: 'elastic.out(1, 0.45)', clearProps: 'transform' });
  sprinkle(seg, input.value, goal.l, 1 / inputs.length);
}

/** Detalles que caen o suben dentro de la pista (recortados por .seg-fx) */
function sprinkle(seg: HTMLElement, value: string, left: number, width: number) {
  const fx = FX[value] ?? milk;
  seg.querySelector('.seg-fx')?.remove();
  const layer = document.createElement('span');
  layer.className = 'seg-fx';
  layer.setAttribute('aria-hidden', 'true');
  seg.querySelector('.seg-thumb')!.after(layer);
  const bits = [0.08, 0.24, 0.42, 0.6, 0.77, 0.9].map((x) => {
    const b = document.createElement('span');
    b.innerHTML = fx.html;
    b.style.left = `${(left + width * x) * 100}%`;
    layer.append(b);
    return b;
  });
  gsap
    .timeline({ delay: 0.16, onComplete: () => layer.remove() })
    .fromTo(bits, { ...fx.from, yPercent: -50, xPercent: -50 }, { ...fx.to, duration: 0.85, stagger: { each: 0.06, from: 'random' } }, 0)
    .fromTo(bits, { autoAlpha: 0 }, { autoAlpha: 0.75, duration: 0.2, stagger: 0.04 }, 0)
    .to(bits, { autoAlpha: 0, duration: 0.3, stagger: 0.04 }, 0.6);
}

/** Una sola vez: los primeros interruptores se estiran un poco para invitar a tocarlos */
function invite(segs: HTMLElement[]) {
  ScrollTrigger.batch(segs, {
    start: 'top 80%',
    once: true,
    onEnter: (batch) =>
      (batch as HTMLElement[]).forEach((seg, i) =>
        gsap.delayedCall(1.3 + i * 0.12, () => {
          const e = state.get(seg)!;
          if (e.touched || !inputsOf(seg)[0].checked) return;
          const thumb = seg.querySelector<HTMLElement>('.seg-thumb')!;
          const base = e.r;
          e.tl = gsap
            .timeline({ onUpdate: () => paint(thumb, e), onComplete: () => (thumb.style.removeProperty('--l'), thumb.style.removeProperty('--r')) })
            .to(e, { r: base - 0.06, duration: 0.35, ease: 'power2.out' })
            .to(e, { r: base, duration: 0.8, ease: 'elastic.out(1, 0.45)' });
        }),
      ),
  });
}

export function initToggles(reduced: boolean) {
  if (reduced) return; // sin animación: el CSS coloca el botón en la opción marcada
  const segs = gsap.utils.toArray<HTMLElement>('.seg');
  segs.forEach((seg) => {
    const inputs = inputsOf(seg);
    state.set(seg, edgesFor(Math.max(0, inputs.findIndex((i) => i.checked)), inputs.length));
    seg.addEventListener('change', (ev) => slide(seg, ev.target as HTMLInputElement));
  });
  invite(segs.slice(0, 6));
}
