import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import api, { setCsrfToken, setUnauthorizedHandler } from '../services/api-client'

export type AuthState = 'loading' | 'anonymous' | 'authenticated'

interface AuthContextValue {
  state: AuthState
  devOpen: boolean
  login: (key: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue>({
  state: 'loading',
  devOpen: false,
  login: async () => {},
  logout: async () => {},
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>('loading')
  const [devOpen, setDevOpen] = useState(false)

  const probe = useCallback(async () => {
    try {
      const r = await api.get('/auth/me')
      if (r.data?.csrf_token) setCsrfToken(r.data.csrf_token)
      setDevOpen(!!r.data?.dev_open)
      setState(r.data?.authenticated ? 'authenticated' : 'anonymous')
    } catch {
      setCsrfToken(null)
      setState('anonymous')
    }
  }, [])

  useEffect(() => {
    void probe()
  }, [probe])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setCsrfToken(null)
      setState('anonymous')
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  const login = useCallback(async (key: string) => {
    const r = await api.post('/auth/login', { api_key: key })
    if (r.data?.csrf_token) setCsrfToken(r.data.csrf_token)
    setDevOpen(!!r.data?.dev_open)
    setState('authenticated')
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } catch {
      // Clear local auth state regardless; the cookie is best-effort.
    }
    setCsrfToken(null)
    setState('anonymous')
  }, [])

  return (
    <AuthContext.Provider value={{ state, devOpen, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext)
}
