import { overlaps } from './time';

/**
 * Estado de cada puesto en un intervalo [start, end) de un día concreto.
 *   averiado  -> tiene un parte de incidencia abierto o en reparación
 *   ocupado   -> está asignado a un turno de clase en ese intervalo
 *   reservado -> un alumno lo ha reservado en ese intervalo
 *   libre     -> en otro caso
 *
 * @param workstations  lista de puestos
 * @param brokenIds     Set con los ids de puestos averiados
 * @param shifts        turnos del día de la semana (con shift_workstations)
 * @param reservations  reservas activas de la fecha
 * @returns objeto { [id]: { status, shift?, reservation? } }
 */
export function computeStatuses({ workstations, brokenIds, shifts = [], reservations = [], start, end }) {
  const result = {};
  for (const ws of workstations) {
    if (brokenIds.has(ws.id)) {
      result[ws.id] = { status: 'averiado' };
      continue;
    }
    const shift = shifts.find(
      (s) =>
        overlaps(s.start_min, s.end_min, start, end) &&
        (s.shift_workstations ?? []).some((x) => x.workstation_id === ws.id)
    );
    if (shift) {
      result[ws.id] = { status: 'ocupado', shift };
      continue;
    }
    const reservation = reservations.find(
      (r) => r.workstation_id === ws.id && overlaps(r.start_min, r.end_min, start, end)
    );
    result[ws.id] = reservation ? { status: 'reservado', reservation } : { status: 'libre' };
  }
  return result;
}

export function countByStatus(statuses) {
  const counts = { libre: 0, ocupado: 0, reservado: 0, averiado: 0 };
  Object.values(statuses).forEach((s) => {
    counts[s.status] += 1;
  });
  return counts;
}
