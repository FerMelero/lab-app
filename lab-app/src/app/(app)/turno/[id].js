import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import LabMap from '../../../components/LabMap';
import { ChipRow } from '../../../components/Pickers';
import { Badge, Button, Card, Field, Loading, SectionTitle } from '../../../components/ui';
import { useAuth } from '../../../context/AuthContext';
import { useLab } from '../../../context/LabContext';
import { friendlyError } from '../../../lib/errors';
import { SHIFT_SELECT } from '../../../lib/queries';
import { supabase } from '../../../lib/supabase';
import { minToStr, overlaps, rangeToStr, timeOptions, WEEKDAYS } from '../../../lib/time';
import { colors } from '../../../theme';

export default function ShiftScreen() {
  const { id } = useLocalSearchParams();
  const isNew = id === 'nuevo';
  const { user, isAdmin, isProfesor } = useAuth();
  const { settings, subjects, professors, workstations } = useLab();

  const [loading, setLoading] = useState(true);
  const [allShifts, setAllShifts] = useState([]);
  const [original, setOriginal] = useState(null);
  const [saving, setSaving] = useState(false);

  // Campos del formulario
  const [subjectId, setSubjectId] = useState(null);
  const [professorId, setProfessorId] = useState(isProfesor ? user.id : null);
  const [group, setGroup] = useState('');
  const [weekday, setWeekday] = useState(1);
  const [start, setStart] = useState(settings.open_min);
  const [end, setEnd] = useState(settings.open_min + 120);
  const [selectedWs, setSelectedWs] = useState(new Set());

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('shifts').select(SHIFT_SELECT);
      setAllShifts(data ?? []);
      if (isNew) {
        // Por defecto el turno ocupa todos los puestos
        setSelectedWs(new Set(workstations.map((w) => w.id)));
      } else {
        const shift = (data ?? []).find((s) => String(s.id) === String(id));
        if (shift) {
          setOriginal(shift);
          setSubjectId(shift.subject_id);
          setProfessorId(shift.professor_id);
          setGroup(shift.group_name);
          setWeekday(shift.weekday);
          setStart(shift.start_min);
          setEnd(shift.end_min);
          setSelectedWs(new Set(shift.shift_workstations.map((x) => x.workstation_id)));
        }
      }
      setLoading(false);
    })();
  }, [id, isNew, workstations]);

  // Permisos: el admin edita todo; el profesor solo sus turnos
  const canEdit = isAdmin || (isProfesor && (isNew || original?.professor_id === user.id));

  // Comprobación de solapamiento antes de enviar (la base de datos también lo impide)
  const conflict = useMemo(
    () =>
      allShifts.find(
        (s) =>
          s.weekday === weekday &&
          String(s.id) !== String(id) &&
          overlaps(s.start_min, s.end_min, start, end)
      ),
    [allShifts, weekday, start, end, id]
  );

  if (loading) return <Loading />;
  if (!isNew && !original) return <Text style={{ padding: 20 }}>Turno no encontrado.</Text>;

  if (!canEdit) return <ShiftDetail shift={original} />;

  const startOptions = timeOptions(settings.open_min, settings.close_min - 30);
  const endOptions = timeOptions(start + 30, settings.close_min);

  const changeStart = (value) => {
    setStart(value);
    if (end <= value) setEnd(Math.min(value + 120, settings.close_min));
  };

  const toggleWs = (wsId) => {
    const next = new Set(selectedWs);
    if (next.has(wsId)) next.delete(wsId);
    else next.add(wsId);
    setSelectedWs(next);
  };

  const save = async () => {
    if (!subjectId) return Alert.alert('Falta la asignatura', 'Elige una asignatura.');
    if (!professorId) return Alert.alert('Falta el profesor', 'Elige el profesor del turno.');
    if (!group.trim()) return Alert.alert('Falta el grupo', 'Indica el grupo (por ejemplo G1).');
    if (selectedWs.size === 0) return Alert.alert('Sin puestos', 'Asigna al menos un puesto al turno.');
    if (conflict) {
      return Alert.alert(
        'Solapamiento',
        `Coincide con ${conflict.subject?.name} (${conflict.group_name}) de ${rangeToStr(conflict.start_min, conflict.end_min)}.`
      );
    }

    setSaving(true);
    const row = {
      subject_id: subjectId,
      professor_id: professorId,
      group_name: group.trim(),
      weekday,
      start_min: start,
      end_min: end,
    };
    const query = isNew
      ? supabase.from('shifts').insert(row).select().single()
      : supabase.from('shifts').update(row).eq('id', id).select().single();
    const { data: saved, error } = await query;
    if (error) {
      setSaving(false);
      return Alert.alert('No se pudo guardar', friendlyError(error));
    }

    // Puestos asignados: se reemplaza la lista completa
    await supabase.from('shift_workstations').delete().eq('shift_id', saved.id);
    const { error: wsError } = await supabase
      .from('shift_workstations')
      .insert([...selectedWs].map((wsId) => ({ shift_id: saved.id, workstation_id: wsId })));
    setSaving(false);
    if (wsError) return Alert.alert('Error al asignar puestos', friendlyError(wsError));
    router.back();
  };

  const remove = () => {
    Alert.alert('Eliminar turno', '¿Seguro que quieres eliminar este turno?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('shifts').delete().eq('id', id);
          if (error) Alert.alert('Error', friendlyError(error));
          else router.back();
        },
      },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: isNew ? 'Nuevo turno' : 'Editar turno' }} />

      <Text style={styles.label}>Asignatura</Text>
      <ChipRow
        scroll={false}
        value={subjectId}
        onChange={setSubjectId}
        options={subjects.map((s) => ({ value: s.id, label: `${s.code} · ${s.name}` }))}
      />

      <Text style={styles.label}>Profesor</Text>
      {isAdmin ? (
        <ChipRow
          scroll={false}
          value={professorId}
          onChange={setProfessorId}
          options={professors.map((p) => ({ value: p.id, label: p.full_name }))}
        />
      ) : (
        <Text style={styles.value}>{professors.find((p) => p.id === professorId)?.full_name ?? 'Tú'}</Text>
      )}

      <Field label="Grupo" value={group} onChangeText={setGroup} placeholder="G1, G2..." autoCapitalize="characters" />

      <Text style={styles.label}>Día</Text>
      <ChipRow
        scroll={false}
        value={weekday}
        onChange={setWeekday}
        options={WEEKDAYS.map((d, i) => ({ value: i + 1, label: d }))}
      />

      <Text style={styles.label}>Hora de inicio</Text>
      <ChipRow value={start} onChange={changeStart} options={startOptions.map((m) => ({ value: m, label: minToStr(m) }))} />
      <Text style={styles.label}>Hora de fin</Text>
      <ChipRow value={end} onChange={setEnd} options={endOptions.map((m) => ({ value: m, label: minToStr(m) }))} />

      <Card style={[styles.summary, conflict && { backgroundColor: colors.dangerLight }]}>
        <Text style={styles.summaryText}>
          {WEEKDAYS[weekday - 1]} · {rangeToStr(start, end)} ({(end - start) / 60} h)
        </Text>
        {conflict ? (
          <Text style={{ color: colors.danger, marginTop: 4 }}>
            ⚠ Se solapa con {conflict.subject?.code} {conflict.group_name} ({rangeToStr(conflict.start_min, conflict.end_min)})
          </Text>
        ) : (
          <Text style={{ color: colors.success, marginTop: 4 }}>✓ Sin solapamientos</Text>
        )}
      </Card>

      <SectionTitle
        right={
          <View style={{ flexDirection: 'row' }}>
            <Button small variant="ghost" title="Todos" onPress={() => setSelectedWs(new Set(workstations.map((w) => w.id)))} />
            <Button small variant="ghost" title="Ninguno" onPress={() => setSelectedWs(new Set())} />
          </View>
        }
      >
        Puestos ({selectedWs.size})
      </SectionTitle>
      <LabMap selected={selectedWs} onPress={toggleWs} />

      <Button title={isNew ? 'Crear turno' : 'Guardar cambios'} onPress={save} loading={saving} style={{ marginTop: 20 }} />
      {!isNew && <Button title="Eliminar turno" variant="danger" onPress={remove} style={{ marginTop: 10 }} />}
    </ScrollView>
  );
}

/** Vista de solo lectura (alumnos, o profesores viendo turnos de otros) */
function ShiftDetail({ shift }) {
  const ids = new Set(shift.shift_workstations.map((x) => x.workstation_id));
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: 'Turno' }} />
      <Card>
        <Text style={styles.title}>{shift.subject?.name}</Text>
        <Badge label={`Grupo ${shift.group_name}`} />
        <Text style={styles.value}>
          {WEEKDAYS[shift.weekday - 1]} · {rangeToStr(shift.start_min, shift.end_min)}
        </Text>
        <Text style={styles.value}>Profesor: {shift.professor?.full_name}</Text>
      </Card>
      <SectionTitle>Puestos asignados ({ids.size})</SectionTitle>
      <LabMap selected={ids} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginTop: 8, marginBottom: 4 },
  value: { color: colors.text, fontSize: 15, marginTop: 6, marginBottom: 6 },
  title: { fontSize: 20, fontWeight: '700', color: colors.text, marginBottom: 6 },
  summary: { marginTop: 12, backgroundColor: colors.successLight },
  summaryText: { fontWeight: '700', color: colors.text },
});
