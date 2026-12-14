// Reportes (M6): un mismo objeto de datos alimenta el PDF (jsPDF) y la hoja de cálculo (ExcelJS).
import {
  STATUS_LABELS,
  ANSWER_LABELS,
  describirRoles,
  type Brecha,
  type ResumenCalculo,
} from '@iso/shared'
import ExcelJS from 'exceljs'
import { jsPDF } from 'jspdf'
import { autoTable } from 'jspdf-autotable'
import {
  listarOrganizaciones,
  obtenerEvidencias,
  obtenerEvaluacion,
  obtenerNorma,
  obtenerRespuestas,
} from '../db/repository.js'
import { brechasDeEvaluacion, resumenOrganizacion, resumenPorProceso } from './evaluacion.js'

export interface ReporteData {
  evaluacionId: number
  organizacion: string
  perfil: string
  normaCodigo: string
  normaTitulo: string
  fecha: string
  evaluador: string
  observaciones: string
  resumen: ResumenCalculo
  items: Array<{
    codigo: string
    apartado: string
    enunciado: string
    rol: string
    valor: string
    responsable: string
    fecha: string
    observacion: string
    evidencia: string
  }>
  brechas: Brecha[]
  procesos: Array<{ codigo: string; nombre: string; resumen: ResumenCalculo }>
  organizacionGlobal: {
    porcentaje: number
    estado: ResumenCalculo['estado']
    normasEvaluadas: number
  }
}

