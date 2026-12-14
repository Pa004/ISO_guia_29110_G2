// Administración (M7), solo para el rol administrador. Los esquemas validan la forma de los datos;
// aquí se validan las reglas que dependen de otros registros (familia, apartado, códigos repetidos).
import type { FastifyInstance } from 'fastify'
import {
  apartadoActualizarSchema,
  apartadoAdminSchema,
  FAMILIA_PERFIL_BASICO,
  familiaAdminSchema,
  itemActualizarSchema,
  itemAdminSchema,
  normaAdminSchema,
  usuarioActualizarSchema,
  usuarioSchema,
  validarCodigoItem,
  validarCodigoNorma,
  validarRoles,
  type NormaAdminInput,
} from '@iso/shared'
import type { SQLInputValue } from 'node:sqlite'
import {
  actualizarApartado,
  actualizarItem,
  actualizarNorma,
  actualizarUsuario,
  codigoApartadoEnUso,
  codigoFamiliaEnUso,
  codigoItemEnUso,
  codigoNormaEnUso,
  correoEnUso,
  crearFamilia,
  crearUsuario,
  eliminarApartado,
  eliminarItem,
  eliminarNorma,
  eliminarUsuario,
  guardarApartado,
  guardarItem,
  guardarNorma,
  impactoNorma,
  listarUsuarios,
  obtenerApartado,
  obtenerFamilia,
  obtenerItem,
  obtenerNorma,
} from '../db/repository.js'
import { HttpError, requireRole, requireUser, setSessionUser } from '../plugins/auth.js'
import { hashPassword } from '../services/auth.js'

// Columnas de la norma en el orden que esperan guardarNorma y actualizarNorma.
const valoresNorma = (input: NormaAdminInput): SQLInputValue[] => [
  input.titulo,
  input.tituloResumido,
  input.edicion,
  input.anio,
  input.tipo,
  input.grupo,
  input.audiencia,
  input.proposito,
  input.introduccion,
  JSON.stringify(input.fuentes),
  JSON.stringify(input.contenidoPrincipal),
  JSON.stringify(input.perfilesRelacionados),
  JSON.stringify(input.normasVinculadas),
  input.enlaceOficial,
  input.acceso,
  input.orden,
]

// Reglas que dependen de otros registros; las de forma ya las aplican los esquemas.
function validarNormaEnFamilia(codigo: string, familiaId: number): void {
  const familia = obtenerFamilia(familiaId)
  if (!familia) throw new HttpError(400, 'La familia elegida no existe')
  const mensaje = validarCodigoNorma(codigo, familia.codigo)
  if (mensaje) throw new HttpError(400, mensaje)
}

