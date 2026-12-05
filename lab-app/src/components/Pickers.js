import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { toISODate, WEEKDAYS_SHORT, isoWeekday } from '../lib/time';
import { colors } from '../theme';
import { Chip } from './ui';

/** Fila horizontal de chips para elegir un valor */
export function ChipRow({ options, value, onChange, scroll = true }) {
  const chips = options.map((o) => (
    <Chip
      key={String(o.value)}
      label={o.label}
      selected={o.value === value}
      onPress={() => onChange(o.value)}
      color={o.color}
    />
  ));
  if (!scroll) return <View style={styles.wrap}>{chips}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {chips}
    </ScrollView>
  );
}

/** Tira de días (fechas) para elegir un día concreto */
export function DateStrip({ dates, value, onChange }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {dates.map((d) => {
        const iso = toISODate(d);
        const selected = iso === value;
        return (
          <Pressable
            key={iso}
            onPress={() => onChange(iso)}
            style={[styles.day, selected && { backgroundColor: colors.primary, borderColor: colors.primary }]}
          >
            <Text style={[styles.dayName, selected && { color: '#fff' }]}>
              {WEEKDAYS_SHORT[isoWeekday(d) - 1]}
            </Text>
            <Text style={[styles.dayNum, selected && { color: '#fff' }]}>{d.getDate()}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 4, paddingRight: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  day: {
    width: 52,
    paddingVertical: 8,
    marginRight: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#fff',
    alignItems: 'center',
  },
  dayName: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  dayNum: { fontSize: 18, fontWeight: '800', color: colors.text },
});
