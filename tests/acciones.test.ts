import { rmSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import type { AccionCorrectiva, Brecha, Evaluacion, Respuesta, Trabajador } from '@iso/shared'

type InjectResult = Awaited<ReturnType<FastifyInstance['inject']>>

let app: FastifyInstance
let evaluacion: Evaluacion
let respuestas: Respuesta[]
let brechas: Brecha[]
let trabajadores: Trabajador[]
let consultor: string
let evaluador: string
let administrador: string

const cookieOf = (response: InjectResult): string => {
  const header = response.headers['set-cookie']
  const value = Array.isArray(header) ? header[0] : header
  if (!value) throw new Error('La respuesta no devolvió cookie de sesión')
  return value.split(';')[0] as string
}

const login = async (correo: string, contrasena: string): Promise<string> => {
  const response = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { correo, contrasena },
  })
  expect(response.statusCode).toBe(200)
  return cookieOf(response)
}

const post = (url: string, cookie: string, payload: object) =>
  app.inject({
    method: 'POST',
    url,
    headers: { cookie },
    payload,
  })

beforeAll(async () => {
  for (const archivo of ['data/test.db', 'data/test.db-wal', 'data/test.db-shm'])
    rmSync(archivo, { force: true })
  process.env.DB_PATH = 'data/test.db'
  process.env.SESSION_SECRET = 'clave-de-prueba-con-al-menos-32-caracteres'
  await import('../apps/api/src/seed.js')
  const { buildServer } = await import('../apps/api/src/server.js')
  app = await buildServer()

  administrador = await login('admin@isoguia.local', 'Admin1234')
  consultor = await login('consultor@isoguia.local', 'Consultor1234')
  evaluador = await login('evaluador@isoguia.local', 'Evaluador1234')

  const respuestaEvaluaciones = await app.inject({
    method: 'GET',
    url: '/api/evaluaciones',
    headers: { cookie: evaluador },
  })
  const evaluaciones = respuestaEvaluaciones.json<Evaluacion[]>()
  expect(evaluaciones.length).toBeGreaterThan(0)
  evaluacion = evaluaciones[0] as Evaluacion

  const detalle = await app.inject({
    method: 'GET',
    url: `/api/evaluaciones/${evaluacion.id}`,
    headers: { cookie: consultor },
  })
  const cuerpo = detalle.json<{ respuestas: Respuesta[]; brechas: Brecha[] }>()
  respuestas = cuerpo.respuestas
  brechas = cuerpo.brechas

  const listaTrabajadores = await app.inject({
    method: 'GET',
    url: `/api/organizaciones/${evaluacion.organizacionId}/trabajadores`,
    headers: { cookie: consultor },
  })
  trabajadores = listaTrabajadores.json<Trabajador[]>()
}, 60000)