function validarItemEnApartado(apartadoId: number, codigo: string, roles: string): void {
  const apartado = obtenerApartado(apartadoId)
  if (!apartado) throw new HttpError(400, 'El apartado elegido no existe')
  const mensaje =
    validarCodigoItem(codigo, apartado.codigo) ??
    validarRoles(roles, apartado.familiaCodigo === FAMILIA_PERFIL_BASICO)
  if (mensaje) throw new HttpError(400, mensaje)
}

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  const soloAdmin = { preHandler: requireRole('administrador') }

  app.get('/api/admin/usuarios', soloAdmin, async () => listarUsuarios())

  app.post('/api/admin/usuarios', soloAdmin, async (request, reply) => {
    const input = usuarioSchema.parse(request.body)
    if (correoEnUso(input.correo)) throw new HttpError(409, 'Ya existe un usuario con ese correo')
    const hashed = hashPassword(input.contrasena)
    const usuario = crearUsuario({
      nombre: input.nombre,
      correo: input.correo,
      rol: input.rol,
      ...hashed,
    })
    return reply.code(201).send(usuario)
  })

  app.put<{ Params: { id: string } }>('/api/admin/usuarios/:id', soloAdmin, async (request) => {
    const id = Number(request.params.id)
    const input = usuarioActualizarSchema.parse(request.body)
    const sesion = requireUser(request)
    // Evita que el administrador activo se quede sin acceso a la administración.
    if (sesion.id === id && input.rol !== 'administrador')
      throw new HttpError(409, 'No puedes quitarte el rol de administrador')
    if (correoEnUso(input.correo, id))
      throw new HttpError(409, 'Ya existe un usuario con ese correo')
    const actualizado = actualizarUsuario(id, {
      nombre: input.nombre,
      correo: input.correo,
      rol: input.rol,
      ...(input.contrasena ? hashPassword(input.contrasena) : {}),
    })
    if (!actualizado) throw new HttpError(404, 'Usuario no encontrado')
    if (sesion.id === id) setSessionUser(request, { ...sesion, nombre: input.nombre })
    return { id, nombre: input.nombre, correo: input.correo, rol: input.rol }
  })

  app.delete<{ Params: { id: string } }>('/api/admin/usuarios/:id', soloAdmin, async (request) => {
    const id = Number(request.params.id)
    if (requireUser(request).id === id)
      throw new HttpError(409, 'No puedes eliminar tu propio usuario activo')
    if (!eliminarUsuario(id)) throw new HttpError(404, 'Usuario no encontrado')
    return { ok: true }
  })

  app.post('/api/admin/familias', soloAdmin, async (request, reply) => {
    const input = familiaAdminSchema.parse(request.body)
    if (codigoFamiliaEnUso(input.codigo))
      throw new HttpError(409, `Ya existe una familia con el código ${input.codigo}`)
    return reply.code(201).send(crearFamilia(input))
  })

  app.post('/api/admin/normas', soloAdmin, async (request, reply) => {
    const input = normaAdminSchema.parse(request.body)
    validarNormaEnFamilia(input.codigo, input.familiaId)
    // Registrar con un código existente sobrescribiría su contenido: se pide editarla.
    if (codigoNormaEnUso(input.codigo))
      throw new HttpError(409, `Ya existe la norma ${input.codigo}; usa «Editar» para cambiarla`)
    const id = guardarNorma(input.codigo, input.familiaId, valoresNorma(input))
    return reply.code(201).send({ id })
  })

  app.put<{ Params: { id: string } }>('/api/admin/normas/:id', soloAdmin, async (request) => {
    const id = Number(request.params.id)
    const input = normaAdminSchema.parse(request.body)
    if (!obtenerNorma(id)) throw new HttpError(404, 'Norma no encontrada')
    validarNormaEnFamilia(input.codigo, input.familiaId)
    if (codigoNormaEnUso(input.codigo, id))
      throw new HttpError(409, `Ya existe otra norma con el código ${input.codigo}`)
    actualizarNorma(id, input.codigo, input.familiaId, valoresNorma(input))
    return { id }
  })

  app.get<{ Params: { id: string } }>(
    '/api/admin/normas/:id/impacto',
    soloAdmin,
    async (request) => {
      const impacto = impactoNorma(Number(request.params.id))
      if (!impacto) throw new HttpError(404, 'Norma no encontrada')
      return impacto
    },
  )

  app.delete<{ Params: { id: string }; Querystring: { confirmar?: string } }>(
    '/api/admin/normas/:id',
    soloAdmin,
    async (request) => {
      const id = Number(request.params.id)
      const impacto = impactoNorma(id)
      if (!impacto) throw new HttpError(404, 'Norma no encontrada')
      // El borrado arrastra evaluaciones por ON DELETE CASCADE: exige confirmación explícita.
      if (impacto.evaluaciones > 0 && request.query.confirmar !== 'true')
        throw new HttpError(
          409,
          `La norma tiene ${impacto.evaluaciones} evaluaciones asociadas; confirma el borrado`,
        )
      eliminarNorma(id)
      return { ok: true }
    },
  )

  app.post('/api/admin/apartados', soloAdmin, async (request, reply) => {
    const input = apartadoAdminSchema.parse(request.body)
    if (codigoApartadoEnUso(input.normaId, input.codigo))
      throw new HttpError(409, `La norma ya tiene un apartado ${input.codigo}`)
    const id = guardarApartado(input)
    return reply.code(201).send({ id })
  })

  app.put<{ Params: { id: string } }>('/api/admin/apartados/:id', soloAdmin, async (request) => {
    const id = Number(request.params.id)
    const input = apartadoActualizarSchema.parse(request.body)
    const apartado = obtenerApartado(id)
    if (!apartado) throw new HttpError(404, 'Apartado no encontrado')
    if (apartado.items > 0 && input.codigo !== apartado.codigo)
      throw new HttpError(
        409,
        `No puedes cambiar el código de ${apartado.codigo}: ya tiene ${apartado.items} ítems con ese prefijo`,
      )
    if (codigoApartadoEnUso(apartado.normaId, input.codigo, id))
      throw new HttpError(409, `La norma ya tiene un apartado ${input.codigo}`)
    actualizarApartado(id, input)
    return { id }
  })

  app.delete<{ Params: { id: string } }>('/api/admin/apartados/:id', soloAdmin, async (request) => {
    if (!eliminarApartado(Number(request.params.id)))
      throw new HttpError(404, 'Apartado no encontrado')
    return { ok: true }
  })

  app.post('/api/admin/items', soloAdmin, async (request, reply) => {
    const input = itemAdminSchema.parse(request.body)
    validarItemEnApartado(input.apartadoId, input.codigo, input.rolResponsable)
    if (codigoItemEnUso(input.apartadoId, input.codigo))
      throw new HttpError(409, `El apartado ya tiene un ítem ${input.codigo}`)
    const id = guardarItem(input)
    return reply.code(201).send({ id })
  })

  app.put<{ Params: { id: string } }>('/api/admin/items/:id', soloAdmin, async (request) => {
    const id = Number(request.params.id)
    const input = itemActualizarSchema.parse(request.body)
    const item = obtenerItem(id)
    if (!item) throw new HttpError(404, 'Ítem no encontrado')
    validarItemEnApartado(item.apartadoId, input.codigo, input.rolResponsable)
    if (codigoItemEnUso(item.apartadoId, input.codigo, id))
      throw new HttpError(409, `El apartado ya tiene un ítem ${input.codigo}`)
    actualizarItem(id, input)
    return { id }
  })

  app.delete<{ Params: { id: string } }>('/api/admin/items/:id', soloAdmin, async (request) => {
    if (!eliminarItem(Number(request.params.id))) throw new HttpError(404, 'Ítem no encontrado')
    return { ok: true }
  })
}
