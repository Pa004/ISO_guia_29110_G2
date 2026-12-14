// Asistente de evaluación: sistema experto basado en reglas. Compara lo que pide cada ítem de la
// norma (enunciado, evidencia esperada y roles) con el texto de las evidencias y la observación,
// propone una respuesta y explica por qué. Solo propone: el evaluador revisa y aprueba.
import {
  ANSWER_LABELS,
  BASIC_PROFILE_ROLE_LABELS,
  separarRoles,
  type AnswerValue,
  type BasicProfileRole,
} from './constants.js'
import type { ItemVerificacion } from './types.js'

export const MOTOR_ASISTENTE = 'Sistema experto ISO-Guía 1.0 (reglas)'

export type ConfianzaPropuesta = 'alta' | 'media' | 'baja'

// Texto que el asistente puede leer de cada evidencia. `legible` es falso cuando solo se conoce el
// nombre (imagen, PDF escaneado o enlace externo, que no se descarga).
export interface FuenteAnalisis {
  nombre: string
  tipo: 'archivo' | 'enlace' | 'observacion'
  texto: string
  legible: boolean
}

export type ClaveCriterio =
  'evidencia' | 'producto' | 'contenido' | 'aprobacion' | 'roles' | 'fecha'

export interface CriterioPropuesta {
  clave: ClaveCriterio
  titulo: string
  cumplido: boolean
  detalle: string
  cita?: string
  fuente?: string
}

export interface PropuestaIA {
  itemId: number
  valor: AnswerValue
  confianza: ConfianzaPropuesta
  puntaje: number
  resumen: string
  criterios: CriterioPropuesta[]
  fuentesAnalizadas: string[]
  fuentesSinTexto: string[]
  motor: string
  fecha: string
}

const STOPWORDS = new Set(
  `a al algo ante antes como con cada cual cuando de del desde donde durante e el ella en entre
  es esta este esto estos estas ha han hay la las le les lo los mas o otra otro para pero por que
  se segun ser si sin sobre su sus tambien tiene un una uno unos unas y ya caso sea sean cuenta
  mismo misma forma parte partir acuerdo respectivo respectiva claramente cualquier menos al
  documenta documentan documentado registra registran registro registros conserva dispone
  elabora emite define existe mantiene utilizan`.split(/\s+/),
)

// Raíces que indican que el ítem exige revisión, validación o aprobación de alguien.
const PIDE_APROBACION = ['aprob', 'valid', 'revis', 'acord', 'acept', 'firm', 'confirm', 'verific']
// Señales en la evidencia de que esa revisión ocurrió.
const SENALES_APROBACION = [
  'aprob',
  'firm',
  'valid',
  'revisad',
  'revision',
  'acord',
  'acept',
  'visto bueno',
  'conformidad',
  'confirm',
]
const NEGACION_APROBACION =
  /\b(pendiente|sin|no|falta|por)\s+(de\s+)?(su\s+)?(aprob|firm|valid|revis|acept|confirm)/

const SINONIMOS_ROL: Record<BasicProfileRole, string[]> = {
  GP: ['gestor del proyecto', 'gestor de proyecto', 'jefe de proyecto', 'project manager'],
  LT: ['lider tecnico', 'responsable tecnico'],
  CL: ['cliente'],
  AN: ['analista'],
  DIS: ['disenador', 'arquitecto'],
  PR: ['programador', 'desarrollador'],
  ET: ['equipo de trabajo', 'equipo del proyecto'],
}

const MESES =
  'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre'
const PATRON_FECHA = new RegExp(
  `\\b(\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2} de (${MESES})( de| del)? \\d{4})\\b`,
)

const SENALES_NO_APLICA = /\b(no aplica|no corresponde|fuera del alcance|no es aplicable)\b/
const SENALES_FALTANTE =
  /\b(no existe|no hay|no se ha|no se han|no cuenta|no tiene|no se encontr|falta|faltan|pendiente|incomplet|desactualizad|sin evidencia)/

// Pesos de cada criterio: lo más importante es que exista el producto esperado.
const PESOS: Record<Exclude<ClaveCriterio, 'evidencia'>, number> = {
  producto: 40,
  contenido: 25,
  aprobacion: 20,
  roles: 10,
  fecha: 5,
}

export function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

