// Contenido público de la biblioteca (M1, M2): familias, normas con sus apartados e ítems, y búsqueda.
import type { FastifyInstance } from 'fastify'
import { buscarNormas, listarFamilias, listarNormas, obtenerNorma } from '../db/repository.js'
import { HttpError } from '../plugins/auth.js'

export async function catalogoRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/catalogo', async () => ({
    familias: listarFamilias(),
    normas: listarNormas(),
  }))

  app.get<{ Params: { id: string } }>('/api/normas/:id', async (request) => {
    const norma = obtenerNorma(Number(request.params.id))
    if (!norma) throw new HttpError(404, 'Norma no encontrada')
    return norma
  })

  // Búsqueda por palabra clave; con menos de dos letras no se filtra.
  app.get<{ Querystring: { q?: string } }>('/api/buscar', async (request) => {
    const termino = (request.query.q ?? '').trim()
    if (termino.length < 2) return []
    return buscarNormas(termino)
  })
}
