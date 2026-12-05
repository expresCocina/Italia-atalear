/**
 * Freno a los intentos fallidos de inicio de sesión, por IP.
 *
 * La cuenta se lleva en la base de datos (tabla intentos_login) y no en
 * memoria: en Vercel la API corre en varias instancias que no comparten nada.
 */

import { query, queryOne } from './db.js'

const VENTANA = '15 minutes'
const MAX_FALLOS = 10

export const estaBloqueada = async (ip) =>
    Boolean(await queryOne(
        'SELECT 1 FROM intentos_login WHERE ip = $1 AND caduca > now() AND cuenta >= $2',
        [ip, MAX_FALLOS]
    ))

export const anotarFallo = async (ip) => {
    // De paso se barren los registros vencidos, para que la tabla no crezca.
    await query('DELETE FROM intentos_login WHERE caduca <= now()')

    await query(
        `INSERT INTO intentos_login (ip, cuenta, caduca)
         VALUES ($1, 1, now() + $2::interval)
         ON CONFLICT (ip) DO UPDATE SET cuenta = intentos_login.cuenta + 1`,
        [ip, VENTANA]
    )
}

export const olvidarFallos = async (ip) => {
    await query('DELETE FROM intentos_login WHERE ip = $1', [ip])
}