// Raíz simple en español: basta con el comienzo de la palabra para unir plural, género y
// derivados (aprobado, aprobación, aprobó → «aprob»).
function raiz(palabra: string): string {
  if (palabra.length <= 5) return palabra.replace(/(es|s)$/, '') || palabra
  return palabra.slice(0, Math.max(5, palabra.length - 3))
}

function terminosClave(texto: string, excluir: string[] = []): string[] {
  const raices = normalizarTexto(texto)
    .split(' ')
    .filter((palabra) => palabra.length > 2 && !STOPWORDS.has(palabra) && !/^\d+$/.test(palabra))
    .map(raiz)
    .filter((termino) => !excluir.some((prefijo) => termino.startsWith(prefijo)))
  return [...new Set(raices)]
}

interface Fragmento {
  fuente: string
  original: string
  palabras: string[]
}

// Divide cada fuente en frases para poder citar la que mejor respalda un criterio.
function fragmentar(fuentes: FuenteAnalisis[]): Fragmento[] {
  return fuentes.flatMap((fuente) =>
    `${fuente.nombre}\n${fuente.texto}`
      .split(/(?<=[.;:!?])\s+|\n+/)
      .map((original) => original.replace(/\s+/g, ' ').trim())
      .filter((original) => original.length > 2)
      .map((original) => ({
        fuente: fuente.nombre,
        original,
        palabras: normalizarTexto(original).split(' '),
      })),
  )
}

function aparece(termino: string, palabras: string[]): boolean {
  return palabras.some((palabra) => palabra.startsWith(termino))
}

function cobertura(terminos: string[], fragmentos: Fragmento[]) {
  const todas = fragmentos.flatMap((fragmento) => fragmento.palabras)
  const encontrados = terminos.filter((termino) => aparece(termino, todas))
  let mejor: Fragmento | undefined
  let mejorPuntos = 0
  for (const fragmento of fragmentos) {
    const puntos = encontrados.filter((termino) => aparece(termino, fragmento.palabras)).length
    if (puntos > mejorPuntos) {
      mejor = fragmento
      mejorPuntos = puntos
    }
  }
  return {
    proporcion: terminos.length ? encontrados.length / terminos.length : 1,
    encontrados,
    faltantes: terminos.filter((termino) => !encontrados.includes(termino)),
    mejor,
  }
}

const recortar = (texto: string, maximo = 180) =>
  texto.length > maximo ? `${texto.slice(0, maximo - 1)}…` : texto

const lista = (terminos: string[]) => terminos.map((termino) => `«${termino}…»`).join(', ')

