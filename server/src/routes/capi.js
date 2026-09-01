/**
 * Facebook Conversions API.
 * Reemplaza a la Edge Function `facebook-capi` que vivía en Supabase.
 *
 * El token de acceso se queda en el servidor (FACEBOOK_ACCESS_TOKEN);
 * nunca se expone al navegador.
 */

import { Router } from 'express'
import { config } from '../config.js'

const router = Router()

router.post('/', async (req, res) => {
    const { eventName, eventData, eventId, userData = {} } = req.body || {}

    if (!config.facebook.accessToken || !config.facebook.pixelId) {
        // No es un error de la web: si CAPI no está configurado simplemente
        // no se envía nada y el sitio sigue funcionando igual.
        return res.json({ success: false, skipped: true, reason: 'CAPI no configurado' })
    }

    try {
        // La IP real la toma el servidor, es más fiable que la que
        // averiguaba el navegador con un servicio externo.
        const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim()
            || req.socket.remoteAddress
            || userData.client_ip_address

        const payload = {
            data: [{
                event_name: eventName,
                event_time: Math.floor(Date.now() / 1000),
                event_id: eventId,
                event_source_url: userData.event_source_url,
                action_source: 'website',
                user_data: {
                    client_ip_address: ip,
                    client_user_agent: userData.client_user_agent || req.headers['user-agent'],
                    fbp: userData.fbp,
                    fbc: userData.fbc,
                },
                custom_data: eventData,
            }],
            access_token: config.facebook.accessToken,
        }

        const response = await fetch(
            `https://graph.facebook.com/v18.0/${config.facebook.pixelId}/events`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            }
        )

        const result = await response.json()
        res.json({ success: response.ok, result })
    } catch (err) {
        console.error('❌ CAPI:', err.message)
        // Un fallo de CAPI nunca debe romper la navegación del usuario.
        res.json({ success: false, error: err.message })
    }
})

export default router
