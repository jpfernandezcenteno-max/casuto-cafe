import { gsap } from 'gsap';
import { cart } from './cart-store';
import { SITE, ZONES, money } from '../config';
import { logoMarkSvg } from './logo';
import { icon } from './icons';

const THUMB_MARK = logoMarkSvg('currentColor').replace('<svg ', '<svg class="h-6 w-auto" aria-hidden="true" ');

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function initCart(reduced: boolean) {
  const dialog = $<HTMLDialogElement>('[data-cart-dialog]');
  const panel = $('[data-cart-panel]');
  const backdrop = $('[data-cart-backdrop]');
  const list = $('[data-cart-list]');
  const empty = $('[data-cart-empty]');
  const form = $<HTMLFormElement>('[data-cart-form]');
  const bar = $('[data-cart-bar] button');
  const sendBtn = $<HTMLButtonElement>('[data-cart-send]');
  const errorEl = $('[data-cart-error]');
  const deliveryFields = $('[data-delivery-fields]');
  const cashField = $('[data-cash-field]');
  /** Productos cuya bolita todavía no llega al pedido: aún no se cuentan en pantalla */
  let flying: { price: number }[] = [];
  const isDesktop = () => matchMedia('(min-width: 768px)').matches;
  // Un pedido guardado de otra visita no puede traer algo que hoy está agotado o ya no existe
  cart.keepOnly(new Set($$('[data-product]:not([data-sold-out])').map((el) => el.dataset.product!)));

  /* ---------- Tarjetas de producto ---------- */
  /** Lee la selección actual de una tarjeta: precio = base + recargos de cada grupo */
  const readCard = (card: HTMLElement) => {
    // Opciones elegidas: radios marcados + opción activa de cada desplegable (en orden del DOM)
    const checked = [...card.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input[type=radio]:checked, select')].map(
      (el) => (el instanceof HTMLSelectElement ? el.selectedOptions[0] : el) as HTMLElement,
    );
    const price = checked.reduce((n, i) => n + Number(i.dataset.delta || 0), Number(card.dataset.price));
    const variant = checked.length ? checked.map((i) => i.dataset.label).join(' · ') : card.dataset.variant;
    const withImg = checked.find((i) => i.dataset.img);
    return { price, variant, img: withImg?.dataset.img, srcset: withImg?.dataset.srcset };
  };

  document.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    if (!input.matches('[data-product] input[type=radio], [data-product] select')) return;
    const card = input.closest<HTMLElement>('[data-product]')!;
    const sel = readCard(card);
    const priceEl = $('[data-price-label]', card);
    const label = money(sel.price);
    if (priceEl.textContent !== label) {
      priceEl.textContent = label;
      if (!reduced) gsap.fromTo(priceEl, { yPercent: 40, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.4, ease: 'power3.out' });
    }

    // Cambia la foto si la opción elegida tiene una propia
    const img = card.querySelector<HTMLImageElement>('[data-product-img]');
    if (!img) return;
    img.dataset.base ??= img.currentSrc || img.src;
    img.dataset.baseSet ??= img.srcset;
    const next = sel.img || img.dataset.base!;
    const nextSet = sel.srcset || img.dataset.baseSet!;
    if (img.srcset === nextSet && img.src === next) return;
    gsap.to(img, {
      autoAlpha: 0, scale: 1.08, duration: reduced ? 0 : 0.25,
      onComplete: () => {
        img.srcset = nextSet;
        img.src = next;
        gsap.to(img, { autoAlpha: 1, scale: 1, duration: reduced ? 0 : 0.5, ease: 'power3.out', clearProps: 'scale' });
      },
    });
  });

  document.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLButtonElement>('[data-add]');
    if (!btn) return;
    const card = btn.closest<HTMLElement>('[data-product]')!;
    const sel = readCard(card);
    const flight = { price: sel.price };
    if (!reduced) flying.push(flight);
    cart.add({
      id: card.dataset.product!,
      name: card.dataset.name!,
      variant: sel.variant,
      price: sel.price,
      img: card.dataset.img ?? '',
    });
    if (reduced) return;
    flyToCart(btn, () => {
      flying = flying.filter((f) => f !== flight);
      renderTotals();
    });
  });

  /* ---------- Render ---------- */
  const fee = () => {
    const data = new FormData(form);
    if (data.get('mode') !== 'delivery') return 0;
    return ZONES.find((z) => z.id === data.get('zone'))?.fee ?? 0;
  };

  const renderTotals = () => {
    const sub = cart.subtotal();
    const data = new FormData(form);
    const delivery = data.get('mode') === 'delivery';
    const landed = sub - flying.reduce((n, f) => n + f.price, 0);
    $$('[data-cart-count]').forEach((el) => (el.textContent = String(cart.count() - flying.length)));
    $$('[data-cart-subtotal]').forEach((el) => (el.textContent = money(landed)));
    $('[data-cart-fee]').textContent = !delivery ? 'Gratis' : data.get('zone') ? money(fee()) : 'Elige distrito';
    $('[data-cart-total]').textContent = money(sub + fee());
  };

  const render = () => {
    const lines = cart.lines;
    list.innerHTML = lines
      .map(
        (l) => `
      <li class="flex items-center gap-4 border border-linea bg-niebla/60 p-2.5" data-key="${esc(l.key)}">
        ${
          l.img
            ? `<img src="${esc(l.img)}" alt="" width="56" height="56" class="size-14 shrink-0 rounded-lg object-cover" />`
            : `<div class="grid size-14 shrink-0 place-items-center rounded-lg bg-crema text-azul">${THUMB_MARK}</div>`
        }
        <div class="min-w-0 flex-1">
          <p class="truncate font-semibold tracking-tight">${esc(l.name)}</p>
          ${l.variant ? `<p class="text-[13px] leading-snug text-azul/65">${esc(l.variant)}</p>` : ''}
          <p class="mt-0.5 font-display text-xs tabular-nums text-azul/65">${money(l.price)}</p>
        </div>
        <div class="flex items-center rounded-full border border-linea bg-crema overflow-hidden">
          <button type="button" data-qty="-1" class="grid size-9 place-items-center transition-colors hover:bg-niebla ${l.qty === 1 ? 'text-azul/60 hover:text-azul' : ''}" aria-label="${l.qty === 1 ? 'Quitar del pedido' : 'Quitar uno'}">${icon(l.qty === 1 ? 'trash' : 'minus', 'size-4')}</button>
          <span class="w-7 text-center font-display text-sm font-bold tabular-nums">${l.qty}</span>
          <button type="button" data-qty="1" class="grid size-9 place-items-center bg-azul text-crema transition-colors hover:bg-azul-deep" aria-label="Agregar uno">${icon('plus', 'size-4')}</button>
        </div>
      </li>`,
      )
      .join('');
    const has = lines.length > 0;
    empty.hidden = has;
    form.hidden = !has;
    sendBtn.disabled = !has;
    bar.toggleAttribute('data-visible', has);
    renderTotals();
  };

  cart.subscribe(render);

  list.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLButtonElement>('[data-qty]');
    if (!btn) return;
    cart.change(btn.closest<HTMLElement>('[data-key]')!.dataset.key!, Number(btn.dataset.qty));
  });

  form.addEventListener('change', () => {
    const data = new FormData(form);
    deliveryFields.hidden = data.get('mode') !== 'delivery';
    cashField.classList.toggle('hidden', data.get('payment') !== 'Efectivo');
    errorEl.textContent = '';
    renderTotals();
  });

  /* ---------- Abrir / cerrar ---------- */
  const open = () => {
    if (dialog.open) return;
    // Al abrir el pedido se muestra todo, aunque quede una bolita en camino
    flying = [];
    renderTotals();
    dialog.showModal();
    document.documentElement.style.overflow = 'hidden';
    const from = isDesktop() ? { xPercent: 100 } : { yPercent: 100 };
    gsap.timeline({ defaults: { ease: 'expo.out', duration: reduced ? 0 : 0.7 } })
      .to(backdrop, { opacity: 1, duration: reduced ? 0 : 0.4 }, 0)
      .fromTo(panel, from, { xPercent: 0, yPercent: 0 }, 0)
      .fromTo(list.children, { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.05, duration: reduced ? 0 : 0.5 }, 0.15);
  };
  const close = () => {
    if (!dialog.open) return;
    const to = isDesktop() ? { xPercent: 100 } : { yPercent: 100 };
    gsap.timeline({
      defaults: { ease: 'power3.in', duration: reduced ? 0 : 0.4 },
      onComplete: () => {
        dialog.close();
        document.documentElement.style.overflow = '';
      },
    })
      .to(panel, to, 0)
      .to(backdrop, { opacity: 0 }, 0);
  };

  $$('[data-cart-open]').forEach((b) => b.addEventListener('click', open));
  $$('[data-cart-close]').forEach((b) => b.addEventListener('click', close));
  backdrop.addEventListener('click', close);
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  $('[data-cart-clear]').addEventListener('click', () => {
    if (confirm('¿Vaciar todo el pedido?')) cart.clear();
  });

  /* ---------- WhatsApp ---------- */
  sendBtn.addEventListener('click', () => {
    const d = new FormData(form);
    const get = (k: string) => String(d.get(k) ?? '').trim();
    const delivery = get('mode') === 'delivery';
    const zone = ZONES.find((z) => z.id === get('zone'));

    // En el mismo orden que el formulario
    const missing = [
      delivery && !zone && ['zone', 'el distrito'],
      delivery && !get('address') && ['address', 'la dirección'],
      !get('name') && ['name', 'tu nombre'],
    ].filter((m): m is string[] => Boolean(m));
    if (missing.length) {
      errorEl.textContent = `Falta completar ${missing.map((m) => m[1]).join(', ')}.`;
      form.querySelector<HTMLElement>(`[name=${missing[0][0]}]`)?.focus();
      if (!reduced) gsap.fromTo(errorEl, { x: -8 }, { x: 0, duration: 0.5, ease: 'elastic.out(1, 0.3)' });
      return;
    }

    const sub = cart.subtotal();
    const shipping = delivery ? (zone?.fee ?? 0) : 0;
    const items = cart.lines.map((l) => `• ${l.qty}x ${l.name}${l.variant ? ` (${l.variant})` : ''} — ${money(l.qty * l.price)}`);

    const msg = [
      `*Nuevo pedido — ${SITE.name}* ☕`,
      '',
      ...items,
      '',
      `Subtotal: ${money(sub)}`,
      delivery ? `Delivery (${zone!.name}): ${money(shipping)}` : 'Recojo en local: gratis',
      `*Total: ${money(sub + shipping)}*`,
      '',
      `👤 *Nombre:* ${get('name')}`,
      delivery
        ? `🛵 *Delivery:* ${get('address')}, ${zone!.name}${get('reference') ? `\n📍 *Referencia:* ${get('reference')}` : ''}`
        : '🏪 *Recojo en el local*',
      `💳 *Pago:* ${get('payment')}${get('payment') === 'Efectivo' && get('cash') ? ` (pago con ${money(Number(get('cash')))})` : ''}`,
      get('notes') ? `📝 *Notas:* ${get('notes')}` : null,
    ]
      .filter((l) => l !== null)
      .join('\n');

    window.open(`https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  });
}

/* Animación "vuela al carrito": `land` actualiza las cantidades justo cuando la bolita llega */
function flyToCart(btn: HTMLElement, land: () => void) {
  const wrap = document.querySelector<HTMLElement>('[data-cart-bar]')!;
  const bar = wrap.querySelector<HTMLElement>('button')!;
  const target = bar.querySelector<HTMLElement>('[data-cart-count]')!;
  const headerCount = document.querySelector<HTMLElement>('header [data-cart-count]')!;
  const bump = () => {
    land();
    gsap.fromTo([target, headerCount], { scale: 1.6 }, { scale: 1, duration: 0.5, ease: 'back.out(3)' });
    // La barra da un pequeño salto para llamar la atención
    gsap.fromTo(bar, { scale: 1.05 }, { scale: 1, duration: 0.7, ease: 'elastic.out(1, 0.45)', clearProps: 'scale' });
  };

  const from = btn.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  // En el primer agregado la barra recién está subiendo: se apunta a donde va a quedar
  const restBottom = wrap.getBoundingClientRect().bottom - parseFloat(getComputedStyle(wrap).paddingBottom);
  const rising = Math.max(0, bar.getBoundingClientRect().bottom - restBottom);

  const dot = document.createElement('span');
  dot.className = 'pointer-events-none fixed z-[70] size-5 rounded-full bg-durazno ring-2 ring-crema shadow-lg';
  dot.style.left = `${from.left + from.width / 2 - 10}px`;
  dot.style.top = `${from.top + from.height / 2 - 10}px`;
  document.body.append(dot);

  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - rising - (from.top + from.height / 2);
  gsap.timeline({ onComplete: () => (dot.remove(), bump()) })
    .to(dot, { x: dx, duration: 0.7, ease: 'power1.inOut' }, 0)
    .to(dot, { y: dy, duration: 0.7, ease: dy > 0 ? 'back.in(1.6)' : 'power2.out' }, 0)
    .to(dot, { scale: 0.4, duration: 0.7, ease: 'power2.in' }, 0);

  gsap.fromTo(btn, { scale: 0.9 }, { scale: 1, duration: 0.5, ease: 'back.out(3)', clearProps: 'scale' });
}
