import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowUpRight, ExternalLink } from 'lucide-react'
import { ACCESS_LABELS, describirRoles, GROUP_LABELS, type Norma } from '@iso/shared'
import { api } from '../lib/api'
import { EmptyState, ErrorMessage } from '../components/ui'
import { useAuth } from '../context/AuthContext'

export function FichaNorma() {
  const { id } = useParams()
  const { canWrite } = useAuth()
  const [norma, setNorma] = useState<Norma | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api<Norma>(`/api/normas/${id}`)
      .then(setNorma)
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : 'Error al cargar la norma'),
      )
  }, [id])

  if (error) return <ErrorMessage message={error} />
  if (!norma)
    return (
      <p className="p-10 text-ink-soft" role="status">
        Cargando ficha…
      </p>
    )

  const totalItems = norma.apartados.reduce((sum, apartado) => sum + apartado.items.length, 0)

  return (
    <article>
      <div className="mb-8 grid gap-8 md:grid-cols-[1fr_260px]">
        <div>
          <p className="label-caps text-accent">
            {GROUP_LABELS[norma.grupo as keyof typeof GROUP_LABELS] ?? norma.grupo}
          </p>
          <p className="mt-4 font-display text-8xl leading-none text-accent">{norma.codigo}</p>
          <h1 className="mt-4 max-w-3xl text-4xl leading-tight md:text-5xl">
            {norma.tituloResumido}
          </h1>
          <p className="mt-3 max-w-3xl text-sm italic text-ink-soft">{norma.titulo}</p>
          <p className="mt-4 text-sm text-ink-soft">
            Edición {norma.edicion} · {norma.tipo} · {norma.anio}
          </p>
        </div>
        <aside className="card h-fit border-l-4 border-l-accent md:sticky md:top-8">
          <p className="label-caps mb-3">Ficha rápida</p>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-ink-soft">Audiencia</dt>
              <dd>{norma.audiencia}</dd>
            </div>
            <div>
              <dt className="text-ink-soft">Acceso</dt>
              <dd>{ACCESS_LABELS[norma.acceso as keyof typeof ACCESS_LABELS] ?? norma.acceso}</dd>
            </div>
            <div>
              <dt className="text-ink-soft">Ítems de verificación</dt>
              <dd>{totalItems}</dd>
            </div>
          </dl>
          <a
            className="button-secondary mt-6 w-full"
            href={norma.enlaceOficial}
            target="_blank"
            rel="noopener noreferrer"
          >
            Descargar o consultar norma <ExternalLink size={15} aria-hidden="true" />
          </a>
          <p className="mt-2 text-xs leading-relaxed text-ink-soft">
            Enlace a la ficha oficial. El sistema no almacena copias de documentos protegidos.
          </p>
          {canWrite ? (
            <Link className="button-primary mt-4 w-full" to={`/evaluaciones/nueva/${norma.id}`}>
              Evaluar esta norma <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          ) : (
            <Link className="button-secondary mt-4 w-full" to="/evaluaciones">
              Ver evaluaciones registradas <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          )}
        </aside>
      </div>

      <section className="mb-10 max-w-3xl" aria-labelledby="introduccion">
        <h2 id="introduccion" className="mb-4 text-3xl">
          Introducción
        </h2>
        <div className="prose-editorial">
          {norma.introduccion.split(/\n\s*\n/).map((parrafo, indice) => (
            <p key={indice}>{parrafo}</p>
          ))}
        </div>
      </section>

      <div className="grid gap-10 md:grid-cols-2">
        <section aria-labelledby="contenido">
          <h2 id="contenido" className="mb-4 text-3xl">
            Contenido principal
          </h2>
          <ul className="space-y-2 text-sm text-ink-soft">
            {norma.contenidoPrincipal.map((item, indice) => (
              <li key={indice} className="flex gap-3 border-b border-line pb-2">
                <span className="text-accent">{String(indice + 1).padStart(2, '0')}</span>
                {item}
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="relaciones">
          <h2 id="relaciones" className="mb-4 text-3xl">
            Relaciones
          </h2>
          <div className="space-y-4 text-sm">
            <div>
              <p className="label-caps mb-2">Perfiles relacionados</p>
              <p className="text-ink-soft">
                {norma.perfilesRelacionados.join(' · ') || 'No aplica'}
              </p>
            </div>
            <div>
              <p className="label-caps mb-2">Normas vinculadas</p>
              <p className="text-ink-soft">
                {norma.normasVinculadas.join(' · ') || 'No registradas'}
              </p>
            </div>
          </div>
        </section>
      </div>

      <section className="mt-12" aria-labelledby="verificacion">
        <h2 id="verificacion" className="mb-4 text-3xl">
          Lista de verificación
        </h2>
        {norma.apartados.length === 0 ? (
          <EmptyState message="Esta norma aún no tiene apartados registrados." />
        ) : (
          <div className="space-y-4">
            {norma.apartados.map((apartado) => (
              <div key={apartado.id} className="card">
                <div className="mb-3 flex items-baseline gap-3">
                  <span className="font-display text-2xl text-accent">{apartado.codigo}</span>
                  <h3 className="text-xl">{apartado.nombre}</h3>
                </div>
                <ul className="divide-y divide-line">
                  {apartado.items.map((item) => (
                    <li
                      key={item.id}
                      className="grid gap-1 py-3 text-sm md:grid-cols-[110px_1fr_180px]"
                    >
                      <span className="font-medium text-accent">{item.codigo}</span>
                      <span>{item.enunciado}</span>
                      <span className="text-xs text-ink-soft">
                        {describirRoles(item.rolResponsable)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <footer className="mt-12 border-t border-line pt-6 text-xs text-ink-soft">
        <p className="label-caps mb-2">Fuentes consultadas</p>
        <ul className="space-y-1">
          {norma.fuentes.map((fuente, indice) => (
            <li key={indice}>{fuente}</li>
          ))}
        </ul>
      </footer>
    </article>
  )
}
