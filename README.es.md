# Mr. Darcy Capital

Aplicación web instalable (PWA) para llevar las finanzas de un hogar: ingresos, gastos, presupuesto por categoría, tarjetas, créditos y metas de ahorro. Varias personas del mismo hogar ven y editan los mismos datos. Está hecha con React, TypeScript y Vite, y usa [Supabase](https://supabase.com) como base de datos y para el inicio de sesión. No tiene servidor propio.

> **Las cifras son estimadas.** Los saldos, intereses, cuotas y plazos que muestra la app son cálculos aproximados a partir de lo que tú registras. **No reemplazan el extracto de tu banco**, que es lo que manda. Ajusta los saldos con cada extracto. Esto no es asesoría financiera.

## Contenido

1. [Probarla sin configurar nada](#1-probarla-sin-configurar-nada)
2. [Crear tu propio Supabase](#2-crear-tu-propio-supabase)
3. [Ejecutar las migraciones en orden](#3-ejecutar-las-migraciones-en-orden)
4. [Configurar el correo y las contraseñas](#4-configurar-el-correo-y-las-contraseñas)
5. [Crear el archivo `.env.local`](#5-crear-el-archivo-envlocal)
6. [Probarla en tu computador con la nube](#6-probarla-en-tu-computador-con-la-nube)
7. [Publicarla en Vercel](#7-publicarla-en-vercel)
8. [Configurar Site URL en Supabase](#8-configurar-site-url-en-supabase)
9. [Instalarla en el celular](#9-instalarla-en-el-celular)
10. [Cerrar los registros](#10-cerrar-los-registros)

Después: [actualizar una base con datos](#actualizar-una-base-que-ya-tiene-datos), [arquitectura](#arquitectura), [cómo calcula](#cómo-calcula), [seguridad](#seguridad), [límites](#límites), [comandos](#comandos) y [licencia](#licencia).

## Antes de empezar

Necesitas:

- [Node.js](https://nodejs.org) 22 o más reciente (la versión LTS sirve).
- [Git](https://git-scm.com) y una cuenta de [GitHub](https://github.com).
- Una cuenta gratuita en [Supabase](https://supabase.com) y otra en [Vercel](https://vercel.com).

Descarga el código y entra a la carpeta:

```bash
git clone <la-dirección-de-tu-copia-del-repositorio>
cd cuentas-claras
npm install
```

## 1. Probarla sin configurar nada

```bash
npm run dev
```

Abre la dirección que aparece en la terminal (normalmente `http://localhost:5173`) y elige **Ver con datos de ejemplo**. Los datos de ejemplo son inventados y se guardan solo en tu navegador, no en la nube.

## 2. Crear tu propio Supabase

Cada persona o familia usa **su propio proyecto**. Así tus datos son solo tuyos.

1. Entra a [supabase.com/dashboard](https://supabase.com/dashboard) y crea un proyecto nuevo (**New project**).
2. Elige un nombre, una contraseña de base de datos (guárdala en un lugar seguro, aquí no se usa) y una región cercana.
3. Espera a que el proyecto termine de crearse.

## 3. Ejecutar las migraciones en orden

Las migraciones son archivos SQL que crean las tablas y los permisos. Están en `supabase/migrations/` y **se ejecutan una sola vez cada una, en este orden**:

| Orden | Archivo                   | Qué hace                                                                                          |
| ----- | ------------------------- | ------------------------------------------------------------------------------------------------- |
| 1     | `0001_init.sql`           | Crea tablas, permisos por hogar (RLS) y las funciones para crear, entrar y salir de un hogar.      |
| 2     | `0002_integridad.sql`     | Valida que categorías, tarjetas y metas coincidan con el tipo de movimiento. Pone un tope a montos. |
| 3     | `0003_intereses.sql`      | Agrega tipo de tasa (E.A. o N.M.V.), seguro mensual y fecha del último pago a los créditos.        |
| 4     | `0004_proteger_hogar.sql` | Impide que la última persona salga del hogar, para no perder los datos por accidente.             |

Para cada archivo:

1. En Supabase, abre **SQL Editor** y pulsa **New query**.
2. Abre el archivo en tu computador, copia **todo** su contenido y pégalo en el editor.
3. Pulsa **Run**. Debe decir que terminó con éxito.
4. Repite con el siguiente archivo. No te saltes ninguno ni cambies el orden.

## 4. Configurar el correo y las contraseñas

En Supabase, en la sección **Authentication**:

- Deja activada la confirmación de correo (**Confirm email**).
- En la configuración del proveedor **Email**, fija la longitud mínima de contraseña en **12**. La app ya lo exige al crear o cambiar una contraseña, pero la API de Supabase solo respeta lo que configures aquí.

Los nombres exactos de los menús pueden cambiar con el tiempo; busca opciones con ese significado.

## 5. Crear el archivo `.env.local`

La app necesita dos datos de tu proyecto de Supabase:

1. En Supabase, abre **Settings > API Keys** y copia la clave **publishable** (empieza con `sb_publishable_`).
2. En **Settings > API** (o en la página principal del proyecto) copia la **URL del proyecto**, que tiene la forma `https://tu-proyecto.supabase.co`.
3. En la carpeta del proyecto, copia `.env.example` con el nombre `.env.local`:

   ```bash
   cp .env.example .env.local
   ```

4. Abre `.env.local` y reemplaza los dos valores:

   ```
   VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

La clave **publishable** puede estar en el navegador: los permisos los aplica la base de datos (RLS). **Nunca** pongas aquí la clave secreta (la que se llama *secret* o `service_role`) y **nunca** subas `.env.local` a GitHub. Ya está en `.gitignore`.

## 6. Probarla en tu computador con la nube

```bash
npm run dev
```

Abre la dirección que aparece, pulsa **Crear cuenta**, confirma el correo y crea tu hogar. Si ves **Falta conectar la base de datos**, revisa el paso 5 y reinicia `npm run dev`.

## 7. Publicarla en Vercel

1. Sube tu copia del proyecto a un repositorio de GitHub. Se recomienda que sea **privado**.
2. En [vercel.com](https://vercel.com), pulsa **Add New > Project** e importa ese repositorio. Vercel detecta Vite solo.
3. Antes de desplegar, abre **Environment Variables** y agrega las mismas dos variables del paso 5: `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. Pulsa **Deploy**. Al terminar, Vercel te da una dirección como `https://tu-app.vercel.app`.

El archivo `vercel.json` agrega cabeceras de seguridad, entre ellas una política de contenido (CSP). En `connect-src` permite conectarse a `https://*.supabase.co`, es decir, a cualquier proyecto de Supabase. Si quieres que solo pueda hablar con el tuyo, cámbialo por `https://tu-proyecto.supabase.co` y ajusta `tests/headers.test.ts`.

## 8. Configurar Site URL en Supabase

Sin este paso fallan los enlaces del correo de confirmación y de recuperar contraseña.

1. En Supabase, abre **Authentication > URL Configuration**.
2. En **Site URL** pon la dirección de Vercel, por ejemplo `https://tu-app.vercel.app`.
3. En **Redirect URLs** agrega esa misma dirección.
4. Guarda.

## 9. Instalarla en el celular

Abre la dirección de Vercel en el celular.

- **Android (Chrome):** menú de los tres puntos > **Instalar app**.
- **iPhone (Safari):** botón Compartir > **Agregar a inicio**.

También hay un botón **Instalar app** en **Ajustes** cuando el navegador lo permite.

## 10. Cerrar los registros

1. Crea tu cuenta y tu hogar en la app.
2. Para invitar a alguien: **Ajustes > Invitar a alguien**. El código sirve una sola vez.
3. Cuando ya estén todas las personas, en Supabase abre **Authentication** y desactiva los registros nuevos (la opción tipo **Allow new users to sign up**). Con eso nadie más puede crear cuentas en tu proyecto.

Si algún día necesitas invitar a alguien más, activa la opción de nuevo, deja que se registre y vuelve a desactivarla.

## Actualizar una base que ya tiene datos

Si ya usas la app y sale una migración nueva, ejecuta **solo las que aún no aplicaste**, en orden y una vez cada una.

- `0002_integridad.sql` empieza con una consulta de solo lectura, en los comentarios del inicio. Cópiala y ejecútala antes. Si devuelve filas, corrígelas primero; de lo contrario la migración falla completa y no cambia nada.
- `0003_intereses.sql` solo agrega columnas. Deja los créditos existentes con tasa E.A., seguro 0 y sin fecha de último pago.
- `0004_proteger_hogar.sql` no toca datos.

Haz una copia de seguridad antes (por ejemplo, **Ajustes > Descargar movimientos para Excel**).

## Arquitectura

```mermaid
flowchart LR
  UI[Pantallas y formularios React] --> CALC[finance.ts<br/>cálculos puros]
  UI --> API[Interfaz Api]
  API --> DEMO[demo.ts<br/>datos de ejemplo]
  API --> CLOUD[supabase.ts]
  CLOUD -->|HTTPS + JWT| SB[API de Supabase]
  SB --> DB[(PostgreSQL<br/>RLS, restricciones, triggers)]
```

No hay servidor propio. El navegador habla directo con Supabase, así que cada permiso lo aplica la base de datos y no la interfaz.

## Cómo calcula

Recuerda que son **estimaciones**. Ajusta los saldos con tu extracto.

- **Te queda del mes** = ingresos − gastos en efectivo o cuenta − pagos de deudas − ahorro. No arrastra lo que sobró del mes anterior.
- **Compra con tarjeta**: gasta presupuesto y sube la deuda ese día; sale del dinero disponible cuando pagas la tarjeta. Sus cuotas empiezan el mes siguiente.
- **Tarjetas**: el saldo no incluye intereses ni cuota de manejo. Ajústalo con el extracto.
- **Créditos**: la pantalla Deudas muestra **Hoy debes** (capital, intereses hasta hoy y total) y **Próxima cuota** (intereses, capital, seguros y total). El total de arriba incluye los intereses.
  - La tasa se registra como la dice el banco, **E.A.** o **N.M.V.** La tasa mensual es `(1+t)^(1/12)-1` para E.A. y `t/12` para N.M.V.
  - Intereses = capital × tasa mensual × días/30, con días 30/360 desde la fecha del último pago. Si no la escribes, se cuenta desde la fecha del saldo.
  - Cada pago cubre primero el seguro (una vez al mes), luego los intereses y al final el capital. Los intereses que no alcanza a cubrir quedan pendientes: no se suman al capital ni generan más intereses. Cada pago muestra su desglose.
  - Se da por hecho que el último pago ya cubrió el seguro de su mes. Si un pago no alcanza para el seguro completo, ese mes cuenta como cubierto.
  - La cuota que registras es la **total, con seguros**. El plazo estimado usa la cuota sin el seguro.
- **Ajustar saldo** reemplaza el saldo calculado; desde ahí solo cuentan los movimientos nuevos. En un crédito pide también la fecha del último pago: el saldo del extracto ya incluye los pagos hasta ese día y los intereses corren desde ahí.

## Seguridad

- Cada tabla tiene seguridad por filas (RLS): una persona solo ve y edita los datos de su hogar. Las reglas viven en la base de datos, no solo en la pantalla.
- La clave que usa la app es la **publishable**. Es pública por diseño. La clave secreta nunca debe estar en el código ni en Vercel.
- `vercel.json` agrega una política de contenido (CSP), `nosniff`, `Referrer-Policy` y `Permissions-Policy`, y no permite que la página se muestre dentro de otra (`frame-ancestors 'none'`).
- La sesión se guarda en el navegador (`localStorage`), como hace Supabase por defecto. El service worker solo guarda la interfaz, nunca tus datos.
- Todas las personas del hogar ven y editan todo, incluido borrar movimientos.
- Si encuentras un fallo de seguridad, avísalo de forma privada al mantenedor del repositorio donde lo encontraste antes de publicarlo.

## Límites

- **Salir del hogar** solo aparece si hay más de una persona. La última persona no puede salir y no se borra nada.
- Necesita internet para cargar y guardar datos. Sin conexión solo abre la interfaz.
- No se conecta con bancos ni envía recordatorios.
- El plan gratuito de Supabase pausa proyectos con poca actividad durante una semana. Se reactivan desde su panel.
- `npm audit` reporta avisos moderados en `workbox-build`. Solo se usa al compilar; no llega a la app.

## Comandos

- `npm run dev`: servidor local en `http://localhost:5173`.
- `npm test`: cálculos, permisos y reglas de integridad (aplica las migraciones en orden en un Postgres embebido, sin tocar Supabase).
- `npm run build`: compila en `dist/`.
- `npm run preview`: sirve lo compilado.

## Licencia

[MIT](LICENSE). Puedes usarla, copiarla y modificarla. Se ofrece tal cual, sin garantía.
