// Formularios de Administración con las mismas reglas de validación que aplica la API.
import { cloneElement, isValidElement, useState } from 'react'
import type { FocusEvent, FormEvent, ReactElement, ReactNode } from 'react'
import {
  ACCESS_LABELS,
  ACCESS_TYPES,
  BASIC_PROFILE_ROLE_LABELS,
  BASIC_PROFILE_ROLES,
  DOCUMENT_GROUPS,
  DOCUMENT_TYPES,
  GROUP_LABELS,
  normalizarCodigo,
  normalizarCodigoFamilia,
  normalizarRoles,
  unirEspacios,
  validarAnio,
  validarCodigoApartado,
  validarCodigoFamilia,
  validarCodigoItem,
  validarCodigoNorma,
  validarEdicion,
  validarEnlaceOficial,
  validarListaFuentes,
  validarNombreFamilia,
  validarRoles,
  type Apartado,
  type Familia,
  type ItemVerificacion,
  type Norma,
} from '@iso/shared'
import { api } from '../../lib/api'
import { Modal } from '../Modal'
import { mensajeDeError, type AccionesAdmin } from './tipos'

const lineas = (texto: string) =>
  texto
    .split('\n')
    .map((linea) => linea.trim())
    .filter(Boolean)

const minimo = (texto: string, caracteres: number, campo: string) =>
  unirEspacios(texto).length >= caracteres
    ? null
    : `${campo}: escribe al menos ${caracteres} caracteres`

// Las mismas reglas que aplica la API, mostradas bajo cada campo: al salir de él o al guardar.
export function useValidacion() {
  const [intentado, setIntentado] = useState(false)
  const [tocados, setTocados] = useState<Set<string>>(new Set())
  return {
    alSalir: (event: FocusEvent<HTMLFieldSetElement>) => {
      const id = (event.target as HTMLElement).id
      if (id) setTocados((actuales) => new Set(actuales).add(id))
    },
    ver: (id: string, mensaje: string | null) => (intentado || tocados.has(id) ? mensaje : null),
    // Devuelve si se puede enviar; si no, lleva el foco al primer campo con error.
    intentar: (event: FormEvent<HTMLFormElement>, mensajes: Array<string | null>) => {
      setIntentado(true)
      if (mensajes.every((mensaje) => !mensaje)) return true
      const formulario = event.currentTarget
      requestAnimationFrame(() =>
        formulario.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      )
      return false
    },
  }
}

