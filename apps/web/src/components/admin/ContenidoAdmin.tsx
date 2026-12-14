// Gestión del contenido normativo: familia → norma → apartado → ítem.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Eye, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import {
  ACCESS_LABELS,
  describirRoles,
  FAMILIA_PERFIL_BASICO,
  GROUP_LABELS,
  type Apartado,
  type Familia,
  type ItemVerificacion,
  type Norma,
} from '@iso/shared'
import { api } from '../../lib/api'
import { Paginacion, paginar } from '../Paginacion'
import { mensajeDeError, type AccionesAdmin } from './tipos'
import {
  FormularioApartado,
  FormularioFamilia,
  FormularioItem,
  FormularioNorma,
} from './formularios'

interface ImpactoNorma {
  apartados: number
  items: number
  evaluaciones: number
  respuestas: number
  evidencias: number
  historial: number
}

const siguienteOrden = (lista: Array<{ orden: number }>) =>
  lista.reduce((maximo, item) => Math.max(maximo, item.orden), 0) + 1

const botonIcono =
  'inline-flex size-11 items-center justify-center text-ink-soft hover:text-accent disabled:opacity-40'
const botonIconoPeligro =
  'inline-flex size-11 items-center justify-center text-ink-soft hover:text-danger'

export function ContenidoAdmin({ acciones }: { acciones: AccionesAdmin }) {
  const [catalogo, setCatalogo] = useState<{ familias: Familia[]; normas: Norma[] } | null>(null)
  const [familiaId, setFamiliaId] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [pagina, setPagina] = useState(1)
  const [formFamilia, setFormFamilia] = useState(false)
  // undefined: formulario cerrado; null: norma nueva; Norma: la que se edita.
  const [normaEnForm, setNormaEnForm] = useState<Norma | null | undefined>(undefined)
  const [seleccionadaId, setSeleccionadaId] = useState<number | null>(null)
  const detalleRef = useRef<HTMLHeadingElement>(null)

  const cargar = () => {
    api<{ familias: Familia[]; normas: Norma[] }>('/api/catalogo')
      .then((datos) => {
        setCatalogo(datos)
        setFamiliaId((actual) => actual || String(datos.familias[0]?.id ?? ''))
      })
      .catch((cause: unknown) =>
        acciones.fallar(mensajeDeError(cause, 'Error al cargar el contenido')),
      )
  }

  useEffect(cargar, [])

  const normasFamilia = useMemo(
    () => (catalogo?.normas ?? []).filter((norma) => String(norma.familiaId) === familiaId),
    [catalogo, familiaId],
  )
  const filtradas = useMemo(() => {
    const termino = busqueda.trim().toLowerCase()
    return normasFamilia.filter((norma) =>
      `${norma.codigo} ${norma.titulo} ${norma.tituloResumido}`.toLowerCase().includes(termino),
    )
  }, [normasFamilia, busqueda])
  const { visibles, paginas, actual, inicio } = paginar(filtradas, pagina)
  const seleccionada = catalogo?.normas.find((norma) => norma.id === seleccionadaId)

  useEffect(() => {
    if (seleccionadaId !== null) detalleRef.current?.focus()
  }, [seleccionadaId])

  const pedirBorradoNorma = async (norma: Norma) => {
    try {
      const impacto = await api<ImpactoNorma>(`/api/admin/normas/${norma.id}/impacto`)
      acciones.pedirBorrado({
        url: `/api/admin/normas/${norma.id}?confirmar=true`,
        titulo: `Eliminar la norma ${norma.codigo}`,
        detalle: [
          `${impacto.apartados} apartados y ${impacto.items} ítems de verificación`,
          `${impacto.evaluaciones} evaluaciones con ${impacto.respuestas} respuestas`,
          `${impacto.evidencias} evidencias y ${impacto.historial} registros de historial`,
        ],
        alTerminar: () => {
          if (seleccionadaId === norma.id) setSeleccionadaId(null)
          cargar()
        },
      })
    } catch (cause) {
      acciones.fallar(mensajeDeError(cause, 'No se pudo consultar el impacto'))
    }
  }

  if (!catalogo)
    return (
      <p className="text-sm text-ink-soft" role="status">
        Cargando contenido…
      </p>
    )

  return (
    <div>
      <p className="mb-5 max-w-3xl text-sm text-ink-soft">
        Normas que muestra la biblioteca y sus listas de verificación. El contenido se organiza en
        familia → norma → apartado → ítem: elige una norma para ver y editar sus apartados e ítems.
      </p>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-full max-w-xs">
          <label className="label-caps mb-1 block" htmlFor="admin-familia">
            Familia de normas
          </label>
          <select
            id="admin-familia"
            className="field"
            value={familiaId}
            onChange={(event) => {
              setFamiliaId(event.target.value)
              setPagina(1)
              setSeleccionadaId(null)
            }}
          >
            {catalogo.familias.map((familia) => (
              <option key={familia.id} value={familia.id}>
                {familia.codigo} · {familia.nombre}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="button-secondary" onClick={() => setFormFamilia(true)}>
          <Plus size={16} aria-hidden="true" /> Nueva familia
        </button>
      </div>

      {formFamilia && (
        <FormularioFamilia
          acciones={acciones}
          onCerrar={() => setFormFamilia(false)}
          onGuardado={(id) => {
            setFormFamilia(false)
            setFamiliaId(String(id))
            cargar()
          }}
        />
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft"
            size={16}
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Buscar norma"
            placeholder="Buscar código o título"
            className="field pl-9"
            value={busqueda}
            onChange={(event) => {
              setBusqueda(event.target.value)
              setPagina(1)
            }}
          />
        </div>
        <button
          type="button"
          data-tour="nueva-norma"
          className="button-primary"
          onClick={() => setNormaEnForm(null)}
        >
          <Plus size={16} aria-hidden="true" /> Nueva norma
        </button>
      </div>

      {normaEnForm !== undefined && (
        <FormularioNorma
          key={normaEnForm?.id ?? 'nueva'}
          norma={normaEnForm}
          familias={catalogo.familias}
          familiaId={Number(familiaId)}
          orden={siguienteOrden(catalogo.normas)}
          acciones={acciones}
          onCerrar={() => setNormaEnForm(undefined)}
          onGuardado={() => {
            setNormaEnForm(undefined)
            cargar()
          }}
        />
      )}

      <div className="card overflow-x-auto" tabIndex={0} role="region" aria-label="Tabla de normas">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs uppercase tracking-wider text-ink-soft">
              <th scope="col" className="pb-3 pr-4">
                Norma
              </th>
              <th scope="col" className="pb-3 pr-4">
                Grupo
              </th>
              <th scope="col" className="pb-3 pr-4">
                Acceso
              </th>
              <th scope="col" className="pb-3 pr-4">
                Contenido
              </th>
              <th scope="col" className="pb-3 text-right">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visibles.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center text-ink-soft">
                  {normasFamilia.length === 0
                    ? 'Esta familia aún no tiene normas.'
                    : 'Ninguna norma coincide con la búsqueda.'}
                </td>
              </tr>
            )}
            {visibles.map((norma) => {
              const items = norma.apartados.reduce(
                (suma, apartado) => suma + apartado.items.length,
                0,
              )
              return (
                <tr
                  key={norma.id}
                  className={seleccionadaId === norma.id ? 'bg-accent-wash/60' : undefined}
                >
                  <td className="py-3 pr-4 font-medium">
                    {norma.codigo}
                    <span className="block text-xs font-normal text-ink-soft">
                      {norma.tituloResumido}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-ink-soft">
                    {GROUP_LABELS[norma.grupo as keyof typeof GROUP_LABELS] ?? norma.grupo}
                  </td>
                  <td className="py-3 pr-4 text-ink-soft">
                    {ACCESS_LABELS[norma.acceso as keyof typeof ACCESS_LABELS] ?? norma.acceso}
                  </td>
                  <td className="py-3 pr-4 text-ink-soft">
                    {norma.apartados.length} apartados · {items} ítems
                  </td>
                  <td className="py-3">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        className={botonIcono}
                        aria-label={`Ver apartados e ítems de ${norma.codigo}`}
                        aria-pressed={seleccionadaId === norma.id}
                        onClick={() =>
                          setSeleccionadaId(seleccionadaId === norma.id ? null : norma.id)
                        }
                      >
                        <Eye size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={botonIcono}
                        aria-label={`Editar norma ${norma.codigo}`}
                        onClick={() => setNormaEnForm(norma)}
                      >
                        <Pencil size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={botonIconoPeligro}
                        aria-label={`Eliminar norma ${norma.codigo}`}
                        onClick={() => pedirBorradoNorma(norma)}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <Paginacion
          etiqueta="Paginación de normas"
          unidad="normas"
          total={filtradas.length}
          inicio={inicio}
          mostrados={visibles.length}
          pagina={actual}
          paginas={paginas}
          onCambiar={setPagina}
        />
      </div>

      {seleccionada && (
        <DetalleNorma
          key={seleccionada.id}
          norma={seleccionada}
          soloPerfilBasico={
            catalogo.familias.find((familia) => familia.id === seleccionada.familiaId)?.codigo ===
            FAMILIA_PERFIL_BASICO
          }
          tituloRef={detalleRef}
          acciones={acciones}
          onCambio={cargar}
          onCerrar={() => setSeleccionadaId(null)}
        />
      )}
    </div>
  )
}

function DetalleNorma({
  norma,
  soloPerfilBasico,
  tituloRef,
  acciones,
  onCambio,
  onCerrar,
}: {
  norma: Norma
  soloPerfilBasico: boolean
  tituloRef: React.RefObject<HTMLHeadingElement | null>
  acciones: AccionesAdmin
  onCambio: () => void
  onCerrar: () => void
}) {
  const [abierto, setAbierto] = useState<number | null>(norma.apartados[0]?.id ?? null)
  // undefined: cerrado; null: apartado nuevo; Apartado: el que se edita.
  const [apartadoEnForm, setApartadoEnForm] = useState<Apartado | null | undefined>(undefined)
  const [itemEnForm, setItemEnForm] = useState<{
    apartadoId: number
    item: ItemVerificacion | null
  } | null>(null)

  return (
    <section className="card mt-8" aria-labelledby="detalle-norma-titulo">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="label-caps text-accent">Apartados e ítems</p>
          <h3
            id="detalle-norma-titulo"
            ref={tituloRef}
            tabIndex={-1}
            className="mt-1 text-3xl leading-tight"
          >
            {norma.codigo} · {norma.tituloResumido}
          </h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="button-secondary"
            onClick={() => setApartadoEnForm(null)}
          >
            <Plus size={16} aria-hidden="true" /> Agregar apartado
          </button>
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-1 px-3 text-sm text-ink-soft hover:text-ink"
            onClick={onCerrar}
          >
            <X size={16} aria-hidden="true" /> Cerrar
          </button>
        </div>
      </div>

      {apartadoEnForm !== undefined && (
        <FormularioApartado
          key={apartadoEnForm?.id ?? 'nuevo'}
          normaId={norma.id}
          apartado={apartadoEnForm}
          orden={siguienteOrden(norma.apartados)}
          acciones={acciones}
          onCerrar={() => setApartadoEnForm(undefined)}
          onGuardado={() => {
            setApartadoEnForm(undefined)
            onCambio()
          }}
        />
      )}

      {norma.apartados.length === 0 && (
        <p className="text-sm text-ink-soft">
          Esta norma aún no tiene apartados. Agrega el primero para construir su lista de
          verificación.
        </p>
      )}

      <div className="space-y-3">
        {norma.apartados.map((apartado) => {
          const expandido = abierto === apartado.id
          const formItemAqui = itemEnForm?.apartadoId === apartado.id
          return (
            <div key={apartado.id} className="rounded-editorial border border-line bg-paper/60">
              <div className="flex items-center gap-2 pr-2">
                <button
                  type="button"
                  aria-expanded={expandido}
                  aria-controls={`admin-apartado-${apartado.id}`}
                  onClick={() => setAbierto(expandido ? null : apartado.id)}
                  className="flex min-w-0 flex-1 items-center gap-4 px-4 py-3 text-left hover:bg-paper-deep/60"
                >
                  <span className="w-12 shrink-0 font-display text-2xl text-accent">
                    {apartado.codigo}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{apartado.nombre}</span>
                    <span className="text-xs text-ink-soft">{apartado.items.length} ítems</span>
                  </span>
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    className={`shrink-0 text-ink-soft transition-transform ${expandido ? 'rotate-180' : ''}`}
                  />
                </button>
                <button
                  type="button"
                  className={botonIcono}
                  aria-label={`Editar apartado ${apartado.codigo}`}
                  onClick={() => setApartadoEnForm(apartado)}
                >
                  <Pencil size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={botonIconoPeligro}
                  aria-label={`Eliminar apartado ${apartado.codigo}`}
                  onClick={() =>
                    acciones.pedirBorrado({
                      url: `/api/admin/apartados/${apartado.id}`,
                      titulo: `Eliminar el apartado ${apartado.codigo} de ${norma.codigo}`,
                      detalle: [
                        `${apartado.items.length} ítems de verificación y las respuestas y evidencias registradas sobre ellos`,
                      ],
                      alTerminar: onCambio,
                    })
                  }
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>

              {expandido && (
                <div
                  id={`admin-apartado-${apartado.id}`}
                  className="border-t border-line px-4 py-4"
                >
                  {apartado.items.length > 0 && (
                    <table className="mb-4 w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-line text-xs uppercase tracking-wider text-ink-soft">
                          <th scope="col" className="pb-2 pr-3">
                            Código
                          </th>
                          <th scope="col" className="pb-2 pr-3">
                            Ítem a verificar
                          </th>
                          <th scope="col" className="pb-2 pr-3">
                            Rol
                          </th>
                          <th scope="col" className="pb-2 text-right">
                            Acciones
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {apartado.items.map((item) => (
                          <tr key={item.id} className="align-top">
                            <td className="py-2 pr-3 font-medium text-accent">{item.codigo}</td>
                            <td className="py-2 pr-3">
                              {item.enunciado}
                              <span className="block text-xs text-ink-soft">
                                Evidencia: {item.productoEsperado}
                              </span>
                            </td>
                            <td className="py-2 pr-3 text-xs text-ink-soft">
                              {describirRoles(item.rolResponsable)}
                            </td>
                            <td className="py-1">
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  className={botonIcono}
                                  aria-label={`Editar ítem ${item.codigo}`}
                                  onClick={() => setItemEnForm({ apartadoId: apartado.id, item })}
                                >
                                  <Pencil size={15} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  className={botonIconoPeligro}
                                  aria-label={`Eliminar ítem ${item.codigo}`}
                                  onClick={() =>
                                    acciones.pedirBorrado({
                                      url: `/api/admin/items/${item.id}`,
                                      titulo: `Eliminar el ítem ${item.codigo}`,
                                      detalle: [
                                        'Las respuestas y evidencias registradas sobre este ítem en todas las evaluaciones',
                                      ],
                                      alTerminar: onCambio,
                                    })
                                  }
                                >
                                  <Trash2 size={15} aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}

                  <button
                    type="button"
                    className="button-secondary"
                    onClick={() => setItemEnForm({ apartadoId: apartado.id, item: null })}
                  >
                    <Plus size={16} aria-hidden="true" /> Agregar ítem a {apartado.codigo}
                  </button>
                  {formItemAqui && (
                    <FormularioItem
                      key={itemEnForm?.item?.id ?? 'nuevo'}
                      apartado={apartado}
                      item={itemEnForm?.item ?? null}
                      soloPerfilBasico={soloPerfilBasico}
                      orden={siguienteOrden(apartado.items)}
                      acciones={acciones}
                      onCerrar={() => setItemEnForm(null)}
                      onGuardado={() => {
                        setItemEnForm(null)
                        onCambio()
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
