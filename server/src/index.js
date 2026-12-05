/**
 * Italia Atelier — API REST
 * Express + MySQL. Sustituye por completo a Supabase (BD, Auth y Storage).
 */

import express from 'express'
import cors from 'cors'
import fs from 'node:fs'
import { config, exigirJwtSecret, UPLOADS_DIR } from './config.js'
import { assertConnection } from './db.js'

import authRoutes from './routes/auth.js'
import productRoutes from './routes/products.js'
import categoryRoutes from './routes/categories.js'
import settingsRoutes from './routes/settings.js'
import uploadRoutes from './routes/upload.js'
import capiRoutes from './routes/capi.js'

const app = express()

// Detrás de un proxy inverso (Nginx o el del hosting), para que req.ip sea la IP real.
app.set('trust proxy', 1)

app.use(cors({
    origin: (origin, cb) => {
        // Sin origin = peticiones del mismo servidor o de herramientas (curl, Postman).
        if (!origin || config.corsOrigins.includes(origin)) return cb(null, true)
        cb(new Error(`Origen no permitido por CORS: ${origin}`))
    },
    credentials: true,
}))

app.use(express.json({ limit: '1mb' }))

// Archivos subidos (imágenes y videos), servidos como estáticos.
fs.mkdirSync(UPLOADS_DIR, { recursive: true })
app.use('/uploads', express.static(UPLOADS_DIR, {
    maxAge: '30d',
    immutable: true,
}))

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

const iniciar = async () => {
    exigirJwtSecret()

    try {
        await assertConnection()
        console.log(`✅ MySQL conectado (${config.db.host}:${config.db.port}/${config.db.database})`)
    } catch (err) {
        console.error('❌ No se pudo conectar a MySQL:', err.message)
        console.error('   Revisa DB_HOST, DB_USER, DB_PASSWORD y DB_NAME en server/.env')
        process.exit(1)
    }

    app.listen(config.port, () => {
        console.log(`🚀 API escuchando en ${config.publicUrl}`)
        console.log(`   CORS permitido para: ${config.corsOrigins.join(', ')}`)
    })
}

iniciar()
