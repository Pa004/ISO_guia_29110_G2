import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { calcularResumen, type AnswerValue } from '@iso/shared'
import {
  actualizarResultado,
  listarEvaluaciones,
  obtenerNorma,
  obtenerRespuestas,
} from './db/repository.js'
import { construirReporte, generarPdf, generarXlsx } from './services/reportes.js'

const evaluaciones = listarEvaluaciones()
const evaluacion = evaluaciones.find((item) => item.organizacionId === 1)
if (!evaluacion) throw new Error('No hay evaluaciones de ejemplo')

const norma = obtenerNorma(evaluacion.normaId)
if (!norma) throw new Error('Norma no encontrada')

const items = norma.apartados.flatMap((apartado) => apartado.items)
const respuestas = new Map(
  obtenerRespuestas(evaluacion.id).map((respuesta) => [respuesta.itemId, respuesta]),
)
const valores = items.map((item) => respuestas.get(item.id)?.valor ?? (null as AnswerValue | null))
const resumen = calcularResumen(valores)
actualizarResultado(evaluacion.id, resumen.porcentaje, resumen.estado)

const destino = resolve('reporte_evaluacion')
mkdirSync(destino, { recursive: true })
const reporte = construirReporte(evaluacion.id, resumen)
writeFileSync(resolve(destino, 'reporte_evaluacion_microtec.pdf'), generarPdf(reporte))
writeFileSync(resolve(destino, 'reporte_evaluacion_microtec.xlsx'), await generarXlsx(reporte))
console.log(`Reporte de ejemplo exportado: ${resumen.porcentaje}% · ${resumen.estado}`)
