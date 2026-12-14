import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../apps/web/src/lib/api.js'

const respuestaOk = () =>
  new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })

describe('cliente de la API', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('no declara JSON en peticiones sin cuerpo, como cerrar sesión o finalizar', async () => {
    const fetch = vi.fn(async () => respuestaOk())
    vi.stubGlobal('fetch', fetch)
    await api('/api/auth/logout', { method: 'POST' })
    const init = fetch.mock.calls[0]?.[1] as RequestInit
    expect((init.headers as Record<string, string>)['Content-Type']).toBeUndefined()
  })

  it('declara JSON cuando envía un cuerpo', async () => {
    const fetch = vi.fn(async () => respuestaOk())
    vi.stubGlobal('fetch', fetch)
    await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ correo: 'a@b.c' }) })
    const init = fetch.mock.calls[0]?.[1] as RequestInit
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json')
  })
})
