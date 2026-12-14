// M6 · Reportes: una tarjeta por evaluación con descarga en PDF y XLSX.
import { useEffect, useState } from 'react'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import type { Evaluacion, Norma, Organizacion } from '@iso/shared'
import { api } from '../lib/api'
import { EmptyState, ErrorMessage, PageHeader } from '../components/ui'

export function Reportes() {
  const [evaluaciones, setEvaluaciones] = useState<Evaluacion[]>([])
  const [organizaciones, setOrganizaciones] = useState<Organizacion[]>([])
  const [normas, setNormas] = useState<Norma[]>([])
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    let vigente = true
    Promise.all([
      api<Evaluacion[]>('/api/evaluaciones'),
      api<Organizacion[]>('/api/organizaciones'),
      api<{ normas: Norma[] }>('/api/catalogo'),
    ])
      .then(([evals, orgs, catalogo]) => {
        if (!vigente) return
        setEvaluaciones(evals)
        setOrganizaciones(orgs)
        setNormas(catalogo.normas)
      })
      .catch((cause: unknown) => {
        if (vigente) setError(cause instanceof Error ? cause.message : 'Error al cargar')
      })
      .finally(() => {
        if (vigente) setCargando(false)
      })
    return () => {
      vigente = false
    }
  }, [])

  if (error) return <ErrorMessage message={error} />

  return (
    <>
      <PageHeader eyebrow="M6 · Reportes" title="Exportar resultados" />

      {cargando ? (
        <p className="text-ink-soft" role="status">
          Cargando reportes…
        </p>
      ) : evaluaciones.length === 0 ? (
        <EmptyState message="No hay evaluaciones para exportar." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {evaluaciones.map((evaluacion) => {
            const organizacion = organizaciones.find(
              (item) => item.id === evaluacion.organizacionId,
            )
            const norma = normas.find((item) => item.id === evaluacion.normaId)
            return (
              <article key={evaluacion.id} className="card flex flex-col justify-between">
                <div>
                  <p className="label-caps text-accent">{norma?.codigo}</p>
                  <h2 className="mt-2 text-2xl">{organizacion?.nombre}</h2>
                  <p className="mt-1 text-sm text-ink-soft">
                    {evaluacion.fecha} · {evaluacion.porcentaje}% de cumplimiento
                  </p>
                </div>
                <div className="mt-6 flex gap-3 border-t border-line pt-4">
                  <a className="button-secondary" href={`/api/reportes/${evaluacion.id}/pdf`}>
                    <FileText size={16} aria-hidden="true" /> PDF
                  </a>
                  <a className="button-primary" href={`/api/reportes/${evaluacion.id}/xlsx`}>
                    <FileSpreadsheet size={16} aria-hidden="true" /> XLSX
                  </a>
                  <a
                    className="inline-flex items-center gap-1 px-2 text-xs text-ink-soft hover:text-accent"
                    href={`/api/reportes/${evaluacion.id}/datos`}
                  >
                    Ver datos <Download size={14} aria-hidden="true" />
                  </a>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <section className="mt-12 max-w-3xl border-t border-line pt-6 text-sm text-ink-soft">
        <h2 className="mb-2 text-2xl text-ink">Contenido de los reportes</h2>
        <p>
          Cada archivo incluye la organización, el perfil objetivo, la norma evaluada, la fecha, el
          responsable, el porcentaje calculado con la fórmula de la guía, el detalle de los ítems,
          las evidencias registradas y la lista de brechas con acciones de mejora.
        </p>
      </section>
    </>
  )
}
