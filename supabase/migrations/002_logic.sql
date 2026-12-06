-- =====================================================================
-- Reglas de negocio (triggers)
-- =====================================================================

create or replace function public.fmt_min(p int)
returns text language sql immutable as $$
  select lpad((p / 60)::text, 2, '0') || ':' || lpad((p % 60)::text, 2, '0');
$$;

-- ---------------------------------------------------------------------
-- Turnos: dentro del horario, profesor válido y aviso a reservas afectadas
-- ---------------------------------------------------------------------
create or replace function public.validate_shift()
returns trigger language plpgsql security definer set search_path = public as $$
declare s public.lab_settings;
begin
  select * into s from public.lab_settings where id = 1;
  if new.start_min < s.open_min or new.end_min > s.close_min then
    raise exception 'El turno debe estar entre las % y las %',
      fmt_min(s.open_min), fmt_min(s.close_min);
  end if;
  if not exists (select 1 from public.profiles where id = new.professor_id and role = 'profesor') then
    raise exception 'El turno debe asignarse a un profesor';
  end if;
  return new;
end $$;

create trigger shifts_validate
  before insert or update on public.shifts
  for each row execute function public.validate_shift();

-- Si un turno nuevo pisa reservas futuras de acceso libre, se cancelan y se avisa
create or replace function public.cancel_reservations_for_shift()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    update public.reservations set status = 'cancelada'
    where status = 'activa'
      and date >= current_date
      and extract(isodow from date) = new.weekday
      and int4range(start_min, end_min) && int4range(new.start_min, new.end_min)
    returning *
  loop
    perform notify_user(r.student_id, 'Reserva cancelada',
      format('Tu reserva del %s (%s-%s) en el puesto %s se ha cancelado porque se ha programado una clase.',
        to_char(r.date, 'DD/MM/YYYY'), fmt_min(r.start_min), fmt_min(r.end_min), r.workstation_id));
  end loop;
  return new;
end $$;

create trigger shifts_cancel_reservations
  after insert or update on public.shifts
  for each row execute function public.cancel_reservations_for_shift();

-- ---------------------------------------------------------------------
-- Reservas: horario, sin clase, puesto operativo y aforo
-- ---------------------------------------------------------------------
create or replace function public.validate_reservation()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  s public.lab_settings;
  taken int;
  operative int;
begin
  if new.status <> 'activa' then
    return new;
  end if;
  select * into s from public.lab_settings where id = 1;

  if new.date < current_date then
    raise exception 'No se puede reservar en una fecha pasada';
  end if;
  if extract(isodow from new.date) > 5 then
    raise exception 'El laboratorio solo abre de lunes a viernes';
  end if;
  if new.start_min < s.open_min or new.end_min > s.close_min then
    raise exception 'La reserva debe estar entre las % y las %',
      fmt_min(s.open_min), fmt_min(s.close_min);
  end if;
  if exists (
    select 1 from public.shifts
    where weekday = extract(isodow from new.date)
      and int4range(start_min, end_min) && int4range(new.start_min, new.end_min)
  ) then
    raise exception 'Esa franja coincide con un turno de clase';
  end if;
  if workstation_is_broken(new.workstation_id) then
    raise exception 'El puesto % está averiado', new.workstation_id;
  end if;

  -- Aforo: mínimo entre el máximo configurado y los puestos operativos
  select count(*) into operative from public.workstations w
  where not workstation_is_broken(w.id);
  select count(*) into taken from public.reservations
  where status = 'activa' and date = new.date and id is distinct from new.id
    and int4range(start_min, end_min) && int4range(new.start_min, new.end_min);
  if taken >= least(s.max_capacity, operative) then
    raise exception 'Aforo completo para esa franja';
  end if;

  return new;
end $$;

create trigger reservations_validate
  before insert or update on public.reservations
  for each row execute function public.validate_reservation();

-- ---------------------------------------------------------------------
-- Préstamos: stock suficiente y aviso de stock bajo
-- ---------------------------------------------------------------------
create or replace function public.validate_loan()
returns trigger language plpgsql security definer set search_path = public as $$
declare avail int;
begin
  if tg_op = 'INSERT' then
    select available into avail from public.item_stock where id = new.item_id;
    if avail is null or avail < new.quantity then
      raise exception 'No hay stock suficiente (disponible: %)', coalesce(avail, 0);
    end if;
  end if;
  return new;
