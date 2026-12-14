// M5 · Tablero: cumplimiento de la organización, por norma y por proceso, con gráficos.
import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Search } from 'lucide-react'
import {
  GROUP_LABELS,
  STATUS_LABELS,
  type ApplicationStatus,
  type Organizacion,
  type ResumenOrganizacion,
} from '@iso/shared'
import { api } from '../lib/api'
import { ErrorMessage, PageHeader, ProgressRing, StatusBadge } from '../components/ui'
import { Paginacion, paginar } from '../components/Paginacion'

interface Fila {
  normaId: number
  codigo: string
  tituloResumido: string
  grupo: string
  evaluacionId: number | null
  porcentaje: number
  estado: ApplicationStatus
  brechas: number
  items: number
}

const statusColors: Record<ApplicationStatus, string> = {
  'no-iniciado': '#b9b6af',
  'en-inicio': '#d9a441',
  'en-progreso': '#b4552c',
  'casi-conforme': '#5b9b74',
  conforme: '#2f6b4f',
  'no-aplicable': '#8a877f',
}

export function Tablero() {
  const [filas, setFilas] = useState<Fila[]>([])
  const [global, setGlobal] = useState<ResumenOrganizacion | null>(null)
  const [organizaciones, setOrganizaciones] = useState<Organizacion[]>([])
  const [seleccion, setSeleccion] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [pagina, setPagina] = useState(1)

  useEffect(() => {
    api<Organizacion[]>('/api/organizaciones')
      .then((datos) => {
        setOrganizaciones(datos)
        setSeleccion(String(datos[0]?.id ?? ''))
        if (datos.length === 0) setCargando(false)
      })
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'Error al cargar')
        setCargando(false)
      })
  }, [])

  useEffect(() => {
    if (!seleccion) return
    // Al cambiar de organización se vacían los resultados y se ignoran respuestas tardías.
    let vigente = true
    setFilas([])
    setGlobal(null)
    setPagina(1)
    setError('')
    setCargando(true)
    Promise.all([
      api<Fila[]>(`/api/tablero?organizacionId=${seleccion}`),
      api<ResumenOrganizacion>(`/api/tablero/resumen?organizacionId=${seleccion}`),
    ])
      .then(([datos, resumen]) => {
        if (!vigente) return
        setFilas(datos)
        setGlobal(resumen)
      })
      .catch((cause: unknown) => {
        if (vigente) setError(cause instanceof Error ? cause.message : 'Error al cargar el tablero')
      })
      .finally(() => {
        if (vigente) setCargando(false)
      })
    return () => {
      vigente = false
    }
  }, [seleccion])

  const distribucion = useMemo(() => {
    const conteo = new Map<ApplicationStatus, number>()
    for (const fila of filas) conteo.set(fila.estado, (conteo.get(fila.estado) ?? 0) + 1)
    return [...conteo.entries()].map(([estado, valor]) => ({
      estado: STATUS_LABELS[estado],
      valor,
      color: statusColors[estado],
    }))
  }, [filas])

  const organizacion = organizaciones.find((item) => String(item.id) === seleccion)

  // Detalle por norma: búsqueda por código, título, grupo o estado y páginas de 10 filas.
  const filtradas = useMemo(() => {
    const termino = busqueda.trim().toLowerCase()
    if (!termino) return filas
    return filas.filter((fila) =>
      [
        fila.codigo,
        fila.tituloResumido,
        GROUP_LABELS[fila.grupo as keyof typeof GROUP_LABELS] ?? fila.grupo,
        STATUS_LABELS[fila.estado],
      ]
        .join(' ')
        .toLowerCase()
        .includes(termino),
    )
  }, [filas, busqueda])
  const { visibles, paginas, actual, inicio } = paginar(filtradas, pagina)

  return (
    <>
      <PageHeader eyebrow="M5 · Tablero de estado" title="Avance de aplicación">
        <div className="w-full max-w-xs">
          <label className="label-caps mb-1 block" htmlFor="org-tablero">
            Organización
          </label>
          <select
            id="org-tablero"
            className="field"
            value={seleccion}
            onChange={(event) => setSeleccion(event.target.value)}
          >
            {organizaciones.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nombre}
              </option>
            ))}
          </select>
        </div>
      </PageHeader>

      {error && <ErrorMessage message={error} />}

      <p className="mb-8 text-sm text-ink-soft">
        {organizacion?.nombre ?? '—'} · {organizacion?.numeroPersonas ?? '—'} personas · perfil{' '}
        {organizacion?.perfilObjetivo ?? '—'}
      </p>

      {cargando ? (
        <p className="card text-sm text-ink-soft" role="status">
          Cargando resultados de {organizacion?.nombre ?? 'la organización'}…
        </p>
      ) : (
        <>
          {global && (
            <section
              className="mb-6 grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]"
              aria-label="Cumplimiento de la organización"
            >
              <div className="card flex flex-wrap items-center gap-5 border-l-4 border-l-accent">
                <ProgressRing value={global.resumen.porcentaje} />
                <div className="min-w-0">
                  <p className="label-caps mb-2">Cumplimiento de la organización</p>
                  <StatusBadge status={global.resumen.estado} />
                  <p className="mt-2 text-xs text-ink-soft">
                    Fórmula de la guía sobre los {global.resumen.total} ítems de las normas que ya
                    empezó a evaluar.
                  </p>
                </div>
              </div>
              <div className="card">
                <p className="label-caps mb-2">Normas evaluadas</p>
                <p className="font-display text-4xl leading-none">
                  {global.normasEvaluadas}
                  <span className="text-xl text-ink-soft"> de {global.normasTotales}</span>
                </p>
              </div>
              <div className="card">
                <p className="label-caps mb-2">Ítems evaluados</p>
                <p className="font-display text-4xl leading-none">
                  {global.resumen.evaluados}
                  <span className="text-xl text-ink-soft"> de {global.resumen.total}</span>
                </p>
                <p className="mt-2 text-xs text-ink-soft">{global.resumen.noAplica} no aplican</p>
              </div>
            </section>
          )}

          <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
            <section className="card" aria-labelledby="avance-normas">
              <h2 id="avance-normas" className="mb-6 text-2xl">
                Cumplimiento por norma
              </h2>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={filas} margin={{ left: -20, right: 10 }}>
                    <CartesianGrid stroke="var(--color-line)" vertical={false} />
                    <XAxis
                      dataKey="codigo"
                      tick={{ fontSize: 10 }}
                      interval={0}
                      angle={-35}
                      textAnchor="end"
                      height={80}
                    />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(value) => [`${value}%`, 'Cumplimiento']} />
                    <Bar dataKey="porcentaje" fill="var(--color-accent)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="card" aria-labelledby="distribucion">
              <h2 id="distribucion" className="mb-6 text-2xl">
                Distribución de estados
              </h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={distribucion}
                      dataKey="valor"
                      nameKey="estado"
                      innerRadius={45}
                      outerRadius={75}
                    >
                      {distribucion.map((entrada) => (
                        <Cell key={entrada.estado} fill={entrada.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-4 space-y-1 text-xs text-ink-soft">
                {distribucion.map((entrada) => (
                  <li key={entrada.estado} className="flex justify-between">
                    <span>{entrada.estado}</span>
                    <span className="font-medium text-ink">{entrada.valor}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {global && global.procesos.length > 0 && (
            <section className="mt-10" aria-labelledby="procesos-tablero">
              <h2 id="procesos-tablero" className="mb-1 text-3xl">
                Cumplimiento por proceso
              </h2>
              <p className="mb-4 text-sm text-ink-soft">
                Cada apartado de las normas evaluadas, con la misma fórmula que la norma completa.
              </p>
              <div
                className="card overflow-x-auto"
                tabIndex={0}
                role="region"
                aria-label="Tabla de cumplimiento por proceso"
              >
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-line text-xs uppercase tracking-wider text-ink-soft">
                      <th scope="col" className="pb-3 pr-4">
                        Norma
                      </th>
                      <th scope="col" className="pb-3 pr-4">
                        Proceso
                      </th>
                      <th scope="col" className="pb-3 pr-4">
                        Avance
                      </th>
                      <th scope="col" className="pb-3 pr-4">
                        Estado
                      </th>
                      <th scope="col" className="pb-3">
                        Ítems respondidos
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {global.procesos.map((proceso) => (
                      <tr key={proceso.apartadoId}>
                        <td className="py-3 pr-4 font-medium">{proceso.normaCodigo}</td>
                        <td className="py-3 pr-4">
                          <span className="font-semibold text-accent">{proceso.codigo}</span>{' '}
                          {proceso.nombre}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="flex items-center gap-2">
                            <span
                              className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-line sm:block"
                              aria-hidden="true"
                            >
                              <span
                                className="block h-full rounded-full bg-accent"
                                style={{ width: `${proceso.resumen.porcentaje}%` }}
                              />
                            </span>
                            {proceso.resumen.porcentaje}%
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          <StatusBadge status={proceso.resumen.estado} />
                        </td>
                        <td className="py-3 text-ink-soft">
                          {proceso.resumen.evaluados} de {proceso.resumen.total}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="mt-10" aria-labelledby="detalle-tablero">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
              <h2 id="detalle-tablero" className="text-3xl">
                Detalle por norma
              </h2>
              <div className="relative w-full max-w-xs">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft"
                  size={16}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Buscar norma en el detalle"
                  placeholder="Buscar código, título o estado"
                  className="field pl-9"
                  value={busqueda}
                  onChange={(event) => {
                    setBusqueda(event.target.value)
                    setPagina(1)
                  }}
                />
              </div>
            </div>
            <div
              className="card overflow-x-auto"
              tabIndex={0}
              role="region"
              aria-label="Tabla desplazable del tablero"
            >
              <table className="w-full text-left text-sm" aria-labelledby="detalle-tablero">
                <thead>
                  <tr className="border-b border-line text-xs uppercase tracking-wider text-ink-soft">
                    <th scope="col" className="pb-3 pr-4">
                      Parte
                    </th>
                    <th scope="col" className="pb-3 pr-4">
                      Grupo
                    </th>
                    <th scope="col" className="pb-3 pr-4">
                      Avance
                    </th>
                    <th scope="col" className="pb-3 pr-4">
                      Estado
                    </th>
                    <th scope="col" className="pb-3">
                      Brechas
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visibles.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-ink-soft">
                        Ninguna norma coincide con «{busqueda}».
                      </td>
                    </tr>
                  )}
                  {visibles.map((fila) => (
                    <tr key={fila.normaId}>
                      <td className="py-3 pr-4 font-medium">
                        {fila.codigo}
                        <span className="block text-xs font-normal text-ink-soft">
                          {fila.tituloResumido}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-ink-soft">
                        {GROUP_LABELS[fila.grupo as keyof typeof GROUP_LABELS] ?? fila.grupo}
                      </td>
                      <td className="py-3 pr-4">{fila.porcentaje}%</td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={fila.estado} />
                      </td>
                      <td className="py-3 text-ink-soft">
                        {fila.brechas} de {fila.items}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Paginacion
                etiqueta="Paginación del detalle"
                unidad="normas"
                total={filtradas.length}
                inicio={inicio}
                mostrados={visibles.length}
                pagina={actual}
                paginas={paginas}
                onCambiar={setPagina}
              />
            </div>
          </section>
        </>
      )}
    </>
  )
}
