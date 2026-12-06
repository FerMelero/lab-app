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
      <Stack.Screen name="turno/[id]" options={{ title: 'Turno' }} />
      <Stack.Screen name="puesto/[id]" options={{ title: 'Puesto' }} />
      <Stack.Screen name="incidencias" options={{ title: 'Incidencias y partes' }} />
      <Stack.Screen name="incidencia/nueva" options={{ title: 'Notificar incidencia', presentation: 'modal' }} />
      <Stack.Screen name="incidencia/[id]" options={{ title: 'Incidencia' }} />
      <Stack.Screen name="reserva" options={{ title: 'Reservar puesto' }} />
      <Stack.Screen name="material/[id]" options={{ title: 'Material' }} />
      <Stack.Screen name="material/editar" options={{ title: 'Material' }} />
      <Stack.Screen name="prestamos" options={{ title: 'Préstamos' }} />
      <Stack.Screen name="asignaturas" options={{ title: 'Material por asignatura' }} />
      <Stack.Screen name="asignatura/[id]" options={{ title: 'Asignatura' }} />
    </Stack>
  );
}
