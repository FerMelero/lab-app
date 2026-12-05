import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text } from 'react-native';
import { Button, Field } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { friendlyError } from '../lib/errors';
import { colors } from '../theme';

export default function RegisterScreen() {
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!name.trim() || !email.trim() || password.length < 6) {
      setError('Rellena todos los campos (contraseña de 6 caracteres como mínimo).');
      return;
    }
    setBusy(true);
    setError('');
    const { data, error: err } = await signUp(email, password, name);
    setBusy(false);
    if (err) {
      setError(friendlyError(err));
      return;
    }
    if (!data.session) {
      // El proyecto pide confirmar el email
      Alert.alert('Cuenta creada', 'Revisa tu correo para confirmar la cuenta y después inicia sesión.');
      router.back();
    }
    // Con sesión, el layout raíz entra directamente en la app
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.info}>
        Las cuentas nuevas se crean como alumno. Si eres profesor, pide al técnico del laboratorio que
        cambie tu rol.
      </Text>
      <Field label="Nombre completo" value={name} onChangeText={setName} placeholder="Nombre y apellidos" />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="tu@email.com"
      />
      <Field
        label="Contraseña"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        placeholder="Mínimo 6 caracteres"
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button title="Crear cuenta" onPress={submit} loading={busy} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, backgroundColor: colors.background, flexGrow: 1 },
  info: {
    backgroundColor: colors.primaryLight,
    color: colors.primary,
    padding: 12,
    borderRadius: 10,
    marginBottom: 16,
  },
  error: { color: colors.danger, marginBottom: 12 },
});
