// M1 · Biblioteca: buscador, filtros y dos vistas de la familia (mapa e índice general).
import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, Search } from 'lucide-react'
import {
  ACCESS_LABELS,
  DOCUMENT_GROUPS,
  GROUP_LABELS,
  type DocumentGroup,
  type Norma,
} from '@iso/shared'
import { api } from '../lib/api'
import { EmptyState, ErrorMessage, PageHeader } from '../components/ui'

interface Catalogo {
  familias: Array<{ id: number; nombre: string; descripcion: string }>
  normas: Norma[]
}

// Cada caja muestra el código en una línea y el título completo en la siguiente.
const MAPA_ANCHO = 780
const CAJA_ANCHO = 230
const CAJA_ALTO = 36
const PASO = 44
const FILA_SUPERIOR_Y = 40
const columnasX: Record<DocumentGroup, number> = {
  'vision-general': 20,
  perfiles: 270,
  'evaluacion-certificacion': 520,
  guias: 20,
}
const bajoCajas = (y: number, cantidad: number) => y + 20 + (cantidad - 1) * PASO + CAJA_ALTO

type Vista = 'mapa' | 'indice'

const VISTAS: Array<{ id: Vista; etiqueta: string }> = [
  { id: 'mapa', etiqueta: 'Mapa de la familia' },
  { id: 'indice', etiqueta: 'Índice general' },
]

