/**
 * Crea la base de datos (si no existe) y ejecuta schema.sql + seed.sql.
 *
 *   npm run db:setup            -> esquema + datos semilla
 *   npm run db:setup -- --solo-esquema
 */

import 'dotenv/config'
import fs from 'node:fs/promises'
import path from 'node:path'
import mysql from 'mysql2/promise'
import { opcionesConexion, opcionesSinBD, nombreBD, explicarError } from './_conexion.js'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SQL_DIR = path.resolve(__dirname, '..', 'sql')

const conexion = () => opcionesConexion({ multipleStatements: true })

const ejecutarArchivo = async (conn, archivo) => {
    const sql = await fs.readFile(path.join(SQL_DIR, archivo), 'utf8')
    await conn.query(sql)
    console.log(`   ✓ ${archivo}`)
}

const main = async () => {
    const soloEsquema = process.argv.includes('--solo-esquema')

    console.log(`\n🔧 Preparando la base de datos "${nombreBD}" en ${conexion().host}:${conexion().port}\n`)

    // Primera conexión sin base de datos, para poder crearla.
    let conn = await mysql.createConnection(opcionesSinBD({ multipleStatements: true }))
    await conn.query(
        `CREATE DATABASE IF NOT EXISTS \`${nombreBD}\`
         CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    )
    console.log(`   ✓ Base de datos lista`)
    await conn.end()

    // Segunda conexión ya dentro de la base de datos.
    conn = await mysql.createConnection(conexion())
    try {
        await ejecutarArchivo(conn, 'schema.sql')
        if (!soloEsquema) await ejecutarArchivo(conn, 'seed.sql')

        const [tablas] = await conn.query('SHOW TABLES')
        console.log(`\n✅ Listo. ${tablas.length} tablas creadas.`)
        console.log('   Siguiente paso: npm run db:admin  (crear tu usuario administrador)\n')
    } finally {
        await conn.end()
    }
}

main().catch((err) => {
    explicarError(err, 'Error preparando la base de datos')
    process.exit(1)
})
