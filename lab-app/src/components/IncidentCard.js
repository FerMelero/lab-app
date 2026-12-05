import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';
import { Badge, Card } from './ui';

export const INCIDENT_STATUS = {
  reportada: { label: 'Notificada', bg: '#E0E7FF', fg: '#3730A3' },
  abierta: { label: 'Parte abierto', bg: colors.dangerLight, fg: colors.danger },
  en_reparacion: { label: 'En reparación', bg: colors.warningLight, fg: '#92400E' },
  cerrada: { label: 'Cerrada', bg: colors.successLight, fg: '#166534' },
};

export const PRIORITY = {
  baja: { label: 'Baja', color: colors.muted },
  media: { label: 'Media', color: colors.warning },
  alta: { label: 'Alta', color: colors.danger },
};

export default function IncidentCard({ incident, showStation = false }) {
  const st = INCIDENT_STATUS[incident.status];
  return (
    <Card onPress={() => router.push(`/incidencia/${incident.id}`)}>
      <View style={styles.row}>
        <Badge label={st.label} bg={st.bg} fg={st.fg} />
        <Text style={[styles.priority, { color: PRIORITY[incident.priority].color }]}>
          Prioridad {PRIORITY[incident.priority].label.toLowerCase()}
        </Text>
      </View>
      <Text style={styles.title}>
        {showStation ? `${incident.workstation_id} · ` : ''}
        {incident.title}
      </Text>
      <Text style={styles.meta}>
        {incident.reporter?.full_name} · {new Date(incident.created_at).toLocaleDateString('es-ES')}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  priority: { fontSize: 12, fontWeight: '700' },
  title: { fontSize: 16, fontWeight: '600', color: colors.text, marginTop: 6 },
  meta: { color: colors.muted, fontSize: 12, marginTop: 2 },
});