// Analiza un ítem con sus fuentes y devuelve la propuesta con cada criterio explicado.
export function proponerRespuesta(
  item: Pick<ItemVerificacion, 'id' | 'enunciado' | 'productoEsperado' | 'rolResponsable'>,
  fuentes: FuenteAnalisis[],
  fecha = new Date().toISOString(),
): PropuestaIA {
  const evidencias = fuentes.filter((fuente) => fuente.tipo !== 'observacion')
  const observacion = normalizarTexto(
    fuentes
      .filter((fuente) => fuente.tipo === 'observacion')
      .map((fuente) => fuente.texto)
      .join(' '),
  )
  const base = {
    itemId: item.id,
    fuentesAnalizadas: fuentes.map((fuente) => fuente.nombre),
    fuentesSinTexto: evidencias.filter((fuente) => !fuente.legible).map((fuente) => fuente.nombre),
    motor: MOTOR_ASISTENTE,
    fecha,
  }

  // El evaluador ya indicó en la observación que el ítem no corresponde a su contexto.
  if (SENALES_NO_APLICA.test(observacion)) {
    return {
      ...base,
      valor: 'NA',
      confianza: 'media',
      puntaje: 0,
      resumen:
        'La observación indica que el ítem no corresponde al contexto de la organización. Confirma que la exclusión está justificada.',
      criterios: [
        {
          clave: 'evidencia',
          titulo: 'Exclusión declarada',
          cumplido: true,
          detalle: 'La observación dice que el ítem no aplica.',
          fuente: 'Observación del evaluador',
        },
      ],
    }
  }

  const criterioEvidencia: CriterioPropuesta = {
    clave: 'evidencia',
    titulo: 'Hay evidencia registrada',
    cumplido: evidencias.length > 0,
    detalle:
      evidencias.length > 0
        ? `${evidencias.length} ${evidencias.length === 1 ? 'evidencia' : 'evidencias'}${
            base.fuentesSinTexto.length
              ? `; sin texto legible: ${base.fuentesSinTexto.join(', ')} (solo se leyó el nombre)`
              : ''
          }.`
        : 'No hay archivos ni enlaces adjuntos.',
  }

  if (evidencias.length === 0) {
    return {
      ...base,
      valor: 'NC',
      confianza: observacion ? 'media' : 'alta',
      puntaje: 0,
      resumen: `No hay evidencias adjuntas. La norma espera: ${item.productoEsperado}`,
      criterios: [criterioEvidencia],
    }
  }

  const fragmentos = fragmentar(evidencias)
  const textoTotal = normalizarTexto(evidencias.map((f) => `${f.nombre} ${f.texto}`).join(' '))
  const criterios: CriterioPropuesta[] = [criterioEvidencia]
  let obtenido = 0
  let posible = 0

  // 1. Producto esperado: sus palabras clave deben aparecer en la evidencia.
  const terminosProducto = terminosClave(item.productoEsperado, PIDE_APROBACION)
  const producto = cobertura(terminosProducto, fragmentos)
  const productoOk = producto.proporcion >= 0.67
  criterios.push({
    clave: 'producto',
    titulo: `Producto esperado: ${item.productoEsperado.replace(/\.$/, '')}`,
    cumplido: productoOk,
    detalle: productoOk
      ? `Se encontraron ${lista(producto.encontrados)} en la evidencia.`
      : producto.encontrados.length
        ? `Solo aparece ${lista(producto.encontrados)}; falta ${lista(producto.faltantes)}.`
        : `Ninguna evidencia menciona ${lista(producto.faltantes)}.`,
    cita: producto.mejor ? recortar(producto.mejor.original) : undefined,
    fuente: producto.mejor?.fuente,
  })
  obtenido += PESOS.producto * producto.proporcion
  posible += PESOS.producto

  // 2. Contenido: la evidencia trata lo que pide el enunciado (alcance, calendario, etc.).
  const terminosEnunciado = terminosClave(item.enunciado, PIDE_APROBACION).filter(
    (termino) => !terminosProducto.includes(termino),
  )
  if (terminosEnunciado.length) {
    const contenido = cobertura(terminosEnunciado, fragmentos)
    const contenidoOk = contenido.proporcion >= 0.5
    criterios.push({
      clave: 'contenido',
      titulo: 'Cubre lo que pide el enunciado',
      cumplido: contenidoOk,
      detalle: contenidoOk
        ? `Trata ${contenido.encontrados.length} de ${terminosEnunciado.length} aspectos: ${lista(contenido.encontrados)}.`
        : `Trata ${contenido.encontrados.length} de ${terminosEnunciado.length} aspectos; faltan ${lista(contenido.faltantes.slice(0, 6))}.`,
      cita:
        contenido.mejor && contenido.mejor !== producto.mejor
          ? recortar(contenido.mejor.original)
          : undefined,
      fuente:
        contenido.mejor && contenido.mejor !== producto.mejor ? contenido.mejor.fuente : undefined,
    })
    obtenido += PESOS.contenido * Math.min(1, contenido.proporcion / 0.6)
    posible += PESOS.contenido
  }

  // 3. Aprobación: solo si el ítem exige revisión, validación o acuerdo.
  const pideAprobacion = terminosClave(`${item.enunciado} ${item.productoEsperado}`).some((t) =>
    PIDE_APROBACION.some((prefijo) => t.startsWith(prefijo)),
  )
  let aprobacionOk = true
  if (pideAprobacion) {
    const negada = NEGACION_APROBACION.test(textoTotal)
    const senal = fragmentos.find((fragmento) =>
      SENALES_APROBACION.some((senal) => ` ${fragmento.palabras.join(' ')}`.includes(` ${senal}`)),
    )
    aprobacionOk = Boolean(senal) && !negada
    criterios.push({
      clave: 'aprobacion',
      titulo: 'Revisión o aprobación registrada',
      cumplido: aprobacionOk,
      detalle: negada
        ? 'La evidencia indica que la revisión o aprobación está pendiente.'
        : senal
          ? 'La evidencia registra la revisión, aprobación o aceptación.'
          : 'El ítem exige revisión o aprobación y no aparece firma, aprobación ni aceptación.',
      cita: senal ? recortar(senal.original) : undefined,
      fuente: senal?.fuente,
    })
    if (aprobacionOk) obtenido += PESOS.aprobacion
    posible += PESOS.aprobacion
  }

  // 4. Roles responsables del Perfil Básico.
  const roles = separarRoles(item.rolResponsable)
  if (roles.length) {
    const textoOriginal = evidencias.map((f) => `${f.nombre} ${f.texto}`).join(' ')
    const encontrados = roles.filter((rol) => {
      const nombres = [
        BASIC_PROFILE_ROLE_LABELS[rol as BasicProfileRole],
        ...(SINONIMOS_ROL[rol as BasicProfileRole] ?? []),
      ]
        .filter(Boolean)
        .map(normalizarTexto)
      return (
        nombres.some((nombre) => ` ${textoTotal} `.includes(` ${nombre}`)) ||
        new RegExp(`\\b${rol}\\b`).test(textoOriginal)
      )
    })
    const describir = (rol: string) =>
      `${rol} ${BASIC_PROFILE_ROLE_LABELS[rol as BasicProfileRole] ?? ''}`.trim()
    criterios.push({
      clave: 'roles',
      titulo: 'Participa el rol responsable',
      cumplido: encontrados.length > 0,
      detalle: encontrados.length
        ? `Se menciona a ${encontrados.map(describir).join(', ')}.`
        : `No se menciona a ${roles.map(describir).join(', ')}.`,
    })
    if (encontrados.length) obtenido += PESOS.roles
    posible += PESOS.roles
  }

  // 5. Fecha: un registro sin fecha es difícil de auditar.
  const conFecha = fragmentos.find((fragmento) =>
    PATRON_FECHA.test(fragmento.original.toLowerCase()),
  )
  criterios.push({
    clave: 'fecha',
    titulo: 'La evidencia tiene fecha',
    cumplido: Boolean(conFecha),
    detalle: conFecha ? 'Se encontró una fecha en la evidencia.' : 'No se encontró ninguna fecha.',
    cita: conFecha ? recortar(conFecha.original) : undefined,
    fuente: conFecha?.fuente,
  })
  if (conFecha) obtenido += PESOS.fecha
  posible += PESOS.fecha

  const puntaje = Math.round((obtenido / posible) * 100)
  let valor: AnswerValue = puntaje >= 80 ? 'C' : puntaje >= 40 ? 'P' : 'NC'
  const motivosTope: string[] = []
  // Reglas que impiden proponer Cumple aunque el puntaje sea alto.
  if (valor === 'C' && !productoOk) motivosTope.push('no se identifica todo el producto esperado')
  if (valor === 'C' && !aprobacionOk) motivosTope.push('falta la revisión o aprobación')
  const faltanteObservado = SENALES_FALTANTE.test(observacion)
  if (valor === 'C' && faltanteObservado) motivosTope.push('la observación señala un faltante')
  if (motivosTope.length) valor = 'P'
  if (producto.proporcion === 0 && valor !== 'NC') {
    valor = 'NC'
    motivosTope.push('la evidencia no corresponde al producto esperado')
  }

  // Confianza: alta si el puntaje está lejos de los umbrales y hay texto suficiente para leer.
  const legible = evidencias
    .filter((fuente) => fuente.legible)
    .reduce((n, f) => n + f.texto.length, 0)
  const margen = Math.min(Math.abs(puntaje - 80), Math.abs(puntaje - 40))
  const confianza: ConfianzaPropuesta =
    legible < 40 || margen < 7 ? 'baja' : margen >= 15 && legible >= 200 ? 'alta' : 'media'

  const cumplidos = criterios.filter((c) => c.cumplido && c.clave !== 'evidencia')
  const pendientes = criterios.filter((c) => !c.cumplido)
  const resumen = [
    `${ANSWER_LABELS[valor]} (${puntaje} de 100 puntos).`,
    cumplidos.length
      ? `Se verificó: ${cumplidos.map((c) => c.titulo.split(':')[0]!.toLowerCase()).join(', ')}.`
      : '',
    pendientes.length
      ? `Falta: ${pendientes.map((c) => c.titulo.split(':')[0]!.toLowerCase()).join(', ')}.`
      : '',
    motivosTope.length ? `No se propone un valor más alto porque ${motivosTope.join(' y ')}.` : '',
    base.fuentesSinTexto.length ? 'Revisa a mano las evidencias sin texto legible.' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return { ...base, valor, confianza, puntaje, resumen, criterios }
}
