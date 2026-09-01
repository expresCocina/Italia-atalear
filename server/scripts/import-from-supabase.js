/**
 * Copia los datos que hoy están en Supabase hacia MySQL.
 *
 * Lee las tablas por la API REST de Supabase (PostgREST) y las inserta
 * en MySQL conservando los mismos UUID, así que las relaciones
 * producto → categoría siguen intactas.
 *
 * Antes de correrlo añade a server/.env:
 *   SUPABASE_URL=https://xxxx.supabase.co
 *   SUPABASE_KEY=<la service_role key del panel: Settings → API>
 *
 *   npm run migrate:data
 *
 * Es idempotente: si lo corres dos veces actualiza, no duplica.
 * Si tu proyecto de Supabase ya no arranca, usa import-from-csv.js.
 */

import 'dotenv/config'
import mysql from 'mysql2/promise'
import { opcionesConexion, explicarError } from './_conexion.js'
import { randomUUID } from 'node:crypto'

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '')
const SUPABASE_KEY = process.env.SUPABASE_KEY || process.env.VITE_SUPABASE_ANON_KEY

if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error('\n❌ Faltan SUPABASE_URL y SUPABASE_KEY en server/.env')
    console.error('   Los encuentras en el panel de Supabase → Settings → API')
    console.error('   Usa la "service_role" key para poder leer todas las tablas.\n')
    process.exit(1)
}

/** Descarga una tabla completa de Supabase. */
const traerTabla = async (tabla) => {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${tabla}?select=*`, {
        headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
        },
    })

    if (!res.ok) {
        const detalle = await res.text()
        throw new Error(`No se pudo leer "${tabla}" (HTTP ${res.status}): ${detalle}`)
    }
    return res.json()
}

/** Convierte los tipos de Postgres a lo que espera MySQL. */
const aValorMysql = (valor) => {
    if (valor === undefined || valor === null) return null
    if (typeof valor === 'boolean') return valor ? 1 : 0
    if (typeof valor === 'object') return JSON.stringify(valor)
    // Timestamps ISO -> formato DATETIME de MySQL
    if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(valor)) {
        return valor
            .replace('T', ' ')
            .replace(/\.\d+/, '')
            .replace(/\s*(Z|[+-]\d{2}(:?\d{2})?)$/, '')
    }
    return valor
}

/**
 * Inserta filas quedándose solo con las columnas que existen en MySQL,
 * para que una columna extra en Supabase no rompa la importación.
 */
const importar = async (conn, tabla, filas, columnasValidas) => {
    if (filas.length === 0) {
        console.log(`   · ${tabla}: sin datos`)
        return 0
    }

    let insertadas = 0

    for (const fila of filas) {
        const datos = {}
        for (const [col, val] of Object.entries(fila)) {
            if (columnasValidas.has(col)) datos[col] = aValorMysql(val)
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
        insertadas++
    }

    console.log(`   ✓ ${tabla}: ${insertadas} filas`)
    return insertadas
}

/** Lee de MySQL qué columnas tiene realmente una tabla. */
const columnasDe = async (conn, tabla) => {
    const [cols] = await conn.query(`SHOW COLUMNS FROM \`${tabla}\``)
    return new Set(cols.map((c) => c.Field))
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

    console.log(`\n📥 Importando desde ${SUPABASE_URL}\n`)

    try {
        // El orden importa: categorías antes que productos (clave foránea).
        const tablas = ['categorias', 'productos_catalogo', 'settings', 'registros_autorizados']

        for (const tabla of tablas) {
            try {
                const filas = await traerTabla(tabla)
                const columnas = await columnasDe(conn, tabla)
                await importar(conn, tabla, filas, columnas)

                // Antes de traer los productos, dejar una sola versión de
                // cada categoría para que las claves foráneas cuadren.
                if (tabla === 'categorias') {
                    await limpiarCategoriasSemilla(conn, filas.map((f) => f.id).filter(Boolean))
                }
            } catch (err) {
                console.warn(`   ⚠ ${tabla}: ${err.message}`)
            }
        }

        console.log('\n✅ Importación terminada.')
        console.log('   Siguiente paso: npm run migrate:files  (bajar imágenes y videos)\n')
        console.log('   ⚠ Las contraseñas NO se pueden migrar: Supabase guarda hashes propios.')
        console.log('     Crea tu usuario con: npm run db:admin\n')
    } finally {
        await conn.end()
    }
}

main().catch((err) => {
    explicarError(err, 'Error en la importación')
    process.exit(1)
})
