/**
 * Subida y borrado de archivos (reemplaza a Supabase Storage).
 *
 * Los archivos se guardan en /server/uploads/<carpeta>/ y se sirven como
 * estáticos desde <PUBLIC_URL>/uploads/<carpeta>/<archivo>. Se mantienen
 * los mismos nombres de "bucket" que usaba Supabase para no cambiar la
 * organización: fotos-catalogo y videos-italia.
 */

import { Router } from 'express'
import multer from 'multer'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { config, UPLOADS_DIR } from '../config.js'
import { requireAuth } from '../auth.js'
import { eliminarSiHuerfano } from '../archivos.js'

const router = Router()

// Carpetas permitidas y qué acepta cada una.
const CARPETAS = {
    'fotos-catalogo': {
        mimes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
        maxBytes: 5 * 1024 * 1024,       // 5 MB
        etiqueta: 'imagen',
    },
    'videos-italia': {
        mimes: ['video/mp4', 'video/webm', 'video/quicktime'],
        maxBytes: 50 * 1024 * 1024,      // 50 MB
        etiqueta: 'video',
    },
}

// Crea las carpetas al arrancar para que la primera subida no falle.
for (const carpeta of Object.keys(CARPETAS)) {
    fs.mkdirSync(path.join(UPLOADS_DIR, carpeta), { recursive: true })
}

const storage = multer.diskStorage({
    destination: (req, _file, cb) => {
        cb(null, path.join(UPLOADS_DIR, req.params.bucket))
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
    // comprueba en fileFilter, donde ya sabemos a qué bucket va.
    limits: { fileSize: 50 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const carpeta = CARPETAS[req.params.bucket]
        if (!carpeta) return cb(new Error('Carpeta de destino no válida'))
        if (!carpeta.mimes.includes(file.mimetype)) {
            return cb(new Error(`Formato no válido para ${carpeta.etiqueta}. Permitidos: ${carpeta.mimes.join(', ')}`))
        }
        cb(null, true)
    },
})

/**
 * POST /api/upload/:bucket   (admin)  — campo multipart: "file"
 */
router.post('/:bucket', requireAuth, (req, res, next) => {
    const carpeta = CARPETAS[req.params.bucket]
    if (!carpeta) {
        return res.status(400).json({ error: { message: 'Carpeta de destino no válida' } })
    }

    upload.single('file')(req, res, (err) => {
        if (err) {
            const message = err.code === 'LIMIT_FILE_SIZE'
                ? `El archivo supera el máximo permitido (${Math.round(carpeta.maxBytes / 1024 / 1024)}MB)`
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
                error: { message: `El ${carpeta.etiqueta} supera el máximo de ${Math.round(carpeta.maxBytes / 1024 / 1024)}MB` },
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
 * Si la URL apunta a otro sitio (una imagen antigua alojada fuera) o el
 * archivo sigue en uso, no se borra nada y se responde OK con el motivo.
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
