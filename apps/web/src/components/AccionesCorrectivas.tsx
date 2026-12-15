// Acciones correctivas sobre las brechas de la evaluación: asignación, seguimiento,
// solicitud de reevaluación e historial de cada acción.
import { useCallback, useEffect, useState } from 'react'
import {
  CalendarClock,
  ClipboardList,
  MessageSquarePlus,
  RefreshCw,
  Send,
  type LucideIcon,
} from 'lucide-react'
import {
  ACCION_ESTADO_LABELS,
  ACCION_EVENTO_LABELS,
  ANSWER_LABELS,
  ANSWER_VALUES,
  type AccionCorrectiva,
  type AnswerValue,
  type Brecha,
  type EstadoAccion,
  type Respuesta,
  type Trabajador,
} from '@iso/shared'
import { api } from '../lib/api'
import { Modal } from './Modal'
import { EmptyState, ErrorMessage } from './ui'
import { useAuth } from '../context/AuthContext'

type Modalidad =
  | { tipo: 'asignar'; brecha: Brecha; respuestaId: number }
  | { tipo: 'seguimiento'; accion: AccionCorrectiva }
  | { tipo: 'solicitar'; accion: AccionCorrectiva }
  | { tipo: 'reevaluar'; accion: AccionCorrectiva }

const ABIERTAS: EstadoAccion[] = ['pendiente', 'atendida', 'solicitada']

const ESTILO_ESTADO: Record<EstadoAccion, string> = {
  pendiente: 'border-warning/60 bg-warning/10',
  atendida: 'border-accent/60 bg-accent-wash',
  solicitada: 'border-accent bg-accent/15',
  reevaluada: 'border-success/60 bg-success/10',
}

const ICONO_EVENTO: Record<string, LucideIcon> = {
  creada: ClipboardList,
  comentario: MessageSquarePlus,
  atendida: ClipboardList,
  solicitada: Send,
  reevaluada: RefreshCw,
  reabierta: RefreshCw,
}

const fechaCorta = (fecha: string) =>
  new Date(`${fecha.slice(0, 10)}T00:00:00`).toLocaleDateString('es-EC')

const fechaHora = (fecha: string) => new Date(fecha).toLocaleString('es-EC')

