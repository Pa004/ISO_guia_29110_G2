import { rmSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'

type InjectResult = Awaited<ReturnType<FastifyInstance['inject']>>

let app: FastifyInstance

const cookieOf = (response: InjectResult): string => {
  const header = response.headers['set-cookie']
  const value = Array.isArray(header) ? header[0] : header
  if (!value) throw new Error('La respuesta no devolvió cookie de sesión')
  return value.split(';')[0] as string
}

beforeAll(async () => {
  rmSync('data/test.db', { force: true })
  rmSync('data/test.db-wal', { force: true })
  rmSync('data/test.db-shm', { force: true })
  process.env.DB_PATH = 'data/test.db'
  process.env.SESSION_SECRET = 'clave-de-prueba-con-al-menos-32-caracteres'
  await import('../apps/api/src/seed.js')
  const { buildServer } = await import('../apps/api/src/server.js')
  app = await buildServer()
})

describe('API del sistema ISO-Guía 29110', () => {
  it('responde el health check y publica el catálogo de 14 normas', async () => {
    const health = await app.inject({ method: 'GET', url: '/api/health' })
    expect(health.statusCode).toBe(200)

    const catalogo = await app.inject({ method: 'GET', url: '/api/catalogo' })
    expect(catalogo.statusCode).toBe(200)
    const body = catalogo.json<{ normas: unknown[] }>()
    expect(body.normas).toHaveLength(14)
  })

  it('rechaza escrituras sin sesión', async () => {
    const payload = { nombre: 'Sin sesión', numeroPersonas: 3, perfilObjetivo: 'Básico' }
    const response = await app.inject({
      method: 'POST',
      url: '/api/organizaciones',
      payload,
    })
    expect(response.statusCode).toBe(401)
    const edicion = await app.inject({ method: 'PUT', url: '/api/organizaciones/1', payload })
    expect(edicion.statusCode).toBe(401)
  })

  it('permite editar una organización y responder su evaluación con el cálculo correcto', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { correo: 'evaluador@isoguia.local', contrasena: 'Evaluador1234' },
    })
    expect(login.statusCode).toBe(200)
    const cookie = cookieOf(login)

    const org = await app.inject({
      method: 'POST',
      url: '/api/organizaciones',
      headers: { cookie },
      payload: { nombre: 'VSE Prueba', numeroPersonas: 5, perfilObjetivo: 'Básico' },
    })
    expect(org.statusCode).toBe(201)
    const organizacionId = org.json<{ id: number }>().id

    const normas = (await app.inject({ method: 'GET', url: '/api/catalogo' })).json<{
      normas: Array<{
        id: number
        codigo: string
        apartados: Array<{ items: Array<{ id: number }> }>
      }>
    }>()
    const basico = normas.normas.find((norma) => norma.codigo === '29110-5-1-2')
    expect(basico).toBeDefined()
    if (!basico) throw new Error('No se encontró la guía del Perfil Básico')

    const creada = await app.inject({
      method: 'POST',
      url: '/api/evaluaciones',
      headers: { cookie },
      payload: {
        organizacionId,
        normaId: basico.id,
        evaluador: 'Evaluador de prueba',
      },
    })
    expect(creada.statusCode).toBe(201)
    const evaluacionId = creada.json<{ id: number }>().id

    const cambios = {
      nombre: 'VSE Prueba Editada',
      numeroPersonas: 7,
      perfilObjetivo: 'Intermedio',
    }
    const editada = await app.inject({
      method: 'PUT',
      url: `/api/organizaciones/${organizacionId}`,
      headers: { cookie },
      payload: cambios,
    })
    const organizacionEditada = { id: organizacionId, ...cambios }
    expect(editada.statusCode).toBe(200)
    expect(editada.json()).toEqual(organizacionEditada)

    const organizaciones = await app.inject({ method: 'GET', url: '/api/organizaciones' })
    expect(organizaciones.json()).toContainEqual(organizacionEditada)

    const itemIds = basico.apartados.flatMap((apartado) => apartado.items.map((item) => item.id))
    const evidenciaBase = {
      tipo: 'enlace',
      ruta: 'https://example.org/evidencia',
      descripcion: 'Evidencia base',
    }
    const evidenciaRetirada = {
      tipo: 'enlace',
      ruta: 'https://example.org/temporal',
      descripcion: 'Evidencia temporal',
    }
    const evidenciaAdicional = {
      tipo: 'enlace',
      ruta: 'https://example.org/adicional',
      descripcion: 'Evidencia adicional',
    }
    const respuestas = itemIds.map((itemId, indice) => ({
      itemId,
      valor: indice % 4 === 0 ? 'NA' : indice % 4 === 1 ? 'C' : indice % 4 === 2 ? 'P' : 'NC',
      observacion: '',
      responsable: 'GP',
      evidencias: indice === 0 ? [evidenciaBase, evidenciaRetirada] : [evidenciaBase],
    }))
    const guardadas = await app.inject({
      method: 'PUT',
      url: `/api/evaluaciones/${evaluacionId}/respuestas`,
      headers: { cookie },
      payload: { respuestas },
    })
    expect(guardadas.statusCode).toBe(200)
    const resumen = guardadas.json<{ porcentaje: number; estado: string }>()
    expect(resumen.porcentaje).toBeGreaterThan(0)
    expect(resumen.porcentaje).toBeLessThan(100)

    const detalle = await app.inject({
      method: 'GET',
      url: `/api/evaluaciones/${evaluacionId}`,
      headers: { cookie },
    })
    expect(detalle.statusCode).toBe(200)
    const evaluacion = detalle.json<{
      evaluacion: { organizacionId: number }
      respuestas: { id: number; itemId: number }[]
      evidencias: { id: number; respuestaId: number; descripcion: string }[]
    }>()
    expect(evaluacion.evaluacion.organizacionId).toBe(organizacionId)
    expect(evaluacion.respuestas).toHaveLength(itemIds.length)

    const respuestaId = evaluacion.respuestas.find(({ itemId }) => itemId === itemIds[0])?.id
    const iniciales = evaluacion.evidencias.filter(
      (evidencia) => evidencia.respuestaId === respuestaId,
    )
    expect(iniciales.map(({ descripcion }) => descripcion)).toEqual([
      'Evidencia base',
      'Evidencia temporal',
    ])
    const evidenciaAjena = evaluacion.evidencias.find(
      (evidencia) => evidencia.respuestaId !== respuestaId,
    )
    if (!evidenciaAjena)
      throw new Error('Falta evidencia de otro ítem para comprobar el alcance de la eliminación')

    const guardarPrimera = (
      cambios: Partial<(typeof respuestas)[number]> & { evidenciasEliminadas?: number[] },
    ) =>
      app.inject({
        method: 'PUT',
        url: `/api/evaluaciones/${evaluacionId}/respuestas`,
        headers: { cookie },
        payload: { respuestas: [{ ...respuestas[0], evidencias: [], ...cambios }] },
      })
    expect(
      (await guardarPrimera({ observacion: 'Cambiada sin reenviar evidencias' })).statusCode,
    ).toBe(200)
    expect((await guardarPrimera({ evidencias: [evidenciaAdicional] })).statusCode).toBe(200)
    expect((await guardarPrimera({ evidencias: [evidenciaAdicional] })).statusCode).toBe(200)
    expect(
      (await guardarPrimera({ evidenciasEliminadas: [iniciales[1].id, evidenciaAjena.id] }))
        .statusCode,
    ).toBe(200)

    const actualizado = await app.inject({
      method: 'GET',
      url: `/api/evaluaciones/${evaluacionId}`,
    })
    const evidencias = actualizado.json<{ evidencias: typeof evaluacion.evidencias }>().evidencias
    const restantes = evidencias.filter((evidencia) => evidencia.respuestaId === respuestaId)
    expect(restantes.map(({ descripcion }) => descripcion)).toEqual([
      'Evidencia base',
      'Evidencia adicional',
    ])
    expect(restantes[0]).toEqual(iniciales[0])
    expect(evidencias).toContainEqual(evidenciaAjena)

    const datos = await app.inject({
      method: 'GET',
      url: `/api/reportes/${evaluacionId}/datos`,
      headers: { cookie },
    })
    expect(datos.statusCode).toBe(200)
    const reporte = datos.json<{ items: { evidencia: string }[] }>()
    expect(reporte.items[0].evidencia).toContain('Evidencia base')
    expect(reporte.items[0].evidencia).toContain('Evidencia adicional')

    const pdf = await app.inject({
      method: 'GET',
      url: `/api/reportes/${evaluacionId}/pdf`,
      headers: { cookie },
    })
    expect(pdf.statusCode).toBe(200)
    expect(pdf.rawPayload.subarray(0, 4).toString()).toBe('%PDF')

    const xlsx = await app.inject({
      method: 'GET',
      url: `/api/reportes/${evaluacionId}/xlsx`,
      headers: { cookie },
    })
    expect(xlsx.statusCode).toBe(200)
    expect(xlsx.rawPayload.length).toBeGreaterThan(1000)
  })

  it('limita el rol consultor a operaciones de lectura', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { correo: 'consultor@isoguia.local', contrasena: 'Consultor1234' },
    })
    const cookie = cookieOf(login)
    const payload = { nombre: 'No permitido', numeroPersonas: 2, perfilObjetivo: 'Básico' }
    const response = await app.inject({
      method: 'POST',
      url: '/api/organizaciones',
      headers: { cookie },
      payload,
    })
    expect(response.statusCode).toBe(403)
    const edicion = await app.inject({
      method: 'PUT',
      url: '/api/organizaciones/1',
      headers: { cookie },
      payload,
    })
    expect(edicion.statusCode).toBe(403)
  })

  it('reserva la administración de usuarios para el rol administrador', async () => {
    const consultor = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { correo: 'consultor@isoguia.local', contrasena: 'Consultor1234' },
    })
    const denegado = await app.inject({
      method: 'GET',
      url: '/api/admin/usuarios',
      headers: { cookie: cookieOf(consultor) },
    })
    expect(denegado.statusCode).toBe(403)

    const admin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { correo: 'admin@isoguia.local', contrasena: 'Admin1234' },
    })
    const adminCookie = cookieOf(admin)
    const adminId = admin.json<{ id: number }>().id
    const permitido = await app.inject({
      method: 'GET',
      url: '/api/admin/usuarios',
      headers: { cookie: adminCookie },
    })
    expect(permitido.statusCode).toBe(200)
    expect(permitido.json<unknown[]>()).toHaveLength(3)

    const autoborrado = await app.inject({
      method: 'DELETE',
      url: `/api/admin/usuarios/${adminId}`,
      headers: { cookie: adminCookie },
    })
    expect(autoborrado.statusCode).toBe(409)
  })

  it('permite registrar una familia nueva y una norma sin cambiar el código', async () => {
    const admin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { correo: 'admin@isoguia.local', contrasena: 'Admin1234' },
    })
    const cookie = cookieOf(admin)

    const familia = await app.inject({
      method: 'POST',
      url: '/api/admin/familias',
      headers: { cookie },
      payload: {
        codigo: 'ISO 9001',
        nombre: 'ISO 9001',
        descripcion: 'Sistemas de gestión de la calidad registrados desde administración.',
      },
    })
    expect(familia.statusCode).toBe(201)
    const familiaId = familia.json<{ id: number }>().id

    const norma = await app.inject({
      method: 'POST',
      url: '/api/admin/normas',
      headers: { cookie },
      payload: {
        familiaId,
        codigo: '9001-1',
        titulo: 'Sistemas de gestión de la calidad',
        tituloResumido: 'Calidad',
        edicion: '2015',
        anio: 2015,
        tipo: 'Norma',
        grupo: 'perfiles',
        audiencia: 'Organizaciones',
        proposito: 'Registro de prueba de extensibilidad.',
        introduccion:
          'Norma registrada desde la interfaz de administración para probar extensibilidad.',
        fuentes: ['ISO/IEC (Registro interno).'],
        contenidoPrincipal: ['Contenido por registrar.'],
        perfilesRelacionados: [],
        normasVinculadas: [],
        enlaceOficial: 'https://www.iso.org/',
        acceso: 'pago',
        orden: 99,
      },
    })
    expect(norma.statusCode).toBe(201)

    const catalogo = (await app.inject({ method: 'GET', url: '/api/catalogo' })).json<{
      normas: Array<{ codigo: string; familiaId: number }>
    }>()
    expect(catalogo.normas.find((item) => item.codigo === '9001-1')?.familiaId).toBe(familiaId)
  })

  it('acepta archivos de evidencia y rechaza extensiones no permitidas', async () => {
    const admin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { correo: 'admin@isoguia.local', contrasena: 'Admin1234' },
    })
    const boundary = '----iso29110test'

    const valida = await app.inject({
      method: 'POST',
      url: '/api/evidencias',
      headers: {
        cookie: cookieOf(admin),
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload: `--${boundary}\r\nContent-Disposition: form-data; name="archivo"; filename="evidencia.pdf"\r\nContent-Type: application/pdf\r\n\r\n%PDF-1.4 prueba\r\n--${boundary}--\r\n`,
    })
    expect(valida.statusCode).toBe(201)
    expect(valida.json<{ ruta: string }>().ruta).toMatch(/^data\/evidencias\/.+\.pdf$/)

    const invalida = await app.inject({
      method: 'POST',
      url: '/api/evidencias',
      headers: {
        cookie: cookieOf(admin),
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload: `--${boundary}\r\nContent-Disposition: form-data; name="archivo"; filename="malware.exe"\r\nContent-Type: application/octet-stream\r\n\r\nMZ\r\n--${boundary}--\r\n`,
    })
    expect(invalida.statusCode).toBe(400)
  })

  it('exige confirmación para borrar una norma con evaluaciones asociadas', async () => {
    const admin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { correo: 'admin@isoguia.local', contrasena: 'Admin1234' },
    })
    const cookie = cookieOf(admin)

    const norma = await app.inject({
      method: 'POST',
      url: '/api/admin/normas',
      headers: { cookie },
      payload: {
        familiaId: 1,
        codigo: 'BORRADO-1',
        titulo: 'Norma para probar el borrado',
        tituloResumido: 'Borrado',
        edicion: '2026',
        anio: 2026,
        tipo: 'Guía',
        grupo: 'guias',
        audiencia: 'VSE',
        proposito: 'Registro de prueba del borrado confirmado.',
        introduccion: 'Norma registrada para comprobar que el borrado pide confirmación.',
        fuentes: ['ISO/IEC (Registro interno).'],
        contenidoPrincipal: ['Contenido por registrar.'],
        perfilesRelacionados: [],
        normasVinculadas: [],
        enlaceOficial: 'https://www.iso.org/',
        acceso: 'pago',
        orden: 98,
      },
    })
    const normaId = norma.json<{ id: number }>().id
    const evaluacion = await app.inject({
      method: 'POST',
      url: '/api/evaluaciones',
      headers: { cookie },
      payload: { organizacionId: 1, normaId, evaluador: 'Evaluador de prueba' },
    })
    expect(evaluacion.statusCode).toBe(201)

    const impacto = await app.inject({
      method: 'GET',
      url: `/api/admin/normas/${normaId}/impacto`,
      headers: { cookie },
    })
    expect(impacto.json<{ evaluaciones: number }>().evaluaciones).toBe(1)

    const sinConfirmar = await app.inject({
      method: 'DELETE',
      url: `/api/admin/normas/${normaId}`,
      headers: { cookie },
    })
    expect(sinConfirmar.statusCode).toBe(409)

    const confirmado = await app.inject({
      method: 'DELETE',
      url: `/api/admin/normas/${normaId}?confirmar=true`,
      headers: { cookie },
    })
    expect(confirmado.statusCode).toBe(200)
    const despues = await app.inject({
      method: 'GET',
      url: `/api/admin/normas/${normaId}/impacto`,
      headers: { cookie },
    })
    expect(despues.statusCode).toBe(404)
  })
})
