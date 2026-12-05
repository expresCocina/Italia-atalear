/**
 * Crea las tablas (schema.sql) y carga los datos iniciales (seed.sql) en la
 * base de datos de DATABASE_URL. Se puede correr varias veces.
 *
 *   npm run db:setup            -> esquema + datos semilla
 *   npm run db:setup -- --solo-esquema
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { query, queryOne, cerrar } from '../src/db.js'
import { explicarError } from './_errores.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SQL_DIR = path.resolve(__dirname, '..', 'sql')

const ejecutarArchivo = async (archivo) => {
    await query(await fs.readFile(path.join(SQL_DIR, archivo), 'utf8'))
    console.log(`   ✓ ${archivo}`)
}

const main = async () => {
    const soloEsquema = process.argv.includes('--solo-esquema')

    console.log('\n🔧 Preparando la base de datos\n')

    await ejecutarArchivo('schema.sql')
    if (!soloEsquema) await ejecutarArchivo('seed.sql')

    const { tablas } = await queryOne(
        `SELECT count(*)::int AS tablas FROM information_schema.tables
          WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'`
    )
    console.log(`\n✅ Listo. ${tablas} tablas.`)
    console.log('   Siguiente paso: npm run db:admin  (crear tu usuario administrador)\n')
}

main()
    .catch((err) => {
        explicarError(err, 'Error preparando la base de datos')
        process.exitCode = 1
    })
    .finally(cerrar)
