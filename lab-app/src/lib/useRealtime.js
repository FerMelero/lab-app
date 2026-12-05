import { useEffect, useRef } from 'react';
import { supabase } from './supabase';

let counter = 0;

/**
 * Ejecuta `onChange` cada vez que cambia alguna de las tablas indicadas
 * (insert, update o delete hecho por cualquier usuario).
 */
export function useRealtime(tables, onChange) {
  const callback = useRef(onChange);
  callback.current = onChange;
  const key = tables.join(',');

  useEffect(() => {
    const channel = supabase.channel(`rt-${key}-${++counter}`);
    key.split(',').forEach((table) => {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => callback.current());
    });
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [key]);
}
