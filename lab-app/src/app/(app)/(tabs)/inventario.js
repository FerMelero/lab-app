import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChipRow } from '../../../components/Pickers';
import { Badge, Button, Card, Empty, Field } from '../../../components/ui';
import { useAuth } from '../../../context/AuthContext';
import { stockStatus } from '../../../lib/stock';
import { supabase } from '../../../lib/supabase';
import { useRealtime } from '../../../lib/useRealtime';
import { colors } from '../../../theme';

const STATUS_FILTERS = [
  { value: 'todos', label: 'Todos' },
  { value: 'disponible', label: 'Disponibles' },
  { value: 'bajo', label: 'Stock bajo' },
  { value: 'defectuosos', label: 'Con defectuosos' },
];

export default function InventoryScreen() {
  const { isAdmin } = useAuth();
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('todas');
  const [status, setStatus] = useState('todos');
  const [refreshing, setRefreshing] = useState(false);

  // item_stock es una vista que calcula prestados, disponibles y stock bajo
  const load = useCallback(async () => {
    const { data } = await supabase.from('item_stock').select('*').order('category').order('name');
    setItems(data ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useRealtime(['items', 'loans'], load);

  const categories = useMemo(() => [...new Set(items.map((i) => i.category))].sort(), [items]);

  const q = search.trim().toLowerCase();
  const filtered = items.filter((i) => {
    if (category !== 'todas' && i.category !== category) return false;
    if (status === 'disponible' && i.available <= 0) return false;
    if (status === 'bajo' && !i.low_stock) return false;
    if (status === 'defectuosos' && i.defective === 0) return false;
    if (q && !`${i.name} ${i.location} ${i.description}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const lowCount = items.filter((i) => i.low_stock).length;

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={filtered}
        keyExtractor={(i) => String(i.id)}
        contentContainerStyle={{ padding: 16, paddingBottom: 90 }}
        refreshing={refreshing}
        onRefresh={async () => {
          setRefreshing(true);
          await load();
          setRefreshing(false);
        }}
        ListHeaderComponent={
          <View>
            <View style={styles.shortcuts}>
              <Button small variant="secondary" title={isAdmin ? 'Préstamos' : 'Mis préstamos'} onPress={() => router.push('/prestamos')} style={{ flex: 1 }} />
              <Button small variant="secondary" title="Material por asignatura" onPress={() => router.push('/asignaturas')} style={{ flex: 1 }} />
            </View>
            {lowCount > 0 && (
              <Pressable onPress={() => setStatus('bajo')} style={styles.alert}>
                <Ionicons name="warning-outline" size={18} color="#92400E" />
                <Text style={styles.alertText}>
                  {lowCount} material(es) con stock bajo. Pulsa para verlos.
                </Text>
              </Pressable>
            )}
            <Field placeholder="Buscar por nombre, ubicación..." value={search} onChangeText={setSearch} style={{ marginBottom: 6 }} />
            <ChipRow
              value={category}
              onChange={setCategory}
              options={[{ value: 'todas', label: 'Todas' }, ...categories.map((c) => ({ value: c, label: c }))]}
            />
            <ChipRow value={status} onChange={setStatus} options={STATUS_FILTERS} />
            <Text style={styles.count}>{filtered.length} de {items.length} materiales</Text>
          </View>
        }
        ListEmptyComponent={<Empty text="No hay materiales con estos filtros." />}
        renderItem={({ item }) => {
          const st = stockStatus(item);
          return (
            <Card onPress={() => router.push(`/material/${item.id}`)}>
              <View style={styles.row}>
                <Text style={styles.name} numberOfLines={2}>
                  {item.name}
                </Text>
                <Badge label={st.label} bg={st.bg} fg={st.fg} />
              </View>
              <Text style={styles.meta}>
                {item.category} · {item.location || 'Sin ubicación'}
              </Text>
              <View style={styles.numbers}>
                <Text style={styles.available}>
                  <Text style={{ fontWeight: '800' }}>{item.available}</Text> disponibles de {item.quantity}
                </Text>
                {item.on_loan > 0 && <Text style={styles.small}>{item.on_loan} prestados</Text>}
                {item.defective > 0 && <Text style={[styles.small, { color: colors.danger }]}>{item.defective} defectuosos</Text>}
              </View>
            </Card>
          );
        }}
      />
      {isAdmin && (
        <Pressable style={styles.fab} onPress={() => router.push('/material/editar')} accessibilityLabel="Nuevo material">
          <Ionicons name="add" size={30} color="#fff" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  shortcuts: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.warningLight,
    padding: 10,
    borderRadius: 10,
    marginBottom: 10,
  },
  alertText: { color: '#92400E', fontWeight: '600', flex: 1 },
  count: { color: colors.muted, fontSize: 12, marginBottom: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  name: { fontSize: 16, fontWeight: '700', color: colors.text, flex: 1 },
  meta: { color: colors.muted, marginTop: 2 },
  numbers: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 6, alignItems: 'baseline' },
  available: { color: colors.text },
  small: { color: colors.muted, fontSize: 13 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
});
