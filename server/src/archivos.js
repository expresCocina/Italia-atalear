/**
 * Archivos subidos (server/uploads): localizarlos, saber si se usan y borrarlos.
 *
 * Regla única: un archivo solo se borra cuando ya no lo referencia ningún
 * producto ni ninguna configuración. Así el panel no puede dejar un producto
 * apuntando a una foto que ya no existe, y lo que nadie usa no se acumula.
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import { UPLOADS_DIR } from './config.js'
import { queryOne } from './db.js'

const MARCA = '/uploads/'
const RAIZ = path.resolve(UPLOADS_DIR)

/**
 * Parte de la URL que identifica al archivo dentro de uploads
 * ("fotos-catalogo/abc.png"). Devuelve null si la URL no es de este servidor,
 * por ejemplo una imagen antigua alojada en otro sitio.
 */
const rutaRelativa = (url) => {
    const texto = String(url || '')
    const indice = texto.indexOf(MARCA)
    if (indice === -1) return null
    return texto.slice(indice + MARCA.length).split('?')[0] || null
}

/** Ruta en disco. Lanza RUTA_INVALIDA si intenta salirse de uploads (../). */
const rutaEnDisco = (relativa) => {
    const destino = path.resolve(RAIZ, relativa)
    if (!destino.startsWith(RAIZ + path.sep)) {
        throw Object.assign(new Error('Ruta de archivo no válida'), { code: 'RUTA_INVALIDA' })
    }
    return destino
}

/** ¿Algún producto o configuración sigue usando este archivo? */
const estaEnUso = async (relativa) => {
    // Se compara por el final de la URL y no por la URL entera, para que siga
    // valiendo aunque cambie el dominio de la API (PUBLIC_URL).
    const patron = `%${MARCA}${relativa.replace(/[\\%_]/g, '\\$&')}`

    const enProducto = await queryOne(
        `SELECT id FROM productos_catalogo
          WHERE imagen_url LIKE ? OR imagen_url_2 LIKE ? OR imagen_url_3 LIKE ? OR imagen_url_4 LIKE ?
          LIMIT 1`,
        [patron, patron, patron, patron]
    )
    if (enProducto) return true

    return Boolean(await queryOne('SELECT id FROM settings WHERE `value` LIKE ? LIMIT 1', [patron]))
}

/**
 * Borra el archivo de una URL si ya nadie lo usa.
 * Devuelve { deleted, reason? }. Lanza RUTA_INVALIDA ante un intento de salir
 * de la carpeta de uploads.
 */
export const eliminarSiHuerfano = async (url) => {
    const relativa = rutaRelativa(url)
    if (!relativa) {
        return { deleted: false, reason: 'La URL no pertenece a este servidor' }
    }

    const destino = rutaEnDisco(relativa)

    if (await estaEnUso(relativa)) {
        return { deleted: false, reason: 'El archivo sigue en uso' }
    }

    try {
        await fs.unlink(destino)
        return { deleted: true }
    } catch (err) {
        if (err.code === 'ENOENT') return { deleted: false }
        throw err
    }
}

/**
 * Limpieza tras editar o borrar: de las URLs que había antes, borra las que
 * quedaron sin uso. Nunca lanza: un fallo aquí no debe tumbar la operación
 * principal, que ya se guardó.
 */
export const limpiarHuerfanos = async (urls) => {
    for (const url of new Set(urls.filter(Boolean))) {
        try {
            await eliminarSiHuerfano(url)
        } catch (err) {
            console.error('⚠️  No se pudo limpiar el archivo', url, '-', err.message)
        }
    }
}
