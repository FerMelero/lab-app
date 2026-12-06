import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChipRow } from '../../../components/Pickers';
import { Badge, Button, Card, Empty, Field, Loading, SectionTitle, Stepper } from '../../../components/ui';
import { useAuth } from '../../../context/AuthContext';
import { useLab } from '../../../context/LabContext';
import { friendlyError } from '../../../lib/errors';
import { supabase } from '../../../lib/supabase';
import { colors } from '../../../theme';

export default function SubjectScreen() {
  const { id } = useLocalSearchParams();
  const isNew = id === 'nueva';
  const { user, isAdmin } = useAuth();
  const { professors, reload: reloadLab } = useLab();

  const [subject, setSubject] = useState(null);
  const [teaches, setTeaches] = useState(false);
  const [items, setItems] = useState([]); // item_stock
  // Lista editable de material: [{ item_id, quantity }]
  const [list, setList] = useState([]);
  const [savedList, setSavedList] = useState([]);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  // Datos de la asignatura (solo admin)
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [professorId, setProfessorId] = useState(null);

  const load = useCallback(async () => {
    const stock = await supabase.from('item_stock').select('id, name, category, available').order('name');
    setItems(stock.data ?? []);
    if (isNew) return;
    const [sub, mat, sh] = await Promise.all([
      supabase.from('subjects').select('*, professor:profiles(id, full_name)').eq('id', id).single(),
      supabase.from('subject_materials').select('item_id, quantity').eq('subject_id', id),
      supabase.from('shifts').select('id').eq('subject_id', id).eq('professor_id', user.id).limit(1),
    ]);
    setSubject(sub.data);
    setName(sub.data?.name ?? '');
    setCode(sub.data?.code ?? '');
    setProfessorId(sub.data?.professor_id ?? null);
    setList(mat.data ?? []);
    setSavedList(mat.data ?? []);
    setTeaches((sh.data ?? []).length > 0);
  }, [id, isNew, user.id]);

  useEffect(() => {
    load();
  }, [load]);

  const stockById = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i])), [items]);

  if (!isNew && !subject) return <Loading />;

  // Pueden editar el material: el admin, el profesor responsable o quien imparte la asignatura
  const canEditMaterials = isAdmin || subject?.professor_id === user.id || teaches;
  const dirty = JSON.stringify(list) !== JSON.stringify(savedList);

  const saveSubject = async () => {
    if (!name.trim()) return Alert.alert('Falta el nombre', 'Indica el nombre de la asignatura.');
    setSaving(true);
    const row = { name: name.trim(), code: code.trim().toUpperCase(), professor_id: professorId };
    const { data, error } = isNew
      ? await supabase.from('subjects').insert(row).select().single()
      : await supabase.from('subjects').update(row).eq('id', id).select().single();
    setSaving(false);
    if (error) return Alert.alert('No se pudo guardar', friendlyError(error));
    reloadLab();
    if (isNew) router.replace(`/asignatura/${data.id}`);
    else load();
  };

  const deleteSubject = () =>
    Alert.alert('Eliminar asignatura', 'Se borrarán también sus turnos y su lista de material.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('subjects').delete().eq('id', id);
          if (error) return Alert.alert('Error', friendlyError(error));
          reloadLab();
          router.back();
        },
      },
    ]);

  const setQty = (itemId, quantity) =>
    setList((prev) => prev.map((m) => (m.item_id === itemId ? { ...m, quantity } : m)));
  const removeItem = (itemId) => setList((prev) => prev.filter((m) => m.item_id !== itemId));
  const addItem = (itemId) => {
    setList((prev) => [...prev, { item_id: itemId, quantity: 1 }]);
    setSearch('');
  };

  const saveMaterials = async () => {
    setSaving(true);
    const removed = savedList.filter((s) => !list.some((m) => m.item_id === s.item_id)).map((s) => s.item_id);
    if (removed.length) {
      const { error } = await supabase.from('subject_materials').delete().eq('subject_id', id).in('item_id', removed);
      if (error) {
        setSaving(false);
        return Alert.alert('Error', friendlyError(error));
      }
    }
    if (list.length) {
      const { error } = await supabase
        .from('subject_materials')
        .upsert(list.map((m) => ({ subject_id: Number(id), item_id: m.item_id, quantity: m.quantity })));
      if (error) {
        setSaving(false);
        return Alert.alert('Error', friendlyError(error));
      }
    }
    setSaving(false);
    setSavedList(list);
    Alert.alert('Guardado', 'Lista de material actualizada.');
  };

  const q = search.trim().toLowerCase();
  const candidates = q
    ? items.filter((i) => i.name.toLowerCase().includes(q) && !list.some((m) => m.item_id === i.id)).slice(0, 6)
    : [];
  const missing = list.filter((m) => (stockById[m.item_id]?.available ?? 0) < m.quantity).length;

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: isNew ? 'Nueva asignatura' : subject.code || 'Asignatura' }} />

      {isAdmin ? (
        <Card>
          <Field label="Nombre" value={name} onChangeText={setName} placeholder="Electrónica de Potencia" />
          <Field label="Código" value={code} onChangeText={setCode} placeholder="EP" autoCapitalize="characters" />
          <Text style={styles.label}>Profesor responsable</Text>
          <ChipRow
            scroll={false}
            value={professorId}
            onChange={setProfessorId}
            options={professors.map((p) => ({ value: p.id, label: p.full_name }))}
          />
          <Button title={isNew ? 'Crear asignatura' : 'Guardar datos'} variant="secondary" onPress={saveSubject} loading={saving} style={{ marginTop: 8 }} />
        </Card>
      ) : (
        <Card>
          <Text style={styles.title}>{subject.name}</Text>
          <Text style={styles.meta}>Responsable: {subject.professor?.full_name ?? 'sin asignar'}</Text>
        </Card>
      )}

      {!isNew && (
        <>
          <SectionTitle
            right={
              list.length > 0 &&
              (missing ? (
                <Badge label={`Falta stock (${missing})`} bg={colors.dangerLight} fg={colors.danger} />
              ) : (
                <Badge label="Stock suficiente" bg={colors.successLight} fg="#166534" />
              ))
            }
          >
            Material necesario
          </SectionTitle>

          {list.length === 0 && <Empty text="Esta asignatura aún no ha indicado material." />}
          {list.map((m) => {
            const it = stockById[m.item_id];
            const ok = (it?.available ?? 0) >= m.quantity;
            return (
              <Card key={m.item_id} style={!ok && { borderLeftWidth: 4, borderLeftColor: colors.danger }}>
                <Pressable onPress={() => router.push(`/material/${m.item_id}`)}>
                  <Text style={styles.itemName}>{it?.name ?? 'Material'}</Text>
                  <Text style={[styles.meta, !ok && { color: colors.danger }]}>
                    Disponibles: {it?.available ?? 0} · necesita {m.quantity}
                    {ok ? '' : ` · faltan ${m.quantity - (it?.available ?? 0)}`}
                  </Text>
                </Pressable>
                {canEditMaterials && (
                  <View style={styles.editRow}>
                    <View style={{ flex: 1 }}>
                      <Stepper value={m.quantity} onChange={(v) => setQty(m.item_id, v)} min={1} />
                    </View>
                    <Button small title="Quitar" variant="ghost" onPress={() => removeItem(m.item_id)} />
                  </View>
                )}
              </Card>
            );
          })}

          {canEditMaterials && (
            <>
              <Field label="Añadir material" value={search} onChangeText={setSearch} placeholder="Busca en el inventario..." style={{ marginTop: 8 }} />
              {candidates.map((i) => (
                <Pressable key={i.id} style={styles.candidate} onPress={() => addItem(i.id)}>
                  <Text style={styles.text}>+ {i.name}</Text>
                  <Text style={styles.meta}>{i.available} disp.</Text>
                </Pressable>
              ))}
              <Button title="Guardar lista de material" onPress={saveMaterials} disabled={!dirty} loading={saving} style={{ marginTop: 12 }} />
            </>
          )}

          {isAdmin && <Button title="Eliminar asignatura" variant="ghost" onPress={deleteSubject} style={{ marginTop: 16 }} />}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 4 },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  meta: { color: colors.muted, fontSize: 13, marginTop: 2 },
  text: { color: colors.text },
  itemName: { fontSize: 15, fontWeight: '700', color: colors.text },
  editRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, marginBottom: -12 },
  candidate: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 10,
    marginBottom: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
});
