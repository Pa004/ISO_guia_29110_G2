// M4 · Lista de verificación: acordeón por apartado, respuestas, evidencias, propuestas del
// asistente, brechas e historial.
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Check,
  ChevronDown,
  Contrast,
  FileText,
  Link2,
  Minus,
  Paperclip,
  Save,
  Sparkles,
  Trash2,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  ANSWER_LABELS,
  ANSWER_VALUES,
  calcularResumen,
  BASIC_PROFILE_ROLE_LABELS,
  separarRoles,
  type BasicProfileRole,
  STATUS_INTERPRETATIONS,
  STATUS_LABELS,
  type AnswerValue,
  type Brecha,
  type Evaluacion,
  type Evidencia,
  type EvidenciaNueva,
  type ItemVerificacion,
  type Norma,
  type OrigenRespuesta,
  type PropuestaIA,
  type Respuesta,
  type ResumenCalculo,
} from '@iso/shared'
import { api } from '../lib/api'
import { Modal } from '../components/Modal'
import { AccionesCorrectivas } from '../components/AccionesCorrectivas'
import {
  EtiquetaValor,
  PanelJustificacion,
  VentanaAsistente,
  type AlcanceAnalisis,
} from '../components/Asistente'
import { useAuth } from '../context/AuthContext'
import { ErrorMessage, PageHeader, ProgressRing, StatusBadge } from '../components/ui'

interface Historial {
  id: number
  fecha: string
  porcentaje: number
  estado: ResumenCalculo['estado']
}

interface Detalle {
  evaluacion: Evaluacion
  norma: Norma
  resumen: ResumenCalculo
  respuestas: Respuesta[]
  evidencias: Evidencia[]
  historial: Historial[]
  brechas: Brecha[]
}

interface Fila {
  valor: AnswerValue | null
  observacion: string
  responsable: string
  fecha: string
  evidencias: Array<EvidenciaNueva & { id?: number }>
  evidenciasEliminadas: number[]
  // propuesta: la que respalda la respuesta actual (se guarda como rastro de auditoría).
  // pendiente: propuesta nueva del asistente que el evaluador aún no revisa.
  origen: OrigenRespuesta
  propuesta: PropuestaIA | null
  pendiente: PropuestaIA | null
  revisadoPor: string
}

// Un borrador sin respuesta con evidencias, observación o propuesta no se envía al guardar:
// se conserva en pantalla para no perder el trabajo.
const tieneBorrador = (fila: Fila) =>
  fila.pendiente !== null ||
  (fila.valor === null && (fila.evidencias.length > 0 || fila.observacion.trim() !== ''))

function prepararFilas(detalle: Detalle): Record<number, Fila> {
  const fechaActual = new Date().toISOString().slice(0, 10)
  const respuestas = new Map(detalle.respuestas.map((respuesta) => [respuesta.itemId, respuesta]))
  const filas: Record<number, Fila> = {}
  for (const item of detalle.norma.apartados.flatMap((apartado) => apartado.items)) {
    const respuesta = respuestas.get(item.id)
    filas[item.id] = {
      valor: respuesta?.valor ?? null,
      observacion: respuesta?.observacion ?? '',
      responsable: respuesta?.responsable ?? item.rolResponsable,
      fecha: respuesta?.fecha ?? fechaActual,
      evidencias: respuesta
        ? detalle.evidencias.filter((evidencia) => evidencia.respuestaId === respuesta.id)
        : [],
      evidenciasEliminadas: [],
      origen: respuesta?.origen ?? 'manual',
      propuesta: respuesta?.propuesta ?? null,
      pendiente: null,
      revisadoPor: respuesta?.revisadoPor ?? '',
    }
  }
  return filas
}

