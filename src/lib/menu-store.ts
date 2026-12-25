// Dónde vive la carta. Solo se usa en el servidor.
//
// - Con SUPABASE_URL y SUPABASE_SERVICE_KEY: la carta es un JSON en la tabla `casuto_menu`
//   y las fotos van al bucket público `productos` (ver supabase/schema.sql).
// - En local (npm run dev) sin Supabase: un archivo .data/menu.json y fotos en public/uploads.
// - En producción sin Supabase: la carta inicial de src/data/menu.ts, en solo lectura.
import { SUPABASE_SERVICE_KEY, SUPABASE_URL } from 'astro:env/server';
import { MENU, type Category, type Choice, type OptionGroup, type Product } from '../data/menu';

const TABLE = 'casuto_menu';
const BUCKET = 'productos';
const DEV = import.meta.env.DEV;

export type StoreKind = 'supabase' | 'local' | 'readonly';
export const storeKind = (): StoreKind => (SUPABASE_URL && SUPABASE_SERVICE_KEY ? 'supabase' : DEV ? 'local' : 'readonly');

/* ---------- Supabase (REST, sin librerías) ---------- */
// Clave nueva (sb_secret_…): solo va en apikey. Clave antigua service_role (un JWT): también en Authorization
const sbAuth = () => {
  const key = SUPABASE_SERVICE_KEY!;
  return key.startsWith('eyJ') ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key };
};
const sb = (path: string, init: RequestInit = {}) =>
  fetch(`${SUPABASE_URL!.replace(/\/$/, '')}${path}`, { ...init, headers: { ...sbAuth(), ...init.headers } });

async function sbRead(): Promise<Category[] | null> {
  const res = await sb(`/rest/v1/${TABLE}?id=eq.1&select=data`);
  if (!res.ok) throw new Error(`Supabase lectura ${res.status}: ${await res.text()}`);
  const rows = (await res.json()) as { data: Category[] }[];
  return rows[0]?.data ?? null;
}

