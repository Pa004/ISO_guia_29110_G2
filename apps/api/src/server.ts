// Arma la aplicación Fastify: errores en JSON, sesión, rutas de la API, evidencias protegidas
// y la interfaz compilada. buildServer() también lo usan las pruebas con app.inject.
import { existsSync } from 'node:fs'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import multipart from '@fastify/multipart'
import session from '@fastify/session'
import fastifyStatic from '@fastify/static'
import swagger from '@fastify/swagger'
import { ZodError } from 'zod'
import { config } from './config.js'
import { HttpError, requireUser } from './plugins/auth.js'
import { authRoutes } from './routes/auth.js'
import { catalogoRoutes } from './routes/catalogo.js'
import { evaluacionRoutes } from './routes/evaluaciones.js'
import { reporteRoutes } from './routes/reportes.js'
import { adminRoutes } from './routes/admin.js'
import { evidenciaRoutes } from './routes/evidencias.js'
import { accionesRoutes } from './routes/acciones.js'

export async function buildServer() {
  const app = Fastify({ logger: true })

  // Todas las respuestas de error tienen la forma { error: mensaje } que muestra la interfaz.
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof HttpError) {
      return reply.code(error.status).send({ error: error.message })
    }
    if (error instanceof ZodError) {
      const mensajes = [...new Set(error.issues.map((issue) => issue.message))]
      return reply
        .code(400)
        .send({ error: mensajes.join(' · ') || 'Datos inválidos', issues: error.issues })
    }
    // Errores de la petición que detecta Fastify (cuerpo vacío, JSON mal formado…): no son 500.
    const estado = (error as { statusCode?: number }).statusCode
    if (estado && estado >= 400 && estado < 500)
      return reply.code(estado).send({ error: (error as Error).message })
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
  await app.register(accionesRoutes)

  // Los archivos de evidencia solo se descargan con sesión iniciada.
  await app.register(async (evidencias) => {
    evidencias.addHook('onRequest', async (request) => {
      requireUser(request)
    })
    await evidencias.register(fastifyStatic, {
      root: config.uploadsDir,
      prefix: '/api/evidencias/',
      decorateReply: false,
    })
  })

  app.get('/api/health', async () => ({ status: 'ok' }))

  if (existsSync(config.webDist)) {
    await app.register(fastifyStatic, { root: config.webDist, wildcard: false })
    // Cualquier ruta desconocida devuelve la interfaz: el enrutador de React decide qué mostrar.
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
