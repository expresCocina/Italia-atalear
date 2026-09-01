/**
 * Importa a MySQL desde un backup de PostgreSQL de Supabase.
 *
 * Es la vía más fiable: el backup que descarga Supabase (Database → Backups)
 * trae todos los datos y no necesita que el proyecto siga en pie.
 *
 *   node scripts/import-from-dump.js <archivo.backup.gz|.sql>
 *
 * Acepta el .gz tal cual, sin descomprimir.
 *
 * Es idempotente: si lo corres dos veces actualiza, no duplica.
 *
 * Nota sobre las imágenes: el backup guarda las URLs, pero los archivos en sí
 * viven en Supabase Storage, no en la base. Si el proyecto ya no existe, esas
 * URLs apuntan a la nada. Por eso se descartan (ver --conservar-urls) y el
 * script te dice qué productos quedaron sin foto.
 */

import 'dotenv/config'
import fs from 'node:fs'
import zlib from 'node:zlib'
import mysql from 'mysql2/promise'
import { randomUUID } from 'node:crypto'
import { opcionesConexion, explicarError } from './_conexion.js'

// Solo estas tablas nos interesan; el backup trae además todo el esquema
// interno de Supabase (auth, storage, realtime...) que aquí no aplica.
const TABLAS = ['categorias', 'productos_catalogo', 'settings', 'registros_autorizados']

const CAMPOS_IMAGEN = ['imagen_url', 'imagen_url_2', 'imagen_url_3', 'imagen_url_4']

/** Deshace los escapes del formato COPY de PostgreSQL. */
const desescapar = (valor) => {
    if (valor === '\\N') return null

    let salida = ''
    for (let i = 0; i < valor.length; i++) {
        if (valor[i] !== '\\') { salida += valor[i]; continue }

        const siguiente = valor[++i]
        if (siguiente === 'n') salida += '\n'
        else if (siguiente === 't') salida += '\t'
        else if (siguiente === 'r') salida += '\r'
        else if (siguiente === '\\') salida += '\\'
        else salida += siguiente
    }
    return salida
}

/**
 * Saca de un dump los bloques COPY de las tablas que nos interesan.
 * Devuelve { tabla: { columnas: [...], filas: [[...]] } }
 */
const extraerTablas = (sql) => {
    const encontradas = {}
    const lineas = sql.split('\n')

    for (let i = 0; i < lineas.length; i++) {
        const cabecera = lineas[i].match(/^COPY public\.(\w+) \(([^)]+)\) FROM stdin;$/)
        if (!cabecera) continue

        const [, tabla, listaColumnas] = cabecera
        if (!TABLAS.includes(tabla)) continue

        const columnas = listaColumnas.split(',').map((c) => c.trim())
        const filas = []

        for (i++; i < lineas.length && lineas[i] !== '\\.'; i++) {
            if (lineas[i] === '') continue
            filas.push(lineas[i].split('\t').map(desescapar))
        }

        encontradas[tabla] = { columnas, filas }
    }

    return encontradas
}

/** Convierte un valor de PostgreSQL al equivalente en MySQL. */
const aValorMysql = (columna, valor) => {
    if (valor === null) return null

    // Los booleanos de Postgres vienen como t / f
    if ((columna === 'activo' || columna === 'registrado') && (valor === 't' || valor === 'f')) {
        return valor === 't' ? 1 : 0
    }

    // Timestamps con zona horaria -> DATETIME
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(valor)) {
        return valor.replace(/\.\d+/, '').replace(/\s*(Z|[+-]\d{2}(:?\d{2})?)$/, '')
    }

    return valor
}

