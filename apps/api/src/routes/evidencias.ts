// Carga de evidencias (RF-08), solo para administrador y evaluador. La descarga de los archivos
// exige sesión y se configura en server.ts.
import '@fastify/multipart'
import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import type { FastifyInstance } from 'fastify'
import { config } from '../config.js'
import { HttpError, requireRole } from '../plugins/auth.js'

// Lista blanca: la extensión y el tipo MIME deben coincidir, así se rechazan ejecutables renombrados.
const ALLOWED_TYPES = new Map<string, string>([
  ['.pdf', 'application/pdf'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['.txt', 'text/plain'],
])

export async function evidenciaRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    '/api/evidencias',
    { preHandler: requireRole('administrador', 'evaluador') },
    async (request, reply) => {
      const file = await request.file({ limits: { fileSize: 5 * 1024 * 1024 } })
      if (!file) throw new HttpError(400, 'Debe adjuntar un archivo')

      const extension = extname(file.filename).toLowerCase()
      if (ALLOWED_TYPES.get(extension) !== file.mimetype) {
        throw new HttpError(400, 'Tipo de archivo no permitido')
      }

      const buffer = await file.toBuffer()
      // Nombre aleatorio: evita colisiones y que se pueda adivinar la ruta de otra evidencia.
      const storedName = `${randomUUID()}${extension}`
      writeFileSync(join(config.uploadsDir, storedName), buffer)

      return reply.code(201).send({
        tipo: 'archivo',
        ruta: `data/evidencias/${storedName}`,
        descripcion: file.filename,
      })
    },
  )
}
