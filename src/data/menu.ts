// Carta Casuto — fuente: Menu_Casuto_A4_V2.pdf
// Es la carta inicial: con la base de datos conectada se edita desde /admin (ver src/lib/menu-store.ts)
// Fotos: las que faltan muestran el monograma. Para usar fotos propias, ponlas en /public/img
// (ideal PNG/WebP recortado, fondo transparente) y usa img: '/img/archivo.webp'.

import type { IconName } from '../scripts/icons';

// note: texto para el pedido si la etiqueta sola no se entiende ("Normal" → "Leche normal")
export type Choice = { id: string; label: string; note?: string; icon?: IconName; delta?: number; img?: string };
export type OptionGroup = { id: string; label: string; icon?: IconName; choices: Choice[] };
export type Product = {
  id: string;
  name: string;
  desc: string;
  price: number; // precio base (primera opción de cada grupo)
  img?: string;
  size?: string; // p. ej. "12 oz"
  tag?: string; // destacado
  groups?: OptionGroup[];
  soldOut?: boolean; // agotado: se ve en gris y no se puede agregar (se cambia desde el admin)
};
export type Category = { id: string; title: string; kicker: string; items: Product[] };

const u = (id: string) => `https://images.unsplash.com/photo-${id}`;
export const FAV = '★ Favorito'; // "Los favoritos de casa"

/** Caliente / helado (con foto opcional para la versión helada) */
export const temp = (coldImg?: string): OptionGroup => ({
  id: 'temp',
  label: 'Temperatura',
  icon: 'temp',
  choices: [
    { id: 'caliente', label: 'Caliente', icon: 'flame' },
    { id: 'frio', label: 'Helado', icon: 'snow', img: coldImg },
  ],
});
/** Tipo de leche. Para cobrar la deslactosada, agrega delta: 1 (o el monto que sea) */
export const LECHE: OptionGroup = {
  id: 'leche',
  label: 'Leche',
  icon: 'milk',
  choices: [
    { id: 'normal', label: 'Leche normal' },
    { id: 'deslactosada', label: 'Deslactosada', note: 'Leche deslactosada' },
  ],
};
export const ENDULZANTE: OptionGroup = {
  id: 'endulzante',
  label: 'Endulzante',
  icon: 'sugar',
  choices: [
    { id: 'azucar', label: 'Azúcar' },
    { id: 'stevia', label: 'Stevia' },
  ],
};
const group = (id: string, label: string, ...labels: string[]): OptionGroup => ({
  id,
  label,
  choices: labels.map((l) => ({ id: l.toLowerCase().replace(/[^a-z0-9]+/g, '-'), label: l })),
});

const BEBIDA_COMBO = group('bebida', 'Bebida', 'Americano', 'Cappuccino', 'Latte', 'Jugo de fruta', 'Soda');
const BEBIDA_KIDS = group('bebida', 'Bebida 8 oz', 'Jugo', 'Jugo c/ leche', 'Chocolate', 'Babyccino');
const HELADO = ['Vainilla', 'Chocolate', 'Fresa'];

