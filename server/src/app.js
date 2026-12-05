/**
 * Italia Atelier — API REST (Express + PostgreSQL).
 *
 * Este módulo solo arma la aplicación. Quien la pone a escuchar es
 * src/index.js en local, y api/index.js cuando corre como función en Vercel.
 */

import express from 'express'
import cors from 'cors'
import { config, UPLOADS_DIR } from './config.js'
import { assertConnection } from './db.js'

import authRoutes from './routes/auth.js'
import productRoutes from './routes/products.js'
import categoryRoutes from './routes/categories.js'
import settingsRoutes from './routes/settings.js'
import uploadRoutes from './routes/upload.js'
import capiRoutes from './routes/capi.js'

const app = express()

// Detrás del proxy de Vercel (o de Nginx), para que req.ip sea la IP real.
app.set('trust proxy', 1)

/**
 * Orígenes que pueden llamar a la API desde un navegador:
 *   - el propio dominio (en Vercel la web y la API viven juntas), y
 *   - los de CORS_ORIGIN (el front en desarrollo, que corre en otro puerto).
 * Sin cabecera Origin = misma página con GET, o herramientas como curl.
 */
const origenPermitido = (req) => {
    const origin = req.headers.origin
    if (!origin || config.corsOrigins.includes(origin)) return true

    try {
        return new URL(origin).host === req.host
    } catch {
        return false
    }
}

app.use(cors((req, cb) => cb(null, { origin: origenPermitido(req), credentials: true })))

app.use(express.json({ limit: '1mb' }))

// Sin Vercel Blob, los archivos subidos están en disco y los sirve la API.
if (!config.blobToken) {
    app.use('/uploads', express.static(UPLOADS_DIR, {
        maxAge: '30d',
        immutable: true,
    }))
}

app.get('/api/health', async (_req, res) => {
    try {
        await assertConnection()
        res.json({ ok: true, db: 'up' })
    } catch (err) {
        res.status(503).json({ ok: false, db: 'down', error: err.message })
    }
})

app.use('/api/auth', authRoutes)
app.use('/api/productos', productRoutes)
app.use('/api/categorias', categoryRoutes)
app.use('/api/settings', settingsRoutes)
app.use('/api/upload', uploadRoutes)
app.use('/api/capi', capiRoutes)

app.use((_req, res) => {
    res.status(404).json({ error: { message: 'Ruta no encontrada' } })
})

// Manejador de errores: registra el detalle en el servidor y devuelve
// un mensaje genérico, sin filtrar SQL ni rutas internas al navegador.
app.use((err, _req, res, _next) => {
    console.error('❌', err)
    if (res.headersSent) return
    res.status(500).json({ error: { message: 'Error interno del servidor' } })
})

export default app
