/**
 * Datos de conexión compartidos por todos los scripts.
 *
 * Reutiliza la misma lógica que la API (src/config.js), así que funciona
 * igual con las variables DB_* del .env que con una MYSQL_URL completa.
 */

import { config } from '../src/config.js'

/** Opciones para conectarse a la base de datos de la aplicación. */
export const opcionesConexion = (extra = {}) => ({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    ssl: config.db.ssl,
    ...extra,
})

/** Opciones sin base de datos, para poder crearla. */
export const opcionesSinBD = (extra = {}) => {
    const { database, ...resto } = opcionesConexion(extra)
    return resto
}

export const nombreBD = config.db.database

/** Mensaje de ayuda cuando algo falla, con pistas según el tipo de error. */
export const explicarError = (err, contexto) => {
    console.error(`\n❌ ${contexto ? contexto + ': ' : ''}${err.message}`)

    if (err.code === 'ER_ACCESS_DENIED_ERROR') {
        console.error('   Usuario o contraseña de MySQL incorrectos.')
    } else if (err.code === 'ECONNREFUSED') {
        console.error(`   No responde MySQL en ${config.db.host}:${config.db.port}.`)
        console.error('   ¿Está encendido el servidor? Revisa DB_HOST y DB_PORT.')
    } else if (err.code === 'ENOTFOUND') {
        console.error(`   No se encuentra el host "${config.db.host}".`)
        console.error('   Si la base es remota, usa su dirección pública, no la interna del proveedor.')
    }

    console.error('')
}
