import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text } from 'react-native';
import LabMap, { MapLegend } from '../../components/LabMap';
import { Button, Card } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useLab } from '../../context/LabContext';
import { friendlyError } from '../../lib/errors';
import { computeStatuses, countByStatus } from '../../lib/status';
import { supabase } from '../../lib/supabase';
import { formatDate, hasStarted, rangeToStr } from '../../lib/time';
import { useRealtime } from '../../lib/useRealtime';
import { colors } from '../../theme';

// El alumno elige un puesto libre en el plano para una franja de acceso libre
export default function ReserveScreen() {
  const params = useLocalSearchParams();
  const date = params.date;
  const start = Number(params.start);
  const end = Number(params.end);
  const { user, isAlumno } = useAuth();
  const { workstations, brokenIds, capacity } = useLab();
  const [reservations, setReservations] = useState([]);
  const [chosen, setChosen] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('reservations')
      .select('*')
      .eq('date', date)
      .eq('status', 'activa')
      .lt('start_min', end)
      .gt('end_min', start);
    setReservations(data ?? []);
  }, [date, start, end]);

  useEffect(() => {
    load();
  }, [load]);
  useRealtime(['reservations'], load);

  // En una franja de acceso libre no hay clase: solo puede estar reservado o averiado
  const statuses = computeStatuses({ workstations, brokenIds, reservations, start, end });
  const unavailable = new Set(Object.keys(statuses).filter((id) => statuses[id].status !== 'libre'));
  const full = reservations.length >= capacity;
  const started = hasStarted(date, start);

  // Si otro alumno reserva el puesto elegido mientras tanto, deja de estar seleccionado
  const selected = chosen && !unavailable.has(chosen) ? chosen : null;

  const confirm = async () => {
    if (!selected) return;
    // Se vuelve a comprobar al confirmar (la pantalla puede llevar un rato abierta)
    if (hasStarted(date, start)) {
      return Alert.alert('Franja no disponible', 'Esta franja ya ha empezado. Elige otra posterior.');
    }
    setSaving(true);
    const { error } = await supabase.from('reservations').insert({
      student_id: user.id,
      workstation_id: selected,
      date,
      start_min: start,
      end_min: end,
    });
    setSaving(false);
    if (error) return Alert.alert('No se pudo reservar', friendlyError(error));
    Alert.alert('Reserva confirmada', `Puesto ${selected} · ${formatDate(date)} · ${rangeToStr(start, end)}`);
    router.back();
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Card>
        <Text style={styles.title}>{formatDate(date)}</Text>
        <Text style={styles.text}>Franja de acceso libre: {rangeToStr(start, end)}</Text>
        <Text style={styles.muted}>
          Ocupación: {reservations.length}/{capacity}
        </Text>
      </Card>

      {!isAlumno && (
        <Card style={{ backgroundColor: colors.warningLight }}>
          <Text style={styles.text}>Solo los alumnos pueden reservar puestos de acceso libre.</Text>
        </Card>
      )}
      {started && (
        <Card style={{ backgroundColor: colors.dangerLight }}>
          <Text style={{ color: colors.danger, fontWeight: '600' }}>
            Esta franja ya ha empezado: no se puede reservar.
          </Text>
        </Card>
      )}
      {full && (
        <Card style={{ backgroundColor: colors.dangerLight }}>
          <Text style={{ color: colors.danger, fontWeight: '600' }}>Aforo completo para esta franja.</Text>
        </Card>
      )}

      <Text style={styles.label}>Elige un puesto libre (en verde)</Text>
      <LabMap
        statuses={statuses}
        selected={new Set(selected ? [selected] : [])}
        disabledIds={unavailable}
        onPress={isAlumno && !full && !started ? setChosen : undefined}
      />
      <MapLegend counts={countByStatus(statuses)} />

      <Button
        title={selected ? `Reservar puesto ${selected}` : 'Selecciona un puesto'}
        onPress={confirm}
        disabled={!selected || !isAlumno || full || started}
        loading={saving}
        style={{ marginTop: 16 }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, textTransform: 'capitalize' },
  text: { color: colors.text, marginTop: 2 },
  muted: { color: colors.muted, marginTop: 4 },
  label: { fontWeight: '600', color: colors.text, marginTop: 8, marginBottom: 8 },
});
