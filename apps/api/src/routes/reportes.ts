import type { FastifyInstance } from 'fastify'
import { recalcular } from '../services/evaluacion.js'
import { construirReporte, generarPdf, generarXlsx } from '../services/reportes.js'
import { HttpError, requireUser } from '../plugins/auth.js'

export async function reporteRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: { id: string } }>('/api/reportes/:id/pdf', async (request, reply) => {
    requireUser(request)
    const id = Number(request.params.id)
    const reporte = construirReporte(id, recalcular(id))
    const buffer = generarPdf(reporte)
    return reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="reporte-${id}.pdf"`)
      .send(buffer)
  })

  app.get<{ Params: { id: string } }>('/api/reportes/:id/xlsx', async (request, reply) => {
    requireUser(request)
    const id = Number(request.params.id)
    const reporte = construirReporte(id, recalcular(id))
    const buffer = await generarXlsx(reporte)
    return reply
      .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename="reporte-${id}.xlsx"`)
      .send(buffer)
  })

  app.get<{ Params: { id: string } }>('/api/reportes/:id/datos', async (request) => {
    requireUser(request)
    const id = Number(request.params.id)
    if (!Number.isFinite(id)) throw new HttpError(400, 'Identificador inválido')
    return construirReporte(id, recalcular(id))
  })
}
