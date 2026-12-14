// Asistente de evaluación (sistema experto): reúne el texto de las evidencias de cada ítem y pide
// la propuesta al motor de reglas de @iso/shared. No guarda nada: el evaluador decide.
import { proponerRespuesta, type FuenteAnalisis, type PropuestaIA } from '@iso/shared'
import { obtenerEvaluacion, obtenerNorma } from '../db/repository.js'
import { HttpError } from '../plugins/auth.js'
import { leerEvidencia } from './extraccion.js'

type ItemBorrador = {
  itemId: number
  observacion: string
  evidencias: Array<{ tipo: 'archivo' | 'enlace'; ruta: string; descripcion: string }>
}

export function proponerRespuestas(evaluacionId: number, borrador: ItemBorrador[]): PropuestaIA[] {
  const evaluacion = obtenerEvaluacion(evaluacionId)
  if (!evaluacion) throw new HttpError(404, 'Evaluación no encontrada')
  const norma = obtenerNorma(evaluacion.normaId)
  if (!norma) throw new HttpError(404, 'Norma no encontrada')
  const items = new Map(
    norma.apartados.flatMap((apartado) => apartado.items).map((item) => [item.id, item]),
  )
  if (borrador.some((entrada) => !items.has(entrada.itemId)))
    throw new HttpError(400, 'Algún ítem no pertenece a la norma evaluada')

  // Un mismo archivo puede respaldar varios ítems: se lee una sola vez.
  const leidos = new Map<string, FuenteAnalisis>()
  const fecha = new Date().toISOString()
  return borrador.map((entrada) => {
    const fuentes = entrada.evidencias.map((evidencia) => {
      const clave = `${evidencia.tipo}|${evidencia.ruta}|${evidencia.descripcion}`
      if (!leidos.has(clave)) leidos.set(clave, leerEvidencia(evidencia))
      return leidos.get(clave)!
    })
    if (entrada.observacion.trim())
      fuentes.push({
        nombre: 'Observación del evaluador',
        tipo: 'observacion',
        texto: entrada.observacion,
        legible: true,
      })
    return proponerRespuesta(items.get(entrada.itemId)!, fuentes, fecha)
  })
}
