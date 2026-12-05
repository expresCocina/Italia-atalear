/**
 * Autenticación con JWT (reemplaza a Supabase Auth).
 *
 * El token se firma con JWT_SECRET y viaja en la cabecera
 * `Authorization: Bearer <token>`. El frontend lo guarda en localStorage,
 * igual que hacía el cliente de Supabase con su sesión.
 */

import jwt from 'jsonwebtoken'
import { config } from './config.js'
import { queryOne } from './db.js'

export const signToken = (user) =>
    jwt.sign(
        { sub: user.id, email: user.email, rol: user.rol },
        config.jwtSecret,
        { expiresIn: config.jwtExpiresIn }
    )

/** Forma del usuario que devolvemos al frontend (nunca el hash). */
export const publicUser = (user) => ({
    id: user.id,
    email: user.email,
    rol: user.rol,
    created_at: user.created_at,
})

/**
 * Middleware: exige un token válido y carga el usuario en req.user.
 * Se verifica contra la base de datos para que un usuario eliminado
 * no siga entrando con un token todavía vigente.
 */
export const requireAuth = async (req, res, next) => {
    const header = req.headers.authorization || ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : null

    if (!token) {
        return res.status(401).json({ error: { message: 'No autenticado' } })
    }

    try {
        const payload = jwt.verify(token, config.jwtSecret)
        const user = await queryOne(
            'SELECT id, email, rol, created_at FROM usuarios WHERE id = $1',
            [payload.sub]
        )

        if (!user) {
            return res.status(401).json({ error: { message: 'Sesión inválida' } })
        }

        req.user = user
        next()
    } catch {
        return res.status(401).json({ error: { message: 'Sesión expirada o inválida' } })
    }
}

/**
 * Middleware para rutas públicas que muestran más cosas al administrador.
 * Con un token válido carga req.user; sin token, o con uno caducado, deja
 * pasar como visitante (req.user = null).
 */
export const optionalAuth = async (req, _res, next) => {
    req.user = null

    const header = req.headers.authorization || ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : null
    if (!token) return next()

    let payload
    try {
        payload = jwt.verify(token, config.jwtSecret)
    } catch {
        return next()
    }

    try {
        req.user = await queryOne(
            'SELECT id, email, rol, created_at FROM usuarios WHERE id = $1',
            [payload.sub]
        )
        next()
    } catch (err) {
        next(err)
    }
}