export const MENU: Category[] = [
  {
    id: 'cafecito',
    title: 'Cafecito',
    kicker: 'Disfrútalo caliente o helado',
    items: [
      { id: 'cafe-pasado', name: 'Café pasado', desc: 'Café en molienda gruesa, pasado el mismo día.', price: 6, size: '8 oz', img: u('1495474472287-4d71bcdd2085'), groups: [ENDULZANTE] },
      { id: 'americano', name: 'Americano', desc: 'Doble espresso y agua.', price: 8, size: '8 oz', img: u('1495474472287-4d71bcdd2085'), groups: [temp(u('1517701604599-bb29b565090c')), ENDULZANTE] },
      { id: 'latte', name: 'Latte', desc: 'Doble espresso y leche.', price: 10, size: '12 oz', img: u('1541167760496-1628856ab772'), groups: [temp(u('1461023058943-07fcbe16d735')), LECHE, ENDULZANTE] },
      { id: 'cappuccino', name: 'Cappuccino', desc: 'Doble espresso, leche espumada.', price: 10, size: '12 oz', img: u('1572442388796-11668a67e53d'), groups: [temp(u('1461023058943-07fcbe16d735')), LECHE, ENDULZANTE] },
      { id: 'mocca', name: 'Mocca', desc: 'Doble espresso, leche, sirope de chocolate.', price: 10, size: '12 oz', img: u('1511920170033-f8396924c348'), groups: [temp(u('1485808191679-5f86510681a2')), LECHE, ENDULZANTE] },
      { id: 'caramel', name: 'Caramel', desc: 'Doble espresso, leche, sirope de caramelo, toque de vainilla.', price: 12, size: '12 oz', img: u('1485808191679-5f86510681a2'), groups: [temp(), LECHE, ENDULZANTE] },
      // Sin opción de leche: la leche condensada y el queso helado llevan lactosa igual
      { id: 'spanish-latte', name: 'Spanish Latte', desc: 'Doble espresso, leche, leche condensada, toque de canela y vainilla.', price: 12, size: '12 oz', img: u('1534778101976-62847782c213'), groups: [temp(), ENDULZANTE] },
      { id: 'queso-helado-latte', name: 'Queso Helado Latte', desc: 'Doble espresso, leche, queso helado, toque de canela.', price: 12, size: '12 oz', tag: FAV, img: u('1559496417-e7f25cb247f3'), groups: [ENDULZANTE] },
      { id: 'affogato', name: 'Affogato', desc: 'Doble espresso sobre helado de vainilla artesanal.', price: 10 },
    ],
  },
  {
    id: 'sin-cafecito',
    title: 'Sin cafecito',
    kicker: 'Para tomar',
    items: [
      { id: 'babyccino', name: 'Babyccino', desc: 'Leche, toque de canela y vainilla.', price: 5, size: '8 oz', groups: [temp()] },
      { id: 'chocolate', name: 'Chocolate caliente', desc: 'Leche y sirope de chocolate de la casa, con un toque de canela.', price: 10 },
      { id: 'te-abuela', name: 'Té de la Abuela', desc: 'Mezcla de la casa en base a té negro y especias.', price: 5, tag: FAV, groups: [temp()] },
      { id: 'brew-jamaica', name: 'Brew de Jamaica', desc: 'Esencia de flor de jamaica y canela, extraída al frío.', price: 5, tag: FAV, groups: [temp()] },
      {
        id: 'jugo',
        name: 'Jugo de frutas',
        desc: 'Consulta las frutas disponibles.',
        price: 8,
        size: '12 oz',
        img: u('1600271886742-f049cd451bba'),
        groups: [{ id: 'leche', label: 'Leche', choices: [{ id: 'sin', label: 'Sin leche' }, { id: 'con', label: 'Con leche', delta: 1 }] }],
      },
      { id: 'soda-frutos-rojos', name: 'Soda de frutos rojos', desc: 'Sirope de frutos rojos de la casa, agua con gas y hielo.', price: 8, size: '12 oz', tag: FAV, img: u('1497534446932-c925b458314e') },
      { id: 'gaseosa', name: 'Gaseosa personal', desc: 'Bien helada.', price: 4 },
      { id: 'agua', name: 'Agua sin gas', desc: 'En botella de 500 ml.', price: 3, size: '500 ml' },
    ],
  },
  {
    id: 'salados',
    title: 'Salados',
    kicker: 'Para acompañar',
    items: [
      { id: 'baguettino-mixto', name: 'Baguettino Mixto', desc: 'Pan baguettino de 20 cm, lomito ahumado y queso tilsit.', price: 11, tag: FAV, img: u('1539252554453-80ab65ce3586') },
      { id: 'baguettino-pollo', name: 'Baguettino Pollo', desc: 'Pan baguettino de 20 cm, pollo con mayonesa.', price: 11, tag: FAV },
      { id: 'baguettino-pollo-palta', name: 'Baguettino Pollo c/ Palta', desc: 'Pan baguettino de 20 cm, pollo con mayonesa, palta.', price: 12 },
      { id: 'mixto-clasico', name: 'Mixto Caliente Clásico', desc: 'Pan de molde, lomito ahumado, queso tilsit.', price: 8, size: 'Molde', img: u('1528735602780-2552fd46c7af') },
      { id: 'pollo-clasico', name: 'Pollo Clásico', desc: 'Pan de molde, pollo con mayonesa.', price: 8, size: 'Molde' },
      { id: 'empanada-queso', name: 'Empanada de queso', desc: 'Empanada frita, rellena de queso.', price: 6 },
      { id: 'empanada-triangulo', name: 'Empanada Triángulo', desc: 'Pollo, jamón, tocino y queso.', price: 7.5 },
      { id: 'empanada-arabe', name: 'Empanada Árabe', desc: 'Carne molida, limón, cebolla y rocoto, ligeramente picante.', price: 7.5 },
    ],
  },
  {
    id: 'juntos',
    title: 'Juntos, mejor',
    kicker: 'Mejor acompañados',
    items: [
      {
        id: 'antojo-dulce',
        name: 'Antojo Dulce',
        desc: 'Bebida + queque o cachito dulce.',
        price: 13.9,
        groups: [BEBIDA_COMBO, group('dulce', 'Dulce', 'Queque', 'Cachito dulce')],
      },
      {
        id: 'coffee-break-duo',
        name: 'Coffee Break Dúo',
        desc: 'Bebida + panini de pollo o mixto.',
        price: 15.9,
        groups: [BEBIDA_COMBO, group('panini', 'Panini', 'Pollo', 'Mixto')],
      },
      {
        id: 'coffee-break-trio',
        name: 'Coffee Break Trío',
        desc: 'Bebida + panini de pollo o mixto + queque o galleta.',
        price: 18.9,
        groups: [BEBIDA_COMBO, group('panini', 'Panini', 'Pollo', 'Mixto'), group('dulce', 'Dulce', 'Queque', 'Galleta')],
      },
    ],
  },
  {
    id: 'dulces',
    title: 'Dulces',
    kicker: 'Para acompañar',
    items: [
      { id: 'galletas', name: 'Galletas', desc: 'Recién horneadas. Una nunca es suficiente.', price: 6.5, tag: FAV },
      { id: 'queque', name: 'Queque', desc: 'Del día, esponjoso y casero.', price: 5 },
      { id: 'cachito', name: 'Cachito dulce', desc: 'Relleno a elección.', price: 5, groups: [group('relleno', 'Relleno', 'Chocolate', 'Manjar')] },
      { id: 'helado-1', name: 'Helado 1 bola', desc: 'Helado artesanal.', price: 6, groups: [group('sabor', 'Sabor', ...HELADO)] },
      {
        id: 'helado-2',
        name: 'Helado 2 bolas',
        desc: 'Helado artesanal. Combina como quieras.',
        price: 10,
        groups: [group('bola1', '1.ª bola', ...HELADO), group('bola2', '2.ª bola', ...HELADO)],
      },
    ],
  },
  {
    id: 'kids',
    title: 'Casuto Kids',
    kicker: 'Para los peques',
    items: [
      {
        id: 'kids-duo',
        name: 'Kids Dúo',
        desc: 'Bebida + 2 mini empanadas o pollo clásico + sorpresa.',
        price: 14.9,
        groups: [BEBIDA_KIDS, group('salado', 'Salado', '2 mini empanadas', 'Pollo clásico')],
      },
      {
        id: 'kids-trio',
        name: 'Kids Trío',
        desc: 'Bebida + 2 mini empanadas o pollo clásico + queque o helado + sorpresa.',
        price: 16.9,
        groups: [BEBIDA_KIDS, group('salado', 'Salado', '2 mini empanadas', 'Pollo clásico'), group('postre', 'Postre', 'Queque', 'Helado')],
      },
    ],
  },
];

/** URL de Unsplash optimizada (AVIF/WebP automático + recorte) */
export const imgSrc = (base: string, w: number) =>
  base.startsWith('https://images.unsplash.com') ? `${base}?auto=format&fit=crop&w=${w}&q=70` : base;

export const imgSrcset = (base: string, widths = [320, 480, 640, 800]) =>
  base.startsWith('https://images.unsplash.com') ? widths.map((w) => `${imgSrc(base, w)} ${w}w`).join(', ') : '';