export function FormularioFamilia({
  acciones,
  onCerrar,
  onGuardado,
}: {
  acciones: AccionesAdmin
  onCerrar: () => void
  onGuardado: (id: number) => void
}) {
  const [campos, setCampos] = useState({ codigo: '', nombre: '', descripcion: '' })
  const [guardando, setGuardando] = useState(false)
  const validacion = useValidacion()
  const codigo = normalizarCodigoFamilia(campos.codigo)
  const errores = {
    codigo: validarCodigoFamilia(codigo),
    // El nombre se compara con el código solo cuando el código ya es válido.
    nombre: validarCodigoFamilia(codigo) ? null : validarNombreFamilia(campos.nombre, codigo),
    descripcion: minimo(campos.descripcion, 10, 'Descripción'),
  }

  const guardar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validacion.intentar(event, Object.values(errores))) return
    setGuardando(true)
    try {
      const familia = await api<Familia>('/api/admin/familias', {
        method: 'POST',
        body: JSON.stringify({ ...campos, codigo }),
      })
      acciones.avisar(`Familia ${familia.codigo} registrada`)
      onGuardado(familia.id)
    } catch (cause) {
      acciones.fallar(mensajeDeError(cause, 'No se pudo registrar la familia'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      titulo="Nueva familia de normas"
      descripcion="Escribe el organismo y el número, p. ej. ISO 9001 o ISO/IEC 25010. Después agrega sus normas sin modificar el código."
      onCerrar={onCerrar}
    >
      <form onSubmit={guardar} noValidate>
        <fieldset
          className="grid gap-4 sm:grid-cols-2"
          disabled={guardando}
          onBlur={validacion.alSalir}
        >
          <Campo
            id="familia-codigo"
            etiqueta="Código"
            error={validacion.ver('familia-codigo', errores.codigo)}
          >
            <input
              id="familia-codigo"
              className="field"
              value={campos.codigo}
              onChange={(event) =>
                setCampos({ ...campos, codigo: event.target.value.toUpperCase() })
              }
              onBlur={() => setCampos({ ...campos, codigo })}
              placeholder="ISO 9001"
              autoFocus
            />
          </Campo>
          <Campo
            id="familia-nombre"
            etiqueta="Nombre"
            error={validacion.ver('familia-nombre', errores.nombre)}
          >
            <input
              id="familia-nombre"
              className="field"
              value={campos.nombre}
              onChange={(event) => setCampos({ ...campos, nombre: event.target.value })}
              placeholder={codigo ? `Familia ${codigo}` : 'Familia ISO 9001'}
            />
          </Campo>
          <Campo
            id="familia-descripcion"
            etiqueta="Descripción"
            ancho
            error={validacion.ver('familia-descripcion', errores.descripcion)}
          >
            <input
              id="familia-descripcion"
              className="field"
              value={campos.descripcion}
              onChange={(event) => setCampos({ ...campos, descripcion: event.target.value })}
            />
          </Campo>
          <Botones guardando={guardando} texto="Registrar familia" onCancelar={onCerrar} />
        </fieldset>
      </form>
    </Modal>
  )
}

export function FormularioNorma({
  norma,
  familias,
  familiaId,
  orden,
  acciones,
  onCerrar,
  onGuardado,
}: {
  norma: Norma | null
  familias: Familia[]
  familiaId: number
  orden: number
  acciones: AccionesAdmin
  onCerrar: () => void
  onGuardado: () => void
}) {
  const [campos, setCampos] = useState({
    familiaId: String(norma?.familiaId ?? familiaId),
    codigo: norma?.codigo ?? '',
    titulo: norma?.titulo ?? '',
    tituloResumido: norma?.tituloResumido ?? '',
    edicion: norma?.edicion ?? '',
    anio: String(norma?.anio ?? new Date().getFullYear()),
    tipo: norma?.tipo ?? 'Guía',
    grupo: norma?.grupo ?? 'guias',
    audiencia: norma?.audiencia ?? '',
    acceso: norma?.acceso ?? 'pago',
    enlaceOficial: norma?.enlaceOficial ?? 'https://www.iso.org/',
    orden: String(norma?.orden ?? orden),
    proposito: norma?.proposito ?? '',
    introduccion: norma?.introduccion ?? '',
    fuentes: (norma?.fuentes ?? []).join('\n'),
    contenidoPrincipal: (norma?.contenidoPrincipal ?? []).join('\n'),
  })
  const [guardando, setGuardando] = useState(false)
  const validacion = useValidacion()
  const cambiar =
    (campo: keyof typeof campos) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setCampos({ ...campos, [campo]: event.target.value })

  const familia = familias.find((item) => String(item.id) === campos.familiaId)
  const codigo = normalizarCodigo(campos.codigo)
  const anio = Number(campos.anio)
  const errores = {
    codigo: validarCodigoNorma(codigo, familia?.codigo),
    tituloResumido: minimo(campos.tituloResumido, 3, 'Título resumido'),
    titulo: minimo(campos.titulo, 10, 'Título oficial'),
    edicion: validarEdicion(unirEspacios(campos.edicion), anio),
    anio: validarAnio(anio),
    enlaceOficial: validarEnlaceOficial(campos.enlaceOficial.trim(), campos.acceso),
    audiencia: minimo(campos.audiencia, 3, 'Audiencia'),
    proposito: minimo(campos.proposito, 20, 'Propósito'),
    introduccion: minimo(campos.introduccion, 80, 'Introducción'),
    contenidoPrincipal:
      lineas(campos.contenidoPrincipal).length > 0
        ? null
        : 'Agrega al menos una idea del contenido principal',
    fuentes: validarListaFuentes(lineas(campos.fuentes)),
  }
  const ver = (campo: keyof typeof errores) => validacion.ver(`norma-${campo}`, errores[campo])

  const guardar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validacion.intentar(event, Object.values(errores))) return
    setGuardando(true)
    try {
      await api(norma ? `/api/admin/normas/${norma.id}` : '/api/admin/normas', {
        method: norma ? 'PUT' : 'POST',
        body: JSON.stringify({
          ...campos,
          codigo,
          familiaId: Number(campos.familiaId),
          anio,
          orden: Number(campos.orden),
          fuentes: lineas(campos.fuentes),
          contenidoPrincipal: lineas(campos.contenidoPrincipal),
          perfilesRelacionados: norma?.perfilesRelacionados ?? [],
          normasVinculadas: norma?.normasVinculadas ?? [],
        }),
      })
      acciones.avisar(norma ? `Norma ${codigo} actualizada` : `Norma ${codigo} registrada`)
      onGuardado()
    } catch (cause) {
      acciones.fallar(mensajeDeError(cause, 'No se pudo guardar la norma'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      titulo={norma ? `Editar ${norma.codigo}` : 'Nueva norma'}
      descripcion="Estos datos forman la ficha de la biblioteca. Redacta propósito e introducción con palabras propias y cita las fuentes."
      ancho="xl"
      onCerrar={onCerrar}
    >
      <form onSubmit={guardar} noValidate>
        <fieldset
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          disabled={guardando}
          onBlur={validacion.alSalir}
        >
          <Campo id="norma-familia" etiqueta="Familia">
            <select
              id="norma-familia"
              className="field"
              value={campos.familiaId}
              onChange={cambiar('familiaId')}
            >
              {familias.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.codigo}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="norma-codigo" etiqueta="Código" error={ver('codigo')}>
            <input
              id="norma-codigo"
              className="field"
              value={campos.codigo}
              onChange={cambiar('codigo')}
              onBlur={() => setCampos({ ...campos, codigo })}
              placeholder={`${familia?.codigo.split(' ').pop() ?? '29110'}-5-1-2`}
              autoFocus
            />
          </Campo>
          <Campo id="norma-tituloResumido" etiqueta="Título resumido" error={ver('tituloResumido')}>
            <input
              id="norma-tituloResumido"
              className="field"
              value={campos.tituloResumido}
              onChange={cambiar('tituloResumido')}
              placeholder="Guía del Perfil Básico"
            />
          </Campo>
          <Campo id="norma-titulo" etiqueta="Título oficial" ancho error={ver('titulo')}>
            <input
              id="norma-titulo"
              className="field"
              value={campos.titulo}
              onChange={cambiar('titulo')}
            />
          </Campo>
          <Campo id="norma-edicion" etiqueta="Edición" error={ver('edicion')}>
            <input
              id="norma-edicion"
              className="field"
              value={campos.edicion}
              onChange={cambiar('edicion')}
              placeholder="2018 o 2018 (Amd 1:2025)"
            />
          </Campo>
          <Campo id="norma-anio" etiqueta="Año" error={ver('anio')}>
            <input
              id="norma-anio"
              type="number"
              className="field"
              value={campos.anio}
              onChange={cambiar('anio')}
            />
          </Campo>
          <Campo id="norma-tipo" etiqueta="Tipo de documento">
            <select
              id="norma-tipo"
              className="field"
              value={campos.tipo}
              onChange={cambiar('tipo')}
            >
              {DOCUMENT_TYPES.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {tipo}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="norma-grupo" etiqueta="Grupo">
            <select
              id="norma-grupo"
              className="field"
              value={campos.grupo}
              onChange={cambiar('grupo')}
            >
              {DOCUMENT_GROUPS.map((grupo) => (
                <option key={grupo} value={grupo}>
                  {GROUP_LABELS[grupo]}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="norma-acceso" etiqueta="Acceso">
            <select
              id="norma-acceso"
              className="field"
              value={campos.acceso}
              onChange={cambiar('acceso')}
            >
              {ACCESS_TYPES.map((acceso) => (
                <option key={acceso} value={acceso}>
                  {ACCESS_LABELS[acceso]}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="norma-orden" etiqueta="Orden en la biblioteca">
            <input
              id="norma-orden"
              type="number"
              min="0"
              className="field"
              value={campos.orden}
              onChange={cambiar('orden')}
            />
          </Campo>
          <Campo
            id="norma-enlaceOficial"
            etiqueta="Enlace oficial"
            ancho
            error={ver('enlaceOficial')}
          >
            <input
              id="norma-enlaceOficial"
              type="url"
              className="field"
              value={campos.enlaceOficial}
              onChange={cambiar('enlaceOficial')}
              placeholder="https://www.iso.org/standard/…"
            />
          </Campo>
          <Campo id="norma-audiencia" etiqueta="Audiencia" ancho error={ver('audiencia')}>
            <input
              id="norma-audiencia"
              className="field"
              value={campos.audiencia}
              onChange={cambiar('audiencia')}
            />
          </Campo>
          <Campo id="norma-proposito" etiqueta="Propósito" ancho error={ver('proposito')}>
            <textarea
              id="norma-proposito"
              className="field min-h-20"
              value={campos.proposito}
              onChange={cambiar('proposito')}
            />
          </Campo>
          <Campo
            id="norma-introduccion"
            etiqueta={`Introducción con paráfrasis propia (${unirEspacios(campos.introduccion).length}/80 caracteres mínimo)`}
            ancho
            error={ver('introduccion')}
          >
            <textarea
              id="norma-introduccion"
              className="field min-h-28"
              value={campos.introduccion}
              onChange={cambiar('introduccion')}
            />
          </Campo>
          <Campo
            id="norma-contenidoPrincipal"
            etiqueta="Contenido principal (una idea por línea)"
            ancho
            error={ver('contenidoPrincipal')}
          >
            <textarea
              id="norma-contenidoPrincipal"
              className="field min-h-20"
              value={campos.contenidoPrincipal}
              onChange={cambiar('contenidoPrincipal')}
            />
          </Campo>
          <Campo
            id="norma-fuentes"
            etiqueta="Fuentes consultadas (una referencia por línea)"
            ancho
            error={ver('fuentes')}
          >
            <textarea
              id="norma-fuentes"
              className="field min-h-20"
              value={campos.fuentes}
              onChange={cambiar('fuentes')}
              placeholder="ISO/IEC. (2025). ISO/IEC 29110-5-1-2…"
            />
          </Campo>
          <Botones
            guardando={guardando}
            texto={norma ? 'Guardar cambios' : 'Registrar norma'}
            onCancelar={onCerrar}
          />
        </fieldset>
      </form>
    </Modal>
  )
}

export function FormularioApartado({
  normaId,
  apartado,
  orden,
  acciones,
  onCerrar,
  onGuardado,
}: {
  normaId: number
  apartado: Apartado | null
  orden: number
  acciones: AccionesAdmin
  onCerrar: () => void
  onGuardado: () => void
}) {
  const [campos, setCampos] = useState({
    codigo: apartado?.codigo ?? '',
    nombre: apartado?.nombre ?? '',
    orden: String(apartado?.orden ?? orden),
  })
  const [guardando, setGuardando] = useState(false)
  const validacion = useValidacion()
  // Con ítems, el código queda fijo: los ítems llevan ese código como prefijo.
  const codigoFijo = (apartado?.items.length ?? 0) > 0
  const codigo = normalizarCodigo(campos.codigo)
  const errores = {
    codigo: validarCodigoApartado(codigo),
    nombre: minimo(campos.nombre, 3, 'Nombre'),
  }

  const guardar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validacion.intentar(event, Object.values(errores))) return
    setGuardando(true)
    try {
      const cuerpo = { ...campos, codigo, orden: Number(campos.orden) }
      await api(apartado ? `/api/admin/apartados/${apartado.id}` : '/api/admin/apartados', {
        method: apartado ? 'PUT' : 'POST',
        body: JSON.stringify(apartado ? cuerpo : { ...cuerpo, normaId }),
      })
      acciones.avisar(apartado ? `Apartado ${codigo} actualizado` : `Apartado ${codigo} agregado`)
      onGuardado()
    } catch (cause) {
      acciones.fallar(mensajeDeError(cause, 'No se pudo guardar el apartado'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      titulo={apartado ? `Editar apartado ${apartado.codigo}` : 'Nuevo apartado'}
      descripcion="Un apartado agrupa los ítems de un proceso o sección de la norma, p. ej. GP o IS."
      onCerrar={onCerrar}
    >
      <form onSubmit={guardar} noValidate>
        <fieldset
          className="grid gap-4 sm:grid-cols-[160px_1fr_110px]"
          disabled={guardando}
          onBlur={validacion.alSalir}
        >
          <Campo
            id="apartado-codigo"
            etiqueta="Código"
            error={validacion.ver('apartado-codigo', errores.codigo)}
            ayuda={codigoFijo ? 'Fijo: el apartado ya tiene ítems' : undefined}
          >
            <input
              id="apartado-codigo"
              className="field"
              value={campos.codigo}
              onChange={(event) =>
                setCampos({ ...campos, codigo: event.target.value.toUpperCase() })
              }
              onBlur={() => setCampos({ ...campos, codigo })}
              placeholder="GP"
              disabled={codigoFijo}
              autoFocus={!codigoFijo}
            />
          </Campo>
          <Campo
            id="apartado-nombre"
            etiqueta="Nombre"
            error={validacion.ver('apartado-nombre', errores.nombre)}
          >
            <input
              id="apartado-nombre"
              className="field"
              value={campos.nombre}
              onChange={(event) => setCampos({ ...campos, nombre: event.target.value })}
              placeholder="Proceso de gestión del proyecto"
              autoFocus={codigoFijo}
            />
          </Campo>
          <Campo id="apartado-orden" etiqueta="Orden">
            <input
              id="apartado-orden"
              type="number"
              min="0"
              className="field"
              value={campos.orden}
              onChange={(event) => setCampos({ ...campos, orden: event.target.value })}
            />
          </Campo>
          <Botones
            guardando={guardando}
            texto={apartado ? 'Guardar cambios' : 'Agregar apartado'}
            onCancelar={onCerrar}
          />
        </fieldset>
      </form>
    </Modal>
  )
}

export function FormularioItem({
  apartado,
  item,
  soloPerfilBasico,
  orden,
  acciones,
  onCerrar,
  onGuardado,
}: {
  apartado: Apartado
  item: ItemVerificacion | null
  soloPerfilBasico: boolean
  orden: number
  acciones: AccionesAdmin
  onCerrar: () => void
  onGuardado: () => void
}) {
  const [campos, setCampos] = useState({
    codigo: item?.codigo ?? `${apartado.codigo}.`,
    enunciado: item?.enunciado ?? '',
    productoEsperado: item?.productoEsperado ?? '',
    rolResponsable: item?.rolResponsable ?? 'GP',
    orden: String(item?.orden ?? orden),
  })
  const [guardando, setGuardando] = useState(false)
  const validacion = useValidacion()
  const codigo = normalizarCodigo(campos.codigo)
  const roles = normalizarRoles(campos.rolResponsable)
  const errores = {
    codigo: validarCodigoItem(codigo, apartado.codigo),
    rolResponsable: validarRoles(roles, soloPerfilBasico),
    enunciado: minimo(campos.enunciado, 10, 'Ítem a verificar'),
    productoEsperado: minimo(campos.productoEsperado, 3, 'Evidencia esperada'),
  }

  const guardar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validacion.intentar(event, Object.values(errores))) return
    setGuardando(true)
    try {
      const cuerpo = { ...campos, codigo, rolResponsable: roles, orden: Number(campos.orden) }
      await api(item ? `/api/admin/items/${item.id}` : '/api/admin/items', {
        method: item ? 'PUT' : 'POST',
        body: JSON.stringify(item ? cuerpo : { ...cuerpo, apartadoId: apartado.id }),
      })
      acciones.avisar(item ? `Ítem ${codigo} actualizado` : `Ítem ${codigo} agregado`)
      onGuardado()
    } catch (cause) {
      acciones.fallar(mensajeDeError(cause, 'No se pudo guardar el ítem'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      titulo={item ? `Editar ítem ${item.codigo}` : `Nuevo ítem en ${apartado.codigo}`}
      descripcion={`${apartado.codigo} · ${apartado.nombre}`}
      ancho="lg"
      onCerrar={onCerrar}
    >
      <form onSubmit={guardar} noValidate>
        <fieldset
          className="grid gap-4 sm:grid-cols-[160px_1fr_110px]"
          disabled={guardando}
          onBlur={validacion.alSalir}
        >
          <Campo
            id="item-codigo"
            etiqueta="Código"
            error={validacion.ver('item-codigo', errores.codigo)}
          >
            <input
              id="item-codigo"
              className="field"
              value={campos.codigo}
              onChange={(event) =>
                setCampos({ ...campos, codigo: event.target.value.toUpperCase() })
              }
              onBlur={() => setCampos({ ...campos, codigo })}
              placeholder={`${apartado.codigo}.1.1`}
              autoFocus
            />
          </Campo>
          <Campo
            id="item-rolResponsable"
            etiqueta="Rol responsable"
            error={validacion.ver('item-rolResponsable', errores.rolResponsable)}
            ayuda={
              soloPerfilBasico ? `Roles válidos: ${BASIC_PROFILE_ROLES.join(', ')}` : undefined
            }
          >
            <input
              id="item-rolResponsable"
              className="field"
              list="roles-perfil-basico"
              value={campos.rolResponsable}
              onChange={(event) =>
                setCampos({ ...campos, rolResponsable: event.target.value.toUpperCase() })
              }
              onBlur={() => setCampos({ ...campos, rolResponsable: roles })}
              placeholder="GP, LT"
            />
          </Campo>
          <datalist id="roles-perfil-basico">
            {BASIC_PROFILE_ROLES.map((rol) => (
              <option key={rol} value={rol}>
                {BASIC_PROFILE_ROLE_LABELS[rol]}
              </option>
            ))}
          </datalist>
          <Campo id="item-orden" etiqueta="Orden">
            <input
              id="item-orden"
              type="number"
              min="0"
              className="field"
              value={campos.orden}
              onChange={(event) => setCampos({ ...campos, orden: event.target.value })}
            />
          </Campo>
          <Campo
            id="item-enunciado"
            etiqueta="Ítem a verificar"
            ancho
            error={validacion.ver('item-enunciado', errores.enunciado)}
          >
            <textarea
              id="item-enunciado"
              className="field min-h-20"
              value={campos.enunciado}
              onChange={(event) => setCampos({ ...campos, enunciado: event.target.value })}
            />
          </Campo>
          <Campo
            id="item-productoEsperado"
            etiqueta="Evidencia esperada"
            ancho
            error={validacion.ver('item-productoEsperado', errores.productoEsperado)}
          >
            <input
              id="item-productoEsperado"
              className="field"
              value={campos.productoEsperado}
              onChange={(event) => setCampos({ ...campos, productoEsperado: event.target.value })}
            />
          </Campo>
          <Botones
            guardando={guardando}
            texto={item ? 'Guardar cambios' : 'Agregar ítem'}
            onCancelar={onCerrar}
          />
        </fieldset>
      </form>
    </Modal>
  )
}

export function Campo({
  id,
  etiqueta,
  ancho = false,
  error,
  ayuda,
  children,
}: {
  id: string
  etiqueta: string
  ancho?: boolean
  error?: string | null
  ayuda?: string
  children: ReactNode
}) {
  const descrito = [error && `${id}-error`, ayuda && `${id}-ayuda`].filter(Boolean).join(' ')
  // El campo hijo recibe aria-invalid y la descripción del error para lectores de pantalla.
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<Record<string, unknown>>, {
        'aria-invalid': error ? true : undefined,
        'aria-describedby': descrito || undefined,
        className: `${(children.props as { className?: string }).className ?? ''} ${
          error ? 'border-danger' : ''
        }`,
      })
    : children
  return (
    <div className={ancho ? 'sm:col-span-full' : undefined}>
      <label className="label-caps mb-1 block" htmlFor={id}>
        {etiqueta}
      </label>
      {control}
      {ayuda && !error && (
        <p id={`${id}-ayuda`} className="mt-1 text-xs text-ink-soft">
          {ayuda}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

function Botones({
  guardando,
  texto,
  onCancelar,
}: {
  guardando: boolean
  texto: string
  onCancelar: () => void
}) {
  return (
    <div className="mt-2 flex flex-wrap justify-end gap-3 border-t border-line pt-4 sm:col-span-full">
      <button type="button" className="button-secondary" onClick={onCancelar}>
        Cancelar
      </button>
      <button type="submit" className="button-primary">
        {guardando ? 'Guardando…' : texto}
      </button>
    </div>
  )
}
