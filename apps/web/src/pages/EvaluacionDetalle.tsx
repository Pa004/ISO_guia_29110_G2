import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check, Save } from 'lucide-react'
import {
  ANSWER_LABELS,
  ANSWER_VALUES,
  describirRoles,
  STATUS_INTERPRETATIONS,
  STATUS_LABELS,
  type AnswerValue,
  type Brecha,
  type Evaluacion,
  type Evidencia,
  type EvidenciaNueva,
  type Norma,
  type Respuesta,
  type ResumenCalculo,
} from '@iso/shared'
import { api } from '../lib/api'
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
}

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
    }
  }
  return filas
}

export function EvaluacionDetalle() {
  const { id } = useParams()
  const { canWrite } = useAuth()
  const [detalle, setDetalle] = useState<Detalle | null>(null)
  const [filas, setFilas] = useState<Record<number, Fila>>({})
  const [error, setError] = useState('')
  const [errorOperacion, setErrorOperacion] = useState('')
  const [guardado, setGuardado] = useState('')
  const [busy, setBusy] = useState(false)
  const [subiendoItemId, setSubiendoItemId] = useState<number | null>(null)
  const ocupado = busy || subiendoItemId !== null

  useEffect(() => {
    let vigente = true
    api<Detalle>(`/api/evaluaciones/${id}`)
      .then((data) => {
        if (!vigente) return
        setDetalle(data)
        setFilas(prepararFilas(data))
        setError('')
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
    setFilas((actual) => ({
      ...actual,
      [itemId]: { ...(actual[itemId] as Fila), ...patch },
    }))
  }

  const agregarEvidencia = (itemId: number, nueva: EvidenciaNueva) => {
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

  const agregarEnlace = (itemId: number, event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formulario = event.currentTarget
    const datos = new FormData(formulario)
    const ruta = String(datos.get('enlace') ?? '').trim()
    if (!ruta || ocupado) return

    const descripcion = String(datos.get('descripcion') ?? '').trim()
    agregarEvidencia(itemId, { tipo: 'enlace', ruta, descripcion })
    formulario.reset()
  }

  const quitarEvidencia = (itemId: number, indice: number) => {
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
      setDetalle(actualizado)
      setFilas(prepararFilas(actualizado))
      setGuardado(
        finalizar ? 'Evaluación finalizada y registrada en el historial.' : 'Respuestas guardadas.',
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

  if (error) return <ErrorMessage message={error} />
  if (!detalle)
    return (
      <p className="p-10 text-ink-soft" role="status">
        Cargando evaluación…
      </p>
    )

  const { evaluacion, norma, resumen, brechas, historial } = detalle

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
        <p className="mb-4 text-sm text-ink-soft" role="status">
          Estás en modo consulta: puedes revisar la evaluación pero no modificarla.
        </p>
      )}

      <div className="space-y-5">
        {norma.apartados.map((apartado) => (
          <section key={apartado.id} className="card" aria-labelledby={`apartado-${apartado.id}`}>
            <div className="mb-4 flex items-baseline gap-3 border-b border-line pb-3">
              <span className="font-display text-2xl text-accent">{apartado.codigo}</span>
              <h2 id={`apartado-${apartado.id}`} className="text-xl">
                {apartado.nombre}
              </h2>
            </div>
            <div className="space-y-5">
              {apartado.items.map((item) => {
                const fila = filas[item.id] as Fila | undefined
                if (!fila) return null
                const sinResponder = fila.valor === null
                const detallesDeshabilitados = !canWrite || sinResponder || ocupado
                return (
                  <div key={item.id} className="grid gap-3 lg:grid-cols-[1fr_320px]">
                    <div>
                      <p className="text-sm font-medium">
                        <span className="mr-2 text-accent">{item.codigo}</span>
                        {item.enunciado}
                      </p>
                      <p className="mt-1 text-xs text-ink-soft">
                        Evidencia esperada: {item.productoEsperado} · Rol:{' '}
                        {describirRoles(item.rolResponsable)}
                      </p>
                      <div
                        className="mt-3 flex flex-wrap gap-1"
                        role="group"
                        aria-label={`Respuesta para ${item.codigo}`}
                      >
                        {ANSWER_VALUES.map((valor) => (
                          <button
                            key={valor}
                            type="button"
                            disabled={!canWrite || ocupado}
                            aria-pressed={fila.valor === valor}
                            onClick={() => changed(item.id, { valor })}
                            className={`rounded-editorial border px-3 py-1 text-xs font-medium transition-colors ${
                              fila.valor === valor
                                ? 'border-ink bg-ink text-paper'
                                : 'border-line text-ink-soft hover:border-ink hover:text-ink'
                            } disabled:opacity-50`}
                          >
                            {ANSWER_LABELS[valor]}
                          </button>
                        ))}
                      </div>
                      {sinResponder && <p className="mt-2 text-xs text-ink-soft">Sin responder</p>}
                    </div>
                    <div className="grid min-w-0 grid-cols-2 gap-2 text-xs">
                      <div>
                        <label className="label-caps mb-1 block" htmlFor={`resp-${item.id}`}>
                          Responsable
                        </label>
                        <input
                          id={`resp-${item.id}`}
                          className="field min-h-11 text-xs"
                          value={fila.responsable}
                          disabled={detallesDeshabilitados}
                          onChange={(event) =>
                            changed(item.id, { responsable: event.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label className="label-caps mb-1 block" htmlFor={`fecha-${item.id}`}>
                          Fecha
                        </label>
                        <input
                          id={`fecha-${item.id}`}
                          type="date"
                          className="field min-h-11 text-xs"
                          value={fila.fecha}
                          disabled={detallesDeshabilitados}
                          onChange={(event) => changed(item.id, { fecha: event.target.value })}
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="label-caps mb-1 block" htmlFor={`obs-${item.id}`}>
                          Observación
                        </label>
                        <input
                          id={`obs-${item.id}`}
                          className="field min-h-11 text-xs"
                          value={fila.observacion}
                          disabled={detallesDeshabilitados}
                          onChange={(event) =>
                            changed(item.id, { observacion: event.target.value })
                          }
                        />
                      </div>
                      {fila.evidencias.length > 0 && (
                        <ul
                          className="col-span-2 divide-y divide-line"
                          aria-label={`Evidencias de ${item.codigo}`}
                        >
                          {fila.evidencias.map((evidencia, indice) => {
                            const esArchivo = evidencia.tipo === 'archivo'
                            const titulo =
                              evidencia.descripcion || (esArchivo ? 'Archivo adjunto' : 'Enlace')
                            const archivo = evidencia.ruta.split('/').pop()
                            const enlace =
                              esArchivo && archivo
                                ? `/api/evidencias/${encodeURIComponent(archivo)}`
                                : /^https?:\/\//i.test(evidencia.ruta)
                                  ? evidencia.ruta
                                  : undefined

                            return (
                              <li
                                key={evidencia.id ?? JSON.stringify(evidencia)}
                                className="flex items-start justify-between gap-2 py-2"
                              >
                                <div className="min-w-0 break-words">
                                  <p className="font-medium">{titulo}</p>
                                  {enlace ? (
                                    <a
                                      className="inline-block text-ink-soft underline"
                                      href={enlace}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      {esArchivo ? 'Ver archivo adjunto' : evidencia.ruta}
                                    </a>
                                  ) : (
                                    <p className="text-ink-soft">{evidencia.ruta}</p>
                                  )}
                                </div>
                                {canWrite && (
                                  <button
                                    type="button"
                                    className="shrink-0 px-2 text-ink-soft hover:text-danger disabled:opacity-50"
                                    aria-label={`Quitar evidencia ${titulo}`}
                                    disabled={detallesDeshabilitados}
                                    onClick={() => quitarEvidencia(item.id, indice)}
                                  >
                                    Quitar
                                  </button>
                                )}
                              </li>
                            )
                          })}
                        </ul>
                      )}
                      {canWrite && !sinResponder && (
                        <>
                          <form
                            className="col-span-2"
                            onSubmit={(event) => agregarEnlace(item.id, event)}
                          >
                            <fieldset className="space-y-2" disabled={ocupado}>
                              <div>
                                <label className="label-caps mb-1 block" htmlFor={`ev-${item.id}`}>
                                  Enlace de evidencia
                                </label>
                                <input
                                  id={`ev-${item.id}`}
                                  name="enlace"
                                  type="url"
                                  maxLength={500}
                                  required
                                  className="field min-h-11 text-xs"
                                />
                              </div>
                              <div>
                                <label
                                  className="label-caps mb-1 block"
                                  htmlFor={`descripcion-${item.id}`}
                                >
                                  Descripción del enlace (opcional)
                                </label>
                                <input
                                  id={`descripcion-${item.id}`}
                                  name="descripcion"
                                  maxLength={300}
                                  className="field min-h-11 text-xs"
                                />
                              </div>
                              <button type="submit" className="button-secondary text-xs">
                                Añadir enlace
                              </button>
                            </fieldset>
                          </form>
                          <div className="col-span-2">
                            <label className="label-caps mb-1 block" htmlFor={`archivo-${item.id}`}>
                              Adjuntar archivo (PDF, imagen o documento, máx. 5 MB)
                            </label>
                            <input
                              id={`archivo-${item.id}`}
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx,.txt"
                              className="field min-h-11 text-xs"
                              disabled={ocupado}
                              onChange={(event) => {
                                const archivo = event.currentTarget.files?.[0]
                                event.currentTarget.value = ''
                                if (archivo) void subirArchivo(item.id, archivo)
                              }}
                            />
                            {subiendoItemId === item.id && (
                              <p className="mt-2" role="status">
                                Subiendo archivo…
                              </p>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        ))}
      </div>

      {canWrite && (
        <div className="sticky bottom-4 mt-8 flex flex-wrap items-center gap-3 rounded-editorial border border-line bg-paper/95 p-4 backdrop-blur">
          {errorOperacion && (
            <div className="w-full">
              <ErrorMessage message={errorOperacion} />
            </div>
          )}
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
            disabled={ocupado}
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
