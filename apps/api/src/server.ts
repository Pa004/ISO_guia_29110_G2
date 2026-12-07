import { existsSync } from 'node:fs'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import multipart from '@fastify/multipart'
import session from '@fastify/session'
import fastifyStatic from '@fastify/static'
import swagger from '@fastify/swagger'
import { ZodError } from 'zod'
import { config } from './config.js'
import { HttpError } from './plugins/auth.js'
import { authRoutes } from './routes/auth.js'
import { catalogoRoutes } from './routes/catalogo.js'
import { evaluacionRoutes } from './routes/evaluaciones.js'
import { reporteRoutes } from './routes/reportes.js'
import { adminRoutes } from './routes/admin.js'
import { evidenciaRoutes } from './routes/evidencias.js'

export async function buildServer() {
  const app = Fastify({ logger: true })

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof HttpError) {
      return reply.code(error.status).send({ error: error.message })
    }
    if (error instanceof ZodError) {
      return reply.code(400).send({ error: 'Datos inválidos', issues: error.issues })
    }
    app.log.error(error)
    return reply.code(500).send({ error: 'Error interno del servidor' })
  })

  await app.register(cookie)
  await app.register(session, {
    secret: config.sessionSecret,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      maxAge: 8 * 60 * 60 * 1000,
    },
  })
  await app.register(multipart, {
    limits: { fileSize: 5 * 1024 * 1024, files: 1, parts: 4 },
  })
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'ISO-Guía 29110 API',
        version: '1.0.0',
        description: 'API del sistema de biblioteca, verificación y tablero ISO/IEC 29110',
      },
    },
  })

  await app.register(authRoutes)
  await app.register(catalogoRoutes)
  await app.register(evaluacionRoutes)
  await app.register(reporteRoutes)
  await app.register(adminRoutes)
  await app.register(evidenciaRoutes)

  await app.register(fastifyStatic, {
    root: config.uploadsDir,
    prefix: '/api/evidencias/',
    decorateReply: false,
  })

  app.get('/api/health', async () => ({ status: 'ok' }))

  if (existsSync(config.webDist)) {
    await app.register(fastifyStatic, { root: config.webDist, wildcard: false })
    app.setNotFoundHandler((_request, reply) => reply.sendFile('index.html'))
  }

  return app
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const app = await buildServer()
  try {
    await app.listen({ port: config.port, host: '127.0.0.1' })
  } catch (error) {
    app.log.error(error)
    process.exit(1)
  }
}