const finalY = (doc: jsPDF): number =>
  (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 60

// La fuente estándar de jsPDF no dibuja comillas tipográficas ni rayas largas: se reemplazan.
const normalizarTexto = (text: string): string =>
  text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')

const safeText = (text: string): string => normalizarTexto(text).slice(0, 180)

// Reúne evaluación, ítems con su rol y evidencias, procesos, brechas y el total de la organización.
export function construirReporte(evaluacionId: number, resumen: ResumenCalculo): ReporteData {
  const evaluacion = obtenerEvaluacion(evaluacionId)
  if (!evaluacion) throw new Error('Evaluación no encontrada')
  const norma = obtenerNorma(evaluacion.normaId)
  if (!norma) throw new Error('Norma no encontrada')
  const organizacion = listarOrganizaciones().find((item) => item.id === evaluacion.organizacionId)
  const respuestas = new Map(
    obtenerRespuestas(evaluacionId).map((respuesta) => [respuesta.itemId, respuesta]),
  )
  const evidencias = Map.groupBy(
    obtenerEvidencias([...respuestas.values()].map((respuesta) => respuesta.id)),
    (evidencia) => evidencia.respuestaId,
  )

  const items = norma.apartados.flatMap((apartado) =>
    apartado.items.map((item) => {
      const respuesta = respuestas.get(item.id)
      const adjuntas = respuesta ? (evidencias.get(respuesta.id) ?? []) : []
      return {
        codigo: item.codigo,
        apartado: apartado.codigo,
        enunciado: item.enunciado,
        rol: describirRoles(item.rolResponsable),
        valor: respuesta ? ANSWER_LABELS[respuesta.valor] : 'Sin evaluar',
        responsable: respuesta?.responsable ?? '',
        fecha: respuesta?.fecha ?? '',
        observacion: respuesta?.observacion ?? '',
        evidencia: adjuntas
          .map(
            ({ tipo, ruta, descripcion }) =>
              `${tipo}: ${ruta}${descripcion ? ` (${descripcion})` : ''}`,
          )
          .join('\n'),
      }
    }),
  )

  return {
    evaluacionId,
    organizacion: organizacion?.nombre ?? 'Organización no identificada',
    perfil: organizacion?.perfilObjetivo ?? '',
    normaCodigo: norma.codigo,
    normaTitulo: norma.titulo,
    fecha: evaluacion.fecha,
    evaluador: evaluacion.evaluador,
    observaciones: evaluacion.observaciones,
    resumen,
    items,
    brechas: brechasDeEvaluacion(evaluacionId),
    organizacionGlobal: (() => {
      const global = resumenOrganizacion(evaluacion.organizacionId)
      return {
        porcentaje: global.resumen.porcentaje,
        estado: global.resumen.estado,
        normasEvaluadas: global.normasEvaluadas,
      }
    })(),
    procesos: resumenPorProceso(evaluacionId).map(({ codigo, nombre, resumen: parcial }) => ({
      codigo,
      nombre,
      resumen: parcial,
    })),
  }
}

export function generarPdf(reporte: ReporteData): Buffer {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const { resumen } = reporte

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text('Reporte de evaluacion ISO/IEC 29110', 14, 20)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(`${reporte.organizacion}  |  ${reporte.normaCodigo}  |  ${reporte.fecha}`, 14, 27)
  doc.text(`Evaluador: ${reporte.evaluador}`, 14, 33)

  autoTable(doc, {
    startY: 39,
    head: [['Indicador', 'Valor']],
    body: [
      ['Porcentaje de cumplimiento', `${resumen.porcentaje}%`],
      ['Estado de aplicacion', STATUS_LABELS[resumen.estado]],
      [
        'Cumplimiento global de la organizacion',
        `${reporte.organizacionGlobal.porcentaje}% (${STATUS_LABELS[reporte.organizacionGlobal.estado]}, ${reporte.organizacionGlobal.normasEvaluadas} normas evaluadas)`,
      ],
      ['Items evaluados', `${resumen.evaluados} de ${resumen.total}`],
      [
        'Cumplen / Parciales / No cumplen / No aplica',
        `${resumen.cumplidos} / ${resumen.parciales} / ${resumen.noCumplen} / ${resumen.noAplica}`,
      ],
    ],
    theme: 'grid',
    styles: { fontSize: 9 },
    headStyles: { fillColor: [28, 37, 51] },
  })

  // Cumplimiento por proceso (RF-09): la misma fórmula aplicada a cada apartado.
  const yProcesos = finalY(doc) + 10
  doc.setFont('helvetica', 'bold')
  doc.text('Cumplimiento por proceso', 14, yProcesos)
  autoTable(doc, {
    startY: yProcesos + 4,
    head: [['Proceso', 'Items', 'C / P / NC / NA', 'Cumplimiento', 'Estado']],
    body: reporte.procesos.map(({ codigo, nombre, resumen: parcial }) => [
      safeText(`${codigo} - ${nombre}`),
      `${parcial.evaluados} de ${parcial.total}`,
      `${parcial.cumplidos} / ${parcial.parciales} / ${parcial.noCumplen} / ${parcial.noAplica}`,
      `${parcial.porcentaje}%`,
      STATUS_LABELS[parcial.estado],
    ]),
    theme: 'grid',
    styles: { fontSize: 8 },
    headStyles: { fillColor: [28, 37, 51] },
    columnStyles: { 0: { cellWidth: 70 } },
  })

  const y1 = finalY(doc) + 10
  doc.setFont('helvetica', 'bold')
  doc.text('Detalle de la lista de verificacion', 14, y1)
  autoTable(doc, {
    startY: y1 + 4,
    head: [['Codigo', 'Item', 'Rol', 'Respuesta', 'Responsable', 'Fecha', 'Evidencia']],
    body: reporte.items.map((item) => [
      item.codigo,
      safeText(item.enunciado),
      safeText(item.rol),
      safeText(item.valor),
      safeText(item.responsable),
      item.fecha,
      normalizarTexto(item.evidencia),
    ]),
    theme: 'striped',
    styles: { fontSize: 7, cellPadding: 1.5 },
    headStyles: { fillColor: [28, 37, 51] },
    columnStyles: { 1: { cellWidth: 58 }, 2: { cellWidth: 26 }, 6: { cellWidth: 28 } },
  })

  const y2 = finalY(doc) + 10
  doc.setFont('helvetica', 'bold')
  doc.text('Brechas pendientes y acciones de mejora', 14, y2)
  autoTable(doc, {
    startY: y2 + 4,
    head: [['Codigo', 'Brecha', 'Accion de mejora']],
    body:
      reporte.brechas.length === 0
        ? [['-', 'Sin brechas registradas', '-']]
        : reporte.brechas.map((brecha) => [
            brecha.codigo,
            safeText(brecha.enunciado),
            safeText(brecha.accionMejora),
          ]),
    theme: 'grid',
    styles: { fontSize: 8 },
    headStyles: { fillColor: [28, 37, 51] },
  })

  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page)
    doc.setFontSize(8)
    doc.text(`Generado por ISO-Guia 29110 - ${new Date().toISOString().slice(0, 10)}`, 14, 285)
    doc.text(`Pagina ${page} de ${pages}`, 196, 285, { align: 'right' })
  }

  return Buffer.from(doc.output('arraybuffer'))
}

