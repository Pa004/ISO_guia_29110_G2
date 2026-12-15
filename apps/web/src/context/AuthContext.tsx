// Sesión del usuario y permisos derivados del rol: canWrite (evaluar), isAdmin e isConsultor.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Role } from '@iso/shared'
import { ApiError, api } from '../lib/api'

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
  isConsultor: boolean
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [serviceUnavailable, setServiceUnavailable] = useState(false)
  const requestIdRef = useRef(0)

  const checkSession = useCallback(async () => {
    const requestId = ++requestIdRef.current
    setLoading(true)
    setServiceUnavailable(false)
    try {
      const session = await api<SessionUser>('/api/auth/me')
      if (requestId !== requestIdRef.current) return
      setUser(session)
    } catch (cause: unknown) {
      if (requestId !== requestIdRef.current) return
      if (cause instanceof ApiError && cause.status === 401) {
        setUser(null)
      } else {
        setServiceUnavailable(true)
      }
    } finally {
      if (requestId === requestIdRef.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void checkSession()
  }, [checkSession])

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
      isConsultor: user?.rol === 'consultor',
    }),
    [user, loading, login, logout],
  )

  return (
    <AuthContext.Provider value={value}>
      {serviceUnavailable ? (
        <main className="flex min-h-dvh items-center justify-center px-6 py-12">
          <section className="card w-full max-w-md space-y-4" role="alert">
            <p className="label-caps text-accent">Estado del servicio</p>
            <h1 className="text-3xl">Servicio no disponible</h1>
            <p className="text-sm text-ink-soft">
              No fue posible verificar tu sesión debido a un fallo de conexión o a que el servidor
              no está disponible en este momento.
            </p>
            <button type="button" className="button-primary" onClick={() => void checkSession()}>
              Reintentar
            </button>
          </section>
        </main>
      ) : (
        children
      )}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return value
}
