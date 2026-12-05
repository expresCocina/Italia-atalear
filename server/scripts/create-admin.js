/**
 * Crea (o actualiza la contraseña de) un usuario administrador,
 * y lo agrega a la lista de registros_autorizados.
 *
 *   npm run db:admin
 *   npm run db:admin -- correo@dominio.com miContraseña
 */

import readline from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import bcrypt from 'bcryptjs'
import { query, cerrar } from '../src/db.js'
import { explicarError } from './_errores.js'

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

    const hash = await bcrypt.hash(password, 10)

    await query(
        `INSERT INTO usuarios (email, password_hash, rol)
         VALUES ($1, $2, 'admin')
         ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, rol = 'admin'`,
        [email, hash]
    )

    // Que el correo quede también en la lista de autorizados, marcado como usado.
    await query(
        `INSERT INTO registros_autorizados (email, registrado)
         VALUES ($1, true)
         ON CONFLICT (email) DO UPDATE SET registrado = true`,
        [email]
    )

    console.log(`\n✅ Administrador listo: ${email}`)
    console.log('   Ya puedes entrar en /login\n')
}

main()
    .catch((err) => {
        explicarError(err)
        process.exitCode = 1
    })
    .finally(cerrar)
