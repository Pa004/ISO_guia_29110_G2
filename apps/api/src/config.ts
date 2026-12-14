// Configuración por variables de entorno (.env en la raíz) con valores seguros para desarrollo.
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { loadEnvFile } from 'node:process'

const projectRoot = resolve(import.meta.dirname, '../../..')
const envFile = resolve(projectRoot, '.env')
if (existsSync(envFile)) loadEnvFile(envFile)

export const config = {
  port: Number(process.env.PORT ?? 3000),
  dbPath: resolve(projectRoot, process.env.DB_PATH ?? 'data/iso29110.db'),
  sessionSecret: process.env.SESSION_SECRET ?? 'iso-guia-29110-local-development-secret-change-me',
  webDist: resolve('apps/web/dist'),
  uploadsDir: resolve('data/evidencias'),
}

mkdirSync(dirname(config.dbPath), { recursive: true })
mkdirSync(config.uploadsDir, { recursive: true })
