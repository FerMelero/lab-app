# Lab Electrónica

Aplicación móvil multiplataforma (Android e iOS) desarrollada con React Native y Expo para gestionar el
laboratorio de electrónica: turnos de clase, acceso libre con reservas, inventario de material y puestos
de trabajo.

Práctica de Evaluación Continua 3 — Diseño y despliegue de aplicaciones multiplataforma.

## Tecnologías

- React Native con Expo (SDK 58) y JavaScript.
- Expo Router para la navegación (pestañas y pilas de pantallas).
- Componentes funcionales y Hooks: `useState`, `useEffect`, `useCallback`, `useMemo`, `useContext`.
- Supabase como backend: base de datos PostgreSQL, autenticación, permisos por fila (RLS) y tiempo real.
- AsyncStorage para mantener la sesión iniciada en el dispositivo.

## Roles

| Rol | Permisos |
|---|---|
| Administrador | Gestiona turnos, inventario, préstamos, asignaturas, partes de incidencia, aforo y roles de usuario. |
| Profesor | Crea y edita sus propios turnos, indica el material de sus asignaturas, pide préstamos y notifica incidencias. |
| Alumno | Reserva y cancela puestos en las franjas de acceso libre, pide préstamos y notifica incidencias. |

Las cuentas nuevas se registran como alumno. El administrador puede cambiar el rol desde la pantalla de usuarios.

## Funcionalidades

### 1. Turnos de profesores y asignaturas
- Alta, edición y borrado de turnos fijos: asignatura, profesor, grupo, día, hora de inicio y de fin.
- Vista semanal en forma de calendario (lunes a viernes, de 9:00 a 21:00) y vista de lista por días.
- Los turnos no pueden solaparse. Se avisa en el formulario y además lo impide la base de datos.
- Cada turno tiene asignados los puestos que ocupa, que se eligen sobre el plano del laboratorio.

### 2. Turnos de acceso libre
- La jornada se divide en franjas de 2 horas. Las horas ocupadas por clases se descuentan de cada franja
  (por ejemplo, con una clase de 10:00 a 12:00 queda libre la franja de 9:00 a 10:00).
- El alumno reserva una franja eligiendo un puesto libre en el plano y puede cancelar su reserva.
- Control de aforo: el máximo lo configura el administrador y nunca supera el número de puestos operativos.
- No se puede reservar una franja que ya ha empezado, ni dos franjas a la misma hora.

### 3. Inventario
- Listado de material con nombre, categoría, cantidad, estado y ubicación.
- Búsqueda por texto y filtros por categoría, disponibilidad, stock bajo y unidades defectuosas.
- Alta, baja y modificación de material (administrador).
- Préstamos: profesores y alumnos los solicitan indicando cantidad y fecha de devolución; el administrador
  registra la devolución.
- Marcado de unidades defectuosas, tanto desde la ficha del material como al registrar una devolución.
- Aviso de stock bajo cuando las unidades disponibles llegan al mínimo configurado.
- Cada asignatura indica el material que necesita y se comprueba si el stock disponible lo cubre.

### 4. Puestos de trabajo
- Plano del laboratorio con los 13 puestos y su estado (libre, ocupado, reservado o averiado) para el día
  y la hora seleccionados.
- Ficha de cada puesto con su equipamiento, la agenda del día y el historial de incidencias.
- Cualquier usuario puede notificar una incidencia en un puesto.
- El administrador gestiona los partes de reparación: notificada, parte abierto, en reparación y cerrada.
  Mientras el parte está abierto el puesto aparece como averiado y se cancelan sus reservas.

### Otros
- Notificaciones dentro de la app (reservas canceladas, nuevas incidencias, stock bajo, devoluciones).
- Actualización en tiempo real: los cambios hechos desde otro dispositivo se ven sin recargar.

## Plano del laboratorio

```
 pared | mesa | A1   B1 |        | C1
       |      | A2   B2 |  mesa  | C2
       |      | A3   B3 | central| C3
       |      | A4   B4 |        | C4
                          D1
```

## Estructura del proyecto

```
lab-app/                          Aplicación Expo
  src/app/                        Pantallas (cada archivo es una ruta de Expo Router)
    _layout.js                    Proveedores de contexto y rutas protegidas por sesión
    login.js, registro.js
    (app)/                        Zona privada
      (tabs)/                     Inicio, Horario, Acceso libre, Inventario, Puestos
      turno/[id].js               Formulario de turno
      reserva.js                  Reserva de puesto en una franja
      puesto/[id].js              Ficha de puesto
      incidencias.js, incidencia/ Incidencias y partes de reparación
      material/                   Ficha y formulario de material
      prestamos.js                Préstamos
      asignaturas.js, asignatura/ Material necesario por asignatura
      usuarios.js                 Gestión de roles
      notificaciones.js
  src/context/                    AuthContext, LabContext, NotificationsContext
  src/components/                 Plano del laboratorio, selectores, tarjetas y componentes de interfaz
  src/lib/                        Cliente de Supabase, cálculo de franjas y estados, consultas, tiempo real
supabase/migrations/
  001_schema.sql                  Tablas, vista de stock y funciones auxiliares
  002_logic.sql                   Reglas de negocio (triggers), permisos (RLS) y tiempo real
  003_seed.sql                    Datos de ejemplo y usuarios de prueba
```

## Base de datos

Tablas principales: `profiles`, `subjects`, `shifts`, `shift_workstations`, `reservations`,
`workstations`, `items`, `loans`, `subject_materials`, `incidents`, `notifications` y `lab_settings`.
La vista `item_stock` calcula para cada material las unidades prestadas, las disponibles y si tiene stock bajo.

Las reglas importantes se comprueban en la base de datos, de modo que se cumplen aunque falle la app:

- Restricciones de exclusión para que no se solapen turnos, ni dos reservas del mismo puesto o del mismo alumno.
- Triggers que validan las reservas (horario, sin clase, puesto operativo, aforo y hora actual) y los
  préstamos (stock suficiente).
- Triggers que generan las notificaciones y cancelan reservas cuando se programa una clase o se avería un puesto.
- Políticas RLS según el rol de cada usuario.

## Puesta en marcha

### Backend

1. Crear un proyecto en Supabase.
2. Ejecutar en el editor SQL, en orden, los archivos de `supabase/migrations/`.
3. En Authentication → Sign In / Providers → Email, desactivar "Confirm email" para que el registro
   no requiera confirmar el correo.

### Aplicación

```bash
cd lab-app
cp .env.example .env     # rellenar con la URL y la clave publishable del proyecto de Supabase
npm install
npx expo start
```

Escanear el código QR con la aplicación Expo Go (Android o iOS).

### Cuentas de prueba

Contraseña de todas las cuentas: `lab12345`. En la pantalla de inicio de sesión hay accesos rápidos.

| Rol | Email |
|---|---|
| Administrador | admin@example.com |
| Profesor | profe1@example.com (Laura Gómez), profe2@example.com (Carlos Ruiz) |
| Alumno | alumno1@example.com, alumno2@example.com, alumno3@example.com |
