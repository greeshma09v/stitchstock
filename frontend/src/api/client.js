const rawBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
export const API_BASE_URL = rawBaseUrl.replace(/\/+$/, '')

const TOKEN_KEY = 'stitchstock.token'
let unauthorizedHandler = null

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Storage unavailable (e.g. private mode); the session lasts until reload.
  }
}

/** Called when the API rejects the stored token, so the app can show the login screen. */
export function onUnauthorized(handler) {
  unauthorizedHandler = handler
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, params, signal } = options

  let url = `${API_BASE_URL}${path}`
  if (params) {
    const searchParams = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.append(key, String(value))
      }
    })
    const queryString = searchParams.toString()
    if (queryString) {
      url += `?${queryString}`
    }
  }

  const headers = {
    Accept: 'application/json',
  }
  const token = getToken()
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  let response
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch (err) {
    if (err.name === 'AbortError') {
      throw err
    }
    throw new ApiError(
      'Unable to reach the StitchStock backend server. Verify the API server is running.',
      0,
    )
  }

  const contentType = response.headers.get('content-type') || ''
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : null

  if (response.status === 401 && token && unauthorizedHandler) {
    unauthorizedHandler()
  }

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`
    if (data && typeof data.detail === 'string') {
      message = data.detail
    } else if (data && Array.isArray(data.detail)) {
      message = data.detail
        .map((item) => {
          const loc = Array.isArray(item.loc) ? item.loc.slice(1).join('.') : ''
          return loc ? `${loc}: ${item.msg}` : item.msg
        })
        .join('; ')
    }
    throw new ApiError(message, response.status, data)
  }

  return data
}
