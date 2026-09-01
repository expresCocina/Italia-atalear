/**
 * Pool de conexiones MySQL.
 * mysql2/promise reconecta solo y reutiliza conexiones, así que no hace
 * falta abrir/cerrar en cada consulta.
 */

import mysql from 'mysql2/promise'
import { config } from './config.js'

export const pool = mysql.createPool({
    ...config.db,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4',
    // Devuelve DECIMAL como número y no como string, para que el front
    // reciba precio_sugerido igual que lo hacía con Supabase.
    decimalNumbers: true,
    timezone: 'Z',
})

/** Ejecuta una consulta y devuelve solo las filas. */
export const query = async (sql, params = []) => {
    const [rows] = await pool.execute(sql, params)
    return rows
}

/** Ejecuta una consulta y devuelve la primera fila (o null). */
export const queryOne = async (sql, params = []) => {
    const rows = await query(sql, params)
    return rows[0] ?? null
}

/** Comprueba que la base de datos responde. Se llama al arrancar. */
export const assertConnection = async () => {
    const conn = await pool.getConnection()
    try {
        await conn.ping()
    } finally {
        conn.release()
    }
}
