import type { AnswerValue, ApplicationStatus } from './constants.js'

export interface Familia {
  id: number
  codigo: string
  nombre: string
  descripcion: string
}

export interface ItemVerificacion {
  id: number
  apartadoId: number
  codigo: string
  enunciado: string
  productoEsperado: string
  rolResponsable: string
  orden: number
}

export interface Apartado {
  id: number
  normaId: number
  codigo: string
  nombre: string
  orden: number
  items: ItemVerificacion[]
}

export interface Norma {
  id: number
  familiaId: number
  codigo: string
  titulo: string
  tituloResumido: string
  edicion: string
  anio: number
  tipo: string
  grupo: string
  audiencia: string
  proposito: string
  introduccion: string
  fuentes: string[]
  contenidoPrincipal: string[]
  perfilesRelacionados: string[]
  normasVinculadas: string[]
  enlaceOficial: string
  acceso: string
  orden: number
  apartados: Apartado[]
}

export interface Organizacion {
  id: number
  nombre: string
  numeroPersonas: number
  perfilObjetivo: string
}

export interface Evaluacion {
  id: number
  organizacionId: number
  normaId: number
  fecha: string
  evaluador: string
  porcentaje: number
  estado: ApplicationStatus
  observaciones: string
}

export interface Respuesta {
  id: number
  evaluacionId: number
  itemId: number
  valor: AnswerValue
  observacion: string
  responsable: string
  fecha: string
}

export interface Evidencia {
  id: number
  respuestaId: number
  tipo: 'archivo' | 'enlace'
  ruta: string
  descripcion: string
}

export type EvidenciaNueva = Omit<Evidencia, 'id' | 'respuestaId'>

export interface Usuario {
  id: number
  nombre: string
  correo: string
  rol: string
}

export interface ResumenCalculo {
  total: number
  evaluados: number
  cumplidos: number
  parciales: number
  noCumplen: number
  noAplica: number
  porcentaje: number
  estado: ApplicationStatus
}

export interface Brecha {
  itemId: number
  codigo: string
  enunciado: string
  valor: AnswerValue
  observacion: string
  accionMejora: string
}

export interface NormaSeed {
  codigo: string
  titulo: string
  tituloResumido: string
  edicion: string
  anio: number
  tipo: string
  grupo: string
  audiencia: string
  proposito: string
  introduccion: string
  fuentes: string[]
  contenidoPrincipal: string[]
  perfilesRelacionados: string[]
  normasVinculadas: string[]
  enlaceOficial: string
  acceso: string
  orden: number
  apartados: Array<{
    codigo: string
    nombre: string
    orden: number
    items: Array<{
      codigo: string
      enunciado: string
      productoEsperado: string
      rolResponsable: string
      orden: number
    }>
  }>
}

export interface FamiliaSeed {
  codigo: string
  nombre: string
  descripcion: string
  normas: NormaSeed[]
}
