import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Badge, Button, Card, Empty } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { coverage } from '../../lib/stock';
import { supabase } from '../../lib/supabase';
import { useRealtime } from '../../lib/useRealtime';
import { colors } from '../../theme';

// Asignaturas y si el stock disponible cubre el material que necesitan
export default function SubjectsScreen() {
  const { user, isAdmin } = useAuth();
  const [subjects, setSubjects] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [stockById, setStockById] = useState({});
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [sub, mat, stock] = await Promise.all([
      supabase.from('subjects').select('*, professor:profiles(id, full_name)').order('name'),
      supabase.from('subject_materials').select('*'),
      supabase.from('item_stock').select('id, available'),
    ]);
    setSubjects(sub.data ?? []);
    setMaterials(mat.data ?? []);
    setStockById(Object.fromEntries((stock.data ?? []).map((i) => [i.id, i])));
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useRealtime(['subjects', 'subject_materials', 'items', 'loans'], load);

  return (
    <FlatList
      data={subjects}
      keyExtractor={(s) => String(s.id)}
      contentContainerStyle={{ padding: 16 }}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
      ListHeaderComponent={
        <View style={{ marginBottom: 8 }}>
          <Text style={styles.info}>
            Cada asignatura indica el material que necesita. Se comprueba si hay stock disponible suficiente.
          </Text>
          {isAdmin && <Button small title="Nueva asignatura" onPress={() => router.push('/asignatura/nueva')} />}
        </View>
      }
      ListEmptyComponent={<Empty text="No hay asignaturas." />}
      renderItem={({ item }) => {
        const { rows, missing } = coverage(
          materials.filter((m) => m.subject_id === item.id),
          stockById
        );
        return (
          <Card onPress={() => router.push(`/asignatura/${item.id}`)}>
            <View style={styles.row}>
              <Text style={styles.title}>
                {item.code} · {item.name}
              </Text>
              {rows.length === 0 ? (
                <Badge label="Sin material" bg={colors.border} fg={colors.muted} />
              ) : missing ? (
                <Badge label={`Falta stock (${missing})`} bg={colors.dangerLight} fg={colors.danger} />
              ) : (
                <Badge label="Stock suficiente" bg={colors.successLight} fg="#166534" />
              )}
            </View>
            <Text style={styles.meta}>
              Responsable: {item.professor?.full_name ?? 'sin asignar'}
              {item.professor_id === user.id ? ' (tú)' : ''} · {rows.length} material(es)
            </Text>
          </Card>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  info: { backgroundColor: colors.primaryLight, color: colors.primary, padding: 10, borderRadius: 10, marginBottom: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 16, fontWeight: '700', color: colors.text, flex: 1 },
  meta: { color: colors.muted, marginTop: 4, fontSize: 13 },
});
