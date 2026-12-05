-- =====================================================================
-- Datos de ejemplo para la demo
-- Contraseña de todos los usuarios de prueba: lab12345
-- =====================================================================
create extension if not exists pgcrypto with schema extensions;

do $$
declare
  u record;
  uid uuid;
begin
  for u in
    select * from (values
      ('admin@example.com',   'Técnico de Laboratorio', 'admin'),
      ('profe1@example.com',  'Laura Gómez',            'profesor'),
      ('profe2@example.com',  'Carlos Ruiz',            'profesor'),
      ('alumno1@example.com', 'Ana Martín',             'alumno'),
      ('alumno2@example.com', 'Pablo Sánchez',          'alumno'),
      ('alumno3@example.com', 'Lucía Fernández',        'alumno')
    ) as t(email, full_name, role)
  loop
    uid := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token,
      email_change_token_current, phone_change, phone_change_token, reauthentication_token
    ) values (
      '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', u.email,
      extensions.crypt('lab12345', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', u.full_name),
      now(), now(), '', '', '', '', '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), uid, uid::text,
            jsonb_build_object('sub', uid::text, 'email', u.email, 'email_verified', true),
            'email', now(), now(), now());
    update public.profiles set role = u.role where id = uid;
  end loop;
end $$;

-- Puestos (según el plano: A junto a la pared, B y C a los lados de la mesa central, D al frente)
insert into public.workstations (id, zone, position, equipment) values
  ('A1','A',1,'Osciloscopio, fuente de alimentación, generador de funciones, multímetro'),
  ('A2','A',2,'Osciloscopio, fuente de alimentación, generador de funciones, multímetro'),
  ('A3','A',3,'Osciloscopio, fuente de alimentación, generador de funciones, multímetro'),
  ('A4','A',4,'Osciloscopio, fuente de alimentación, generador de funciones, multímetro'),
  ('B1','B',1,'Osciloscopio, fuente de alimentación, generador de funciones, multímetro'),
  ('B2','B',2,'Osciloscopio, fuente de alimentación, generador de funciones, multímetro'),
  ('B3','B',3,'Osciloscopio, fuente de alimentación, generador de funciones, multímetro'),
  ('B4','B',4,'Osciloscopio, fuente de alimentación, generador de funciones, multímetro'),
  ('C1','C',1,'Osciloscopio, fuente de alimentación, generador de funciones, multímetro'),
  ('C2','C',2,'Osciloscopio, fuente de alimentación, generador de funciones, multímetro'),
  ('C3','C',3,'Osciloscopio, fuente de alimentación, generador de funciones, multímetro'),
  ('C4','C',4,'Osciloscopio, fuente de alimentación, generador de funciones, multímetro'),
  ('D1','D',1,'Estación de soldadura, analizador lógico, PC');

-- Asignaturas
insert into public.subjects (name, code, professor_id)
select v.name, v.code, p.id
from (values
  ('Electrónica Analógica',      'EA', 'profe1@example.com'),
  ('Electrónica Digital',        'ED', 'profe2@example.com'),
  ('Sistemas Electrónicos',      'SE', 'profe1@example.com'),
  ('Instrumentación Electrónica','IE', 'profe2@example.com')
) v(name, code, email)
join public.profiles p on p.email = v.email;

-- Turnos fijos (minutos desde medianoche)
insert into public.shifts (subject_id, professor_id, group_name, weekday, start_min, end_min)
select s.id, s.professor_id, v.grp, v.wd, v.st, v.en
from (values
  ('EA','G1',1, 540, 660),   -- lunes 9-11
  ('ED','G1',1, 900,1020),   -- lunes 15-17
  ('ED','G2',2, 660, 780),   -- martes 11-13
  ('SE','G1',2,1020,1140),   -- martes 17-19
  ('EA','G2',3, 540, 660),   -- miércoles 9-11
  ('IE','G1',3, 720, 840),   -- miércoles 12-14
  ('IE','G2',4, 600, 720),   -- jueves 10-12
  ('SE','G2',4, 900,1020),   -- jueves 15-17
  ('ED','G3',5, 660, 780)    -- viernes 11-13
) v(code, grp, wd, st, en)
join public.subjects s on s.code = v.code;

-- Cada turno ocupa todos los puestos menos D1 (estación de soldadura)
insert into public.shift_workstations (shift_id, workstation_id)
select sh.id, w.id from public.shifts sh cross join public.workstations w where w.id <> 'D1';

-- Inventario
insert into public.items (name, category, quantity, defective, min_stock, location, description) values
  ('Resistencias 1 kΩ (bolsa 100 u.)', 'Componentes pasivos', 20, 0, 5, 'Armario 1 - Cajón 1', '1/4 W, 5 %'),
  ('Resistencias 10 kΩ (bolsa 100 u.)','Componentes pasivos', 15, 0, 5, 'Armario 1 - Cajón 1', '1/4 W, 5 %'),
  ('Condensadores electrolíticos 100 µF','Componentes pasivos', 60, 2, 20, 'Armario 1 - Cajón 2', '25 V'),
  ('Condensadores cerámicos 100 nF',   'Componentes pasivos', 120, 0, 30, 'Armario 1 - Cajón 2', ''),
  ('Transistores BC547',               'Semiconductores', 80, 3, 20, 'Armario 1 - Cajón 3', 'NPN'),
  ('Amplificador operacional LM741',   'Semiconductores', 25, 1, 10, 'Armario 1 - Cajón 3', ''),
  ('Diodos LED rojos 5 mm',            'Semiconductores', 150, 0, 40, 'Armario 1 - Cajón 4', ''),
  ('Puertas lógicas 74HC00',           'Semiconductores', 12, 0, 10, 'Armario 1 - Cajón 4', 'NAND cuádruple'),
  ('Arduino UNO',                      'Microcontroladores', 15, 1, 4, 'Armario 2 - Balda 1', ''),
  ('ESP32 DevKit',                     'Microcontroladores', 8, 0, 3, 'Armario 2 - Balda 1', ''),
  ('Protoboard 830 puntos',            'Prototipado', 30, 2, 8, 'Armario 2 - Balda 2', ''),
  ('Multímetro digital portátil',      'Instrumentación', 10, 1, 3, 'Armario 3', ''),
  ('Sonda de osciloscopio x10',        'Instrumentación', 20, 2, 6, 'Armario 3', ''),
  ('Cables Dupont (pack 40)',          'Cables y conectores', 25, 0, 6, 'Armario 2 - Balda 3', 'Macho-macho'),
  ('Cables banana-cocodrilo',          'Cables y conectores', 40, 4, 10, 'Armario 2 - Balda 3', ''),
  ('Soldador de estaño',               'Herramientas', 4, 0, 2, 'Puesto D1', '');

-- Material que necesita cada asignatura
insert into public.subject_materials (subject_id, item_id, quantity)
select s.id, i.id, v.qty
from (values
  ('EA','Amplificador operacional LM741', 15),
  ('EA','Transistores BC547', 30),
  ('EA','Sonda de osciloscopio x10', 12),
  ('ED','Puertas lógicas 74HC00', 15),
  ('ED','Protoboard 830 puntos', 15),
  ('ED','Diodos LED rojos 5 mm', 60),
  ('SE','Arduino UNO', 12),
  ('SE','Cables Dupont (pack 40)', 12),
  ('IE','Multímetro digital portátil', 8),
  ('IE','Sonda de osciloscopio x10', 12)
) v(code, item, qty)
join public.subjects s on s.code = v.code
join public.items i on i.name = v.item;

-- Préstamos de ejemplo
insert into public.loans (item_id, user_id, quantity, due_date, notes)
select i.id, p.id, v.qty, current_date + v.days, v.notes
from (values
  ('Arduino UNO',         'alumno1@example.com', 1, 7, 'Proyecto de SE'),
  ('ESP32 DevKit',        'profe1@example.com',  4, 14, 'Prácticas de SE'),
  ('Multímetro digital portátil','alumno2@example.com', 1, 3, '')
) v(item, email, qty, days, notes)
join public.items i on i.name = v.item
join public.profiles p on p.email = v.email;

-- Incidencias de ejemplo
insert into public.incidents (workstation_id, reported_by, title, description, priority, status)
select v.ws, p.id, v.title, v.descr, v.prio, v.status
from (values
  ('C3','alumno2@example.com','El osciloscopio no enciende','No da señal al pulsar el botón de encendido.','alta','en_reparacion'),
  ('A2','alumno1@example.com','Ruido en la fuente de alimentación','La salida de 5 V oscila bastante.','media','reportada')
) v(ws, email, title, descr, prio, status)
join public.profiles p on p.email = v.email;

-- Las notificaciones generadas por los datos de ejemplo no aportan nada
delete from public.notifications;
