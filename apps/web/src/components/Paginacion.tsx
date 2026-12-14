// Paginación de tablas de 10 filas, usada en el Tablero y en Administración.
import { ChevronLeft, ChevronRight } from 'lucide-react'

export const FILAS_POR_PAGINA = 10

export function paginar<T>(lista: T[], pagina: number) {
  const paginas = Math.max(1, Math.ceil(lista.length / FILAS_POR_PAGINA))
  const actual = Math.min(pagina, paginas)
  const inicio = (actual - 1) * FILAS_POR_PAGINA
  return { visibles: lista.slice(inicio, inicio + FILAS_POR_PAGINA), paginas, actual, inicio }
}

export function Paginacion({
  etiqueta,
  unidad,
  total,
  inicio,
  mostrados,
  pagina,
  paginas,
  onCambiar,
}: {
  etiqueta: string
  unidad: string
  total: number
  inicio: number
  mostrados: number
  pagina: number
  paginas: number
  onCambiar: (pagina: number) => void
}) {
  if (total === 0) return null
  const boton =
    'inline-flex items-center gap-1 rounded-editorial border border-line px-3 text-ink disabled:opacity-40'
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-ink-soft">
      <p role="status">
        Mostrando {inicio + 1}–{inicio + mostrados} de {total} {unidad}
      </p>
      <nav className="flex items-center gap-2" aria-label={etiqueta}>
        <button
          type="button"
          className={boton}
          onClick={() => onCambiar(pagina - 1)}
          disabled={pagina === 1}
        >
          <ChevronLeft size={14} aria-hidden="true" /> Anterior
        </button>
        <span className="px-2">
          Página {pagina} de {paginas}
        </span>
        <button
          type="button"
          className={boton}
          onClick={() => onCambiar(pagina + 1)}
          disabled={pagina === paginas}
        >
          Siguiente <ChevronRight size={14} aria-hidden="true" />
        </button>
      </nav>
    </div>
  )
}
