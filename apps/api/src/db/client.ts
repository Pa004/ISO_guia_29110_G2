// Conexión única a SQLite (node:sqlite). Al abrirla se aplica el esquema y se activan las claves
// foráneas, necesarias para el borrado en cascada.
import { readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { config } from '../config.js'

const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')

let instance: DatabaseSync | undefined

export function getDb(): DatabaseSync {
  if (!instance) {
    instance = new DatabaseSync(config.dbPath)
    instance.exec('PRAGMA journal_mode = WAL')
    instance.exec('PRAGMA foreign_keys = ON')
    instance.exec(schema)
    migrar(instance)
  }
  return instance
}

// Columnas agregadas después de la primera versión: las bases existentes las reciben sin perder
// datos (CREATE TABLE IF NOT EXISTS no modifica tablas que ya existen).
const COLUMNAS_NUEVAS: Array<[tabla: string, columna: string, definicion: string]> = [
  ['respuesta', 'origen', "TEXT NOT NULL DEFAULT 'manual'"],
  ['respuesta', 'propuesta', 'TEXT'],
  ['respuesta', 'revisado_por', "TEXT NOT NULL DEFAULT ''"],
]

function migrar(db: DatabaseSync): void {
  for (const [tabla, columna, definicion] of COLUMNAS_NUEVAS) {
    const existentes = db.prepare(`PRAGMA table_info(${tabla})`).all() as Array<{ name: string }>
    if (!existentes.some((fila) => fila.name === columna))
      db.exec(`ALTER TABLE ${tabla} ADD COLUMN ${columna} ${definicion}`)
  }
}

export type Row = Record<string, unknown>

// Atajos de consulta con parámetros posicionales: los valores nunca se concatenan en el SQL.
export function all<T>(sql: string, params: SQLInputValue[] = []): T[] {
  return getDb()
    .prepare(sql)
    .all(...params) as T[]
}

export function get<T>(sql: string, params: SQLInputValue[] = []): T | undefined {
  return getDb()
    .prepare(sql)
    .get(...params) as T | undefined
}

export function run(sql: string, params: SQLInputValue[] = []): void {
  getDb()
    .prepare(sql)
    .run(...params)
}
