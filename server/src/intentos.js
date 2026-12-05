/**
 * Freno a los intentos fallidos de inicio de sesión, por IP.
 *
 * Vive en memoria: vale para un solo proceso. Si la API llega a correr en
 * varias instancias a la vez, el conteo hay que llevarlo a la base de datos.
 */

const VENTANA_MS = 15 * 60 * 1000
const MAX_FALLOS = 10

const fallos = new Map()   // ip -> { cuenta, caduca }

const vigente = (ip) => {
    const registro = fallos.get(ip)
    if (registro && registro.caduca <= Date.now()) {
        fallos.delete(ip)
        return null
    }
    return registro ?? null
}

export const estaBloqueada = (ip) => (vigente(ip)?.cuenta ?? 0) >= MAX_FALLOS

export const anotarFallo = (ip) => {
    const registro = vigente(ip)
    if (registro) registro.cuenta += 1
    else fallos.set(ip, { cuenta: 1, caduca: Date.now() + VENTANA_MS })
}

export const olvidarFallos = (ip) => {
    fallos.delete(ip)
}

// Barrido periódico para que el mapa no crezca sin límite.
setInterval(() => {
    const ahora = Date.now()
    for (const [ip, registro] of fallos) {
        if (registro.caduca <= ahora) fallos.delete(ip)
    }
}, VENTANA_MS).unref()