end $$;

create trigger loans_validate
  before insert on public.loans
  for each row execute function public.validate_loan();

create or replace function public.check_low_stock(p_item bigint)
returns void language plpgsql security definer set search_path = public as $$
declare st record;
begin
  select * into st from public.item_stock where id = p_item;
  if st.low_stock then
    perform notify_admins('Stock bajo',
      format('%s: quedan %s disponibles (mínimo %s).', st.name, st.available, st.min_stock));
  end if;
end $$;

create or replace function public.after_loan_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare item_name text;
begin
  select name into item_name from public.items where id = new.item_id;
  if tg_op = 'INSERT' then
    perform check_low_stock(new.item_id);
  elsif old.returned_at is null and new.returned_at is not null then
    perform notify_user(new.user_id, 'Devolución registrada',
      format('Se ha registrado la devolución de %s x %s.', new.quantity, item_name));
  end if;
  return new;
end $$;

create trigger loans_after_change
  after insert or update on public.loans
  for each row execute function public.after_loan_change();

create or replace function public.after_item_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.quantity is distinct from old.quantity
     or new.defective is distinct from old.defective
     or new.min_stock is distinct from old.min_stock then
    perform check_low_stock(new.id);
  end if;
  return new;
end $$;

create trigger items_after_update
  after update on public.items
  for each row execute function public.after_item_change();

-- ---------------------------------------------------------------------
-- Incidencias: avisos y cancelación de reservas si el puesto se avería
-- ---------------------------------------------------------------------
create or replace function public.before_incident_update()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.status = 'cerrada' and old.status <> 'cerrada' then
    new.closed_at := now();
  elsif new.status <> 'cerrada' then
    new.closed_at := null;
  end if;
  return new;
end $$;

create trigger incidents_before_update
  before update on public.incidents
  for each row execute function public.before_incident_update();

create or replace function public.after_incident_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r record;
  labels jsonb := '{"reportada":"reportada","abierta":"abierta (parte de reparación)","en_reparacion":"en reparación","cerrada":"cerrada"}';
begin
  if tg_op = 'INSERT' then
    perform notify_admins('Nueva incidencia',
      format('Puesto %s: %s', new.workstation_id, new.title));
  elsif new.status is distinct from old.status then
    perform notify_user(new.reported_by, 'Incidencia actualizada',
      format('Tu incidencia "%s" del puesto %s está %s.',
        new.title, new.workstation_id, labels ->> new.status));
  end if;

  -- Puesto averiado: se cancelan sus reservas futuras
  if new.status in ('abierta', 'en_reparacion') then
    for r in
      update public.reservations set status = 'cancelada'
      where status = 'activa' and workstation_id = new.workstation_id and date >= current_date
      returning *
    loop
      perform notify_user(r.student_id, 'Reserva cancelada',
        format('Tu reserva del %s (%s-%s) se ha cancelado porque el puesto %s está averiado.',
          to_char(r.date, 'DD/MM/YYYY'), fmt_min(r.start_min), fmt_min(r.end_min), r.workstation_id));
    end loop;
  end if;
  return new;
end $$;

create trigger incidents_after_change
  after insert or update on public.incidents
  for each row execute function public.after_incident_change();

-- =====================================================================
-- Seguridad a nivel de fila (RLS)
-- =====================================================================
alter table public.lab_settings       enable row level security;
alter table public.profiles           enable row level security;
alter table public.notifications      enable row level security;
alter table public.workstations       enable row level security;
alter table public.subjects           enable row level security;
alter table public.shifts             enable row level security;
alter table public.shift_workstations enable row level security;
alter table public.reservations       enable row level security;
alter table public.items              enable row level security;
alter table public.loans              enable row level security;
alter table public.subject_materials  enable row level security;
alter table public.incidents          enable row level security;

-- Lectura para cualquier usuario autenticado
create policy "read" on public.lab_settings       for select to authenticated using (true);
create policy "read" on public.profiles           for select to authenticated using (true);
create policy "read" on public.workstations       for select to authenticated using (true);
create policy "read" on public.subjects           for select to authenticated using (true);
create policy "read" on public.shifts             for select to authenticated using (true);
create policy "read" on public.shift_workstations for select to authenticated using (true);
create policy "read" on public.reservations       for select to authenticated using (true);
create policy "read" on public.items              for select to authenticated using (true);
create policy "read" on public.loans              for select to authenticated using (true);
create policy "read" on public.subject_materials  for select to authenticated using (true);
create policy "read" on public.incidents          for select to authenticated using (true);

