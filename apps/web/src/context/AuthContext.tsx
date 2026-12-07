import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Role } from '@iso/shared'
import { api } from '../lib/api'

interface SessionUser {
  id: number
  nombre: string
  correo?: string
  rol: Role
}

interface AuthValue {
  user: SessionUser | null
  loading: boolean
  login: (correo: string, contrasena: string) => Promise<void>
  logout: () => Promise<void>
  canWrite: boolean
  isAdmin: boolean
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api<SessionUser>('/api/auth/me')
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (correo: string, contrasena: string) => {
    const session = await api<SessionUser>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ correo, contrasena }),
    })
    setUser(session)
  }, [])

  const logout = useCallback(async () => {
    await api('/api/auth/logout', { method: 'POST' })
    setUser(null)
  }, [])

  const value = useMemo<AuthValue>(
    () => ({
      user,
      loading,
      login,
      logout,
      canWrite: user?.rol === 'administrador' || user?.rol === 'evaluador',
      isAdmin: user?.rol === 'administrador',
    }),
    [user, loading, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return value
}
