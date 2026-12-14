import { BASIC_PROFILE_ROLES } from './constants.js'

// Reglas de forma para el contenido que se registra desde Administración. Cada función devuelve
// el mensaje de error o null; la API las aplica siempre y la interfaz las usa para avisar antes.

export const ORGANISMOS = [
  'ISO/IEC/IEEE',
  'ISO/IEC',
  'ISO',
  'IEC',
  'IEEE',
  'NTE INEN',
  'UNE',
] as const

export const DOCUMENT_TYPES = [
  'Norma',
  'Informe técnico',
  'Especificación técnica',
  'Guía',
] as const

// Dominios oficiales de los organismos; una copia institucional puede estar en un dominio .edu.ec.
export const DOMINIOS_OFICIALES = [
  'iso.org',
  'iec.ch',
  'ieee.org',
  'normalizacion.gob.ec',
  'une.org',
]

export const FAMILIA_PERFIL_BASICO = 'ISO/IEC 29110'

const ORGANISMO_PATRON = ORGANISMOS.map((organismo) => organismo.replace(/\//g, '\\/')).join('|')
const CODIGO_FAMILIA = new RegExp(`^(${ORGANISMO_PATRON}) (\\d{3,5})$`)

export const unirEspacios = (texto: string): string => texto.trim().replace(/\s+/g, ' ')

export const normalizarCodigoFamilia = (texto: string): string =>
  unirEspacios(texto)
    .toUpperCase()
    .replace(/\s*\/\s*/g, '/')

export const normalizarCodigo = (texto: string): string =>
  texto.trim().toUpperCase().replace(/\s+/g, '')

export const normalizarRoles = (texto: string): string =>
  texto
    .split(',')
    .map((rol) => rol.trim().toUpperCase())
    .filter(Boolean)
    .join(', ')

export function validarCodigoFamilia(codigo: string): string | null {
  if (CODIGO_FAMILIA.test(codigo)) return null
  const organismo = codigo.split(' ')[0] ?? ''
  if (/^\D+$/.test(organismo) && !(ORGANISMOS as readonly string[]).includes(organismo))
    return `«${organismo}» no es un organismo reconocido. Usa ${ORGANISMOS.join(', ')} seguido del número, p. ej. ISO 9001`
  return 'Usa el organismo y el número de la familia, p. ej. ISO 9001 o ISO/IEC 25010'
}

export const numeroDeFamilia = (codigo: string): string | null =>
  CODIGO_FAMILIA.exec(codigo)?.[2] ?? null

export function validarNombreFamilia(nombre: string, codigo: string): string | null {
  if (unirEspacios(nombre).length < 3) return 'Escribe el nombre de la familia'
  if (!nombre.toUpperCase().includes(codigo.toUpperCase()))
    return `El nombre debe incluir el código ${codigo || 'de la familia'}, p. ej. «Familia ${codigo || 'ISO 9001'}»`
  return null
}

export function validarCodigoNorma(codigo: string, codigoFamilia?: string): string | null {
  if (!/^\d{3,5}(-\d{1,2}){0,4}$/.test(codigo))
    return 'El código lleva solo números separados por guiones, p. ej. 29110-5-1-2'
  const numero = codigoFamilia ? numeroDeFamilia(codigoFamilia) : null
  if (numero && codigo !== numero && !codigo.startsWith(`${numero}-`))
    return `Las normas de ${codigoFamilia} empiezan por ${numero}, p. ej. ${numero}-1`
  return null
}

export function validarEdicion(edicion: string, anio: number): string | null {
  const partes = /^(\d{4})( \(Amd \d{1,2}:(\d{4})\))?$/.exec(edicion)
  if (!partes) return 'Usa el año de publicación, p. ej. 2018 o «2018 (Amd 1:2025)»'
  if (Number(partes[1]) !== anio) return `La edición ${partes[1]} no coincide con el año ${anio}`
  if (partes[3] && Number(partes[3]) < anio) return 'La enmienda no puede ser anterior a la edición'
  return null
}

export function validarAnio(anio: number, actual = new Date().getFullYear()): string | null {
  if (!Number.isInteger(anio) || anio < 1990 || anio > actual + 1)
    return `El año debe estar entre 1990 y ${actual + 1}`
  return null
}

export function validarEnlaceOficial(enlace: string, acceso: string): string | null {
  let url: URL
  try {
    url = new URL(enlace)
  } catch {
    return 'Escribe una dirección completa, p. ej. https://www.iso.org/standard/…'
  }
  if (url.protocol !== 'https:') return 'El enlace debe usar https://'
  const host = url.hostname.toLowerCase()
  const oficial = DOMINIOS_OFICIALES.some(
    (dominio) => host === dominio || host.endsWith(`.${dominio}`),
  )
  if (oficial) return null
  if (acceso === 'institucional' && host.endsWith('.edu.ec')) return null
  return acceso === 'institucional'
    ? `Usa el sitio oficial (${DOMINIOS_OFICIALES.join(', ')}) o el de la universidad (.edu.ec)`
    : `«${host}» no es un sitio oficial. Usa ${DOMINIOS_OFICIALES.join(', ')}`
}

export function validarListaFuentes(fuentes: string[]): string | null {
  if (fuentes.length === 0) return 'Agrega al menos una fuente consultada'
  if (fuentes.some((fuente) => fuente.length < 10))
    return 'Cada fuente debe ser una referencia completa (autor, año y título)'
  return null
}

export function validarCodigoApartado(codigo: string): string | null {
  return /^[A-Z]{2,5}(\.\d{1,2})?$/.test(codigo)
    ? null
    : 'Usa de 2 a 5 letras y, si hace falta, un número: GP, IS o VSE.1'
}

export function validarCodigoItem(codigo: string, codigoApartado?: string): string | null {
  if (!/^[A-Z]{2,5}(\.\d{1,2}){1,3}$/.test(codigo))
    return 'Usa el código del apartado seguido de números, p. ej. GP.1.1'
  if (codigoApartado && !codigo.startsWith(`${codigoApartado}.`))
    return `Los ítems de ${codigoApartado} empiezan por ${codigoApartado}., p. ej. ${codigoApartado}.1`
  return null
}

// En la familia ISO/IEC 29110 solo valen los siete roles del Perfil Básico.
export function validarRoles(texto: string, soloPerfilBasico: boolean): string | null {
  const roles = texto
    .split(',')
    .map((rol) => rol.trim())
    .filter(Boolean)
  if (roles.length === 0) return 'Indica al menos un rol responsable'
  if (new Set(roles).size !== roles.length) return 'Hay roles repetidos'
  if (soloPerfilBasico) {
    const invalidos = roles.filter(
      (rol) => !(BASIC_PROFILE_ROLES as readonly string[]).includes(rol),
    )
    if (invalidos.length > 0)
      return `${invalidos.join(', ')} no es un rol del Perfil Básico. Usa ${BASIC_PROFILE_ROLES.join(', ')}`
    return null
  }
  return roles.every((rol) => /^[A-Z]{2,5}$/.test(rol))
    ? null
    : 'Usa siglas de 2 a 5 letras separadas por comas, p. ej. GP, LT'
}

export function validarNombrePersona(nombre: string): string | null {
  const limpio = unirEspacios(nombre)
  if (!/^[\p{L}][\p{L}' .-]*$/u.test(limpio)) return 'El nombre solo puede tener letras y espacios'
  if (limpio.split(' ').length < 2) return 'Escribe nombre y apellido'
  return null
}

export function validarContrasena(contrasena: string): string | null {
  if (contrasena.length < 8) return 'La contraseña necesita al menos 8 caracteres'
  if (!/\p{L}/u.test(contrasena) || !/\d/.test(contrasena))
    return 'La contraseña debe combinar letras y números'
  return null
}