const main = async () => {
    const archivo = process.argv[2]
    const conservarUrls = process.argv.includes('--conservar-urls')

    if (!archivo) {
        console.error('\nUso: node scripts/import-from-dump.js <archivo.backup.gz>')
        console.error('     Descárgalo del panel de Supabase → Database → Backups\n')
        process.exit(1)
    }

    if (!fs.existsSync(archivo)) {
        console.error(`\n❌ No existe el archivo: ${archivo}\n`)
        process.exit(1)
    }

    console.log(`\n📥 Leyendo ${archivo}\n`)

    const crudo = fs.readFileSync(archivo)
    const sql = (archivo.endsWith('.gz') ? zlib.gunzipSync(crudo) : crudo).toString('utf8')

    const tablas = extraerTablas(sql)
    if (Object.keys(tablas).length === 0) {
        console.error('❌ No se encontró ninguna tabla de la aplicación en el backup.')
        console.error('   ¿Es un backup de este proyecto de Supabase?\n')
        process.exit(1)
    }

    const conn = await mysql.createConnection(opcionesConexion())
    const sinFoto = []

    try {
        // El orden importa: las categorías antes que los productos,
        // porque los productos apuntan a ellas por clave foránea.
        for (const tabla of TABLAS) {
            const datos = tablas[tabla]
            if (!datos) { console.log(`   · ${tabla}: no está en el backup`); continue }

            const [definicion] = await conn.query(`SHOW COLUMNS FROM \`${tabla}\``)
            const validas = new Set(definicion.map((c) => c.Field))

            let n = 0
            for (const fila of datos.filas) {
                const registro = {}

                datos.columnas.forEach((columna, i) => {
                    if (!validas.has(columna)) return           // columna que MySQL no tiene
                    registro[columna] = aValorMysql(columna, fila[i])
                })

                if (!registro.id) registro.id = randomUUID()

                // Las fotos ya no existen si el proyecto de Supabase murió.
                if (tabla === 'productos_catalogo' && !conservarUrls) {
                    let perdidas = 0
                    for (const campo of CAMPOS_IMAGEN) {
                        if (registro[campo]?.includes('/storage/v1/object/public/')) {
                            registro[campo] = null
                            perdidas++
                        }
                    }
                    if (perdidas > 0) sinFoto.push({ nombre: registro.nombre, perdidas })
                }

                const columnas = Object.keys(registro)
                await conn.execute(
                    `INSERT INTO \`${tabla}\` (${columnas.map((c) => `\`${c}\``).join(', ')})
                     VALUES (${columnas.map(() => '?').join(', ')})
                     ON DUPLICATE KEY UPDATE ${columnas
                        .filter((c) => c !== 'id')
                        .map((c) => `\`${c}\` = VALUES(\`${c}\`)`)
                        .join(', ')}`,
                    Object.values(registro)
                )
                n++
            }

            console.log(`   ✓ ${tabla}: ${n} filas`)

            // Quitar las categorías de ejemplo que ahora estarían duplicadas.
            if (tabla === 'categorias') {
                await limpiarCategoriasSemilla(conn, datos.filas.map((f) => f[datos.columnas.indexOf('id')]))
            }
        }

        // Los settings de video también apuntan a Supabase.
        if (!conservarUrls) {
            const [borrados] = await conn.execute(
                "UPDATE settings SET `value` = '' WHERE `value` LIKE '%/storage/v1/object/public/%'"
            )
            if (borrados.affectedRows > 0) {
                console.log(`   ↻ ${borrados.affectedRows} settings con archivos perdidos (videos/logo) vaciados`)
            }
        }

        console.log('\n✅ Importación terminada.\n')

        if (sinFoto.length > 0) {
            console.log('⚠️  Estos productos se quedaron sin imágenes porque los archivos')
            console.log('   ya no existen en Supabase. Vuelve a subirlas desde /admin:\n')
            for (const p of sinFoto) {
                console.log(`     · ${p.nombre}  (${p.perdidas} imagen${p.perdidas > 1 ? 'es' : ''})`)
            }
            console.log('')
        }

        console.log('   Siguiente paso: npm run db:admin  (crear tu usuario administrador)\n')
    } finally {
        await conn.end()
    }
}

/**
 * Quita las categorías de ejemplo (seed.sql) que quedan duplicadas cuando
 * llegan las reales: mismo nombre pero otro UUID. Solo se borran las que no
 * tienen ningún producto asignado, así nunca se pierde nada.
 */
const limpiarCategoriasSemilla = async (conn, idsImportados) => {
    const ids = idsImportados.filter(Boolean)
    if (ids.length === 0) return

    const marcadores = ids.map(() => '?').join(', ')
    const [duplicadas] = await conn.query(
        `SELECT c.id FROM categorias c
          WHERE c.id NOT IN (${marcadores})
            AND c.nombre IN (SELECT nombre FROM categorias WHERE id IN (${marcadores}))
            AND NOT EXISTS (SELECT 1 FROM productos_catalogo p WHERE p.categoria_id = c.id)`,
        [...ids, ...ids]
    )

    for (const dup of duplicadas) {
        await conn.execute('DELETE FROM categorias WHERE id = ?', [dup.id])
    }

    if (duplicadas.length > 0) {
        console.log(`   ↻ ${duplicadas.length} categorías de ejemplo eliminadas por duplicadas`)
    }
}

main().catch((err) => {
    explicarError(err, 'Error importando el backup')
    process.exit(1)
})
