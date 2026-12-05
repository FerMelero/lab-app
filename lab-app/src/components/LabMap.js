import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, stationColors } from '../theme';

const SIZE = 50; // tamaño de cada puesto
const GAP = 8;
const COLUMN_HEIGHT = SIZE * 4 + GAP * 3;

/**
 * Plano del laboratorio:
 *
 *  pared | mesa | A1-A4   B1-B4 | mesa central | C1-C4
 *                                     D1
 *
 * Props:
 *  - statuses: { [id]: { status } }  colorea cada puesto según su estado
 *  - selected: Set de ids seleccionados (modo selección)
 *  - disabledIds: Set de ids no pulsables
 *  - onPress(id)
 */
export default function LabMap({ statuses = {}, selected, disabledIds, onPress }) {
  const renderStation = (id) => {
    const st = statuses[id]?.status;
    const palette = st ? stationColors[st] : { bg: '#fff', fg: colors.text };
    const isSelected = selected?.has(id);
    const disabled = disabledIds?.has(id);
    return (
      <Pressable
        key={id}
        disabled={disabled || !onPress}
        onPress={() => onPress?.(id)}
        style={({ pressed }) => [
          styles.station,
          { backgroundColor: palette.bg, borderColor: isSelected ? colors.primary : colors.border },
          isSelected && styles.selected,
          disabled && { opacity: 0.35 },
          pressed && { opacity: 0.6 },
        ]}
        accessibilityLabel={`Puesto ${id}${st ? `, ${stationColors[st].label}` : ''}`}
      >
        <Text style={[styles.stationText, { color: palette.fg }]}>{id}</Text>
        {st === 'averiado' && <Ionicons name="construct" size={12} color={palette.fg} />}
        {isSelected && (
          <View style={styles.check}>
            <Ionicons name="checkmark" size={12} color="#fff" />
          </View>
        )}
      </Pressable>
    );
  };

  const column = (zone) => (
    <View style={styles.column}>{[1, 2, 3, 4].map((n) => renderStation(`${zone}${n}`))}</View>
  );

  return (
    <View style={styles.room}>
      <View style={styles.row}>
        <View style={styles.wall} />
        <View style={[styles.table, styles.tableSide]} />
        {column('A')}
        <View style={styles.aisle} />
        {column('B')}
        <View style={styles.centerColumn}>
          <View style={[styles.table, styles.tableCenter]}>
            <Text style={styles.tableText}>Mesa</Text>
          </View>
          <View style={{ marginTop: GAP }}>{renderStation('D1')}</View>
        </View>
        {column('C')}
      </View>
    </View>
  );
}

export function MapLegend({ counts }) {
  return (
    <View style={styles.legend}>
      {Object.entries(stationColors).map(([key, c]) => (
        <View key={key} style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: c.bg, borderColor: c.fg }]} />
          <Text style={styles.legendText}>
            {c.label}
            {counts ? ` (${counts[key]})` : ''}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  room: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center' },
  wall: { width: 6, height: COLUMN_HEIGHT + 20, backgroundColor: '#9CA3AF', borderRadius: 2, marginRight: 4 },
  table: { borderWidth: 2, borderColor: '#DC2626', borderRadius: 4, backgroundColor: '#FEF2F2' },
  tableSide: { width: 22, height: COLUMN_HEIGHT, marginRight: 6 },
  tableCenter: { height: COLUMN_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  tableText: { color: '#991B1B', fontSize: 11, fontWeight: '600' },
  column: { gap: GAP },
  aisle: { width: 18 },
  centerColumn: { flex: 1, minWidth: 50, maxWidth: 90, marginHorizontal: 6, alignItems: 'stretch' },
  station: {
    width: SIZE,
    height: SIZE,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  selected: { borderWidth: 3 },
  stationText: { fontWeight: '800', fontSize: 15 },
  check: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: colors.primary,
    borderRadius: 9,
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 6, marginBottom: 4 },
  legendDot: { width: 14, height: 14, borderRadius: 4, borderWidth: 1, marginRight: 4 },
  legendText: { fontSize: 12, color: colors.text },
});
