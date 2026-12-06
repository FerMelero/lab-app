import { colors } from '../theme';

/**
 * Estado de un material a partir de la vista item_stock:
 * disponible = total - defectuosos - prestados
 */
export function stockStatus(item) {
  if (item.available <= 0) return { key: 'agotado', label: 'Agotado', bg: colors.dangerLight, fg: colors.danger };
  if (item.low_stock) return { key: 'bajo', label: 'Stock bajo', bg: colors.warningLight, fg: '#92400E' };
  return { key: 'ok', label: 'Disponible', bg: colors.successLight, fg: '#166534' };
}

/** ¿Hay stock disponible suficiente para lo que pide una asignatura? */
export function coverage(materials, stockById) {
  const rows = materials.map((m) => {
    const available = stockById[m.item_id]?.available ?? 0;
    return { ...m, available, ok: available >= m.quantity };
  });
  return { rows, missing: rows.filter((r) => !r.ok).length };
}
