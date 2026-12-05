# Migración de Supabase a MySQL

Guía paso a paso para pasar Italia Atelier de Supabase a MySQL propio.

---

## Qué cambió y por qué

Antes el navegador hablaba **directo** con Supabase. Eso era posible porque
Supabase expone su base de datos por HTTP y la protege con RLS.

MySQL no funciona así: **no se puede consultar desde el navegador**. Por eso
ahora hay un backend en medio.

```
ANTES                              AHORA

Navegador                          Navegador
    │                                  │  fetch + token JWT
    ▼                                  ▼
Supabase                           API Express  (carpeta server/)
  · PostgreSQL                         │
  · Auth                               ├─ MySQL          (datos)
  · Storage                            ├─ server/uploads (imágenes y videos)
  · Edge Function                      └─ Facebook CAPI
```

| Antes | Ahora |
|---|---|
| PostgreSQL de Supabase | MySQL |
| Supabase Auth | Login propio con JWT + bcrypt |
| Supabase Storage | Carpeta `server/uploads/`, servida por Express |
| Edge Function `facebook-capi` | `POST /api/capi` |
| RLS (Row Level Security) | El middleware `requireAuth` en cada ruta de escritura |
| `src/lib/supabase.js` | `src/lib/api.js` (mismas funciones, mismo `{ data, error }`) |

Los componentes de React casi no cambiaron: `getActiveProducts()`,
`getSetting()`, `signIn()` y compañía siguen llamándose igual y devolviendo lo
mismo. Solo cambió lo que hay por debajo.

---

## Requisitos

- Node.js 20 o superior
- Un servidor MySQL 8 (local con Laragon/XAMPP, o en tu VPS o hosting)

---

## Paso 1 — Configurar el backend

```bash
cd server
npm install
```

El archivo `server/.env` ya está creado con un `JWT_SECRET` generado y tu token
de Facebook. **Solo tienes que completar los datos de MySQL:**

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=tu-contraseña
DB_NAME=italia_atelier
```

> `server/.env` nunca debe subirse a git. Ya está en `.gitignore`.

---

## Paso 2 — Crear las tablas

```bash
cd server
npm run db:setup
```

Esto crea la base de datos, las 6 tablas y unos datos de ejemplo
(4 categorías y las configuraciones del sitio).

**Si vas a importar tus datos reales de Supabase**, sáltate los datos de
ejemplo para no mezclarlos:

```bash
npm run db:setup -- --solo-esquema
```

---

## Paso 3 — Traer tus datos de Supabase

> ⚠️ **Haz este paso mientras tu proyecto de Supabase siga funcionando.**
> Si se apaga del todo, ya no podrás bajar ni los datos ni las fotos.

### Opción A — Automática (recomendada)

1. Entra al panel de Supabase → **Settings → API**
2. Copia la clave **`service_role`** (la larga, no la `anon`)
3. Pégala en `server/.env`:

```env
SUPABASE_URL=https://tu-proyecto.supabase.co
SUPABASE_KEY=la-service-role-key
```

4. Ejecuta:

```bash
npm run migrate:data
```

Copia `categorias`, `productos_catalogo`, `settings` y `registros_autorizados`
conservando los mismos UUID, así que las relaciones producto → categoría
quedan intactas. Se puede correr varias veces: actualiza, no duplica.

### Opción B — Desde CSV (si Supabase ya no arranca bien)

1. En Supabase → **Table Editor** → cada tabla → **Export to CSV**
2. Guarda los archivos en `server/data/` con estos nombres exactos:

```
server/data/categorias.csv
server/data/productos_catalogo.csv
server/data/settings.csv
server/data/registros_autorizados.csv
```

3. Ejecuta:

```bash
node scripts/import-from-csv.js
```

---

## Paso 4 — Bajar las fotos y los videos

```bash
npm run migrate:files
```

Recorre la base de datos buscando URLs de Supabase Storage, descarga cada
archivo a `server/uploads/` y reescribe las URLs para que apunten a tu
servidor.

Si algún archivo falla, **conserva su URL vieja** y te lo avisa: puedes
volver a subirlo a mano desde el panel de administración.

> Este paso solo se puede hacer una vez, mientras Supabase responda. Después
> de ejecutarlo, las URLs de la base ya no apuntan a Supabase.

---

## Paso 5 — Crear tu usuario de administrador

Las contraseñas **no se pueden migrar**: Supabase guarda los hashes con su
propio formato y no se pueden traducir. Hay que crear el usuario de nuevo.

```bash
npm run db:admin
```

Te pide correo y contraseña. También puedes pasarlos directo:

```bash
npm run db:admin -- tucorreo@italiatelier.com tuContraseñaSegura
```

El correo queda además en la lista de autorizados.

### Autorizar a otras personas

Para que alguien más pueda registrarse en `/register`, su correo debe estar
en `registros_autorizados`:

```sql
INSERT INTO registros_autorizados (id, email, registrado)
VALUES (UUID(), 'nuevo@italiatelier.com', 0);
```

---

## Paso 6 — Levantar todo

Dos terminales:

```bash
# Terminal 1 — la API
cd server
npm run dev          # http://localhost:3001

# Terminal 2 — la web
npm run dev          # http://localhost:5173
```

Comprueba que la API responde:

```bash
curl http://localhost:3001/api/health
# {"ok":true,"db":"up"}
```

Entra a `http://localhost:5173/login` con el usuario del paso 5.

---

## Paso 7 — Limpieza final

Cuando confirmes que todo funciona, borra de `server/.env` las dos líneas de
la migración:

