// Estado del carrito: pequeño store con persistencia en localStorage.
export type Line = {
  key: string; // id + variante
  id: string;
  name: string;
  variant?: string;
  price: number;
  qty: number;
  img: string;
};

const STORAGE = 'casuto-cart-v1';

const load = (): Line[] => {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE) ?? '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
};

let lines: Line[] = load();
const subs = new Set<() => void>();

const commit = () => {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(lines));
  } catch {}
  subs.forEach((fn) => fn());
};

export const cart = {
  get lines() {
    return lines;
  },
  add(item: Omit<Line, 'key' | 'qty'>) {
    const key = item.variant ? `${item.id}:${item.variant}` : item.id;
    const found = lines.find((l) => l.key === key);
    if (found) found.qty++;
    else lines = [...lines, { ...item, key, qty: 1 }];
    commit();
  },
  change(key: string, delta: number) {
    lines = lines.map((l) => (l.key === key ? { ...l, qty: l.qty + delta } : l)).filter((l) => l.qty > 0);
    commit();
  },
  /** Quita lo que ya no se puede pedir (producto agotado o retirado de la carta) */
  keepOnly(ids: Set<string>) {
    const before = lines.length;
    lines = lines.filter((l) => ids.has(l.id));
    if (lines.length !== before) commit();
  },
  clear() {
    lines = [];
    commit();
  },
  count: () => lines.reduce((n, l) => n + l.qty, 0),
  subtotal: () => lines.reduce((n, l) => n + l.qty * l.price, 0),
  subscribe(fn: () => void) {
    subs.add(fn);
    fn();
    return () => subs.delete(fn);
  },
};
