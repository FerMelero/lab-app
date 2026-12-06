import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRealtime } from '../lib/useRealtime';
import { useAuth } from './AuthContext';

/**
 * Datos comunes del laboratorio que usan muchas pantallas:
 * configuración (horario, aforo), puestos, puestos averiados, asignaturas y profesores.
 */
const LabContext = createContext(null);

const DEFAULT_SETTINGS = { open_min: 540, close_min: 1260, slot_minutes: 120, max_capacity: 13 };

export function LabProvider({ children }) {
  const { user } = useAuth();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [workstations, setWorkstations] = useState([]);
  const [brokenIds, setBrokenIds] = useState(new Set());
  const [subjects, setSubjects] = useState([]);
  const [professors, setProfessors] = useState([]);

  const loadBroken = useCallback(async () => {
    const { data } = await supabase
      .from('incidents')
      .select('workstation_id')
      .in('status', ['abierta', 'en_reparacion']);
    setBrokenIds(new Set((data ?? []).map((i) => i.workstation_id)));
  }, []);

  const loadAll = useCallback(async () => {
    if (!user) return;
    const [s, w, sub, prof] = await Promise.all([
      supabase.from('lab_settings').select('*').single(),
      supabase.from('workstations').select('*').order('zone').order('position'),
      supabase.from('subjects').select('*').order('name'),
      supabase.from('profiles').select('id, full_name').eq('role', 'profesor').order('full_name'),
    ]);
    if (s.data) setSettings(s.data);
    setWorkstations(w.data ?? []);
    setSubjects(sub.data ?? []);
    setProfessors(prof.data ?? []);
    await loadBroken();
  }, [user, loadBroken]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useRealtime(['incidents'], loadBroken);
  useRealtime(['lab_settings', 'subjects'], loadAll);

  const updateCapacity = async (max_capacity) => {
    const { error } = await supabase.from('lab_settings').update({ max_capacity }).eq('id', 1);
    if (!error) setSettings((prev) => ({ ...prev, max_capacity }));
    return { error };
  };

  // Aforo real: el máximo configurado sin contar los puestos averiados
  const capacity = useMemo(
    () => Math.min(settings.max_capacity, workstations.length - brokenIds.size),
    [settings.max_capacity, workstations.length, brokenIds]
  );

  const value = {
    settings,
    workstations,
    brokenIds,
    subjects,
    professors,
    capacity,
    reload: loadAll,
    reloadBroken: loadBroken,
    updateCapacity,
  };
  return <LabContext.Provider value={value}>{children}</LabContext.Provider>;
}

export function useLab() {
  const ctx = useContext(LabContext);
  if (!ctx) throw new Error('useLab debe usarse dentro de <LabProvider>');
  return ctx;
}
