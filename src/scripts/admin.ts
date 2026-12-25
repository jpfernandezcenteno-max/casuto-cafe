// Panel de la carta: buscar, prender/apagar por stock, favoritos y crear/editar productos.
// Cada cambio guarda la carta completa en el servidor (/api/admin/menu).
import { ENDULZANTE, FAV, LECHE, temp, type Category, type OptionGroup, type Product } from '../data/menu';

type Kind = 'supabase' | 'local' | 'readonly';

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (n: number) => `S/ ${n.toFixed(2)}`;
/** Sin tildes ni mayúsculas: "Café" se encuentra buscando "cafe" */
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const slugify = (s: string) => plain(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
const thumb = (src: string) => (src.startsWith('https://images.unsplash.com') ? `${src}?auto=format&fit=crop&w=120&q=60` : src);

/* ---------- Grupos estándar: se reconocen por sus opciones ---------- */
const isTemp = (g: OptionGroup) => g.id === 'temp';
const isLeche = (g: OptionGroup) => g.id === 'leche' && g.choices.map((c) => c.id).join() === 'normal,deslactosada';
const isEndulzante = (g: OptionGroup) => g.id === 'endulzante';
const isStandard = (g: OptionGroup) => isTemp(g) || isLeche(g) || isEndulzante(g);

/** "Con leche +1" → { label: 'Con leche', delta: 1 } */
const parseChoice = (raw: string) => {
  const m = raw.trim().match(/^(.*?)\s*\+\s*(?:S\/\s*)?(\d+(?:[.,]\d{1,2})?)$/i);
  return m ? { label: m[1].trim(), delta: Number(m[2].replace(',', '.')) } : { label: raw.trim(), delta: 0 };
};
const choicesText = (g: OptionGroup) => g.choices.map((c) => (c.delta ? `${c.label} +${c.delta}` : c.label)).join(', ');

export function initAdmin() {
  const boot = JSON.parse($('#admin-data').textContent!) as { menu: Category[]; kind: Kind };
  let menu = boot.menu;
  let query = '';
  let filter = 'todas';

  const list = $('[data-list]');
  const filters = $('[data-filters]');
  const summary = $('[data-summary]');
  const toastEl = $('[data-toast]');

  /* ---------- Aviso ---------- */
  let toastTimer = 0;
  const toast = (msg: string, ms = 2200) => {
    toastEl.querySelector('p')!.textContent = msg;
    toastEl.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toastEl.style.opacity = '0'), ms);
  };

  /* ---------- Guardado (uno a la vez; si llega otro cambio, se guarda el último estado) ---------- */
  let saving: Promise<boolean> | null = null;
  async function save(next: Category[], okMsg = 'Guardado ✓'): Promise<boolean> {
    const before = menu;
    menu = next;
    render();
    await saving;
    saving = (async () => {
      try {
        const res = await fetch('/api/admin/menu', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ menu: next }),
        });
        const body = await res.json().catch(() => ({}));
        if (res.status === 401) {
          toast('Tu sesión venció. Vuelve a ingresar.', 4000);
          setTimeout(() => (location.href = '/admin/login'), 1500);
          throw new Error('401');
        }
        if (!res.ok) throw new Error(body.error || 'No se pudo guardar.');
        menu = body.menu;
        toast(okMsg);
        return true;
      } catch (e) {
        menu = before;
        if ((e as Error).message !== '401') toast((e as Error).message, 4000);
        return false;
      } finally {
        render();
      }
    })();
    return saving;
  }

  /** Copia de la carta con un producto cambiado (o quitado si fn devuelve null) */
  const withProduct = (id: string, fn: (p: Product) => Product | null) =>
    menu.map((c) => ({ ...c, items: c.items.flatMap((p) => (p.id === id ? (fn(structuredClone(p)) ?? []) : [p])) }));

  /* ---------- Lista ---------- */
  const matches = (p: Product) => {
    if (filter === 'agotados' && !p.soldOut) return false;
    if (filter === 'favoritos' && p.tag !== FAV) return false;
    if (!query) return true;
    return plain(`${p.name} ${p.desc}`).includes(query);
  };

  function renderFilters() {
    const all = menu.flatMap((c) => c.items);
    const chips: [string, string][] = [
      ['todas', `Todas · ${all.length}`],
      ['agotados', `Agotados · ${all.filter((p) => p.soldOut).length}`],
      ['favoritos', `★ Favoritos · ${all.filter((p) => p.tag === FAV).length}`],
      ...menu.map((c): [string, string] => [c.id, c.title]),
    ];
    filters.innerHTML = chips
      .map(
        ([id, label]) =>
          `<button type="button" data-filter="${esc(id)}" aria-pressed="${filter === id}" class="label shrink-0 rounded-full border px-4 py-2 text-[11px] whitespace-nowrap transition-colors ${
            filter === id ? 'border-azul bg-azul text-crema' : 'border-linea bg-white text-azul/70 hover:border-azul/50'
          }">${esc(label)}</button>`,
      )
      .join('');
  }

  const row = (p: Product, cat: Category) => `
    <li data-row="${esc(p.id)}" class="flex items-center gap-3 px-3 py-2.5 sm:px-4 ${p.soldOut ? 'bg-niebla/40' : ''}">
      <button type="button" data-edit class="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span class="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-linea bg-crema ${p.soldOut ? 'opacity-50 grayscale' : ''}">
          ${p.img ? `<img src="${esc(thumb(p.img))}" alt="" loading="lazy" class="size-full object-cover" />` : '<span class="label text-[9px] text-azul/35">Foto</span>'}
        </span>
        <span class="min-w-0">
          <span class="block truncate font-medium ${p.soldOut ? 'text-azul/50' : ''}">${esc(p.name)}</span>
          <span class="block truncate text-xs text-azul/55">${money(p.price)}${p.size ? ` · ${esc(p.size)}` : ''}${filter === 'todas' || filter === cat.id ? '' : ` · ${esc(cat.title)}`}${
            p.soldOut ? ' · <b class="font-semibold text-azul-deep">Agotado</b>' : ''
          }</span>
        </span>
      </button>
      <button type="button" data-fav aria-pressed="${p.tag === FAV}" title="Favorito" aria-label="Favorito: ${esc(p.name)}"
        class="grid size-10 shrink-0 place-items-center rounded-full text-xl transition-colors ${p.tag === FAV ? 'text-durazno' : 'text-azul/20 hover:text-azul/45'}">★</button>
      <label class="flex shrink-0 cursor-pointer items-center gap-2" title="${p.soldOut ? 'Agotado' : 'Disponible'}">
        <span class="label hidden w-[5.5rem] text-right text-[10px] sm:block ${p.soldOut ? 'text-azul/45' : 'text-azul'}">${p.soldOut ? 'Agotado' : 'Disponible'}</span>
        <span class="relative inline-flex">
          <input type="checkbox" data-stock ${p.soldOut ? '' : 'checked'} class="peer sr-only" aria-label="Disponible: ${esc(p.name)}" />
          <span class="h-7 w-12 rounded-full bg-linea transition-colors peer-checked:bg-azul peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-durazno"></span>
          <span class="absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5"></span>
        </span>
      </label>
    </li>`;

  function render() {
    renderFilters();
    const cats = menu.filter((c) => filter === 'todas' || filter === 'agotados' || filter === 'favoritos' || filter === c.id);
    let shown = 0;
    list.innerHTML = cats
      .map((c) => {
        const items = c.items.filter(matches);
        shown += items.length;
        if (!items.length) return '';
        return `<section>
          <h2 class="label mb-2 text-[11px] text-azul/55">${esc(c.title)}</h2>
          <ul class="divide-y divide-linea overflow-hidden rounded-2xl border border-linea bg-white">${items.map((p) => row(p, c)).join('')}</ul>
        </section>`;
      })
      .join('');
    if (!shown) list.innerHTML = `<p class="rounded-2xl border border-dashed border-linea px-5 py-10 text-center text-sm text-azul/55">No hay productos que coincidan.</p>`;
    const total = menu.reduce((n, c) => n + c.items.length, 0);
    summary.textContent = query || filter !== 'todas' ? `${shown} de ${total} productos` : `${total} productos`;
  }

  $<HTMLInputElement>('[data-search]').addEventListener('input', (e) => {
    query = plain((e.target as HTMLInputElement).value.trim());
    render();
  });
  filters.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-filter]');
    if (!b) return;
    filter = b.dataset.filter!;
    render();
  });
  list.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    if (!input.matches('[data-stock]')) return;
    const id = input.closest<HTMLElement>('[data-row]')!.dataset.row!;
    const on = input.checked;
    const name = findProduct(id)?.product.name ?? '';
    save(withProduct(id, (p) => ({ ...p, soldOut: on ? undefined : true })), on ? `${name}: disponible ✓` : `${name}: agotado`);
  });
  list.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const id = t.closest<HTMLElement>('[data-row]')?.dataset.row;
    if (!id) return;
    if (t.closest('[data-fav]')) {
      const fav = findProduct(id)?.product.tag === FAV;
      save(withProduct(id, (p) => ({ ...p, tag: fav ? undefined : FAV })), fav ? 'Quitado de favoritos' : 'Marcado como favorito ★');
    } else if (t.closest('[data-edit]')) openEditor(id);
  });

  const findProduct = (id: string) => {
    for (const c of menu) {
      const product = c.items.find((p) => p.id === id);
      if (product) return { product, category: c };
    }
    return null;
  };

  /* ---------- Editor ---------- */
  const dialog = $<HTMLDialogElement>('[data-editor]');
  const form = $<HTMLFormElement>('[data-form]');
  const photo = $('[data-photo]');
  const photoInput = $<HTMLInputElement>('[data-photo-input]');
  const photoLabel = $('[data-photo-label]');
  const extras = $('[data-extras]');
  const formError = $('[data-form-error]');
  const saveBtn = $<HTMLButtonElement>('[data-save]');
  const f = form.elements as unknown as Record<string, HTMLInputElement & HTMLSelectElement>;
  let editing: Product | null = null; // null = nuevo
  let img: string | undefined;
  let uploading = false;

  f.category.innerHTML = menu.map((c) => `<option value="${esc(c.id)}">${esc(c.title)}</option>`).join('');

  const showPhoto = () => {
    photo.innerHTML = img ? `<img src="${esc(thumb(img))}" alt="" class="size-full object-cover" />` : '<span class="label text-[10px]">Sin foto</span>';
    $('[data-photo-remove]').hidden = !img;
    photoLabel.textContent = img ? 'Cambiar foto' : 'Subir foto';
  };

  const extraRow = (g?: OptionGroup) => {
    const el = document.createElement('div');
    el.dataset.extra = g?.id ?? '';
    el.className = 'rounded-2xl border border-linea bg-white p-3';
    el.innerHTML = `
      <div class="flex items-center gap-2">
        <input data-extra-label placeholder="Nombre (p. ej. Sabor)" maxlength="40" value="${esc(g?.label ?? '')}" class="h-10 min-w-0 flex-1 rounded-lg border border-linea px-3 text-base outline-none focus:border-azul" />
        <button type="button" data-extra-remove class="grid size-10 shrink-0 place-items-center rounded-full text-azul/50 hover:bg-niebla hover:text-azul" aria-label="Quitar opción">
          <svg class="size-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m3 3 10 10M13 3 3 13"></path></svg>
        </button>
      </div>
      <input data-extra-choices placeholder="Opciones separadas por coma" value="${esc(g ? choicesText(g) : '')}" class="mt-2 h-10 w-full rounded-lg border border-linea px-3 text-base outline-none focus:border-azul" />`;
    return el;
  };

  function openEditor(id?: string) {
    const found = id ? findProduct(id) : null;
    editing = found?.product ?? null;
    const p = editing;
    form.reset();
    formError.classList.add('hidden');
    $('[data-editor-title]').textContent = p ? 'Editar producto' : 'Nuevo producto';
    $('[data-delete]').hidden = !p;
    f.name.value = p?.name ?? '';
    f.desc.value = p?.desc ?? '';
    f.price.value = p ? String(p.price) : '';
    f.size.value = p?.size ?? '';
    f.category.value = found?.category.id ?? (filter !== 'todas' && menu.some((c) => c.id === filter) ? filter : menu[0].id);
    const groups = p?.groups ?? [];
    f.temp.checked = groups.some(isTemp);
    f.leche.checked = groups.some(isLeche);
    f.endulzante.checked = groups.some(isEndulzante);
    f.fav.checked = p?.tag === FAV;
    f.available.checked = !p?.soldOut;
    extras.replaceChildren(...groups.filter((g) => !isStandard(g)).map(extraRow));
    img = p?.img;
    showPhoto();
    dialog.showModal();
    if (!p) f.name.focus();
  }

  const fail = (msg: string) => {
    formError.textContent = msg;
    formError.classList.remove('hidden');
    formError.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return null;
  };

  /** Lee el formulario y arma el producto (o muestra el error y devuelve null) */
  function readForm(): { product: Product; category: string } | null {
    const name = f.name.value.trim();
    if (!name) return fail('Falta el nombre.');
    const price = Number(f.price.value.replace(',', '.').replace(/^S\/\s*/i, ''));
    if (!f.price.value.trim() || !Number.isFinite(price) || price < 0) return fail('Revisa el precio (por ejemplo 10 o 12.50).');

    const old = editing?.groups ?? [];
    const groups: OptionGroup[] = [];
    // Se conserva la foto de la versión helada si ya la tenía
    if (f.temp.checked) groups.push(old.find(isTemp) ?? temp());
    if (f.leche.checked) groups.push(old.find(isLeche) ?? LECHE);
    if (f.endulzante.checked) groups.push(old.find(isEndulzante) ?? ENDULZANTE);
    const used = new Set(groups.map((g) => g.id));
    for (const el of $$('[data-extra]', extras)) {
      const label = $<HTMLInputElement>('[data-extra-label]', el).value.trim();
      const raw = $<HTMLInputElement>('[data-extra-choices]', el).value;
      const parsed = raw.split(',').map(parseChoice).filter((c) => c.label);
      if (!label && !parsed.length) continue; // fila vacía: se ignora
      if (!label) return fail('A una opción extra le falta el nombre.');
      if (parsed.length < 2) return fail(`"${label}" necesita al menos 2 opciones separadas por coma.`);
      const prev = old.find((g) => g.id === el.dataset.extra);
      let gid = prev && prev.label === label ? prev.id : slugify(label);
      while (used.has(gid)) gid += '-2';
      used.add(gid);
      const ids = new Set<string>();
      groups.push({
        id: gid,
        label,
        choices: parsed.map(({ label: l, delta }) => {
          let cid = slugify(l);
          while (ids.has(cid)) cid += '-2';
          ids.add(cid);
          const before = prev?.choices.find((c) => c.label === l);
          return { ...before, id: before?.id ?? cid, label: l, ...(delta ? { delta } : { delta: undefined }) };
        }),
      });
    }

    let id = editing?.id;
    if (!id) {
      const taken = new Set(menu.flatMap((c) => c.items.map((p) => p.id)));
      const base = slugify(name);
      id = base;
      for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
    }
    const product: Product = {
      id,
      name,
      desc: f.desc.value.trim(),
      price: Math.round(price * 100) / 100,
      ...(img ? { img } : {}),
      ...(f.size.value.trim() ? { size: f.size.value.trim() } : {}),
      ...(f.fav.checked ? { tag: FAV } : {}),
      ...(groups.length ? { groups } : {}),
      ...(f.available.checked ? {} : { soldOut: true }),
    };
    return { product, category: f.category.value };
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (uploading) return fail('Espera a que termine de subir la foto.');
    const read = readForm();
    if (!read) return;
    const { product, category } = read;
    // Se quita de donde estaba y se pone en su categoría (en el mismo lugar si no cambió)
    const next = menu.map((c) => {
      const at = c.items.findIndex((p) => p.id === product.id);
      const items = c.items.filter((p) => p.id !== product.id);
      if (c.id === category) items.splice(at >= 0 ? at : items.length, 0, product);
      return { ...c, items };
    });
    saveBtn.disabled = true;
    const ok = await save(next, editing ? 'Cambios guardados ✓' : `${product.name} agregado ✓`);
    saveBtn.disabled = false;
    if (ok) dialog.close();
    else fail('No se pudo guardar. Revisa tu conexión e intenta de nuevo.');
  });

  $('[data-delete]').addEventListener('click', async () => {
    if (!editing || !confirm(`¿Eliminar "${editing.name}" de la carta? No se puede deshacer.`)) return;
    const name = editing.name;
    if (await save(withProduct(editing.id, () => null), `${name} eliminado`)) dialog.close();
  });
  $$('[data-close]').forEach((b) => b.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
  $('[data-new]').addEventListener('click', () => openEditor());
  $('[data-extra-add]').addEventListener('click', () => {
    const el = extraRow();
    extras.append(el);
    $<HTMLInputElement>('[data-extra-label]', el).focus();
  });
  extras.addEventListener('click', (e) => (e.target as HTMLElement).closest('[data-extra-remove]')?.closest('[data-extra]')?.remove());
  $('[data-photo-remove]').addEventListener('click', () => {
    img = undefined;
    showPhoto();
  });

  /* ---------- Foto: se achica en el teléfono antes de subir (rápido y liviano) ---------- */
  photoInput.addEventListener('change', async () => {
    const file = photoInput.files?.[0];
    photoInput.value = '';
    if (!file) return;
    uploading = true;
    photoLabel.textContent = 'Subiendo…';
    try {
      const body = new FormData();
      body.append('file', await shrink(file), 'foto.webp');
      const res = await fetch('/api/admin/upload', { method: 'POST', body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo subir la foto.');
      img = data.url;
      formError.classList.add('hidden');
    } catch (e) {
      fail((e as Error).message);
    } finally {
      uploading = false;
      showPhoto();
    }
  });

  render();
  if (boot.kind === 'readonly') saveBtn.title = 'La base de datos aún no está conectada';
}

/** Recorta al centro en cuadrado y la deja en WebP de 1000 px como máximo */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const out = Math.min(1000, side);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = out;
  canvas.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, out, out);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', 0.85));
  // Safari antiguo no exporta WebP: entonces JPEG
  return blob?.type === 'image/webp' ? blob : await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/jpeg', 0.85));
}
