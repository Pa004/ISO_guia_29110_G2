import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Plus } from 'lucide-react'
import type { Evaluacion, Norma, Organizacion } from '@iso/shared'
import { STATUS_LABELS } from '@iso/shared'
import { api } from '../lib/api'
import { EmptyState, ErrorMessage, PageHeader, StatusBadge } from '../components/ui'

interface Datos {
  organizaciones: Organizacion[]
  evaluaciones: Evaluacion[]
  normas: Norma[]
}

export function Evaluaciones() {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState('')
  const [nombre, setNombre] = useState('')
  const [personas, setPersonas] = useState('6')
  const [perfil, setPerfil] = useState('Básico')
  const [organizacionId, setOrganizacionId] = useState('')
  const [normaId, setNormaId] = useState('')
  const [evaluador, setEvaluador] = useState('')

  const cargar = () => {
    Promise.all([
      api<Organizacion[]>('/api/organizaciones'),
      api<Evaluacion[]>('/api/evaluaciones'),
      api<{ normas: Norma[] }>('/api/catalogo'),
    ])
      .then(([organizaciones, evaluaciones, catalogo]) => {
        setDatos({ organizaciones, evaluaciones, normas: catalogo.normas })
        setOrganizacionId((actual) => actual || String(organizaciones[0]?.id ?? ''))
        setNormaId(
          (actual) =>
            actual ||
            String(
              catalogo.normas.find((norma) => norma.codigo === '29110-5-1-2')?.id ??
                catalogo.normas[0]?.id ??
                '',
            ),
        )
      })
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : 'Error al cargar'),
      )
  }

  useEffect(cargar, [])

  const crearOrganizacion = async (event: React.FormEvent) => {
    event.preventDefault()
    try {
      await api('/api/organizaciones', {
        method: 'POST',
        body: JSON.stringify({
          nombre,
          numeroPersonas: Number(personas),
          perfilObjetivo: perfil,
        }),
      })
      setNombre('')
      cargar()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo crear la organización')
    }
  }

  const crearEvaluacion = async (event: React.FormEvent) => {
    event.preventDefault()
    try {
      const creada = await api<{ id: number }>('/api/evaluaciones', {
        method: 'POST',
        body: JSON.stringify({
          organizacionId: Number(organizacionId),
          normaId: Number(normaId),
          evaluador,
        }),
      })
      window.location.href = `/evaluaciones/${creada.id}`
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo crear la evaluación')
    }
  }

  if (error) return <ErrorMessage message={error} />
  if (!datos)
    return (
      <p className="p-10 text-ink-soft" role="status">
        Cargando…
      </p>
    )

  return (
    <>
      <PageHeader eyebrow="M4 · Evaluaciones" title="Organizaciones y evaluaciones" />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card" aria-labelledby="nueva-org">
          <h2 id="nueva-org" className="mb-5 text-2xl">
            Registrar organización
          </h2>
          <form onSubmit={crearOrganizacion} className="space-y-4">
            <div>
              <label className="label-caps mb-1 block" htmlFor="org-nombre">
                Nombre
              </label>
              <input
                id="org-nombre"
                className="field"
                value={nombre}
                onChange={(event) => setNombre(event.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label-caps mb-1 block" htmlFor="org-personas">
                  Personas
                </label>
                <input
                  id="org-personas"
                  type="number"
                  min="1"
                  className="field"
                  value={personas}
                  onChange={(event) => setPersonas(event.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label-caps mb-1 block" htmlFor="org-perfil">
                  Perfil objetivo
                </label>
                <input
                  id="org-perfil"
                  className="field"
                  value={perfil}
                  onChange={(event) => setPerfil(event.target.value)}
                  required
                />
              </div>
            </div>
            <button type="submit" className="button-secondary">
              <Plus size={16} aria-hidden="true" /> Registrar
            </button>
          </form>
        </section>

        <section className="card" aria-labelledby="nueva-eval">
          <h2 id="nueva-eval" className="mb-5 text-2xl">
            Nueva evaluación
          </h2>
          <form onSubmit={crearEvaluacion} className="space-y-4">
            <div>
              <label className="label-caps mb-1 block" htmlFor="eval-org">
                Organización
              </label>
              <select
                id="eval-org"
                className="field"
                value={organizacionId}
                onChange={(event) => setOrganizacionId(event.target.value)}
                required
              >
                {datos.organizaciones.map((organizacion) => (
                  <option key={organizacion.id} value={organizacion.id}>
                    {organizacion.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-caps mb-1 block" htmlFor="eval-norma">
                Norma
              </label>
              <select
                id="eval-norma"
                className="field"
                value={normaId}
                onChange={(event) => setNormaId(event.target.value)}
                required
              >
                {datos.normas.map((norma) => (
                  <option key={norma.id} value={norma.id}>
                    {norma.codigo} · {norma.tituloResumido}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-caps mb-1 block" htmlFor="eval-evaluador">
                Evaluador
              </label>
              <input
                id="eval-evaluador"
                className="field"
                value={evaluador}
                onChange={(event) => setEvaluador(event.target.value)}
                placeholder="Nombre del evaluador"
                required
              />
            </div>
            <button type="submit" className="button-primary">
              Crear evaluación <ArrowUpRight size={16} aria-hidden="true" />
            </button>
          </form>
        </section>
      </div>

      <section className="mt-12" aria-labelledby="historial-eval">
        <h2 id="historial-eval" className="mb-4 text-3xl">
          Evaluaciones registradas
        </h2>
        {datos.evaluaciones.length === 0 ? (
          <EmptyState message="Aún no hay evaluaciones registradas." />
        ) : (
          <div
            className="card overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label="Tabla desplazable de evaluaciones"
          >
            <table className="w-full text-left text-sm" aria-labelledby="historial-eval">
              <thead>
                <tr className="border-b border-line text-xs uppercase tracking-wider text-ink-soft">
                  <th scope="col" className="pb-3 pr-4">
                    Fecha
                  </th>
                  <th scope="col" className="pb-3 pr-4">
                    Organización
                  </th>
                  <th scope="col" className="pb-3 pr-4">
                    Norma
                  </th>
                  <th scope="col" className="pb-3 pr-4">
                    Evaluador
                  </th>
                  <th scope="col" className="pb-3 pr-4">
                    Avance
                  </th>
                  <th scope="col" className="pb-3">
                    Estado
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {datos.evaluaciones.map((evaluacion) => {
                  const organizacion = datos.organizaciones.find(
                    (item) => item.id === evaluacion.organizacionId,
                  )
                  const norma = datos.normas.find((item) => item.id === evaluacion.normaId)
                  return (
                    <tr key={evaluacion.id} className="align-middle">
                      <td className="py-3 pr-4">{evaluacion.fecha}</td>
                      <td className="py-3 pr-4">{organizacion?.nombre ?? '—'}</td>
                      <td className="py-3 pr-4">{norma?.codigo ?? '—'}</td>
                      <td className="py-3 pr-4">{evaluacion.evaluador}</td>
                      <td className="py-3 pr-4 font-medium">{evaluacion.porcentaje}%</td>
                      <td className="py-3">
                        <Link
                          to={`/evaluaciones/${evaluacion.id}`}
                          aria-label={`Abrir evaluación de ${organizacion?.nombre ?? 'organización'} del ${evaluacion.fecha}`}
                          className="inline-flex items-center gap-2 hover:text-accent"
                        >
                          <StatusBadge status={evaluacion.estado} />
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="mt-4 text-xs text-ink-soft">
              Leyenda: {Object.values(STATUS_LABELS).join(' · ')}
            </p>
          </div>
        )}
      </section>
    </>
  )
}
