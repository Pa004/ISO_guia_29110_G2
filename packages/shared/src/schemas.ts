import { z } from 'zod'
import { ACCESS_TYPES, ANSWER_VALUES, DOCUMENT_GROUPS, ROLES } from './constants.js'

export const loginSchema = z.object({
  correo: z.email(),
  contrasena: z.string().min(8),
})

export const organizacionSchema = z.object({
  nombre: z.string().min(2).max(120),
  numeroPersonas: z.number().int().min(1).max(10000),
  perfilObjetivo: z.string().min(2).max(120),
})

export const evaluacionSchema = z.object({
  organizacionId: z.number().int().positive(),
  normaId: z.number().int().positive(),
  evaluador: z.string().min(2).max(120),
  observaciones: z.string().max(2000).optional().default(''),
})

export const respuestaSchema = z.object({
  itemId: z.number().int().positive(),
  valor: z.enum(ANSWER_VALUES),
  observacion: z.string().max(2000).optional().default(''),
  responsable: z.string().max(120).optional().default(''),
  fecha: z.string().optional(),
  evidencias: z
    .array(
      z.object({
        tipo: z.enum(['archivo', 'enlace']),
        ruta: z.string().max(500),
        descripcion: z.string().max(300),
      }),
    )
    .optional()
    .default([]),
  evidenciasEliminadas: z.array(z.number().int().positive()).optional().default([]),
})

export const respuestasBatchSchema = z.object({
  respuestas: z.array(respuestaSchema),
})

export const usuarioSchema = z.object({
  nombre: z.string().min(2).max(120),
  correo: z.email(),
  contrasena: z.string().min(8),
  rol: z.enum(ROLES),
})

export const familiaAdminSchema = z.object({
  codigo: z.string().min(2).max(60),
  nombre: z.string().min(2).max(120),
  descripcion: z.string().min(10),
})

export const normaAdminSchema = z.object({
  familiaId: z.number().int().positive(),
  codigo: z.string().min(3).max(30),
  titulo: z.string().min(3).max(300),
  tituloResumido: z.string().min(2).max(120),
  edicion: z.string().min(1).max(30),
  anio: z.number().int().min(1990).max(2100),
  tipo: z.string().min(1).max(80),
  grupo: z.enum(DOCUMENT_GROUPS),
  audiencia: z.string().min(2).max(500),
  proposito: z.string().min(2).max(1000),
  introduccion: z.string().min(20),
  fuentes: z.array(z.string()).min(1),
  contenidoPrincipal: z.array(z.string()).min(1),
  perfilesRelacionados: z.array(z.string()).default([]),
  normasVinculadas: z.array(z.string()).default([]),
  enlaceOficial: z.url(),
  acceso: z.enum(ACCESS_TYPES),
  orden: z.number().int().min(0),
})

export const itemAdminSchema = z.object({
  apartadoId: z.number().int().positive(),
  codigo: z.string().min(1).max(30),
  enunciado: z.string().min(5),
  productoEsperado: z.string().min(2).max(500),
  rolResponsable: z.string().min(1).max(120),
  orden: z.number().int().min(0),
})

export const apartadoAdminSchema = z.object({
  normaId: z.number().int().positive(),
  codigo: z.string().min(1).max(30),
  nombre: z.string().min(2).max(200),
  orden: z.number().int().min(0),
})

export type LoginInput = z.infer<typeof loginSchema>
export type OrganizacionInput = z.infer<typeof organizacionSchema>
export type EvaluacionInput = z.infer<typeof evaluacionSchema>
export type RespuestaInput = z.infer<typeof respuestaSchema>
export type UsuarioInput = z.infer<typeof usuarioSchema>
export type FamiliaAdminInput = z.infer<typeof familiaAdminSchema>
export type NormaAdminInput = z.infer<typeof normaAdminSchema>
export type ItemAdminInput = z.infer<typeof itemAdminSchema>
export type ApartadoAdminInput = z.infer<typeof apartadoAdminSchema>
