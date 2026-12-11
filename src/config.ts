// Ajustes del negocio: cambia aquí el número, zonas y horarios.
export const SITE = {
  name: 'Casuto',
  short: 'casuto',
  tagline: 'Smart Cafeteria',
  // Formato internacional sin "+" ni espacios (Perú = 51)
  whatsapp: '51900000000',
  currency: 'S/',
  address: 'Dirección por confirmar, Arequipa', // TODO: dirección real
  maps: 'https://maps.app.goo.gl/YcN7bptcQF91NuhN7', // Casuto Café | Arequipa
  hours: [
    { days: 'Lun – Vie', time: '7:00 – 21:00' }, // TODO: horario real
    { days: 'Sáb – Dom', time: '8:00 – 21:00' },
  ],
  instagram: 'https://instagram.com/',
};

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
