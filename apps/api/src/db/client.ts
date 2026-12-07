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
  }
  return instance
}

export type Row = Record<string, unknown>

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
