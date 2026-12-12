// Ajustes del negocio: cambia aquí el número, zonas y horarios.
export const SITE = {
  name: 'Casuto',
  short: 'casuto',
  tagline: 'Smart Cafeteria',
  // Formato internacional sin "+" ni espacios (Perú = 51)
  whatsapp: '51900000000',
  currency: 'S/',
  address: 'Av. Villa Hermosa 7, Cerro Colorado, Arequipa (fuera de City Center, frente a la Clínica San Pablo)',
  addressShort: 'Av. Villa Hermosa 7, Cerro Colorado',
  addressNote: 'Fuera de City Center, frente a la Clínica San Pablo.',
  maps: 'https://maps.app.goo.gl/YcN7bptcQF91NuhN7', // Casuto Café | Arequipa
  coords: { lat: -16.3871432, lng: -71.5565402 },
  timezone: 'America/Lima',
  instagram: 'https://instagram.com/',
};

// Horario por día (0 = lunes). null = cerrado. Formato 24 h "HH:MM".
export const SCHEDULE: { day: string; hours: [open: string, close: string] | null }[] = [
  { day: 'Lunes', hours: ['08:00', '17:00'] },
  { day: 'Martes', hours: ['08:00', '17:00'] },
  { day: 'Miércoles', hours: ['08:00', '17:00'] },
  { day: 'Jueves', hours: ['08:00', '17:00'] },
  { day: 'Viernes', hours: ['08:00', '17:00'] },
  { day: 'Sábado', hours: null },
  { day: 'Domingo', hours: null },
];

/** "08:00" → "8:00" */
export const hhmm = (t: string) => t.replace(/^0/, '');

// TODO: confirmar distritos y tarifas reales
export const ZONES = [
  { id: 'cercado', name: 'Cercado', fee: 5 },
  { id: 'yanahuara', name: 'Yanahuara', fee: 6 },
  { id: 'cayma', name: 'Cayma', fee: 7 },
  { id: 'jlbyr', name: 'J. L. Bustamante y Rivero', fee: 7 },
  { id: 'sachaca', name: 'Sachaca', fee: 8 },
];

export const PAYMENTS = ['Yape', 'Plin', 'Efectivo', 'Tarjeta (POS)'];

export const money = (n: number) => `${SITE.currency} ${n.toFixed(2)}`;