export async function generarXlsx(reporte: ReporteData): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'ISO-Guia 29110'
  workbook.created = new Date()

  const resumenHoja = workbook.addWorksheet('Resumen')
  resumenHoja.columns = [
    { header: 'Campo', key: 'campo', width: 38 },
    { header: 'Valor', key: 'valor', width: 70 },
  ]
  const { resumen } = reporte
  resumenHoja.addRows([
    { campo: 'Organizacion', valor: reporte.organizacion },
    { campo: 'Perfil objetivo', valor: reporte.perfil },
    { campo: 'Norma', valor: `${reporte.normaCodigo} - ${reporte.normaTitulo}` },
    { campo: 'Fecha', valor: reporte.fecha },
    { campo: 'Evaluador', valor: reporte.evaluador },
    { campo: 'Porcentaje de cumplimiento', valor: resumen.porcentaje },
    { campo: 'Estado de aplicacion', valor: STATUS_LABELS[resumen.estado] },
    {
      campo: 'Cumplimiento global de la organizacion (%)',
      valor: reporte.organizacionGlobal.porcentaje,
    },
    {
      campo: 'Normas evaluadas de la organizacion',
      valor: reporte.organizacionGlobal.normasEvaluadas,
    },
    { campo: 'Items totales', valor: resumen.total },
    { campo: 'Items evaluados', valor: resumen.evaluados },
    { campo: 'Cumplen', valor: resumen.cumplidos },
    { campo: 'Cumplen parcialmente', valor: resumen.parciales },
    { campo: 'No cumplen', valor: resumen.noCumplen },
    { campo: 'No aplica', valor: resumen.noAplica },
    { campo: 'Observaciones', valor: reporte.observaciones },
  ])
  resumenHoja.getColumn('campo').font = { bold: true }

  const itemsHoja = workbook.addWorksheet('Items')
  itemsHoja.columns = [
    { header: 'Apartado', width: 14 },
    { header: 'Codigo', width: 14 },
    { header: 'Item a verificar', width: 70 },
    { header: 'Rol', width: 34 },
    { header: 'Respuesta', width: 22 },
    { header: 'Responsable', width: 20 },
    { header: 'Fecha', width: 14 },
    { header: 'Observacion', width: 50 },
    { header: 'Evidencia', width: 40, style: { alignment: { wrapText: true, vertical: 'top' } } },
  ]
  itemsHoja.addRows(
    reporte.items.map((item) => [
      item.apartado,
      item.codigo,
      item.enunciado,
      item.rol,
      item.valor,
      item.responsable,
      item.fecha,
      item.observacion,
      item.evidencia,
    ]),
  )
  itemsHoja.views = [{ state: 'frozen', ySplit: 1 }]

  const procesosHoja = workbook.addWorksheet('Procesos')
  procesosHoja.columns = [
    { header: 'Proceso', width: 14 },
    { header: 'Nombre', width: 50 },
    { header: 'Items evaluados', width: 16 },
    { header: 'Items totales', width: 14 },
    { header: 'Cumplen', width: 10 },
    { header: 'Parciales', width: 10 },
    { header: 'No cumplen', width: 12 },
    { header: 'No aplica', width: 10 },
    { header: 'Cumplimiento (%)', width: 16 },
    { header: 'Estado', width: 16 },
  ]
  procesosHoja.addRows(
    reporte.procesos.map(({ codigo, nombre, resumen: parcial }) => [
      codigo,
      nombre,
      parcial.evaluados,
      parcial.total,
      parcial.cumplidos,
      parcial.parciales,
      parcial.noCumplen,
      parcial.noAplica,
      parcial.porcentaje,
      STATUS_LABELS[parcial.estado],
    ]),
  )
  procesosHoja.views = [{ state: 'frozen', ySplit: 1 }]

  const brechasHoja = workbook.addWorksheet('Brechas')
  brechasHoja.columns = [
    { header: 'Codigo', width: 14 },
    { header: 'Brecha', width: 70 },
    { header: 'Respuesta', width: 20 },
    { header: 'Observacion', width: 45 },
    { header: 'Accion de mejora', width: 60 },
  ]
  brechasHoja.addRows(
    reporte.brechas.map((brecha) => [
      brecha.codigo,
      brecha.enunciado,
      ANSWER_LABELS[brecha.valor],
      brecha.observacion,
      brecha.accionMejora,
    ]),
  )

  return workbook.xlsx.writeBuffer().then((buffer) => Buffer.from(buffer))
}
