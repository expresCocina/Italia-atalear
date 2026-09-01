/**
 * Facebook CAPI Helper
 * Envía eventos al servidor de Facebook a través de la API propia
 * (endpoint /api/capi), que guarda el token de acceso del lado del servidor.
 */

import { sendCapiEvent } from './api.js';

/**
 * Envía evento a Facebook Conversions API vía el backend
 */
export const sendToFacebookCAPI = async (eventName, eventData, eventId) => {
    try {
        // Datos del navegador. La IP la resuelve el servidor, que la ve
        // directamente en la petición y no depende de un servicio externo.
        const userData = {
            event_source_url: window.location.href,
            client_user_agent: navigator.userAgent,
            fbp: getCookie('_fbp'),
            fbc: getCookie('_fbc')
        };

        const data = await sendCapiEvent({ eventName, eventData, eventId, userData });

        console.log('✅ CAPI event sent:', eventName, data);
        return data;
    } catch (error) {
        console.error('❌ CAPI error:', error);
        // No bloquear la UI si falla CAPI
        return null;
    }
};

/**
 * Obtiene una cookie por nombre
 */
const getCookie = (name) => {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) return parts.pop().split(';').shift();
    return null;
};

/**
 * Track Contact via CAPI
 */
export const capiContact = async (method, eventId) => {
    return sendToFacebookCAPI('Contact', {
        contact_method: method
    }, eventId);
};
