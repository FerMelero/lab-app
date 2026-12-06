// Selects reutilizados (incluyen las relaciones que necesitan las pantallas)
export const SHIFT_SELECT =
  '*, subject:subjects(id, name, code), professor:profiles(id, full_name), shift_workstations(workstation_id)';

export const RESERVATION_SELECT = '*, student:profiles(id, full_name)';

export const INCIDENT_SELECT = '*, reporter:profiles(id, full_name)';

export const LOAN_SELECT = '*, item:items(id, name, category), user:profiles(id, full_name)';
