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

  it('exige sesión para leer datos de organizaciones y evaluaciones', async () => {
    for (const url of [
      '/api/organizaciones',
      '/api/evaluaciones',
      '/api/evaluaciones/1',
      '/api/tablero?organizacionId=1',
      '/api/reportes/1/datos',
    ]) {
      const respuesta = await app.inject({ method: 'GET', url })
      expect(respuesta.statusCode, url).toBe(401)
    }
    // La biblioteca es información pública de las normas.
    expect((await app.inject({ method: 'GET', url: '/api/catalogo' })).statusCode).toBe(200)

    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { correo: 'evaluador@isoguia.local', contrasena: 'Evaluador1234' },
    })
    const cookie = cookieOf(login)
    const finalizar = await app.inject({
      method: 'POST',
      url: '/api/evaluaciones/999999/finalizar',
      headers: { cookie },
    })
    expect(finalizar.statusCode).toBe(404)
    const guardar = await app.inject({
      method: 'PUT',
      url: '/api/evaluaciones/999999/respuestas',
      headers: { cookie },
      payload: { respuestas: [] },
    })
    expect(guardar.statusCode).toBe(404)
    const reporte = await app.inject({
      method: 'GET',
      url: '/api/reportes/999999/pdf',
      headers: { cookie },
    })
    expect(reporte.statusCode).toBe(404)
  })

  it('cierra la sesión y responde 400, no 500, a un JSON vacío', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { correo: 'evaluador@isoguia.local', contrasena: 'Evaluador1234' },
    })
    const cookie = cookieOf(login)
    const vacio = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { cookie, 'content-type': 'application/json' },
    })
    expect(vacio.statusCode).toBe(400)

    const salida = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { cookie },
    })
    expect(salida.statusCode).toBe(200)
    const yo = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: salida.headers['set-cookie'] ? cookieOf(salida) : cookie },
    })
    expect(yo.statusCode).toBe(401)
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

    const organizaciones = await app.inject({
      method: 'GET',
      url: '/api/organizaciones',
      headers: { cookie },
    })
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
      headers: { cookie },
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
          'Norma registrada desde la interfaz de administración para comprobar que la familia nueva admite normas sin cambiar el código.',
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

    // El archivo subido solo se descarga con sesión iniciada.
    const archivo = valida.json<{ ruta: string }>().ruta.split('/').pop()
    const anonima = await app.inject({ method: 'GET', url: `/api/evidencias/${archivo}` })
    expect(anonima.statusCode).toBe(401)
    const conSesion = await app.inject({
      method: 'GET',
      url: `/api/evidencias/${archivo}`,
      headers: { cookie: cookieOf(admin) },
    })
    expect(conSesion.statusCode).toBe(200)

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
        codigo: '29110-9-1',
        titulo: 'Norma para probar el borrado',
        tituloResumido: 'Borrado',
        edicion: '2026',
        anio: 2026,
        tipo: 'Guía',
        grupo: 'guias',
        audiencia: 'VSE',
        proposito: 'Registro de prueba del borrado confirmado.',
        introduccion:
          'Norma registrada para comprobar que el borrado de una norma con evaluaciones asociadas pide confirmación.',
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

  it('edita usuarios, normas, apartados e ítems y rechaza códigos o correos repetidos', async () => {
    const admin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { correo: 'admin@isoguia.local', contrasena: 'Admin1234' },
    })
    const cookie = cookieOf(admin)
    const enviar = (method: 'POST' | 'PUT', url: string, payload: object) =>
      app.inject({ method, url, headers: { cookie }, payload })
    const adminId = admin.json<{ id: number }>().id

    // Usuarios: no se quita su propio rol ni se repite un correo.
    const propio = await enviar('PUT', `/api/admin/usuarios/${adminId}`, {
      nombre: 'Alisson Ayo',
      correo: 'admin@isoguia.local',
      rol: 'consultor',
    })
    expect(propio.statusCode).toBe(409)
    const repetido = await enviar('POST', '/api/admin/usuarios', {
      nombre: 'Otro Usuario',
      correo: 'evaluador@isoguia.local',
      contrasena: 'Contrasena123',
      rol: 'consultor',
    })
    expect(repetido.statusCode).toBe(409)
    const nuevo = await enviar('POST', '/api/admin/usuarios', {
      nombre: 'Lectora Prueba',
      correo: 'lectora@isoguia.local',
      contrasena: 'Contrasena123',
      rol: 'consultor',
    })
    const usuarioId = nuevo.json<{ id: number }>().id
    const editado = await enviar('PUT', `/api/admin/usuarios/${usuarioId}`, {
      nombre: 'Lectora Editada',
      correo: 'lectora@isoguia.local',
      rol: 'evaluador',
      contrasena: 'ClaveNueva456',
    })
    expect(editado.statusCode).toBe(200)
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { correo: 'lectora@isoguia.local', contrasena: 'ClaveNueva456' },
    })
    expect(login.json<{ rol: string }>().rol).toBe('evaluador')

    // Normas: registrar un código existente ya no sobrescribe; se edita por id.
    const norma = {
      familiaId: 1,
      codigo: '29110-9-2',
      titulo: 'Norma para probar la edición',
      tituloResumido: 'Edición',
      edicion: '2026',
      anio: 2026,
      tipo: 'Guía',
      grupo: 'guias',
      audiencia: 'VSE',
      proposito: 'Comprobar la edición desde administración.',
      introduccion:
        'Norma registrada para comprobar que la edición desde administración actualiza la norma por su identificador.',
      fuentes: ['ISO/IEC (Registro interno).'],
      contenidoPrincipal: ['Contenido por registrar.'],
      enlaceOficial: 'https://www.iso.org/',
      acceso: 'pago',
      orden: 97,
    }
    const sobrescribir = await enviar('POST', '/api/admin/normas', {
      ...norma,
      codigo: '29110-5-1-2',
    })
    expect(sobrescribir.statusCode).toBe(409)
    const creada = await enviar('POST', '/api/admin/normas', norma)
    const normaId = creada.json<{ id: number }>().id
    expect(
      (await enviar('PUT', `/api/admin/normas/${normaId}`, { ...norma, titulo: 'Título editado' }))
        .statusCode,
    ).toBe(200)
    expect(
      (await enviar('PUT', `/api/admin/normas/${normaId}`, { ...norma, codigo: '29110-1-1' }))
        .statusCode,
    ).toBe(409)
    const ficha = await app.inject({ method: 'GET', url: `/api/normas/${normaId}` })
    expect(ficha.json<{ titulo: string }>().titulo).toBe('Título editado')

    // Apartados e ítems.
    const apartado = await enviar('POST', '/api/admin/apartados', {
      normaId,
      codigo: 'PRU',
      nombre: 'Apartado inicial',
      orden: 1,
    })
    const apartadoId = apartado.json<{ id: number }>().id
    expect(
      (
        await enviar('POST', '/api/admin/apartados', {
          normaId,
          codigo: 'PRU',
          nombre: 'Duplicado',
          orden: 2,
        })
      ).statusCode,
    ).toBe(409)
    expect(
      (
        await enviar('PUT', `/api/admin/apartados/${apartadoId}`, {
          codigo: 'PRU',
          nombre: 'Apartado editado',
          orden: 1,
        })
      ).statusCode,
    ).toBe(200)
    const item = await enviar('POST', '/api/admin/items', {
      apartadoId,
      codigo: 'PRU.1',
      enunciado: 'Ítem inicial de prueba',
      productoEsperado: 'Documento',
      rolResponsable: 'GP',
      orden: 1,
    })
    const itemId = item.json<{ id: number }>().id
    expect(
      (
        await enviar('PUT', `/api/admin/items/${itemId}`, {
          codigo: 'PRU.1',
          enunciado: 'Ítem editado de prueba',
          productoEsperado: 'Documento aprobado',
          rolResponsable: 'GP, LT',
          orden: 1,
        })
      ).statusCode,
    ).toBe(200)
    const actualizada = (await app.inject({ method: 'GET', url: `/api/normas/${normaId}` })).json<{
      apartados: Array<{
        nombre: string
        items: Array<{ enunciado: string; rolResponsable: string }>
      }>
    }>()
    expect(actualizada.apartados[0]?.nombre).toBe('Apartado editado')
    expect(actualizada.apartados[0]?.items[0]?.rolResponsable).toBe('GP, LT')

    // El consultor no puede editar contenido.
    const consultor = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { correo: 'consultor@isoguia.local', contrasena: 'Consultor1234' },
    })
    const prohibido = await app.inject({
      method: 'PUT',
      url: `/api/admin/items/${itemId}`,
      headers: { cookie: cookieOf(consultor) },
      payload: {
        codigo: 'PRU.1',
        enunciado: 'Intento del consultor',
        productoEsperado: 'Nada',
        rolResponsable: 'GP',
        orden: 1,
      },
    })
    expect(prohibido.statusCode).toBe(403)
  })

  it('rechaza contenido mal escrito en administración con mensajes claros', async () => {
    const admin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { correo: 'admin@isoguia.local', contrasena: 'Admin1234' },
    })
    const cookie = cookieOf(admin)
    const enviar = (url: string, payload: object) =>
      app.inject({ method: 'POST', url, headers: { cookie }, payload })
    const error = (respuesta: InjectResult) => respuesta.json<{ error: string }>().error

    const organismo = await enviar('/api/admin/familias', {
      codigo: 'IDO 9001',
      nombre: 'Familia IDO 9001',
      descripcion: 'Familia escrita con un organismo inexistente.',
    })
    expect(organismo.statusCode).toBe(400)
    expect(error(organismo)).toContain('«IDO» no es un organismo reconocido')

    const minusculas = await enviar('/api/admin/familias', {
      codigo: 'iso/iec  25010',
      nombre: 'Familia ISO/IEC 25010',
      descripcion: 'Modelos de calidad del producto de software.',
    })
    expect(minusculas.statusCode).toBe(201)
    expect(minusculas.json<{ codigo: string }>().codigo).toBe('ISO/IEC 25010')

    const norma = {
      familiaId: 1,
      codigo: '29110-9-3',
      titulo: 'Norma para probar las validaciones',
      tituloResumido: 'Validaciones',
      edicion: '2024',
      anio: 2024,
      tipo: 'Guía',
      grupo: 'guias',
      audiencia: 'VSE',
      proposito: 'Comprobar que los datos mal escritos se rechazan.',
      introduccion:
        'Norma registrada para comprobar que el módulo de administración rechaza datos mal escritos antes de guardarlos.',
      fuentes: ['ISO/IEC (2024). Registro interno de pruebas.'],
      contenidoPrincipal: ['Contenido por registrar.'],
      enlaceOficial: 'https://www.iso.org/standard/85337.html',
      acceso: 'pago',
      orden: 96,
    }
    const otraFamilia = await enviar('/api/admin/normas', { ...norma, codigo: '9001-1' })
    expect(error(otraFamilia)).toContain('Las normas de ISO/IEC 29110 empiezan por 29110')
    const enlace = await enviar('/api/admin/normas', {
      ...norma,
      enlaceOficial: 'https://www.iso.og/standard/1.html',
    })
    expect(error(enlace)).toContain('no es un sitio oficial')
    const edicion = await enviar('/api/admin/normas', { ...norma, edicion: '2042' })
    expect(error(edicion)).toContain('no coincide con el año')
    const tipo = await enviar('/api/admin/normas', { ...norma, tipo: 'Gúia' })
    expect(tipo.statusCode).toBe(400)

    const creada = await enviar('/api/admin/normas', norma)
    expect(creada.statusCode).toBe(201)
    const apartado = await enviar('/api/admin/apartados', {
      normaId: creada.json<{ id: number }>().id,
      codigo: 'gp',
      nombre: 'Gestión del proyecto',
      orden: 1,
    })
    const apartadoId = apartado.json<{ id: number }>().id
    const item = {
      apartadoId,
      codigo: 'GP.1',
      enunciado: 'Existe un plan del proyecto aprobado.',
      productoEsperado: 'Plan del proyecto',
      rolResponsable: 'GP',
      orden: 1,
    }
    expect(error(await enviar('/api/admin/items', { ...item, codigo: 'IS.1' }))).toContain(
      'Los ítems de GP empiezan por GP.',
    )
    expect(
      error(await enviar('/api/admin/items', { ...item, rolResponsable: 'GP, XYZ' })),
    ).toContain('XYZ no es un rol del Perfil Básico')
    expect(
      (await enviar('/api/admin/items', { ...item, rolResponsable: 'gp, lt' })).statusCode,
    ).toBe(201)

    const usuario = await enviar('/api/admin/usuarios', {
      nombre: 'Ana123',
      correo: 'ana@isoguia.local',
      contrasena: 'solamenteletras',
      rol: 'evaluador',
    })
    expect(error(usuario)).toContain('El nombre solo puede tener letras')
    expect(error(usuario)).toContain('combinar letras y números')
  })

  it('calcula el cumplimiento por proceso y por organización (RF-09)', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { correo: 'evaluador@isoguia.local', contrasena: 'Evaluador1234' },
    })
    const cookie = cookieOf(login)
    const enviar = (method: 'POST' | 'PUT', url: string, payload: object) =>
      app.inject({ method, url, headers: { cookie }, payload })

    const organizacion = await enviar('POST', '/api/organizaciones', {
      nombre: 'Organización RF-09',
      numeroPersonas: 4,
      perfilObjetivo: 'Básico',
    })
    const organizacionId = organizacion.json<{ id: number }>().id
    const vision = (await app.inject({ method: 'GET', url: '/api/normas/1' })).json<{
      apartados: Array<{ codigo: string; items: Array<{ id: number }> }>
    }>()
    const [vse1, vse2] = vision.apartados
    const evaluacion = await enviar('POST', '/api/evaluaciones', {
      organizacionId,
      normaId: 1,
      evaluador: 'Evaluador RF-09',
    })
    const evaluacionId = evaluacion.json<{ id: number }>().id
    // VSE.1 todo cumple; VSE.2 un «No cumple» y dos sin responder.
    await enviar('PUT', `/api/evaluaciones/${evaluacionId}/respuestas`, {
      respuestas: [
        ...(vse1?.items ?? []).map((item) => ({ itemId: item.id, valor: 'C' })),
        { itemId: vse2?.items[0]?.id, valor: 'NC' },
      ],
    })
    // Una segunda norma sin respuestas no debe contar para la organización.
    await enviar('POST', '/api/evaluaciones', {
      organizacionId,
      normaId: 2,
      evaluador: 'Evaluador RF-09',
    })

    const resumen = await app.inject({
      method: 'GET',
      url: `/api/tablero/resumen?organizacionId=${organizacionId}`,
      headers: { cookie },
    })
    const datos = resumen.json<{
      resumen: { porcentaje: number; estado: string; total: number }
      normasEvaluadas: number
      procesos: Array<{ codigo: string; resumen: { porcentaje: number; estado: string } }>
    }>()
    expect(datos.normasEvaluadas).toBe(1)
    expect(datos.resumen.total).toBe(6)
    expect(datos.resumen.porcentaje).toBe(50)
    expect(datos.resumen.estado).toBe('en-progreso')
    expect(datos.procesos.map((proceso) => [proceso.codigo, proceso.resumen.porcentaje])).toEqual([
      ['VSE.1', 100],
      ['VSE.2', 0],
    ])
    expect(datos.procesos[1]?.resumen.estado).toBe('en-inicio')

    const reporte = await app.inject({
      method: 'GET',
      url: `/api/reportes/${evaluacionId}/datos`,
      headers: { cookie },
    })
    const contenido = reporte.json<{
      procesos: Array<{ codigo: string }>
      organizacionGlobal: { porcentaje: number }
    }>()
    expect(contenido.procesos.map((proceso) => proceso.codigo)).toEqual(['VSE.1', 'VSE.2'])
    expect(contenido.organizacionGlobal.porcentaje).toBe(50)

    // Historial (RF-14 de la guía): finalizar deja una entrada con fecha, porcentaje y estado.
    const finalizada = await app.inject({
      method: 'POST',
      url: `/api/evaluaciones/${evaluacionId}/finalizar`,
      headers: { cookie },
    })
    expect(finalizada.statusCode).toBe(200)
    const detalle = await app.inject({
      method: 'GET',
      url: `/api/evaluaciones/${evaluacionId}`,
      headers: { cookie },
    })
    const historial = detalle.json<{
      historial: Array<{ fecha: string; porcentaje: number; estado: string }>
    }>().historial
    expect(historial).toHaveLength(1)
    expect(historial[0]).toMatchObject({ porcentaje: 50, estado: 'en-progreso' })
    expect(historial[0]?.fecha).toMatch(/^\d{4}-\d{2}-\d{2}/)

    const anonimo = await app.inject({
      method: 'GET',
      url: `/api/tablero/resumen?organizacionId=${organizacionId}`,
    })
    expect(anonimo.statusCode).toBe(401)
  })
  it('propone respuestas con IA sin guardarlas y registra quién aprobó la propuesta', async () => {
    const entrar = async (correo: string, contrasena: string) =>
      cookieOf(
        await app.inject({
          method: 'POST',
          url: '/api/auth/login',
          payload: { correo, contrasena },
        }),
      )
    const cookie = await entrar('evaluador@isoguia.local', 'Evaluador1234')
    const catalogo = (await app.inject({ method: 'GET', url: '/api/catalogo' })).json<{
      normas: Array<{
        id: number
        codigo: string
        apartados: Array<{ items: Array<{ id: number; codigo: string }> }>
      }>
    }>()
    const norma = catalogo.normas.find((n) =>
      n.apartados.some((a) => a.items.some((i) => i.codigo === 'PER.1.1')),
    )
    if (!norma) throw new Error('No se encontró el ítem PER.1.1')
    const item = norma.apartados.flatMap((a) => a.items).find((i) => i.codigo === 'PER.1.1')!
    const org = await app.inject({
      method: 'POST',
      url: '/api/organizaciones',
      headers: { cookie },
      payload: { nombre: 'VSE Asistente', numeroPersonas: 4, perfilObjetivo: 'Básico' },
    })
    const creada = await app.inject({
      method: 'POST',
      url: '/api/evaluaciones',
      headers: { cookie },
      payload: {
        organizacionId: org.json<{ id: number }>().id,
        normaId: norma.id,
        evaluador: 'Ana Pérez',
      },
    })
    const evaluacionId = creada.json<{ id: number }>().id

    const boundary = '----iso29110asistente'
    const subida = await app.inject({
      method: 'POST',
      url: '/api/evidencias',
      headers: { cookie, 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload: `--${boundary}\r\nContent-Disposition: form-data; name="archivo"; filename="plan.txt"\r\nContent-Type: text/plain\r\n\r\nPlan del proyecto. Alcance, estimaciones, calendario y recursos. Aprobado por el Gestor del proyecto el 10/03/2026.\r\n--${boundary}--\r\n`,
    })
    expect(subida.statusCode).toBe(201)
    const evidencia = subida.json<{ tipo: 'archivo'; ruta: string; descripcion: string }>()

    const pedir = (galleta: string, evidencias: unknown[]) =>
      app.inject({
        method: 'POST',
        url: `/api/evaluaciones/${evaluacionId}/propuestas`,
        headers: { cookie: galleta },
        payload: { items: [{ itemId: item.id, observacion: '', evidencias }] },
      })
    const respuesta = await pedir(cookie, [evidencia])
    expect(respuesta.statusCode).toBe(200)
    const [propuesta] = respuesta.json<{
      propuestas: Array<{ valor: string; criterios: unknown[] }>
    }>().propuestas
    expect(propuesta?.valor).toBe('C')

    // Una ruta fuera de la carpeta de evidencias no se lee: solo cuenta su nombre.
    const intruso = await pedir(cookie, [
      { tipo: 'archivo', ruta: 'data/../package.json', descripcion: 'package.json' },
    ])
    expect(
      intruso.json<{ propuestas: Array<{ fuentesSinTexto: string[] }> }>().propuestas[0]
        ?.fuentesSinTexto,
    ).toEqual(['package.json'])

    // El consultor no puede pedir propuestas y nada se guardó todavía.
    const consultor = await entrar('consultor@isoguia.local', 'Consultor1234')
    expect((await pedir(consultor, [evidencia])).statusCode).toBe(403)
    const leer = () =>
      app.inject({ method: 'GET', url: `/api/evaluaciones/${evaluacionId}`, headers: { cookie } })
    expect((await leer()).json<{ respuestas: unknown[] }>().respuestas).toHaveLength(0)

    // Al aceptar, la respuesta guarda el origen, la propuesta y quién la revisó.
    const guardada = await app.inject({
      method: 'PUT',
      url: `/api/evaluaciones/${evaluacionId}/respuestas`,
      headers: { cookie },
      payload: {
        respuestas: [
          { itemId: item.id, valor: 'C', evidencias: [evidencia], origen: 'ia', propuesta },
        ],
      },
    })
    expect(guardada.statusCode).toBe(200)
    const [registrada] = (await leer()).json<{
      respuestas: Array<{
        origen: string
        revisadoPor: string
        propuesta: { valor: string } | null
      }>
    }>().respuestas
    expect(registrada).toMatchObject({ origen: 'ia', propuesta: { valor: 'C' } })
    expect(registrada?.revisadoPor).toBeTruthy()
  })
})
