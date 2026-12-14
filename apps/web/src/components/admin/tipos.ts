export interface BorradoPendiente {
  url: string
  titulo: string
  detalle: string[]
  alTerminar: () => void
}

// Lo que cada sección de Administración pide al panel: mensajes y confirmación de borrado.
export interface AccionesAdmin {
  avisar: (mensaje: string) => void
  fallar: (mensaje: string) => void
  pedirBorrado: (borrado: BorradoPendiente) => void
}

export const mensajeDeError = (cause: unknown, porDefecto: string): string =>
  cause instanceof Error ? cause.message : porDefecto
