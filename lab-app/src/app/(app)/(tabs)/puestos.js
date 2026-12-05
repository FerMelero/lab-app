import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text } from 'react-native';
import LabMap, { MapLegend } from '../../../components/LabMap';
import { ChipRow, DateStrip } from '../../../components/Pickers';
import { Button, Card, SectionTitle } from '../../../components/ui';
import { useAuth } from '../../../context/AuthContext';
import { useLab } from '../../../context/LabContext';
import { RESERVATION_SELECT, SHIFT_SELECT } from '../../../lib/queries';
import { computeStatuses, countByStatus } from '../../../lib/status';
import { supabase } from '../../../lib/supabase';
import {
  fromISODate,
  isoWeekday,
  minToStr,
  nextWorkdays,
  overlaps,
  rangeToStr,
  timeOptions,
  toISODate,
} from '../../../lib/time';
import { useRealtime } from '../../../lib/useRealtime';
import { colors } from '../../../theme';

// Momento inicial: ahora si el laboratorio está abierto, si no la apertura del próximo día laborable
function initialMoment(open, close) {
  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();
  if (isoWeekday(now) <= 5 && minutes >= open && minutes < close) {
    return { date: toISODate(now), min: Math.floor(minutes / 30) * 30 };
  }
  const days = nextWorkdays(2);
  const first = isoWeekday(now) <= 5 && minutes < open ? days[0] : days.find((d) => toISODate(d) !== toISODate(now));
  return { date: toISODate(first), min: open };
}

export default function WorkstationsScreen() {
  const { isAdmin } = useAuth();
  const { settings, workstations, brokenIds } = useLab();
  const initial = useMemo(() => initialMoment(settings.open_min, settings.close_min), [settings]);
  const [date, setDate] = useState(initial.date);
  const [minute, setMinute] = useState(initial.min);
  const [shifts, setShifts] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [pending, setPending] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const weekday = isoWeekday(fromISODate(date));

  const load = useCallback(async () => {
    const [sh, res, inc] = await Promise.all([
      supabase.from('shifts').select(SHIFT_SELECT).eq('weekday', weekday),
      supabase.from('reservations').select(RESERVATION_SELECT).eq('date', date).eq('status', 'activa'),
      supabase.from('incidents').select('*', { count: 'exact', head: true }).neq('status', 'cerrada'),
    ]);
    setShifts(sh.data ?? []);
    setReservations(res.data ?? []);
    setPending(inc.count ?? 0);
  }, [date, weekday]);

  useEffect(() => {
    load();
  }, [load]);
  useRealtime(['shifts', 'shift_workstations', 'reservations', 'incidents'], load);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const end = minute + 30;
  const statuses = computeStatuses({ workstations, brokenIds, shifts, reservations, start: minute, end });
  const counts = countByStatus(statuses);
  const currentShift = shifts.find((s) => overlaps(s.start_min, s.end_min, minute, end));

  const goNow = () => {
    const m = initialMoment(settings.open_min, settings.close_min);
    setDate(m.date);
    setMinute(m.min);
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <SectionTitle right={<Button small variant="ghost" title="Ahora" onPress={goNow} />}>¿Cuándo?</SectionTitle>
      <DateStrip dates={nextWorkdays(10)} value={date} onChange={setDate} />
      <ChipRow
        value={minute}
        onChange={setMinute}
        options={timeOptions(settings.open_min, settings.close_min - 30).map((m) => ({ value: m, label: minToStr(m) }))}
      />

      <Card style={[styles.banner, currentShift ? styles.bannerClass : styles.bannerFree]}>
        {currentShift ? (
          <Text style={styles.bannerText}>
            Clase: {currentShift.subject?.name} ({currentShift.group_name}) ·{' '}
            {rangeToStr(currentShift.start_min, currentShift.end_min)} · {currentShift.professor?.full_name}
          </Text>
        ) : (
          <Text style={styles.bannerText}>Acceso libre · {rangeToStr(minute, end)}</Text>
        )}
      </Card>

      <LabMap statuses={statuses} onPress={(id) => router.push(`/puesto/${id}?date=${date}&min=${minute}`)} />
      <MapLegend counts={counts} />
      <Text style={styles.hint}>Pulsa un puesto para ver su detalle o notificar una incidencia.</Text>

      <Button
        title={`${isAdmin ? 'Gestionar incidencias y partes' : 'Ver incidencias'}${pending ? ` (${pending} pendientes)` : ''}`}
        variant="secondary"
        onPress={() => router.push('/incidencias')}
        style={{ marginTop: 16 }}
      />
      <Button
        title="Notificar una incidencia"
        variant="ghost"
        onPress={() => router.push('/incidencia/nueva')}
        style={{ marginTop: 6 }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  banner: { marginTop: 8 },
  bannerClass: { backgroundColor: colors.primaryLight },
  bannerFree: { backgroundColor: colors.successLight },
  bannerText: { fontWeight: '600', color: colors.text },
  hint: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 4 },
});
