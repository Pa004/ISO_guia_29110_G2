import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight, Plus } from 'lucide-react'
import type { Evaluacion, Norma, Organizacion } from '@iso/shared'
import { STATUS_LABELS } from '@iso/shared'
import { api } from '../lib/api'
import { EmptyState, ErrorMessage, PageHeader, StatusBadge } from '../components/ui'
import { useAuth } from '../context/AuthContext'

interface Datos {
  organizaciones: Organizacion[]
  evaluaciones: Evaluacion[]
  normas: Norma[]
}

export function Evaluaciones() {
  const { canWrite } = useAuth()
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState('')
  const [nombre, setNombre] = useState('')
  const [personas, setPersonas] = useState('6')
  const [perfil, setPerfil] = useState('Básico')
  const [editandoId, setEditandoId] = useState<number | null>(null)
  const [guardandoOrganizacion, setGuardandoOrganizacion] = useState(false)
  const [errorOrganizacion, setErrorOrganizacion] = useState('')
  const [avisoOrganizacion, setAvisoOrganizacion] = useState('')
  const nombreRef = useRef<HTMLInputElement>(null)
  const [organizacionId, setOrganizacionId] = useState('')
  const [normaId, setNormaId] = useState('')
  const [evaluador, setEvaluador] = useState('')
  const [creandoEvaluacion, setCreandoEvaluacion] = useState(false)
  const [errorEvaluacion, setErrorEvaluacion] = useState('')
  const navigate = useNavigate()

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

  const editarOrganizacion = (organizacion: Organizacion) => {
    setEditandoId(organizacion.id)
    setNombre(organizacion.nombre)
    setPersonas(String(organizacion.numeroPersonas))
    setPerfil(organizacion.perfilObjetivo)
    setErrorOrganizacion('')
    setAvisoOrganizacion('')
    nombreRef.current?.focus()
  }

  const cerrarEdicion = () => {
    setEditandoId(null)
    setNombre('')
    setPersonas('6')
    setPerfil('Básico')
    setErrorOrganizacion('')
  }

  const guardarOrganizacion = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!canWrite || guardandoOrganizacion) return

    const creando = editandoId === null
    setGuardandoOrganizacion(true)
    setErrorOrganizacion('')
    setAvisoOrganizacion('')
    try {
      const guardada = await api<Organizacion>(
        creando ? '/api/organizaciones' : `/api/organizaciones/${editandoId}`,
        {
          method: creando ? 'POST' : 'PUT',
          body: JSON.stringify({
            nombre,
            numeroPersonas: Number(personas),
            perfilObjetivo: perfil,
          }),
        },
      )
      setDatos(
        (actual) =>
          actual && {
            ...actual,
            organizaciones: creando
              ? [...actual.organizaciones, guardada]
              : actual.organizaciones.map((organizacion) =>
                  organizacion.id === guardada.id ? guardada : organizacion,
                ),
          },
      )
      setOrganizacionId((actual) => actual || String(guardada.id))
      if (creando) setNombre('')
      else cerrarEdicion()
      setAvisoOrganizacion(creando ? 'Organización registrada.' : 'Organización actualizada.')
    } catch (cause) {
      setErrorOrganizacion(
        cause instanceof Error ? cause.message : 'No se pudo guardar la organización',
      )
    } finally {
      setGuardandoOrganizacion(false)
    }
  }

  const crearEvaluacion = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!canWrite || creandoEvaluacion) return
    setCreandoEvaluacion(true)
    setErrorEvaluacion('')
    try {
      const creada = await api<{ id: number }>('/api/evaluaciones', {
        method: 'POST',
        body: JSON.stringify({
          organizacionId: Number(organizacionId),
          normaId: Number(normaId),
          evaluador,
        }),
      })
      navigate(`/evaluaciones/${creada.id}`)
    } catch (cause) {
      // El error se muestra junto al formulario y los datos ingresados se conservan.
      setErrorEvaluacion(cause instanceof Error ? cause.message : 'No se pudo crear la evaluación')
    } finally {
      setCreandoEvaluacion(false)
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
        <section className="card" aria-labelledby="organizaciones">
          <h2 id="organizaciones" className="mb-5 text-2xl">
            Organizaciones
          </h2>
          {datos.organizaciones.length === 0 ? (
            <p className="text-sm text-ink-soft">Aún no hay organizaciones registradas.</p>
          ) : (
            <ul className="divide-y divide-line">
              {datos.organizaciones.map((organizacion) => (
                <li key={organizacion.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0 break-words text-sm">
                    <p className="font-medium">{organizacion.nombre}</p>
                    <p className="text-xs text-ink-soft">
                      {organizacion.numeroPersonas} personas · {organizacion.perfilObjetivo}
                    </p>
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      className="shrink-0 px-2 text-sm text-ink-soft hover:text-accent disabled:opacity-50"
                      aria-label={`Editar organización ${organizacion.nombre}`}
                      disabled={guardandoOrganizacion}
                      onClick={() => editarOrganizacion(organizacion)}
                    >
                      Editar
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canWrite && (
            <form onSubmit={guardarOrganizacion} className="mt-5 border-t border-line pt-5">
              <h3 className="mb-4 text-xl">
                {editandoId === null ? 'Registrar organización' : 'Editar organización'}
              </h3>
              <fieldset className="space-y-4" disabled={guardandoOrganizacion}>
                <div>
                  <label className="label-caps mb-1 block" htmlFor="org-nombre">
                    Nombre
                  </label>
                  <input
                    id="org-nombre"
                    ref={nombreRef}
                    className="field"
                    value={nombre}
                    onChange={(event) => setNombre(event.target.value)}
                    minLength={2}
                    maxLength={120}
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
                      max="10000"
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
                      minLength={2}
                      maxLength={120}
                      required
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button type="submit" className="button-secondary">
                    {editandoId === null && <Plus size={16} aria-hidden="true" />}
                    {editandoId === null ? 'Registrar' : 'Guardar cambios'}
                  </button>
                  {editandoId !== null && (
                    <button
                      type="button"
                      onClick={cerrarEdicion}
                      className="px-2 text-sm text-ink-soft"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </fieldset>
              {errorOrganizacion && (
                <div className="mt-3">
                  <ErrorMessage message={errorOrganizacion} />
                </div>
              )}
              {avisoOrganizacion && (
                <p className="mt-3 text-sm text-ink-soft" role="status">
                  {avisoOrganizacion}
                </p>
              )}
            </form>
          )}
        </section>

        {canWrite && (
          <section className="card" aria-labelledby="nueva-eval">
            <h2 id="nueva-eval" className="mb-5 text-2xl">
              Nueva evaluación
            </h2>
            <form onSubmit={crearEvaluacion} className="space-y-4">
              <fieldset className="space-y-4" disabled={creandoEvaluacion}>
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
                  {creandoEvaluacion ? 'Creando…' : 'Crear evaluación'}{' '}
                  <ArrowUpRight size={16} aria-hidden="true" />
                </button>
              </fieldset>
              {errorEvaluacion && <ErrorMessage message={errorEvaluacion} />}
            </form>
          </section>
        )}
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
