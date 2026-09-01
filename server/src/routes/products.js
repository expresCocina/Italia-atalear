/**
 * Rutas de productos del catálogo.
 *
 * El frontend espera cada producto con su categoría anidada
 * (`product.categoria.nombre`), que es la forma que devolvía el
 * `select('*, categoria:categorias(*)')` de Supabase. Aquí se hace
 * con un LEFT JOIN y se reensambla el objeto.
 */

import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { query, queryOne } from '../db.js'
import { requireAuth } from '../auth.js'

const router = Router()

const SELECT_PRODUCTOS = `
    SELECT p.*,
           c.id          AS cat_id,
           c.nombre      AS cat_nombre,
           c.slug        AS cat_slug,
           c.descripcion AS cat_descripcion,
           c.orden       AS cat_orden,
           c.activo      AS cat_activo
      FROM productos_catalogo p
      LEFT JOIN categorias c ON c.id = p.categoria_id
`

/** Convierte una fila plana del JOIN en {..producto, categoria: {...}}. */
const mapProducto = (row) => {
    const {
        cat_id, cat_nombre, cat_slug, cat_descripcion, cat_orden, cat_activo,
        ...producto
    } = row

    return {
        ...producto,
        estado: producto.estado,
        categoria: cat_id
            ? {
                id: cat_id,
                nombre: cat_nombre,
                slug: cat_slug,
                descripcion: cat_descripcion,
                orden: cat_orden,
                activo: Boolean(cat_activo),
            }
            : null,
    }
}

/** Campos que el cliente puede escribir. Todo lo demás se ignora. */
const CAMPOS_EDITABLES = [
    'nombre',
    'descripcion',
    'categoria_id',
    'precio_sugerido',
    'imagen_url',
    'imagen_url_2',
    'imagen_url_3',
    'imagen_url_4',
    'estado',
]

/** Normaliza el cuerpo: solo campos permitidos y '' -> null. */
const limpiarPayload = (body) => {
    const out = {}
    for (const campo of CAMPOS_EDITABLES) {
        if (!(campo in body)) continue
        const valor = body[campo]
        out[campo] = valor === '' || valor === undefined ? null : valor
    }
    if (out.precio_sugerido != null) {
        const n = Number(out.precio_sugerido)
        out.precio_sugerido = Number.isFinite(n) ? n : null
    }
    if (out.estado && !['activo', 'oculto'].includes(out.estado)) {
        out.estado = 'activo'
    }
    return out
}

/**
 * GET /api/productos          -> solo activos (web pública)
 * GET /api/productos?todos=1  -> todos (panel admin, requiere sesión)
 */
router.get('/', async (req, res, next) => {
    try {
        const todos = req.query.todos === '1' || req.query.todos === 'true'

        const rows = todos
            ? await query(`${SELECT_PRODUCTOS} ORDER BY p.created_at DESC`)
            : await query(`${SELECT_PRODUCTOS} WHERE p.estado = 'activo' ORDER BY p.created_at DESC`)

        res.json({ data: rows.map(mapProducto) })
    } catch (err) {
        next(err)
    }
})

/**
 * GET /api/productos/:id
 */
router.get('/:id', async (req, res, next) => {
    try {
        const row = await queryOne(`${SELECT_PRODUCTOS} WHERE p.id = ?`, [req.params.id])
        if (!row) {
            return res.status(404).json({ error: { message: 'Producto no encontrado' } })
        }
        res.json({ data: mapProducto(row) })
    } catch (err) {
        next(err)
    }
})

/**
 * POST /api/productos  (admin)
 */
router.post('/', requireAuth, async (req, res, next) => {
    try {
        const datos = limpiarPayload(req.body)

        if (!datos.nombre || !String(datos.nombre).trim()) {
            return res.status(400).json({ error: { message: 'El nombre del producto es obligatorio' } })
        }

        const id = randomUUID()
        const campos = ['id', ...Object.keys(datos)]
        const valores = [id, ...Object.values(datos)]

        await query(
            `INSERT INTO productos_catalogo (${campos.map((c) => `\`${c}\``).join(', ')})
             VALUES (${campos.map(() => '?').join(', ')})`,
            valores
        )

        const row = await queryOne(`${SELECT_PRODUCTOS} WHERE p.id = ?`, [id])
        res.status(201).json({ data: [mapProducto(row)] })
    } catch (err) {
        next(err)
    }
})

/**
 * PUT /api/productos/:id  (admin)
 */
router.put('/:id', requireAuth, async (req, res, next) => {
    try {
        const datos = limpiarPayload(req.body)
        const campos = Object.keys(datos)

        if (campos.length === 0) {
            return res.status(400).json({ error: { message: 'No hay campos para actualizar' } })
        }

        const existe = await queryOne('SELECT id FROM productos_catalogo WHERE id = ?', [req.params.id])
        if (!existe) {
            return res.status(404).json({ error: { message: 'Producto no encontrado' } })
        }

        await query(
            `UPDATE productos_catalogo
                SET ${campos.map((c) => `\`${c}\` = ?`).join(', ')}
              WHERE id = ?`,
            [...Object.values(datos), req.params.id]
        )

        const row = await queryOne(`${SELECT_PRODUCTOS} WHERE p.id = ?`, [req.params.id])
        res.json({ data: [mapProducto(row)] })
    } catch (err) {
        next(err)
    }
})

/**
 * DELETE /api/productos/:id  (admin)
 * El trigger de MySQL lo encola solo en facebook_delete_queue.
 */
router.delete('/:id', requireAuth, async (req, res, next) => {
    try {
        const existe = await queryOne('SELECT id FROM productos_catalogo WHERE id = ?', [req.params.id])
        if (!existe) {
            return res.status(404).json({ error: { message: 'Producto no encontrado' } })
        }

        await query('DELETE FROM productos_catalogo WHERE id = ?', [req.params.id])
        res.json({ data: { id: req.params.id } })
    } catch (err) {
        next(err)
    }
})

export default router
