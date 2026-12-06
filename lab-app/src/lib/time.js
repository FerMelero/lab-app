// Utilidades de horario. Las horas se guardan como minutos desde medianoche (540 = 09:00).

export const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
export const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie'];

export function minToStr(min) {
  const h = String(Math.floor(min / 60)).padStart(2, '0');
  const m = String(min % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function rangeToStr(start, end) {
  return `${minToStr(start)} - ${minToStr(end)}`;
}

// Opciones de hora cada 30 minutos entre apertura y cierre
export function timeOptions(open = 540, close = 1260, step = 30) {
  const out = [];
  for (let m = open; m <= close; m += step) out.push(m);
  return out;
}

export function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

// Día ISO (1 = lunes ... 7 = domingo) de un objeto Date
export function isoWeekday(date) {
  const d = date.getDay();
  return d === 0 ? 7 : d;
}

// 'YYYY-MM-DD' en hora local
export function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fromISODate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatDate(str) {
  const date = typeof str === 'string' ? fromISODate(str) : str;
  return date.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
}

// Próximos `count` días laborables empezando hoy
export function nextWorkdays(count = 10, from = new Date()) {
  const out = [];
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  while (out.length < count) {
    if (isoWeekday(d) <= 5) out.push(new Date(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/**
 * Franjas de acceso libre de un día.
 * Divide la jornada en bloques de `slot` minutos y recorta lo que ocupan los turnos.
 * Ej.: bloque 9-11 con turno 10-12 -> queda 9-10.
 */
export function freeSlots(dayShifts, { open_min = 540, close_min = 1260, slot_minutes = 120 } = {}) {
  const result = [];
  for (let start = open_min; start < close_min; start += slot_minutes) {
    let pieces = [[start, Math.min(start + slot_minutes, close_min)]];
    for (const sh of dayShifts) {
      pieces = pieces.flatMap(([s, e]) => {
        if (!overlaps(s, e, sh.start_min, sh.end_min)) return [[s, e]];
        const rest = [];
        if (s < sh.start_min) rest.push([s, sh.start_min]);
        if (sh.end_min < e) rest.push([sh.end_min, e]);
        return rest;
      });
    }
    pieces.filter(([s, e]) => e - s >= 30).forEach(([s, e]) => result.push({ start_min: s, end_min: e }));
  }
  return result;
}

/** ¿Ha empezado ya (o ha pasado) la franja que comienza a `startMin` el día `dateISO`? */
export function hasStarted(dateISO, startMin, now = new Date()) {
  const d = fromISODate(dateISO);
  d.setMinutes(startMin); // 540 minutos -> 09:00
  return d <= now;
}
