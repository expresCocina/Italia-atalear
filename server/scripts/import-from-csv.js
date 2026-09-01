/**
 * Alternativa a import-from-supabase.js para cuando el proyecto de
 * Supabase ya no arranca.
 *
 * En el panel de Supabase → Table Editor → cada tabla → "Export to CSV",
 * y deja los archivos en server/data/ con estos nombres:
 *
 *   server/data/categorias.csv
 *   server/data/productos_catalogo.csv
 *   server/data/settings.csv
 *   server/data/registros_autorizados.csv
 *
 * Luego:  node scripts/import-from-csv.js
 */

import 'dotenv/config'
import fs from 'node:fs/promises'
import path from 'node:path'
import mysql from 'mysql2/promise'
import { opcionesConexion, explicarError } from './_conexion.js'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.resolve(__dirname, '..', 'data')

/**
 * Parser de CSV que respeta comillas, comas dentro de comillas y saltos
 * de línea dentro de un campo (las descripciones de producto los tienen).
 */
const parseCSV = (texto) => {
    const filas = []
    let fila = []
    let campo = ''
    let enComillas = false

    // Quita el BOM que a veces trae el export.
    if (texto.charCodeAt(0) === 0xfeff) texto = texto.slice(1)

    for (let i = 0; i < texto.length; i++) {
        const c = texto[i]

        if (enComillas) {
            if (c === '"') {
                if (texto[i + 1] === '"') { campo += '"'; i++ }   // comilla escapada
                else enComillas = false
            } else {
                campo += c
            }
            continue
        }

        if (c === '"') { enComillas = true }
        else if (c === ',') { fila.push(campo); campo = '' }
        else if (c === '\r') { /* ignorar */ }
        else if (c === '\n') { fila.push(campo); filas.push(fila); fila = []; campo = '' }
        else { campo += c }
    }

    if (campo !== '' || fila.length > 0) { fila.push(campo); filas.push(fila) }

    if (filas.length === 0) return []

    const cabeceras = filas[0].map((h) => h.trim())
    return filas.slice(1)
        .filter((f) => f.some((v) => v !== ''))
        .map((f) => Object.fromEntries(cabeceras.map((h, i) => [h, f[i] ?? ''])))
}

/** Convierte el texto del CSV al tipo que espera MySQL. */
const aValorMysql = (valor) => {
    if (valor === '' || valor === 'NULL' || valor === 'null') return null
    if (valor === 'true' || valor === 't') return 1
    if (valor === 'false' || valor === 'f') return 0
    if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}/.test(valor)) {
        return valor
            .replace('T', ' ')
            .replace(/\.\d+/, '')
            .replace(/\s*(Z|[+-]\d{2}(:?\d{2})?)$/, '')
    }
    return valor
}

/**
 * Quita las categorías de ejemplo (seed.sql) que quedan duplicadas cuando
 * llegan las reales desde Supabase: mismo nombre pero otro UUID. Solo se
 * borran las que no tiene ningún producto asignado, así nunca se pierde nada.
 */
const limpiarCategoriasSemilla = async (conn, idsImportados) => {
    if (idsImportados.length === 0) return

    const marcadores = idsImportados.map(() => '?').join(', ')
    const [duplicadas] = await conn.query(
        `SELECT c.id, c.nombre
           FROM categorias c
          WHERE c.id NOT IN (${marcadores})
            AND c.nombre IN (SELECT nombre FROM categorias WHERE id IN (${marcadores}))
            AND NOT EXISTS (SELECT 1 FROM productos_catalogo p WHERE p.categoria_id = c.id)`,
        [...idsImportados, ...idsImportados]
    )

    for (const dup of duplicadas) {
        await conn.execute('DELETE FROM categorias WHERE id = ?', [dup.id])
    }

    if (duplicadas.length > 0) {
        console.log(`   ↻ ${duplicadas.length} categorías de ejemplo eliminadas por duplicadas`)
    }
}

const main = async () => {
    const conn = await mysql.createConnection(opcionesConexion())

    console.log(`\n📥 Importando CSV desde ${DATA_DIR}\n`)

    try {
        // Categorías primero: los productos apuntan a ellas.
        for (const tabla of ['categorias', 'productos_catalogo', 'settings', 'registros_autorizados']) {
            const archivo = path.join(DATA_DIR, `${tabla}.csv`)

            let texto
            try {
                texto = await fs.readFile(archivo, 'utf8')
            } catch {
                console.log(`   · ${tabla}.csv: no encontrado, se omite`)
                continue
            }

            const filas = parseCSV(texto)
            const [cols] = await conn.query(`SHOW COLUMNS FROM \`${tabla}\``)
            const validas = new Set(cols.map((c) => c.Field))

            let n = 0
            for (const fila of filas) {
                const datos = {}
                for (const [col, val] of Object.entries(fila)) {
                    if (validas.has(col)) datos[col] = aValorMysql(val)
                }
                if (!datos.id) datos.id = randomUUID()

                const columnas = Object.keys(datos)
                await conn.execute(
                    `INSERT INTO \`${tabla}\` (${columnas.map((c) => `\`${c}\``).join(', ')})
                     VALUES (${columnas.map(() => '?').join(', ')})
                     ON DUPLICATE KEY UPDATE ${columnas
                        .filter((c) => c !== 'id')
                        .map((c) => `\`${c}\` = VALUES(\`${c}\`)`)
                        .join(', ')}`,
                    Object.values(datos)
                )
                n++
            }
            console.log(`   ✓ ${tabla}: ${n} filas`)

            if (tabla === 'categorias') {
                await limpiarCategoriasSemilla(conn, filas.map((f) => f.id).filter(Boolean))
            }
        }

        console.log('\n✅ Importación desde CSV terminada.\n')
    } finally {
        await conn.end()
    }
}

main().catch((err) => {
    explicarError(err, 'Error en la importación')
    process.exit(1)
})
