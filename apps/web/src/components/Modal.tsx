import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'

const ANCHOS = {
  md: 'w-[min(94vw,40rem)]',
  lg: 'w-[min(94vw,56rem)]',
  xl: 'w-[min(94vw,72rem)]',
}

// Ventana sobre la página para registrar o editar. Usa <dialog> nativo: atrapa el foco,
// se cierra con Esc y devuelve el foco al botón que la abrió.
export function Modal({
  titulo,
  descripcion,
  ancho = 'md',
  onCerrar,
  children,
}: {
  titulo: string
  descripcion?: string
  ancho?: keyof typeof ANCHOS
  onCerrar: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()

  useEffect(() => {
    const dialogo = ref.current
    const previo = document.activeElement as HTMLElement | null
    const desbordeAnterior = document.body.style.overflow
    if (dialogo && !dialogo.open) {
      dialogo.showModal()
      // Primero el primer campo de texto; si no hay, el primer combo.
      const campo =
        dialogo.querySelector<HTMLElement>(
          'input:not([disabled]):not([type=hidden]), textarea:not([disabled])',
        ) ?? dialogo.querySelector<HTMLElement>('select:not([disabled])')
      campo?.focus()
    }
    document.body.style.overflow = 'hidden'
    return () => {
      dialogo?.close()
      document.body.style.overflow = desbordeAnterior
      previo?.focus()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-titulo`}
      aria-describedby={descripcion ? `${id}-descripcion` : undefined}
      onCancel={(event) => {
        event.preventDefault()
        onCerrar()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCerrar()
      }}
      className={`${ANCHOS[ancho]} m-auto max-h-[90vh] overflow-y-auto rounded-editorial border border-line bg-paper p-0 text-ink shadow-2xl backdrop:bg-ink/50 backdrop:backdrop-blur-sm`}
    >
      <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-paper px-6 py-4">
        <div>
          <h2 id={`${id}-titulo`} className="text-2xl leading-tight">
            {titulo}
          </h2>
          {descripcion && (
            <p id={`${id}-descripcion`} className="mt-1 text-sm text-ink-soft">
              {descripcion}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-editorial text-ink-soft hover:bg-paper-deep hover:text-ink"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="px-6 py-5">{children}</div>
    </dialog>
  )
}
