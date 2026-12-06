import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import LoanCard from '../../../components/LoanCard';
import { DateStrip } from '../../../components/Pickers';
import { Badge, Button, Card, Empty, Field, Loading, SectionTitle, Stepper } from '../../../components/ui';
import { useAuth } from '../../../context/AuthContext';
import { friendlyError } from '../../../lib/errors';
import { LOAN_SELECT } from '../../../lib/queries';
import { stockStatus } from '../../../lib/stock';
import { supabase } from '../../../lib/supabase';
import { fromISODate, nextWorkdays, toISODate } from '../../../lib/time';
import { useRealtime } from '../../../lib/useRealtime';
import { colors } from '../../../theme';

export default function ItemScreen() {
  const { id } = useLocalSearchParams();
  const { user, isAdmin } = useAuth();
  const [item, setItem] = useState(null);
  const [loans, setLoans] = useState([]);
  const [usedBy, setUsedBy] = useState([]);
  const [defective, setDefective] = useState(0);

  // Formulario de préstamo
  const [showLoan, setShowLoan] = useState(false);
  const [qty, setQty] = useState(1);
  const dueOptions = nextWorkdays(10).slice(1);
  const [due, setDue] = useState(toISODate(dueOptions[4]));
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    let loansQuery = supabase
      .from('loans')
      .select(LOAN_SELECT)
      .eq('item_id', id)
      .is('returned_at', null)
      .order('loaned_at', { ascending: false });
    // Profesores y alumnos solo ven sus propios préstamos
    if (!isAdmin) loansQuery = loansQuery.eq('user_id', user.id);

    const [it, ln, sm] = await Promise.all([
      supabase.from('item_stock').select('*').eq('id', id).single(),
      loansQuery,
      supabase.from('subject_materials').select('quantity, subject:subjects(id, name, code)').eq('item_id', id),
    ]);
    setItem(it.data);
    setDefective(it.data?.defective ?? 0);
    setLoans(ln.data ?? []);
    setUsedBy(sm.data ?? []);
  }, [id, isAdmin, user.id]);

  useEffect(() => {
    load();
  }, [load]);
  useRealtime(['items', 'loans'], load);

  if (!item) return <Loading />;
  const st = stockStatus(item);

  const requestLoan = async () => {
    setBusy(true);
    const { error } = await supabase.from('loans').insert({
      item_id: item.id,
      user_id: user.id,
      quantity: qty,
      due_date: due,
      notes: notes.trim(),
    });
    setBusy(false);
    if (error) return Alert.alert('No se pudo registrar', friendlyError(error));
    Alert.alert('Préstamo registrado', `${qty} x ${item.name}. Devuélvelo antes del ${fromISODate(due).toLocaleDateString('es-ES')}.`);
    setShowLoan(false);
    setQty(1);
    setNotes('');
  };

  // Marcar unidades como defectuosas (no pueden superar las que no están prestadas)
  const maxDefective = item.quantity - item.on_loan;
  const saveDefective = async () => {
    setBusy(true);
    const { error } = await supabase.from('items').update({ defective }).eq('id', item.id);
    setBusy(false);
    if (error) Alert.alert('Error', friendlyError(error));
  };

  const remove = () =>
    Alert.alert(
      'Eliminar material',
      `¿Eliminar "${item.name}"? También se borrará su historial de préstamos.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase.from('items').delete().eq('id', item.id);
            if (error) Alert.alert('Error', friendlyError(error));
            else router.back();
          },
        },
      ]
    );

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Material' }} />
      <Card>
        <View style={styles.row}>
          <Text style={styles.title}>{item.name}</Text>
          <Badge label={st.label} bg={st.bg} fg={st.fg} />
        </View>
        <Text style={styles.meta}>
          {item.category} · {item.location || 'Sin ubicación'}
        </Text>
        {item.description ? <Text style={styles.text}>{item.description}</Text> : null}
      </Card>

      {/* Desglose del stock */}
      <View style={styles.stats}>
        <Stat label="Total" value={item.quantity} />
        <Stat label="Disponibles" value={item.available} color={st.fg} />
        <Stat label="Prestados" value={item.on_loan} />
        <Stat label="Defectuosos" value={item.defective} color={item.defective ? colors.danger : undefined} />
      </View>
      <Text style={styles.muted}>Stock mínimo: {item.min_stock}. Por debajo se avisa al técnico del laboratorio.</Text>

      {!isAdmin && (
        <>
          {showLoan ? (
            <Card style={{ marginTop: 12 }}>
              <Text style={styles.section}>Pedir préstamo</Text>
              <Stepper label="Cantidad" value={qty} onChange={setQty} min={1} max={Math.max(item.available, 1)} />
              <Text style={styles.label}>Fecha de devolución</Text>
              <DateStrip dates={dueOptions} value={due} onChange={setDue} />
              <Field label="Motivo (opcional)" value={notes} onChangeText={setNotes} placeholder="Práctica, proyecto..." style={{ marginTop: 8 }} />
              <Button title="Confirmar préstamo" onPress={requestLoan} loading={busy} />
              <Button title="Cancelar" variant="ghost" onPress={() => setShowLoan(false)} />
            </Card>
          ) : (
            <Button
              title={item.available > 0 ? 'Pedir préstamo' : 'Sin unidades disponibles'}
              disabled={item.available <= 0}
              onPress={() => setShowLoan(true)}
              style={{ marginTop: 12 }}
            />
          )}
        </>
      )}

      {isAdmin && (
        <Card style={{ marginTop: 12 }}>
          <Text style={styles.section}>Unidades defectuosas</Text>
          <Stepper value={defective} onChange={setDefective} min={0} max={maxDefective} />
          <Text style={styles.muted}>
            Las unidades defectuosas no cuentan como disponibles ni se pueden prestar.
          </Text>
          <Button
            title="Guardar defectuosos"
            variant="secondary"
            onPress={saveDefective}
            disabled={defective === item.defective}
            loading={busy}
            style={{ marginTop: 10 }}
          />
        </Card>
      )}

      <SectionTitle>{isAdmin ? 'Préstamos pendientes' : 'Mis préstamos de este material'}</SectionTitle>
      {loans.length ? loans.map((l) => <LoanCard key={l.id} loan={l} showItem={false} onChanged={load} />) : <Empty text="No hay préstamos pendientes." />}

      <SectionTitle>Lo necesitan las asignaturas</SectionTitle>
      {usedBy.length ? (
        usedBy.map((u) => (
          <Card key={u.subject.id} onPress={() => router.push(`/asignatura/${u.subject.id}`)}>
            <Text style={styles.text}>
              {u.subject.code} · {u.subject.name}: <Text style={{ fontWeight: '700' }}>{u.quantity}</Text> unidades
              {item.available < u.quantity ? '  ⚠ stock insuficiente' : ''}
            </Text>
          </Card>
        ))
      ) : (
        <Empty text="Ninguna asignatura lo tiene en su lista de material." />
      )}

      {isAdmin && (
        <>
          <Button title="Editar material" variant="secondary" onPress={() => router.push(`/material/editar?id=${item.id}`)} style={{ marginTop: 16 }} />
          <Button title="Eliminar material" variant="danger" onPress={remove} style={{ marginTop: 8 }} />
        </>
      )}
    </ScrollView>
  );
}

function Stat({ label, value, color }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, color && { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  title: { fontSize: 20, fontWeight: '700', color: colors.text, flex: 1 },
  meta: { color: colors.muted, marginTop: 4, marginBottom: 4 },
  text: { color: colors.text },
  muted: { color: colors.muted, fontSize: 12 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 4 },
  section: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 10 },
  stats: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  stat: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 11, color: colors.muted },
});
