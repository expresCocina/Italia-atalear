/**
 * Baja las imágenes y videos que están en Supabase Storage al servidor,
 * y reescribe las URLs guardadas en MySQL para que apunten aquí.
 *
 *   npm run migrate:files
 *
 * Corre esto DESPUÉS de importar los datos. Hazlo mientras el proyecto de
 * Supabase siga en pie: los archivos solo se pueden descargar si responde.
 *
 * Es seguro repetirlo: lo que ya se descargó se salta.
 */

import 'dotenv/config'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import mysql from 'mysql2/promise'
import { opcionesConexion, explicarError } from './_conexion.js'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const UPLOADS_DIR = path.resolve(__dirname, '..', 'uploads')
const PUBLIC_URL = (process.env.PUBLIC_URL || 'http://localhost:3001').replace(/\/$/, '')

/** Campos de la base de datos que guardan una URL de archivo. */
const CAMPOS_PRODUCTO = ['imagen_url', 'imagen_url_2', 'imagen_url_3', 'imagen_url_4']
const CLAVES_SETTING = ['site_logo', 'video_1_url', 'video_2_url']

const esUrlSupabase = (url) =>
    typeof url === 'string' && url.includes('/storage/v1/object/public/')

/** De la URL de Supabase saca el bucket y el nombre del archivo. */
const partesDeUrl = (url) => {
    const marca = '/storage/v1/object/public/'
    const resto = url.slice(url.indexOf(marca) + marca.length).split('?')[0]
    const [bucket, ...trozos] = resto.split('/')
    return { bucket: bucket || 'fotos-catalogo', archivo: trozos.join('/') || `${randomUUID()}` }
}

const cache = new Map()   // url original -> url nueva, para no bajar dos veces lo mismo

/** Descarga un archivo y devuelve su nueva URL pública. */
const descargar = async (url) => {
    if (cache.has(url)) return cache.get(url)

    const { bucket, archivo } = partesDeUrl(url)
    const destinoDir = path.join(UPLOADS_DIR, bucket)
    await fsp.mkdir(destinoDir, { recursive: true })

    // Nombre plano: los subdirectorios del bucket se aplanan con "__".
    const nombre = archivo.replace(/\//g, '__')
    const destino = path.join(destinoDir, nombre)
    const nuevaUrl = `${PUBLIC_URL}/uploads/${bucket}/${nombre}`

    // Si ya existe y pesa algo, no lo volvemos a bajar.
    if (fs.existsSync(destino) && fs.statSync(destino).size > 0) {
        cache.set(url, nuevaUrl)
        console.log(`   · ya estaba: ${nombre}`)
        return nuevaUrl
    }

    const res = await fetch(url)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)

    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(destino))

    const kb = Math.round((await fsp.stat(destino)).size / 1024)
    console.log(`   ✓ ${nombre} (${kb} KB)`)

    cache.set(url, nuevaUrl)
    return nuevaUrl
}

const main = async () => {
    const conn = await mysql.createConnection(opcionesConexion())

    console.log(`\n📦 Descargando archivos a ${UPLOADS_DIR}\n`)

    let bajados = 0
    let fallidos = 0

    try {
        // ---- Imágenes de productos ----
        const [productos] = await conn.query(
            `SELECT id, ${CAMPOS_PRODUCTO.join(', ')} FROM productos_catalogo`
        )

        for (const producto of productos) {
            const cambios = {}

            for (const campo of CAMPOS_PRODUCTO) {
                const url = producto[campo]
                if (!esUrlSupabase(url)) continue
                try {
                    cambios[campo] = await descargar(url)
                    bajados++
                } catch (err) {
                    console.warn(`   ⚠ ${campo} de ${producto.id}: ${err.message}`)
                    fallidos++
                }
            }

            const campos = Object.keys(cambios)
            if (campos.length > 0) {
                await conn.execute(
                    `UPDATE productos_catalogo SET ${campos.map((c) => `\`${c}\` = ?`).join(', ')} WHERE id = ?`,
                    [...Object.values(cambios), producto.id]
                )
            }
        }

        // ---- Logo y videos guardados en settings ----
        const [settings] = await conn.query(
            'SELECT `key`, `value` FROM settings WHERE `key` IN (?, ?, ?)',
            CLAVES_SETTING
        )

        for (const setting of settings) {
            if (!esUrlSupabase(setting.value)) continue
            try {
                const nueva = await descargar(setting.value)
                await conn.execute('UPDATE settings SET `value` = ? WHERE `key` = ?', [nueva, setting.key])
                bajados++
            } catch (err) {
                console.warn(`   ⚠ setting ${setting.key}: ${err.message}`)
                fallidos++
            }
        }

        console.log(`\n✅ ${bajados} archivos migrados${fallidos ? `, ${fallidos} fallaron` : ''}.`)
        if (fallidos) {
            console.log('   Los que fallaron conservan su URL de Supabase: puedes volver a subirlos desde el panel.')
        }
        console.log('')
    } finally {
        await conn.end()
    }
}

main().catch((err) => {
    explicarError(err, 'Error descargando archivos')
    process.exit(1)
})
