// Traduce los errores de Supabase/Postgres a mensajes comprensibles
const KNOWN = [
  ['shifts_no_overlap', 'Ese turno se solapa con otro turno del mismo día.'],
  ['reservations_workstation_free', 'Ese puesto ya está reservado en esa franja.'],
  ['reservations_student_once', 'Ya tienes una reserva en esa franja.'],
  ['row-level security', 'No tienes permiso para realizar esta acción.'],
  ['Invalid login credentials', 'Email o contraseña incorrectos.'],
  ['User already registered', 'Ya existe una cuenta con ese email.'],
  ['Email not confirmed', 'Tienes que confirmar tu email antes de entrar.'],
  ['Password should be at least', 'La contraseña debe tener al menos 6 caracteres.'],
  ['Network request failed', 'Sin conexión con el servidor. Revisa tu conexión a internet.'],
  ['duplicate key', 'Ya existe un elemento con esos datos.'],
  ['violates foreign key', 'No se puede borrar porque hay datos que dependen de este elemento.'],
];

export function friendlyError(error) {
  if (!error) return '';
  const msg = error.message || String(error);
  const hit = KNOWN.find(([key]) => msg.includes(key));
  return hit ? hit[1] : msg; // los errores de nuestros triggers ya vienen en castellano
}
