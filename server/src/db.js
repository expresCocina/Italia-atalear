/**
 * Conexión a PostgreSQL.
 *
 * El pool se crea en la primera consulta y se reutiliza. Es pequeño a
 * propósito: en Vercel puede haber varias instancias de la función a la vez
 * y cada una abre las suyas.
 */

import pg from 'pg'
import { attachDatabasePool } from '@vercel/functions'
import { config } from './config.js'

// NUMERIC llega como texto; el front espera precio_sugerido como número.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, parseFloat)

let pool = null

const obtenerPool = () => {
    if (pool) return pool

    if (!config.databaseUrl) {
        throw new Error('Falta DATABASE_URL: la API no sabe a qué base de datos conectarse')
    }

    pool = new pg.Pool({
        // Neon entrega la URL con sslmode=require, que pg hoy trata como
        // verify-full (comprueba el certificado). Se deja explícito para que
        // una versión futura de pg no lo rebaje, y no avise en cada arranque.
        connectionString: config.databaseUrl.replace('sslmode=require', 'sslmode=verify-full'),
        max: 5,
        idleTimeoutMillis: 5_000,
        connectionTimeoutMillis: 10_000,
    })

    // Una conexión inactiva que se corta no debe tumbar el proceso.
    pool.on('error', (err) => console.error('⚠️  Postgres (conexión inactiva):', err.message))

    // En Vercel, deja cerrar las conexiones inactivas antes de que la función
    // se suspenda. Fuera de Vercel no hace nada.
    attachDatabasePool(pool)

    return pool
}

/** Ejecuta una consulta ($1, $2…) y devuelve solo las filas. */
export const query = async (sql, params = []) => {
    const { rows } = await obtenerPool().query(sql, params)
    return rows
}

/** Ejecuta una consulta y devuelve la primera fila (o null). */
export const queryOne = async (sql, params = []) => {
    const rows = await query(sql, params)
    return rows[0] ?? null
}

/** Comprueba que la base de datos responde. */
export const assertConnection = async () => {
    await obtenerPool().query('SELECT 1')
}

/** Cierra el pool. Lo usan los scripts para poder terminar. */
export const cerrar = async () => {
    await pool?.end()
    pool = null
}

/**
 * Los ids son columnas uuid: Postgres rechaza con error cualquier texto que no
 * tenga esa forma, así que se comprueba antes de consultar.
 */
export const esUuid = (texto) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(texto))
