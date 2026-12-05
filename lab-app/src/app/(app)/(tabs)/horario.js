import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';
import { ChipRow } from '../../../components/Pickers';
import { Card, Chip, Empty } from '../../../components/ui';
import { useAuth } from '../../../context/AuthContext';
import { useLab } from '../../../context/LabContext';
import { SHIFT_SELECT } from '../../../lib/queries';
import { supabase } from '../../../lib/supabase';
import { isoWeekday, minToStr, rangeToStr, WEEKDAYS, WEEKDAYS_SHORT } from '../../../lib/time';
import { useRealtime } from '../../../lib/useRealtime';
import { colors } from '../../../theme';

const HOUR_HEIGHT = 56;
const SUBJECT_COLORS = ['#2563EB', '#059669', '#D97706', '#7C3AED', '#DB2777', '#0891B2', '#65A30D'];

export default function ScheduleScreen() {
  const { user, isAdmin, isProfesor } = useAuth();
  const { settings, subjects } = useLab();
  const [shifts, setShifts] = useState([]);
  const [view, setView] = useState('semana');
  const [onlyMine, setOnlyMine] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from('shifts').select(SHIFT_SELECT).order('weekday').order('start_min');
    setShifts(data ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useRealtime(['shifts', 'shift_workstations'], load);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const visible = onlyMine ? shifts.filter((s) => s.professor_id === user.id) : shifts;

  // Un color fijo por asignatura
  const colorOf = useMemo(() => {
    const map = {};
    subjects.forEach((s, i) => {
      map[s.id] = SUBJECT_COLORS[i % SUBJECT_COLORS.length];
    });
    return (subjectId) => map[subjectId] ?? colors.primary;
  }, [subjects]);

  const canCreate = isAdmin || isProfesor;

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.toolbar}>
        <ChipRow
          scroll={false}
          value={view}
          onChange={setView}
          options={[
            { value: 'semana', label: 'Semana' },
            { value: 'lista', label: 'Lista' },
          ]}
        />
        {isProfesor && (
          <Chip label="Solo mis turnos" selected={onlyMine} onPress={() => setOnlyMine(!onlyMine)} />
        )}
      </View>

      {view === 'semana' ? (
        <WeekGrid shifts={visible} settings={settings} colorOf={colorOf} userId={user.id} refreshing={refreshing} onRefresh={onRefresh} />
      ) : (
        <ShiftList shifts={visible} colorOf={colorOf} userId={user.id} refreshing={refreshing} onRefresh={onRefresh} />
      )}

      {canCreate && (
        <Pressable style={styles.fab} onPress={() => router.push('/turno/nuevo')} accessibilityLabel="Nuevo turno">
          <Ionicons name="add" size={30} color="#fff" />
        </Pressable>
      )}
    </View>
  );
}

/** Calendario semanal: columnas lunes-viernes y eje vertical de horas */
function WeekGrid({ shifts, settings, colorOf, userId, refreshing, onRefresh }) {
  const { open_min, close_min } = settings;
  const hours = [];
  for (let m = open_min; m <= close_min; m += 60) hours.push(m);
  const height = ((close_min - open_min) / 60) * HOUR_HEIGHT;
  const today = isoWeekday(new Date());

  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: 90 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.gridHeader}>
        <View style={styles.timeCol} />
        {WEEKDAYS_SHORT.map((d, i) => (
          <Text key={d} style={[styles.dayHeader, today === i + 1 && styles.today]}>
            {d}
          </Text>
        ))}
      </View>
      <View style={[styles.grid, { height }]}>
        <View style={styles.timeCol}>
          {hours.map((m) => (
            <Text key={m} style={[styles.hourLabel, { top: ((m - open_min) / 60) * HOUR_HEIGHT - 7 }]}>
              {minToStr(m)}
            </Text>
          ))}
        </View>
        {[1, 2, 3, 4, 5].map((day) => (
          <View key={day} style={[styles.dayCol, today === day && { backgroundColor: '#F8FAFF' }]}>
            {hours.map((m) => (
              <View key={m} style={[styles.hourLine, { top: ((m - open_min) / 60) * HOUR_HEIGHT }]} />
            ))}
            {shifts
              .filter((s) => s.weekday === day)
              .map((s) => {
                const mine = s.professor_id === userId;
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => router.push(`/turno/${s.id}`)}
                    style={[
                      styles.block,
                      {
                        top: ((s.start_min - open_min) / 60) * HOUR_HEIGHT + 1,
                        height: ((s.end_min - s.start_min) / 60) * HOUR_HEIGHT - 2,
                        backgroundColor: colorOf(s.subject_id),
                      },
                      mine && styles.mine,
                    ]}
                  >
                    <Text style={styles.blockTitle} numberOfLines={1}>
                      {s.subject?.code}
                    </Text>
                    <Text style={styles.blockText} numberOfLines={1}>
                      {s.group_name}
                    </Text>
                    <Text style={styles.blockText} numberOfLines={1}>
                      {minToStr(s.start_min)}
                    </Text>
                  </Pressable>
                );
              })}
          </View>
        ))}
      </View>
      <Text style={styles.hint}>Los huecos en blanco son franjas de acceso libre. Pulsa un turno para ver el detalle.</Text>
    </ScrollView>
  );
}

