import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import type { PasoTutorial } from './tutorialPasos'

const MARGEN = 8
const SEPARACION = 14

interface Caja {
  top: number
  left: number
  width: number
  height: number
}

// Solo se guían los elementos que existen y se ven (cambian según el rol y la pantalla).
function elementoVisible(selector: string): HTMLElement | null {
  const elemento = document.querySelector<HTMLElement>(selector)
  if (!elemento) return null
  const caja = elemento.getBoundingClientRect()
  if (caja.width === 0 || caja.height === 0) return null
  if (caja.right <= 0 || caja.left >= window.innerWidth) return null
  return elemento
}

// Oscurece la página, ilumina el elemento de cada paso y muestra una tarjeta con la explicación.
export function Tutorial({
  titulo,
  pasos,
  onCerrar,
}: {
  titulo: string
  pasos: PasoTutorial[]
  onCerrar: () => void
}) {
  const [disponibles] = useState(() => pasos.filter((paso) => elementoVisible(paso.selector)))
  const [indice, setIndice] = useState(0)
  const [foco, setFoco] = useState<Caja | null>(null)
  const [tarjeta, setTarjeta] = useState<{ top: number; left: number } | null>(null)
  const tarjetaRef = useRef<HTMLDivElement>(null)
  const principalRef = useRef<HTMLButtonElement>(null)
  const paso = disponibles[indice]
  const ultimo = indice === disponibles.length - 1

  const medir = useCallback(() => {
    if (!paso) return
    const elemento = document.querySelector<HTMLElement>(paso.selector)
    if (!elemento) return
    const caja = elemento.getBoundingClientRect()
    const altoTarjeta = tarjetaRef.current?.offsetHeight ?? 240
    const top = Math.max(caja.top - MARGEN, 8)
    let bottom = Math.min(caja.bottom + MARGEN, window.innerHeight - 8)
    const cabeAbajo = bottom + SEPARACION + altoTarjeta <= window.innerHeight - 12
    const cabeArriba = top - SEPARACION - altoTarjeta >= 12
    // Elemento muy alto: se ilumina su parte superior y la tarjeta queda debajo, sin taparlo.
    if (!cabeAbajo && !cabeArriba)
      bottom = Math.max(top + 48, window.innerHeight - altoTarjeta - SEPARACION - 16)
    setFoco({
      top,
      left: caja.left - MARGEN,
      width: caja.width + MARGEN * 2,
      height: bottom - top,
    })
  }, [paso])

  // Al cambiar de paso: centrar el elemento; si es muy alto, mostrar su comienzo.
  useLayoutEffect(() => {
    if (!paso) return
    const elemento = document.querySelector<HTMLElement>(paso.selector)
    if (!elemento) return
    // Desplazamiento inmediato: con el scroll suave de la página el foco se mediría a mitad de camino.
    if (elemento.getBoundingClientRect().height > window.innerHeight * 0.45) {
      elemento.scrollIntoView({ block: 'start', behavior: 'instant' })
      window.scrollBy({ top: window.innerWidth < 768 ? -84 : -24, behavior: 'instant' })
    } else {
      elemento.scrollIntoView({ block: 'center', behavior: 'instant' })
    }
    medir()
  }, [paso, medir])

  useEffect(() => {
    window.addEventListener('resize', medir)
    window.addEventListener('scroll', medir, true)
    return () => {
      window.removeEventListener('resize', medir)
      window.removeEventListener('scroll', medir, true)
    }
  }, [medir])

  // La tarjeta va debajo del elemento; si no cabe, encima; si tampoco, al pie de la pantalla.
  useLayoutEffect(() => {
    const elemento = tarjetaRef.current
    if (!elemento || !foco) return
    const alto = elemento.offsetHeight
    const ancho = elemento.offsetWidth
    const abajo = foco.top + foco.height + SEPARACION
    const arriba = foco.top - SEPARACION - alto
    const top =
      abajo + alto <= window.innerHeight - 12
        ? abajo
        : arriba >= 12
          ? arriba
          : window.innerHeight - alto - 16
    const left = Math.min(Math.max(foco.left, 16), window.innerWidth - ancho - 16)
    setTarjeta({ top, left })
  }, [foco, indice])

  const tarjetaLista = tarjeta !== null
  useEffect(() => {
    principalRef.current?.focus()
  }, [indice, tarjetaLista])

  const siguiente = useCallback(() => {
    if (ultimo) onCerrar()
    else setIndice((actual) => actual + 1)
  }, [ultimo, onCerrar])
  const anterior = useCallback(() => setIndice((actual) => Math.max(0, actual - 1)), [])

  useEffect(() => {
    const teclas = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCerrar()
      else if (event.key === 'ArrowRight') siguiente()
      else if (event.key === 'ArrowLeft') anterior()
      else if (event.key === 'Tab') {
        // El foco no sale de la tarjeta mientras dura el tutorial.
        const botones = Array.from(
          tarjetaRef.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? [],
        )
        if (botones.length === 0) return
        const posicion = botones.indexOf(document.activeElement as HTMLButtonElement)
        event.preventDefault()
        const destino = event.shiftKey
          ? (posicion - 1 + botones.length) % botones.length
          : (posicion + 1) % botones.length
        botones[destino]?.focus()
      }
    }
    window.addEventListener('keydown', teclas)
    return () => window.removeEventListener('keydown', teclas)
  }, [onCerrar, siguiente, anterior])

  if (!paso) {
    return createPortal(
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/60 p-4">
        <div role="dialog" aria-modal="true" className="card max-w-sm bg-paper">
          <p className="mb-4 text-sm">Esta sección no tiene pasos disponibles en este momento.</p>
          <button type="button" className="button-primary" onClick={onCerrar} autoFocus>
            Entendido
          </button>
        </div>
      </div>,
      document.body,
    )
  }

  return createPortal(
    <>
      {/* Capa transparente: bloquea clics en la página mientras dura el tutorial. */}
      <div className="fixed inset-0 z-[70]" aria-hidden="true" />
      {foco && (
        <>
          {/* Cuatro paneles oscuros alrededor del elemento: arriba, abajo, izquierda y derecha. */}
          {[
            { top: 0, left: 0, right: 0, height: Math.max(foco.top, 0) },
            { top: foco.top + foco.height, left: 0, right: 0, bottom: 0 },
            { top: foco.top, left: 0, width: Math.max(foco.left, 0), height: foco.height },
            { top: foco.top, left: foco.left + foco.width, right: 0, height: foco.height },
          ].map((estilo, posicion) => (
            <div
              key={posicion}
              className="tutorial-velo pointer-events-none fixed z-[71]"
              style={estilo}
              aria-hidden="true"
            />
          ))}
          <div
            className="tutorial-foco pointer-events-none fixed z-[71] rounded-editorial"
            style={{ top: foco.top, left: foco.left, width: foco.width, height: foco.height }}
            aria-hidden="true"
          />
        </>
      )}
      <div
        ref={tarjetaRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-titulo"
        aria-describedby="tutorial-texto"
        className="fixed z-[72] w-[min(24rem,calc(100vw-2rem))] rounded-editorial border border-line bg-paper p-5 shadow-2xl transition-[top,left] duration-300"
        style={tarjeta ?? { top: -9999, left: 16 }}
      >
        <div className="mb-2 flex items-start justify-between gap-3">
          <p className="label-caps text-accent">
            {titulo} · Paso {indice + 1} de {disponibles.length}
          </p>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar tutorial"
            className="-mr-2 -mt-2 inline-flex size-11 shrink-0 items-center justify-center text-ink-soft hover:text-ink"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <h2 id="tutorial-titulo" className="text-2xl leading-tight">
          {paso.titulo}
        </h2>
        <p id="tutorial-texto" className="mt-2 text-sm leading-relaxed text-ink-soft">
          {paso.texto}
        </p>
        <div className="mt-4 flex items-center gap-1" aria-hidden="true">
          {disponibles.map((item, posicion) => (
            <span
              key={item.selector}
              className={`h-1.5 flex-1 rounded-full ${posicion <= indice ? 'bg-accent' : 'bg-line'}`}
            />
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onCerrar}
            className="px-1 text-sm text-ink-soft underline-offset-4 hover:text-ink hover:underline"
          >
            Saltar tutorial
          </button>
          <div className="flex gap-2">
            {indice > 0 && (
              <button type="button" className="button-secondary px-4" onClick={anterior}>
                <ArrowLeft size={16} aria-hidden="true" /> Anterior
              </button>
            )}
            <button
              ref={principalRef}
              type="button"
              className="button-primary px-4"
              onClick={siguiente}
            >
              {ultimo ? 'Terminar' : 'Siguiente'}
              {!ultimo && <ArrowRight size={16} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </>,
    document.body,
  )
}
