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
- 🖼️ Carga de imágenes y videos al servidor
- ⚙️ Configuraciones dinámicas (logo, redes, textos)
- 🗑️ Cola de eliminación para Facebook Catalog

## 🚀 Tecnologías

- **Frontend**: React 19 + Vite
- **Estilos**: Tailwind CSS
- **Backend**: Node.js + Express (carpeta `server/`)
- **Base de datos**: MySQL 8
- **Autenticación**: JWT + bcrypt
- **Routing**: React Router DOM
- **Iconos**: Lucide React

## 🏗️ Arquitectura

```
Navegador ──fetch + token JWT──> API Express (server/)
                                     ├─ MySQL            (datos)
                                     ├─ server/uploads/  (imágenes y videos)
                                     └─ Facebook CAPI
```

El frontend nunca habla con la base de datos directamente: todo pasa por la
API, que es quien tiene las credenciales.

## 📋 Requisitos Previos

1. Node.js 20+ instalado
2. Un servidor MySQL 8 (local con Laragon/XAMPP, o remoto)

## ⚙️ Configuración

### 1. Backend (API + base de datos)

```bash
cd server
npm install
cp .env.example .env      # y completa los datos de MySQL
npm run db:setup          # crea la base de datos y las tablas
npm run db:admin          # crea tu usuario administrador
npm run dev               # http://localhost:3001
```

Genera un `JWT_SECRET` propio para `server/.env`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 2. Frontend

```bash
npm install
cp .env.example .env      # VITE_API_URL=http://localhost:3001
npm run dev               # http://localhost:5173
```

> ¿Vienes de la versión con Supabase? Lee **[MIGRACION.md](MIGRACION.md)** para
> traer tus productos, categorías, configuraciones e imágenes.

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

Solo pueden registrarse los correos que estén en `registros_autorizados`:

```sql
INSERT INTO registros_autorizados (id, email, registrado)
VALUES (UUID(), 'nuevo@italiatelier.com', 0);
```

## 🗄️ Base de Datos

### Tablas

- `usuarios` - Administradores (contraseñas con bcrypt)
- `registros_autorizados` - Lista blanca de correos que pueden registrarse
- `productos_catalogo` - Productos del catálogo
- `categorias` - Categorías de productos
- `settings` - Configuraciones dinámicas del sitio
- `facebook_delete_queue` - Cola de eliminación para Facebook

El esquema completo está en [`server/sql/schema.sql`](server/sql/schema.sql).

### Trigger Automático

Cuando eliminas un producto, un trigger de MySQL lo agrega automáticamente a
`facebook_delete_queue` para la integración con Facebook Catalog.

## 🎨 Diseño

### Paleta de Colores (Quiet Luxury)
- Negro profundo: `#0B0B0B`
- Blanco puro: `#FFFFFF`
- Dorado de acento: `#C9A961`
- Grises suaves para bordes y textos

### Tipografía
- **Títulos**: Playfair Display (serif elegante)
- **Texto**: Inter (sans moderna)

## 📦 Build para Producción

```bash
npm run build
```

Los archivos optimizados estarán en la carpeta `dist/`

## 🚀 Despliegue

Son **dos** despliegues: la web estática y la API.

### La web (Vercel / Netlify)

1. Build command: `npm run build`, publish directory: `dist`
2. Variable de entorno: `VITE_API_URL=https://api.tudominio.com`

### La API (VPS o hosting con Node y MySQL)

1. Sube la carpeta `server/`
2. Configura las variables de `server/.env.example` en el servidor
3. Arranca con `npm start`
4. **Importante**: `server/uploads/` necesita disco persistente. Si el hosting
   reconstruye el servidor en cada despliegue, esa carpeta debe estar en un
   volumen, o las imágenes se pierden.

Los detalles están en [MIGRACION.md](MIGRACION.md#subir-a-producción).

## 🔐 Seguridad

- Las credenciales de MySQL y el token de Facebook viven **solo** en el
  servidor, nunca llegan al navegador.
- Todas las consultas usan sentencias preparadas (no hay concatenación de SQL).
- Las contraseñas se guardan con bcrypt.
- Las rutas de escritura exigen un token JWT válido.
- Los archivos `.env` están en `.gitignore`: **nunca los subas a git**.

## 📞 Soporte

Para cualquier duda o problema, contacta al desarrollador.

## 📄 Licencia

© 2026 Italia Atelier. Todos los derechos reservados.
