// Flujo de acciones correctivas: el consultor asigna brechas a trabajadores y solicita la
// reevaluación; el evaluador cierra la acción cambiando la calificación del ítem.
import { esValorBajo, type AccionCorrectiva, type AnswerValue, type Role } from '@iso/shared'
import { HttpError } from '../plugins/auth.js'
import {
  actualizarEstadoAccion,
  insertarAccion,
  listarAcciones,
  obtenerAccion,
  obtenerEvaluacion,
  obtenerRespuesta,
  obtenerTrabajador,
  registrarEvento,
  registrarReevaluacion,
} from '../db/repository.js'
import { recalcularConValor } from './evaluacion.js'

interface Actor {
  nombre: string
  rol: Role
}

const ESTADOS_ABIERTOS = ['pendiente', 'atendida', 'solicitada'] as const
const ahora = () => new Date().toISOString()

function requireAccion(id: number): AccionCorrectiva {
  const accion = obtenerAccion(id)
  if (!accion) throw new HttpError(404, 'Acción correctiva no encontrada')
  return accion
}

export function crearAccion(
  evaluacionId: number,
  input: {
    respuestaId: number
    trabajadorId: number
    fechaLimite: string
    comentario: string
  },
  actor: Actor,
): AccionCorrectiva {
  const evaluacion = obtenerEvaluacion(evaluacionId)
  if (!evaluacion) throw new HttpError(404, 'Evaluación no encontrada')

  const respuesta = obtenerRespuesta(input.respuestaId)
  if (!respuesta || respuesta.evaluacionId !== evaluacionId)
    throw new HttpError(400, 'El ítem no pertenece a esta evaluación')
  if (!esValorBajo(respuesta.valor))
    throw new HttpError(400, 'Solo puedes asignar ítems No cumple o Cumple parcialmente')

  const trabajador = obtenerTrabajador(input.trabajadorId)
  if (!trabajador || trabajador.organizacionId !== evaluacion.organizacionId)
    throw new HttpError(400, 'El trabajador no pertenece a la organización evaluada')

  const abierta = listarAcciones(evaluacionId).some(
    (accion) =>
      accion.respuestaId === respuesta.id && ESTADOS_ABIERTOS.some((e) => e === accion.estado),
  )
  if (abierta) throw new HttpError(409, 'Este ítem ya tiene una acción correctiva abierta')

  return insertarAccion({
    ...input,
    detalle: input.comentario,
    evaluacionId,
    fecha: ahora(),
    actor: actor.nombre,
    rol: actor.rol,
  })
}

export function agregarSeguimiento(
  id: number,
  comentario: string,
  atendida: boolean,
  actor: Actor,
): AccionCorrectiva {
  const accion = requireAccion(id)
  if (accion.estado === 'solicitada' || accion.estado === 'reevaluada')
    throw new HttpError(409, 'Esta acción ya no admite seguimiento del consultor')

  const fecha = ahora()
  if (comentario)
    registrarEvento(id, {
      tipo: 'comentario',
      detalle: comentario,
      actor: actor.nombre,
      rol: actor.rol,
      fecha,
    })
  if (atendida && accion.estado !== 'atendida') {
    actualizarEstadoAccion(id, 'atendida')
    registrarEvento(id, {
      tipo: 'atendida',
      detalle: comentario,
      actor: actor.nombre,
      rol: actor.rol,
      fecha,
    })
  }
  return requireAccion(id)
}

export function solicitarReevaluacion(
  id: number,
  comentario: string,
  actor: Actor,
): AccionCorrectiva {
  const accion = requireAccion(id)
  if (accion.estado !== 'atendida')
    throw new HttpError(409, 'Marca la acción como atendida antes de solicitar la reevaluación')

  registrarEvento(id, {
    tipo: 'solicitada',
    detalle: comentario,
    actor: actor.nombre,
    rol: actor.rol,
    fecha: ahora(),
  })
  actualizarEstadoAccion(id, 'solicitada')
  return requireAccion(id)
}

export function reevaluarAccion(
  id: number,
  valor: AnswerValue,
  comentario: string,
  actor: Actor,
): { accion: AccionCorrectiva; resumen: ReturnType<typeof recalcularConValor> } {
  const accion = requireAccion(id)
  if (accion.estado !== 'solicitada')
    throw new HttpError(409, 'La acción aún no tiene una solicitud de reevaluación')

  const respuesta = obtenerRespuesta(accion.respuestaId)
  if (!respuesta) throw new HttpError(404, 'La respuesta de esta acción ya no existe')

  const resumen = recalcularConValor(accion.evaluacionId, respuesta.itemId, valor)
  const sigueEnBrecha = esValorBajo(valor)
  registrarReevaluacion({
    accionId: accion.id,
    respuestaId: respuesta.id,
    evaluacionId: accion.evaluacionId,
    valor,
    valorAnterior: respuesta.valor,
    estadoAccion: sigueEnBrecha ? 'pendiente' : 'reevaluada',
    evento: sigueEnBrecha ? 'reabierta' : 'reevaluada',
    detalle: comentario,
    actor: actor.nombre,
    rol: actor.rol,
    fecha: ahora(),
    porcentaje: resumen.porcentaje,
    estadoEvaluacion: resumen.estado,
    snapshot: JSON.stringify(resumen),
  })
  return { accion: requireAccion(id), resumen }
}
