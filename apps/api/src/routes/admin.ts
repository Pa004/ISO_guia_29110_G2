import type { FastifyInstance } from 'fastify'
import {
  apartadoAdminSchema,
  familiaAdminSchema,
  itemAdminSchema,
  normaAdminSchema,
  usuarioSchema,
} from '@iso/shared'
import {
  crearFamilia,
  crearUsuario,
  eliminarApartado,
  eliminarItem,
  eliminarNorma,
  eliminarUsuario,
  guardarApartado,
  guardarItem,
  guardarNorma,
  impactoNorma,
  listarUsuarios,
} from '../db/repository.js'
import { HttpError, requireRole, requireUser } from '../plugins/auth.js'
import { hashPassword } from '../services/auth.js'

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  const soloAdmin = { preHandler: requireRole('administrador') }

  app.get('/api/admin/usuarios', soloAdmin, async () => listarUsuarios())

  app.post('/api/admin/usuarios', soloAdmin, async (request, reply) => {
    const input = usuarioSchema.parse(request.body)
    const hashed = hashPassword(input.contrasena)
    const usuario = crearUsuario({
      nombre: input.nombre,
      correo: input.correo,
      rol: input.rol,
      ...hashed,
    })
    return reply.code(201).send(usuario)
  })

  app.delete<{ Params: { id: string } }>('/api/admin/usuarios/:id', soloAdmin, async (request) => {
    const id = Number(request.params.id)
    if (requireUser(request).id === id)
      throw new HttpError(409, 'No puedes eliminar tu propio usuario activo')
    if (!eliminarUsuario(id)) throw new HttpError(404, 'Usuario no encontrado')
    return { ok: true }
  })

  app.post('/api/admin/familias', soloAdmin, async (request, reply) => {
    return reply.code(201).send(crearFamilia(familiaAdminSchema.parse(request.body)))
  })

  app.post('/api/admin/normas', soloAdmin, async (request, reply) => {
    const input = normaAdminSchema.parse(request.body)
    const id = guardarNorma(input.codigo, input.familiaId, [
      input.titulo,
      input.tituloResumido,
      input.edicion,
      input.anio,
      input.tipo,
      input.grupo,
      input.audiencia,
      input.proposito,
      input.introduccion,
      JSON.stringify(input.fuentes),
      JSON.stringify(input.contenidoPrincipal),
      JSON.stringify(input.perfilesRelacionados),
      JSON.stringify(input.normasVinculadas),
      input.enlaceOficial,
      input.acceso,
      input.orden,
    ])
    return reply.code(201).send({ id })
  })

  app.get<{ Params: { id: string } }>(
    '/api/admin/normas/:id/impacto',
    soloAdmin,
    async (request) => {
      const impacto = impactoNorma(Number(request.params.id))
      if (!impacto) throw new HttpError(404, 'Norma no encontrada')
      return impacto
    },
  )

  app.delete<{ Params: { id: string }; Querystring: { confirmar?: string } }>(
    '/api/admin/normas/:id',
    soloAdmin,
    async (request) => {
      const id = Number(request.params.id)
      const impacto = impactoNorma(id)
      if (!impacto) throw new HttpError(404, 'Norma no encontrada')
      // El borrado arrastra evaluaciones por ON DELETE CASCADE: exige confirmación explícita.
      if (impacto.evaluaciones > 0 && request.query.confirmar !== 'true')
        throw new HttpError(
          409,
          `La norma tiene ${impacto.evaluaciones} evaluaciones asociadas; confirma el borrado`,
        )
      eliminarNorma(id)
      return { ok: true }
    },
  )

  app.post('/api/admin/apartados', soloAdmin, async (request, reply) => {
    const id = guardarApartado(apartadoAdminSchema.parse(request.body))
    return reply.code(201).send({ id })
  })

  app.delete<{ Params: { id: string } }>('/api/admin/apartados/:id', soloAdmin, async (request) => {
    if (!eliminarApartado(Number(request.params.id)))
      throw new HttpError(404, 'Apartado no encontrado')
    return { ok: true }
  })

  app.post('/api/admin/items', soloAdmin, async (request, reply) => {
    const id = guardarItem(itemAdminSchema.parse(request.body))
    return reply.code(201).send({ id })
  })

  app.delete<{ Params: { id: string } }>('/api/admin/items/:id', soloAdmin, async (request) => {
    if (!eliminarItem(Number(request.params.id))) throw new HttpError(404, 'Ítem no encontrado')
    return { ok: true }
  })
}