export function EvaluacionDetalle() {
  const { id } = useParams()
  const { canWrite, isConsultor } = useAuth()
  const [detalle, setDetalle] = useState<Detalle | null>(null)
  const [filas, setFilas] = useState<Record<number, Fila>>({})
  const [error, setError] = useState('')
  const [errorOperacion, setErrorOperacion] = useState('')
  const [guardado, setGuardado] = useState('')
  const [busy, setBusy] = useState(false)
  const [subiendoItemId, setSubiendoItemId] = useState<number | null>(null)
  const [abierto, setAbierto] = useState<number | null>(null)
  const [cambiosPendientes, setCambiosPendientes] = useState(false)
  const [asistenteAbierto, setAsistenteAbierto] = useState(false)
  const [analizando, setAnalizando] = useState(false)
  const [panelItemId, setPanelItemId] = useState<number | null>(null)
  const ocupado = busy || subiendoItemId !== null || analizando

  useEffect(() => {
    let vigente = true
    api<Detalle>(`/api/evaluaciones/${id}`)
      .then((data) => {
        if (!vigente) return
        setDetalle(data)
        setFilas(prepararFilas(data))
        setCambiosPendientes(false)
        setError('')
        // Abre el primer apartado con ítems pendientes; si todo está respondido, el primero.
        const respondidos = new Set(data.respuestas.map((respuesta) => respuesta.itemId))
        const pendiente = data.norma.apartados.find((apartado) =>
          apartado.items.some((item) => !respondidos.has(item.id)),
        )
        setAbierto((pendiente ?? data.norma.apartados[0])?.id ?? null)
      })
      .catch((cause: unknown) => {
        if (vigente)
          setError(cause instanceof Error ? cause.message : 'Error al cargar la evaluación')
      })
    return () => {
      vigente = false
    }
  }, [id])

  const items = useMemo(
    () => detalle?.norma.apartados.flatMap((apartado) => apartado.items) ?? [],
    [detalle],
  )

  const changed = (itemId: number, patch: Partial<Fila>) => {
    setCambiosPendientes(true)
    setGuardado('')
    setFilas((actual) => ({
      ...actual,
      [itemId]: { ...(actual[itemId] as Fila), ...patch },
    }))
  }

  // Elegir una respuesta a mano también cierra la propuesta pendiente: queda como rastro lo que
  // propuso la IA y lo que decidió el evaluador.
  const elegirValor = (itemId: number, valor: AnswerValue) => {
    const fila = filas[itemId]
    if (!fila) return
    const propuesta = fila.pendiente ?? fila.propuesta
    changed(itemId, {
      valor,
      propuesta,
      pendiente: null,
      origen: propuesta?.valor === valor ? 'ia' : 'manual',
    })
  }

  const aceptarPropuesta = (itemId: number) => {
    const pendiente = filas[itemId]?.pendiente
    if (pendiente) elegirValor(itemId, pendiente.valor)
  }

  const descartarPropuesta = (itemId: number) => changed(itemId, { pendiente: null })

  const proponer = async (alcance: AlcanceAnalisis) => {
    if (!detalle || ocupado) return
    const objetivo = items.filter(
      (item) => alcance === 'todos' || (filas[item.id]?.valor ?? null) === null,
    )
    setAnalizando(true)
    setErrorOperacion('')
    try {
      const { propuestas } = await api<{ propuestas: PropuestaIA[] }>(
        `/api/evaluaciones/${id}/propuestas`,
        {
          method: 'POST',
          body: JSON.stringify({
            items: objetivo.map((item) => {
              const fila = filas[item.id] as Fila
              return {
                itemId: item.id,
                observacion: fila.observacion,
                evidencias: fila.evidencias.map(({ tipo, ruta, descripcion }) => ({
                  tipo,
                  ruta,
                  descripcion,
                })),
              }
            }),
          }),
        },
      )
      setCambiosPendientes(true)
      setFilas((actual) => {
        const siguiente = { ...actual }
        for (const propuesta of propuestas) {
          const fila = siguiente[propuesta.itemId]
          if (fila) siguiente[propuesta.itemId] = { ...fila, pendiente: propuesta }
        }
        return siguiente
      })
      const conteo = (valor: AnswerValue) => propuestas.filter((p) => p.valor === valor).length
      setGuardado(
        `La IA propuso ${propuestas.length} respuestas: ${conteo('C')} Cumple, ${conteo('P')} Cumple parcialmente, ${conteo('NC')} No cumple y ${conteo('NA')} No aplica. Revisa cada una y acéptala o elige otra respuesta.`,
      )
      const primero = detalle.norma.apartados.find((apartado) =>
        apartado.items.some((item) => propuestas.some((p) => p.itemId === item.id)),
      )
      if (primero) setAbierto(primero.id)
      setAsistenteAbierto(false)
    } catch (cause) {
      setErrorOperacion(
        `No se pudieron generar las propuestas: ${cause instanceof Error ? cause.message : 'error desconocido'}`,
      )
      setAsistenteAbierto(false)
    } finally {
      setAnalizando(false)
    }
  }

  const agregarEvidencia = (itemId: number, nueva: EvidenciaNueva) => {
    setCambiosPendientes(true)
    setGuardado('')
    setFilas((actual) => {
      const fila = actual[itemId]
      if (
        !fila ||
        fila.evidencias.some(
          ({ tipo, ruta, descripcion }) =>
            tipo === nueva.tipo && ruta === nueva.ruta && descripcion === nueva.descripcion,
        )
      )
        return actual

      return { ...actual, [itemId]: { ...fila, evidencias: [...fila.evidencias, nueva] } }
    })
  }

  const quitarEvidencia = (itemId: number, indice: number) => {
    setCambiosPendientes(true)
    setGuardado('')
    setFilas((actual) => {
      const fila = actual[itemId]
      const evidenciaId = fila.evidencias[indice]?.id
      return {
        ...actual,
        [itemId]: {
          ...fila,
          evidencias: fila.evidencias.filter((_, posicion) => posicion !== indice),
          evidenciasEliminadas:
            evidenciaId === undefined
              ? fila.evidenciasEliminadas
              : [...fila.evidenciasEliminadas, evidenciaId],
        },
      }
    })
  }

  const subirArchivo = async (itemId: number, archivo: File) => {
    if (ocupado) return
    setErrorOperacion('')
    setSubiendoItemId(itemId)
    const cuerpo = new FormData()
    cuerpo.append('archivo', archivo)
    try {
      const evidencia = await api<EvidenciaNueva>('/api/evidencias', {
        method: 'POST',
        body: cuerpo,
      })
      agregarEvidencia(itemId, evidencia)
    } catch (cause) {
      setErrorOperacion(cause instanceof Error ? cause.message : 'No se pudo adjuntar el archivo')
    } finally {
      setSubiendoItemId(null)
    }
  }

  const guardar = async (finalizar = false) => {
    if (!detalle || ocupado) return
    setBusy(true)
    setErrorOperacion('')
    setGuardado('')
    let respuestasGuardadas = false
    try {
      const respuestas = items.flatMap((item) => {
        const fila = filas[item.id]
        if (!fila || fila.valor === null) return []
        return [
          {
            itemId: item.id,
            valor: fila.valor,
            observacion: fila.observacion,
            responsable: fila.responsable,
            fecha: fila.fecha,
            evidencias: fila.evidencias.filter((evidencia) => evidencia.id === undefined),
            evidenciasEliminadas: fila.evidenciasEliminadas,
            origen: fila.origen,
            propuesta: fila.propuesta,
          },
        ]
      })
      await api(`/api/evaluaciones/${id}/respuestas`, {
        method: 'PUT',
        body: JSON.stringify({ respuestas }),
      })
      respuestasGuardadas = true
      if (finalizar) {
        await api(`/api/evaluaciones/${id}/finalizar`, { method: 'POST' })
      }
      const actualizado = await api<Detalle>(`/api/evaluaciones/${id}`)
      const nuevas = prepararFilas(actualizado)
      // Las propuestas sin revisar y los borradores sin respuesta siguen en pantalla.
      let conservados = 0
      for (const [itemId, fila] of Object.entries(filas)) {
        const nueva = nuevas[Number(itemId)]
        if (!nueva || !tieneBorrador(fila)) continue
        conservados += 1
        nuevas[Number(itemId)] =
          fila.valor === null ? { ...fila } : { ...nueva, pendiente: fila.pendiente }
      }
      setDetalle(actualizado)
      setFilas(nuevas)
      setCambiosPendientes(conservados > 0)
      setGuardado(
        (finalizar
          ? 'Evaluación finalizada y registrada en el historial.'
          : 'Respuestas guardadas.') +
          (conservados > 0
            ? ` ${conservados} ítems con propuestas sin revisar o evidencias sin respuesta siguen en pantalla sin guardar.`
            : ''),
      )
    } catch (cause) {
      // Las filas editadas no se tocan: el usuario corrige y reintenta sobre su borrador.
      const motivo = cause instanceof Error ? cause.message : 'Error desconocido'
      setErrorOperacion(
        respuestasGuardadas
          ? `Las respuestas se guardaron, pero no se pudo completar la operación: ${motivo}`
          : `No se pudo guardar: ${motivo}. Tus cambios siguen en pantalla; corrígelos y vuelve a intentarlo.`,
      )
    } finally {
      setBusy(false)
    }
  }

  // Tras una reevaluación se refresca la evaluación, pero los borradores siguen en pantalla.
  const recargar = async () => {
    const actualizado = await api<Detalle>(`/api/evaluaciones/${id}`)
    const nuevas = prepararFilas(actualizado)
    let conservados = 0
    for (const [itemId, fila] of Object.entries(filas)) {
      const nueva = nuevas[Number(itemId)]
      if (!nueva || !tieneBorrador(fila)) continue
      conservados += 1
      nuevas[Number(itemId)] =
        fila.valor === null ? { ...fila } : { ...nueva, pendiente: fila.pendiente }
    }
    setDetalle(actualizado)
    setFilas(nuevas)
    if (conservados > 0) setCambiosPendientes(true)
  }

  if (error) return <ErrorMessage message={error} />
  if (!detalle)
    return (
      <p className="p-10 text-ink-soft" role="status">
        Cargando evaluación…
      </p>
    )

  const { evaluacion, norma, resumen, brechas, historial } = detalle
  const porRevisar = items.filter((item) => filas[item.id]?.pendiente).length
  const sinResponder = items.filter((item) => (filas[item.id]?.valor ?? null) === null).length
  const itemPanel = panelItemId === null ? undefined : items.find((i) => i.id === panelItemId)
  const filaPanel = panelItemId === null ? undefined : filas[panelItemId]
  const propuestaPanel = filaPanel ? (filaPanel.pendiente ?? filaPanel.propuesta) : null

  return (
    <>
      <PageHeader
        eyebrow="M4 · Lista de verificación"
        title={`${norma.codigo} · ${norma.tituloResumido}`}
      >
        <Link to="/evaluaciones" className="text-sm text-ink-soft hover:text-accent">
          ← Volver a evaluaciones
        </Link>
      </PageHeader>

      <section
        className="card mb-10 flex flex-wrap items-center gap-8"
        aria-label="Resumen de la evaluación"
      >
        <ProgressRing value={resumen.porcentaje} />
        <div className="min-w-56 flex-1">
          <p className="label-caps mb-2">Estado de aplicación</p>
          <StatusBadge status={resumen.estado} />
          <p className="mt-3 text-sm text-ink-soft">{STATUS_INTERPRETATIONS[resumen.estado]}</p>
          <p className="mt-4 text-xs text-ink-soft">
            {resumen.evaluados} de {resumen.total} ítems evaluados · {resumen.noAplica} no aplican
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
          <dt className="text-ink-soft">Cumplen</dt>
          <dd className="text-right font-medium">{resumen.cumplidos}</dd>
          <dt className="text-ink-soft">Parciales</dt>
          <dd className="text-right font-medium">{resumen.parciales}</dd>
          <dt className="text-ink-soft">No cumplen</dt>
          <dd className="text-right font-medium">{resumen.noCumplen}</dd>
          <dt className="text-ink-soft">Evaluador</dt>
          <dd className="text-right font-medium">{evaluacion.evaluador}</dd>
          <dt className="text-ink-soft">Fecha</dt>
          <dd className="text-right font-medium">{evaluacion.fecha}</dd>
        </dl>
      </section>

      {guardado && (
        <p className="mb-4 text-sm text-ink" role="status">
          {guardado}
        </p>
      )}
      {!canWrite && (
        <p data-tour="modo-consulta" className="mb-4 text-sm text-ink-soft" role="status">
          {isConsultor
            ? 'Como consultor puedes revisar la evaluación y gestionar acciones correctivas, pero no modificar las calificaciones.'
            : 'Estás en modo consulta: puedes revisar la evaluación pero no modificarla.'}
        </p>
      )}

      {canWrite && (
        <section
          data-tour="asistente"
          className="mb-6 flex flex-wrap items-center gap-4 rounded-editorial border border-accent/30 bg-accent-wash/60 px-5 py-4"
          aria-label="Asistente de evaluación"
        >
          <Sparkles size={24} aria-hidden="true" className="shrink-0 text-accent" />
          <div className="min-w-56 flex-1 text-sm">
            <p className="font-medium text-ink">Asistente de evaluación</p>
            <p className="text-ink-soft">
              Adjunta las evidencias y la IA propone Cumple, Cumple parcialmente o No cumple con su
              justificación. Tú revisas y apruebas cada propuesta.
            </p>
          </div>
          {porRevisar > 0 && (
            <span className="text-sm font-medium text-accent" role="status">
              {porRevisar} {porRevisar === 1 ? 'propuesta' : 'propuestas'} por revisar
            </span>
          )}
          <button
            type="button"
            className="button-primary"
            disabled={ocupado}
            onClick={() => setAsistenteAbierto(true)}
          >
            <Sparkles size={16} aria-hidden="true" /> Proponer respuestas con IA
          </button>
        </section>
      )}

      {asistenteAbierto && (
        <VentanaAsistente
          sinResponder={sinResponder}
          total={items.length}
          analizando={analizando}
          onAnalizar={(alcance) => void proponer(alcance)}
          onCerrar={() => setAsistenteAbierto(false)}
        />
      )}

      {itemPanel && filaPanel && propuestaPanel && (
        <PanelJustificacion
          item={itemPanel}
          propuesta={propuestaPanel}
          valorActual={filaPanel.valor}
          pendiente={filaPanel.pendiente !== null}
          revisadoPor={filaPanel.revisadoPor}
          editable={canWrite}
          onAceptar={() => {
            aceptarPropuesta(itemPanel.id)
            setPanelItemId(null)
          }}
          onDescartar={() => {
            descartarPropuesta(itemPanel.id)
            setPanelItemId(null)
          }}
          onCerrar={() => setPanelItemId(null)}
        />
      )}

      <div className="space-y-4">
        {norma.apartados.map((apartado) => {
          // El avance del apartado se calcula sobre el borrador en pantalla, antes de guardar.
          const valores = apartado.items.map((item) => filas[item.id]?.valor ?? null)
          const respondidos = valores.filter((valor) => valor !== null).length
          const avance = calcularResumen(valores)
          const propuestasApartado = apartado.items.filter(
            (item) => filas[item.id]?.pendiente,
          ).length
          const expandido = abierto === apartado.id
          return (
            <section
              key={apartado.id}
              className={`card overflow-hidden p-0 transition-shadow ${expandido ? 'border-ink/30' : ''}`}
            >
              <h2 className="font-sans">
                <button
                  type="button"
                  id={`apartado-${apartado.id}`}
                  aria-expanded={expandido}
                  aria-controls={`contenido-apartado-${apartado.id}`}
                  onClick={() => setAbierto(expandido ? null : apartado.id)}
                  className="flex w-full flex-wrap items-center gap-x-5 gap-y-3 px-6 py-5 text-left transition-colors hover:bg-paper-deep/60"
                >
                  <span className="w-14 shrink-0 font-display text-3xl leading-none text-accent">
                    {apartado.codigo}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-xl leading-tight text-ink">
                      {apartado.nombre}
                    </span>
                    <span className="mt-1 block text-xs text-ink-soft">
                      {respondidos} de {apartado.items.length} ítems respondidos
                      {propuestasApartado > 0 && (
                        <span className="ml-2 font-medium text-accent">
                          · {propuestasApartado} propuestas de la IA por revisar
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span
                      className="hidden h-1.5 w-28 overflow-hidden rounded-full bg-line sm:block"
                      aria-hidden="true"
                    >
                      <span
                        className="block h-full rounded-full bg-accent transition-[width]"
                        style={{ width: `${avance.porcentaje}%` }}
                      />
                    </span>
                    <span className="w-12 text-right text-sm font-medium text-ink">
                      {avance.porcentaje}%
                    </span>
                    <StatusBadge status={avance.estado} />
                  </span>
                  <ChevronDown
                    size={20}
                    aria-hidden="true"
                    className={`shrink-0 text-ink-soft transition-transform ${expandido ? 'rotate-180' : ''}`}
                  />
                </button>
              </h2>
              {expandido && (
                <div
                  id={`contenido-apartado-${apartado.id}`}
                  role="region"
                  aria-labelledby={`apartado-${apartado.id}`}
                  className="space-y-3 border-t border-line bg-paper/40 px-4 py-4 sm:px-6"
                >
                  {apartado.items.map((item) => {
                    const fila = filas[item.id] as Fila | undefined
                    if (!fila) return null
                    return (
                      <ItemChecklist
                        key={item.id}
                        item={item}
                        fila={fila}
                        editable={canWrite}
                        ocupado={ocupado}
                        subiendo={subiendoItemId === item.id}
                        onCambiar={(patch) => changed(item.id, patch)}
                        onElegir={(valor) => elegirValor(item.id, valor)}
                        onAceptarPropuesta={() => aceptarPropuesta(item.id)}
                        onDescartarPropuesta={() => descartarPropuesta(item.id)}
                        onVerJustificacion={() => setPanelItemId(item.id)}
                        onAgregarEnlace={(ruta, descripcion) =>
                          agregarEvidencia(item.id, { tipo: 'enlace', ruta, descripcion })
                        }
                        onQuitarEvidencia={(indice) => quitarEvidencia(item.id, indice)}
                        onSubirArchivo={(archivo) => void subirArchivo(item.id, archivo)}
                      />
                    )
                  })}
                </div>
              )}
            </section>
          )
        })}
      </div>

      {canWrite && (
        <div
          data-tour="guardar"
          className="sticky bottom-4 z-20 mt-8 flex flex-wrap items-center gap-3 rounded-editorial border border-line bg-paper/95 px-4 py-3 shadow-lg backdrop-blur"
        >
          {errorOperacion && (
            <div className="w-full">
              <ErrorMessage message={errorOperacion} />
            </div>
          )}
          <p className="mr-auto text-sm" role="status">
            {busy ? (
              <span className="text-ink-soft">Guardando…</span>
            ) : porRevisar > 0 ? (
              <span id="aviso-propuestas" className="font-medium text-accent">
                ● {porRevisar} {porRevisar === 1 ? 'propuesta' : 'propuestas'} de la IA por revisar
                antes de finalizar
              </span>
            ) : cambiosPendientes ? (
              <span className="font-medium text-warning">● Tienes cambios sin guardar</span>
            ) : (
              <span className="text-ink-soft">Todo guardado</span>
            )}
          </p>
          <button
            type="button"
            className="button-secondary"
            onClick={() => guardar(false)}
            disabled={ocupado}
          >
            <Save size={16} aria-hidden="true" /> Guardar respuestas
          </button>
          <button
            type="button"
            className="button-primary"
            onClick={() => guardar(true)}
            disabled={ocupado || porRevisar > 0}
            aria-describedby={porRevisar > 0 ? 'aviso-propuestas' : undefined}
          >
            <Check size={16} aria-hidden="true" /> Finalizar y registrar
          </button>
        </div>
      )}

      <section className="mt-12" aria-labelledby="brechas">
        <h2 id="brechas" className="mb-4 text-3xl">
          Brechas pendientes
        </h2>
        {brechas.length === 0 ? (
          <p className="text-sm text-ink-soft">Sin brechas registradas.</p>
        ) : (
          <div
            className="card overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label="Tabla desplazable de brechas"
          >
            <table className="w-full text-left text-sm" aria-labelledby="brechas">
              <thead>
                <tr className="border-b border-line text-xs uppercase tracking-wider text-ink-soft">
                  <th scope="col" className="pb-2 pr-4">
                    Ítem
                  </th>
                  <th scope="col" className="pb-2 pr-4">
                    Brecha
                  </th>
                  <th scope="col" className="pb-2">
                    Acción de mejora
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {brechas.map((brecha) => (
                  <tr key={brecha.itemId}>
                    <td className="py-3 pr-4 text-accent">{brecha.codigo}</td>
                    <td className="py-3 pr-4">{brecha.enunciado}</td>
                    <td className="py-3 text-ink-soft">{brecha.accionMejora}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <AccionesCorrectivas
        evaluacionId={evaluacion.id}
        organizacionId={evaluacion.organizacionId}
        brechas={brechas}
        respuestas={detalle.respuestas}
        onActualizado={recargar}
      />

      <section className="mt-12" aria-labelledby="historial">
        <h2 id="historial" className="mb-4 text-3xl">
          Historial de evaluaciones
        </h2>
        {historial.length === 0 ? (
          <p className="text-sm text-ink-soft">Aún no hay registros en el historial.</p>
        ) : (
          <ol className="space-y-3 border-l-2 border-line pl-6">
            {historial.map((entrada) => (
              <li key={entrada.id} className="relative">
                <span
                  className="absolute -left-[31px] top-1 size-3 rounded-full bg-accent"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium">
                  {entrada.porcentaje}% · {STATUS_LABELS[entrada.estado]}
                </p>
                <p className="text-xs text-ink-soft">
                  {new Date(entrada.fecha).toLocaleString('es-EC')}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  )
}

// Cada respuesta tiene su color e icono para distinguirla de un vistazo.
const ESTILO_RESPUESTA: Record<AnswerValue, { icono: LucideIcon; activo: string; borde: string }> =
  {
    C: { icono: Check, activo: 'border-success bg-success text-white', borde: 'border-l-success' },
    P: { icono: Contrast, activo: 'border-warning bg-warning text-ink', borde: 'border-l-warning' },
    NC: { icono: X, activo: 'border-danger bg-danger text-white', borde: 'border-l-danger' },
    NA: {
      icono: Minus,
      activo: 'border-ink-soft bg-ink-soft text-white',
      borde: 'border-l-ink-soft',
    },
  }

const formatearFecha = (fecha: string) =>
  fecha ? new Date(`${fecha}T00:00:00`).toLocaleDateString('es-EC') : 'sin fecha'

function ItemChecklist({
  item,
  fila,
  editable,
  ocupado,
  subiendo,
  onCambiar,
  onElegir,
  onAceptarPropuesta,
  onDescartarPropuesta,
  onVerJustificacion,
  onAgregarEnlace,
  onQuitarEvidencia,
  onSubirArchivo,
}: {
  item: ItemVerificacion
  fila: Fila
  editable: boolean
  ocupado: boolean
  subiendo: boolean
  onCambiar: (patch: Partial<Fila>) => void
  onElegir: (valor: AnswerValue) => void
  onAceptarPropuesta: () => void
  onDescartarPropuesta: () => void
  onVerJustificacion: () => void
  onAgregarEnlace: (ruta: string, descripcion: string) => void
  onQuitarEvidencia: (indice: number) => void
  onSubirArchivo: (archivo: File) => void
}) {
  // Responsable, fecha, observación y evidencias quedan plegados para que la lista sea corta.
  const [detalles, setDetalles] = useState(false)
  const [enlaceAbierto, setEnlaceAbierto] = useState(false)
  const [enlace, setEnlace] = useState({ ruta: '', descripcion: '' })
  const sinResponder = fila.valor === null
  const bloqueado = !editable || ocupado
  const idDetalles = `detalles-item-${item.id}`
  const pendiente = fila.pendiente
  // Rastro de una propuesta ya revisada: aceptada tal cual o reemplazada por el evaluador.
  const revisada = !pendiente && fila.propuesta && fila.valor ? fila.propuesta : null

  const guardarEnlace = (event: React.FormEvent) => {
    event.preventDefault()
    const ruta = enlace.ruta.trim()
    if (!/^https?:\/\/\S+\.\S+/i.test(ruta)) return
    onAgregarEnlace(ruta, enlace.descripcion.trim())
    setEnlace({ ruta: '', descripcion: '' })
    setEnlaceAbierto(false)
  }

  return (
    <article
      className={`rounded-editorial border border-l-4 bg-white/80 p-4 ${
        pendiente ? 'border-dashed border-accent/60' : 'border-line'
      } ${fila.valor ? ESTILO_RESPUESTA[fila.valor].borde : 'border-l-line'}`}
      aria-labelledby={`item-${item.id}`}
    >
      <p id={`item-${item.id}`} className="text-sm font-medium leading-snug text-ink">
        <span className="mr-2 font-semibold text-accent">{item.codigo}</span>
        {item.enunciado}
      </p>
      <dl className="mt-3 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[11rem_1fr]">
        <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-soft">
          <FileText size={14} aria-hidden="true" /> Evidencia esperada
        </dt>
        <dd className="text-ink">{item.productoEsperado}</dd>
        <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-soft">
          <Users size={14} aria-hidden="true" /> Responsables
        </dt>
        <dd className="flex flex-wrap gap-1.5">
          {separarRoles(item.rolResponsable).map((rol) => (
            <span
              key={rol}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper-deep px-2.5 py-0.5 text-xs text-ink"
            >
              <strong className="text-accent">{rol}</strong>
              {BASIC_PROFILE_ROLE_LABELS[rol as BasicProfileRole]}
            </span>
          ))}
        </dd>
      </dl>

      {pendiente && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-editorial bg-accent-wash/70 px-3 py-2 text-xs">
          <Sparkles size={14} aria-hidden="true" className="text-accent" />
          <span className="text-ink">Propuesta de la IA:</span>
          <EtiquetaValor valor={pendiente.valor} />
          <span className="text-ink-soft">confianza {pendiente.confianza}</span>
          <span className="ml-auto flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onVerJustificacion}
              className="inline-flex items-center gap-1 rounded-editorial px-2 py-1 font-medium text-accent hover:underline"
              aria-label={`Ver por qué la IA propone ${ANSWER_LABELS[pendiente.valor]} en ${item.codigo}`}
            >
              <Sparkles size={14} aria-hidden="true" /> ¿Por qué?
            </button>
            {editable && (
              <>
                <button
                  type="button"
                  disabled={bloqueado}
                  onClick={onDescartarPropuesta}
                  className="rounded-editorial border border-line bg-white px-2 py-1 text-ink-soft hover:border-ink hover:text-ink disabled:opacity-60"
                >
                  Descartar
                </button>
                <button
                  type="button"
                  disabled={bloqueado}
                  onClick={onAceptarPropuesta}
                  className="inline-flex items-center gap-1 rounded-editorial bg-accent px-2 py-1 font-medium text-white hover:opacity-90 disabled:opacity-60"
                >
                  <Check size={14} aria-hidden="true" /> Aceptar
                </button>
              </>
            )}
          </span>
        </div>
      )}

      <div
        className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"
        role="group"
        aria-label={`Respuesta para ${item.codigo}`}
      >
        {ANSWER_VALUES.map((valor) => {
          const { icono: Icono, activo } = ESTILO_RESPUESTA[valor]
          const elegido = fila.valor === valor
          const propuesto = pendiente?.valor === valor && !elegido
          return (
            <button
              key={valor}
              type="button"
              disabled={bloqueado}
              aria-pressed={elegido}
              onClick={() => onElegir(valor)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-editorial border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-60 ${
                elegido
                  ? activo
                  : propuesto
                    ? 'border-dashed border-accent bg-accent-wash text-ink'
                    : 'border-line bg-white text-ink-soft hover:border-ink hover:text-ink'
              }`}
            >
              <Icono size={14} aria-hidden="true" />
              {ANSWER_LABELS[valor]}
            </button>
          )
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-ink-soft">
        {sinResponder ? (
          <span>
            {editable
              ? 'Marca una respuesta, o adjunta evidencias y pide una propuesta a la IA.'
              : 'Sin responder.'}
          </span>
        ) : (
          <span>
            Responsable: <span className="text-ink">{fila.responsable || '—'}</span> ·{' '}
            {formatearFecha(fila.fecha)} ·{' '}
            {fila.evidencias.length === 0
              ? 'sin evidencias'
              : `${fila.evidencias.length} ${fila.evidencias.length === 1 ? 'evidencia' : 'evidencias'}`}
            {fila.observacion && ' · con observación'}
            {revisada && (
              <>
                {' · '}
                <button
                  type="button"
                  onClick={onVerJustificacion}
                  className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                >
                  <Sparkles size={12} aria-hidden="true" />
                  {revisada.valor === fila.valor
                    ? `IA aprobada${fila.revisadoPor ? ` por ${fila.revisadoPor}` : ''}`
                    : `La IA propuso ${ANSWER_LABELS[revisada.valor]}`}
                </button>
              </>
            )}
          </span>
        )}
        {(editable || !sinResponder) && (
          <button
            type="button"
            aria-expanded={detalles}
            aria-controls={idDetalles}
            onClick={() => setDetalles(!detalles)}
            className="inline-flex items-center gap-1 rounded-editorial px-2 font-medium text-ink hover:text-accent"
          >
            {detalles ? 'Ocultar detalles' : 'Detalles y evidencias'}
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={`transition-transform ${detalles ? 'rotate-180' : ''}`}
            />
          </button>
        )}
      </div>

      {detalles && (editable || !sinResponder) && (
        <div
          id={idDetalles}
          className="mt-3 grid gap-3 rounded-editorial bg-paper-deep/60 p-3 text-xs sm:grid-cols-2"
        >
          <div>
            <label className="label-caps mb-1 block" htmlFor={`resp-${item.id}`}>
              Responsable
            </label>
            <input
              id={`resp-${item.id}`}
              className="field text-xs"
              value={fila.responsable}
              disabled={bloqueado}
              onChange={(event) => onCambiar({ responsable: event.target.value })}
            />
          </div>
          <div>
            <label className="label-caps mb-1 block" htmlFor={`fecha-${item.id}`}>
              Fecha
            </label>
            <input
              id={`fecha-${item.id}`}
              type="date"
              className="field text-xs"
              value={fila.fecha}
              disabled={bloqueado}
              onChange={(event) => onCambiar({ fecha: event.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label-caps mb-1 block" htmlFor={`obs-${item.id}`}>
              Observación
            </label>
            <textarea
              id={`obs-${item.id}`}
              className="field min-h-16 text-xs"
              value={fila.observacion}
              disabled={bloqueado}
              onChange={(event) => onCambiar({ observacion: event.target.value })}
            />
          </div>

          <div className="sm:col-span-2">
            <p className="label-caps mb-1">Evidencias</p>
            {fila.evidencias.length === 0 ? (
              <p className="text-ink-soft">Aún no hay evidencias adjuntas.</p>
            ) : (
              <ul className="divide-y divide-line rounded-editorial border border-line bg-white">
                {fila.evidencias.map((evidencia, indice) => {
                  const esArchivo = evidencia.tipo === 'archivo'
                  const titulo = evidencia.descripcion || (esArchivo ? 'Archivo adjunto' : 'Enlace')
                  const archivo = evidencia.ruta.split('/').pop()
                  const destino =
                    esArchivo && archivo
                      ? `/api/evidencias/${encodeURIComponent(archivo)}`
                      : /^https?:\/\//i.test(evidencia.ruta)
                        ? evidencia.ruta
                        : undefined
                  const Icono = esArchivo ? Paperclip : Link2
                  return (
                    <li
                      key={evidencia.id ?? JSON.stringify(evidencia)}
                      className="flex items-center justify-between gap-2 px-3 py-2"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Icono size={14} aria-hidden="true" className="shrink-0 text-ink-soft" />
                        {destino ? (
                          <a
                            className="truncate text-ink underline"
                            href={destino}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {titulo}
                          </a>
                        ) : (
                          <span className="truncate">{titulo}</span>
                        )}
                      </span>
                      {editable && (
                        <button
                          type="button"
                          className="inline-flex size-9 shrink-0 items-center justify-center text-ink-soft hover:text-danger disabled:opacity-50"
                          aria-label={`Quitar evidencia ${titulo}`}
                          disabled={bloqueado}
                          onClick={() => onQuitarEvidencia(indice)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}

            {editable && (
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-editorial border border-line bg-white px-3 text-xs text-ink hover:border-ink disabled:opacity-50"
                  aria-expanded={enlaceAbierto}
                  disabled={bloqueado}
                  onClick={() => setEnlaceAbierto(!enlaceAbierto)}
                >
                  <Link2 size={14} aria-hidden="true" /> Agregar enlace
                </button>
                <label
                  className={`inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-editorial border border-line bg-white px-3 text-xs text-ink hover:border-ink ${
                    bloqueado ? 'pointer-events-none opacity-50' : ''
                  }`}
                >
                  <Paperclip size={14} aria-hidden="true" />
                  {subiendo ? 'Subiendo archivo…' : 'Adjuntar archivo (máx. 5 MB)'}
                  <input
                    type="file"
                    className="sr-only"
                    accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx,.txt"
                    disabled={bloqueado}
                    onChange={(event) => {
                      const seleccionado = event.currentTarget.files?.[0]
                      event.currentTarget.value = ''
                      if (seleccionado) onSubirArchivo(seleccionado)
                    }}
                  />
                </label>
              </div>
            )}

            {editable && enlaceAbierto && (
              <Modal
                titulo={`Agregar enlace a ${item.codigo}`}
                descripcion="Pega la dirección del documento o carpeta que sirve de evidencia."
                onCerrar={() => setEnlaceAbierto(false)}
              >
                <form onSubmit={guardarEnlace} className="space-y-4">
                  <div>
                    <label className="label-caps mb-1 block" htmlFor={`enlace-ruta-${item.id}`}>
                      Dirección del enlace
                    </label>
                    <input
                      id={`enlace-ruta-${item.id}`}
                      type="url"
                      placeholder="https://…"
                      className="field"
                      value={enlace.ruta}
                      onChange={(event) => setEnlace({ ...enlace, ruta: event.target.value })}
                      maxLength={500}
                      required
                    />
                  </div>
                  <div>
                    <label
                      className="label-caps mb-1 block"
                      htmlFor={`enlace-descripcion-${item.id}`}
                    >
                      Descripción (opcional)
                    </label>
                    <input
                      id={`enlace-descripcion-${item.id}`}
                      placeholder="Acta de reunión del 10 de noviembre"
                      className="field"
                      value={enlace.descripcion}
                      onChange={(event) =>
                        setEnlace({ ...enlace, descripcion: event.target.value })
                      }
                      maxLength={300}
                    />
                  </div>
                  <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4">
                    <button
                      type="button"
                      className="button-secondary"
                      onClick={() => setEnlaceAbierto(false)}
                    >
                      Cancelar
                    </button>
                    <button type="submit" className="button-primary">
                      Agregar enlace
                    </button>
                  </div>
                </form>
              </Modal>
            )}
          </div>
        </div>
      )}
    </article>
  )
}