-- Administración exclusiva del admin
create policy "admin write" on public.lab_settings for all to authenticated
  using (is_admin()) with check (is_admin());
create policy "admin write" on public.workstations for all to authenticated
  using (is_admin()) with check (is_admin());
create policy "admin write" on public.subjects for all to authenticated
  using (is_admin()) with check (is_admin());
create policy "admin write" on public.items for all to authenticated
  using (is_admin()) with check (is_admin());

-- Perfiles: cada uno edita el suyo, el admin todos (el rol lo protege un trigger)
create policy "update own or admin" on public.profiles for update to authenticated
  using (id = auth.uid() or is_admin()) with check (id = auth.uid() or is_admin());

-- Notificaciones: solo las propias
create policy "own" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "own update" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own delete" on public.notifications for delete to authenticated using (user_id = auth.uid());

-- Turnos: admin todos; profesor solo los suyos
create policy "admin or owner" on public.shifts for all to authenticated
  using (is_admin() or (current_role_name() = 'profesor' and professor_id = auth.uid()))
  with check (is_admin() or (current_role_name() = 'profesor' and professor_id = auth.uid()));

create policy "admin or shift owner" on public.shift_workstations for all to authenticated
  using (is_admin() or exists (
    select 1 from public.shifts s where s.id = shift_id and s.professor_id = auth.uid()))
  with check (is_admin() or exists (
    select 1 from public.shifts s where s.id = shift_id and s.professor_id = auth.uid()));

-- Reservas: el alumno crea/cancela las suyas; el admin gestiona todas
create policy "student insert" on public.reservations for insert to authenticated
  with check ((student_id = auth.uid() and current_role_name() = 'alumno') or is_admin());
create policy "owner or admin update" on public.reservations for update to authenticated
  using (student_id = auth.uid() or is_admin())
  with check (student_id = auth.uid() or is_admin());
create policy "admin delete" on public.reservations for delete to authenticated using (is_admin());

-- Préstamos: profesores y alumnos piden; el admin registra devoluciones
create policy "request loan" on public.loans for insert to authenticated
  with check ((user_id = auth.uid() and current_role_name() in ('profesor', 'alumno')) or is_admin());
create policy "admin update" on public.loans for update to authenticated
  using (is_admin()) with check (is_admin());
create policy "admin delete" on public.loans for delete to authenticated using (is_admin());

