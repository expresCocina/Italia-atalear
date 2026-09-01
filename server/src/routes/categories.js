/**
 * Rutas de categorías.
 */

import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { query, queryOne } from '../db.js'
import { requireAuth } from '../auth.js'

const router = Router()

const mapCategoria = (row) => ({ ...row, activo: Boolean(row.activo) })

/**
 * GET /api/categorias          -> solo activas (web pública)
 * GET /api/categorias?todas=1  -> todas (panel admin)
 */
router.get('/', async (req, res, next) => {
    try {
        const todas = req.query.todas === '1' || req.query.todas === 'true'

        const rows = todas
            ? await query('SELECT * FROM categorias ORDER BY orden ASC')
            : await query('SELECT * FROM categorias WHERE activo = 1 ORDER BY orden ASC')

        res.json({ data: rows.map(mapCategoria) })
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

        const id = randomUUID()
        const slug = String(req.body.slug || nombre)
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')

        await query(
            'INSERT INTO categorias (id, nombre, slug, descripcion, orden, activo) VALUES (?, ?, ?, ?, ?, ?)',
            [
                id,
                nombre,
                slug,
                req.body.descripcion ?? null,
                Number(req.body.orden ?? 0),
                req.body.activo === false ? 0 : 1,
            ]
        )

        const row = await queryOne('SELECT * FROM categorias WHERE id = ?', [id])
        res.status(201).json({ data: [mapCategoria(row)] })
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
                datos[campo] = campo === 'activo' ? (req.body[campo] ? 1 : 0) : req.body[campo]
            }
        }

        const campos = Object.keys(datos)
        if (campos.length === 0) {
            return res.status(400).json({ error: { message: 'No hay campos para actualizar' } })
        }

        const existe = await queryOne('SELECT id FROM categorias WHERE id = ?', [req.params.id])
        if (!existe) {
            return res.status(404).json({ error: { message: 'Categoría no encontrada' } })
        }

        await query(
            `UPDATE categorias SET ${campos.map((c) => `\`${c}\` = ?`).join(', ')} WHERE id = ?`,
            [...Object.values(datos), req.params.id]
        )

        const row = await queryOne('SELECT * FROM categorias WHERE id = ?', [req.params.id])
        res.json({ data: [mapCategoria(row)] })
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
        await query('DELETE FROM categorias WHERE id = ?', [req.params.id])
        res.json({ data: { id: req.params.id } })
    } catch (err) {
        next(err)
    }
})

export default router
