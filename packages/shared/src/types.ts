// Tipos del dominio compartidos por la API y la interfaz (modelo de datos de la Tabla 5 de la guía).
import type {
  AnswerValue,
  ApplicationStatus,
  EstadoAccion,
  EventoAccion,
  Role,
} from './constants.js'
import type { PropuestaIA } from './asistente.js'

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
  // Origen de la respuesta: «ia» si el evaluador aceptó la propuesta del asistente.
  origen: OrigenRespuesta
  propuesta: PropuestaIA | null
  revisadoPor: string
}

export type OrigenRespuesta = 'manual' | 'ia'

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

// Cumplimiento de un proceso (apartado) de una norma, p. ej. GP o IS (RF-09).
export interface ResumenProceso {
  normaId: number
  normaCodigo: string
  apartadoId: number
  codigo: string
  nombre: string
  resumen: ResumenCalculo
}

// Cumplimiento global de una organización sobre las normas que ya empezó a evaluar (RF-09).
export interface ResumenOrganizacion {
  resumen: ResumenCalculo
  normasEvaluadas: number
  normasTotales: number
  procesos: ResumenProceso[]
}

export interface Brecha {
  itemId: number
  codigo: string
  enunciado: string
  valor: AnswerValue
  observacion: string
  accionMejora: string
}

export interface Trabajador {
  id: number
  organizacionId: number
  nombre: string
  puesto: string
}

export interface AccionEvento {
  id: number
  accionId: number
  fecha: string
  tipo: EventoAccion
  detalle: string
  valorAnterior: AnswerValue | null
  valorNuevo: AnswerValue | null
  actor: string
  rol: Role
}

// Acción correctiva asignada por el consultor sobre una respuesta calificada como brecha.
export interface AccionCorrectiva {
  id: number
  evaluacionId: number
  respuestaId: number
  trabajadorId: number
  estado: EstadoAccion
  fechaLimite: string
  comentario: string
  creadaPor: string
  fechaCreacion: string
  itemCodigo: string
  itemEnunciado: string
  valorActual: AnswerValue
  trabajadorNombre: string
  trabajadorPuesto: string
  eventos: AccionEvento[]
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
