import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNotifications } from '../../../context/NotificationsContext';
import { colors } from '../../../theme';

function BellButton() {
  const { unread } = useNotifications();
  return (
    <Pressable onPress={() => router.push('/notificaciones')} style={{ paddingHorizontal: 16 }} hitSlop={8}>
      <Ionicons name="notifications-outline" size={24} color={colors.primary} />
      {unread > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text>
        </View>
      )}
    </Pressable>
  );
}

const tabIcon = (name) => ({ color, size }) => <Ionicons name={name} size={size} color={color} />;

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        headerRight: () => <BellButton />,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Inicio', tabBarIcon: tabIcon('home-outline') }} />
      <Tabs.Screen name="horario" options={{ title: 'Horario', tabBarIcon: tabIcon('calendar-outline') }} />
      <Tabs.Screen name="acceso" options={{ title: 'Acceso libre', tabBarIcon: tabIcon('time-outline') }} />
      <Tabs.Screen name="inventario" options={{ title: 'Inventario', tabBarIcon: tabIcon('cube-outline') }} />
      <Tabs.Screen name="puestos" options={{ title: 'Puestos', tabBarIcon: tabIcon('grid-outline') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    right: 10,
    top: -4,
    backgroundColor: colors.danger,
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
});