```env
SUPABASE_URL=...
SUPABASE_KEY=...
```

Ya no hacen falta, y la `service_role` key es la más peligrosa de todas.

---

## Subir a producción

Son **dos** piezas: la web, que es estática y está en Vercel, y la API, que
necesita un servidor propio. La API va primero, porque la web necesita su
dirección.

### Qué necesita el servidor de la API

- **Node.js 20 o superior**, corriendo de forma permanente.
- **MySQL 8** al que la API pueda conectarse.
- **Disco persistente** para `server/uploads/`: ahí viven las fotos y los
  videos. Si el hosting reconstruye el servidor en cada despliegue y esa
  carpeta no está en un volumen, los archivos se pierden.
- **Un dominio con HTTPS**, por ejemplo `api.italiatelier.com`.
- **Una sola instancia.** El límite de intentos de inicio de sesión se lleva
  en memoria; con varias copias de la API a la vez dejaría de contar bien.

Sirve un VPS o cualquier hosting con Node y MySQL.

### Paso A — La API

1. Sube la carpeta `server/` e instala las dependencias:

```bash
cd server
npm install --omit=dev
```

2. Crea `server/.env` con los datos de producción:

```env
DB_HOST=localhost
DB_USER=...
DB_PASSWORD=...
DB_NAME=italia_atelier
DB_SSL=true                                   # si el MySQL es gestionado y exige TLS

PORT=3001
PUBLIC_URL=https://api.italiatelier.com       # el dominio de la API
CORS_ORIGIN=https://www.italiatelier.com      # el dominio de la web

JWT_SECRET=...                                # uno largo y aleatorio, solo para producción
FACEBOOK_PIXEL_ID=1957021604606831
FACEBOOK_ACCESS_TOKEN=...
```

Si tu proveedor de MySQL te da una sola URL de conexión, puedes usar
`MYSQL_URL=mysql://usuario:clave@host:3306/base` en lugar de las `DB_*`.

3. Crea las tablas y tu usuario (una sola vez):

```bash
npm run db:setup -- --solo-esquema
npm run db:admin
```

Después importa tus datos igual que en el paso 3 de arriba.

4. Arranca con `npm start`, mejor detrás de PM2 y Nginx.

5. Comprueba que responde:

```
https://api.italiatelier.com/api/health
```

Debe devolver `{"ok":true,"db":"up"}`.

> **`PUBLIC_URL` importa mucho**: con ese valor se construyen las URLs de las
> imágenes que se guardan en la base. Si lo cambias después, las fotos que ya
> estaban subidas seguirán apuntando a la URL vieja.

### Paso B — La web en Vercel

En Vercel → tu proyecto → **Settings → Environment Variables**:

```env
VITE_API_URL=https://api.italiatelier.com
```

Y vuelve a desplegar. **Este es el último paso**: mientras `VITE_API_URL`
apunte a una API que no responde, la web carga pero el catálogo sale vacío.

---

## Referencia de la API

| Método | Ruta | Sesión | Qué hace |
|---|---|---|---|
| GET | `/api/health` | — | Estado de la API y la base |
| POST | `/api/auth/login` | — | Iniciar sesión, devuelve el token |
| POST | `/api/auth/register` | — | Registro (solo correos autorizados) |
| GET | `/api/auth/me` | ✔ | Usuario de la sesión actual |
| GET | `/api/auth/authorized?email=` | — | ¿Este correo está autorizado? |
| GET | `/api/productos` | — | Catálogo público (solo activos) |
| GET | `/api/productos?todos=1` | ✔ | Todos, incluidos los ocultos, para el panel |
| POST | `/api/productos` | ✔ | Crear producto |
| PUT | `/api/productos/:id` | ✔ | Editar producto |
| DELETE | `/api/productos/:id` | ✔ | Borrar (se encola para Facebook y se eliminan sus fotos) |
| GET | `/api/categorias` | — | Categorías activas |
| GET | `/api/categorias?todas=1` | — | Todas las categorías |
| GET | `/api/settings` | — | Toda la configuración del sitio |
| GET | `/api/settings/:key` | — | Una clave |
| PUT | `/api/settings/:key` | ✔ | Guardar una clave |
| POST | `/api/upload/:carpeta` | ✔ | Subir archivo (`fotos-catalogo` o `videos-italia`) |
| DELETE | `/api/upload?url=` | ✔ | Borrar archivo, solo si ya no lo usa ningún producto ni ajuste |
| POST | `/api/capi` | — | Evento a Facebook Conversions API |

---

## Problemas frecuentes

**`ECONNREFUSED` al arrancar la API**
MySQL no está encendido, o `DB_HOST`/`DB_PORT` están mal en `server/.env`.

**`ER_ACCESS_DENIED_ERROR`**
Usuario o contraseña de MySQL incorrectos.

**La web carga pero sale vacía, y la consola muestra un error de CORS**
El dominio de la web no está en `CORS_ORIGIN` de `server/.env`. Van separados
por comas y sin barra al final.

**"No se pudo conectar con el servidor"**
`VITE_API_URL` en el `.env` de la web no apunta a donde corre la API. Después
de cambiarlo hay que reiniciar `npm run dev`.

**Las fotos nuevas se ven, pero las viejas no**
Esas siguen apuntando a Supabase. Ejecuta `npm run migrate:files`, o vuelve a
subirlas desde el panel.

**Se subió una foto pero da 404**
`PUBLIC_URL` no coincide con la dirección real de la API. Corrígelo y vuelve a
subir la imagen.
