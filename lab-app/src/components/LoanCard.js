import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { friendlyError } from '../lib/errors';
import { supabase } from '../lib/supabase';
import { fromISODate, toISODate } from '../lib/time';
import { colors } from '../theme';
import { Badge, Button, Card, Stepper } from './ui';

/**
 * Tarjeta de préstamo. El administrador puede registrar la devolución
 * e indicar cuántas unidades vuelven defectuosas.
 */
export default function LoanCard({ loan, showItem = true, onChanged }) {
  const { isAdmin } = useAuth();
  const [returning, setReturning] = useState(false);
  const [broken, setBroken] = useState(0);
  const [busy, setBusy] = useState(false);

  const returned = !!loan.returned_at;
  const overdue = !returned && loan.due_date && loan.due_date < toISODate(new Date());

  const confirmReturn = async () => {
    setBusy(true);
    const { error } = await supabase
      .from('loans')
      .update({
        returned_at: new Date().toISOString(),
        notes: broken > 0 ? `${loan.notes ? `${loan.notes}. ` : ''}Devuelto con ${broken} defectuoso(s)` : loan.notes,
      })
      .eq('id', loan.id);
    if (error) {
      setBusy(false);
      return Alert.alert('Error', friendlyError(error));
    }
    if (broken > 0) {
      // Las unidades que vuelven rotas pasan a defectuosas
      const { data: item } = await supabase.from('items').select('defective').eq('id', loan.item_id).single();
      const { error: itemError } = await supabase
        .from('items')
        .update({ defective: (item?.defective ?? 0) + broken })
        .eq('id', loan.item_id);
      if (itemError) Alert.alert('Error al marcar defectuosos', friendlyError(itemError));
    }
    setBusy(false);
    setReturning(false);
    setBroken(0);
    onChanged?.();
  };

  return (
    <Card onPress={showItem ? () => router.push(`/material/${loan.item_id}`) : undefined}>
      <View style={styles.row}>
        <Text style={styles.title} numberOfLines={2}>
          {loan.quantity} x {showItem ? loan.item?.name : 'unidades'}
        </Text>
        {returned ? (
          <Badge label="Devuelto" bg={colors.successLight} fg="#166534" />
        ) : overdue ? (
          <Badge label="Vencido" bg={colors.dangerLight} fg={colors.danger} />
        ) : (
          <Badge label="Pendiente" bg={colors.warningLight} fg="#92400E" />
        )}
      </View>
      {isAdmin && <Text style={styles.text}>{loan.user?.full_name}</Text>}
      <Text style={styles.meta}>
        Prestado el {new Date(loan.loaned_at).toLocaleDateString('es-ES')}
        {loan.due_date ? ` · devolver antes del ${fromISODate(loan.due_date).toLocaleDateString('es-ES')}` : ''}
      </Text>
      {returned && <Text style={styles.meta}>Devuelto el {new Date(loan.returned_at).toLocaleDateString('es-ES')}</Text>}
      {loan.notes ? <Text style={styles.notes}>{loan.notes}</Text> : null}

      {isAdmin && !returned && !returning && (
        <Button small title="Registrar devolución" onPress={() => setReturning(true)} style={{ marginTop: 10 }} />
      )}
      {returning && (
        <View style={styles.returnBox}>
          <Stepper label="¿Unidades defectuosas?" value={broken} onChange={setBroken} min={0} max={loan.quantity} />
          <View style={styles.row}>
            <Button small title="Cancelar" variant="ghost" onPress={() => setReturning(false)} />
            <Button small title="Confirmar devolución" onPress={confirmReturn} loading={busy} />
          </View>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 15, fontWeight: '700', color: colors.text, flex: 1 },
  text: { color: colors.text, marginTop: 2 },
  meta: { color: colors.muted, fontSize: 12, marginTop: 4 },
  notes: { color: colors.text, fontStyle: 'italic', marginTop: 4 },
  returnBox: { marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
});
