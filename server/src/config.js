/**
 * Configuración central de la API.
 * Lee el archivo .env que está en la raíz de /server.
 */

import 'dotenv/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export const ROOT_DIR = path.resolve(__dirname, '..')
export const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads')

/**
 * Datos de conexión a MySQL.
 *
 * Se aceptan tres formatos, en este orden:
 *   1. Una URL completa (MYSQL_URL / DATABASE_URL) — es lo que da Railway.
 *   2. Las variables MYSQL* que Railway inyecta al enlazar la base.
 *   3. Las DB_* del .env de toda la vida (desarrollo local).
 */
const leerDatosDeConexion = () => {
    const url = process.env.MYSQL_URL || process.env.DATABASE_URL

    if (url) {
        const u = new URL(url)
        return {
            host: u.hostname,
            port: Number(u.port || 3306),
            user: decodeURIComponent(u.username),
            password: decodeURIComponent(u.password),
            database: u.pathname.replace(/^\//, ''),
        }
    }

    return {
        host: process.env.DB_HOST || process.env.MYSQLHOST || 'localhost',
        port: Number(process.env.DB_PORT || process.env.MYSQLPORT || 3306),
        user: process.env.DB_USER || process.env.MYSQLUSER || 'root',
        password: process.env.DB_PASSWORD ?? process.env.MYSQLPASSWORD ?? '',
        database: process.env.DB_NAME || process.env.MYSQLDATABASE || 'italia_atelier',
    }
}

// Railway publica el dominio del servicio aquí. Sirve como PUBLIC_URL por
// defecto para que las URLs de las imágenes salgan bien sin configurar nada.
const dominioRailway = process.env.RAILWAY_PUBLIC_DOMAIN
    ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`
    : null

export const config = {
    port: Number(process.env.PORT || 3001),
    publicUrl: (process.env.PUBLIC_URL || dominioRailway || `http://localhost:${process.env.PORT || 3001}`).replace(/\/$/, ''),

    corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173')
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean),

    db: {
        ...leerDatosDeConexion(),
        ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
    },

    jwtSecret: process.env.JWT_SECRET || '',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',

    facebook: {
        pixelId: process.env.FACEBOOK_PIXEL_ID || '',
        accessToken: process.env.FACEBOOK_ACCESS_TOKEN || '',
    },
}

/**
 * Solo la API necesita JWT_SECRET; los scripts de migración no.
 * Por eso se comprueba al arrancar el servidor y no al importar este módulo,
 * que también usan los scripts para saber cómo conectarse a MySQL.
 */
export const exigirJwtSecret = () => {
    if (config.jwtSecret) return

    console.error('❌ Falta JWT_SECRET en las variables de entorno. La API no puede firmar sesiones.')
    console.error('   Genera uno con:  node -e "console.log(crypto.randomBytes(48).toString(`hex`))"')
    process.exit(1)
}
