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
import { GROUP_LABELS, STATUS_LABELS, type ApplicationStatus, type Organizacion } from '@iso/shared'
import { api } from '../lib/api'
import { ErrorMessage, PageHeader, StatusBadge } from '../components/ui'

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
  const [organizaciones, setOrganizaciones] = useState<Organizacion[]>([])
  const [seleccion, setSeleccion] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)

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
    setError('')
    setCargando(true)
    api<Fila[]>(`/api/tablero?organizacionId=${seleccion}`)
      .then((datos) => {
        if (vigente) setFilas(datos)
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

          <section className="mt-10" aria-labelledby="detalle-tablero">
            <h2 id="detalle-tablero" className="mb-4 text-3xl">
              Detalle por norma
            </h2>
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
                  {filas.map((fila) => (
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
            </div>
          </section>
        </>
      )}
    </>
  )
}
