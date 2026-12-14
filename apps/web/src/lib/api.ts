// Cliente HTTP de la interfaz: envía la cookie de sesión y convierte los errores en ApiError con el mensaje del servidor.
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    // Solo se declara JSON cuando hay cuerpo: Fastify rechaza un JSON vacío (cerrar sesión, finalizar).
    headers: {
      ...(typeof init?.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string }
    throw new ApiError(response.status, body.error ?? `Error HTTP ${response.status}`)
  }
  return (await response.json()) as T
}
