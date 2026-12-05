/**
 * Subida y borrado de archivos (fotos del catálogo y videos de la galería).
 *
 * Según el almacén activo (ver archivos.js) la subida va por un camino u otro:
 *
 *   - Vercel Blob: el navegador sube el archivo DIRECTO a Blob. Aquí solo se
 *     le entrega un permiso de un solo uso (POST /api/upload/blob). No puede
 *     pasar por la API porque en Vercel una petición no admite más de 4,5 MB.
 *
 *   - Disco (local): el archivo llega a la API como multipart
 *     (POST /api/upload/:bucket) y se guarda en server/uploads/<carpeta>/.
 *
 * El panel pregunta cuál toca con GET /api/upload/almacen.
 */

import { Router } from 'express'
import multer from 'multer'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { handleUpload } from '@vercel/blob/client'
import { config, UPLOADS_DIR } from '../config.js'
import { requireAuth } from '../auth.js'
import { ALMACEN, CARPETAS, eliminarSiHuerfano } from '../archivos.js'

const router = Router()

const megas = (bytes) => Math.round(bytes / 1024 / 1024)

/**
 * GET /api/upload/almacen   (admin)
 */
router.get('/almacen', requireAuth, (_req, res) => {
    res.json({ data: { almacen: ALMACEN } })
})

/**
 * POST /api/upload/blob   (admin)
 *
 * Lo llama la librería de Vercel Blob desde el navegador, con el nombre que
 * tendrá el archivo ("fotos-catalogo/<algo>.jpg"). Se responde con un permiso
 * que solo vale para esa carpeta, con sus formatos y su tamaño máximo.
 */
router.post('/blob', requireAuth, async (req, res) => {
    if (ALMACEN !== 'blob') {
        return res.status(400).json({ error: { message: 'Este servidor guarda los archivos en disco' } })
    }

    try {
        const respuesta = await handleUpload({
            token: config.blobToken,
            request: req,
            body: req.body,
            onBeforeGenerateToken: async (pathname) => {
                const [nombreCarpeta, archivo, ...resto] = String(pathname).split('/')
                const carpeta = CARPETAS[nombreCarpeta]

                if (!carpeta || resto.length > 0 || !/^[\w.-]+$/.test(archivo || '')) {
                    throw new Error('Destino de archivo no válido')
                }

                return {
                    allowedContentTypes: carpeta.mimes,
                    maximumSizeInBytes: carpeta.maxBytes,
                    // Sufijo aleatorio: evita colisiones y que se pueda adivinar una ruta.
                    addRandomSuffix: true,
                }
            },
        })

        res.json(respuesta)
    } catch (err) {
        res.status(400).json({ error: { message: err.message } })
    }
})

const storage = multer.diskStorage({
    destination: (req, _file, cb) => {
        const destino = path.join(UPLOADS_DIR, req.params.bucket)
        fs.mkdir(destino, { recursive: true }, (err) => cb(err, destino))
    },
    filename: (_req, file, cb) => {
        // Nombre aleatorio: evita colisiones y que se pueda adivinar una ruta.
        const ext = path.extname(file.originalname).toLowerCase().slice(0, 10)
        cb(null, `${randomUUID()}${ext}`)
    },
})

const upload = multer({
    storage,
    // El límite duro es el mayor de los dos; el exacto por carpeta se
    // comprueba después, donde ya sabemos a qué carpeta va.
    limits: { fileSize: Math.max(...Object.values(CARPETAS).map((c) => c.maxBytes)) },
    fileFilter: (req, file, cb) => {
        const carpeta = CARPETAS[req.params.bucket]
        if (!carpeta.mimes.includes(file.mimetype)) {
            return cb(new Error(`Formato no válido para ${carpeta.etiqueta}. Permitidos: ${carpeta.mimes.join(', ')}`))
        }
        cb(null, true)
    },
})

/**
 * POST /api/upload/:bucket   (admin)  — campo multipart: "file"
 */
router.post('/:bucket', requireAuth, (req, res) => {
    const carpeta = CARPETAS[req.params.bucket]
    if (!carpeta) {
        return res.status(400).json({ error: { message: 'Carpeta de destino no válida' } })
    }
    if (ALMACEN !== 'disco') {
        return res.status(400).json({ error: { message: 'Este servidor recibe los archivos por Vercel Blob' } })
    }

    upload.single('file')(req, res, (err) => {
        if (err) {
            const message = err.code === 'LIMIT_FILE_SIZE'
                ? `El archivo supera el máximo permitido (${megas(carpeta.maxBytes)}MB)`
                : err.message
            return res.status(400).json({ error: { message } })
        }

        if (!req.file) {
            return res.status(400).json({ error: { message: 'No se recibió ningún archivo' } })
        }

        // Límite fino por carpeta (multer solo aplica el global).
        if (req.file.size > carpeta.maxBytes) {
            fs.unlink(req.file.path, () => { })
            return res.status(400).json({
                error: { message: `El ${carpeta.etiqueta} supera el máximo de ${megas(carpeta.maxBytes)}MB` },
            })
        }

        res.status(201).json({
            url: `${config.publicUrl}/uploads/${req.params.bucket}/${req.file.filename}`,
            path: `${req.params.bucket}/${req.file.filename}`,
        })
    })
})

/**
 * DELETE /api/upload?url=...   (admin)
 *
 * Acepta la URL completa del archivo. Solo lo borra si ya no lo usa ningún
 * producto ni configuración: el panel la llama para descartar lo que se
 * subió y al final no se guardó, y el servidor es quien decide.
 *
 * Si la URL apunta a otro sitio (una imagen alojada fuera) o el archivo
 * sigue en uso, no se borra nada y se responde OK con el motivo.
 */
router.delete('/', requireAuth, async (req, res) => {
    const url = String(req.query.url || '')
    if (!url) {
        return res.status(400).json({ error: { message: 'Falta la URL del archivo' } })
    }

    try {
        res.json({ data: await eliminarSiHuerfano(url) })
    } catch (err) {
        // Intento de salir de la carpeta de uploads (..%2F, ../, etc.).
        if (err.code === 'RUTA_INVALIDA') {
            return res.status(400).json({ error: { message: err.message } })
        }
        console.error('❌ Borrado de archivo:', err.message)
        res.status(500).json({ error: { message: 'No se pudo eliminar el archivo' } })
    }
})

export default router
