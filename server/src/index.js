/**
 * Arranque de la API en local:  npm run api
 * (En Vercel no se usa: allí la app la sirve api/index.js.)
 */

import app from './app.js'
import { config, exigirJwtSecret } from './config.js'
import { assertConnection } from './db.js'

const iniciar = async () => {
    exigirJwtSecret()

    try {
        await assertConnection()
        console.log('✅ Postgres conectado')
    } catch (err) {
        console.error('❌ No se pudo conectar a Postgres:', err.message)
        console.error('   Revisa DATABASE_URL en server/.env')
        process.exit(1)
    }

    app.listen(config.port, () => {
        console.log(`🚀 API escuchando en ${config.publicUrl}`)
        console.log(`   CORS permitido para: ${config.corsOrigins.join(', ')}`)
        console.log(`   Archivos subidos: ${config.blobToken ? 'Vercel Blob' : 'server/uploads'}`)
    })
}

iniciar()
