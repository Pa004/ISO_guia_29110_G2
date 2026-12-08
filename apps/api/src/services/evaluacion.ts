import {
  calcularResumen,
  obtenerBrechas,
  type AnswerValue,
  type Brecha,
  type EvidenciaNueva,
  type ResumenCalculo,
} from '@iso/shared'
import {
  actualizarResultado,
  obtenerEvaluacion,
  obtenerNorma,
  obtenerRespuestas,
  guardarRespuestas,
  listarEvaluaciones,
  listarNormas,
  registrarHistorial,
} from '../db/repository.js'

type RespuestaGuardar = {
  itemId: number
  valor: AnswerValue
  observacion: string
  responsable: string
  fecha?: string
  evidencias: EvidenciaNueva[]
  evidenciasEliminadas?: number[]
}

export function recalcular(evaluacionId: number): ResumenCalculo {
  const evaluacion = obtenerEvaluacion(evaluacionId)
  if (!evaluacion) throw new Error('Evaluación no encontrada')
  const norma = obtenerNorma(evaluacion.normaId)
  if (!norma) throw new Error('Norma no encontrada')

  const items = norma.apartados.flatMap((apartado) => apartado.items)
  const respuestas = new Map(
    obtenerRespuestas(evaluacionId).map((respuesta) => [respuesta.itemId, respuesta]),
  )
  const values = items.map((item) => respuestas.get(item.id)?.valor ?? null)
  return calcularResumen(values)
}

export function guardarYRecalcular(
  evaluacionId: number,
  respuestas: RespuestaGuardar[],
): ResumenCalculo {
  const evaluacion = obtenerEvaluacion(evaluacionId)
  if (!evaluacion) throw new Error('Evaluación no encontrada')
  const norma = obtenerNorma(evaluacion.normaId)
  if (!norma) throw new Error('Norma no encontrada')
  const validIds = new Set(
    norma.apartados.flatMap((apartado) => apartado.items.map((item) => item.id)),
  )

  if (respuestas.some((respuesta) => !validIds.has(respuesta.itemId))) {
    throw new Error('Algún ítem no pertenece a la norma evaluada')
  }

  const fecha = new Date().toISOString().slice(0, 10)
  guardarRespuestas(
    evaluacionId,
    respuestas.map((respuesta) => ({
      ...respuesta,
      fecha: respuesta.fecha ?? fecha,
      observacion: respuesta.observacion ?? '',
      responsable: respuesta.responsable ?? '',
      evidencias: respuesta.evidencias ?? [],
      evidenciasEliminadas: respuesta.evidenciasEliminadas ?? [],
    })),
  )

  const resumen = recalcular(evaluacionId)
  actualizarResultado(evaluacionId, resumen.porcentaje, resumen.estado)
  return resumen
}

export function finalizar(evaluacionId: number): ResumenCalculo {
  const resumen = recalcular(evaluacionId)
  const evaluacion = obtenerEvaluacion(evaluacionId)
  if (!evaluacion) throw new Error('Evaluación no encontrada')
  actualizarResultado(evaluacionId, resumen.porcentaje, resumen.estado)
  registrarHistorial(
    evaluacionId,
    new Date().toISOString(),
    resumen.porcentaje,
    resumen.estado,
    JSON.stringify(resumen),
  )
  return resumen
}

export function brechasDeEvaluacion(evaluacionId: number): Brecha[] {
  const evaluacion = obtenerEvaluacion(evaluacionId)
  if (!evaluacion) return []
  const norma = obtenerNorma(evaluacion.normaId)
  if (!norma) return []
  const respuestas = new Map(
    obtenerRespuestas(evaluacionId).map((respuesta) => [respuesta.itemId, respuesta]),
  )
  const items = norma.apartados.flatMap((apartado) => apartado.items)
  return obtenerBrechas(
    items.flatMap((item) => {
      const respuesta = respuestas.get(item.id)
      if (!respuesta || (respuesta.valor !== 'NC' && respuesta.valor !== 'P')) return []
      return [
        {
          id: item.id,
          codigo: item.codigo,
          enunciado: item.enunciado,
          valor: respuesta.valor,
          observacion: respuesta.observacion,
        },
      ]
    }),
  )
}

export interface FilaTablero {
  normaId: number
  codigo: string
  tituloResumido: string
  grupo: string
  evaluacionId: number | null
  porcentaje: number
  estado: ResumenCalculo['estado']
  brechas: number
  items: number
}

export function tablero(organizacionId?: number): FilaTablero[] {
  const evaluaciones = listarEvaluaciones(organizacionId ? { organizacionId } : {})
  const porNorma = new Map<number, (typeof evaluaciones)[number]>()
  for (const evaluacion of evaluaciones) {
    const actual = porNorma.get(evaluacion.normaId)
    if (!actual || evaluacion.id > actual.id) porNorma.set(evaluacion.normaId, evaluacion)
  }
  return listarNormas().map((norma) => {
    const evaluacion = porNorma.get(norma.id)
    const resumen = evaluacion ? recalcular(evaluacion.id) : calcularResumen([])
    return {
      normaId: norma.id,
      codigo: norma.codigo,
      tituloResumido: norma.tituloResumido,
      grupo: norma.grupo,
      evaluacionId: evaluacion?.id ?? null,
      porcentaje: resumen.porcentaje,
      estado: resumen.estado,
      brechas: evaluacion ? brechasDeEvaluacion(evaluacion.id).length : 0,
      items: norma.apartados.reduce((total, apartado) => total + apartado.items.length, 0),
    }
  })
}
