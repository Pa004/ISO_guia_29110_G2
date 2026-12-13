import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  BASIC_PROFILE_ROLES,
  describirRoles,
  separarRoles,
} from '../packages/shared/src/constants.js'

interface Contenido {
  normas: Array<{
    codigo: string
    apartados: Array<{ items: Array<{ codigo: string; rolResponsable: string }> }>
  }>
}

const contenido = JSON.parse(
  readFileSync(new URL('../content/familias/iso-iec-29110.json', import.meta.url), 'utf8'),
) as Contenido

const rolesDe = (codigo: string): string[] => {
  const norma = contenido.normas.find((item) => item.codigo === codigo)
  if (!norma) throw new Error(`No existe la norma ${codigo}`)
  return norma.apartados.flatMap((apartado) =>
    apartado.items.flatMap((item) => separarRoles(item.rolResponsable)),
  )
}

describe('roles del Perfil Básico', () => {
  it('la lista de 29110-5-1-2 asigna los siete roles del Perfil Básico', () => {
    expect(new Set(rolesDe('29110-5-1-2'))).toEqual(new Set(BASIC_PROFILE_ROLES))
  })

  it('todos los ítems de la familia 29110 usan roles del Perfil Básico', () => {
    const conocidos = new Set<string>(BASIC_PROFILE_ROLES)
    for (const norma of contenido.normas)
      for (const rol of rolesDe(norma.codigo)) expect(conocidos, norma.codigo).toContain(rol)
  })

  it('describe las siglas conocidas y conserva las de otras familias', () => {
    expect(describirRoles('GP, LT, CL')).toBe(
      'GP (Gestor del proyecto), LT (Líder técnico), CL (Cliente)',
    )
    expect(describirRoles('Auditor interno')).toBe('Auditor interno')
  })
})
