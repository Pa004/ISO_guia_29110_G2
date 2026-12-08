import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check, Save } from 'lucide-react'
import {
  ANSWER_LABELS,
  ANSWER_VALUES,
  STATUS_INTERPRETATIONS,
  STATUS_LABELS,
  type AnswerValue,
  type Brecha,
  type Evaluacion,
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
  evidencias: Array<{
    id: number
    respuestaId: number
    tipo: 'archivo' | 'enlace'
    ruta: string
    descripcion: string
  }>
  historial: Historial[]
  brechas: Brecha[]
}

interface Fila {
  valor: AnswerValue | null
  observacion: string
  responsable: string
  fecha: string
  evidencia: string
  tipo: 'archivo' | 'enlace'
}

const hoy = () => new Date().toISOString().slice(0, 10)

export function EvaluacionDetalle() {
  const { id } = useParams()
  const { canWrite } = useAuth()
  const [detalle, setDetalle] = useState<Detalle | null>(null)
  const [filas, setFilas] = useState<Record<number, Fila>>({})
  const [error, setError] = useState('')
  const [guardado, setGuardado] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<Detalle>(`/api/evaluaciones/${id}`)
      .then((data) => {
        setDetalle(data)
        const inicial: Record<number, Fila> = {}
        for (const item of data.norma.apartados.flatMap((apartado) => apartado.items)) {
          const respuesta = data.respuestas.find((respuesta) => respuesta.itemId === item.id)
          const evidencia = respuesta
            ? data.evidencias.find((entrada) => entrada.respuestaId === respuesta.id)
            : undefined
          inicial[item.id] = {
            valor: respuesta?.valor ?? null,
            observacion: respuesta?.observacion ?? '',
            responsable: respuesta?.responsable ?? item.rolResponsable,
            fecha: respuesta?.fecha ?? hoy(),
            evidencia: evidencia?.ruta ?? '',
            tipo: evidencia?.tipo ?? 'enlace',
          }
        }
        setFilas(inicial)
      })
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : 'Error al cargar la evaluación'),
      )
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

  const subirArchivo = async (itemId: number, archivo: File) => {
    setError('')
    const cuerpo = new FormData()
    cuerpo.append('archivo', archivo)
    try {
      const evidencia = await api<{ tipo: 'archivo'; ruta: string; descripcion: string }>(
        '/api/evidencias',
        { method: 'POST', body: cuerpo },
      )
      changed(itemId, { evidencia: evidencia.ruta, tipo: 'archivo' })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo adjuntar el archivo')
    }
  }

  const guardar = async (finalizar = false) => {
    if (!detalle) return
    setBusy(true)
    setError('')
    setGuardado('')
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
            evidencias: fila.evidencia.trim()
              ? [
                  {
                    tipo: fila.tipo,
                    ruta: fila.evidencia.trim(),
                    descripcion: 'Evidencia de cumplimiento',
                  },
                ]
              : [],
          },
        ]
      })
      await api(`/api/evaluaciones/${id}/respuestas`, {
        method: 'PUT',
        body: JSON.stringify({ respuestas }),
      })
      if (finalizar) {
        await api(`/api/evaluaciones/${id}/finalizar`, { method: 'POST' })
      }
      const actualizado = await api<Detalle>(`/api/evaluaciones/${id}`)
      setDetalle(actualizado)
      setGuardado(
        finalizar ? 'Evaluación finalizada y registrada en el historial.' : 'Respuestas guardadas.',
      )
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar')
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
                const detallesDeshabilitados = !canWrite || sinResponder
                return (
                  <div key={item.id} className="grid gap-3 lg:grid-cols-[1fr_320px]">
                    <div>
                      <p className="text-sm font-medium">
                        <span className="mr-2 text-accent">{item.codigo}</span>
                        {item.enunciado}
                      </p>
                      <p className="mt-1 text-xs text-ink-soft">
                        Evidencia esperada: {item.productoEsperado} · Rol: {item.rolResponsable}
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
                            disabled={!canWrite}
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
                    <div className="grid grid-cols-2 gap-2 text-xs">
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
                      <div>
                        <label className="label-caps mb-1 block" htmlFor={`ev-${item.id}`}>
                          Evidencia (enlace o ruta)
                        </label>
                        <input
                          id={`ev-${item.id}`}
                          className="field min-h-11 text-xs"
                          value={fila.evidencia}
                          disabled={detallesDeshabilitados}
                          onChange={(event) => changed(item.id, { evidencia: event.target.value })}
                        />
                      </div>
                      <div>
                        <label className="label-caps mb-1 block" htmlFor={`tipo-${item.id}`}>
                          Tipo
                        </label>
                        <select
                          id={`tipo-${item.id}`}
                          className="field min-h-11 text-xs"
                          value={fila.tipo}
                          disabled={detallesDeshabilitados}
                          onChange={(event) =>
                            changed(item.id, { tipo: event.target.value as Fila['tipo'] })
                          }
                        >
                          <option value="enlace">Enlace</option>
                          <option value="archivo">Archivo</option>
                        </select>
                      </div>
                      <div className="col-span-2">
                        <label className="label-caps mb-1 block" htmlFor={`archivo-${item.id}`}>
                          Adjuntar archivo (PDF, imagen o documento, máx. 5 MB)
                        </label>
                        <input
                          id={`archivo-${item.id}`}
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx,.txt"
                          className="field min-h-11 text-xs"
                          disabled={detallesDeshabilitados}
                          onChange={(event) => {
                            const archivo = event.target.files?.[0]
                            if (archivo) void subirArchivo(item.id, archivo)
                          }}
                        />
                        {fila.tipo === 'archivo' && fila.evidencia && (
                          <a
                            className="mt-1 inline-block text-xs text-ink underline"
                            href={`/api/evidencias/${fila.evidencia.split('/').pop()}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Ver archivo adjunto
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        ))}
      </div>

      {canWrite && (
        <div className="sticky bottom-4 mt-8 flex flex-wrap gap-3 rounded-editorial border border-line bg-paper/95 p-4 backdrop-blur">
          <button
            type="button"
            className="button-secondary"
            onClick={() => guardar(false)}
            disabled={busy}
          >
            <Save size={16} aria-hidden="true" /> Guardar respuestas
          </button>
          <button
            type="button"
            className="button-primary"
            onClick={() => guardar(true)}
            disabled={busy}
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
