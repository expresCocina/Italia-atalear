# Italia Atelier - Sitio Web de Sastrería de Lujo

Sitio web completo para Italia Atelier, una sastrería de alta gama en Bogotá, Colombia. Incluye catálogo público dinámico y dashboard administrativo privado.

## 🎨 Características

### Vista Pública
- ✨ Hero section elegante con imagen de fondo
- 📦 Catálogo dinámico de productos
- 🏷️ Filtros por categoría
- 💬 Botón de WhatsApp por producto
- 📍 Información de la tienda (dirección, horario)
- 📱 100% responsive

### Dashboard Administrativo
- 🔐 Autenticación propia con JWT
- 🛡️ Rutas protegidas
- ➕ Crear, editar y eliminar productos
- 🖼️ Carga de imágenes y videos
- ⚙️ Configuraciones dinámicas (logo, redes, textos)
- 🗑️ Cola de eliminación para Facebook Catalog

## 🚀 Tecnologías

- **Frontend**: React 19 + Vite
- **Estilos**: Tailwind CSS
- **Backend**: Node.js + Express (carpeta `server/`)
- **Base de datos**: PostgreSQL (Neon en producción)
- **Archivos**: Vercel Blob en producción, carpeta `server/uploads/` en local
- **Autenticación**: JWT + bcrypt
- **Hosting**: Vercel (la web y la API en el mismo proyecto)
- **Routing**: React Router DOM
- **Iconos**: Lucide React

## 🏗️ Arquitectura

Todo vive en un solo proyecto de Vercel, bajo el mismo dominio:

```
www.italiatelier.com
 ├─ /            la web (React, archivos estáticos de dist/)
 └─ /api/*       la API (Express, corre como función: api/index.js)
                   ├─ PostgreSQL (Neon)     datos
                   ├─ Vercel Blob           fotos y videos
                   └─ Facebook CAPI
```

El frontend nunca habla con la base de datos directamente: todo pasa por la
API, que es quien tiene las credenciales.

Las fotos y los videos no pasan por la API: el navegador los sube directo a
Vercel Blob con un permiso de un solo uso que la API entrega tras comprobar la
sesión (una petición a una función de Vercel no puede pesar más de 4,5 MB).

## 📋 Requisitos Previos

1. Node.js 20+ instalado
2. Un PostgreSQL para desarrollo (lo más simple: Docker)

## ⚙️ Configuración en local

```bash
npm install

# 1. Base de datos de desarrollo
docker run -d --name italia-atelier-pg -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=italia_atelier -p 5435:5432 postgres:17-alpine

# 2. Variables de entorno
cp server/.env.example server/.env    # la API  (pon un JWT_SECRET propio)
cp .env.example .env                  # la web  (VITE_API_URL=http://localhost:3001)

# 3. Tablas, datos iniciales y tu usuario
npm run db:setup          # crea las tablas, 4 categorías y la configuración base
npm run db:admin          # crea tu usuario administrador

# 4. Arrancar (dos terminales)
npm run api               # API  -> http://localhost:3001
npm run dev               # web  -> http://localhost:5173
```

Genera un `JWT_SECRET` propio para `server/.env`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

En local las fotos se guardan en `server/uploads/`. Para probar contra Vercel
Blob basta con poner `BLOB_READ_WRITE_TOKEN` en `server/.env`.

## 🌐 Rutas

- `/` - Página pública (catálogo)
- `/login` - Login de administrador
- `/register` - Registro (solo correos autorizados)
- `/admin` - Dashboard administrativo (protegido)

## 📝 Configuración Inicial

### Actualizar Configuraciones

1. Inicia sesión en `/login`
2. Ve a la sección **Configuración** en el dashboard
3. Actualiza:
   - Número de WhatsApp (formato: 573001234567)
   - Dirección de la tienda y horario de atención
   - URLs de Instagram, Facebook y TikTok
   - Videos de la galería

### Agregar Productos

1. Ve a **Catálogo** en el dashboard
2. Haz clic en **Nuevo Producto**
3. Completa el formulario:
   - Sube hasta 4 imágenes (la primera es la principal)
   - Nombre del producto
   - Descripción
   - Categoría
   - Precio sugerido
   - Estado (Activo/Oculto)

### Autorizar a un nuevo administrador

Solo pueden registrarse los correos que estén en `registros_autorizados`.
Agrega el correo y esa persona crea su contraseña en `/register`:

```sql
INSERT INTO registros_autorizados (email) VALUES ('nuevo@italiatelier.com');
```

En producción se ejecuta en el editor SQL de Neon (Vercel → Storage → la base
de datos → **Open in Neon** → SQL Editor).

## 🗄️ Base de Datos

### Tablas

- `usuarios` - Administradores (contraseñas con bcrypt)
- `registros_autorizados` - Lista de correos que pueden registrarse
- `productos_catalogo` - Productos del catálogo
- `categorias` - Categorías de productos
- `settings` - Configuraciones dinámicas del sitio
- `facebook_delete_queue` - Cola de eliminación para Facebook
- `intentos_login` - Freno a los intentos fallidos de inicio de sesión

