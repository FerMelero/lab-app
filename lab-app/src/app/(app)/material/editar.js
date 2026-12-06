import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text } from 'react-native';
import { ChipRow } from '../../../components/Pickers';
import { Button, Field, Loading, Stepper } from '../../../components/ui';
import { useAuth } from '../../../context/AuthContext';
import { friendlyError } from '../../../lib/errors';
import { supabase } from '../../../lib/supabase';
import { colors } from '../../../theme';

const DEFAULT_CATEGORIES = [
  'Componentes pasivos',
  'Semiconductores',
  'Microcontroladores',
  'Prototipado',
  'Instrumentación',
  'Cables y conectores',
  'Herramientas',
];

// Alta (sin id) o modificación (con ?id=) de un material. Solo el administrador.
export default function EditItemScreen() {
  const { id } = useLocalSearchParams();
  const isNew = !id;
  const { isAdmin } = useAuth();
  const [loading, setLoading] = useState(!isNew);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [saving, setSaving] = useState(false);
  const [onLoan, setOnLoan] = useState(0);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [defective, setDefective] = useState(0);
  const [minStock, setMinStock] = useState(0);
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    (async () => {
      const { data: all } = await supabase.from('items').select('category');
      setCategories([...new Set([...DEFAULT_CATEGORIES, ...(all ?? []).map((i) => i.category)])].sort());
      if (!isNew) {
        const { data } = await supabase.from('item_stock').select('*').eq('id', id).single();
        if (data) {
          setName(data.name);
          setCategory(data.category);
          setQuantity(data.quantity);
          setDefective(data.defective);
          setMinStock(data.min_stock);
          setLocation(data.location);
          setDescription(data.description);
          setOnLoan(data.on_loan);
        }
        setLoading(false);
      }
    })();
  }, [id, isNew]);

  if (!isAdmin) return <Redirect href="/inventario" />;
  if (loading) return <Loading />;

  const save = async () => {
    if (!name.trim()) return Alert.alert('Falta el nombre', 'Indica el nombre del material.');
    if (!category.trim()) return Alert.alert('Falta la categoría', 'Elige o escribe una categoría.');
    if (quantity < defective + onLoan) {
      return Alert.alert(
        'Cantidad insuficiente',
        `La cantidad total no puede ser menor que defectuosos + prestados (${defective + onLoan}).`
      );
    }
    setSaving(true);
    const row = {
      name: name.trim(),
      category: category.trim(),
      quantity,
      defective,
      min_stock: minStock,
      location: location.trim(),
      description: description.trim(),
    };
    const { error } = isNew
      ? await supabase.from('items').insert(row)
      : await supabase.from('items').update(row).eq('id', id);
    setSaving(false);
    if (error) return Alert.alert('No se pudo guardar', friendlyError(error));
    router.back();
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: isNew ? 'Nuevo material' : 'Editar material' }} />
      <Field label="Nombre" value={name} onChangeText={setName} placeholder="Ej.: Resistencias 220 Ω" />

      <Text style={styles.label}>Categoría</Text>
      <ChipRow value={category} onChange={setCategory} options={categories.map((c) => ({ value: c, label: c }))} />
      <Field value={category} onChangeText={setCategory} placeholder="O escribe una nueva categoría" />

      <Stepper label="Cantidad total" value={quantity} onChange={setQuantity} min={0} />
      <Stepper label="Defectuosos" value={defective} onChange={setDefective} min={0} max={Math.max(quantity - onLoan, 0)} />
      <Stepper label="Stock mínimo (aviso)" value={minStock} onChange={setMinStock} min={0} />
      {onLoan > 0 && <Text style={styles.muted}>Hay {onLoan} unidades prestadas ahora mismo.</Text>}
      <Text style={styles.muted}>Disponibles tras guardar: {Math.max(quantity - defective - onLoan, 0)}</Text>

      <Field label="Ubicación" value={location} onChangeText={setLocation} placeholder="Armario 1 - Cajón 2" style={{ marginTop: 12 }} />
      <Field label="Descripción" value={description} onChangeText={setDescription} placeholder="Características, referencia..." multiline />

      <Button title={isNew ? 'Dar de alta' : 'Guardar cambios'} onPress={save} loading={saving} style={{ marginTop: 8 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 4 },
  muted: { color: colors.muted, fontSize: 13, marginBottom: 4 },
});
