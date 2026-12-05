/**
 * Rutas de configuración (tabla settings, clave/valor).
 *
 * `key` es palabra reservada en MySQL, por eso va siempre entre backticks.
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
        res.json({ data: await query('SELECT * FROM settings') })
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
        const row = await queryOne('SELECT * FROM settings WHERE `key` = ?', [req.params.key])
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

        const anterior = await queryOne('SELECT `value` FROM settings WHERE `key` = ?', [key])

        await query(
            `INSERT INTO settings (id, \`key\`, \`value\`, tipo, descripcion)
             VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                \`value\`   = VALUES(\`value\`),
                tipo        = VALUES(tipo),
                descripcion = COALESCE(VALUES(descripcion), descripcion)`,
            [randomUUID(), key, value, tipo, descripcion]
        )

        // Si la clave guardaba un archivo subido (los videos de la galería)
        // y se cambió o se quitó, el anterior ya no hace falta.
        if (anterior?.value && anterior.value !== value) {
            await limpiarHuerfanos([anterior.value])
        }

        const row = await queryOne('SELECT * FROM settings WHERE `key` = ?', [key])
        res.json({ data: [row] })
    } catch (err) {
        next(err)
    }
})

export default router
