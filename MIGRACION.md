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
- Un servidor MySQL 8 (local con Laragon/XAMPP, o en tu VPS/Railway/Render)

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

Son **dos** despliegues: la API en Railway y la web en Vercel. La API va
primero, porque la web necesita su dirección.

### Paso A — Subir el código a GitHub

Railway despliega desde el repo. Si el código nuevo no está en GitHub,
Railway despliega la versión vieja.

```bash
git add -A
git commit -m "Migración de Supabase a MySQL"
git push origin main
```

> Los archivos `.env` están en `.gitignore` y **no se suben**. Las credenciales
> se configuran en el panel de Railway (paso C).

### Paso B — Crear la base de datos en Railway

En tu proyecto de Railway:

1. **+ Create** → **Database** → **Add MySQL**
2. Espera a que quede en verde

Railway crea la base y genera sus credenciales solo. No hay que copiarlas a
mano: en el paso C se enlazan con una referencia.

### Paso C — Configurar el servicio de la API

Sobre el servicio conectado al repo (`Italia-atalear`):

**Settings → Source**
- **Root Directory**: `server`

Esto es lo más importante. Sin eso Railway intenta construir el frontend de
Vite y falla, porque la API vive en la subcarpeta `server/`.

**Settings → Networking**
- **Generate Domain** (el servicio aparece como *Unexposed* hasta que lo hagas)
- Anota el dominio: algo como `italia-atalear-production.up.railway.app`

**Variables** — añade estas:

```env
MYSQL_URL=${{MySQL.MYSQL_URL}}
JWT_SECRET=<pega aquí el de tu server/.env local>
CORS_ORIGIN=https://www.italiatelier.com,https://italiatelier.com
FACEBOOK_PIXEL_ID=1957021604606831
FACEBOOK_ACCESS_TOKEN=<el token de tu server/.env local>
```

`${{MySQL.MYSQL_URL}}` es una **referencia**: Railway la reemplaza sola por la
URL real de la base. Si tu servicio de MySQL tiene otro nombre, usa ese.

No hace falta configurar `PORT` ni `PUBLIC_URL`: la API los toma sola de
`PORT` y `RAILWAY_PUBLIC_DOMAIN`, que Railway inyecta.

**Settings → Volumes**
- **Add Volume**, punto de montaje: `/app/uploads`

Sin volumen, **las fotos se borran en cada despliegue**. Railway reconstruye el
contenedor desde cero cada vez y solo el volumen sobrevive.

Ahora sí: **Deploy**.

Cuando termine, comprueba que responde:

```
https://tu-dominio.up.railway.app/api/health
```

Debe devolver `{"ok":true,"db":"up"}`.

### Paso D — Crear las tablas y el usuario en la base de producción

La base de Railway arranca vacía. Desde tu PC, con la URL **pública** de MySQL
(Railway → servicio MySQL → **Variables** → `MYSQL_PUBLIC_URL`):

```bash
cd server
MYSQL_URL="mysql://root:xxxx@tramway.proxy.rlwy.net:12345/railway" npm run db:setup -- --solo-esquema
MYSQL_URL="mysql://root:xxxx@tramway.proxy.rlwy.net:12345/railway" npm run db:admin
```

En PowerShell las variables se ponen antes, en líneas separadas:

```powershell
$env:MYSQL_URL = "mysql://root:xxxx@tramway.proxy.rlwy.net:12345/railway"
npm run db:setup -- --solo-esquema
npm run db:admin
```

> Usa `MYSQL_PUBLIC_URL`, no `MYSQL_URL`. La privada (`mysql.railway.internal`)
> solo funciona dentro de Railway; desde tu PC da `ENOTFOUND`.

Después importa tus datos igual que en el paso 3, pero apuntando a esa misma
URL pública.

### Paso E — La web en Vercel

En Vercel → tu proyecto → **Settings → Environment Variables**:

```env
VITE_API_URL=https://tu-dominio.up.railway.app
```

Y vuelve a desplegar. **Este es el último paso**: hasta que la API responda, no
cambies nada en Vercel, porque el sitio actual sigue funcionando con el build
viejo.

### Otras opciones de hosting

Si en vez de Railway usas un VPS o un cPanel con Node, las variables son las
mismas pero puestas a mano en `server/.env`:

```env
DB_HOST=localhost
DB_USER=...
DB_PASSWORD=...
DB_NAME=italia_atelier
DB_SSL=true                                   # si el MySQL es gestionado y exige TLS

PORT=3001
PUBLIC_URL=https://api.italiatelier.com       # el dominio de la API
CORS_ORIGIN=https://www.italiatelier.com      # el dominio de la web

JWT_SECRET=...
FACEBOOK_PIXEL_ID=1957021604606831
FACEBOOK_ACCESS_TOKEN=...
```

Arranca con `npm start` (mejor detrás de PM2 y Nginx).

> **`PUBLIC_URL` importa mucho**: con ese valor se construyen las URLs de las
> imágenes que se guardan en la base. Si lo cambias después, las fotos que ya
> estaban subidas seguirán apuntando a la URL vieja.

> **Disco persistente**: `server/uploads/` debe sobrevivir a los redespliegues.
> En un VPS es automático. En Railway o Render hay que montar un *volume*, o las
> fotos desaparecen en cada deploy.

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
| GET | `/api/productos?todos=1` | — | Todos, para el panel |
| POST | `/api/productos` | ✔ | Crear producto |
| PUT | `/api/productos/:id` | ✔ | Editar producto |
| DELETE | `/api/productos/:id` | ✔ | Borrar (se encola para Facebook) |
| GET | `/api/categorias` | — | Categorías activas |
| GET | `/api/categorias?todas=1` | — | Todas las categorías |
| GET | `/api/settings` | — | Toda la configuración del sitio |
| GET | `/api/settings/:key` | — | Una clave |
| PUT | `/api/settings/:key` | ✔ | Guardar una clave |
| POST | `/api/upload/:carpeta` | ✔ | Subir archivo (`fotos-catalogo` o `videos-italia`) |
| DELETE | `/api/upload?url=` | ✔ | Borrar archivo |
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
