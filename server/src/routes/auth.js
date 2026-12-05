/**
 * Rutas de autenticación: login, registro y sesión actual.
 */

import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import { query, queryOne } from '../db.js'
import { requireAuth, signToken, publicUser } from '../auth.js'
import { estaBloqueada, anotarFallo, olvidarFallos } from '../intentos.js'

const router = Router()

const normalizeEmail = (email) => String(email || '').trim().toLowerCase()

/**
 * POST /api/auth/login
 */
router.post('/login', async (req, res, next) => {
    try {
        const email = normalizeEmail(req.body.email)
        const password = String(req.body.password || '')

        if (!email || !password) {
            return res.status(400).json({ error: { message: 'Correo y contraseña son obligatorios' } })
        }

        // Tras varios fallos seguidos desde la misma IP se corta un rato, para
        // que nadie pueda probar contraseñas sin límite.
        if (estaBloqueada(req.ip)) {
            return res.status(429).json({
                error: { message: 'Demasiados intentos fallidos. Espera unos minutos y vuelve a intentarlo.' },
            })
        }

        const user = await queryOne('SELECT * FROM usuarios WHERE email = ?', [email])

        // Mismo mensaje exista o no el usuario, para no revelar qué correos hay dados de alta.
        if (!user || !(await bcrypt.compare(password, user.password_hash))) {
            anotarFallo(req.ip)
            return res.status(401).json({ error: { message: 'Credenciales incorrectas. Verifica tu correo y contraseña.' } })
        }

        olvidarFallos(req.ip)
        res.json({ user: publicUser(user), token: signToken(user) })
    } catch (err) {
        next(err)
    }
})

/**
 * POST /api/auth/register
 * Solo permite registrarse si el correo está en registros_autorizados
 * y todavía no fue usado. La comprobación se hace aquí (no en el navegador)
 * porque es la que realmente protege el panel.
 */
router.post('/register', async (req, res, next) => {
    try {
        const email = normalizeEmail(req.body.email)
        const password = String(req.body.password || '')

        if (!email || !password) {
            return res.status(400).json({ error: { message: 'Correo y contraseña son obligatorios' } })
        }
        if (password.length < 6) {
            return res.status(400).json({ error: { message: 'La contraseña debe tener al menos 6 caracteres.' } })
        }

        const autorizado = await queryOne(
            'SELECT * FROM registros_autorizados WHERE email = ?',
            [email]
        )

        if (!autorizado) {
            return res.status(403).json({
                error: { message: 'Este correo no está autorizado para registrarse. Contacta al administrador.' },
            })
        }
        if (autorizado.registrado) {
            return res.status(409).json({
                error: { message: 'Este correo ya ha sido registrado previamente. Intenta iniciar sesión.' },
            })
        }

        const existente = await queryOne('SELECT id FROM usuarios WHERE email = ?', [email])
        if (existente) {
            return res.status(409).json({ error: { message: 'Este correo ya tiene una cuenta activa.' } })
        }

        const id = randomUUID()
        const passwordHash = await bcrypt.hash(password, 10)

        await query(
            'INSERT INTO usuarios (id, email, password_hash, rol) VALUES (?, ?, ?, ?)',
            [id, email, passwordHash, 'admin']
        )
        await query(
            'UPDATE registros_autorizados SET registrado = 1 WHERE email = ?',
            [email]
        )

        const user = await queryOne('SELECT * FROM usuarios WHERE id = ?', [id])

        // A diferencia de Supabase no hay confirmación por correo:
        // devolvemos la sesión directamente y el usuario entra al panel.
        res.status(201).json({ user: publicUser(user), token: signToken(user) })
    } catch (err) {
        next(err)
    }
})

/**
 * GET /api/auth/me — devuelve el usuario de la sesión actual.
 */
router.get('/me', requireAuth, (req, res) => {
    res.json({ user: publicUser(req.user) })
})

/**
 * GET /api/auth/authorized?email=...
 * Consulta pública de la whitelist, para que el formulario de registro
 * avise antes de enviar. Solo revela si el correo está autorizado.
 */
router.get('/authorized', async (req, res, next) => {
    try {
        const email = normalizeEmail(req.query.email)
        if (!email) {
            return res.status(400).json({ error: { message: 'Falta el correo' } })
        }

        const row = await queryOne(
            'SELECT id, email, registrado FROM registros_autorizados WHERE email = ?',
            [email]
        )

        res.json({ data: row ? { ...row, registrado: Boolean(row.registrado) } : null })
    } catch (err) {
        next(err)
    }
})

export default router