export function AccionesCorrectivas({
  evaluacionId,
  organizacionId,
  brechas,
  respuestas,
  onActualizado,
}: {
  evaluacionId: number
  organizacionId: number
  brechas: Brecha[]
  respuestas: Respuesta[]
  onActualizado: () => Promise<void>
}) {
  const { user, isConsultor } = useAuth()
  const esEvaluador = user?.rol === 'evaluador'
  const [acciones, setAcciones] = useState<AccionCorrectiva[]>([])
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([])
  const [modal, setModal] = useState<Modalidad | null>(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [cargando, setCargando] = useState(true)
  const [procesando, setProcesando] = useState(false)

  const recargar = useCallback(async () => {
    try {
      const [lista, personas] = await Promise.all([
        api<AccionCorrectiva[]>(`/api/evaluaciones/${evaluacionId}/acciones`),
        api<Trabajador[]>(`/api/organizaciones/${organizacionId}/trabajadores`),
      ])
      setAcciones(lista)
      setTrabajadores(personas)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudieron cargar las acciones')
    } finally {
      setCargando(false)
    }
  }, [evaluacionId, organizacionId])

  useEffect(() => {
    void recargar()
  }, [recargar])

  const ejecutar = async (ruta: string, cuerpo: object, mensaje: string) => {
    if (procesando) return
    setProcesando(true)
    setError('')
    setAviso('')
    try {
      await api(ruta, { method: 'POST', body: JSON.stringify(cuerpo) })
      setModal(null)
      setAviso(mensaje)
      await recargar()
      await onActualizado()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo completar la operación')
    } finally {
      setProcesando(false)
    }
  }

  const abiertaDe = (brecha: Brecha) =>
    acciones.find(
      (accion) => accion.itemCodigo === brecha.codigo && ABIERTAS.some((e) => e === accion.estado),
    )

  const respuestaDe = (brecha: Brecha) =>
    respuestas.find((respuesta) => respuesta.itemId === brecha.itemId)

  return (
    <section className="mt-12" aria-labelledby="acciones-correctivas">
      <h2 id="acciones-correctivas" className="mb-4 text-3xl">
        Acciones correctivas
      </h2>
      <p className="mb-5 max-w-3xl text-sm text-ink-soft">
        El consultor asigna cada brecha a un trabajador de la organización con fecha límite y
        comentarios. Cuando la mejora esté lista, solicita al evaluador que revalúe el ítem.
      </p>

      {error && (
        <div className="mb-4">
          <ErrorMessage message={error} />
        </div>
      )}
      {aviso && (
        <p className="mb-4 text-sm font-medium text-ink" role="status">
          {aviso}
        </p>
      )}

      {isConsultor && brechas.length > 0 && (
        <div
          className="card mb-6 overflow-x-auto"
          tabIndex={0}
          role="region"
          aria-label="Brechas asignables"
        >
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Brechas asignables de la evaluación</caption>
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wider text-ink-soft">
                <th scope="col" className="pb-2 pr-4">
                  Ítem
                </th>
                <th scope="col" className="pb-2 pr-4">
                  Brecha
                </th>
                <th scope="col" className="pb-2">
                  Asignación
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {brechas.map((brecha) => {
                const abierta = abiertaDe(brecha)
                const respuesta = respuestaDe(brecha)
                return (
                  <tr key={brecha.itemId}>
                    <td className="py-3 pr-4 text-accent">{brecha.codigo}</td>
                    <td className="py-3 pr-4">{brecha.enunciado}</td>
                    <td className="py-3">
                      {abierta ? (
                        <span className="text-xs text-ink-soft">
                          Asignada · {abierta.trabajadorNombre}
                        </span>
                      ) : respuesta ? (
                        <button
                          type="button"
                          className="button-secondary"
                          disabled={procesando || trabajadores.length === 0}
                          onClick={() =>
                            setModal({ tipo: 'asignar', brecha, respuestaId: respuesta.id })
                          }
                        >
                          Asignar
                        </button>
                      ) : (
                        <span className="text-xs text-ink-soft">Sin respuesta guardada</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {cargando ? (
        <p className="text-sm text-ink-soft" role="status">
          Cargando acciones…
        </p>
      ) : acciones.length === 0 ? (
        <EmptyState message="Aún no hay acciones correctivas asignadas." />
      ) : (
        <ol className="space-y-5">
          {acciones.map((accion) => (
            <li key={accion.id} className="card space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-display text-xl text-ink">
                    <span className="text-accent">{accion.itemCodigo}</span> ·{' '}
                    {accion.itemEnunciado}
                  </p>
                  <p className="mt-1 text-sm text-ink-soft">
                    {accion.trabajadorNombre} · {accion.trabajadorPuesto}
                  </p>
                </div>
                <span
                  className={`inline-flex rounded-editorial border px-2 py-1 text-[11px] font-semibold uppercase tracking-wider ${ESTILO_ESTADO[accion.estado]}`}
                >
                  {ACCION_ESTADO_LABELS[accion.estado]}
                </span>
              </div>

              <dl className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
                <dt className="text-ink-soft">Calificación actual</dt>
                <dd>{ANSWER_LABELS[accion.valorActual]}</dd>
                <dt className="text-ink-soft">Fecha límite</dt>
                <dd className="inline-flex items-center gap-2">
                  <CalendarClock size={14} aria-hidden="true" /> {fechaCorta(accion.fechaLimite)}
                </dd>
              </dl>

              <p className="text-sm text-ink-soft">
                <span className="font-medium text-ink">Instrucción:</span> {accion.comentario}
              </p>

              <div className="flex flex-wrap gap-2">
                {isConsultor && (accion.estado === 'pendiente' || accion.estado === 'atendida') && (
                  <button
                    type="button"
                    className="button-secondary"
                    disabled={procesando}
                    onClick={() => setModal({ tipo: 'seguimiento', accion })}
                  >
                    <MessageSquarePlus size={16} aria-hidden="true" /> Seguimiento
                  </button>
                )}
                {isConsultor && accion.estado === 'atendida' && (
                  <button
                    type="button"
                    className="button-primary"
                    disabled={procesando}
                    onClick={() => setModal({ tipo: 'solicitar', accion })}
                  >
                    <Send size={16} aria-hidden="true" /> Solicitar reevaluación
                  </button>
                )}
                {esEvaluador && accion.estado === 'solicitada' && (
                  <button
                    type="button"
                    className="button-primary"
                    disabled={procesando}
                    onClick={() => setModal({ tipo: 'reevaluar', accion })}
                  >
                    <RefreshCw size={16} aria-hidden="true" /> Reevaluar ítem
                  </button>
                )}
                {esEvaluador && accion.estado !== 'solicitada' && (
                  <p className="text-xs text-ink-soft">En espera de la solicitud del consultor.</p>
                )}
              </div>

              <div>
                <p className="label-caps mb-2">Historial de la acción</p>
                <ol className="space-y-3 border-l-2 border-line pl-5">
                  {accion.eventos.map((evento) => {
                    const Icono = ICONO_EVENTO[evento.tipo] ?? ClipboardList
                    return (
                      <li key={evento.id} className="relative text-sm">
                        <Icono
                          size={14}
                          aria-hidden="true"
                          className="absolute -left-[29px] top-1 text-accent"
                        />
                        <p className="font-medium">{ACCION_EVENTO_LABELS[evento.tipo]}</p>
                        <p className="text-xs text-ink-soft">
                          {evento.actor} · {fechaHora(evento.fecha)}
                          {evento.valorAnterior && evento.valorNuevo && (
                            <>
                              {' · '}
                              {ANSWER_LABELS[evento.valorAnterior]} →{' '}
                              {ANSWER_LABELS[evento.valorNuevo]}
                            </>
                          )}
                        </p>
                        {evento.detalle && <p className="mt-1 text-ink-soft">{evento.detalle}</p>}
                      </li>
                    )
                  })}
                </ol>
              </div>
            </li>
          ))}
        </ol>
      )}

      {modal?.tipo === 'asignar' && (
        <FormularioAsignacion
          brecha={modal.brecha}
          trabajadores={trabajadores}
          procesando={procesando}
          onGuardar={(trabajadorId, fechaLimite, comentario) =>
            void ejecutar(
              `/api/evaluaciones/${evaluacionId}/acciones`,
              { respuestaId: modal.respuestaId, trabajadorId, fechaLimite, comentario },
              'Acción asignada al trabajador.',
            )
          }
          onCerrar={() => setModal(null)}
        />
      )}
      {modal?.tipo === 'seguimiento' && (
        <FormularioTexto
          titulo="Registrar seguimiento"
          descripcion={`Acción sobre ${modal.accion.itemCodigo}. Puedes marcarla como atendida cuando el trabajador haya terminado.`}
          etiqueta="Comentario"
          procesando={procesando}
          conAtendida
          onGuardar={(comentario, atendida) =>
            void ejecutar(
              `/api/acciones/${modal.accion.id}/seguimiento`,
              { comentario, atendida },
              atendida ? 'Acción marcada como atendida.' : 'Seguimiento registrado.',
            )
          }
          onCerrar={() => setModal(null)}
        />
      )}
      {modal?.tipo === 'solicitar' && (
        <FormularioTexto
          titulo="Solicitar reevaluación"
          descripcion={`Se enviará al evaluador para que revalúe ${modal.accion.itemCodigo}.`}
          etiqueta="Comentario para el evaluador"
          procesando={procesando}
          onGuardar={(comentario) =>
            void ejecutar(
              `/api/acciones/${modal.accion.id}/solicitar`,
              { comentario },
              'Solicitud enviada al evaluador.',
            )
          }
          onCerrar={() => setModal(null)}
        />
      )}
      {modal?.tipo === 'reevaluar' && (
        <FormularioReevaluacion
          accion={modal.accion}
          procesando={procesando}
          onGuardar={(valor, comentario) =>
            void ejecutar(
              `/api/acciones/${modal.accion.id}/reevaluar`,
              { valor, comentario },
              'Calificación reevaluada y registrada en el historial.',
            )
          }
          onCerrar={() => setModal(null)}
        />
      )}
    </section>
  )
}

function FormularioAsignacion({
  brecha,
  trabajadores,
  procesando,
  onGuardar,
  onCerrar,
}: {
  brecha: Brecha
  trabajadores: Trabajador[]
  procesando: boolean
  onGuardar: (trabajadorId: number, fechaLimite: string, comentario: string) => void
  onCerrar: () => void
}) {
  const [trabajadorId, setTrabajadorId] = useState(0)
  const [fechaLimite, setFechaLimite] = useState('')
  const [comentario, setComentario] = useState('')

  return (
    <Modal
      titulo="Asignar acción correctiva"
      descripcion={`Ítem ${brecha.codigo}: ${brecha.enunciado}`}
      onCerrar={onCerrar}
    >
      <form
        className="space-y-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (trabajadorId && fechaLimite && comentario.trim().length >= 3)
            onGuardar(trabajadorId, fechaLimite, comentario)
        }}
      >
        <fieldset disabled={procesando} className="space-y-5">
          <label className="block">
            <span className="label-caps mb-1 block">Trabajador</span>
            <select
              className="field"
              value={trabajadorId}
              onChange={(event) => setTrabajadorId(Number(event.target.value))}
              required
            >
              <option value={0}>Selecciona un trabajador</option>
              {trabajadores.map((trabajador) => (
                <option key={trabajador.id} value={trabajador.id}>
                  {trabajador.nombre} · {trabajador.puesto}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label-caps mb-1 block">Fecha límite</span>
            <input
              type="date"
              className="field"
              min={new Date().toISOString().slice(0, 10)}
              value={fechaLimite}
              onChange={(event) => setFechaLimite(event.target.value)}
              required
            />
          </label>
          <label className="block">
            <span className="label-caps mb-1 block">Comentario para el trabajador</span>
            <textarea
              className="field min-h-24"
              rows={3}
              maxLength={1000}
              value={comentario}
              onChange={(event) => setComentario(event.target.value)}
              placeholder="Describe el cambio que debe realizar"
              aria-describedby="comentario-asignacion"
              aria-invalid={comentario.trim().length > 0 && comentario.trim().length < 3}
              required
            />
            <span id="comentario-asignacion" className="mt-1 block text-xs text-ink-soft">
              Mínimo 3 caracteres.
            </span>
          </label>
        </fieldset>
        <div className="flex justify-end gap-3">
          <button type="button" className="button-secondary" onClick={onCerrar}>
            Cancelar
          </button>
          <button
            type="submit"
            className="button-primary"
            disabled={procesando || !trabajadorId || !fechaLimite || comentario.trim().length < 3}
          >
            {procesando ? 'Asignando…' : 'Asignar'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function FormularioTexto({
  titulo,
  descripcion,
  etiqueta,
  procesando,
  conAtendida = false,
  onGuardar,
  onCerrar,
}: {
  titulo: string
  descripcion: string
  etiqueta: string
  procesando: boolean
  conAtendida?: boolean
  onGuardar: (comentario: string, atendida: boolean) => void
  onCerrar: () => void
}) {
  const [comentario, setComentario] = useState('')
  const [atendida, setAtendida] = useState(false)

  return (
    <Modal titulo={titulo} descripcion={descripcion} onCerrar={onCerrar}>
      <form
        className="space-y-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          onGuardar(comentario, atendida)
        }}
      >
        <fieldset disabled={procesando} className="space-y-5">
          <label className="block">
            <span className="label-caps mb-1 block">{etiqueta}</span>
            <textarea
              className="field min-h-24"
              rows={3}
              maxLength={1000}
              value={comentario}
              onChange={(event) => setComentario(event.target.value)}
            />
          </label>
          {conAtendida && (
            <label className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                className="size-5"
                checked={atendida}
                onChange={(event) => setAtendida(event.target.checked)}
              />
              El trabajador ya realizó el cambio
            </label>
          )}
        </fieldset>
        <div className="flex justify-end gap-3">
          <button type="button" className="button-secondary" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" className="button-primary" disabled={procesando}>
            {procesando ? 'Guardando…' : 'Confirmar'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function FormularioReevaluacion({
  accion,
  procesando,
  onGuardar,
  onCerrar,
}: {
  accion: AccionCorrectiva
  procesando: boolean
  onGuardar: (valor: AnswerValue, comentario: string) => void
  onCerrar: () => void
}) {
  const [valor, setValor] = useState<AnswerValue>(accion.valorActual)
  const [comentario, setComentario] = useState('')

  return (
    <Modal
      titulo="Reevaluar ítem"
      descripcion={`${accion.itemCodigo} · ${accion.itemEnunciado}`}
      onCerrar={onCerrar}
    >
      <form
        className="space-y-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          onGuardar(valor, comentario)
        }}
      >
        <fieldset disabled={procesando} className="space-y-5">
          <label className="block">
            <span className="label-caps mb-1 block">Nueva calificación</span>
            <select
              className="field"
              value={valor}
              onChange={(event) => setValor(event.target.value as AnswerValue)}
            >
              {ANSWER_VALUES.map((opcion) => (
                <option key={opcion} value={opcion}>
                  {ANSWER_LABELS[opcion]}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label-caps mb-1 block">Comentario de la reevaluación</span>
            <textarea
              className="field min-h-24"
              rows={3}
              maxLength={1000}
              value={comentario}
              onChange={(event) => setComentario(event.target.value)}
            />
          </label>
        </fieldset>
        <p className="text-xs text-ink-soft">
          Si la nueva calificación sigue siendo No cumple o Cumple parcialmente, la acción vuelve a
          quedar pendiente para otra ronda.
        </p>
        <div className="flex justify-end gap-3">
          <button type="button" className="button-secondary" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" className="button-primary" disabled={procesando}>
            {procesando ? 'Guardando…' : 'Guardar reevaluación'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
