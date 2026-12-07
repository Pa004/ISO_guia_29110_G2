import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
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

const columns: Record<DocumentGroup, { x: number; y: number }> = {
  'vision-general': { x: 40, y: 40 },
  perfiles: { x: 230, y: 40 },
  'evaluacion-certificacion': { x: 420, y: 40 },
  guias: { x: 40, y: 190 },
}

export function Biblioteca() {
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

  const normas = useMemo(
    () =>
      (catalogo?.normas ?? []).filter((norma) => {
        const texto =
          `${norma.codigo} ${norma.titulo} ${norma.tituloResumido} ${norma.introduccion}`.toLowerCase()
        return texto.includes(termino.toLowerCase()) && (grupo === '' || norma.grupo === grupo)
      }),
    [catalogo, termino, grupo],
  )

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
          <section
            className="card mb-10 overflow-x-auto"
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
            <svg viewBox="0 0 620 480" className="min-w-[600px]">
              {DOCUMENT_GROUPS.map((key) => {
                const pos = columns[key]
                const items = catalogo.normas.filter((norma) => norma.grupo === key)
                return (
                  <g key={key}>
                    <text
                      x={pos.x}
                      y={pos.y - 12}
                      className="fill-ink font-sans text-[11px] font-semibold uppercase tracking-widest"
                    >
                      {GROUP_LABELS[key]}
                    </text>
                    {items.map((norma, index) => (
                      <g key={norma.id}>
                        <line
                          x1={pos.x + 60}
                          y1={pos.y + 8}
                          x2={pos.x + 6}
                          y2={pos.y + 34 + index * 34}
                          stroke="var(--color-line)"
                          strokeWidth="1"
                        />
                        <a
                          href={`#norma-${norma.id}`}
                          aria-label={`Ir a la ficha de ${norma.codigo}`}
                        >
                          <circle cx={pos.x + 60} cy={pos.y + 8} r="6" fill="var(--color-accent)" />
                        </a>
                      </g>
                    ))}
                  </g>
                )
              })}
              {catalogo.normas.map((norma) => {
                const key = norma.grupo as DocumentGroup
                const pos = columns[key] ?? columns.guias
                const index = catalogo.normas.filter(
                  (item) => item.grupo === key && item.id < norma.id,
                ).length
                return (
                  <g key={`n-${norma.id}`}>
                    <a href={`#norma-${norma.id}`} aria-label={`Ir a la ficha de ${norma.codigo}`}>
                      <rect
                        x={pos.x}
                        y={pos.y + 20 + index * 34}
                        width="170"
                        height="26"
                        rx="4"
                        fill="var(--color-paper-deep)"
                        stroke="var(--color-line)"
                      />
                      <text
                        x={pos.x + 9}
                        y={pos.y + 37 + index * 34}
                        className="fill-ink font-sans text-[10px]"
                      >
                        {norma.codigo} · {norma.tituloResumido.slice(0, 20)}
                      </text>
                    </a>
                  </g>
                )
              })}
            </svg>
            <p className="mt-3 text-xs text-ink-soft">
              Los nodos están agrupados por tipo de documento. Cada enlace abre la ficha
              correspondiente en la lista inferior.
            </p>
          </section>

          <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filtrar por grupo">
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
                      {ACCESS_LABELS[norma.acceso as keyof typeof ACCESS_LABELS] ?? norma.acceso}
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
        </>
      )}
    </>
  )
}
