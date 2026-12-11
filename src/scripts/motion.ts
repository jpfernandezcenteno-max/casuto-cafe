import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);

export function initMotion(reduced: boolean) {
  initHeader();
  initTabs(reduced);
  if (reduced) return;

  intro();
  heroScroll();
  marquee();
  document.fonts.ready.then(splitTitles);
  reveals();
}

/* Header con fondo al hacer scroll */
function initHeader() {
  const header = document.querySelector<HTMLElement>('[data-header]')!;
  // Comparación directa con el scroll: se mantiene activo también al final de la página
  const update = () => header.toggleAttribute('data-scrolled', scrollY > 60);
  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: update });
  update();
}

/* Intro con "motion blur" como el GIF de referencia */
function intro() {
  const lines = gsap.utils.toArray<HTMLElement>('[data-hero-line]');
  gsap.set('[data-intro]', { visibility: 'visible' });

  const tl = gsap
    .timeline({ defaults: { ease: 'expo.out' }, delay: 0.1 })
    // Titular sube desde su máscara con un leve desenfoque de movimiento
    .from(lines, { yPercent: 105, filter: 'blur(8px)', duration: 1.4, stagger: 0.12, clearProps: 'filter' })
    // Cuadro del vaso: sube y se revela como un obturador
    .from('[data-hero-card]', { y: 60, autoAlpha: 0, duration: 1.3 }, 0.15)
    .from('[data-hero-card]', { clipPath: 'inset(100% 0% 0% 0%)', duration: 1.3, ease: 'expo.inOut', clearProps: 'clipPath' }, 0.15)
    .from(
      ['[data-hero-kicker]', '[data-hero-copy]', '[data-hero-cta]', '[data-hero-foot]'],
      { y: 16, autoAlpha: 0, duration: 1, stagger: 0.08 },
      0.7,
    );

  // Flecha que se dibuja sola (el vaso 3D tiene su propia entrada)
  const arrow = gsap.utils.toArray<SVGPathElement>('[data-hero-arrow] path');
  arrow.forEach((p) => {
    const len = p.getTotalLength();
    gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
  });
  tl.to(arrow, { strokeDashoffset: 0, duration: 0.7, stagger: 0.45, ease: 'power2.inOut' }, 1.4);
}

/* Parallax suave del hero al bajar */
function heroScroll() {
  gsap
    .timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: '[data-hero]', start: 'top top', end: 'bottom top', scrub: 0.6 },
    })
    .to('[data-hero] h1', { yPercent: -15 }, 0)
    .to('[data-hero-card]', { yPercent: -8 }, 0);
}

/* Marquee infinito que acelera según la velocidad del scroll */
function marquee() {
  const el = document.querySelector('[data-marquee]');
  if (!el) return;
  const loop = gsap.to(el, { xPercent: -50, duration: 28, ease: 'none', repeat: -1 });
  ScrollTrigger.create({
    onUpdate(self) {
      const v = gsap.utils.clamp(-6, 6, self.getVelocity() / 300);
      gsap.to(loop, { timeScale: (self.direction || 1) * Math.max(1, Math.abs(v)), duration: 0.2, overwrite: true });
      gsap.to(loop, { timeScale: self.direction || 1, duration: 1.2, delay: 0.2, ease: 'power2.out' });
    },
  });
}

/* Títulos letra por letra */
function splitTitles() {
  gsap.utils.toArray<HTMLElement>('[data-split]').forEach((title) => {
    SplitText.create(title, {
      type: 'words,chars', // words: evita que una palabra se parta entre líneas
      aria: 'auto',
      onSplit: (self) =>
        gsap.from(self.chars, {
          yPercent: 40,
          filter: 'blur(6px)',
          autoAlpha: 0,
          stagger: 0.025,
          duration: 1,
          ease: 'expo.out',
          clearProps: 'filter',
          scrollTrigger: { trigger: title, start: 'top 88%', once: true },
        }),
    });
  });
}

/* Entrada de tarjetas y pasos en lotes (eficiente con muchas tarjetas) */
function reveals() {
  gsap.set('article[data-product], [data-step]', { y: 40, autoAlpha: 0 });
  ScrollTrigger.batch('article[data-product], [data-step]', {
    start: 'top 94%',
    once: true,
    onEnter: (batch) =>
      gsap.to(batch, { y: 0, autoAlpha: 1, duration: 1, ease: 'expo.out', stagger: 0.07, clearProps: 'transform' }),
  });

  gsap.from('[data-footer-word]', {
    yPercent: 35,
    ease: 'none',
    scrollTrigger: { trigger: '[data-footer-word]', start: 'top bottom', end: 'bottom bottom', scrub: true },
  });
}

/* Tabs de categorías con píldora animada + categoría activa según scroll */
function initTabs(reduced: boolean) {
  const bar = document.querySelector<HTMLElement>('[data-tabs]');
  const pill = document.querySelector<HTMLElement>('[data-tab-pill]');
  if (!bar || !pill) return;
  const tabs = [...bar.querySelectorAll<HTMLElement>('[data-tab]')];

  const activate = (id: string) => {
    const tab = tabs.find((t) => t.dataset.tab === id);
    if (!tab) return;
    tabs.forEach((t) => t.toggleAttribute('data-active', t === tab));
    gsap.to(pill, { x: tab.offsetLeft, width: tab.offsetWidth, duration: reduced ? 0 : 0.5, ease: 'expo.out' });
    bar.scrollTo({ left: tab.offsetLeft - 20, behavior: reduced ? 'auto' : 'smooth' });
  };

  gsap.utils.toArray<HTMLElement>('[data-category]').forEach((section) => {
    ScrollTrigger.create({
      trigger: section,
      start: 'top 45%',
      end: 'bottom 45%',
      onToggle: (self) => self.isActive && activate(section.dataset.category!),
    });
  });
  activate(tabs[0].dataset.tab!);
  // Recalcula la píldora si cambia el tamaño (fuentes cargadas, rotación del móvil)
  const refresh = () => activate(bar.querySelector<HTMLElement>('[data-active]')?.dataset.tab ?? tabs[0].dataset.tab!);
  document.fonts.ready.then(refresh);
  let t: number;
  addEventListener('resize', () => {
    clearTimeout(t);
    t = window.setTimeout(refresh, 150);
  });
}
