// Esquemas zod: validan y normalizan lo que llega a la API. Sus mensajes son los que ve el usuario.
import { z } from 'zod'
import { ACCESS_TYPES, ANSWER_VALUES, DOCUMENT_GROUPS, ROLES } from './constants.js'
import {
  DOCUMENT_TYPES,
  normalizarCodigo,
  normalizarCodigoFamilia,
  normalizarRoles,
  unirEspacios,
  validarAnio,
  validarCodigoApartado,
  validarCodigoFamilia,
  validarCodigoItem,
  validarCodigoNorma,
  validarContrasena,
  validarEdicion,
  validarEnlaceOficial,
  validarListaFuentes,
  validarNombreFamilia,
  validarNombrePersona,
  validarRoles,
} from './validacion.js'

// Texto normalizado con una regla propia: el mensaje de la regla es el que ve el usuario.
const conRegla = (
  normalizar: (texto: string) => string,
  regla: (texto: string) => string | null,
  max = 300,
) =>
  z
    .string()
    .max(max, `Máximo ${max} caracteres`)
    .transform(normalizar)
    .superRefine((valor, ctx) => {
      const mensaje = regla(valor)
      if (mensaje) ctx.addIssue({ code: 'custom', message: mensaje })
    })

const textoMinimo = (min: number, campo: string, max = 1000) =>
  z
    .string()
    .transform(unirEspacios)
    .pipe(
      z
        .string()
        .min(min, `${campo}: escribe al menos ${min} caracteres`)
        .max(max, `${campo}: máximo ${max} caracteres`),
    )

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
  origen: z.enum(['manual', 'ia']).optional().default('manual'),
  propuesta: z
    .lazy(() => propuestaIASchema)
    .nullable()
    .optional()
    .default(null),
})

const evidenciaBorradorSchema = z.object({
  tipo: z.enum(['archivo', 'enlace']),
  ruta: z.string().max(500),
  descripcion: z.string().max(300),
})

// Borrador que se envía al asistente: lo que hay en pantalla aunque aún no se haya guardado.
export const solicitudPropuestasSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.number().int().positive(),
        observacion: z.string().max(2000).optional().default(''),
        evidencias: z.array(evidenciaBorradorSchema).max(20).optional().default([]),
      }),
    )
    .min(1, 'No hay ítems para analizar')
    .max(500),
})

// La propuesta aceptada se guarda con la respuesta como rastro de auditoría.
export const propuestaIASchema = z.object({
  itemId: z.number().int().positive(),
  valor: z.enum(ANSWER_VALUES),
  confianza: z.enum(['alta', 'media', 'baja']),
  puntaje: z.number().min(0).max(100),
  resumen: z.string().max(2000),
  criterios: z
    .array(
      z.object({
        clave: z.enum(['evidencia', 'producto', 'contenido', 'aprobacion', 'roles', 'fecha']),
        titulo: z.string().max(400),
        cumplido: z.boolean(),
        detalle: z.string().max(1000),
        cita: z.string().max(400).optional(),
        fuente: z.string().max(300).optional(),
      }),
    )
    .max(10),
  fuentesAnalizadas: z.array(z.string().max(300)).max(30),
  fuentesSinTexto: z.array(z.string().max(300)).max(30),
  motor: z.string().max(100),
  fecha: z.string().max(40),
})

export const respuestasBatchSchema = z.object({
  respuestas: z.array(respuestaSchema),
})

export const accionNuevaSchema = z.object({
  respuestaId: z.number().int().positive(),
  trabajadorId: z.number().int().positive(),
  fechaLimite: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Escribe una fecha límite válida'),
  comentario: textoMinimo(3, 'Comentario', 1000),
})

export const seguimientoSchema = z.object({
  comentario: z.string().max(1000).transform(unirEspacios).default(''),
  atendida: z.boolean().optional().default(false),
})

export const solicitudSchema = z.object({
  comentario: z.string().max(1000).transform(unirEspacios).default(''),
})

export const reevaluacionSchema = z.object({
  valor: z.enum(ANSWER_VALUES),
  comentario: z.string().max(1000).transform(unirEspacios).default(''),
})

export const usuarioSchema = z.object({
  nombre: conRegla(unirEspacios, validarNombrePersona, 120),
  correo: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email('Escribe un correo válido, p. ej. nombre@dominio.com')),
  contrasena: conRegla((texto) => texto, validarContrasena, 120),
  rol: z.enum(ROLES, 'Elige un rol válido'),
})

