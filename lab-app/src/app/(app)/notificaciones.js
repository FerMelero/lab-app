import { useEffect } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Empty } from '../../components/ui';
import { useNotifications } from '../../context/NotificationsContext';
import { colors } from '../../theme';

export default function NotificationsScreen() {
  const { notifications, unread, markAllRead, clearAll, reload } = useNotifications();

  useEffect(() => {
    reload();
  }, [reload]);

  return (
    <FlatList
      data={notifications}
      keyExtractor={(n) => String(n.id)}
      contentContainerStyle={{ padding: 16 }}
      ListHeaderComponent={
        notifications.length > 0 ? (
          <View style={styles.actions}>
            <Button small title="Marcar como leídas" variant="secondary" onPress={markAllRead} disabled={!unread} />
            <Button small title="Borrar todas" variant="ghost" onPress={clearAll} />
          </View>
        ) : null
      }
      ListEmptyComponent={<Empty text="No tienes notificaciones." />}
      renderItem={({ item }) => (
        <Card style={!item.read && styles.unread}>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.body}>{item.body}</Text>
          <Text style={styles.date}>{new Date(item.created_at).toLocaleString('es-ES')}</Text>
        </Card>
      )}
    />
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  unread: { borderLeftWidth: 4, borderLeftColor: colors.primary },
  title: { fontWeight: '700', fontSize: 16, color: colors.text },
  body: { color: colors.text, marginTop: 4 },
  date: { color: colors.muted, fontSize: 12, marginTop: 6 },
});
