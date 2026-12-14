// M4 · Organizaciones y evaluaciones; los registros se hacen en ventanas modales.
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight, Pencil, Plus } from 'lucide-react'
import type { Evaluacion, Norma, Organizacion } from '@iso/shared'
import { STATUS_LABELS } from '@iso/shared'
import { api } from '../lib/api'
import { EmptyState, ErrorMessage, PageHeader, StatusBadge } from '../components/ui'
import { Modal } from '../components/Modal'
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
  const [consultadaId, setConsultadaId] = useState('')
  const [modalOrganizacion, setModalOrganizacion] = useState(false)
  const [modalEvaluacion, setModalEvaluacion] = useState(false)
  const [organizacionId, setOrganizacionId] = useState('')
  const [normaId, setNormaId] = useState('')
  const [evaluador, setEvaluador] = useState('')
  const [creandoEvaluacion, setCreandoEvaluacion] = useState(false)
  const [errorEvaluacion, setErrorEvaluacion] = useState('')
  const [evaluacionExistente, setEvaluacionExistente] = useState<Evaluacion | null>(null)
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

  const organizacionesOrdenadas = [...(datos?.organizaciones ?? [])].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, 'es'),
  )
  const organizacionConsultada =
    organizacionesOrdenadas.find((item) => String(item.id) === consultadaId) ??
    organizacionesOrdenadas[0]

  const editarOrganizacion = (organizacion: Organizacion) => {
    setEditandoId(organizacion.id)
    setNombre(organizacion.nombre)
    setPersonas(String(organizacion.numeroPersonas))
    setPerfil(organizacion.perfilObjetivo)
    setErrorOrganizacion('')
    setAvisoOrganizacion('')
    setModalOrganizacion(true)
  }

  const abrirRegistroOrganizacion = () => {
    cerrarEdicion()
    setAvisoOrganizacion('')
    setModalOrganizacion(true)
  }

  // La nueva evaluación parte de la organización elegida en el combo.
  const abrirNuevaEvaluacion = () => {
    if (organizacionConsultada) setOrganizacionId(String(organizacionConsultada.id))
    setEvaluacionExistente(null)
    setErrorEvaluacion('')
    setModalEvaluacion(true)
  }

  const cerrarNuevaEvaluacion = () => {
    setModalEvaluacion(false)
    setEvaluacionExistente(null)
    setErrorEvaluacion('')
  }

  const cerrarEdicion = () => {
    setModalOrganizacion(false)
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
      setConsultadaId(String(guardada.id))
      cerrarEdicion()
      setAvisoOrganizacion(creando ? 'Organización registrada.' : 'Organización actualizada.')
    } catch (cause) {
      setErrorOrganizacion(
        cause instanceof Error ? cause.message : 'No se pudo guardar la organización',
      )
    } finally {
      setGuardandoOrganizacion(false)
    }
  }

  const crearEvaluacion = (event: React.FormEvent) => {
    event.preventDefault()
    if (!canWrite || creandoEvaluacion || !datos) return
    // Si ya hay una evaluación de esa organización y norma, se ofrece abrirla en vez de duplicarla.
    const previa = datos.evaluaciones
      .filter(
        (item) =>
          item.organizacionId === Number(organizacionId) && item.normaId === Number(normaId),
      )
      .sort((a, b) => b.id - a.id)[0]
    if (previa) {
      setErrorEvaluacion('')
      setEvaluacionExistente(previa)
      return
    }
    void registrarEvaluacion()
  }

  const registrarEvaluacion = async () => {
    if (!canWrite || creandoEvaluacion) return
    setEvaluacionExistente(null)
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

      <section className="card mb-10" aria-labelledby="organizaciones">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 id="organizaciones" className="text-2xl">
            Organizaciones
          </h2>
          {canWrite && (
            <button
              type="button"
              data-tour="registrar-organizacion"
              className="button-secondary"
              onClick={abrirRegistroOrganizacion}
            >
              <Plus size={16} aria-hidden="true" /> Registrar organización
            </button>
          )}
        </div>
        {avisoOrganizacion && (
          <p
            className="mb-4 rounded-editorial border border-success/50 bg-success/10 p-3 text-sm text-ink"
            role="status"
          >
            {avisoOrganizacion}
          </p>
        )}
        {datos.organizaciones.length === 0 ? (
          <p className="text-sm text-ink-soft">Aún no hay organizaciones registradas.</p>
        ) : (
          <div className="grid items-end gap-3 md:grid-cols-[minmax(0,22rem)_1fr]">
            <div>
              <label className="label-caps mb-1 block" htmlFor="org-consulta">
                Organización registrada ({datos.organizaciones.length})
              </label>
              {/* Un combo en lugar de una lista: la tarjeta no crece con cada organización. */}
              <select
                id="org-consulta"
                className="field"
                value={organizacionConsultada?.id ?? ''}
                onChange={(event) => setConsultadaId(event.target.value)}
              >
                {organizacionesOrdenadas.map((organizacion) => (
                  <option key={organizacion.id} value={organizacion.id}>
                    {organizacion.nombre}
                  </option>
                ))}
              </select>
            </div>
            {organizacionConsultada && (
              <div className="flex min-h-11 items-center justify-between gap-3 rounded-editorial bg-paper-deep px-3 text-sm">
                <p className="min-w-0 break-words text-ink-soft">
                  {organizacionConsultada.numeroPersonas} personas · perfil{' '}
                  {organizacionConsultada.perfilObjetivo}
                </p>
                {canWrite && (
                  <button
                    type="button"
                    className="inline-flex shrink-0 items-center gap-1 px-2 text-sm font-medium text-ink hover:text-accent"
                    aria-label={`Editar organización ${organizacionConsultada.nombre}`}
                    onClick={() => editarOrganizacion(organizacionConsultada)}
                  >
                    <Pencil size={14} aria-hidden="true" /> Editar
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {modalOrganizacion && (
        <Modal
          titulo={editandoId === null ? 'Registrar organización' : 'Editar organización'}
          descripcion="Empresa o proyecto que se evaluará contra las normas."
          onCerrar={cerrarEdicion}
        >
          <form onSubmit={guardarOrganizacion}>
            <fieldset className="space-y-4" disabled={guardandoOrganizacion}>
              <div>
                <label className="label-caps mb-1 block" htmlFor="org-nombre">
                  Nombre
                </label>
                <input
                  id="org-nombre"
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
              {errorOrganizacion && <ErrorMessage message={errorOrganizacion} />}
              <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4">
                <button type="button" className="button-secondary" onClick={cerrarEdicion}>
                  Cancelar
                </button>
                <button type="submit" className="button-primary">
                  {guardandoOrganizacion
                    ? 'Guardando…'
                    : editandoId === null
                      ? 'Registrar organización'
                      : 'Guardar cambios'}
                </button>
              </div>
            </fieldset>
          </form>
        </Modal>
      )}

      {modalEvaluacion && (
        <Modal
          titulo="Nueva evaluación"
          descripcion="Elige la organización y la norma; después se abre su lista de verificación."
          onCerrar={cerrarNuevaEvaluacion}
        >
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
                  onChange={(event) => {
                    setOrganizacionId(event.target.value)
                    setEvaluacionExistente(null)
                  }}
                  required
                >
                  {organizacionesOrdenadas.map((organizacion) => (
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
                  onChange={(event) => {
                    setNormaId(event.target.value)
                    setEvaluacionExistente(null)
                  }}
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
              {!evaluacionExistente && (
                <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4">
                  <button
                    type="button"
                    className="button-secondary"
                    onClick={cerrarNuevaEvaluacion}
                  >
                    Cancelar
                  </button>
                  <button type="submit" className="button-primary">
                    {creandoEvaluacion ? 'Creando…' : 'Crear evaluación'}{' '}
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </button>
                </div>
              )}
            </fieldset>
            {evaluacionExistente && (
              <div
                className="rounded-editorial border border-warning/60 bg-warning/10 p-4 text-sm"
                role="alertdialog"
                aria-labelledby="evaluacion-existente-titulo"
                aria-describedby="evaluacion-existente-detalle"
              >
                <p id="evaluacion-existente-titulo" className="font-medium text-ink">
                  Esta evaluación ya está registrada
                </p>
                <p id="evaluacion-existente-detalle" className="mt-1 text-ink-soft">
                  {
                    datos.organizaciones.find(
                      (item) => item.id === evaluacionExistente.organizacionId,
                    )?.nombre
                  }{' '}
                  ya tiene una evaluación de{' '}
                  {datos.normas.find((item) => item.id === evaluacionExistente.normaId)?.codigo} del{' '}
                  {evaluacionExistente.fecha}, con {evaluacionExistente.porcentaje}% (
                  {STATUS_LABELS[evaluacionExistente.estado]}). Puedes continuarla o crear una nueva
                  solo si quieres empezar de cero.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="button-primary"
                    autoFocus
                    onClick={() => navigate(`/evaluaciones/${evaluacionExistente.id}`)}
                  >
                    Abrir la existente
                  </button>
                  <button
                    type="button"
                    className="button-secondary"
                    onClick={() => void registrarEvaluacion()}
                  >
                    Crear una nueva de todas formas
                  </button>
                  <button
                    type="button"
                    className="px-3 text-sm text-ink-soft hover:text-ink"
                    onClick={() => setEvaluacionExistente(null)}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
            {errorEvaluacion && <ErrorMessage message={errorEvaluacion} />}
          </form>
        </Modal>
      )}

      <section aria-labelledby="historial-eval">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="historial-eval" className="text-3xl">
            Evaluaciones registradas
          </h2>
          {canWrite && datos.organizaciones.length > 0 && (
            <button
              type="button"
              data-tour="nueva-evaluacion"
              className="button-primary"
              onClick={abrirNuevaEvaluacion}
            >
              <Plus size={16} aria-hidden="true" /> Nueva evaluación
            </button>
          )}
        </div>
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
