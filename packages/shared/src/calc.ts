import type { AnswerValue, ApplicationStatus } from './constants.js'
import type { Brecha, ResumenCalculo } from './types.js'

const roundToOneDecimal = (value: number): number => Math.round((value + Number.EPSILON) * 10) / 10

export function resolveStatus(
  percentage: number,
  evaluated: number,
  applicable: number,
  total = applicable,
): ApplicationStatus {
  if (applicable === 0) return total === 0 ? 'no-iniciado' : 'no-aplicable'
  if (evaluated === 0) return 'no-iniciado'
  if (percentage >= 100) return 'conforme'
  if (percentage >= 80) return 'casi-conforme'
  if (percentage >= 40) return 'en-progreso'
  return 'en-inicio'
}

export function calcularResumen(values: Array<AnswerValue | null>): ResumenCalculo {
  const total = values.length
  const cumplidos = values.filter((value) => value === 'C').length
  const parciales = values.filter((value) => value === 'P').length
  const noCumplen = values.filter((value) => value === 'NC').length
  const noAplica = values.filter((value) => value === 'NA').length
  const evaluados = cumplidos + parciales + noCumplen
  const applicable = total - noAplica

  if (evaluados === 0 || applicable === 0) {
    return {
      total,
      evaluados,
      cumplidos,
      parciales,
      noCumplen,
      noAplica,
      porcentaje: 0,
      estado: resolveStatus(0, evaluados, applicable, total),
    }
  }

  const raw = ((cumplidos + 0.5 * parciales) / applicable) * 100
  return {
    total,
    evaluados,
    cumplidos,
    parciales,
    noCumplen,
    noAplica,
    porcentaje: roundToOneDecimal(raw),
    estado: resolveStatus(raw, evaluados, applicable, total),
  }
}

interface ItemParaBrecha {
  id: number
  codigo: string
  enunciado: string
  valor: AnswerValue
  observacion: string
}

const ACCIONES: Record<'NC' | 'P', string> = {
  NC: 'Planificar la implementación del ítem y asignar responsable.',
  P: 'Cerrar los ajustes pendientes y adjuntar la evidencia faltante.',
}

export function obtenerBrechas(items: ItemParaBrecha[]): Brecha[] {
  return items
    .filter((item) => item.valor === 'NC' || item.valor === 'P')
    .map((item) => ({
      itemId: item.id,
      codigo: item.codigo,
      enunciado: item.enunciado,
      valor: item.valor,
      observacion: item.observacion,
      accionMejora: ACCIONES[item.valor as 'NC' | 'P'],
    }))
}
