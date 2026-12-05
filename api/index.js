/**
 * Entrada de la API en Vercel.
 *
 * vercel.json envía aquí todo lo que llega a /api/*, y lo atiende la misma
 * app de Express que se usa en local (server/src/app.js).
 */

export { default } from '../server/src/app.js'
