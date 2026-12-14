// Inicio y cierre de sesión. La sesión guarda solo el id, el nombre y el rol del usuario.
import type { FastifyInstance } from 'fastify'
import { loginSchema } from '@iso/shared'
import { obtenerUsuarioPorCorreo } from '../db/repository.js'
import { clearSessionUser, HttpError, setSessionUser } from '../plugins/auth.js'
import { verifyPassword } from '../services/auth.js'

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/auth/login', async (request) => {
    const { correo, contrasena } = loginSchema.parse(request.body)
    const usuario = obtenerUsuarioPorCorreo(correo)
    if (!usuario || !verifyPassword(contrasena, usuario.passwordHash, usuario.salt)) {
      throw new HttpError(401, 'Credenciales incorrectas')
    }
    setSessionUser(request, {
      id: usuario.id,
      nombre: usuario.nombre,
      rol: usuario.rol as 'administrador' | 'evaluador' | 'consultor',
    })
    return { id: usuario.id, nombre: usuario.nombre, correo: usuario.correo, rol: usuario.rol }
  })

  app.post('/api/auth/logout', async (request) => {
    clearSessionUser(request)
    return { ok: true }
  })

  app.get('/api/auth/me', async (request) => {
    const sesion = request.session as unknown as { usuario?: unknown }
    if (!sesion.usuario) throw new HttpError(401, 'Sin sesión activa')
    return sesion.usuario
  })
}