El esquema completo está en [`server/sql/schema.sql`](server/sql/schema.sql) y
los datos iniciales en [`server/sql/seed.sql`](server/sql/seed.sql). Los dos se
pueden volver a ejecutar sin perder datos (`npm run db:setup`).

### Triggers

- Cuando eliminas un producto, un trigger lo agrega a `facebook_delete_queue`
  para la integración con Facebook Catalog.
- `updated_at` se actualiza solo en cada cambio.

### Archivos subidos

Un archivo solo se borra cuando ya no lo usa ningún producto ni ninguna
configuración. El panel pide el borrado y el servidor decide: así nunca queda
un producto apuntando a una foto que ya no existe, y lo que se sube y no se
guarda no se acumula.

## 🎨 Diseño

### Paleta de Colores (Quiet Luxury)
- Negro profundo: `#0B0B0B`
- Blanco puro: `#FFFFFF`
- Dorado de acento: `#C9A961`
- Grises suaves para bordes y textos

### Tipografía
- **Títulos**: Playfair Display (serif elegante)
- **Texto**: Inter (sans moderna)

## 🚀 Despliegue (Vercel)

Cada `git push` a `main` despliega la web y la API juntas. No hay nada más que
subir a mano.

| Pieza | Dónde está | Cómo llega al proyecto |
|---|---|---|
| Web | `dist/` (build de Vite) | Vercel la construye con `npm run build` |
| API | `api/index.js` → `server/src/app.js` | `vercel.json` le envía todo `/api/*` |
| Base de datos | Neon (Vercel → Storage) | Variable `DATABASE_URL`, la pone la integración |
| Fotos y videos | Vercel Blob (Vercel → Storage) | Variable `BLOB_READ_WRITE_TOKEN`, la pone el almacén |

### Variables de entorno en Vercel

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Conexión a Postgres (automática, de Neon) |
| `BLOB_READ_WRITE_TOKEN` | Almacén de archivos (automática, de Blob) |
| `JWT_SECRET` | Firma de las sesiones del panel |
| `FACEBOOK_PIXEL_ID` / `FACEBOOK_ACCESS_TOKEN` | Conversions API (opcional: sin token no se envía nada) |

`VITE_API_URL` **no** se define en Vercel: la web llama a `/api` en su mismo
dominio.

### Preparar una base de datos nueva

Con `DATABASE_URL` apuntando a la base (por ejemplo tras `vercel env pull`):

```bash
npm run db:setup
npm run db:admin -- correo@dominio.com unaContraseña
```

Para comprobar que todo responde: `https://www.italiatelier.com/api/health`
debe devolver `{"ok":true,"db":"up"}`.

## 🔌 Referencia de la API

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
| POST / PUT / DELETE | `/api/categorias[/:id]` | ✔ | Crear, editar o borrar una categoría |
| GET | `/api/settings` | — | Toda la configuración del sitio |
| GET | `/api/settings/:key` | — | Una clave |
| PUT | `/api/settings/:key` | ✔ | Guardar una clave |
| GET | `/api/upload/almacen` | ✔ | Dónde se guardan los archivos: `blob` o `disco` |
| POST | `/api/upload/blob` | ✔ | Permiso para subir un archivo directo a Vercel Blob |
| POST | `/api/upload/:carpeta` | ✔ | Subir archivo a disco, solo en local (`fotos-catalogo` o `videos-italia`) |
| DELETE | `/api/upload?url=` | ✔ | Borrar archivo, solo si ya no lo usa ningún producto ni ajuste |
| POST | `/api/capi` | — | Evento a Facebook Conversions API |

Límites de subida: imágenes hasta 5 MB (JPG, PNG, WebP, GIF, AVIF) y videos
hasta 50 MB (MP4, WebM, MOV).

## 🔐 Seguridad

- Las credenciales de la base, el token de Blob y el de Facebook viven **solo**
  en el servidor, nunca llegan al navegador.
- Todas las consultas usan parámetros (no hay concatenación de SQL).
- Las contraseñas se guardan con bcrypt.
- Las rutas de escritura exigen un token JWT válido.
- Tras 10 inicios de sesión fallidos desde una misma IP, se bloquea 15 minutos.
- Los archivos `.env` están en `.gitignore`: **nunca los subas a git**.

## 🛠️ Problemas frecuentes

**`/api/health` responde `db: down`**
Falta `DATABASE_URL` o la base no responde. En Vercel: Storage → comprobar que
la base de Neon está conectada al proyecto.

**En local: `ECONNREFUSED` al arrancar la API**
El contenedor de Postgres no está encendido (`docker start italia-atelier-pg`)
o `DATABASE_URL` no apunta a él.

**En local: la web carga pero sale vacía, con un error de CORS en la consola**
La dirección de la web no está en `CORS_ORIGIN` de `server/.env`.

**No se puede subir una foto en producción**
El almacén de Blob no está conectado al proyecto (falta `BLOB_READ_WRITE_TOKEN`).

## 📞 Soporte

Para cualquier duda o problema, contacta al desarrollador.

## 📄 Licencia

© 2026 Italia Atelier. Todos los derechos reservados.
