import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import IncidentCard from '../../../components/IncidentCard';
import { Badge, Button, Card, Empty, SectionTitle } from '../../../components/ui';
import { useAuth } from '../../../context/AuthContext';
import { useLab } from '../../../context/LabContext';
import { INCIDENT_SELECT, RESERVATION_SELECT, SHIFT_SELECT } from '../../../lib/queries';
import { computeStatuses } from '../../../lib/status';
import { supabase } from '../../../lib/supabase';
import { formatDate, fromISODate, isoWeekday, rangeToStr, toISODate } from '../../../lib/time';
import { useRealtime } from '../../../lib/useRealtime';
import { colors, stationColors } from '../../../theme';

const ZONES = {
  A: 'Mesa junto a la pared',
  B: 'Mesa central (lado izquierdo)',
  C: 'Mesa central (lado derecho)',
  D: 'Frente a la mesa central',
};

export default function WorkstationScreen() {
  const params = useLocalSearchParams();
  const id = params.id;
  const date = params.date ?? toISODate(new Date());
  const minute = Number(params.min ?? 540);
  const { isAdmin, isAlumno } = useAuth();
  const { workstations, brokenIds } = useLab();
  const ws = workstations.find((w) => w.id === id);

  const [shifts, setShifts] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [incidents, setIncidents] = useState([]);

  const weekday = isoWeekday(fromISODate(date));

  const load = useCallback(async () => {
    const [sh, res, inc] = await Promise.all([
      supabase.from('shifts').select(SHIFT_SELECT).eq('weekday', weekday).order('start_min'),
      supabase
        .from('reservations')
        .select(RESERVATION_SELECT)
        .eq('date', date)
        .eq('workstation_id', id)
        .eq('status', 'activa')
        .order('start_min'),
      supabase.from('incidents').select(INCIDENT_SELECT).eq('workstation_id', id).order('created_at', { ascending: false }),
    ]);
    // Solo los turnos que tienen asignado este puesto
    setShifts((sh.data ?? []).filter((s) => s.shift_workstations.some((x) => x.workstation_id === id)));
    setReservations(res.data ?? []);
    setIncidents(inc.data ?? []);
  }, [id, date, weekday]);

  useEffect(() => {
    load();
  }, [load]);
  useRealtime(['incidents', 'reservations'], load);

  if (!ws) return <Empty text="Puesto no encontrado." />;

  const status = computeStatuses({
    workstations: [ws],
    brokenIds,
    shifts,
    reservations,
    start: minute,
    end: minute + 30,
  })[id];
  const palette = stationColors[status.status];

  // Agenda del día: clases y reservas ordenadas por hora
  const agenda = [
    ...shifts.map((s) => ({
      key: `s${s.id}`,
      start: s.start_min,
      end: s.end_min,
      text: `Clase ${s.subject?.code} ${s.group_name} · ${s.professor?.full_name}`,
      color: stationColors.ocupado,
    })),
    ...reservations.map((r) => ({
      key: `r${r.id}`,
      start: r.start_min,
      end: r.end_min,
      text: isAlumno ? 'Reservado (acceso libre)' : `Reserva de ${r.student?.full_name}`,
      color: stationColors.reservado,
    })),
  ].sort((a, b) => a.start - b.start);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: `Puesto ${id}` }} />
      <Card>
        <View style={styles.header}>
          <View style={[styles.bigStation, { backgroundColor: palette.bg }]}>
            <Text style={[styles.bigText, { color: palette.fg }]}>{id}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.zone}>{ZONES[ws.zone]}</Text>
            <Badge label={palette.label} bg={palette.bg} fg={palette.fg} />
            <Text style={styles.muted}>
              {formatDate(date)}, {rangeToStr(minute, minute + 30)}
            </Text>
          </View>
        </View>
        <Text style={styles.label}>Equipamiento</Text>
        <Text style={styles.text}>{ws.equipment || 'Sin especificar'}</Text>
      </Card>

      <SectionTitle>Agenda del día</SectionTitle>
      {brokenIds.has(id) ? (
        <Card style={{ backgroundColor: colors.dangerLight }}>
          <Text style={{ color: colors.danger, fontWeight: '600' }}>
            Puesto averiado: no admite reservas hasta que se cierre el parte de reparación.
          </Text>
        </Card>
      ) : null}
      {agenda.length ? (
        agenda.map((a) => (
          <View key={a.key} style={[styles.agendaItem, { borderLeftColor: a.color.fg, backgroundColor: a.color.bg }]}>
            <Text style={styles.agendaTime}>{rangeToStr(a.start, a.end)}</Text>
            <Text style={styles.text}>{a.text}</Text>
          </View>
        ))
      ) : (
        <Empty text="Sin clases ni reservas ese día." />
      )}

      <Button
        title="Notificar incidencia en este puesto"
        onPress={() => router.push(`/incidencia/nueva?ws=${id}`)}
        style={{ marginTop: 12 }}
      />
      {isAdmin && (
        <Button
          title="Abrir parte de reparación"
          variant="danger"
          onPress={() => router.push(`/incidencia/nueva?ws=${id}&parte=1`)}
          style={{ marginTop: 8 }}
        />
      )}

      <SectionTitle>Historial de incidencias</SectionTitle>
      {incidents.length ? (
        incidents.map((i) => <IncidentCard key={i.id} incident={i} />)
      ) : (
        <Empty text="Este puesto no tiene incidencias." />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  header: { flexDirection: 'row', gap: 14, alignItems: 'center', marginBottom: 10 },
  bigStation: { width: 70, height: 70, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  bigText: { fontSize: 24, fontWeight: '800' },
  zone: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 4 },
  muted: { color: colors.muted, marginTop: 4, fontSize: 13 },
  label: { fontWeight: '700', color: colors.text, marginTop: 4 },
  text: { color: colors.text },
  agendaItem: { borderLeftWidth: 4, borderRadius: 8, padding: 10, marginBottom: 8 },
  agendaTime: { fontWeight: '700', color: colors.text },
});
