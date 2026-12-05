import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { INCIDENT_STATUS, PRIORITY } from '../../../components/IncidentCard';
import { Badge, Button, Card, Field, Loading, SectionTitle } from '../../../components/ui';
import { useAuth } from '../../../context/AuthContext';
import { friendlyError } from '../../../lib/errors';
import { INCIDENT_SELECT } from '../../../lib/queries';
import { supabase } from '../../../lib/supabase';
import { colors } from '../../../theme';

// Flujo del parte: notificada -> parte abierto -> en reparación -> cerrada
const FLOW = ['reportada', 'abierta', 'en_reparacion', 'cerrada'];

export default function IncidentScreen() {
  const { id } = useLocalSearchParams();
  const { isAdmin } = useAuth();
  const [incident, setIncident] = useState(null);
  const [resolution, setResolution] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from('incidents').select(INCIDENT_SELECT).eq('id', id).single();
    setIncident(data);
    setResolution(data?.resolution ?? '');
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (!incident) return <Loading />;

  const st = INCIDENT_STATUS[incident.status];
  const step = FLOW.indexOf(incident.status);

  const setStatus = async (status) => {
    if (status === 'cerrada' && !resolution.trim()) {
      return Alert.alert('Falta la resolución', 'Indica qué se ha hecho para cerrar el parte.');
    }
    setBusy(true);
    const { error } = await supabase
      .from('incidents')
      .update({ status, resolution: resolution.trim() })
      .eq('id', id);
    setBusy(false);
    if (error) Alert.alert('Error', friendlyError(error));
    else load();
  };

  const remove = () =>
    Alert.alert('Eliminar incidencia', '¿Eliminarla definitivamente?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('incidents').delete().eq('id', id);
          if (error) Alert.alert('Error', friendlyError(error));
          else router.back();
        },
      },
    ]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: `Incidencia #${incident.id}` }} />
      <Card>
        <View style={styles.row}>
          <Badge label={st.label} bg={st.bg} fg={st.fg} />
          <Text style={{ color: PRIORITY[incident.priority].color, fontWeight: '700' }}>
            Prioridad {PRIORITY[incident.priority].label.toLowerCase()}
          </Text>
        </View>
        <Text style={styles.title}>{incident.title}</Text>
        <Text style={styles.text}>Puesto {incident.workstation_id}</Text>
        {incident.description ? <Text style={[styles.text, { marginTop: 8 }]}>{incident.description}</Text> : null}
        <Text style={styles.meta}>
          Notificada por {incident.reporter?.full_name} el {new Date(incident.created_at).toLocaleString('es-ES')}
        </Text>
        {incident.closed_at && (
          <Text style={styles.meta}>Cerrada el {new Date(incident.closed_at).toLocaleString('es-ES')}</Text>
        )}
      </Card>

      {/* Progreso del parte */}
      <View style={styles.steps}>
        {FLOW.map((s, i) => (
          <View key={s} style={styles.step}>
            <View style={[styles.dot, i <= step && { backgroundColor: colors.primary }]} />
            <Text style={[styles.stepText, i <= step && { color: colors.primary, fontWeight: '700' }]}>
              {INCIDENT_STATUS[s].label}
            </Text>
          </View>
        ))}
      </View>

      {incident.resolution && !isAdmin ? (
        <Card>
          <Text style={styles.label}>Resolución</Text>
          <Text style={styles.text}>{incident.resolution}</Text>
        </Card>
      ) : null}

      {isAdmin && (
        <>
          <SectionTitle>Gestión del parte</SectionTitle>
          <Field
            label="Notas de reparación / resolución"
            value={resolution}
            onChangeText={setResolution}
            placeholder="Qué se ha revisado o reparado"
            multiline
          />
          {incident.status === 'reportada' && (
            <Button title="Abrir parte de reparación" variant="danger" onPress={() => setStatus('abierta')} loading={busy} />
          )}
          {incident.status === 'abierta' && (
            <Button title="Marcar en reparación" onPress={() => setStatus('en_reparacion')} loading={busy} />
          )}
          {incident.status !== 'cerrada' && (
            <Button
              title={incident.status === 'reportada' ? 'Descartar (cerrar sin parte)' : 'Cerrar parte: reparado'}
              variant="secondary"
              onPress={() => setStatus('cerrada')}
              loading={busy}
              style={{ marginTop: 8 }}
            />
          )}
          {incident.status === 'cerrada' && (
            <Button title="Reabrir parte" variant="secondary" onPress={() => setStatus('abierta')} loading={busy} />
          )}
          <Button title="Eliminar incidencia" variant="ghost" onPress={remove} style={{ marginTop: 8 }} />
          <Text style={styles.hint}>
            Mientras el parte está abierto o en reparación, el puesto aparece como averiado y no admite reservas.
          </Text>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '700', color: colors.text, marginTop: 8 },
  text: { color: colors.text, fontSize: 15 },
  meta: { color: colors.muted, fontSize: 12, marginTop: 8 },
  label: { fontWeight: '700', color: colors.text, marginBottom: 4 },
  steps: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 12 },
  step: { flex: 1, alignItems: 'center' },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.border, marginBottom: 4 },
  stepText: { fontSize: 11, color: colors.muted, textAlign: 'center' },
  hint: { color: colors.muted, fontSize: 12, marginTop: 12, textAlign: 'center' },
});
