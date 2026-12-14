// Asistente de evaluación: ventana de permiso antes de analizar y panel lateral con la
// justificación de cada propuesta. La IA solo propone; el evaluador acepta o elige otra respuesta.
import { useEffect, useId, useRef, useState } from 'react'
import { Check, CircleCheck, CircleX, FileText, Quote, Sparkles, X } from 'lucide-react'
import {
  ANSWER_LABELS,
  type AnswerValue,
  type ItemVerificacion,
  type PropuestaIA,
} from '@iso/shared'
import { Modal } from './Modal'

export type AlcanceAnalisis = 'sin-responder' | 'todos'

const COLOR_VALOR: Record<AnswerValue, string> = {
  C: 'bg-success text-white',
  P: 'bg-warning text-ink',
  NC: 'bg-danger text-white',
  NA: 'bg-ink-soft text-white',
}

const TEXTO_CONFIANZA = {
  alta: 'Confianza alta',
  media: 'Confianza media',
  baja: 'Confianza baja: revísala con cuidado',
}

export function EtiquetaValor({ valor }: { valor: AnswerValue }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${COLOR_VALOR[valor]}`}
    >
      {ANSWER_LABELS[valor]}
    </span>
  )
}

// Explica qué se analiza y dónde, y pide confirmar que las propuestas se revisarán una por una.
export function VentanaAsistente({
  sinResponder,
  total,
  analizando,
  onAnalizar,
  onCerrar,
}: {
  sinResponder: number
  total: number
  analizando: boolean
  onAnalizar: (alcance: AlcanceAnalisis) => void
  onCerrar: () => void
}) {
  const [alcance, setAlcance] = useState<AlcanceAnalisis>(
    sinResponder > 0 ? 'sin-responder' : 'todos',
  )
  const [acepta, setAcepta] = useState(false)
  const cantidad = alcance === 'todos' ? total : sinResponder

  return (
    <Modal
      titulo="Proponer respuestas con IA"
      descripcion="El asistente compara cada ítem de la norma con sus evidencias y propone una respuesta."
      onCerrar={onCerrar}
    >
      <form
        className="space-y-5 text-sm"
        onSubmit={(event) => {
          event.preventDefault()
          if (acepta && cantidad > 0) onAnalizar(alcance)
        }}
      >
        <div className="rounded-editorial border border-line bg-paper-deep/60 p-4">
          <p className="label-caps mb-2">Qué se analiza</p>
          <ul className="list-disc space-y-1 pl-5 text-ink-soft">
            <li>
              El texto de las evidencias adjuntas: PDF con texto, Word (.docx), Excel (.xlsx) y
              texto (.txt). De las imágenes y los enlaces solo se usa el nombre o la descripción.
            </li>
            <li>La observación escrita en cada ítem.</li>
            <li>
              Lo que pide la norma: el enunciado, la evidencia esperada, la revisión o aprobación y
              los roles responsables del Perfil Básico.
            </li>
          </ul>
        </div>
        <p className="text-ink-soft">
          El análisis se hace en el servidor de esta aplicación con un sistema experto de reglas: no
          se envía ningún dato a servicios externos. Las propuestas no se guardan hasta que las
          aceptes y pulses «Guardar respuestas».
        </p>

        <fieldset>
          <legend className="label-caps mb-2">Ítems a analizar</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ['sin-responder', 'Solo sin respuesta', `${sinResponder} ítems pendientes`],
                ['todos', 'Todos los ítems', `${total} ítems · reevaluación anual`],
              ] as const
            ).map(([valor, titulo, detalle]) => (
              <label
                key={valor}
                className={`flex cursor-pointer gap-3 rounded-editorial border p-3 ${
                  alcance === valor ? 'border-accent bg-white' : 'border-line bg-white/60'
                }`}
              >
                <input
                  type="radio"
                  name="alcance"
                  value={valor}
                  checked={alcance === valor}
                  onChange={() => setAlcance(valor)}
                  className="mt-1 accent-[var(--color-accent)]"
                />
                <span>
                  <span className="block font-medium text-ink">{titulo}</span>
                  <span className="text-xs text-ink-soft">{detalle}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="flex cursor-pointer gap-3">
          <input
            type="checkbox"
            checked={acepta}
            onChange={(event) => setAcepta(event.target.checked)}
            className="mt-1 accent-[var(--color-accent)]"
          />
          <span>
            Entiendo que son propuestas: debo revisar cada una y aceptarla o elegir otra respuesta.
          </span>
        </label>

        <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4">
          <button type="button" className="button-secondary" onClick={onCerrar}>
            Cancelar
          </button>
          <button
            type="submit"
            className="button-primary"
            disabled={!acepta || cantidad === 0 || analizando}
          >
            <Sparkles size={16} aria-hidden="true" />
            {analizando
              ? 'Analizando…'
              : `Analizar ${cantidad} ${cantidad === 1 ? 'ítem' : 'ítems'}`}
          </button>
        </div>
      </form>
    </Modal>
  )
}

// Panel que se abre al costado con la justificación de la propuesta, criterio por criterio.
export function PanelJustificacion({
  item,
  propuesta,
  valorActual,
  pendiente,
  revisadoPor,
  editable,
  onAceptar,
  onDescartar,
  onCerrar,
}: {
  item: ItemVerificacion
  propuesta: PropuestaIA
  valorActual: AnswerValue | null
  pendiente: boolean
  revisadoPor: string
  editable: boolean
  onAceptar: () => void
  onDescartar: () => void
  onCerrar: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()

  useEffect(() => {
    const panel = ref.current
    const previo = document.activeElement as HTMLElement | null
    if (panel && !panel.open) panel.showModal()
    return () => {
      panel?.close()
      previo?.focus()
    }
  }, [])

  const cumplidos = propuesta.criterios.filter((criterio) => criterio.cumplido).length

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-titulo`}
      onCancel={(event) => {
        event.preventDefault()
        onCerrar()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCerrar()
      }}
      className="panel-lateral fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-[min(100vw,30rem)] max-w-none overflow-y-auto border-l border-line bg-paper p-0 text-ink shadow-2xl backdrop:bg-ink/40"
    >
      <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-paper px-6 py-4">
        <div>
          <p className="label-caps flex items-center gap-1.5 text-accent">
            <Sparkles size={14} aria-hidden="true" /> Justificación de la IA
          </p>
          <h2 id={`${id}-titulo`} className="mt-1 text-2xl leading-tight">
            {item.codigo}
          </h2>
          <p className="mt-1 text-sm text-ink-soft">{item.enunciado}</p>
        </div>
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar justificación"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-editorial text-ink-soft hover:bg-paper-deep hover:text-ink"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-6 px-6 py-5 text-sm">
        <section className="rounded-editorial border border-line bg-white p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-ink-soft">Propuesta:</span>
            <EtiquetaValor valor={propuesta.valor} />
            <span className="text-xs text-ink-soft">{TEXTO_CONFIANZA[propuesta.confianza]}</span>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
              <span
                className="block h-full rounded-full bg-accent"
                style={{ width: `${propuesta.puntaje}%` }}
              />
            </span>
            <span className="text-xs font-medium">{propuesta.puntaje} / 100</span>
          </div>
          <p className="mt-3 leading-relaxed text-ink">{propuesta.resumen}</p>
          <p className="mt-2 text-xs text-ink-soft">
            Umbrales: 80 o más propone Cumple; de 40 a 79, Cumple parcialmente; menos de 40, No
            cumple.
          </p>
        </section>

        <section>
          <h3 className="label-caps mb-3">
            Criterios evaluados · {cumplidos} de {propuesta.criterios.length} se cumplen
          </h3>
          <ol className="space-y-3">
            {propuesta.criterios.map((criterio) => {
              const Icono = criterio.cumplido ? CircleCheck : CircleX
              return (
                <li
                  key={criterio.clave}
                  className="rounded-editorial border border-line bg-white/80 p-3"
                >
                  <p className="flex items-start gap-2 font-medium">
                    <Icono
                      size={18}
                      aria-hidden="true"
                      className={`mt-0.5 shrink-0 ${criterio.cumplido ? 'text-success' : 'text-danger'}`}
                    />
                    <span>
                      <span className="sr-only">
                        {criterio.cumplido ? 'Se cumple: ' : 'Falta: '}
                      </span>
                      {criterio.titulo}
                    </span>
                  </p>
                  <p className="mt-1 pl-6 text-ink-soft">{criterio.detalle}</p>
                  {criterio.cita && (
                    <blockquote className="mt-2 ml-6 flex gap-2 rounded-editorial bg-paper-deep/70 p-2 text-xs italic text-ink">
                      <Quote size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
                      <span>
                        «{criterio.cita}»
                        {criterio.fuente && (
                          <span className="mt-1 block not-italic text-ink-soft">
                            — {criterio.fuente}
                          </span>
                        )}
                      </span>
                    </blockquote>
                  )}
                </li>
              )
            })}
          </ol>
        </section>

        <section>
          <h3 className="label-caps mb-2">Fuentes analizadas</h3>
          {propuesta.fuentesAnalizadas.length === 0 ? (
            <p className="text-ink-soft">Ninguna: el ítem no tenía evidencias ni observación.</p>
          ) : (
            <ul className="space-y-1">
              {propuesta.fuentesAnalizadas.map((fuente) => (
                <li key={fuente} className="flex items-center gap-2">
                  <FileText size={14} aria-hidden="true" className="shrink-0 text-ink-soft" />
                  <span className="truncate">{fuente}</span>
                  {propuesta.fuentesSinTexto.includes(fuente) && (
                    <span className="shrink-0 text-xs text-warning">solo el nombre</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-ink-soft">
            {propuesta.motor} · {new Date(propuesta.fecha).toLocaleString('es-EC')}
          </p>
        </section>
      </div>

      <div className="sticky bottom-0 border-t border-line bg-paper px-6 py-4">
        {pendiente && editable ? (
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" className="button-secondary" onClick={onDescartar}>
              Descartar
            </button>
            <button type="button" className="button-primary" onClick={onAceptar}>
              <Check size={16} aria-hidden="true" /> Aceptar «{ANSWER_LABELS[propuesta.valor]}»
            </button>
          </div>
        ) : (
          <p className="text-sm text-ink-soft">
            {pendiente
              ? 'Propuesta pendiente de revisión por un evaluador.'
              : valorActual === propuesta.valor
                ? `Propuesta aceptada${revisadoPor ? ` por ${revisadoPor}` : ''}.`
                : valorActual
                  ? `El evaluador eligió «${ANSWER_LABELS[valorActual]}» en lugar de la propuesta.`
                  : 'Propuesta sin aplicar.'}
          </p>
        )}
      </div>
    </dialog>
  )
}