/** Lista semanal agrupada por día */
function ShiftList({ shifts, colorOf, userId, refreshing, onRefresh }) {
  const sections = WEEKDAYS.map((title, i) => ({
    title,
    data: shifts.filter((s) => s.weekday === i + 1),
  }));
  return (
    <SectionList
      sections={sections}
      keyExtractor={(s) => String(s.id)}
      contentContainerStyle={{ padding: 16, paddingBottom: 90 }}
      refreshing={refreshing}
      onRefresh={onRefresh}
      stickySectionHeadersEnabled={false}
      renderSectionHeader={({ section }) => (
        <View>
          <Text style={styles.sectionHeader}>{section.title}</Text>
          {section.data.length === 0 && <Text style={styles.noClasses}>Sin clases: acceso libre todo el día</Text>}
        </View>
      )}
      renderItem={({ item }) => (
        <Card onPress={() => router.push(`/turno/${item.id}`)} style={{ borderLeftWidth: 5, borderLeftColor: colorOf(item.subject_id) }}>
          <Text style={styles.listTitle}>
            {rangeToStr(item.start_min, item.end_min)} · {item.subject?.name}
          </Text>
          <Text style={styles.listText}>
            Grupo {item.group_name} · {item.professor?.full_name}
            {item.professor_id === userId ? '  (tuyo)' : ''}
          </Text>
          <Text style={styles.listMuted}>{item.shift_workstations.length} puestos asignados</Text>
        </Card>
      )}
      ListEmptyComponent={<Empty text="No hay turnos." />}
    />
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  gridHeader: { flexDirection: 'row', paddingHorizontal: 4, marginBottom: 4 },
  dayHeader: { flex: 1, textAlign: 'center', fontWeight: '700', color: colors.muted, paddingVertical: 4 },
  today: { color: colors.primary },
  grid: { flexDirection: 'row', paddingHorizontal: 4, marginTop: 8 },
  timeCol: { width: 42 },
  hourLabel: { position: 'absolute', right: 4, fontSize: 11, color: colors.muted },
  dayCol: { flex: 1, borderLeftWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  hourLine: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  block: { position: 'absolute', left: 2, right: 2, borderRadius: 6, padding: 3, overflow: 'hidden' },
  mine: { borderWidth: 2.5, borderColor: '#111827' },
  blockTitle: { color: '#fff', fontWeight: '800', fontSize: 12 },
  blockText: { color: '#fff', fontSize: 10 },
  hint: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 12, paddingHorizontal: 16 },
  sectionHeader: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 12, marginBottom: 6 },
  noClasses: { color: colors.muted, marginBottom: 6 },
  listTitle: { fontWeight: '700', fontSize: 15, color: colors.text },
  listText: { color: colors.text, marginTop: 2 },
  listMuted: { color: colors.muted, fontSize: 12, marginTop: 2 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
});
