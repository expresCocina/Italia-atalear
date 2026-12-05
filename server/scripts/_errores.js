/**
 * Mensaje de ayuda cuando un script falla, con pistas según el tipo de error.
 */

import { config } from '../src/config.js'

const servidor = () => (URL.canParse(config.databaseUrl) ? new URL(config.databaseUrl).host : 'la dirección de DATABASE_URL')

export const explicarError = (err, contexto) => {
    console.error(`\n❌ ${contexto ? contexto + ': ' : ''}${err.message}`)

    if (err.code === '28P01') {
        console.error('   Usuario o contraseña de Postgres incorrectos.')
    } else if (err.code === '3D000') {
        console.error('   Esa base de datos no existe en el servidor. Créala o corrige el nombre en DATABASE_URL.')
    } else if (err.code === 'ECONNREFUSED') {
        console.error(`   No responde Postgres en ${servidor()}. ¿Está encendido?`)
    } else if (err.code === 'ENOTFOUND') {
        console.error(`   No se encuentra el servidor ${servidor()}. Revisa DATABASE_URL.`)
    }

    console.error('')
}
