/**
 * Configuración central de la API.
 *
 * En local lee server/.env. En Vercel no hay archivo: las variables llegan
 * del proyecto (Settings → Environment Variables).
 */

import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export const ROOT_DIR = path.resolve(__dirname, '..')
export const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads')

dotenv.config({
    path: process.env.DOTENV_CONFIG_PATH || path.join(ROOT_DIR, '.env'),
    quiet: true,
})

export const config = {
    port: Number(process.env.PORT || 3001),
    publicUrl: (process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 3001}`).replace(/\/$/, ''),

    corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173')
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean),

    // Postgres. En Vercel la pone la integración de Neon.
    databaseUrl: process.env.DATABASE_URL || '',

    // Con este token los archivos van a Vercel Blob; sin él, a server/uploads
    // (solo sirve en local: en Vercel el disco es de solo lectura).
    blobToken: process.env.BLOB_READ_WRITE_TOKEN || '',

    jwtSecret: process.env.JWT_SECRET || '',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',

    facebook: {
        pixelId: process.env.FACEBOOK_PIXEL_ID || '',
        accessToken: process.env.FACEBOOK_ACCESS_TOKEN || '',
    },
}

/**
 * Solo la API necesita JWT_SECRET; los scripts de base de datos no.
 * Por eso se comprueba al arrancar el servidor y no al importar este módulo.
 */
export const exigirJwtSecret = () => {
    if (config.jwtSecret) return

    console.error('❌ Falta JWT_SECRET en las variables de entorno. La API no puede firmar sesiones.')
    console.error('   Genera uno con:  node -e "console.log(crypto.randomBytes(48).toString(`hex`))"')
    process.exit(1)
}
