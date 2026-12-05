/**
 * Rutas de configuración (tabla settings, clave/valor).
 */

import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { query, queryOne } from '../db.js'
import { requireAuth } from '../auth.js'
import { limpiarHuerfanos } from '../archivos.js'

const router = Router()

/**
 * GET /api/settings  -> todas las configuraciones (lectura pública,
 * la web las necesita para mostrar WhatsApp, dirección, videos, etc.)
 */
router.get('/', async (_req, res, next) => {
    try {
        res.json({ data: await query('SELECT * FROM settings ORDER BY key') })
    } catch (err) {
        next(err)
    }
})

/**
 * GET /api/settings/:key
 * Devuelve data: null si no existe (no es un error: el front trata la
 * ausencia como "usar el valor por defecto").
 */
router.get('/:key', async (req, res, next) => {
    try {
        const row = await queryOne('SELECT * FROM settings WHERE key = $1', [req.params.key])
        res.json({ data: row })
    } catch (err) {
        next(err)
    }
})

/**
 * PUT /api/settings/:key  (admin) — crea o actualiza (upsert).
 */
router.put('/:key', requireAuth, async (req, res, next) => {
    try {
        const key = req.params.key
        const value = req.body.value ?? ''
        const tipo = req.body.tipo || 'text'
        const descripcion = req.body.descripcion ?? null

        const anterior = await queryOne('SELECT value FROM settings WHERE key = $1', [key])

        const row = await queryOne(
            `INSERT INTO settings (id, key, value, tipo, descripcion)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (key) DO UPDATE SET
                value       = EXCLUDED.value,
                tipo        = EXCLUDED.tipo,
                descripcion = COALESCE(EXCLUDED.descripcion, settings.descripcion)
             RETURNING *`,
            [randomUUID(), key, value, tipo, descripcion]
        )

        // Si la clave guardaba un archivo subido (los videos de la galería)
        // y se cambió o se quitó, el anterior ya no hace falta.
        if (anterior?.value && anterior.value !== value) {
            await limpiarHuerfanos([anterior.value])
        }

        res.json({ data: [row] })
    } catch (err) {
        next(err)
    }
})

export default router
