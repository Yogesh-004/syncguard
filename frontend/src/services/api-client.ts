import axios from 'axios'

const baseURL = (import.meta as any).env?.VITE_API_URL || '/api'

// Credentialed client: the browser session rides in the HttpOnly cookie
// (never in JS storage). The CSRF token is kept in memory only and sent
// as a header on mutating cookie-authenticated requests.
const api = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
})

let csrfToken: string | null = null

export function setCsrfToken(token: string | null) {
  csrfToken = token
}

export function getCsrfToken(): string | null {
  return csrfToken
}

const MUTATING = new Set(['post', 'put', 'patch', 'delete'])

api.interceptors.request.use((cfg) => {
  const method = (cfg.method || 'get').toLowerCase()
  if (csrfToken && MUTATING.has(method)) {
    ;(cfg.headers as any)['X-CSRF-Token'] = csrfToken
  }
  return cfg
})

let onUnauthorized: (() => void) | null = null

export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn
}

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const url: string = err?.config?.url || ''
    if (
      err?.response?.status === 401 &&
      !url.includes('/auth/login') &&
      !url.includes('/auth/me')
    ) {
      csrfToken = null
      onUnauthorized?.()
    }
    return Promise.reject(err)
  },
)

export default api