export const familiaAdminSchema = z
  .object({
    codigo: conRegla(normalizarCodigoFamilia, validarCodigoFamilia, 60),
    nombre: z.string().max(120).transform(unirEspacios),
    descripcion: textoMinimo(10, 'Descripción'),
  })
  .superRefine((familia, ctx) => {
    if (validarCodigoFamilia(familia.codigo)) return
    const mensaje = validarNombreFamilia(familia.nombre, familia.codigo)
    if (mensaje) ctx.addIssue({ code: 'custom', path: ['nombre'], message: mensaje })
  })

export const normaAdminSchema = z
  .object({
    familiaId: z.number().int().positive(),
    codigo: conRegla(normalizarCodigo, (codigo) => validarCodigoNorma(codigo), 30),
    titulo: textoMinimo(10, 'Título oficial', 300),
    tituloResumido: textoMinimo(3, 'Título resumido', 120),
    edicion: z.string().max(30).transform(unirEspacios),
    anio: z.number().int(),
    tipo: z.enum(DOCUMENT_TYPES, `Tipo: elige ${DOCUMENT_TYPES.join(', ')}`),
    grupo: z.enum(DOCUMENT_GROUPS),
    audiencia: textoMinimo(3, 'Audiencia', 500),
    proposito: textoMinimo(20, 'Propósito'),
    introduccion: textoMinimo(80, 'Introducción', 5000),
    fuentes: z
      .array(z.string().transform(unirEspacios))
      .transform((lista) => lista.filter(Boolean)),
    contenidoPrincipal: z
      .array(z.string().transform(unirEspacios))
      .transform((lista) => lista.filter(Boolean))
      .pipe(z.array(z.string()).min(1, 'Agrega al menos una idea del contenido principal')),
    perfilesRelacionados: z.array(z.string()).default([]),
    normasVinculadas: z.array(z.string()).default([]),
    enlaceOficial: z.string().trim(),
    acceso: z.enum(ACCESS_TYPES),
    orden: z.number().int().min(0),
  })
  .superRefine((norma, ctx) => {
    const reglas: Array<[keyof typeof norma, string | null]> = [
      ['anio', validarAnio(norma.anio)],
      ['edicion', validarEdicion(norma.edicion, norma.anio)],
      ['enlaceOficial', validarEnlaceOficial(norma.enlaceOficial, norma.acceso)],
      ['fuentes', validarListaFuentes(norma.fuentes)],
    ]
    for (const [path, mensaje] of reglas)
      if (mensaje) ctx.addIssue({ code: 'custom', path: [path], message: mensaje })
  })

export const itemAdminSchema = z.object({
  apartadoId: z.number().int().positive(),
  codigo: conRegla(normalizarCodigo, (codigo) => validarCodigoItem(codigo), 30),
  enunciado: textoMinimo(10, 'Ítem a verificar', 1000),
  productoEsperado: textoMinimo(3, 'Evidencia esperada', 500),
  rolResponsable: conRegla(normalizarRoles, (roles) => validarRoles(roles, false), 120),
  orden: z.number().int().min(0),
})

export const apartadoAdminSchema = z.object({
  normaId: z.number().int().positive(),
  codigo: conRegla(normalizarCodigo, validarCodigoApartado, 30),
  nombre: textoMinimo(3, 'Nombre del apartado', 200),
  orden: z.number().int().min(0),
})

// Edición: la contraseña es opcional (vacía conserva la actual) y el padre no cambia.
export const usuarioActualizarSchema = usuarioSchema.extend({
  contrasena: z
    .string()
    .optional()
    .superRefine((valor, ctx) => {
      const mensaje = valor ? validarContrasena(valor) : null
      if (mensaje) ctx.addIssue({ code: 'custom', message: mensaje })
    }),
})

export const apartadoActualizarSchema = apartadoAdminSchema.omit({ normaId: true })

export const itemActualizarSchema = itemAdminSchema.omit({ apartadoId: true })

export type LoginInput = z.infer<typeof loginSchema>
export type OrganizacionInput = z.infer<typeof organizacionSchema>
export type EvaluacionInput = z.infer<typeof evaluacionSchema>
export type RespuestaInput = z.infer<typeof respuestaSchema>
export type AccionNuevaInput = z.infer<typeof accionNuevaSchema>
export type SeguimientoInput = z.infer<typeof seguimientoSchema>
export type SolicitudInput = z.infer<typeof solicitudSchema>
export type ReevaluacionInput = z.infer<typeof reevaluacionSchema>
export type UsuarioInput = z.infer<typeof usuarioSchema>
export type FamiliaAdminInput = z.infer<typeof familiaAdminSchema>
export type NormaAdminInput = z.infer<typeof normaAdminSchema>
export type ItemAdminInput = z.infer<typeof itemAdminSchema>
export type ApartadoAdminInput = z.infer<typeof apartadoAdminSchema>
