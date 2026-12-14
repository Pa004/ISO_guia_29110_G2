// Sesión y roles: requireUser exige sesión (401) y requireRole además un rol permitido (403).
import type { FastifyRequest } from 'fastify'
import type { Role } from '@iso/shared'

// Error con código HTTP que el manejador global de server.ts convierte en respuesta JSON.
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

interface SessionUser {
  id: number
  nombre: string
  rol: Role
}

type SessionWithUser = { usuario?: SessionUser }

export function currentUser(request: FastifyRequest): SessionUser | undefined {
  return (request.session as unknown as SessionWithUser).usuario
}

export function requireUser(request: FastifyRequest): SessionUser {
  const user = currentUser(request)
  if (!user) throw new HttpError(401, 'Inicia sesión para continuar')
  return user
}

export function requireRole(...roles: Role[]) {
  return async (request: FastifyRequest): Promise<void> => {
    const user = requireUser(request)
    if (!roles.includes(user.rol)) throw new HttpError(403, 'No tienes permiso para esta acción')
  }
}

export function setSessionUser(request: FastifyRequest, user: SessionUser): void {
  ;(request.session as unknown as SessionWithUser).usuario = user
}

export function clearSessionUser(request: FastifyRequest): void {
  delete (request.session as unknown as SessionWithUser).usuario
}
