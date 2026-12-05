# Lab Electrónica — App de gestión del laboratorio

Aplicación móvil multiplataforma (Android / iOS) hecha con **React Native + Expo** para gestionar el
laboratorio de electrónica: turnos de clase, acceso libre con reservas, inventario y puestos de trabajo.

## Estructura

```
lab-app/                 App Expo (JavaScript, Expo Router)
  src/app/               Pantallas (cada archivo es una ruta)
    login.js, registro.js
    (app)/               Zona privada (requiere sesión)
      (tabs)/            Pestañas: Inicio, Horario, Acceso libre, Inventario, Puestos
  src/context/           AuthContext, NotificationsContext (useContext)
  src/lib/               Cliente de Supabase, utilidades de horario, errores, tiempo real
  src/components/        Componentes de interfaz reutilizables
supabase/migrations/     Esquema SQL, reglas de negocio, permisos (RLS) y datos de ejemplo
```

## Backend (Supabase)

- **Auth**: email + contraseña. Cada usuario tiene un perfil con rol `admin`, `profesor` o `alumno`.
- **Permisos (RLS)**: el admin gestiona todo; el profesor solo sus turnos; el alumno sus reservas.
- **Reglas en la base de datos**:
  - Los turnos no se pueden solapar (restricción de exclusión).
  - Las reservas solo en franjas sin clase, en puestos no averiados y sin superar el aforo.
  - Los préstamos no pueden superar el stock disponible; aviso automático de stock bajo.
  - Al abrir un parte de reparación el puesto pasa a averiado y se cancelan sus reservas.
- **Tiempo real**: las pantallas y las notificaciones se actualizan solas.

## Ejecutar

```bash
cd lab-app
cp .env.example .env     # y rellenar URL y clave publishable de Supabase
npm install
npx expo start           # escanear el QR con Expo Go
```

### Cuentas de prueba (contraseña `lab12345`)

| Rol | Email |
|---|---|
| Administrador | admin@example.com |
| Profesor | profe1@example.com, profe2@example.com |
| Alumno | alumno1@example.com, alumno2@example.com, alumno3@example.com |
