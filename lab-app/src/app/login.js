import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Chip, Field } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { friendlyError } from '../lib/errors';
import { colors } from '../theme';

// Cuentas de prueba para la demostración
const DEMO = [
  { label: 'Admin', email: 'admin@example.com' },
  { label: 'Profesor', email: 'profe1@example.com' },
  { label: 'Alumno', email: 'alumno1@example.com' },
];

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!email || !password) {
      setError('Introduce email y contraseña.');
      return;
    }
    setBusy(true);
    setError('');
    const { error: err } = await signIn(email, password);
    setBusy(false);
    if (err) setError(friendlyError(err));
    // Si va bien, el layout raíz redirige solo a la app
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Text style={styles.logo}>⚡</Text>
          <Text style={styles.title}>Lab Electrónica</Text>
          <Text style={styles.subtitle}>Turnos, reservas, inventario y puestos</Text>

          <View style={styles.form}>
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              placeholder="tu@email.com"
            />
            <Field
              label="Contraseña"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="••••••••"
              onSubmitEditing={submit}
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button title="Entrar" onPress={submit} loading={busy} />

            <Link href="/registro" style={styles.link}>
              ¿No tienes cuenta? Regístrate
            </Link>
          </View>

          <Text style={styles.demoTitle}>Cuentas de prueba (contraseña lab12345)</Text>
          <View style={styles.demoRow}>
            {DEMO.map((d) => (
              <Chip
                key={d.email}
                label={d.label}
                selected={email === d.email}
                onPress={() => {
                  setEmail(d.email);
                  setPassword('lab12345');
                }}
              />
            ))}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, flexGrow: 1, justifyContent: 'center' },
  logo: { fontSize: 56, textAlign: 'center' },
  title: { fontSize: 28, fontWeight: '800', textAlign: 'center', color: colors.text },
  subtitle: { fontSize: 15, textAlign: 'center', color: colors.muted, marginBottom: 24 },
  form: { backgroundColor: '#fff', padding: 16, borderRadius: 14 },
  error: { color: colors.danger, marginBottom: 12 },
  link: { color: colors.primary, textAlign: 'center', marginTop: 16, fontWeight: '600' },
  demoTitle: { color: colors.muted, textAlign: 'center', marginTop: 24, marginBottom: 8 },
  demoRow: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' },
});
