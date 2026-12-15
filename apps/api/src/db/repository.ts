// Acceso a datos: todas las consultas SQL del sistema, siempre con parámetros, y la conversión
// de las filas de SQLite a los tipos compartidos de @iso/shared.
import type {
  AccionCorrectiva,
  AccionEvento,
  AnswerValue,
  ApplicationStatus,
  Apartado,
  Evaluacion,
  EstadoAccion,
  EventoAccion,
  Evidencia,
  EvidenciaNueva,
  Familia,
  ItemVerificacion,
  Norma,
  OrigenRespuesta,
  Organizacion,
  PropuestaIA,
  Respuesta,
  Role,
  Trabajador,
  Usuario,
} from '@iso/shared'
import type { SQLInputValue } from 'node:sqlite'
import { all, get, getDb, run } from './client.js'

interface NormaRow {
  id: number
  familia_id: number
  codigo: string
  titulo: string
  titulo_resumido: string
  edicion: string
  anio: number
  tipo: string
  grupo: string
  audiencia: string
  proposito: string
  introduccion: string
  fuentes: string
  contenido_principal: string
  perfiles_relacionados: string
  normas_vinculadas: string
  enlace_oficial: string
  acceso: string
  orden: number
}

interface ApartadoRow {
  id: number
  norma_id: number
  codigo: string
  nombre: string
  orden: number
}

interface ItemRow {
  id: number
  apartado_id: number
  codigo: string
  enunciado: string
  producto_esperado: string
  rol_responsable: string
  orden: number
}

interface EvaluacionRow {
  id: number
  organizacion_id: number
  norma_id: number
  fecha: string
  evaluador: string
  porcentaje: number
  estado: ApplicationStatus
  observaciones: string
}

interface RespuestaRow {
  id: number
  evaluacion_id: number
  item_id: number
  valor: AnswerValue
  observacion: string
  responsable: string
  fecha: string
  origen: string | null
  propuesta: string | null
  revisado_por: string | null
}

const parseList = (value: string): string[] => JSON.parse(value) as string[]

function toNorma(row: NormaRow, apartados: Apartado[]): Norma {
  return {
    id: row.id,
    familiaId: row.familia_id,
    codigo: row.codigo,
    titulo: row.titulo,
    tituloResumido: row.titulo_resumido,
    edicion: row.edicion,
    anio: row.anio,
    tipo: row.tipo,
    grupo: row.grupo,
    audiencia: row.audiencia,
    proposito: row.proposito,
    introduccion: row.introduccion,
    fuentes: parseList(row.fuentes),
    contenidoPrincipal: parseList(row.contenido_principal),
    perfilesRelacionados: parseList(row.perfiles_relacionados),
    normasVinculadas: parseList(row.normas_vinculadas),
    enlaceOficial: row.enlace_oficial,
    acceso: row.acceso,
    orden: row.orden,
    apartados,
  }
}

function loadApartados(normaId: number): Apartado[] {
  const apartados = all<ApartadoRow>(
    'SELECT * FROM apartado WHERE norma_id = ? ORDER BY orden, id',
    [normaId],
  )
  return apartados.map((apartado) => {
    const items = all<ItemRow>('SELECT * FROM item WHERE apartado_id = ? ORDER BY orden, id', [
      apartado.id,
    ])
    const mapped: ItemVerificacion[] = items.map((item) => ({
      id: item.id,
      apartadoId: item.apartado_id,
      codigo: item.codigo,
      enunciado: item.enunciado,
      productoEsperado: item.producto_esperado,
      rolResponsable: item.rol_responsable,
      orden: item.orden,
    }))
    return {
      id: apartado.id,
      normaId: apartado.norma_id,
      codigo: apartado.codigo,
      nombre: apartado.nombre,
      orden: apartado.orden,
      items: mapped,
    }
  })
}

export function obtenerFamilia(id: number): Familia | undefined {
  return get<Familia>('SELECT id, codigo, nombre, descripcion FROM familia WHERE id = ?', [id])
}

export function listarFamilias(): Familia[] {
  return all<Familia>('SELECT id, codigo, nombre, descripcion FROM familia ORDER BY id')
}