-- Material por asignatura: admin o profesor responsable / que imparte la asignatura
create or replace function public.can_edit_subject(p_subject bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select is_admin() or exists (
    select 1 from public.subjects where id = p_subject and professor_id = auth.uid()
  ) or exists (
    select 1 from public.shifts where subject_id = p_subject and professor_id = auth.uid()
  );
$$;
create policy "subject editors" on public.subject_materials for all to authenticated
  using (can_edit_subject(subject_id)) with check (can_edit_subject(subject_id));

-- Incidencias: cualquiera notifica; el admin gestiona los partes
create policy "report" on public.incidents for insert to authenticated
  with check (reported_by = auth.uid() and (status = 'reportada' or is_admin()));
create policy "admin update" on public.incidents for update to authenticated
  using (is_admin()) with check (is_admin());
create policy "admin delete" on public.incidents for delete to authenticated using (is_admin());

-- Funciones internas: no expuestas por la API
revoke execute on function public.notify_user(uuid, text, text)  from anon, authenticated, public;
revoke execute on function public.notify_admins(text, text)      from anon, authenticated, public;
revoke execute on function public.check_low_stock(bigint)        from anon, authenticated, public;

-- Tiempo real para refrescar pantallas y avisos
alter publication supabase_realtime add table
  public.notifications, public.shifts, public.reservations, public.incidents,
  public.items, public.loans, public.shift_workstations;

-- ---------------------------------------------------------------------
-- Endurecimiento: las funciones de trigger no se pueden llamar por la API
-- y las auxiliares de RLS solo con sesión iniciada
-- ---------------------------------------------------------------------
alter function public.fmt_min(int) set search_path = public;
alter function public.before_incident_update() set search_path = public;

revoke execute on function
  public.handle_new_user(), public.protect_role_change(), public.validate_shift(),
  public.cancel_reservations_for_shift(), public.validate_reservation(),
  public.validate_loan(), public.after_loan_change(), public.after_item_change(),
  public.after_incident_change(), public.before_incident_update()
from anon, authenticated, public;

revoke execute on function
  public.is_admin(), public.current_role_name(),
  public.can_edit_subject(bigint), public.workstation_is_broken(text)
from anon, public;
grant execute on function
  public.is_admin(), public.current_role_name(),
  public.can_edit_subject(bigint), public.workstation_is_broken(text)
to authenticated;

-- Tiempo real también para asignaturas, su material y la configuración (aforo)
alter publication supabase_realtime add table
  public.subjects, public.subject_materials, public.lab_settings;

-- ---------------------------------------------------------------------
-- Aviso de stock bajo solo al cruzar el mínimo (no en cada movimiento)
-- ---------------------------------------------------------------------
drop function if exists public.check_low_stock(bigint);
create or replace function public.check_low_stock(p_item bigint, p_was_low boolean)
returns void language plpgsql security definer set search_path = public as $$
declare st record;
begin
  select * into st from public.item_stock where id = p_item;
  if st.low_stock and not p_was_low then
    perform notify_admins('Stock bajo',
      format('%s: quedan %s disponibles (mínimo %s).', st.name, st.available, st.min_stock));
  end if;
end $$;
revoke execute on function public.check_low_stock(bigint, boolean) from anon, authenticated, public;

create or replace function public.after_loan_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare st record;
begin
  select * into st from public.item_stock where id = new.item_id;
  if tg_op = 'INSERT' then
    -- Antes del préstamo había new.quantity unidades más disponibles
    perform check_low_stock(new.item_id, (st.available + new.quantity) <= st.min_stock);
  elsif old.returned_at is null and new.returned_at is not null then
    perform notify_user(new.user_id, 'Devolución registrada',
      format('Se ha registrado la devolución de %s x %s.', new.quantity, st.name));
  end if;
  return new;
end $$;

create or replace function public.after_item_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare st record;
begin
  if new.quantity is distinct from old.quantity
     or new.defective is distinct from old.defective
     or new.min_stock is distinct from old.min_stock then
    select * into st from public.item_stock where id = new.id;
    perform check_low_stock(new.id,
      (old.quantity - old.defective - st.on_loan) <= old.min_stock);
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Reservas: no se puede reservar una franja que ya ha empezado.
-- Se usa la hora de España (la base de datos trabaja en UTC).
-- ---------------------------------------------------------------------
create or replace function public.lab_now()
returns timestamp language sql stable set search_path = public as $$
  select (now() at time zone 'Europe/Madrid');
$$;

create or replace function public.validate_reservation()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  s public.lab_settings;
  taken int;
  operative int;
  local_now timestamp := lab_now();
begin
  if new.status <> 'activa' then
    return new;
  end if;
  select * into s from public.lab_settings where id = 1;

  if new.date + make_interval(mins => new.start_min) <= local_now then
    raise exception 'No se puede reservar una franja que ya ha empezado o es anterior a la hora actual';
  end if;
  if extract(isodow from new.date) > 5 then
    raise exception 'El laboratorio solo abre de lunes a viernes';
  end if;
  if new.start_min < s.open_min or new.end_min > s.close_min then
    raise exception 'La reserva debe estar entre las % y las %',
      fmt_min(s.open_min), fmt_min(s.close_min);
  end if;
  if exists (
    select 1 from public.shifts
    where weekday = extract(isodow from new.date)
      and int4range(start_min, end_min) && int4range(new.start_min, new.end_min)
  ) then
    raise exception 'Esa franja coincide con un turno de clase';
  end if;
  if workstation_is_broken(new.workstation_id) then
    raise exception 'El puesto % está averiado', new.workstation_id;
  end if;

  select count(*) into operative from public.workstations w
  where not workstation_is_broken(w.id);
  select count(*) into taken from public.reservations
  where status = 'activa' and date = new.date and id is distinct from new.id
    and int4range(start_min, end_min) && int4range(new.start_min, new.end_min);
  if taken >= least(s.max_capacity, operative) then
    raise exception 'Aforo completo para esa franja';
  end if;

  return new;
end $$;
revoke execute on function public.validate_reservation() from anon, authenticated, public;
