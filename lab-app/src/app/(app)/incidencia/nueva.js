import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { PRIORITY } from '../../../components/IncidentCard';
import LabMap from '../../../components/LabMap';
import { ChipRow } from '../../../components/Pickers';
import { Button, Field } from '../../../components/ui';
import { useAuth } from '../../../context/AuthContext';
import { friendlyError } from '../../../lib/errors';
import { supabase } from '../../../lib/supabase';
import { colors } from '../../../theme';

const QUICK_TITLES = ['El osciloscopio no funciona', 'Fallo en la fuente de alimentación', 'Generador de funciones averiado', 'Multímetro roto', 'Faltan cables o sondas'];

export default function NewIncidentScreen() {
  const params = useLocalSearchParams();
  const { user, isAdmin } = useAuth();
  const [ws, setWs] = useState(params.ws ?? null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('media');
  // El admin puede abrir directamente un parte de reparación
  const [openPart, setOpenPart] = useState(params.parte === '1');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!ws) return Alert.alert('Falta el puesto', 'Selecciona el puesto en el plano.');
    if (!title.trim()) return Alert.alert('Falta el título', 'Describe brevemente el problema.');
    setSaving(true);
    const { error } = await supabase.from('incidents').insert({
      workstation_id: ws,
      reported_by: user.id,
      title: title.trim(),
      description: description.trim(),
      priority,
      status: isAdmin && openPart ? 'abierta' : 'reportada',
    });
    setSaving(false);
    if (error) return Alert.alert('No se pudo enviar', friendlyError(error));
    Alert.alert(
      isAdmin && openPart ? 'Parte abierto' : 'Incidencia enviada',
      isAdmin && openPart
        ? `El puesto ${ws} queda marcado como averiado.`
        : 'El técnico del laboratorio ha recibido el aviso.'
    );
    router.back();
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: openPart ? 'Abrir parte de reparación' : 'Notificar incidencia' }} />
      <Text style={styles.label}>Puesto {ws ? `seleccionado: ${ws}` : '(pulsa en el plano)'}</Text>
      <LabMap selected={new Set(ws ? [ws] : [])} onPress={setWs} />

      <Text style={[styles.label, { marginTop: 16 }]}>¿Qué ocurre?</Text>
      <ChipRow value={title} onChange={setTitle} options={QUICK_TITLES.map((t) => ({ value: t, label: t }))} />
      <Field value={title} onChangeText={setTitle} placeholder="Título de la incidencia" />
      <Field
        label="Descripción"
        value={description}
        onChangeText={setDescription}
        placeholder="Detalles que ayuden a repararlo"
        multiline
      />

      <Text style={styles.label}>Prioridad</Text>
      <ChipRow
        scroll={false}
        value={priority}
        onChange={setPriority}
        options={Object.entries(PRIORITY).map(([value, p]) => ({ value, label: p.label, color: p.color }))}
      />

      {isAdmin && (
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Abrir parte de reparación</Text>
            <Text style={styles.muted}>El puesto pasa a averiado y se cancelan sus reservas.</Text>
          </View>
          <Switch value={openPart} onValueChange={setOpenPart} />
        </View>
      )}

      <Button
        title={isAdmin && openPart ? 'Abrir parte' : 'Enviar incidencia'}
        variant={isAdmin && openPart ? 'danger' : 'primary'}
        onPress={submit}
        loading={saving}
        style={{ marginTop: 16 }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 6 },
  muted: { color: colors.muted, fontSize: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 12 },
});