async function sbWrite(menu: Category[]) {
  const res = await sb(`/rest/v1/${TABLE}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify([{ id: 1, data: menu, updated_at: new Date().toISOString() }]),
  });
  if (!res.ok) throw new Error(`Supabase guardado ${res.status}: ${await res.text()}`);
}

/* ---------- Archivo local (solo desarrollo) ---------- */
const LOCAL = '.data/menu.json';
async function localRead(): Promise<Category[] | null> {
  const fs = await import('node:fs/promises');
  try {
    return JSON.parse(await fs.readFile(LOCAL, 'utf8'));
  } catch {
    return null;
  }
}
async function localWrite(menu: Category[]) {
  const fs = await import('node:fs/promises');
  await fs.mkdir('.data', { recursive: true });
  await fs.writeFile(LOCAL, JSON.stringify(menu, null, 2));
}

/* ---------- API ---------- */
// Pequeño caché por instancia: varias visitas seguidas no consultan la base cada vez
let cache: { at: number; menu: Category[] } | null = null;
const TTL = 5000;

export async function getMenu({ fresh = false } = {}): Promise<Category[]> {
  if (!fresh && cache && Date.now() - cache.at < TTL) return cache.menu;
  const kind = storeKind();
  let menu: Category[] | null = null;
  try {
    menu = kind === 'supabase' ? await sbRead() : kind === 'local' ? await localRead() : null;
  } catch (e) {
    console.error('[casuto] no se pudo leer la carta', e);
    if (cache) return cache.menu; // mejor la última conocida que la inicial
  }
  menu ??= MENU; // base vacía: arranca con la carta inicial
  cache = { at: Date.now(), menu };
  return menu;
}

export async function saveMenu(input: unknown): Promise<Category[]> {
  const kind = storeKind();
  if (kind === 'readonly') throw new StoreError('La base de datos aún no está conectada.', 503);
  const menu = cleanMenu(input);
  await (kind === 'supabase' ? sbWrite(menu) : localWrite(menu));
  cache = { at: Date.now(), menu };
  return menu;
}

const TYPES: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };
export const MAX_IMAGE = 4 * 1024 * 1024;

export async function saveImage(file: File): Promise<string> {
  const kind = storeKind();
  if (kind === 'readonly') throw new StoreError('La base de datos aún no está conectada.', 503);
  const ext = TYPES[file.type];
  if (!ext) throw new StoreError('Formato no permitido (usa JPG, PNG o WebP).', 415);
  if (file.size > MAX_IMAGE) throw new StoreError('La foto pesa más de 4 MB.', 413);
  const name = `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (kind === 'supabase') {
    const res = await sb(`/storage/v1/object/${BUCKET}/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': file.type, 'Cache-Control': 'max-age=31536000' },
      body: bytes,
    });
    if (!res.ok) throw new Error(`Supabase foto ${res.status}: ${await res.text()}`);
    return `${SUPABASE_URL!.replace(/\/$/, '')}/storage/v1/object/public/${BUCKET}/${name}`;
  }
  const fs = await import('node:fs/promises');
  await fs.mkdir('public/uploads', { recursive: true });
  await fs.writeFile(`public/uploads/${name}`, bytes);
  return `/uploads/${name}`;
}

export class StoreError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/* ---------- Validación: solo entra una carta bien formada ---------- */
const text = (v: unknown, max: number, field: string, required = false) => {
  const s = typeof v === 'string' ? v.trim().slice(0, max) : '';
  if (required && !s) throw new StoreError(`Falta ${field}.`);
  return s;
};
const slug = (v: unknown, field: string) => {
  const s = text(v, 60, field, true);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(s)) throw new StoreError(`${field} inválido: ${s}`);
  return s;
};
const money = (v: unknown, field: string) => {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 9999) throw new StoreError(`${field} inválido.`);
  return Math.round(n * 100) / 100;
};
// Fotos: solo https o archivos propios del sitio (/img, /uploads)
const url = (v: unknown) => {
  const s = text(v, 500, 'foto');
  if (!s) return undefined;
  if (/^https:\/\/[^\s"'<>]+$/.test(s) || /^\/[\w\-./]+$/.test(s)) return s;
  throw new StoreError('Dirección de foto inválida.');
};
const ICONS = new Set(['temp', 'flame', 'snow', 'milk', 'sugar']);
const icon = (v: unknown) => (typeof v === 'string' && ICONS.has(v) ? (v as Choice['icon']) : undefined);

function cleanGroup(g: any): OptionGroup {
  if (!g || typeof g !== 'object' || !Array.isArray(g.choices)) throw new StoreError('Opción mal formada.');
  const choices: Choice[] = g.choices.slice(0, 12).map((c: any) => {
    const choice: Choice = { id: slug(c?.id, 'Opción'), label: text(c?.label, 40, 'nombre de la opción', true) };
    const note = text(c?.note, 60, 'nota');
    if (note) choice.note = note;
    if (icon(c?.icon)) choice.icon = icon(c.icon);
    if (c?.delta) choice.delta = money(c.delta, 'Recargo');
    const img = url(c?.img);
    if (img) choice.img = img;
    return choice;
  });
  if (choices.length < 2) throw new StoreError(`"${text(g.label, 40, 'grupo')}" necesita al menos 2 opciones.`);
  const group: OptionGroup = { id: slug(g.id, 'Grupo'), label: text(g.label, 40, 'nombre del grupo', true), choices };
  if (icon(g.icon)) group.icon = icon(g.icon);
  return group;
}

function cleanProduct(p: any): Product {
  if (!p || typeof p !== 'object') throw new StoreError('Producto mal formado.');
  const product: Product = {
    id: slug(p.id, 'Código del producto'),
    name: text(p.name, 60, 'el nombre', true),
    desc: text(p.desc, 200, 'la descripción'),
    price: money(p.price, 'Precio'),
  };
  const img = url(p.img);
  if (img) product.img = img;
  const size = text(p.size, 20, 'tamaño');
  if (size) product.size = size;
  const tag = text(p.tag, 24, 'etiqueta');
  if (tag) product.tag = tag;
  if (Array.isArray(p.groups) && p.groups.length) product.groups = p.groups.slice(0, 8).map(cleanGroup);
  if (p.soldOut === true) product.soldOut = true;
  return product;
}

export function cleanMenu(input: unknown): Category[] {
  if (!Array.isArray(input) || !input.length) throw new StoreError('Carta vacía o mal formada.');
  const ids = new Set<string>();
  return input.slice(0, 20).map((c: any) => {
    const items = Array.isArray(c?.items) ? c.items.slice(0, 80).map(cleanProduct) : [];
    for (const p of items) {
      if (ids.has(p.id)) throw new StoreError(`Hay dos productos con el código "${p.id}".`);
      ids.add(p.id);
    }
    return { id: slug(c?.id, 'Categoría'), title: text(c?.title, 40, 'el título', true), kicker: text(c?.kicker, 60, 'subtítulo'), items };
  });
}
