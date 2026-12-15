// Acciones correctivas (RF-12): el consultor asigna brechas y pide reevaluar; el evaluador cierra.
import type { FastifyRequest } from 'fastify'
import {
  accionNuevaSchema,
  reevaluacionSchema,
  seguimientoSchema,
  solicitudSchema,
} from '@iso/shared'
import { HttpError, requireRole, requireUser } from '../plugins/auth.js'
import {
  listarAcciones,
  listarOrganizaciones,
  listarTrabajadores,
  obtenerEvaluacion,
} from '../db/repository.js'
import {
  agregarSeguimiento,
  crearAccion,
  reevaluarAccion,
  solicitarReevaluacion,
} from '../services/acciones.js'

function parseId(valor: string, entidad: string): number {
  const id = Number(valor)
  if (!Number.isSafeInteger(id) || id < 1)
    throw new HttpError(400, `Identificador de ${entidad} inválido`)
  return id
}

export async function accionesRoutes(app: import('fastify').FastifyInstance): Promise<void> {
  const soloConsultor = { preHandler: requireRole('consultor') }
  const soloEvaluador = { preHandler: requireRole('evaluador') }
  const conSesion = {
    preHandler: async (request: FastifyRequest) => {
      requireUser(request)
    },
  }

  app.get<{ Params: { id: string } }>(
    '/api/organizaciones/:id/trabajadores',
    conSesion,
    async (request) => {
      const id = parseId(request.params.id, 'organización')
      if (!listarOrganizaciones().some((organizacion) => organizacion.id === id))
        throw new HttpError(404, 'Organización no encontrada')
      return listarTrabajadores(id)
    },
  )

  app.get<{ Params: { id: string } }>(
    '/api/evaluaciones/:id/acciones',
    conSesion,
    async (request) => {
      const id = parseId(request.params.id, 'evaluación')
      if (!obtenerEvaluacion(id)) throw new HttpError(404, 'Evaluación no encontrada')
      return listarAcciones(id)
    },
  )

  app.post<{ Params: { id: string } }>(
    '/api/evaluaciones/:id/acciones',
    soloConsultor,
    async (request, reply) => {
      const id = parseId(request.params.id, 'evaluación')
      const input = accionNuevaSchema.parse(request.body)
      const accion = crearAccion(id, input, requireUser(request))
      return reply.code(201).send(accion)
    },
  )

  app.post<{ Params: { id: string } }>(
    '/api/acciones/:id/seguimiento',
    soloConsultor,
    async (request) => {
      const id = parseId(request.params.id, 'acción')
      const input = seguimientoSchema.parse(request.body)
      return agregarSeguimiento(id, input.comentario, input.atendida, requireUser(request))
    },
  )

  app.post<{ Params: { id: string } }>(
    '/api/acciones/:id/solicitar',
    soloConsultor,
    async (request) => {
      const id = parseId(request.params.id, 'acción')
      const input = solicitudSchema.parse(request.body)
      return solicitarReevaluacion(id, input.comentario, requireUser(request))
    },
  )

  app.post<{ Params: { id: string } }>(
    '/api/acciones/:id/reevaluar',
    soloEvaluador,
    async (request) => {
      const id = parseId(request.params.id, 'acción')
      const input = reevaluacionSchema.parse(request.body)
      return reevaluarAccion(id, input.valor, input.comentario, requireUser(request))
    },
  )
}
