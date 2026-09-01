/**
 * Cliente de la API de Italia Atelier
 * Reemplaza a src/lib/supabase.js — mismas funciones, misma forma de
 * respuesta ({ data, error }), pero hablando con la API propia (Express + MySQL).
 */

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/, '')
const TOKEN_KEY = 'italia_atelier_token'

// =====================================================
// SESIÓN
// =====================================================

export const getToken = () => {
    try {
        return localStorage.getItem(TOKEN_KEY)
    } catch {
        return null   // modo incógnito o cookies bloqueadas
    }
}

const setToken = (token) => {
    try {
        if (token) localStorage.setItem(TOKEN_KEY, token)
        else localStorage.removeItem(TOKEN_KEY)
    } catch {
        /* si no se puede guardar, la sesión dura lo que la pestaña */
    }
}

// Suscriptores al cambio de sesión (equivalente a onAuthStateChange).
const listeners = new Set()
const notificar = (user) => listeners.forEach((cb) => cb(user))

export const onAuthChange = (callback) => {
    listeners.add(callback)
    return () => listeners.delete(callback)
}

// =====================================================
// PETICIONES
// =====================================================

/**
 * Envoltorio de fetch: añade el token, parsea el JSON y normaliza los
 * errores a { message } para que los componentes no cambien.
 */
const request = async (ruta, opciones = {}) => {
    const headers = { ...(opciones.headers || {}) }

    if (!(opciones.body instanceof FormData)) {
        headers['Content-Type'] = 'application/json'
    }

    const token = getToken()
    if (token) headers.Authorization = `Bearer ${token}`

    let res
    try {
        res = await fetch(`${API_URL}${ruta}`, { ...opciones, headers })
    } catch {
        throw { message: 'No se pudo conectar con el servidor. Revisa tu conexión.' }
    }

    // 401: el token caducó o ya no vale -> cerrar sesión localmente.
    if (res.status === 401 && token) {
        setToken(null)
        notificar(null)
    }

    const texto = await res.text()
    const cuerpo = texto ? JSON.parse(texto) : {}

    if (!res.ok) {
        throw cuerpo.error || { message: `Error ${res.status}` }
    }

    return cuerpo
}

/** Ejecuta una petición y devuelve { data, error } en vez de lanzar. */
const seguro = async (fn) => {
    try {
        return { data: await fn(), error: null }
    } catch (error) {
        return { data: null, error }
    }
}

// =====================================================
// AUTH HELPERS
// =====================================================

/**
 * Iniciar sesión con email y contraseña
 */
export const signIn = async (email, password) => {
    try {
        const { user, token } = await request('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
        })

        setToken(token)
        notificar(user)

        return { data: { user, session: { access_token: token } }, error: null }
    } catch (error) {
        return { data: null, error }
    }
}

/**
 * Registrar nuevo usuario (solo si el email está autorizado).
 * A diferencia de Supabase no hay confirmación por correo: la sesión
 * queda abierta de inmediato.
 */
export const signUp = async (email, password) => {
    try {
        const { user, token } = await request('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
        })

        setToken(token)
        notificar(user)

        return { data: { user, session: { access_token: token } }, error: null }
    } catch (error) {
        return { data: null, error }
    }
}

/**
 * Verificar si un email está en la lista de autorizados
 */
export const checkAuthorizedEmail = async (email) =>
    seguro(async () => {
        const { data } = await request(`/api/auth/authorized?email=${encodeURIComponent(email)}`)
        return data
    })

/**
 * Cerrar sesión
 */
export const signOut = async () => {
    setToken(null)
    notificar(null)
    return { error: null }
}

/**
 * Obtener usuario actual (valida el token contra el servidor)
 */
export const getCurrentUser = async () => {
    if (!getToken()) return { user: null, error: null }

    try {
        const { user } = await request('/api/auth/me')
        return { user, error: null }
    } catch (error) {
        return { user: null, error }
    }
}

// =====================================================
// STORAGE HELPERS  (reemplazan a Supabase Storage)
// =====================================================

const subirArchivo = async (file, carpeta) => {
    const formData = new FormData()
    formData.append('file', file)

    const { url } = await request(`/api/upload/${carpeta}`, { method: 'POST', body: formData })
    return url
}

const borrarArchivo = (url) =>
    request(`/api/upload?url=${encodeURIComponent(url)}`, { method: 'DELETE' })

