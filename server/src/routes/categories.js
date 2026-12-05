/**
 * Rutas de categorías.
 */

import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { query, queryOne, esUuid } from '../db.js'
import { requireAuth } from '../auth.js'

const router = Router()

// Un id que no tiene forma de uuid no puede existir.
router.param('id', (_req, res, next, id) => {
    if (esUuid(id)) return next()
    res.status(404).json({ error: { message: 'Categoría no encontrada' } })
})

/**
 * GET /api/categorias          -> solo activas (web pública)
 * GET /api/categorias?todas=1  -> todas (panel admin)
 */
router.get('/', async (req, res, next) => {
    try {
        const todas = req.query.todas === '1' || req.query.todas === 'true'

        const rows = todas
            ? await query('SELECT * FROM categorias ORDER BY orden ASC')
            : await query('SELECT * FROM categorias WHERE activo ORDER BY orden ASC')

        res.json({ data: rows })
    } catch (err) {
        next(err)
    }
})

/**
 * POST /api/categorias  (admin)
 */
router.post('/', requireAuth, async (req, res, next) => {
    try {
        const nombre = String(req.body.nombre || '').trim()
        if (!nombre) {
            return res.status(400).json({ error: { message: 'El nombre es obligatorio' } })
        }

        const slug = String(req.body.slug || nombre)
            .toLowerCase()
            .normalize('NFD')
            .replace(/[̀-ͯ]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')

        const row = await queryOne(
            `INSERT INTO categorias (id, nombre, slug, descripcion, orden, activo)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [
                randomUUID(),
                nombre,
                slug,
                req.body.descripcion ?? null,
                Number(req.body.orden ?? 0),
                req.body.activo !== false,
            ]
        )

        res.status(201).json({ data: [row] })
    } catch (err) {
        next(err)
    }
})

/**
 * PUT /api/categorias/:id  (admin)
 */
router.put('/:id', requireAuth, async (req, res, next) => {
    try {
        const permitidos = ['nombre', 'slug', 'descripcion', 'orden', 'activo']
        const datos = {}

        for (const campo of permitidos) {
            if (campo in req.body) {
                datos[campo] = campo === 'activo' ? Boolean(req.body[campo]) : req.body[campo]
            }
        }

        const campos = Object.keys(datos)
        if (campos.length === 0) {
            return res.status(400).json({ error: { message: 'No hay campos para actualizar' } })
        }

        const row = await queryOne(
            `UPDATE categorias
                SET ${campos.map((c, i) => `${c} = $${i + 1}`).join(', ')}
              WHERE id = $${campos.length + 1}
              RETURNING *`,
            [...Object.values(datos), req.params.id]
        )
        if (!row) {
            return res.status(404).json({ error: { message: 'Categoría no encontrada' } })
        }

        res.json({ data: [row] })
    } catch (err) {
        next(err)
    }
})

/**
 * DELETE /api/categorias/:id  (admin)
 * Los productos que la usaban quedan con categoria_id NULL (ON DELETE SET NULL).
 */
router.delete('/:id', requireAuth, async (req, res, next) => {
    try {
        await query('DELETE FROM categorias WHERE id = $1', [req.params.id])
        res.json({ data: { id: req.params.id } })
    } catch (err) {
        next(err)
    }
})

export default router
