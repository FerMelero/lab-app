import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DateStrip } from '../../../components/Pickers';
import { Badge, Button, Card, Empty, SectionTitle } from '../../../components/ui';
import { useAuth } from '../../../context/AuthContext';
import { useLab } from '../../../context/LabContext';
import { friendlyError } from '../../../lib/errors';
import { RESERVATION_SELECT } from '../../../lib/queries';
import { supabase } from '../../../lib/supabase';
import {
  formatDate,
  freeSlots,
  fromISODate,
  hasStarted,
  isoWeekday,
  nextWorkdays,
  overlaps,
  rangeToStr,
  toISODate,
} from '../../../lib/time';
import { useRealtime } from '../../../lib/useRealtime';
import { colors } from '../../../theme';

export default function FreeAccessScreen() {
  const { user, isAdmin, isAlumno } = useAuth();
  const { settings, capacity, updateCapacity, workstations, brokenIds } = useLab();
  const days = nextWorkdays(10);
  const [selectedDate, setDate] = useState(toISODate(days[0]));
  // Si la app lleva abierta desde otro día, nunca se queda en una fecha pasada
  const firstDay = toISODate(days[0]);
  const date = selectedDate < firstDay ? firstDay : selectedDate;
  const [dayShifts, setDayShifts] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [myReservations, setMyReservations] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const weekday = isoWeekday(fromISODate(date));

  const load = useCallback(async () => {
    const today = toISODate(new Date());
    const [sh, res, mine] = await Promise.all([
      supabase.from('shifts').select('start_min, end_min').eq('weekday', weekday),
      supabase.from('reservations').select(RESERVATION_SELECT).eq('date', date).eq('status', 'activa'),
      isAlumno
        ? supabase
            .from('reservations')
            .select('*')
            .eq('student_id', user.id)
            .eq('status', 'activa')
            .gte('date', today)
            .order('date')
            .order('start_min')
        : Promise.resolve({ data: [] }),
    ]);
    setDayShifts(sh.data ?? []);
    setReservations(res.data ?? []);
    // Las reservas que ya han terminado no se muestran
    setMyReservations((mine.data ?? []).filter((r) => !hasStarted(r.date, r.end_min)));
  }, [date, weekday, isAlumno, user.id]);

  useEffect(() => {
    load();
  }, [load]);
  useRealtime(['reservations', 'shifts'], load);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // Franjas libres del día: las terminadas no se muestran y las que ya han empezado no se pueden reservar
  const slots = freeSlots(dayShifts, settings).filter((s) => !hasStarted(date, s.end_min));

  const cancel = (reservation) => {
    Alert.alert(
      'Cancelar reserva',
      `¿Cancelar la reserva del puesto ${reservation.workstation_id} (${rangeToStr(reservation.start_min, reservation.end_min)})?`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Cancelar reserva',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase
              .from('reservations')
              .update({ status: 'cancelada' })
              .eq('id', reservation.id);
            if (error) Alert.alert('Error', friendlyError(error));
            else load();
          },
        },
      ]
    );
  };

  const changeCapacity = async (delta) => {
    const next = settings.max_capacity + delta;
    if (next < 1 || next > workstations.length) return;
    const { error } = await updateCapacity(next);
    if (error) Alert.alert('Error', friendlyError(error));
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {isAlumno && (
        <>
          <SectionTitle>Mis reservas</SectionTitle>
          {myReservations.length ? (
            myReservations.map((r) => (
              <Card key={r.id} style={styles.myRes}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.myResTitle}>Puesto {r.workstation_id}</Text>
                  <Text style={styles.text}>
                    {formatDate(r.date)} · {rangeToStr(r.start_min, r.end_min)}
                  </Text>
                </View>
                <Button small title="Cancelar" variant="secondary" onPress={() => cancel(r)} />
              </Card>
            ))
          ) : (
            <Text style={styles.muted}>No tienes reservas activas.</Text>
          )}
        </>
      )}

      {isAdmin && (
        <Card style={styles.capacity}>
          <View style={{ flex: 1 }}>
            <Text style={styles.myResTitle}>Aforo máximo: {settings.max_capacity}</Text>
            <Text style={styles.muted}>
              Efectivo: {capacity} ({brokenIds.size} puesto(s) averiado(s))
            </Text>
          </View>
          <Button small title="−" variant="secondary" onPress={() => changeCapacity(-1)} />
          <Button small title="+" variant="secondary" onPress={() => changeCapacity(1)} style={{ marginLeft: 8 }} />
        </Card>
      )}

      <SectionTitle>Franjas libres</SectionTitle>
      <DateStrip dates={days} value={date} onChange={setDate} />
      <Text style={styles.date}>{formatDate(date)}</Text>

      {slots.length === 0 ? (
        <Empty text="No quedan franjas libres este día." />
      ) : (
        slots.map((slot) => {
          const inSlot = reservations.filter((r) => overlaps(r.start_min, r.end_min, slot.start_min, slot.end_min));
          const taken = inSlot.length;
          const full = taken >= capacity;
          const started = hasStarted(date, slot.start_min); // franja en curso: ya no se puede reservar
          const mine = inSlot.find((r) => r.student_id === user.id);
          const key = `${slot.start_min}`;
          const ratio = capacity ? Math.min(taken / capacity, 1) : 1;
          return (
            <Card key={key} onPress={isAlumno ? undefined : () => setExpanded(expanded === key ? null : key)}>
              <View style={styles.slotHeader}>
                <Text style={styles.slotTime}>{rangeToStr(slot.start_min, slot.end_min)}</Text>
                {mine ? (
                  <Badge label={`Tu puesto: ${mine.workstation_id}`} bg={colors.successLight} fg={colors.success} />
                ) : started ? (
                  <Badge label="En curso" bg={colors.border} fg={colors.muted} />
                ) : full ? (
                  <Badge label="Completo" bg={colors.dangerLight} fg={colors.danger} />
                ) : (
                  <Badge label={`${capacity - taken} plazas libres`} />
                )}
              </View>
              <View style={styles.bar}>
                <View
                  style={[
                    styles.barFill,
                    { width: `${ratio * 100}%`, backgroundColor: full ? colors.danger : colors.primary },
                  ]}
                />
              </View>
              <Text style={styles.muted}>
                Ocupación: {taken}/{capacity}
              </Text>

              {isAlumno &&
                (mine ? (
                  <Button small title="Cancelar mi reserva" variant="secondary" onPress={() => cancel(mine)} style={styles.slotBtn} />
                ) : (
                  <Button
                    small
                    title={started ? 'Ya ha empezado' : 'Reservar puesto'}
                    disabled={full || started}
                    onPress={() =>
                      router.push(`/reserva?date=${date}&start=${slot.start_min}&end=${slot.end_min}`)
                    }
                    style={styles.slotBtn}
                  />
                ))}

              {!isAlumno && expanded === key && (
                <View style={{ marginTop: 8 }}>
                  {inSlot.length === 0 ? (
                    <Text style={styles.muted}>Sin reservas.</Text>
                  ) : (
                    inSlot.map((r) => (
                      <View key={r.id} style={styles.resRow}>
                        <Text style={styles.text}>
                          {r.workstation_id} · {r.student?.full_name}
                        </Text>
                        {isAdmin && <Button small title="Cancelar" variant="ghost" onPress={() => cancel(r)} />}
                      </View>
                    ))
                  )}
                </View>
              )}
            </Card>
          );
        })
      )}
      {!isAlumno && <Text style={styles.hint}>Pulsa una franja para ver quién ha reservado.</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  text: { color: colors.text },
  muted: { color: colors.muted, fontSize: 13, marginTop: 4 },
  date: { color: colors.muted, marginVertical: 8, textTransform: 'capitalize' },
  myRes: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.successLight },
  myResTitle: { fontWeight: '700', color: colors.text, fontSize: 15 },
  capacity: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  slotHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  slotTime: { fontSize: 17, fontWeight: '700', color: colors.text },
  bar: { height: 8, backgroundColor: colors.border, borderRadius: 4, marginTop: 10, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  slotBtn: { marginTop: 10 },
  resRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 2 },
  hint: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 4 },
});
