import { Stack } from 'expo-router';
import { colors } from '../../theme';

// Pantallas privadas: las pestañas y las pantallas de detalle que se abren encima
export default function AppLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: '#fff' },
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.text },
        headerBackTitle: 'Atrás',
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="notificaciones" options={{ title: 'Notificaciones' }} />
      <Stack.Screen name="usuarios" options={{ title: 'Usuarios' }} />
    </Stack>
  );
}
