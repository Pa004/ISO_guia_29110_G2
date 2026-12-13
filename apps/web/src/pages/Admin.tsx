import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import {
  ACCESS_TYPES,
  BASIC_PROFILE_ROLE_LABELS,
  BASIC_PROFILE_ROLES,
  DOCUMENT_GROUPS,
  ROLES,
  type Familia,
  type Norma,
  type Usuario,
} from '@iso/shared'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { ErrorMessage, PageHeader } from '../components/ui'

interface ImpactoNorma {
  apartados: number
  items: number
  evaluaciones: number
  respuestas: number
  evidencias: number
  historial: number
}

interface BorradoPendiente {
  url: string
  titulo: string
  detalle: string[]
}

export function Admin() {
  const { user } = useAuth()
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [normas, setNormas] = useState<Norma[]>([])
  const [familias, setFamilias] = useState<Familia[]>([])
  const [cargado, setCargado] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [pendiente, setPendiente] = useState<BorradoPendiente | null>(null)
  const [borrando, setBorrando] = useState(false)

  const [usuario, setUsuario] = useState({
    nombre: '',
    correo: '',
    contrasena: '',
    rol: 'consultor',
  })
  const [familia, setFamilia] = useState({ codigo: '', nombre: '', descripcion: '' })
  const [norma, setNorma] = useState({
    familiaId: '1',
    codigo: '',
    titulo: '',
    tituloResumido: '',
    edicion: '2026',
    anio: '2026',
    tipo: 'Guía',
    grupo: 'guias',
    audiencia: 'VSE',
    proposito: 'Registrado desde administración',
    introduccion:
      'Contenido registrado desde el módulo de administración. Editable sin recompilar.',
    enlaceOficial: 'https://www.iso.org/',
    acceso: 'institucional',
    orden: '99',
  })
  const [apartado, setApartado] = useState({ normaId: '', codigo: '', nombre: '', orden: '1' })
  const [item, setItem] = useState({
    apartadoId: '',
    codigo: '',
    enunciado: '',
    productoEsperado: '',
    rolResponsable: 'GP',
    orden: '1',
  })

  const cargar = () => {
    Promise.all([
      api<Usuario[]>('/api/admin/usuarios'),
      api<{ familias: Familia[]; normas: Norma[] }>('/api/catalogo'),
    ])
      .then(([usuariosData, catalogo]) => {
        setUsuarios(usuariosData)
        setNormas(catalogo.normas)
        setFamilias(catalogo.familias)
        setCargado(true)
        setError('')
      })
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : 'Error al cargar'),
      )
  }

  useEffect(cargar, [])

  const enviar = async (url: string, body: unknown, mensaje: string): Promise<boolean> => {
    setError('')
    setOk('')
    try {
      await api(url, { method: 'POST', body: JSON.stringify(body) })
      setOk(mensaje)
      cargar()
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo completar la acción')
      return false
    }
  }

  const pedirBorrado = (url: string, titulo: string, detalle: string[]) => {
    setError('')
    setOk('')
    setPendiente({ url, titulo, detalle })
  }

  const pedirBorradoNorma = async (normaItem: Norma) => {
    setError('')
    setOk('')
    try {
      const impacto = await api<ImpactoNorma>(`/api/admin/normas/${normaItem.id}/impacto`)
      setPendiente({
        url: `/api/admin/normas/${normaItem.id}?confirmar=true`,
        titulo: `Eliminar la norma ${normaItem.codigo}`,
        detalle: [
          `${impacto.apartados} apartados y ${impacto.items} ítems de verificación`,
          `${impacto.evaluaciones} evaluaciones con ${impacto.respuestas} respuestas`,
          `${impacto.evidencias} evidencias y ${impacto.historial} registros de historial`,
        ],
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo consultar el impacto')
    }
  }

  const confirmarBorrado = async () => {
    if (!pendiente || borrando) return
    setBorrando(true)
    setError('')
    try {
      await api(pendiente.url, { method: 'DELETE' })
      setOk(`${pendiente.titulo}: completado`)
      setPendiente(null)
      cargar()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo eliminar')
    } finally {
      setBorrando(false)
    }
  }

  const apartados = normas.flatMap((normaItem) =>
    normaItem.apartados.map((apartadoItem) => ({
      id: apartadoItem.id,
      etiqueta: `${normaItem.codigo} · ${apartadoItem.codigo} ${apartadoItem.nombre}`,
      items: apartadoItem.items.length,
    })),
  )

  if (error && !cargado)
    return (
      <>
        <PageHeader eyebrow="M7 · Administración" title="Gestión del contenido y los usuarios" />
        <ErrorMessage message={error} />
      </>
    )

  if (!cargado)
    return (
      <>
        <PageHeader eyebrow="M7 · Administración" title="Gestión del contenido y los usuarios" />
        <p className="text-ink-soft" role="status">
          Cargando administración…
        </p>
      </>
    )

  return (
    <>
      <PageHeader eyebrow="M7 · Administración" title="Gestión del contenido y los usuarios" />
      {error && <ErrorMessage message={error} />}
      {ok && (
        <p className="mb-4 text-sm text-ink" role="status">
          {ok}
        </p>
      )}
      {pendiente && (
        <section
          className="card mb-6 border-danger/60"
          role="alertdialog"
          aria-labelledby="borrado-titulo"
          aria-describedby="borrado-detalle"
        >
          <h2 id="borrado-titulo" className="mb-2 text-2xl">
            {pendiente.titulo}
          </h2>
          <div id="borrado-detalle" className="text-sm">
            {pendiente.detalle.length > 0 && (
              <>
                <p className="mb-2">También se eliminarán de forma permanente:</p>
                <ul className="mb-3 list-disc pl-5">
                  {pendiente.detalle.map((linea) => (
                    <li key={linea}>{linea}</li>
                  ))}
                </ul>
              </>
            )}
            <p className="text-ink-soft">Esta acción no se puede deshacer.</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              className="button-primary"
              onClick={confirmarBorrado}
              disabled={borrando}
            >
              Eliminar definitivamente
            </button>
            <button
              type="button"
              className="button-secondary"
              onClick={() => setPendiente(null)}
              disabled={borrando}
              autoFocus
            >
              Cancelar
            </button>
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card" aria-labelledby="usuarios-admin">
          <h2 id="usuarios-admin" className="mb-4 text-2xl">
            Usuarios
          </h2>
          <form
            className="space-y-3"
            onSubmit={async (event) => {
              event.preventDefault()
              if (await enviar('/api/admin/usuarios', usuario, 'Usuario creado'))
                setUsuario({ nombre: '', correo: '', contrasena: '', rol: 'consultor' })
            }}
          >
            <input
              aria-label="Nombre del usuario"
              className="field"
              placeholder="Nombre"
              value={usuario.nombre}
              onChange={(event) => setUsuario({ ...usuario, nombre: event.target.value })}
              required
            />
            <input
              aria-label="Correo del usuario"
              type="email"
              className="field"
              placeholder="Correo"
              value={usuario.correo}
              onChange={(event) => setUsuario({ ...usuario, correo: event.target.value })}
              required
            />
            <input
              aria-label="Contraseña del usuario"
              type="password"
              className="field"
              placeholder="Contraseña (mínimo 8 caracteres)"
              value={usuario.contrasena}
              onChange={(event) => setUsuario({ ...usuario, contrasena: event.target.value })}
              required
              minLength={8}
            />
            <select
              aria-label="Rol del usuario"
              className="field"
              value={usuario.rol}
              onChange={(event) => setUsuario({ ...usuario, rol: event.target.value })}
            >
              {ROLES.map((rol) => (
                <option key={rol} value={rol}>
                  {rol}
                </option>
              ))}
            </select>
            <button type="submit" className="button-primary">
              Crear usuario
            </button>
          </form>
          <ul className="mt-5 divide-y divide-line text-sm">
            {usuarios.map((item) => (
              <li key={item.id} className="flex items-center justify-between py-2">
                <span>
                  {item.nombre} <span className="text-xs text-ink-soft">· {item.rol}</span>
                </span>
                {item.id === user?.id ? (
                  <span className="text-xs text-ink-soft">Sesión actual</span>
                ) : (
                  <button
                    type="button"
                    aria-label={`Eliminar usuario ${item.nombre}`}
                    className="inline-flex size-11 items-center justify-center text-ink-soft hover:text-danger"
                    onClick={() =>
                      pedirBorrado(
                        `/api/admin/usuarios/${item.id}`,
                        `Eliminar el usuario ${item.nombre}`,
                        [],
                      )
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="card" aria-labelledby="familias-admin">
          <h2 id="familias-admin" className="mb-4 text-2xl">
            Nueva familia de normas
          </h2>
          <p className="mb-4 text-sm text-ink-soft">
            Registra otra familia (por ejemplo ISO 9001) y asígnala al crear una norma. No hace
            falta modificar el código.
          </p>
          <form
            className="space-y-3"
            onSubmit={async (event) => {
              event.preventDefault()
              if (await enviar('/api/admin/familias', familia, 'Familia registrada'))
                setFamilia({ codigo: '', nombre: '', descripcion: '' })
            }}
          >
            <input
              aria-label="Código de la familia"
              className="field"
              placeholder="Código (ISO 9001)"
              value={familia.codigo}
              onChange={(event) => setFamilia({ ...familia, codigo: event.target.value })}
              required
            />
            <input
              aria-label="Nombre de la familia"
              className="field"
              placeholder="Nombre"
              value={familia.nombre}
              onChange={(event) => setFamilia({ ...familia, nombre: event.target.value })}
              required
            />
            <input
              aria-label="Descripción de la familia"
              className="field"
              placeholder="Descripción"
              value={familia.descripcion}
              onChange={(event) => setFamilia({ ...familia, descripcion: event.target.value })}
              minLength={10}
              required
            />
            <button type="submit" className="button-secondary">
              Registrar familia
            </button>
          </form>
          <ul className="mt-5 divide-y divide-line text-sm">
            {familias.map((item) => (
              <li key={item.id} className="py-2">
                {item.codigo} · {item.nombre}
              </li>
            ))}
          </ul>
        </section>

        <section className="card" aria-labelledby="normas-admin">
          <h2 id="normas-admin" className="mb-4 text-2xl">
            Nueva norma
          </h2>
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={async (event) => {
              event.preventDefault()
              if (
                await enviar(
                  '/api/admin/normas',
                  {
                    ...norma,
                    familiaId: Number(norma.familiaId),
                    anio: Number(norma.anio),
                    orden: Number(norma.orden),
                    fuentes: ['ISO/IEC (Registro interno).'],
                    contenidoPrincipal: ['Contenido por registrar.'],
                    perfilesRelacionados: [],
                    normasVinculadas: [],
                  },
                  'Norma registrada',
                )
              ) {
                setNorma((actual) => ({ ...actual, codigo: '', titulo: '', tituloResumido: '' }))
              }
            }}
          >
            <select
              aria-label="Familia de la norma"
              className="field sm:col-span-2"
              value={norma.familiaId}
              onChange={(event) => setNorma({ ...norma, familiaId: event.target.value })}
              required
            >
              {familias.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.codigo} · {item.nombre}
                </option>
              ))}
            </select>
            <input
              aria-label="Código de la norma"
              className="field"
              placeholder="Código"
              value={norma.codigo}
              onChange={(event) => setNorma({ ...norma, codigo: event.target.value })}
              required
            />
            <input
              aria-label="Título de la norma"
              className="field"
              placeholder="Título"
              value={norma.titulo}
              onChange={(event) => setNorma({ ...norma, titulo: event.target.value })}
              required
            />
            <input
              aria-label="Título resumido"
              className="field"
              placeholder="Título resumido"
              value={norma.tituloResumido}
              onChange={(event) => setNorma({ ...norma, tituloResumido: event.target.value })}
              required
            />
            <input
              aria-label="Edición"
              className="field"
              placeholder="Edición"
              value={norma.edicion}
              onChange={(event) => setNorma({ ...norma, edicion: event.target.value })}
              required
            />
            <select
              aria-label="Grupo"
              className="field"
              value={norma.grupo}
              onChange={(event) => setNorma({ ...norma, grupo: event.target.value })}
            >
              {DOCUMENT_GROUPS.map((grupo) => (
                <option key={grupo} value={grupo}>
                  {grupo}
                </option>
              ))}
            </select>
            <select
              aria-label="Acceso"
              className="field"
              value={norma.acceso}
              onChange={(event) => setNorma({ ...norma, acceso: event.target.value })}
            >
              {ACCESS_TYPES.map((acceso) => (
                <option key={acceso} value={acceso}>
                  {acceso}
                </option>
              ))}
            </select>
            <input
              aria-label="Enlace oficial"
              type="url"
              className="field sm:col-span-2"
              placeholder="https://www.iso.org/..."
              value={norma.enlaceOficial}
              onChange={(event) => setNorma({ ...norma, enlaceOficial: event.target.value })}
              required
            />
            <button type="submit" className="button-primary sm:col-span-2">
              Registrar norma
            </button>
          </form>
          <ul className="mt-5 max-h-52 divide-y divide-line overflow-auto text-sm">
            {normas.map((item) => (
              <li key={item.id} className="flex items-center justify-between py-2">
                <span>
                  {item.codigo} · {item.tituloResumido}
                </span>
                <button
                  type="button"
                  aria-label={`Eliminar norma ${item.codigo}`}
                  className="inline-flex size-11 items-center justify-center text-ink-soft hover:text-danger"
                  onClick={() => pedirBorradoNorma(item)}
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="card" aria-labelledby="apartados-admin">
          <h2 id="apartados-admin" className="mb-4 text-2xl">
            Nuevo apartado
          </h2>
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={async (event) => {
              event.preventDefault()
              if (
                await enviar(
                  '/api/admin/apartados',
                  { ...apartado, normaId: Number(apartado.normaId), orden: Number(apartado.orden) },
                  'Apartado registrado',
                )
              ) {
                setApartado((actual) => ({ ...actual, codigo: '', nombre: '' }))
              }
            }}
          >
            <select
              aria-label="Norma del apartado"
              className="field sm:col-span-2"
              value={apartado.normaId}
              onChange={(event) => setApartado({ ...apartado, normaId: event.target.value })}
              required
            >
              <option value="">Selecciona una norma</option>
              {normas.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.codigo}
                </option>
              ))}
            </select>
            <input
              aria-label="Código del apartado"
              className="field"
              placeholder="Código (GP.1)"
              value={apartado.codigo}
              onChange={(event) => setApartado({ ...apartado, codigo: event.target.value })}
              required
            />
            <input
              aria-label="Nombre del apartado"
              className="field"
              placeholder="Nombre"
              value={apartado.nombre}
              onChange={(event) => setApartado({ ...apartado, nombre: event.target.value })}
              required
            />
            <button type="submit" className="button-primary sm:col-span-2">
              Registrar apartado
            </button>
          </form>
        </section>

        <section className="card" aria-labelledby="items-admin">
          <h2 id="items-admin" className="mb-4 text-2xl">
            Nuevo ítem
          </h2>
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={async (event) => {
              event.preventDefault()
              if (
                await enviar(
                  '/api/admin/items',
                  { ...item, apartadoId: Number(item.apartadoId), orden: Number(item.orden) },
                  'Ítem registrado',
                )
              ) {
                setItem((actual) => ({
                  ...actual,
                  codigo: '',
                  enunciado: '',
                  productoEsperado: '',
                }))
              }
            }}
          >
            <select
              aria-label="Apartado del ítem"
              className="field sm:col-span-2"
              value={item.apartadoId}
              onChange={(event) => setItem({ ...item, apartadoId: event.target.value })}
              required
            >
              <option value="">Selecciona un apartado</option>
              {apartados.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.etiqueta}
                </option>
              ))}
            </select>
            <input
              aria-label="Código del ítem"
              className="field"
              placeholder="Código (GP.1.1)"
              value={item.codigo}
              onChange={(event) => setItem({ ...item, codigo: event.target.value })}
              required
            />
            <input
              aria-label="Enunciado del ítem"
              className="field"
              placeholder="Enunciado"
              value={item.enunciado}
              onChange={(event) => setItem({ ...item, enunciado: event.target.value })}
              required
            />
            <input
              aria-label="Producto esperado"
              className="field"
              placeholder="Producto esperado"
              value={item.productoEsperado}
              onChange={(event) => setItem({ ...item, productoEsperado: event.target.value })}
              required
            />
            <input
              aria-label="Rol responsable"
              className="field"
              placeholder="Rol (GP, LT, CL…)"
              list="roles-perfil-basico"
              value={item.rolResponsable}
              onChange={(event) => setItem({ ...item, rolResponsable: event.target.value })}
              required
            />
            <datalist id="roles-perfil-basico">
              {BASIC_PROFILE_ROLES.map((rol) => (
                <option key={rol} value={rol}>
                  {BASIC_PROFILE_ROLE_LABELS[rol]}
                </option>
              ))}
            </datalist>
            <button type="submit" className="button-primary sm:col-span-2">
              Registrar ítem
            </button>
          </form>
          <ul className="mt-5 max-h-52 divide-y divide-line overflow-auto text-sm">
            {apartados.map((entry) => (
              <li
                key={`lista-${entry.id}`}
                className="flex items-center justify-between py-2 text-xs text-ink-soft"
              >
                <span>{entry.etiqueta}</span>
                <button
                  type="button"
                  aria-label={`Eliminar apartado ${entry.etiqueta}`}
                  className="inline-flex size-11 items-center justify-center text-ink-soft hover:text-danger"
                  onClick={() =>
                    pedirBorrado(
                      `/api/admin/apartados/${entry.id}`,
                      `Eliminar el apartado ${entry.etiqueta}`,
                      [
                        `${entry.items} ítems de verificación y las respuestas y evidencias registradas sobre ellos`,
                      ],
                    )
                  }
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}