/**
 * Subir imagen del catálogo
 * @param {File} file - Archivo de imagen
 * @returns {Promise<{url: string|null, error: any}>}
 */
export const uploadImage = async (file, bucket = 'fotos-catalogo') => {
    try {
        return { url: await subirArchivo(file, bucket), error: null }
    } catch (error) {
        return { url: null, error }
    }
}

/**
 * Eliminar imagen del servidor
 */
export const deleteImage = async (url) => {
    if (!url) return { error: null }
    const { error } = await seguro(() => borrarArchivo(url))
    return { error }
}

/**
 * Subir video de la galería
 */
export const uploadVideo = async (file) => {
    try {
        return { url: await subirArchivo(file, 'videos-italia'), error: null }
    } catch (error) {
        return { url: null, error }
    }
}

/**
 * Eliminar video del servidor
 */
export const deleteVideo = async (url) => {
    if (!url) return { error: null }
    const { error } = await seguro(() => borrarArchivo(url))
    return { error }
}

// =====================================================
// PRODUCTOS HELPERS
// =====================================================

/**
 * Obtener todos los productos activos (para vista pública)
 */
export const getActiveProducts = async () =>
    seguro(async () => (await request('/api/productos')).data)

/**
 * Obtener todos los productos (para admin)
 */
export const getAllProducts = async () =>
    seguro(async () => (await request('/api/productos?todos=1')).data)

/**
 * Crear producto
 */
export const createProduct = async (product) =>
    seguro(async () => (await request('/api/productos', {
        method: 'POST',
        body: JSON.stringify(product),
    })).data)

/**
 * Actualizar producto
 */
export const updateProduct = async (id, updates) =>
    seguro(async () => (await request(`/api/productos/${id}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
    })).data)

/**
 * Eliminar producto (el trigger de MySQL lo encola en facebook_delete_queue)
 */
export const deleteProduct = async (id) => {
    const { error } = await seguro(() => request(`/api/productos/${id}`, { method: 'DELETE' }))
    return { error }
}

// =====================================================
// CATEGORÍAS HELPERS
// =====================================================

/**
 * Obtener todas las categorías activas
 */
export const getActiveCategories = async () =>
    seguro(async () => (await request('/api/categorias')).data)

/**
 * Obtener todas las categorías (para admin)
 */
export const getAllCategories = async () =>
    seguro(async () => (await request('/api/categorias?todas=1')).data)

// =====================================================
// SETTINGS HELPERS
// =====================================================

// Varios componentes piden una clave suelta (Hero, StoreInfo, y cada
// ProductCard del catálogo). En vez de una petición por clave se traen
// todas una sola vez y se sirven desde aquí.
let cacheSettings = null

const cargarSettings = () => {
    if (!cacheSettings) {
        cacheSettings = request('/api/settings')
            .then(({ data }) => new Map(data.map((s) => [s.key, s])))
            .catch((error) => {
                cacheSettings = null   // que el siguiente intento reintente
                throw error
            })
    }
    return cacheSettings
}

/** Invalida la caché tras guardar cambios. */
const invalidarSettings = () => { cacheSettings = null }

/**
 * Obtener configuración por clave
 */
export const getSetting = async (key) =>
    seguro(async () => (await cargarSettings()).get(key) ?? null)

/**
 * Obtener todas las configuraciones
 */
export const getAllSettings = async () =>
    seguro(async () => [...(await cargarSettings()).values()])

/**
 * Actualizar configuración
 */
export const updateSetting = async (key, value) => {
    const resultado = await seguro(async () => (await request(`/api/settings/${encodeURIComponent(key)}`, {
        method: 'PUT',
        body: JSON.stringify({ value }),
    })).data)

    invalidarSettings()
    return resultado
}

/**
 * Crear o actualizar configuración
 */
export const upsertSetting = async (key, value, tipo = 'text', descripcion = '') => {
    const resultado = await seguro(async () => (await request(`/api/settings/${encodeURIComponent(key)}`, {
        method: 'PUT',
        body: JSON.stringify({ value, tipo, descripcion }),
    })).data)

    invalidarSettings()
    return resultado
}

// =====================================================
// FACEBOOK CAPI
// =====================================================

/**
 * Envía un evento a la API de Conversiones de Facebook a través del backend
 * (el token de acceso nunca llega al navegador).
 */
export const sendCapiEvent = async (payload) =>
    request('/api/capi', { method: 'POST', body: JSON.stringify(payload) })
