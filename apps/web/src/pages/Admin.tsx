// M7 · Administración: pestañas de usuarios y de contenido normativo, con confirmación de borrados.
import { useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { ErrorMessage, PageHeader } from '../components/ui'
import { ContenidoAdmin } from '../components/admin/ContenidoAdmin'
import { UsuariosAdmin } from '../components/admin/UsuariosAdmin'
import {
  mensajeDeError,
  type AccionesAdmin,
  type BorradoPendiente,
} from '../components/admin/tipos'

type Seccion = 'usuarios' | 'contenido'

const SECCIONES: Array<{ id: Seccion; etiqueta: string }> = [
  { id: 'usuarios', etiqueta: 'Usuarios' },
  { id: 'contenido', etiqueta: 'Contenido normativo' },
]

export function Admin() {
  // La sección vive en la URL (?seccion=contenido) para conservarla al recargar.
  const [searchParams, setSearchParams] = useSearchParams()
  const seccion: Seccion = searchParams.get('seccion') === 'contenido' ? 'contenido' : 'usuarios'
  const pestanas = useRef<Array<HTMLButtonElement | null>>([])
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [pendiente, setPendiente] = useState<BorradoPendiente | null>(null)
  const [borrando, setBorrando] = useState(false)

  const acciones = useMemo<AccionesAdmin>(
    () => ({
      avisar: (mensaje) => {
        setError('')
        setOk(mensaje)
      },
      fallar: (mensaje) => {
        setOk('')
        setError(mensaje)
      },
      pedirBorrado: (borrado) => {
        setError('')
        setOk('')
        setPendiente(borrado)
      },
    }),
    [],
  )

  const cambiarSeccion = (nueva: Seccion) => {
    setError('')
    setOk('')
    setPendiente(null)
    setSearchParams(nueva === 'usuarios' ? {} : { seccion: nueva }, { replace: true })
  }

  const moverPestana = (event: KeyboardEvent<HTMLButtonElement>, indice: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const destino =
      (indice + (event.key === 'ArrowRight' ? 1 : -1) + SECCIONES.length) % SECCIONES.length
    cambiarSeccion(SECCIONES[destino].id)
    pestanas.current[destino]?.focus()
  }

  const confirmarBorrado = async () => {
    if (!pendiente || borrando) return
    setBorrando(true)
    setError('')
    try {
      await api(pendiente.url, { method: 'DELETE' })
      setOk(`${pendiente.titulo}: completado`)
      pendiente.alTerminar()
      setPendiente(null)
    } catch (cause) {
      setError(mensajeDeError(cause, 'No se pudo eliminar'))
    } finally {
      setBorrando(false)
    }
  }

  return (
    <>
      <PageHeader eyebrow="M7 · Administración" title="Gestión del contenido y los usuarios" />

      <div
        className="mb-6 flex gap-1 border-b border-line"
        role="tablist"
        aria-label="Secciones de administración"
      >
        {SECCIONES.map((opcion, indice) => (
          <button
            key={opcion.id}
            ref={(elemento) => {
              pestanas.current[indice] = elemento
            }}
            id={`pestana-${opcion.id}`}
            type="button"
            role="tab"
            aria-selected={seccion === opcion.id}
            aria-controls={`panel-${opcion.id}`}
            tabIndex={seccion === opcion.id ? 0 : -1}
            onClick={() => cambiarSeccion(opcion.id)}
            onKeyDown={(event) => moverPestana(event, indice)}
            className={`-mb-px min-h-11 border-b-2 px-4 text-sm ${
              seccion === opcion.id
                ? 'border-accent font-medium text-ink'
                : 'border-transparent text-ink-soft hover:text-ink'
            }`}
          >
            {opcion.etiqueta}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-4">
          <ErrorMessage message={error} />
        </div>
      )}
      {ok && (
        <p
          className="mb-4 rounded-editorial border border-success/50 bg-success/10 p-3 text-sm text-ink"
          role="status"
        >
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

      <div id={`panel-${seccion}`} role="tabpanel" aria-labelledby={`pestana-${seccion}`}>
        {seccion === 'usuarios' ? (
          <UsuariosAdmin acciones={acciones} />
        ) : (
          <ContenidoAdmin acciones={acciones} />
        )}
      </div>
    </>
  )
}
