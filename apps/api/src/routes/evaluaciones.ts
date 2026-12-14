// Organizaciones, evaluaciones, respuestas y tablero (M4, M5). Leer exige sesión; registrar o
// responder exige el rol administrador o evaluador.
import type { FastifyInstance, FastifyRequest } from 'fastify'
import {
  actualizarOrganizacion,
  crearEvaluacion,
  crearOrganizacion,
  obtenerEvidencias,
  listarEvaluaciones,
  listarOrganizaciones,
  obtenerEvaluacion,
  obtenerHistorial,
  obtenerNorma,
  obtenerRespuestas,
} from '../db/repository.js'
import { HttpError, requireRole, requireUser } from '../plugins/auth.js'
import {
  brechasDeEvaluacion,
  finalizar,
  guardarYRecalcular,
  recalcular,
  resumenOrganizacion,
  tablero,
} from '../services/evaluacion.js'
import { proponerRespuestas } from '../services/asistente.js'
import {
  evaluacionSchema,
  organizacionSchema,
  respuestasBatchSchema,
  solicitudPropuestasSchema,
} from '@iso/shared'

export async function evaluacionRoutes(app: FastifyInstance): Promise<void> {
  const writeAccess = { preHandler: requireRole('administrador', 'evaluador') }
  // Las evaluaciones son datos de cada organización: leerlas exige iniciar sesión (RNF-03).
  const conSesion = {
    preHandler: async (request: FastifyRequest) => {
      requireUser(request)
    },
  }

  app.get('/api/organizaciones', conSesion, async () => listarOrganizaciones())

  app.post('/api/organizaciones', writeAccess, async (request, reply) => {
    const organizacion = crearOrganizacion(organizacionSchema.parse(request.body))
    return reply.code(201).send(organizacion)
  })

  app.put<{ Params: { id: string } }>('/api/organizaciones/:id', writeAccess, async (request) => {
    const id = Number(request.params.id)
    if (!Number.isSafeInteger(id) || id < 1)
      throw new HttpError(400, 'Identificador de organización inválido')
    const organizacion = actualizarOrganizacion(id, organizacionSchema.parse(request.body))
    if (!organizacion) throw new HttpError(404, 'Organización no encontrada')
    return organizacion
  })

  app.get('/api/evaluaciones', conSesion, async (request) => {
    const query = request.query as { organizacionId?: string; normaId?: string }
    return listarEvaluaciones({
      organizacionId: query.organizacionId ? Number(query.organizacionId) : undefined,
      normaId: query.normaId ? Number(query.normaId) : undefined,
    })
  })

  app.post('/api/evaluaciones', writeAccess, async (request, reply) => {
    const input = evaluacionSchema.parse(request.body)
    const user = requireUser(request)
    const id = crearEvaluacion({
      ...input,
      fecha: new Date().toISOString().slice(0, 10),
      evaluador: input.evaluador || user.nombre,
    })
    return reply.code(201).send({ id, ...obtenerEvaluacion(id) })
  })

  app.get<{ Params: { id: string } }>('/api/evaluaciones/:id', conSesion, async (request) => {
    const id = Number(request.params.id)
    const evaluacion = obtenerEvaluacion(id)
    if (!evaluacion) throw new HttpError(404, 'Evaluación no encontrada')
    const respuestas = obtenerRespuestas(id)
    return {
      evaluacion,
      norma: obtenerNorma(evaluacion.normaId),
      resumen: recalcular(id),
      respuestas,
      evidencias: obtenerEvidencias(respuestas.map((respuesta) => respuesta.id)),
      historial: obtenerHistorial(id),
      brechas: brechasDeEvaluacion(id),
    }
  })

  app.put<{ Params: { id: string } }>(
    '/api/evaluaciones/:id/respuestas',
    writeAccess,
    async (request) => {
      const id = Number(request.params.id)
      if (!obtenerEvaluacion(id)) throw new HttpError(404, 'Evaluación no encontrada')
      const input = respuestasBatchSchema.parse(request.body)
      return guardarYRecalcular(id, input.respuestas, requireUser(request).nombre)
    },
  )

  // Asistente: propone respuestas con su justificación a partir del borrador en pantalla.
  app.post<{ Params: { id: string } }>(
    '/api/evaluaciones/:id/propuestas',
    writeAccess,
    async (request) => {
      const id = Number(request.params.id)
      const input = solicitudPropuestasSchema.parse(request.body)
      return { propuestas: proponerRespuestas(id, input.items) }
    },
  )

  app.post<{ Params: { id: string } }>(
    '/api/evaluaciones/:id/finalizar',
    writeAccess,
    async (request) => {
      const id = Number(request.params.id)
      if (!obtenerEvaluacion(id)) throw new HttpError(404, 'Evaluación no encontrada')
      return finalizar(id)
    },
  )

  app.get('/api/tablero/resumen', conSesion, async (request) => {
    const organizacionId = Number((request.query as { organizacionId?: string }).organizacionId)
    if (!Number.isInteger(organizacionId) || organizacionId <= 0)
      throw new HttpError(400, 'Indica la organización')
    return resumenOrganizacion(organizacionId)
  })

  app.get('/api/tablero', conSesion, async (request) => {
    const query = request.query as { organizacionId?: string }
    return tablero(query.organizacionId ? Number(query.organizacionId) : undefined)
  })
}
