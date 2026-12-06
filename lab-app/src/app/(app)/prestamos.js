import { Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import LoanCard from '../../components/LoanCard';
import { ChipRow } from '../../components/Pickers';
import { Empty, Field } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { LOAN_SELECT } from '../../lib/queries';
import { supabase } from '../../lib/supabase';
import { toISODate } from '../../lib/time';
import { useRealtime } from '../../lib/useRealtime';
import { colors } from '../../theme';

const FILTERS = [
  { value: 'pendientes', label: 'Pendientes' },
  { value: 'vencidos', label: 'Vencidos' },
  { value: 'devueltos', label: 'Devueltos' },
  { value: 'todos', label: 'Todos' },
];

export default function LoansScreen() {
  const { user, isAdmin } = useAuth();
  const [filter, setFilter] = useState('pendientes');
  const [loans, setLoans] = useState([]);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    let query = supabase.from('loans').select(LOAN_SELECT).order('loaned_at', { ascending: false });
    if (!isAdmin) query = query.eq('user_id', user.id);
    if (filter === 'pendientes') query = query.is('returned_at', null);
    if (filter === 'vencidos') query = query.is('returned_at', null).lt('due_date', toISODate(new Date()));
    if (filter === 'devueltos') query = query.not('returned_at', 'is', null);
    const { data } = await query;
    setLoans(data ?? []);
  }, [filter, isAdmin, user.id]);

  useEffect(() => {
    load();
  }, [load]);
  useRealtime(['loans'], load);

  const q = search.trim().toLowerCase();
  const visible = loans.filter(
    (l) => !q || `${l.item?.name} ${l.user?.full_name}`.toLowerCase().includes(q)
  );
  const pendingUnits = loans.filter((l) => !l.returned_at).reduce((sum, l) => sum + l.quantity, 0);

  return (
    <>
      <Stack.Screen options={{ title: isAdmin ? 'Préstamos' : 'Mis préstamos' }} />
      <FlatList
      data={visible}
      keyExtractor={(l) => String(l.id)}
      contentContainerStyle={{ padding: 16 }}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
      ListHeaderComponent={
        <View>
          {!isAdmin && (
            <Text style={styles.info}>Para pedir material, ábrelo en el Inventario y pulsa «Pedir préstamo».</Text>
          )}
          <Field
            placeholder={isAdmin ? 'Buscar por material o persona' : 'Buscar material'}
            value={search}
            onChangeText={setSearch}
            style={{ marginBottom: 6 }}
          />
          <ChipRow options={FILTERS} value={filter} onChange={setFilter} />
          {filter !== 'devueltos' && pendingUnits > 0 && (
            <Text style={styles.muted}>{pendingUnits} unidades fuera del laboratorio</Text>
          )}
        </View>
      }
      ListEmptyComponent={<Empty text="No hay préstamos con este filtro." />}
      renderItem={({ item }) => <LoanCard loan={item} onChanged={load} />}
      />
    </>
  );
}

const styles = StyleSheet.create({
  info: { backgroundColor: colors.primaryLight, color: colors.primary, padding: 10, borderRadius: 10, marginBottom: 10 },
  muted: { color: colors.muted, fontSize: 12, marginBottom: 6 },
});
