import { Redirect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import { Card, Chip, Empty, Field } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { friendlyError } from '../../lib/errors';
import { supabase } from '../../lib/supabase';
import { colors, roleLabels } from '../../theme';

const ROLES = ['alumno', 'profesor', 'admin'];

// Solo el administrador: cambiar el rol de los usuarios
export default function UsersScreen() {
  const { isAdmin, user } = useAuth();
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    const { data } = await supabase.from('profiles').select('*').order('role').order('full_name');
    setUsers(data ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!isAdmin) return <Redirect href="/" />;

  const changeRole = (u, role) => {
    if (u.role === role) return;
    if (u.id === user.id) {
      Alert.alert('No permitido', 'No puedes cambiar tu propio rol.');
      return;
    }
    Alert.alert('Cambiar rol', `¿Cambiar a ${u.full_name} a ${roleLabels[role]}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Cambiar',
        onPress: async () => {
          const { error } = await supabase.from('profiles').update({ role }).eq('id', u.id);
          if (error) Alert.alert('Error', friendlyError(error));
          else load();
        },
      },
    ]);
  };

  const q = search.trim().toLowerCase();
  const filtered = users.filter(
    (u) => !q || u.full_name.toLowerCase().includes(q) || (u.email ?? '').toLowerCase().includes(q)
  );

  return (
    <FlatList
      data={filtered}
      keyExtractor={(u) => u.id}
      contentContainerStyle={{ padding: 16 }}
      ListHeaderComponent={<Field placeholder="Buscar por nombre o email" value={search} onChangeText={setSearch} />}
      ListEmptyComponent={<Empty text="No hay usuarios." />}
      renderItem={({ item }) => (
        <Card>
          <Text style={styles.name}>{item.full_name}</Text>
          <Text style={styles.email}>{item.email}</Text>
          <View style={styles.roles}>
            {ROLES.map((r) => (
              <Chip key={r} label={roleLabels[r]} selected={item.role === r} onPress={() => changeRole(item, r)} />
            ))}
          </View>
        </Card>
      )}
    />
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  email: { color: colors.muted, marginBottom: 8 },
  roles: { flexDirection: 'row', flexWrap: 'wrap' },
});
