// Sección "El local": estado abierto/cerrado en vivo (hora de Arequipa),
// día de hoy resaltado y mapa de Google que solo se carga al abrirlo.
import { SCHEDULE, SITE, hhmm } from '../config';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

/** Día (0 = lunes) y minutos desde medianoche en la zona horaria del local */
function nowInStore() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SITE.timezone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '0';
  return { day: WEEKDAYS.indexOf(get('weekday')), min: Number(get('hour')) * 60 + Number(get('minute')) };
}

function status(): { state: 'open' | 'soon' | 'closed'; text: string; day: number } {
  const { day, min } = nowInStore();
  const today = SCHEDULE[day]?.hours;
  if (today && min >= toMin(today[0]) && min < toMin(today[1])) {
    const left = toMin(today[1]) - min;
    return left <= 30
      ? { state: 'soon', text: `Cierra pronto · a las ${hhmm(today[1])}`, day }
      : { state: 'open', text: `Abierto ahora · hasta las ${hhmm(today[1])}`, day };
  }
  if (today && min < toMin(today[0])) return { state: 'closed', text: `Cerrado · abre hoy a las ${hhmm(today[0])}`, day };
  for (let k = 1; k <= 7; k++) {
    const next = SCHEDULE[(day + k) % 7];
    if (next.hours) {
      const when = k === 1 ? 'mañana' : `el ${next.day.toLowerCase()}`;
      return { state: 'closed', text: `Cerrado · abre ${when} a las ${hhmm(next.hours[0])}`, day };
    }
  }
  return { state: 'closed', text: 'Cerrado', day };
}

export function initLocal() {
  const el = document.querySelector<HTMLElement>('[data-open-status]');
  if (el) {
    const update = () => {
      const s = status();
      el.dataset.state = s.state;
      el.querySelector('[data-status-text]')!.textContent = s.text;
      document.querySelectorAll<HTMLElement>('[data-days]').forEach((li) => li.toggleAttribute('data-today', li.dataset.days!.split(',').includes(String(s.day))));
    };
    update();
    setInterval(update, 60_000);
  }

  // Mapa bajo demanda: no se descarga nada de Google hasta el clic
  const map = document.querySelector<HTMLElement>('[data-map]');
  map?.querySelector('[data-map-open]')?.addEventListener('click', () => {
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.google.com/maps?q=${map.dataset.lat},${map.dataset.lng}&z=17&hl=es&output=embed`;
    iframe.title = `Mapa: ${SITE.name}, ${SITE.addressShort}`;
    iframe.loading = 'lazy';
    iframe.referrerPolicy = 'no-referrer-when-downgrade';
    iframe.className = 'absolute inset-0 size-full border-0';
    map.replaceChildren(iframe);
  });
}
