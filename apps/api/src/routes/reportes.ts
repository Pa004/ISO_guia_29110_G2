// Exportación de resultados (M6) en PDF, XLSX y JSON. Requiere sesión; el consultor también exporta.
import type { FastifyInstance } from 'fastify'
import { recalcular } from '../services/evaluacion.js'
import { construirReporte, generarPdf, generarXlsx } from '../services/reportes.js'
import { HttpError, requireUser } from '../plugins/auth.js'
import { obtenerEvaluacion } from '../db/repository.js'

// Datos del reporte de una evaluación existente; si no existe responde 404 en lugar de 500.
function reporteDe(id: number) {
  if (!Number.isInteger(id) || !obtenerEvaluacion(id))
    throw new HttpError(404, 'Evaluación no encontrada')
  return construirReporte(id, recalcular(id))
}

export async function reporteRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: { id: string } }>('/api/reportes/:id/pdf', async (request, reply) => {
    requireUser(request)
    const id = Number(request.params.id)
    const reporte = reporteDe(id)
    const buffer = generarPdf(reporte)
    return reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="reporte-${id}.pdf"`)
      .send(buffer)
  })

  app.get<{ Params: { id: string } }>('/api/reportes/:id/xlsx', async (request, reply) => {
    requireUser(request)
    const id = Number(request.params.id)
    const reporte = reporteDe(id)
    const buffer = await generarXlsx(reporte)
    return reply
      .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename="reporte-${id}.xlsx"`)
      .send(buffer)
  })

  app.get<{ Params: { id: string } }>('/api/reportes/:id/datos', async (request) => {
    requireUser(request)
    const id = Number(request.params.id)
    return reporteDe(id)
  })
}
