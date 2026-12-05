import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import IncidentCard from '../../components/IncidentCard';
import { ChipRow } from '../../components/Pickers';
import { Button, Empty } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { INCIDENT_SELECT } from '../../lib/queries';
import { supabase } from '../../lib/supabase';
import { useRealtime } from '../../lib/useRealtime';

const FILTERS = [
  { value: 'pendientes', label: 'Pendientes' },
  { value: 'reportada', label: 'Notificadas' },
  { value: 'abierta', label: 'Partes abiertos' },
  { value: 'en_reparacion', label: 'En reparación' },
  { value: 'cerrada', label: 'Cerradas' },
  { value: 'mias', label: 'Mías' },
  { value: 'todas', label: 'Todas' },
];

export default function IncidentsScreen() {
  const { user } = useAuth();
  const [filter, setFilter] = useState('pendientes');
  const [incidents, setIncidents] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    let query = supabase.from('incidents').select(INCIDENT_SELECT).order('created_at', { ascending: false });
    if (filter === 'pendientes') query = query.neq('status', 'cerrada');
    else if (filter === 'mias') query = query.eq('reported_by', user.id);
    else if (filter !== 'todas') query = query.eq('status', filter);
    const { data } = await query;
    setIncidents(data ?? []);
  }, [filter, user.id]);

  useEffect(() => {
    load();
  }, [load]);
  useRealtime(['incidents'], load);

  return (
    <FlatList
      data={incidents}
      keyExtractor={(i) => String(i.id)}
      contentContainerStyle={{ padding: 16 }}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
      ListHeaderComponent={
        <View style={{ marginBottom: 8 }}>
          <ChipRow options={FILTERS} value={filter} onChange={setFilter} />
          <Button title="Notificar incidencia" small onPress={() => router.push('/incidencia/nueva')} style={{ marginTop: 6 }} />
        </View>
      }
      ListEmptyComponent={<Empty text="No hay incidencias con este filtro." />}
      renderItem={({ item }) => <IncidentCard incident={item} showStation />}
    />
  );
}
