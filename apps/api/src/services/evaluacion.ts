// Lógica de la evaluación: cálculo de cumplimiento, brechas, historial, tablero y RF-09.
import {
  calcularResumen,
  obtenerBrechas,
  type AnswerValue,
  type Brecha,
  type EvidenciaNueva,
  type OrigenRespuesta,
  type PropuestaIA,
  type ResumenCalculo,
  type ResumenOrganizacion,
  type ResumenProceso,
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
  origen?: OrigenRespuesta
  propuesta?: PropuestaIA | null
}

// Resumen con las respuestas guardadas; los ítems sin responder siguen contando en el total.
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

// Recálculo hipotético de la evaluación tras cambiar un solo ítem, sin escribir en la base.
export function recalcularConValor(
  evaluacionId: number,
  itemId: number,
  valor: AnswerValue,
): ResumenCalculo {
  const evaluacion = obtenerEvaluacion(evaluacionId)
  if (!evaluacion) throw new Error('Evaluación no encontrada')
  const norma = obtenerNorma(evaluacion.normaId)
  if (!norma) throw new Error('Norma no encontrada')
  const respuestas = new Map(
    obtenerRespuestas(evaluacionId).map((respuesta) => [respuesta.itemId, respuesta.valor]),
  )
  const valores = norma.apartados.flatMap((apartado) =>
    apartado.items.map((item) => (item.id === itemId ? valor : (respuestas.get(item.id) ?? null))),
  )
  return calcularResumen(valores)
}

// Guarda respuestas y evidencias, y deja actualizados el porcentaje y el estado de la evaluación.
export function guardarYRecalcular(
  evaluacionId: number,
  respuestas: RespuestaGuardar[],
  revisor = '',
): ResumenCalculo {
  const evaluacion = obtenerEvaluacion(evaluacionId)
  if (!evaluacion) throw new Error('Evaluación no encontrada')
  const norma = obtenerNorma(evaluacion.normaId)
  if (!norma) throw new Error('Norma no encontrada')
  const validIds = new Set(
    norma.apartados.flatMap((apartado) => apartado.items.map((item) => item.id)),
  )

  // Rechaza ítems de otra norma para no mezclar respuestas entre evaluaciones.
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
      origen: respuesta.origen ?? 'manual',
      propuesta: respuesta.propuesta ?? null,
      // Quien guarda una propuesta del asistente es quien la revisó y aprobó.
      revisadoPor: respuesta.propuesta ? revisor : '',
    })),
  )

  const resumen = recalcular(evaluacionId)
  actualizarResultado(evaluacionId, resumen.porcentaje, resumen.estado)
  return resumen
}

// Finalizar deja una foto en el historial para comparar el avance en el tiempo (RF-14).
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

// Brechas: ítems con No cumple o Cumple parcialmente, con su acción de mejora (RF-12).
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

// La evaluación más reciente de cada norma es la que representa su estado actual.
function evaluacionesVigentes(organizacionId?: number) {
  const evaluaciones = listarEvaluaciones(organizacionId ? { organizacionId } : {})
  const porNorma = new Map<number, (typeof evaluaciones)[number]>()
  for (const evaluacion of evaluaciones) {
    const actual = porNorma.get(evaluacion.normaId)
    if (!actual || evaluacion.id > actual.id) porNorma.set(evaluacion.normaId, evaluacion)
  }
  return porNorma
}

// Valores guardados de cada ítem de la norma evaluada, agrupados por apartado.
function valoresPorApartado(evaluacionId: number) {
  const evaluacion = obtenerEvaluacion(evaluacionId)
  if (!evaluacion) throw new Error('Evaluación no encontrada')
  const norma = obtenerNorma(evaluacion.normaId)
  if (!norma) throw new Error('Norma no encontrada')
  const respuestas = new Map(
    obtenerRespuestas(evaluacionId).map((respuesta) => [respuesta.itemId, respuesta.valor]),
  )
  return {
    norma,
    apartados: norma.apartados.map((apartado) => ({
      apartado,
      valores: apartado.items.map((item) => respuestas.get(item.id) ?? null),
    })),
  }
}

// Cumplimiento por proceso (apartado) con la misma fórmula que la norma completa.
export function resumenPorProceso(evaluacionId: number): ResumenProceso[] {
  const { norma, apartados } = valoresPorApartado(evaluacionId)
  return apartados.map(({ apartado, valores }) => ({
    normaId: norma.id,
    normaCodigo: norma.codigo,
    apartadoId: apartado.id,
    codigo: apartado.codigo,
    nombre: apartado.nombre,
    resumen: calcularResumen(valores),
  }))
}

// Cumplimiento de la organización: la fórmula de la guía sobre todos los ítems de las normas que
// ya empezó a evaluar. Las evaluaciones sin ninguna respuesta no cuentan para no bajar el promedio.
export function resumenOrganizacion(organizacionId: number): ResumenOrganizacion {
  const valores: Array<AnswerValue | null> = []
  const procesos: ResumenProceso[] = []
  let normasEvaluadas = 0
  for (const evaluacion of evaluacionesVigentes(organizacionId).values()) {
    const { apartados } = valoresPorApartado(evaluacion.id)
    const propios = apartados.flatMap((entrada) => entrada.valores)
    if (propios.every((valor) => valor === null)) continue
    normasEvaluadas += 1
    valores.push(...propios)
    procesos.push(...resumenPorProceso(evaluacion.id))
  }
  return {
    resumen: calcularResumen(valores),
    normasEvaluadas,
    normasTotales: listarNormas().length,
    procesos,
  }
}

// Una fila por norma con su evaluación más reciente; las no evaluadas salen como No iniciado.
export function tablero(organizacionId?: number): FilaTablero[] {
  const porNorma = evaluacionesVigentes(organizacionId)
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
