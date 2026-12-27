const TOKEN_STORAGE_KEY = 'madeasi_auth_token'

let unauthorizedHandler = null

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler
}

export function getApiBaseUrl() {
  // Use the existing Vite/Nginx `/api` proxy by default. A relative URL keeps the
  // browser on its rendered origin and avoids CORS failures when the app is opened
  // through 127.0.0.1 instead of localhost.
  const configured = import.meta.env?.VITE_API_BASE_URL || '/api'
  return configured.replace(/\/$/, '')
}

export function getStoredToken() {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function storeToken(token) {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token)
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY)
      sessionStorage.removeItem('doctorSite')
      sessionStorage.removeItem('madeasi_followup_target')
      sessionStorage.removeItem('madeasi_family_member_id')
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function clearStoredToken() {
  storeToken(null)
}

export function isJwtExpired(token) {
  if (!token || typeof token !== 'string') {
    return true
  }
  const parts = token.split('.')
  if (parts.length !== 3) {
    return true
  }
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(base64))
    if (typeof payload.exp !== 'number') {
      return false
    }
    return payload.exp * 1000 <= Date.now()
  } catch {
    return true
  }
}

export class ApiError extends Error {
  constructor(message, status, validationErrors = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.validationErrors = validationErrors
  }
}

export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, token = getStoredToken(), skipAuth = false } = options
  // A dashboard may finish an earlier read just as its owner signs out.
  if (import.meta.env?.VITE_ACCOUNTS === 'true' && !skipAuth && !token) {
    throw new ApiError('Sign in to continue.', 401)
  }
  const headers = {
    Accept: options.download ? '*/*' : 'application/json',
  }

  const multipart = typeof FormData !== 'undefined' && body instanceof FormData
  if (body !== undefined && !multipart) {
    headers['Content-Type'] = 'application/json'
  }
  if (!skipAuth && token) {
    const site=typeof sessionStorage!=='undefined' && sessionStorage.getItem('doctorSite')
    if(site)headers['X-Doctor-Site']=site
    headers.Authorization = `Bearer ${token}`
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const response = await fetch(`${getApiBaseUrl()}${normalizedPath}`, {
    method,
    headers,
    signal: options.signal,
    body: multipart ? body : body !== undefined ? JSON.stringify(body) : undefined,
  })

  const contentType = response.headers.get('content-type') || ''
  const isJson = contentType.includes('application/json')
  const payload = isJson ? await response.json().catch(() => null) : null

  if (!response.ok) {
    if (response.status === 401 && !skipAuth && token === getStoredToken() && typeof unauthorizedHandler === 'function') {
      unauthorizedHandler()
    }
    const message = payload?.message || `Request failed with status ${response.status}`
    throw new ApiError(message, response.status, payload?.validationErrors || null)
  }

  return options.download ? response.blob() : payload
}
