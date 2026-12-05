import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Loading } from '../components/ui';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { NotificationsProvider } from '../context/NotificationsContext';

export default function RootLayout() {
  return (
    <AuthProvider>
      <NotificationsProvider>
        <StatusBar style="dark" />
        <RootNavigator />
      </NotificationsProvider>
    </AuthProvider>
  );
}

function RootNavigator() {
  const { session, loading } = useAuth();
  if (loading) return <Loading />;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {/* Solo con sesión iniciada */}
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      {/* Solo sin sesión */}
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" />
        <Stack.Screen name="registro" options={{ headerShown: true, title: 'Crear cuenta' }} />
      </Stack.Protected>
    </Stack>
  );
}
