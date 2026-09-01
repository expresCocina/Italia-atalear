/**
 * Crea (o actualiza la contraseña de) un usuario administrador,
 * y lo agrega a la whitelist de registros_autorizados.
 *
 *   npm run db:admin
 *   npm run db:admin -- correo@dominio.com miContraseña
 */

import 'dotenv/config'
import readline from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import bcrypt from 'bcryptjs'
import mysql from 'mysql2/promise'
import { opcionesConexion, explicarError } from './_conexion.js'
import { randomUUID } from 'node:crypto'

const main = async () => {
    let [email, password] = process.argv.slice(2)

    if (!email || !password) {
        const rl = readline.createInterface({ input: stdin, output: stdout })
        email = email || await rl.question('Correo del administrador: ')
        password = password || await rl.question('Contraseña (mínimo 6 caracteres): ')
        rl.close()
    }

    email = String(email).trim().toLowerCase()

    if (!email.includes('@')) throw new Error('El correo no es válido')
    if (String(password).length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres')

    const conn = await mysql.createConnection(opcionesConexion())

    try {
        const hash = await bcrypt.hash(password, 10)

        await conn.execute(
            `INSERT INTO usuarios (id, email, password_hash, rol)
             VALUES (?, ?, ?, 'admin')
             ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), rol = 'admin'`,
            [randomUUID(), email, hash]
        )

        // Que el correo quede también en la whitelist, marcado como usado.
        await conn.execute(
            `INSERT INTO registros_autorizados (id, email, registrado)
             VALUES (?, ?, 1)
             ON DUPLICATE KEY UPDATE registrado = 1`,
            [randomUUID(), email]
        )

        console.log(`\n✅ Administrador listo: ${email}`)
        console.log('   Ya puedes entrar en /login\n')
    } finally {
        await conn.end()
    }
}

main().catch((err) => {
    explicarError(err, )
    process.exit(1)
})
