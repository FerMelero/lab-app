import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Badge, Button, Card, Empty, SectionTitle } from '../../../components/ui';
import { useAuth } from '../../../context/AuthContext';
import { supabase } from '../../../lib/supabase';
import { formatDate, isoWeekday, rangeToStr, toISODate } from '../../../lib/time';
import { useRealtime } from '../../../lib/useRealtime';
import { colors, roleLabels } from '../../../theme';

export default function HomeScreen() {
  const { profile, isAdmin, isAlumno, isProfesor, signOut } = useAuth();
  const [todayShifts, setTodayShifts] = useState([]);
  const [summary, setSummary] = useState({});
  const [refreshing, setRefreshing] = useState(false);

  const today = new Date();
  const weekday = isoWeekday(today);

  const load = useCallback(async () => {
    // Clases de hoy
    if (weekday <= 5) {
      const { data } = await supabase
        .from('shifts')
        .select('*, subject:subjects(name, code), professor:profiles(full_name)')
        .eq('weekday', weekday)
        .order('start_min');
      setTodayShifts(data ?? []);
    } else {
      setTodayShifts([]);
    }

    // Resumen según el rol
    const s = {};
    if (isAdmin) {
      const [{ count: pending }, { data: low }] = await Promise.all([
        supabase.from('incidents').select('*', { count: 'exact', head: true }).neq('status', 'cerrada'),
        supabase.from('item_stock').select('id').eq('low_stock', true),
      ]);
      s.pendingIncidents = pending ?? 0;
      s.lowStock = low?.length ?? 0;
    }
    if (isAlumno) {
      const { data } = await supabase
        .from('reservations')
        .select('*')
        .eq('student_id', profile.id)
        .eq('status', 'activa')
        .gte('date', toISODate(today))
        .order('date')
        .order('start_min')
        .limit(3);
      s.reservations = data ?? [];
    }
    if (isAlumno || isProfesor) {
      const { count } = await supabase
        .from('loans')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', profile.id)
        .is('returned_at', null);
      s.activeLoans = count ?? 0;
    }
    setSummary(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id, isAdmin, isAlumno, isProfesor, weekday]);

  useEffect(() => {
    load();
  }, [load]);
  useRealtime(['shifts', 'reservations', 'incidents', 'loans', 'items'], load);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Card>
        <Text style={styles.hello}>Hola, {profile?.full_name}</Text>
        <View style={styles.row}>
          <Badge label={roleLabels[profile?.role]} />
          <Text style={styles.email}>{profile?.email}</Text>
        </View>
      </Card>

      {isAdmin && (
        <View style={styles.stats}>
          <Card style={styles.stat} onPress={() => router.push('/puestos')}>
            <Text style={[styles.statNum, summary.pendingIncidents > 0 && { color: colors.danger }]}>
              {summary.pendingIncidents ?? '-'}
            </Text>
            <Text style={styles.statLabel}>Incidencias pendientes</Text>
          </Card>
          <Card style={styles.stat} onPress={() => router.push('/inventario')}>
            <Text style={[styles.statNum, summary.lowStock > 0 && { color: colors.warning }]}>
              {summary.lowStock ?? '-'}
            </Text>
            <Text style={styles.statLabel}>Materiales con stock bajo</Text>
          </Card>
        </View>
      )}

      {(isAlumno || isProfesor) && (
        <Card onPress={() => router.push('/inventario')}>
          <Text style={styles.text}>
            Tienes <Text style={{ fontWeight: '700' }}>{summary.activeLoans ?? 0}</Text> préstamo(s) de
            material sin devolver.
          </Text>
        </Card>
      )}

      {isAlumno && (
        <>
          <SectionTitle>Mis próximas reservas</SectionTitle>
          {summary.reservations?.length ? (
            summary.reservations.map((r) => (
              <Card key={r.id} onPress={() => router.push('/acceso')}>
                <Text style={styles.cardTitle}>Puesto {r.workstation_id}</Text>
                <Text style={styles.text}>
                  {formatDate(r.date)} · {rangeToStr(r.start_min, r.end_min)}
                </Text>
              </Card>
            ))
          ) : (
            <Empty text="No tienes reservas. Reserva un puesto en «Acceso libre»." />
          )}
        </>
      )}

      <SectionTitle>Hoy en el laboratorio</SectionTitle>
      <Text style={styles.date}>{formatDate(today)}</Text>
      {weekday > 5 ? (
        <Empty text="El laboratorio está cerrado los fines de semana." />
      ) : todayShifts.length ? (
        todayShifts.map((s) => (
          <Card key={s.id}>
            <Text style={styles.cardTitle}>
              {rangeToStr(s.start_min, s.end_min)} · {s.subject?.name}
            </Text>
            <Text style={styles.text}>
              Grupo {s.group_name} · {s.professor?.full_name}
            </Text>
          </Card>
        ))
      ) : (
        <Empty text="Hoy no hay clases: todo el día es acceso libre." />
      )}

      {isAdmin && (
        <Button
          title="Gestionar usuarios y roles"
          variant="secondary"
          onPress={() => router.push('/usuarios')}
          style={{ marginTop: 8 }}
        />
      )}
      <Button title="Cerrar sesión" variant="ghost" onPress={signOut} style={{ marginTop: 8 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  hello: { fontSize: 22, fontWeight: '700', color: colors.text, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  email: { color: colors.muted },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, alignItems: 'center' },
  statNum: { fontSize: 28, fontWeight: '800', color: colors.text },
  statLabel: { color: colors.muted, textAlign: 'center' },
  date: { color: colors.muted, marginBottom: 8, textTransform: 'capitalize' },
  cardTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  text: { color: colors.text, marginTop: 2 },
});