export function crearFamilia(input: {
  codigo: string
  nombre: string
  descripcion: string
}): Familia {
  getDb()
    .prepare('INSERT INTO familia (codigo, nombre, descripcion) VALUES (?, ?, ?)')
    .run(input.codigo, input.nombre, input.descripcion)
  const familia = listarFamilias().find((item) => item.codigo === input.codigo)
  if (!familia) throw new Error('No se pudo registrar la familia')
  return familia
}

export function listarNormas(): Norma[] {
  return all<NormaRow>('SELECT * FROM norma ORDER BY orden, id').map((row) =>
    toNorma(row, loadApartados(row.id)),
  )
}

export function obtenerNorma(id: number): Norma | undefined {
  const row = get<NormaRow>('SELECT * FROM norma WHERE id = ?', [id])
  return row ? toNorma(row, loadApartados(row.id)) : undefined
}

export function obtenerNormaPorCodigo(codigo: string): Norma | undefined {
  const row = get<NormaRow>('SELECT * FROM norma WHERE codigo = ?', [codigo])
  return row ? toNorma(row, loadApartados(row.id)) : undefined
}

export function buscarNormas(termino: string): Norma[] {
  const like = `%${termino.toLowerCase()}%`
  return all<NormaRow>(
    `SELECT * FROM norma WHERE lower(codigo) LIKE ? OR lower(titulo) LIKE ?
       OR lower(introduccion) LIKE ? OR lower(audiencia) LIKE ? ORDER BY orden`,
    [like, like, like, like],
  ).map((row) => toNorma(row, loadApartados(row.id)))
}

