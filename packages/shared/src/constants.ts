// Valores fijos compartidos por la API y la interfaz: respuestas, estados, roles, accesos y grupos.
export const ANSWER_VALUES = ['C', 'P', 'NC', 'NA'] as const
export type AnswerValue = (typeof ANSWER_VALUES)[number]

export const ANSWER_LABELS: Record<AnswerValue, string> = {
  C: 'Cumple',
  P: 'Cumple parcialmente',
  NC: 'No cumple',
  NA: 'No aplica',
}

// Brechas sobre las que el consultor puede abrir una acción correctiva.
export const VALORES_BAJOS = ['NC', 'P'] as const satisfies readonly AnswerValue[]

export function esValorBajo(valor: AnswerValue): boolean {
  return VALORES_BAJOS.some((bajo) => bajo === valor)
}

export const APPLICATION_STATUSES = [
  'no-iniciado',
  'en-inicio',
  'en-progreso',
  'casi-conforme',
  'conforme',
  'no-aplicable',
] as const
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number]

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  'no-iniciado': 'No iniciado',
  'en-inicio': 'En inicio',
  'en-progreso': 'En progreso',
  'casi-conforme': 'Casi conforme',
  conforme: 'Conforme',
  'no-aplicable': 'No aplicable',
}

export const STATUS_INTERPRETATIONS: Record<ApplicationStatus, string> = {
  'no-iniciado': 'La organización aún no ha revisado la norma.',
  'en-inicio': 'Existen prácticas aisladas; se requiere un plan de implantación.',
  'en-progreso': 'La mayoría de las prácticas está en marcha; persisten brechas relevantes.',
  'casi-conforme': 'Faltan ajustes menores antes de una evaluación formal.',
  conforme: 'Todos los ítems aplicables se cumplen con evidencia; listo para auditoría.',
  'no-aplicable': 'Ningún ítem de la norma aplica al contexto evaluado.',
}

// Roles del Perfil Básico (ISO/IEC 29110-5-1-2) que se asignan a los ítems de verificación.
export const BASIC_PROFILE_ROLES = ['GP', 'LT', 'CL', 'AN', 'DIS', 'PR', 'ET'] as const
export type BasicProfileRole = (typeof BASIC_PROFILE_ROLES)[number]

export const BASIC_PROFILE_ROLE_LABELS: Record<BasicProfileRole, string> = {
  GP: 'Gestor del proyecto',
  LT: 'Líder técnico',
  CL: 'Cliente',
  AN: 'Analista',
  DIS: 'Diseñador',
  PR: 'Programador',
  ET: 'Equipo de trabajo',
}

export function separarRoles(texto: string): string[] {
  return texto
    .split(',')
    .map((rol) => rol.trim())
    .filter(Boolean)
}

// Las siglas desconocidas se conservan para que otras familias definan sus propios roles.
export function describirRoles(texto: string): string {
  return separarRoles(texto)
    .map((rol) =>
      rol in BASIC_PROFILE_ROLE_LABELS
        ? `${rol} (${BASIC_PROFILE_ROLE_LABELS[rol as BasicProfileRole]})`
        : rol,
    )
    .join(', ')
}

export const ROLES = ['administrador', 'evaluador', 'consultor'] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  administrador: 'Administrador',
  evaluador: 'Evaluador',
  consultor: 'Consultor',
}

export const ACCION_ESTADOS = ['pendiente', 'atendida', 'solicitada', 'reevaluada'] as const
export type EstadoAccion = (typeof ACCION_ESTADOS)[number]

export const ACCION_ESTADO_LABELS: Record<EstadoAccion, string> = {
  pendiente: 'Pendiente',
  atendida: 'Atendida',
  solicitada: 'Solicitada al evaluador',
  reevaluada: 'Reevaluada',
}

export const ACCION_EVENTOS = [
  'creada',
  'comentario',
  'atendida',
  'solicitada',
  'reevaluada',
  'reabierta',
] as const
export type EventoAccion = (typeof ACCION_EVENTOS)[number]

export const ACCION_EVENTO_LABELS: Record<EventoAccion, string> = {
  creada: 'Acción asignada',
  comentario: 'Seguimiento',
  atendida: 'Marcada como atendida',
  solicitada: 'Reevaluación solicitada',
  reevaluada: 'Reevaluada por el evaluador',
  reabierta: 'Reabierta: sigue en brecha',
}

export const ACCESS_TYPES = ['gratuito', 'pago', 'institucional'] as const
export type AccessType = (typeof ACCESS_TYPES)[number]

export const ACCESS_LABELS: Record<AccessType, string> = {
  gratuito: 'Acceso gratuito',
  pago: 'Documento de pago',
  institucional: 'Copia institucional',
}

export const DOCUMENT_GROUPS = [
  'vision-general',
  'perfiles',
  'evaluacion-certificacion',
  'guias',
] as const
export type DocumentGroup = (typeof DOCUMENT_GROUPS)[number]

export const GROUP_LABELS: Record<DocumentGroup, string> = {
  'vision-general': 'Visión general',
  perfiles: 'Perfiles',
  'evaluacion-certificacion': 'Evaluación y certificación',
  guias: 'Guías de gestión e ingeniería',
}
