export const ANSWER_VALUES = ['C', 'P', 'NC', 'NA'] as const
export type AnswerValue = (typeof ANSWER_VALUES)[number]

export const ANSWER_LABELS: Record<AnswerValue, string> = {
  C: 'Cumple',
  P: 'Cumple parcialmente',
  NC: 'No cumple',
  NA: 'No aplica',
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

export const ROLES = ['administrador', 'evaluador', 'consultor'] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  administrador: 'Administrador',
  evaluador: 'Evaluador',
  consultor: 'Consultor',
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
