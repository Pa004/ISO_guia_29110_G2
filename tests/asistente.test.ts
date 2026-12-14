import { deflateRawSync, deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { proponerRespuesta, type FuenteAnalisis } from '../packages/shared/src/index.js'
import { archivosDeZip, textoDePdf } from '../apps/api/src/services/extraccion.js'

// Ítem PER.1.1 del seed: exige plan aprobado con alcance, estimaciones, calendario y recursos.
const plan = {
  id: 1,
  enunciado:
    'Se dispone de un plan de proyecto aprobado que cubre alcance, estimaciones, calendario y recursos.',
  productoEsperado: 'Plan del proyecto aprobado.',
  rolResponsable: 'GP',
}

const archivo = (texto: string, nombre = 'plan.pdf'): FuenteAnalisis => ({
  nombre,
  tipo: 'archivo',
  texto,
  legible: true,
})

describe('Asistente de evaluación (sistema experto)', () => {
  it('propone No cumple con confianza alta si no hay evidencias', () => {
    const propuesta = proponerRespuesta(plan, [])
    expect(propuesta).toMatchObject({ valor: 'NC', confianza: 'alta' })
    expect(propuesta.criterios[0]).toMatchObject({ clave: 'evidencia', cumplido: false })
  })

  it('propone Cumple cuando la evidencia tiene el producto, el contenido, la aprobación y el rol', () => {
    const propuesta = proponerRespuesta(plan, [
      archivo(
        'Plan del proyecto MicroTec. Alcance: módulo de ventas. Estimaciones de esfuerzo por tarea. ' +
          'Calendario de entregas y recursos asignados. Aprobado por el Gestor del proyecto el 10/03/2026.',
      ),
    ])
    expect(propuesta.valor).toBe('C')
    expect(propuesta.criterios.every((criterio) => criterio.cumplido)).toBe(true)
    const aprobacion = propuesta.criterios.find((criterio) => criterio.clave === 'aprobacion')
    expect(aprobacion?.cita).toContain('Aprobado por el Gestor')
    expect(aprobacion?.fuente).toBe('plan.pdf')
  })

  it('no propone Cumple si falta la aprobación que exige el ítem', () => {
    const propuesta = proponerRespuesta(plan, [
      archivo(
        'Plan del proyecto MicroTec. Alcance, estimaciones, calendario y recursos del Gestor del ' +
          'proyecto, 10/03/2026. Pendiente de aprobación por el cliente.',
      ),
    ])
    expect(propuesta.valor).toBe('P')
    expect(propuesta.criterios.find((c) => c.clave === 'aprobacion')?.cumplido).toBe(false)
    expect(propuesta.resumen).toContain('falta la revisión o aprobación')
  })

  it('propone No cumple si la evidencia no corresponde al producto esperado', () => {
    const propuesta = proponerRespuesta(plan, [archivo('Factura de compra de equipos de oficina.')])
    expect(propuesta.valor).toBe('NC')
  })

  it('propone No aplica cuando la observación lo declara y avisa de evidencias sin texto', () => {
    expect(
      proponerRespuesta(plan, [
        {
          nombre: 'Observación del evaluador',
          tipo: 'observacion',
          texto: 'No aplica.',
          legible: true,
        },
      ]).valor,
    ).toBe('NA')
    const imagen = proponerRespuesta(plan, [
      { nombre: 'foto.png', tipo: 'archivo', texto: 'foto png', legible: false },
    ])
    expect(imagen.fuentesSinTexto).toEqual(['foto.png'])
    expect(imagen.confianza).toBe('baja')
  })

  it('lee el texto de un PDF comprimido y de un ZIP como DOCX', () => {
    const contenido = deflateSync(Buffer.from('BT /F1 12 Tf (Plan del proyecto aprobado) Tj ET'))
    const pdf = Buffer.concat([
      Buffer.from(
        `%PDF-1.4\n1 0 obj\n<< /Length ${contenido.length} /Filter /FlateDecode >>\nstream\n`,
      ),
      contenido,
      Buffer.from('\nendstream\nendobj\n%%EOF'),
    ])
    expect(textoDePdf(pdf)).toContain('Plan del proyecto aprobado')

    // ZIP mínimo con una entrada comprimida, como word/document.xml dentro de un DOCX.
    const nombre = Buffer.from('word/document.xml')
    const datos = deflateRawSync(Buffer.from('<w:p><w:t>Acta firmada</w:t></w:p>'))
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(8, 8)
    local.writeUInt32LE(datos.length, 18)
    local.writeUInt16LE(nombre.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(8, 10)
    central.writeUInt32LE(datos.length, 20)
    central.writeUInt16LE(nombre.length, 28)
    const inicioCentral = local.length + nombre.length + datos.length
    const fin = Buffer.alloc(22)
    fin.writeUInt32LE(0x06054b50, 0)
    fin.writeUInt16LE(1, 10)
    fin.writeUInt32LE(central.length + nombre.length, 12)
    fin.writeUInt32LE(inicioCentral, 16)
    const zip = Buffer.concat([local, nombre, datos, central, nombre, fin])
    const [xml] = archivosDeZip(zip, (n) => n === 'word/document.xml')
    expect(xml?.toString('utf8')).toContain('Acta firmada')
  })
})
