import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

export const config = {
  port: Number(process.env.PORT ?? 3000),
  dbPath: resolve(process.env.DB_PATH ?? 'data/iso29110.db'),
  sessionSecret: process.env.SESSION_SECRET ?? 'iso-guia-29110-local-development-secret-change-me',
  webDist: resolve('apps/web/dist'),
  uploadsDir: resolve('data/evidencias'),
}

mkdirSync(dirname(config.dbPath), { recursive: true })
mkdirSync(config.uploadsDir, { recursive: true })
