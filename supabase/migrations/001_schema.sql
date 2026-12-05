-- =====================================================================
-- Laboratorio de Electrónica - Esquema de base de datos
-- =====================================================================
create extension if not exists btree_gist;

-- ---------------------------------------------------------------------
-- Configuración general del laboratorio (una sola fila)
-- ---------------------------------------------------------------------
create table public.lab_settings (
  id            int primary key default 1 check (id = 1),
  open_min      int not null default 540,   -- 09:00 (minutos desde medianoche)
  close_min     int not null default 1260,  -- 21:00
  slot_minutes  int not null default 120,   -- franjas de acceso libre de 2 h
  max_capacity  int not null default 13 check (max_capacity > 0)
);
insert into public.lab_settings (id) values (1);

-- ---------------------------------------------------------------------
-- Perfiles de usuario (1:1 con auth.users)
-- ---------------------------------------------------------------------
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null default '',
  email      text,
  role       text not null default 'alumno' check (role in ('admin', 'profesor', 'alumno')),
  created_at timestamptz not null default now()
);

-- Rol del usuario actual (security definer para evitar recursión en RLS)
create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false);
$$;

-- Al registrarse un usuario se crea su perfil como alumno
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email,
    'alumno'
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Solo un administrador puede cambiar roles
create or replace function public.protect_role_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() nulo = operación del servidor (migraciones / panel de Supabase)
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin() then
    raise exception 'Solo un administrador puede cambiar el rol de un usuario';
  end if;
  return new;
end $$;

create trigger profiles_protect_role
  before update on public.profiles
  for each row execute function public.protect_role_change();

-- ---------------------------------------------------------------------
-- Notificaciones dentro de la app
-- ---------------------------------------------------------------------
create table public.notifications (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  title      text not null,
  body       text not null default '',
  read       boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, read);

create or replace function public.notify_user(p_user uuid, p_title text, p_body text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, title, body) values (p_user, p_title, p_body);
$$;

create or replace function public.notify_admins(p_title text, p_body text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, title, body)
  select id, p_title, p_body from public.profiles where role = 'admin';
$$;

-- ---------------------------------------------------------------------
-- Puestos de trabajo
-- ---------------------------------------------------------------------
create table public.workstations (
  id        text primary key,               -- 'A1', 'B3', 'D1'...
  zone      text not null,                  -- 'A' | 'B' | 'C' | 'D'
  position  int  not null,
  equipment text not null default '',       -- equipos del puesto
  notes     text not null default ''
);

-- ---------------------------------------------------------------------
-- Asignaturas
-- ---------------------------------------------------------------------
create table public.subjects (
  id           bigint generated always as identity primary key,
  name         text not null unique,
  code         text not null default '',
  professor_id uuid references public.profiles (id) on delete set null, -- profesor responsable
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Turnos fijos (clases semanales)
-- ---------------------------------------------------------------------
create table public.shifts (
  id           bigint generated always as identity primary key,
  subject_id   bigint not null references public.subjects (id) on delete cascade,
  professor_id uuid   not null references public.profiles (id) on delete cascade,
  group_name   text   not null,
  weekday      smallint not null check (weekday between 1 and 5),  -- 1 = lunes
  start_min    int not null,
  end_min      int not null,
  created_at   timestamptz not null default now(),
  check (start_min < end_min),
  check (start_min % 30 = 0 and end_min % 30 = 0),
  -- Evita solapamientos entre turnos del mismo día
  constraint shifts_no_overlap
    exclude using gist (weekday with =, int4range(start_min, end_min) with &&)
);

create table public.shift_workstations (
  shift_id       bigint not null references public.shifts (id) on delete cascade,
  workstation_id text   not null references public.workstations (id) on delete cascade,
  primary key (shift_id, workstation_id)
);

-- ---------------------------------------------------------------------
-- Reservas de acceso libre
-- ---------------------------------------------------------------------
create table public.reservations (
  id             bigint generated always as identity primary key,
  student_id     uuid not null references public.profiles (id) on delete cascade,
  workstation_id text not null references public.workstations (id) on delete cascade,
  date           date not null,
  start_min      int  not null,
  end_min        int  not null,
  status         text not null default 'activa' check (status in ('activa', 'cancelada')),
  created_at     timestamptz not null default now(),
  check (start_min < end_min),
  -- Un puesto no puede tener dos reservas a la vez
  constraint reservations_workstation_free
    exclude using gist (workstation_id with =, date with =, int4range(start_min, end_min) with &&)
    where (status = 'activa'),
  -- Un alumno no puede tener dos reservas a la vez
  constraint reservations_student_once
    exclude using gist (student_id with =, date with =, int4range(start_min, end_min) with &&)
    where (status = 'activa')
);

-- ---------------------------------------------------------------------
-- Inventario
-- ---------------------------------------------------------------------
create table public.items (
  id          bigint generated always as identity primary key,
  name        text not null,
  category    text not null,
  quantity    int  not null default 0 check (quantity >= 0),
  defective   int  not null default 0 check (defective >= 0),
  min_stock   int  not null default 0 check (min_stock >= 0),
  location    text not null default '',
  description text not null default '',
  created_at  timestamptz not null default now(),
  check (defective <= quantity)
);

create table public.loans (
  id          bigint generated always as identity primary key,
  item_id     bigint not null references public.items (id) on delete cascade,
  user_id     uuid   not null references public.profiles (id) on delete cascade,
  quantity    int    not null check (quantity > 0),
  loaned_at   timestamptz not null default now(),
  due_date    date,
  returned_at timestamptz,
  notes       text not null default ''
);

create table public.subject_materials (
  subject_id bigint not null references public.subjects (id) on delete cascade,
  item_id    bigint not null references public.items (id) on delete cascade,
  quantity   int    not null check (quantity > 0),
  primary key (subject_id, item_id)
);

-- Stock calculado: disponible = total - defectuosos - prestados
create view public.item_stock with (security_invoker = true) as
select
  i.*,
  coalesce(l.on_loan, 0)::int                                   as on_loan,
  (i.quantity - i.defective - coalesce(l.on_loan, 0))::int      as available,
  (i.quantity - i.defective - coalesce(l.on_loan, 0)) <= i.min_stock as low_stock
from public.items i
left join (
  select item_id, sum(quantity) as on_loan
  from public.loans where returned_at is null group by item_id
) l on l.item_id = i.id;

-- ---------------------------------------------------------------------
-- Incidencias y partes de reparación
--   reportada      -> aviso de un usuario
--   abierta        -> parte de incidente abierto por el admin (puesto averiado)
--   en_reparacion  -> en reparación (puesto averiado)
--   cerrada        -> reparado / descartado
-- ---------------------------------------------------------------------
create table public.incidents (
  id             bigint generated always as identity primary key,
  workstation_id text not null references public.workstations (id) on delete cascade,
  reported_by    uuid not null references public.profiles (id) on delete cascade,
  title          text not null,
  description    text not null default '',
  priority       text not null default 'media' check (priority in ('baja', 'media', 'alta')),
  status         text not null default 'reportada'
                 check (status in ('reportada', 'abierta', 'en_reparacion', 'cerrada')),
  resolution     text not null default '',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  closed_at      timestamptz
);

create or replace function public.workstation_is_broken(p_ws text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.incidents
    where workstation_id = p_ws and status in ('abierta', 'en_reparacion')
  );
$$;
