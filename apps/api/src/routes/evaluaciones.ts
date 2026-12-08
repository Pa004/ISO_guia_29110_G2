import type { FastifyInstance } from 'fastify'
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
  tablero,
} from '../services/evaluacion.js'
import { evaluacionSchema, organizacionSchema, respuestasBatchSchema } from '@iso/shared'

export async function evaluacionRoutes(app: FastifyInstance): Promise<void> {
  const writeAccess = { preHandler: requireRole('administrador', 'evaluador') }

  app.get('/api/organizaciones', async () => listarOrganizaciones())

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

  app.get('/api/evaluaciones', async (request) => {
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

  app.get<{ Params: { id: string } }>('/api/evaluaciones/:id', async (request) => {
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
      const input = respuestasBatchSchema.parse(request.body)
      return guardarYRecalcular(id, input.respuestas)
    },
  )

  app.post<{ Params: { id: string } }>(
    '/api/evaluaciones/:id/finalizar',
    writeAccess,
    async (request) => finalizar(Number(request.params.id)),
  )

  app.get('/api/tablero', async (request) => {
    const query = request.query as { organizacionId?: string }
    return tablero(query.organizacionId ? Number(query.organizacionId) : undefined)
  })
}