export function Biblioteca() {
  const navigate = useNavigate()
  // La vista vive en la URL (?vista=indice) para conservarla al volver desde una ficha.
  const [searchParams, setSearchParams] = useSearchParams()
  const vista: Vista = searchParams.get('vista') === 'indice' ? 'indice' : 'mapa'
  const pestanas = useRef<Array<HTMLButtonElement | null>>([])
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null)
  const [error, setError] = useState('')
  const [termino, setTermino] = useState('')
  const [grupo, setGrupo] = useState<DocumentGroup | ''>('')

  useEffect(() => {
    api<Catalogo>('/api/catalogo')
      .then(setCatalogo)
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'Error al cargar la biblioteca')
      })
  }, [])

  const normas = useMemo(() => {
    const query = termino.trim().toLowerCase()
    return (catalogo?.normas ?? []).filter((norma) => {
      const texto =
        `${norma.codigo} ${norma.titulo} ${norma.tituloResumido} ${norma.introduccion}`.toLowerCase()
      return texto.includes(query) && (grupo === '' || norma.grupo === grupo)
    })
  }, [catalogo, termino, grupo])

  // «Guías» va debajo de la fila superior; su altura depende de cuántas normas haya arriba.
  const mapa = useMemo(() => {
    const cantidad = (key: DocumentGroup) => normas.filter((norma) => norma.grupo === key).length
    const superiores = (['vision-general', 'perfiles', 'evaluacion-certificacion'] as const)
      .map(cantidad)
      .filter((total) => total > 0)
    const finSuperior = superiores.length
      ? bajoCajas(FILA_SUPERIOR_Y, Math.max(...superiores))
      : FILA_SUPERIOR_Y - 50
    const guiasY = finSuperior + 50
    const guias = cantidad('guias')
    const alto = (guias > 0 ? bajoCajas(guiasY, guias) : finSuperior) + 16
    const y: Record<DocumentGroup, number> = {
      'vision-general': FILA_SUPERIOR_Y,
      perfiles: FILA_SUPERIOR_Y,
      'evaluacion-certificacion': FILA_SUPERIOR_Y,
      guias: guiasY,
    }
    return { alto, y }
  }, [normas])

  const cambiarVista = (nueva: Vista) => {
    setSearchParams(
      (actual) => {
        const siguiente = new URLSearchParams(actual)
        if (nueva === 'mapa') siguiente.delete('vista')
        else siguiente.set('vista', nueva)
        return siguiente
      },
      { replace: true },
    )
  }

  const moverPestana = (event: KeyboardEvent<HTMLButtonElement>, indice: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const destino = (indice + (event.key === 'ArrowRight' ? 1 : -1) + VISTAS.length) % VISTAS.length
    cambiarVista(VISTAS[destino].id)
    pestanas.current[destino]?.focus()
  }

  return (
    <>
      <PageHeader eyebrow="M1 · Biblioteca" title="La familia ISO/IEC 29110">
        <div className="relative w-full max-w-xs">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft"
            size={16}
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Buscar por palabra clave"
            placeholder="Buscar por palabra clave"
            className="field pl-9"
            value={termino}
            onChange={(event) => setTermino(event.target.value)}
          />
        </div>
      </PageHeader>

      {error && <ErrorMessage message={error} />}
      {!catalogo && !error && (
        <p className="text-ink-soft" role="status">
          Cargando contenido…
        </p>
      )}

      {catalogo && (
        <>
          {/* Filtros y pestañas quedan fijos bajo la cabecera al hacer scroll. */}
          <div className="sticky top-16 z-30 mb-6 bg-paper pt-3 md:top-0">
            <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar por grupo">
              <button
                type="button"
                aria-pressed={grupo === ''}
                onClick={() => setGrupo('')}
                className={`rounded-editorial border px-3 py-1 text-xs ${grupo === '' ? 'border-ink bg-ink text-paper' : 'border-line text-ink-soft'}`}
              >
                Todas
              </button>
              {DOCUMENT_GROUPS.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={grupo === key}
                  onClick={() => setGrupo(key)}
                  className={`rounded-editorial border px-3 py-1 text-xs ${grupo === key ? 'border-ink bg-ink text-paper' : 'border-line text-ink-soft'}`}
                >
                  {GROUP_LABELS[key]}
                </button>
              ))}
            </div>

            <div
              className="flex gap-1 border-b border-line"
              role="tablist"
              aria-label="Vista de la biblioteca"
            >
              {VISTAS.map((opcion, indice) => (
                <button
                  key={opcion.id}
                  ref={(elemento) => {
                    pestanas.current[indice] = elemento
                  }}
                  id={`pestana-${opcion.id}`}
                  type="button"
                  role="tab"
                  aria-selected={vista === opcion.id}
                  aria-controls={`panel-${opcion.id}`}
                  tabIndex={vista === opcion.id ? 0 : -1}
                  onClick={() => cambiarVista(opcion.id)}
                  onKeyDown={(event) => moverPestana(event, indice)}
                  className={`-mb-px min-h-11 border-b-2 px-4 text-sm ${
                    vista === opcion.id
                      ? 'border-accent font-medium text-ink'
                      : 'border-transparent text-ink-soft hover:text-ink'
                  }`}
                >
                  {opcion.etiqueta}
                </button>
              ))}
            </div>
          </div>

          {vista === 'mapa' && (
            <div id="panel-mapa" role="tabpanel" aria-labelledby="pestana-mapa">
              <section
                className="card overflow-x-auto"
                aria-labelledby="mapa-titulo"
                tabIndex={0}
                role="region"
                aria-label="Mapa desplazable de la familia"
              >
                <div className="mb-4 flex items-baseline justify-between gap-4">
                  <h2 id="mapa-titulo" className="text-2xl">
                    Mapa de la familia
                  </h2>
                  <p className="label-caps" role="status">
                    {normas.length} documentos visibles
                  </p>
                </div>
                {normas.length === 0 ? (
                  <p className="text-sm text-ink-soft">
                    No hay documentos visibles en el mapa para los filtros aplicados.
                  </p>
                ) : (
                  <svg viewBox={`0 0 ${MAPA_ANCHO} ${mapa.alto}`} className="min-w-[700px]">
                    {DOCUMENT_GROUPS.map((key) => {
                      const pos = { x: columnasX[key], y: mapa.y[key] }
                      const items = normas.filter((norma) => norma.grupo === key)
                      if (items.length === 0) return null
                      // Conector en árbol: un riel vertical a la izquierda y un tramo horizontal por
                      // caja, para que ninguna línea cruce el texto de otra caja.
                      const rielX = pos.x + 6
                      const cajaX = pos.x + 18
                      const cajaY = (index: number) => pos.y + 20 + index * PASO
                      const centroY = (index: number) => cajaY(index) + CAJA_ALTO / 2
                      return (
                        <g key={key}>
                          <text
                            x={pos.x}
                            y={pos.y - 12}
                            className="fill-ink font-sans text-[11px] font-semibold uppercase tracking-widest"
                          >
                            {GROUP_LABELS[key]}
                          </text>
                          <line
                            x1={rielX}
                            y1={pos.y + 8}
                            x2={rielX}
                            y2={centroY(items.length - 1)}
                            stroke="var(--color-line)"
                            strokeWidth="1"
                          />
                          {items.map((norma, index) => (
                            <line
                              key={`tramo-${norma.id}`}
                              x1={rielX}
                              y1={centroY(index)}
                              x2={cajaX}
                              y2={centroY(index)}
                              stroke="var(--color-line)"
                              strokeWidth="1"
                            />
                          ))}
                          <circle cx={rielX} cy={pos.y + 8} r="6" fill="var(--color-accent)" />
                          {items.map((norma, index) => (
                            <a
                              key={norma.id}
                              href={`/normas/${norma.id}`}
                              aria-label={`Abrir la ficha de ${norma.codigo} ${norma.tituloResumido}`}
                              onClick={(event) => {
                                event.preventDefault()
                                navigate(`/normas/${norma.id}`)
                              }}
                            >
                              <rect
                                x={cajaX}
                                y={cajaY(index)}
                                width={CAJA_ANCHO}
                                height={CAJA_ALTO}
                                rx="4"
                                fill="var(--color-paper-deep)"
                                stroke="var(--color-line)"
                              />
                              <text
                                x={cajaX + 9}
                                y={cajaY(index) + 15}
                                className="fill-[var(--color-accent)] font-sans text-[10px] font-semibold"
                              >
                                {norma.codigo}
                              </text>
                              <text
                                x={cajaX + 9}
                                y={cajaY(index) + 29}
                                className="fill-ink font-sans text-[10px]"
                              >
                                {norma.tituloResumido}
                              </text>
                            </a>
                          ))}
                        </g>
                      )
                    })}
                  </svg>
                )}
                <p className="mt-3 text-xs text-ink-soft">
                  Los nodos están agrupados por tipo de documento. Cada caja abre la ficha de la
                  norma.
                </p>
              </section>
            </div>
          )}

          {vista === 'indice' && (
            <div id="panel-indice" role="tabpanel" aria-labelledby="pestana-indice">
              <div className="mb-4 flex items-baseline justify-between gap-4">
                <h2 className="text-2xl">Índice general</h2>
                <p className="label-caps" role="status">
                  {normas.length} documentos visibles
                </p>
              </div>
              {normas.length === 0 ? (
                <EmptyState message="No hay documentos que coincidan con la búsqueda." />
              ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {normas.map((norma) => (
                    <article
                      id={`norma-${norma.id}`}
                      key={norma.id}
                      className="card flex flex-col justify-between"
                    >
                      <div>
                        <p className="label-caps text-accent">{norma.codigo}</p>
                        <h3 className="mt-2 text-2xl leading-tight">{norma.tituloResumido}</h3>
                        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-ink-soft">
                          {norma.proposito}
                        </p>
                      </div>
                      <div className="mt-6 flex items-center justify-between border-t border-line pt-4 text-xs text-ink-soft">
                        <span>
                          {ACCESS_LABELS[norma.acceso as keyof typeof ACCESS_LABELS] ??
                            norma.acceso}
                        </span>
                        <Link
                          to={`/normas/${norma.id}`}
                          className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-ink hover:text-accent"
                        >
                          Abrir ficha <ArrowUpRight size={14} aria-hidden="true" />
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </>
  )
}
