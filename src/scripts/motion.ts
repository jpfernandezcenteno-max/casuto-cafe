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
  nudgeToggles();
}

/* Una sola vez: los interruptores de los primeros cafés se asoman para invitar a tocarlos */
function nudgeToggles() {
  const segs = gsap.utils.toArray<HTMLElement>('article[data-product] .seg').slice(0, 6);
  if (!segs.length) return;
  ScrollTrigger.batch(segs, {
    start: 'top 80%',
    once: true,
    onEnter: (batch) =>
      (batch as HTMLElement[]).forEach((seg, i) =>
        gsap.delayedCall(1.3 + i * 0.12, () => {
          // Si ya eligieron otra opción, no hace falta invitar
          if (seg.querySelector<HTMLInputElement>('input')?.checked) seg.classList.add('nudge');
        }),
      ),
  });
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

  gsap
    .timeline({ defaults: { ease: 'expo.out' }, delay: 0.1 })
    // Titular sube desde su máscara con un leve desenfoque de movimiento
    .from(lines, { yPercent: 105, filter: 'blur(8px)', duration: 1.4, stagger: 0.12, clearProps: 'filter' })
    // Cuadro del vaso: sube y se revela como un obturador
    .from('[data-hero-card]', { y: 60, autoAlpha: 0, duration: 1.3 }, 0.15)
    .from(
      ['[data-hero-kicker]', '[data-hero-copy]', '[data-hero-cta]', '[data-hero-foot]'],
      { y: 16, autoAlpha: 0, duration: 1, stagger: 0.08 },
      0.7,
    );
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

/* Entradas al hacer scroll: todo aparece a medida que se baja (en lotes, una sola vez) */
function reveals() {
  // Tarjetas: el marco sube, la foto se descubre desde abajo y luego texto y acciones
  const cards = gsap.utils.toArray<HTMLElement>('article[data-product]');
  gsap.set(cards, { y: 48, autoAlpha: 0 });
  gsap.set('[data-card-media]', { clipPath: 'inset(100% 0% 0% 0%)' });
  gsap.set('[data-card-media] > *', { scale: 1.25 });
  gsap.set('[data-card-info], [data-card-actions]', { y: 14, autoAlpha: 0 });
  ScrollTrigger.batch(cards, {
    start: 'top 92%',
    once: true,
    onEnter: (batch) => {
      // Si se saltó con las pestañas, las que quedaron arriba se muestran sin esperar
      const above = batch.filter((c) => c.getBoundingClientRect().bottom < 0);
      gsap.set(above, { y: 0, autoAlpha: 1, clearProps: 'transform' });
      above.forEach((c) => gsap.set(c.querySelectorAll('[data-card-media], [data-card-media] > *, [data-card-info], [data-card-actions]'), { clearProps: 'all' }));
      batch.filter((c) => !above.includes(c)).forEach((card, i) => {
        gsap
          .timeline({ delay: i * 0.08, defaults: { ease: 'expo.out' } })
          .to(card, { y: 0, autoAlpha: 1, duration: 1, clearProps: 'transform' })
          .to(card.querySelector('[data-card-media]'), { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.1, ease: 'expo.inOut', clearProps: 'clipPath' }, 0.05)
          .to(card.querySelector('[data-card-media] > *'), { scale: 1, duration: 1.6, clearProps: 'scale,transform' }, 0.05)
          .to(card.querySelectorAll('[data-card-info], [data-card-actions]'), { y: 0, autoAlpha: 1, duration: 0.8, stagger: 0.08, clearProps: 'transform' }, 0.45);
      });
    },
  });

  // Pasos de "Cómo pedir"
  gsap.set('[data-step]', { y: 48, autoAlpha: 0 });
  ScrollTrigger.batch('[data-step]', {
    start: 'top 92%',
    once: true,
    onEnter: (batch) => gsap.to(batch, { y: 0, autoAlpha: 1, duration: 1.1, ease: 'expo.out', stagger: 0.12, clearProps: 'transform' }),
  });

  // Elementos sueltos marcados con data-reveal="up|fade|line|band|spin"
  const from: Record<string, gsap.TweenVars> = {
    up: { y: 28, autoAlpha: 0, filter: 'blur(6px)' },
    fade: { autoAlpha: 0 },
    line: { scaleX: 0 },
    band: { clipPath: 'inset(50% 0% 50% 0%)' },
    spin: { rotate: -90, scale: 0.6, autoAlpha: 0 },
  };
  const to: Record<string, gsap.TweenVars> = {
    up: { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1, clearProps: 'filter,transform' },
    fade: { autoAlpha: 1, duration: 1.2, ease: 'power2.out' },
    line: { scaleX: 1, duration: 1.4, ease: 'expo.inOut' },
    band: { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.2, ease: 'expo.inOut', clearProps: 'clipPath' },
    spin: { rotate: 0, scale: 1, autoAlpha: 1, duration: 1.4, ease: 'back.out(1.6)' },
  };
  const els = gsap.utils.toArray<HTMLElement>('[data-reveal]');
  els.forEach((el) => gsap.set(el, from[el.dataset.reveal || 'up']));
  ScrollTrigger.batch(els, {
    start: 'top 92%',
    once: true,
    onEnter: (batch) =>
      (batch as HTMLElement[]).forEach((el, i) =>
        gsap.to(el, { ease: 'expo.out', delay: i * 0.08, ...to[el.dataset.reveal || 'up'] }),
      ),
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