// Inserta o actualiza por código: la semilla puede ejecutarse de nuevo sin duplicar normas.
export function guardarNorma(codigo: string, familiaId: number, values: SQLInputValue[]): number {
  const existing = get<{ id: number }>('SELECT id FROM norma WHERE codigo = ?', [codigo])
  if (existing) {
    run(
      `UPDATE norma SET familia_id=?, titulo=?, titulo_resumido=?, edicion=?, anio=?, tipo=?,
        grupo=?, audiencia=?, proposito=?, introduccion=?, fuentes=?, contenido_principal=?,
        perfiles_relacionados=?, normas_vinculadas=?, enlace_oficial=?, acceso=?, orden=? WHERE id=?`,
      [...values, existing.id],
    )
    return existing.id
  }
  const result = getDb()
    .prepare(
      `INSERT INTO norma (familia_id, codigo, titulo, titulo_resumido, edicion, anio, tipo, grupo,
        audiencia, proposito, introduccion, fuentes, contenido_principal, perfiles_relacionados,
        normas_vinculadas, enlace_oficial, acceso, orden)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(familiaId, codigo, ...values)
  return Number(result.lastInsertRowid)
}

export interface ImpactoNorma {
  apartados: number
  items: number
  evaluaciones: number
  respuestas: number
  evidencias: number
  historial: number
}

// Registros que el borrado en cascada eliminaría junto con la norma.
export function impactoNorma(id: number): ImpactoNorma | undefined {
  if (!get<{ id: number }>('SELECT id FROM norma WHERE id = ?', [id])) return undefined
  return get<ImpactoNorma>(
    `SELECT
       (SELECT COUNT(*) FROM apartado WHERE norma_id = ?1) AS apartados,
       (SELECT COUNT(*) FROM item i JOIN apartado a ON a.id = i.apartado_id
         WHERE a.norma_id = ?1) AS items,
       (SELECT COUNT(*) FROM evaluacion WHERE norma_id = ?1) AS evaluaciones,
       (SELECT COUNT(*) FROM respuesta r JOIN evaluacion e ON e.id = r.evaluacion_id
         WHERE e.norma_id = ?1) AS respuestas,
       (SELECT COUNT(*) FROM evidencia ev JOIN respuesta r ON r.id = ev.respuesta_id
         JOIN evaluacion e ON e.id = r.evaluacion_id WHERE e.norma_id = ?1) AS evidencias,
       (SELECT COUNT(*) FROM historial h JOIN evaluacion e ON e.id = h.evaluacion_id
         WHERE e.norma_id = ?1) AS historial`,
    [id],
  )
}

export function actualizarNorma(
  id: number,
  codigo: string,
  familiaId: number,
  values: SQLInputValue[],
): boolean {
  const result = getDb()
    .prepare(
      `UPDATE norma SET codigo=?, familia_id=?, titulo=?, titulo_resumido=?, edicion=?, anio=?,
        tipo=?, grupo=?, audiencia=?, proposito=?, introduccion=?, fuentes=?, contenido_principal=?,
        perfiles_relacionados=?, normas_vinculadas=?, enlace_oficial=?, acceso=?, orden=?
       WHERE id=?`,
    )
    .run(codigo, familiaId, ...values, id)
  return result.changes > 0
}

// Comprobaciones de unicidad para responder 409 en lugar de un error de la base de datos.
export function codigoNormaEnUso(codigo: string, excluirId = 0): boolean {
  return !!get('SELECT id FROM norma WHERE codigo = ? AND id <> ?', [codigo, excluirId])
}

export function codigoApartadoEnUso(normaId: number, codigo: string, excluirId = 0): boolean {
  return !!get('SELECT id FROM apartado WHERE norma_id = ? AND codigo = ? AND id <> ?', [
    normaId,
    codigo,
    excluirId,
  ])
}

export function codigoItemEnUso(apartadoId: number, codigo: string, excluirId = 0): boolean {
  return !!get('SELECT id FROM item WHERE apartado_id = ? AND codigo = ? AND id <> ?', [
    apartadoId,
    codigo,
    excluirId,
  ])
}

export function codigoFamiliaEnUso(codigo: string): boolean {
  return !!get('SELECT id FROM familia WHERE codigo = ?', [codigo])
}

export function correoEnUso(correo: string, excluirId = 0): boolean {
  return !!get('SELECT id FROM usuario WHERE correo = ? AND id <> ?', [correo, excluirId])
}

export function eliminarNorma(id: number): boolean {
  const result = getDb().prepare('DELETE FROM norma WHERE id = ?').run(id)
  return result.changes > 0
}

export function guardarApartado(input: {
  normaId: number
  codigo: string
  nombre: string
  orden: number
}): number {
  const row = getDb()
    .prepare(
      `INSERT INTO apartado (norma_id, codigo, nombre, orden) VALUES (?, ?, ?, ?)
       ON CONFLICT(norma_id, codigo) DO UPDATE SET nombre=excluded.nombre, orden=excluded.orden
       RETURNING id`,
    )
    .get(input.normaId, input.codigo, input.nombre, input.orden) as { id: number }
  return row.id
}

export interface ContextoApartado {
  id: number
  normaId: number
  codigo: string
  familiaCodigo: string
  items: number
}

// Datos del apartado y de su familia para validar códigos de ítems y roles.
export function obtenerApartado(id: number): ContextoApartado | undefined {
  return get<ContextoApartado>(
    `SELECT a.id, a.norma_id AS normaId, a.codigo, f.codigo AS familiaCodigo,
       (SELECT COUNT(*) FROM item WHERE apartado_id = a.id) AS items
     FROM apartado a
     JOIN norma n ON n.id = a.norma_id
     JOIN familia f ON f.id = n.familia_id
     WHERE a.id = ?`,
    [id],
  )
}

export function actualizarApartado(
  id: number,
  input: { codigo: string; nombre: string; orden: number },
): boolean {
  return (
    getDb()
      .prepare('UPDATE apartado SET codigo = ?, nombre = ?, orden = ? WHERE id = ?')
      .run(input.codigo, input.nombre, input.orden, id).changes > 0
  )
}

export function eliminarApartado(id: number): boolean {
  return getDb().prepare('DELETE FROM apartado WHERE id = ?').run(id).changes > 0
}

export function guardarItem(input: {
  apartadoId: number
  codigo: string
  enunciado: string
  productoEsperado: string
  rolResponsable: string
  orden: number
}): number {
  const row = getDb()
    .prepare(
      `INSERT INTO item (apartado_id, codigo, enunciado, producto_esperado, rol_responsable, orden)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(apartado_id, codigo) DO UPDATE SET enunciado=excluded.enunciado,
         producto_esperado=excluded.producto_esperado, rol_responsable=excluded.rol_responsable,
         orden=excluded.orden
       RETURNING id`,
    )
    .get(
      input.apartadoId,
      input.codigo,
      input.enunciado,
      input.productoEsperado,
      input.rolResponsable,
      input.orden,
    ) as { id: number }
  return row.id
}

export function obtenerItem(id: number): { id: number; apartadoId: number } | undefined {
  return get<{ id: number; apartadoId: number }>(
    'SELECT id, apartado_id AS apartadoId FROM item WHERE id = ?',
    [id],
  )
}

export function actualizarItem(
  id: number,
  input: {
    codigo: string
    enunciado: string
    productoEsperado: string
    rolResponsable: string
    orden: number
  },
): boolean {
  return (
    getDb()
      .prepare(
        `UPDATE item SET codigo = ?, enunciado = ?, producto_esperado = ?, rol_responsable = ?,
          orden = ? WHERE id = ?`,
      )
      .run(
        input.codigo,
        input.enunciado,
        input.productoEsperado,
        input.rolResponsable,
        input.orden,
        id,
      ).changes > 0
  )
}

export function eliminarItem(id: number): boolean {
  return getDb().prepare('DELETE FROM item WHERE id = ?').run(id).changes > 0
}

export function listarOrganizaciones(): Organizacion[] {
  return all<Organizacion>(
    'SELECT id, nombre, numero_personas AS numeroPersonas, perfil_objetivo AS perfilObjetivo FROM organizacion ORDER BY id',
  )
}

export function crearOrganizacion(input: Omit<Organizacion, 'id'>): Organizacion {
  const result = getDb()
    .prepare('INSERT INTO organizacion (nombre, numero_personas, perfil_objetivo) VALUES (?, ?, ?)')
    .run(input.nombre, input.numeroPersonas, input.perfilObjetivo)
  return {
    id: Number(result.lastInsertRowid),
    ...input,
  }
}

export function actualizarOrganizacion(
  id: number,
  input: Omit<Organizacion, 'id'>,
): Organizacion | undefined {
  const result = getDb()
    .prepare(
      'UPDATE organizacion SET nombre = ?, numero_personas = ?, perfil_objetivo = ? WHERE id = ?',
    )
    .run(input.nombre, input.numeroPersonas, input.perfilObjetivo, id)
  return result.changes > 0 ? { id, ...input } : undefined
}

export function crearEvaluacion(input: {
  organizacionId: number
  normaId: number
  fecha: string
  evaluador: string
  observaciones: string
}): number {
  const result = getDb()
    .prepare(
      `INSERT INTO evaluacion (organizacion_id, norma_id, fecha, evaluador, observaciones)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(input.organizacionId, input.normaId, input.fecha, input.evaluador, input.observaciones)
  return Number(result.lastInsertRowid)
}

function toEvaluacion(row: EvaluacionRow): Evaluacion {
  return {
    id: row.id,
    organizacionId: row.organizacion_id,
    normaId: row.norma_id,
    fecha: row.fecha,
    evaluador: row.evaluador,
    porcentaje: row.porcentaje,
    estado: row.estado,
    observaciones: row.observaciones,
  }
}

export function obtenerEvaluacion(id: number): Evaluacion | undefined {
  const row = get<EvaluacionRow>('SELECT * FROM evaluacion WHERE id = ?', [id])
  return row ? toEvaluacion(row) : undefined
}

export function listarEvaluaciones(
  filtros: { organizacionId?: number; normaId?: number } = {},
): Evaluacion[] {
  const clauses: string[] = []
  const params: number[] = []
  if (filtros.organizacionId) {
    clauses.push('organizacion_id = ?')
    params.push(filtros.organizacionId)
  }
  if (filtros.normaId) {
    clauses.push('norma_id = ?')
    params.push(filtros.normaId)
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
  return all<EvaluacionRow>(
    `SELECT * FROM evaluacion ${where} ORDER BY fecha DESC, id DESC`,
    params,
  ).map(toEvaluacion)
}

function toRespuesta(row: RespuestaRow): Respuesta {
  return {
    id: row.id,
    evaluacionId: row.evaluacion_id,
    itemId: row.item_id,
    valor: row.valor,
    observacion: row.observacion,
    responsable: row.responsable,
    fecha: row.fecha,
    origen: row.origen === 'ia' ? 'ia' : 'manual',
    propuesta: leerPropuesta(row.propuesta),
    revisadoPor: row.revisado_por ?? '',
  }
}

export function obtenerRespuestas(evaluacionId: number): Respuesta[] {
  return all<RespuestaRow>('SELECT * FROM respuesta WHERE evaluacion_id = ?', [evaluacionId]).map(
    toRespuesta,
  )
}

export function obtenerRespuesta(id: number): Respuesta | undefined {
  const row = get<RespuestaRow>('SELECT * FROM respuesta WHERE id = ?', [id])
  return row ? toRespuesta(row) : undefined
}

function leerPropuesta(texto: string | null): PropuestaIA | null {
  if (!texto) return null
  try {
    return JSON.parse(texto) as PropuestaIA
  } catch {
    return null
  }
}

// Guarda todas las respuestas en una transacción: o se guardan todas o ninguna. Las evidencias
// repetidas no se duplican y las marcadas para eliminar se borran solo de su propia respuesta.
export function guardarRespuestas(
  evaluacionId: number,
  respuestas: Array<{
    itemId: number
    valor: AnswerValue
    observacion: string
    responsable: string
    fecha: string
    evidencias: EvidenciaNueva[]
    evidenciasEliminadas: number[]
    origen: OrigenRespuesta
    propuesta: PropuestaIA | null
    revisadoPor: string
  }>,
): void {
  const db = getDb()
  db.exec('BEGIN')
  try {
    for (const respuesta of respuestas) {
      const existing = get<{ id: number }>(
        'SELECT id FROM respuesta WHERE evaluacion_id = ? AND item_id = ?',
        [evaluacionId, respuesta.itemId],
      )
      let respuestaId: number
      if (existing) {
        respuestaId = existing.id
        run(
          `UPDATE respuesta SET valor=?, observacion=?, responsable=?, fecha=?, origen=?, propuesta=?,
             revisado_por=? WHERE id=?`,
          [
            respuesta.valor,
            respuesta.observacion,
            respuesta.responsable,
            respuesta.fecha,
            ...auditoria(respuesta),
            respuestaId,
          ],
        )
      } else {
        const result = db
          .prepare(
            `INSERT INTO respuesta (evaluacion_id, item_id, valor, observacion, responsable, fecha,
               origen, propuesta, revisado_por)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            evaluacionId,
            respuesta.itemId,
            respuesta.valor,
            respuesta.observacion,
            respuesta.responsable,
            respuesta.fecha,
            ...auditoria(respuesta),
          )
        respuestaId = Number(result.lastInsertRowid)
      }
      for (const evidenciaId of respuesta.evidenciasEliminadas) {
        run('DELETE FROM evidencia WHERE respuesta_id = ? AND id = ?', [respuestaId, evidenciaId])
      }
      for (const evidencia of respuesta.evidencias) {
        const datos = [respuestaId, evidencia.tipo, evidencia.ruta, evidencia.descripcion]
        run(
          `INSERT INTO evidencia (respuesta_id, tipo, ruta, descripcion)
           SELECT ?, ?, ?, ? WHERE NOT EXISTS (
             SELECT 1 FROM evidencia WHERE respuesta_id = ? AND tipo = ? AND ruta = ? AND descripcion = ?
           )`,
          [...datos, ...datos],
        )
      }
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

// Rastro del asistente: origen, propuesta original y quién la revisó.
function auditoria(respuesta: {
  origen: OrigenRespuesta
  propuesta: PropuestaIA | null
  revisadoPor: string
}): [string, string | null, string] {
  return [
    respuesta.origen,
    respuesta.propuesta ? JSON.stringify(respuesta.propuesta) : null,
    respuesta.revisadoPor,
  ]
}

export function obtenerEvidencias(respuestaIds: number[]): Evidencia[] {
  if (respuestaIds.length === 0) return []
  const placeholders = respuestaIds.map(() => '?').join(',')
  return all<Evidencia>(
    `SELECT id, respuesta_id AS respuestaId, tipo, ruta, descripcion
     FROM evidencia WHERE respuesta_id IN (${placeholders}) ORDER BY id`,
    respuestaIds,
  )
}

export function actualizarResultado(
  id: number,
  porcentaje: number,
  estado: ApplicationStatus,
): void {
  run('UPDATE evaluacion SET porcentaje=?, estado=? WHERE id=?', [porcentaje, estado, id])
}

export function registrarHistorial(
  evaluacionId: number,
  fecha: string,
  porcentaje: number,
  estado: ApplicationStatus,
  snapshot: string,
): void {
  run(
    'INSERT INTO historial (evaluacion_id, fecha, porcentaje, estado, snapshot) VALUES (?, ?, ?, ?, ?)',
    [evaluacionId, fecha, porcentaje, estado, snapshot],
  )
}

export function obtenerHistorial(evaluacionId: number): Array<{
  id: number
  fecha: string
  porcentaje: number
  estado: ApplicationStatus
}> {
  return all<{
    id: number
    fecha: string
    porcentaje: number
    estado: ApplicationStatus
  }>('SELECT id, fecha, porcentaje, estado FROM historial WHERE evaluacion_id = ? ORDER BY id', [
    evaluacionId,
  ])
}

export function listarUsuarios(): Usuario[] {
  return all<Usuario>('SELECT id, nombre, correo, rol FROM usuario ORDER BY id')
}

export function crearUsuario(input: {
  nombre: string
  correo: string
  rol: string
  passwordHash: string
  salt: string
}): Usuario {
  const result = getDb()
    .prepare(
      'INSERT INTO usuario (nombre, correo, rol, password_hash, salt) VALUES (?, ?, ?, ?, ?)',
    )
    .run(input.nombre, input.correo, input.rol, input.passwordHash, input.salt)
  return {
    id: Number(result.lastInsertRowid),
    nombre: input.nombre,
    correo: input.correo,
    rol: input.rol,
  }
}

export function actualizarUsuario(
  id: number,
  input: { nombre: string; correo: string; rol: string; passwordHash?: string; salt?: string },
): boolean {
  const db = getDb()
  if (input.passwordHash && input.salt)
    return (
      db
        .prepare(
          'UPDATE usuario SET nombre = ?, correo = ?, rol = ?, password_hash = ?, salt = ? WHERE id = ?',
        )
        .run(input.nombre, input.correo, input.rol, input.passwordHash, input.salt, id).changes > 0
    )
  return (
    db
      .prepare('UPDATE usuario SET nombre = ?, correo = ?, rol = ? WHERE id = ?')
      .run(input.nombre, input.correo, input.rol, id).changes > 0
  )
}

export function eliminarUsuario(id: number): boolean {
  return getDb().prepare('DELETE FROM usuario WHERE id = ?').run(id).changes > 0
}

export function obtenerUsuarioPorCorreo(
  correo: string,
): (Usuario & { passwordHash: string; salt: string }) | undefined {
  const row = get<{
    id: number
    nombre: string
    correo: string
    rol: string
    password_hash: string
    salt: string
  }>('SELECT * FROM usuario WHERE correo = ?', [correo])
  if (!row) return undefined
  return {
    id: row.id,
    nombre: row.nombre,
    correo: row.correo,
    rol: row.rol,
    passwordHash: row.password_hash,
    salt: row.salt,
  }
}

interface TrabajadorRow {
  id: number
  organizacion_id: number
  nombre: string
  puesto: string
}

function toTrabajador(row: TrabajadorRow): Trabajador {
  return {
    id: row.id,
    organizacionId: row.organizacion_id,
    nombre: row.nombre,
    puesto: row.puesto,
  }
}

export function listarTrabajadores(organizacionId: number): Trabajador[] {
  return all<TrabajadorRow>(
    'SELECT * FROM trabajador WHERE organizacion_id = ? ORDER BY puesto, nombre',
    [organizacionId],
  ).map(toTrabajador)
}

export function obtenerTrabajador(id: number): Trabajador | undefined {
  const row = get<TrabajadorRow>('SELECT * FROM trabajador WHERE id = ?', [id])
  return row ? toTrabajador(row) : undefined
}

export function crearTrabajador(input: {
  organizacionId: number
  nombre: string
  puesto: string
}): Trabajador {
  const result = getDb()
    .prepare('INSERT INTO trabajador (organizacion_id, nombre, puesto) VALUES (?, ?, ?)')
    .run(input.organizacionId, input.nombre, input.puesto)
  return { id: Number(result.lastInsertRowid), ...input }
}

interface AccionRow {
  id: number
  evaluacion_id: number
  respuesta_id: number
  trabajador_id: number
  estado: EstadoAccion
  fecha_limite: string
  comentario: string
  creada_por: string
  fecha_creacion: string
  item_codigo: string
  item_enunciado: string
  valor_actual: AnswerValue
  trabajador_nombre: string
  trabajador_puesto: string
}

interface AccionEventoRow {
  id: number
  accion_id: number
  fecha: string
  tipo: EventoAccion
  detalle: string
  valor_anterior: AnswerValue | null
  valor_nuevo: AnswerValue | null
  actor: string
  rol: Role
}

function cargarAcciones(condicion: string, params: SQLInputValue[]): AccionCorrectiva[] {
  const filas = all<AccionRow>(
    `SELECT a.id, a.evaluacion_id, a.respuesta_id, a.trabajador_id, a.estado,
        a.fecha_limite, a.comentario, a.creada_por, a.fecha_creacion,
        i.codigo AS item_codigo, i.enunciado AS item_enunciado, r.valor AS valor_actual,
        t.nombre AS trabajador_nombre, t.puesto AS trabajador_puesto
      FROM accion_correctiva a
      JOIN respuesta r ON r.id = a.respuesta_id
      JOIN item i ON i.id = r.item_id
      JOIN trabajador t ON t.id = a.trabajador_id
      ${condicion}
      ORDER BY a.fecha_creacion, a.id`,
    params,
  )
  if (filas.length === 0) return []
  const placeholders = filas.map(() => '?').join(',')
  const eventos = all<AccionEventoRow>(
    `SELECT id, accion_id, fecha, tipo, detalle, valor_anterior, valor_nuevo, actor, rol
      FROM accion_evento WHERE accion_id IN (${placeholders}) ORDER BY id`,
    filas.map((fila) => fila.id),
  )
  const porAccion = new Map<number, AccionEvento[]>()
  for (const evento of eventos) {
    const lista = porAccion.get(evento.accion_id) ?? []
    lista.push({
      id: evento.id,
      accionId: evento.accion_id,
      fecha: evento.fecha,
      tipo: evento.tipo,
      detalle: evento.detalle,
      valorAnterior: evento.valor_anterior,
      valorNuevo: evento.valor_nuevo,
      actor: evento.actor,
      rol: evento.rol,
    })
    porAccion.set(evento.accion_id, lista)
  }
  return filas.map((fila) => ({
    id: fila.id,
    evaluacionId: fila.evaluacion_id,
    respuestaId: fila.respuesta_id,
    trabajadorId: fila.trabajador_id,
    estado: fila.estado,
    fechaLimite: fila.fecha_limite,
    comentario: fila.comentario,
    creadaPor: fila.creada_por,
    fechaCreacion: fila.fecha_creacion,
    itemCodigo: fila.item_codigo,
    itemEnunciado: fila.item_enunciado,
    valorActual: fila.valor_actual,
    trabajadorNombre: fila.trabajador_nombre,
    trabajadorPuesto: fila.trabajador_puesto,
    eventos: porAccion.get(fila.id) ?? [],
  }))
}

export function listarAcciones(evaluacionId: number): AccionCorrectiva[] {
  return cargarAcciones('WHERE a.evaluacion_id = ?', [evaluacionId])
}

export function obtenerAccion(id: number): AccionCorrectiva | undefined {
  return cargarAcciones('WHERE a.id = ?', [id])[0]
}

interface EventoAccionInput {
  tipo: EventoAccion
  detalle: string
  actor: string
  rol: Role
  fecha: string
  valorAnterior?: AnswerValue | null
  valorNuevo?: AnswerValue | null
}

function insertarEvento(accionId: number, evento: EventoAccionInput): void {
  run(
    `INSERT INTO accion_evento (accion_id, fecha, tipo, detalle, valor_anterior, valor_nuevo, actor, rol)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      accionId,
      evento.fecha,
      evento.tipo,
      evento.detalle,
      evento.valorAnterior ?? null,
      evento.valorNuevo ?? null,
      evento.actor,
      evento.rol,
    ],
  )
}

// La asignación y su primer evento se guardan juntos: no puede quedar una acción sin rastro.
export function insertarAccion(
  input: Omit<EventoAccionInput, 'tipo' | 'valorAnterior' | 'valorNuevo'> & {
    evaluacionId: number
    respuestaId: number
    trabajadorId: number
    fechaLimite: string
    comentario: string
  },
): AccionCorrectiva {
  const db = getDb()
  db.exec('BEGIN')
  let id: number
  try {
    const resultado = db
      .prepare(
        `INSERT INTO accion_correctiva
          (evaluacion_id, respuesta_id, trabajador_id, estado, fecha_limite, comentario, creada_por, fecha_creacion)
         VALUES (?, ?, ?, 'pendiente', ?, ?, ?, ?)`,
      )
      .run(
        input.evaluacionId,
        input.respuestaId,
        input.trabajadorId,
        input.fechaLimite,
        input.comentario,
        input.actor,
        input.fecha,
      )
    id = Number(resultado.lastInsertRowid)
    insertarEvento(id, { ...input, tipo: 'creada' })
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  const accion = obtenerAccion(id)
  if (!accion) throw new Error('No se pudo registrar la acción correctiva')
  return accion
}

export function registrarEvento(accionId: number, evento: EventoAccionInput): void {
  insertarEvento(accionId, evento)
}

export function actualizarEstadoAccion(id: number, estado: EstadoAccion): void {
  run('UPDATE accion_correctiva SET estado = ? WHERE id = ?', [estado, id])
}

// La reevaluación cambia la respuesta, el estado de la acción y el historial de la evaluación
// en una sola transacción para que nunca queden a medias.
export function registrarReevaluacion(input: {
  accionId: number
  respuestaId: number
  evaluacionId: number
  valor: AnswerValue
  valorAnterior: AnswerValue
  estadoAccion: EstadoAccion
  evento: EventoAccion
  detalle: string
  actor: string
  rol: Role
  fecha: string
  porcentaje: number
  estadoEvaluacion: ApplicationStatus
  snapshot: string
}): void {
  const db = getDb()
  db.exec('BEGIN')
  try {
    run('UPDATE respuesta SET valor = ? WHERE id = ?', [input.valor, input.respuestaId])
    run('UPDATE accion_correctiva SET estado = ? WHERE id = ?', [
      input.estadoAccion,
      input.accionId,
    ])
    insertarEvento(input.accionId, {
      tipo: input.evento,
      detalle: input.detalle,
      valorAnterior: input.valorAnterior,
      valorNuevo: input.valor,
      actor: input.actor,
      rol: input.rol,
      fecha: input.fecha,
    })
    run('UPDATE evaluacion SET porcentaje = ?, estado = ? WHERE id = ?', [
      input.porcentaje,
      input.estadoEvaluacion,
      input.evaluacionId,
    ])
    run(
      'INSERT INTO historial (evaluacion_id, fecha, porcentaje, estado, snapshot) VALUES (?, ?, ?, ?, ?)',
      [input.evaluacionId, input.fecha, input.porcentaje, input.estadoEvaluacion, input.snapshot],
    )
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
