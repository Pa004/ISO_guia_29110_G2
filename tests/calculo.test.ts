import { describe, expect, it } from 'vitest'
import { calcularResumen, obtenerBrechas, resolveStatus } from '../packages/shared/src/calc.js'

describe('cálculo del porcentaje de cumplimiento', () => {
  it('aplica la fórmula con parciales y excluye los no aplica', () => {
    const resumen = calcularResumen(['C', 'C', 'P', 'P', 'NC', 'NA'])
    expect(resumen.cumplidos).toBe(2)
    expect(resumen.parciales).toBe(2)
    expect(resumen.noAplica).toBe(1)
    expect(resumen.porcentaje).toBe(60)
  })

  it('conserva un decimal cuando el resultado es 87,5%', () => {
    const resumen = calcularResumen(['C', 'C', 'C', 'P'])
    expect(resumen.porcentaje).toBe(87.5)
  })

  it('reporta 100% y estado conforme cuando todos los aplicables cumplen', () => {
    const resumen = calcularResumen(['C', 'C', 'NA'])
    expect(resumen.porcentaje).toBe(100)
    expect(resumen.estado).toBe('conforme')
  })

  it('reporta no iniciado cuando ningún ítem fue evaluado', () => {
    const resumen = calcularResumen([null, null, null])
    expect(resumen.porcentaje).toBe(0)
    expect(resumen.estado).toBe('no-iniciado')
  })

  it('reporta no aplicable cuando todos los ítems son no aplica', () => {
    const resumen = calcularResumen(['NA', 'NA'])
    expect(resumen.porcentaje).toBe(0)
    expect(resumen.estado).toBe('no-aplicable')
  })

  it('reporta en inicio cuando hay ítems evaluados con 0%', () => {
    const resumen = calcularResumen(['NC', 'NC', null])
    expect(resumen.porcentaje).toBe(0)
    expect(resumen.estado).toBe('en-inicio')
  })

  it('cuenta los ítems sin evaluar en el denominador', () => {
    const resumen = calcularResumen(['C', null, null, null])
    expect(resumen.porcentaje).toBe(25)
    expect(resumen.estado).toBe('en-inicio')
  })
})

describe('asignación de estados según los rangos de la guía', () => {
  it('asigna los cinco rangos en los límites exactos', () => {
    expect(resolveStatus(0.5, 1, 10)).toBe('en-inicio')
    expect(resolveStatus(39.9, 1, 10)).toBe('en-inicio')
    expect(resolveStatus(40, 1, 10)).toBe('en-progreso')
    expect(resolveStatus(79.9, 1, 10)).toBe('en-progreso')
    expect(resolveStatus(80, 1, 10)).toBe('casi-conforme')
    expect(resolveStatus(99.9, 1, 10)).toBe('casi-conforme')
    expect(resolveStatus(100, 10, 10)).toBe('conforme')
  })
})

describe('brechas', () => {
  it('incluye solo no cumple y cumple parcialmente, con acción de mejora', () => {
    const brechas = obtenerBrechas([
      { id: 1, codigo: 'GP.1.1', enunciado: 'Plan aprobado', valor: 'NC', observacion: 'Sin plan' },
      { id: 2, codigo: 'GP.2.1', enunciado: 'Actas', valor: 'P', observacion: 'Faltan firmas' },
      { id: 3, codigo: 'IS.1.1', enunciado: 'Revisión', valor: 'C', observacion: '' },
      { id: 4, codigo: 'IS.2.1', enunciado: 'Requisitos', valor: 'NA', observacion: '' },
    ])
    expect(brechas.map((brecha) => brecha.codigo)).toEqual(['GP.1.1', 'GP.2.1'])
    expect(brechas[0]?.accionMejora).toContain('Planificar')
  })
})