describe('Acciones correctivas', () => {
  it('carga trabajadores de la organización en el seed', () => {
    expect(trabajadores.length).toBeGreaterThanOrEqual(2)
    const puestos = trabajadores.map((trabajador) => trabajador.puesto)
    expect(puestos).toContain('Ingeniero de sistemas')
    expect(puestos).toContain('Ingeniera de software')
  })

  it('exige sesión para leer acciones y trabajadores', async () => {
    expect(
      (await app.inject({ method: 'GET', url: '/api/evaluaciones/1/acciones' })).statusCode,
    ).toBe(401)
    expect(
      (await app.inject({ method: 'GET', url: '/api/organizaciones/1/trabajadores' })).statusCode,
    ).toBe(401)
  })

  it('solo el consultor puede asignar, y solo sobre ítems en brecha', async () => {
    const noCumple = brechas.find((brecha) => brecha.valor === 'NC')
    const parcial = brechas.find((brecha) => brecha.valor === 'P')
    expect(noCumple).toBeDefined()
    expect(parcial).toBeDefined()
    const respuestaNoCumple = respuestas.find((respuesta) => respuesta.itemId === noCumple?.itemId)
    const respuestaParcial = respuestas.find((respuesta) => respuesta.itemId === parcial?.itemId)
    expect(respuestaNoCumple).toBeDefined()
    expect(respuestaParcial).toBeDefined()

    const cuerpo = {
      respuestaId: respuestaNoCumple?.id,
      trabajadorId: trabajadores[0]?.id,
      fechaLimite: '2026-12-31',
      comentario: 'Implementar el procedimiento falta en el ítem.',
    }
    expect(
      (await post(`/api/evaluaciones/${evaluacion.id}/acciones`, evaluador, cuerpo)).statusCode,
    ).toBe(403)

    const asignada = await post(`/api/evaluaciones/${evaluacion.id}/acciones`, consultor, cuerpo)
    expect(asignada.statusCode).toBe(201)
    expect(asignada.json<AccionCorrectiva>().estado).toBe('pendiente')

    const repetida = await post(`/api/evaluaciones/${evaluacion.id}/acciones`, consultor, cuerpo)
    expect(repetida.statusCode).toBe(409)

    const conforme = respuestas.find((respuesta) => respuesta.valor === 'C')
    const invalida = await post(`/api/evaluaciones/${evaluacion.id}/acciones`, consultor, {
      ...cuerpo,
      respuestaId: conforme?.id,
    })
    expect(invalida.statusCode).toBe(400)

    const parcialAsignada = await post(`/api/evaluaciones/${evaluacion.id}/acciones`, consultor, {
      ...cuerpo,
      respuestaId: respuestaParcial?.id,
      comentario: 'Cerrar los ajustes pendientes de este ítem.',
    })
    expect(parcialAsignada.statusCode).toBe(201)
  })

  it('rechaza asignar a un trabajador de otra organización', async () => {
    const { crearOrganizacion, crearTrabajador, listarOrganizaciones } =
      await import('../apps/api/src/db/repository.js')
    if (!listarOrganizaciones().some((organizacion) => organizacion.nombre === 'OtraOrg')) {
      const otra = crearOrganizacion({
        nombre: 'OtraOrg',
        numeroPersonas: 2,
        perfilObjetivo: 'Básico',
      })
      crearTrabajador({ organizacionId: otra.id, nombre: 'Ajena', puesto: 'Analista' })
    }
    const ajena = listarOrganizaciones().find((organizacion) => organizacion.nombre === 'OtraOrg')
    const { listarTrabajadores } = await import('../apps/api/src/db/repository.js')
    const extrana = listarTrabajadores(ajena?.id ?? 0)[0]
    const parcial = brechas.find((brecha) => brecha.valor === 'P')
    const respuesta = respuestas.find((respuesta) => respuesta.itemId === parcial?.itemId)
    const response = await post(`/api/evaluaciones/${evaluacion.id}/acciones`, consultor, {
      respuestaId: respuesta?.id,
      trabajadorId: extrana?.id,
      fechaLimite: '2026-12-31',
      comentario: 'Este trabajador es de otra organización.',
    })
    expect(response.statusCode).toBe(400)
  })

  it('registra seguimiento, atendida y la solicitud de reevaluación', async () => {
    const lista = await app.inject({
      method: 'GET',
      url: `/api/evaluaciones/${evaluacion.id}/acciones`,
      headers: { cookie: consultor },
    })
    const acciones = lista.json<AccionCorrectiva[]>()
    const accion = acciones.find((item) =>
      item.comentario.startsWith('Implementar'),
    ) as AccionCorrectiva
    expect(accion.eventos.map((evento) => evento.tipo)).toContain('creada')

    const seguimiento = await post(`/api/acciones/${accion.id}/seguimiento`, evaluador, {
      comentario: 'Intento de seguimiento del evaluador',
    })
    expect(seguimiento.statusCode).toBe(403)

    const atendida = await post(`/api/acciones/${accion.id}/seguimiento`, consultor, {
      comentario: 'El procedimiento ya está documentado.',
      atendida: true,
    })
    expect(atendida.statusCode).toBe(200)
    expect(atendida.json<AccionCorrectiva>().estado).toBe('atendida')

    const antes = await post(`/api/acciones/${accion.id}/solicitar`, consultor, { comentario: '' })
    expect(antes.statusCode).toBe(200)
    const despues = await post(`/api/acciones/${accion.id}/solicitar`, consultor, {
      comentario: '',
    })
    expect(despues.statusCode).toBe(409)

    const actual = await app.inject({
      method: 'GET',
      url: `/api/evaluaciones/${evaluacion.id}/acciones`,
      headers: { cookie: evaluador },
    })
    const conEventos = actual.json<AccionCorrectiva[]>().find((item) => item.id === accion.id)
    expect(conEventos?.estado).toBe('solicitada')
    expect(conEventos?.eventos.map((evento) => evento.tipo)).toEqual(
      expect.arrayContaining(['creada', 'comentario', 'atendida', 'solicitada']),
    )
  })

  it('el evaluador reevalúa, recalcula y deja rastro en el historial', async () => {
    const lista = await app.inject({
      method: 'GET',
      url: `/api/evaluaciones/${evaluacion.id}/acciones`,
      headers: { cookie: evaluador },
    })
    const acciones = lista.json<AccionCorrectiva[]>()
    const accion = acciones.find((item) => item.estado === 'solicitada') as AccionCorrectiva

    const prohibida = await post(`/api/acciones/${accion.id}/reevaluar`, consultor, {
      valor: 'C',
      comentario: '',
    })
    expect(prohibida.statusCode).toBe(403)

    const historialPrevio = await app.inject({
      method: 'GET',
      url: `/api/evaluaciones/${evaluacion.id}`,
      headers: { cookie: evaluador },
    })
    const antes = historialPrevio.json<{ evaluacion: Evaluacion; historial: unknown[] }>()

    const reevaluada = await post(`/api/acciones/${accion.id}/reevaluar`, evaluador, {
      valor: 'C',
      comentario: 'Verificada la evidencia del procedimiento.',
    })
    expect(reevaluada.statusCode).toBe(200)
    const resultado = reevaluada.json<{
      accion: AccionCorrectiva
      resumen: { porcentaje: number }
    }>()
    expect(resultado.accion.estado).toBe('reevaluada')
    expect(resultado.accion.valorActual).toBe('C')
    expect(resultado.accion.eventos.at(-1)).toMatchObject({
      tipo: 'reevaluada',
      valorAnterior: 'NC',
      valorNuevo: 'C',
      actor: 'Xavier Altamirano',
    })

    const despues = await app.inject({
      method: 'GET',
      url: `/api/evaluaciones/${evaluacion.id}`,
      headers: { cookie: evaluador },
    })
    const cuerpo = despues.json<{
      evaluacion: Evaluacion
      historial: unknown[]
      respuestas: Respuesta[]
    }>()
    expect(cuerpo.historial).toHaveLength(antes.historial.length + 1)
    expect(cuerpo.evaluacion.porcentaje).toBeGreaterThan(antes.evaluacion.porcentaje)
    expect(cuerpo.respuestas.find((respuesta) => respuesta.id === accion.respuestaId)?.valor).toBe(
      'C',
    )
  })

  it('reabre la acción si el evaluador conserva una calificación baja', async () => {
    const lista = await app.inject({
      method: 'GET',
      url: `/api/evaluaciones/${evaluacion.id}/acciones`,
      headers: { cookie: consultor },
    })
    const accion = lista
      .json<AccionCorrectiva[]>()
      .find((item) => item.comentario.startsWith('Cerrar'))
    expect(accion).toBeDefined()
    const id = (accion as AccionCorrectiva).id

    expect(
      (await post(`/api/acciones/${id}/seguimiento`, consultor, { atendida: true })).statusCode,
    ).toBe(200)
    expect((await post(`/api/acciones/${id}/solicitar`, consultor, {})).statusCode).toBe(200)
    const respuesta = await post(`/api/acciones/${id}/reevaluar`, evaluador, {
      valor: 'NC',
      comentario: 'Sigue sin evidencia suficiente.',
    })
    expect(respuesta.statusCode).toBe(200)
    const actualizada = respuesta.json<{ accion: AccionCorrectiva }>().accion
    expect(actualizada.estado).toBe('pendiente')
    expect(actualizada.eventos.at(-1)).toMatchObject({ tipo: 'reabierta', valorNuevo: 'NC' })
  })

  it('conserva el historial completo de la acción reevaluada', async () => {
    const lista = await app.inject({
      method: 'GET',
      url: `/api/evaluaciones/${evaluacion.id}/acciones`,
      headers: { cookie: administrador },
    })
    const acciones = lista.json<AccionCorrectiva[]>()
    const accion = acciones.find((item) => item.estado === 'reevaluada') as AccionCorrectiva
    expect(accion.eventos.map((evento) => evento.tipo)).toEqual([
      'creada',
      'comentario',
      'atendida',
      'solicitada',
      'reevaluada',
    ])
    expect(accion.eventos[0]?.actor).toBe('Steven Egas')
  })
})
