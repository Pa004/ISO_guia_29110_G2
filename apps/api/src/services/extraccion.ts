// Lectura del texto de las evidencias para el asistente. Todo ocurre en el servidor y sin
// dependencias externas: TXT directo, DOCX y XLSX descomprimiendo su XML, y PDF leyendo los
// operadores de texto. Las imágenes y los PDF escaneados no tienen texto legible.
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { inflateRawSync, inflateSync } from 'node:zlib'
import type { FuenteAnalisis } from '@iso/shared'
import { config } from '../config.js'

const MAX_TEXTO = 200_000
// Solo nombres generados por la carga de evidencias: evita leer cualquier otro archivo del disco.
const RUTA_EVIDENCIA = /^data\/evidencias\/[0-9a-f-]{36}\.(pdf|png|jpg|jpeg|docx|xlsx|txt)$/i

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function textoDeXml(xml: string): string {
  return xml
    .replace(/<\/w:p>|<\/a:p>|<\/si>|<\/row>|<w:br\/>|<w:tab\/>/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|amp|lt|gt|quot|apos);/g, (_, entidad: string) =>
      entidad.startsWith('#') ? String.fromCharCode(Number(entidad.slice(1))) : ENTIDADES[entidad]!,
    )
    .replace(/[ \t]+/g, ' ')
}

// Lector mínimo de ZIP (formato de DOCX y XLSX): recorre el directorio central.
export function archivosDeZip(datos: Buffer, filtro: (nombre: string) => boolean): Buffer[] {
  let fin = -1
  for (let i = datos.length - 22; i >= Math.max(0, datos.length - 65_557); i--) {
    if (datos.readUInt32LE(i) === 0x06054b50) {
      fin = i
      break
    }
  }
  if (fin < 0) return []
  const entradas = datos.readUInt16LE(fin + 10)
  let posicion = datos.readUInt32LE(fin + 16)
  const resultado: Buffer[] = []
  for (let n = 0; n < entradas && posicion + 46 <= datos.length; n++) {
    if (datos.readUInt32LE(posicion) !== 0x02014b50) break
    const metodo = datos.readUInt16LE(posicion + 10)
    const tamano = datos.readUInt32LE(posicion + 20)
    const largoNombre = datos.readUInt16LE(posicion + 28)
    const largoExtra = datos.readUInt16LE(posicion + 30)
    const largoComentario = datos.readUInt16LE(posicion + 32)
    const local = datos.readUInt32LE(posicion + 42)
    const nombre = datos.toString('utf8', posicion + 46, posicion + 46 + largoNombre)
    posicion += 46 + largoNombre + largoExtra + largoComentario
    if (!filtro(nombre) || local + 30 > datos.length) continue
    const inicio = local + 30 + datos.readUInt16LE(local + 26) + datos.readUInt16LE(local + 28)
    const comprimido = datos.subarray(inicio, inicio + tamano)
    if (metodo === 0) resultado.push(comprimido)
    else if (metodo === 8) resultado.push(inflateRawSync(comprimido))
  }
  return resultado
}

function decodificarCadenaPdf(cadena: string): string {
  return cadena.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_, codigo: string) => {
    if (/^[0-7]+$/.test(codigo)) return String.fromCharCode(parseInt(codigo, 8))
    return { n: '\n', r: '\n', t: ' ', b: '', f: '' }[codigo] ?? codigo
  })
}

// Extrae el texto de los operadores Tj, TJ, ' y " de cada flujo de contenido del PDF.
export function textoDePdf(datos: Buffer): string {
  const binario = datos.toString('latin1')
  const partes: string[] = []
  const flujo = /<<([\s\S]*?)>>\s*stream\r?\n/g
  let coincidencia: RegExpExecArray | null
  while ((coincidencia = flujo.exec(binario))) {
    const inicio = coincidencia.index + coincidencia[0].length
    const fin = binario.indexOf('endstream', inicio)
    if (fin < 0) break
    let contenido = datos.subarray(inicio, fin)
    if (/\/FlateDecode/.test(coincidencia[1]!)) {
      try {
        contenido = inflateSync(contenido)
      } catch {
        continue
      }
    } else if (/\/Filter/.test(coincidencia[1]!)) continue
    const texto = contenido.toString('latin1')
    const bloques = texto.match(/BT[\s\S]*?ET/g) ?? []
    for (const bloque of bloques) {
      const linea: string[] = []
      const operadores = /\[((?:\\.|[^\]])*)\]\s*TJ|\(((?:\\.|[^\\)])*)\)\s*(?:Tj|'|")|(T\*|Td|TD)/g
      let op: RegExpExecArray | null
      while ((op = operadores.exec(bloque))) {
        if (op[1] !== undefined) {
          linea.push(
            [...op[1].matchAll(/\(((?:\\.|[^\\)])*)\)/g)]
              .map((m) => decodificarCadenaPdf(m[1]!))
              .join(''),
          )
        } else if (op[2] !== undefined) linea.push(decodificarCadenaPdf(op[2]))
        else linea.push('\n')
      }
      partes.push(linea.join(''))
    }
    flujo.lastIndex = fin
  }
  return partes.join('\n')
}

// Lee una evidencia de archivo. Devuelve la fuente con su texto o, si no se puede leer, solo con
// el nombre original para que el asistente lo indique en la justificación.
export function leerEvidencia(evidencia: {
  tipo: 'archivo' | 'enlace'
  ruta: string
  descripcion: string
}): FuenteAnalisis {
  if (evidencia.tipo === 'enlace') {
    // Los enlaces no se descargan: solo se usan la dirección y la descripción escrita.
    return {
      nombre: evidencia.descripcion || evidencia.ruta,
      tipo: 'enlace',
      texto: `${evidencia.descripcion} ${decodeURIComponent(evidencia.ruta).replace(/[/_.-]+/g, ' ')}`,
      legible: false,
    }
  }
  const nombre = evidencia.descripcion || basename(evidencia.ruta)
  const sinTexto: FuenteAnalisis = {
    nombre,
    tipo: 'archivo',
    texto: nombre.replace(/[_.-]+/g, ' '),
    legible: false,
  }
  if (!RUTA_EVIDENCIA.test(evidencia.ruta)) return sinTexto
  const ruta = join(config.uploadsDir, basename(evidencia.ruta))
  if (!existsSync(ruta)) return sinTexto
  try {
    const datos = readFileSync(ruta)
    const extension = ruta.slice(ruta.lastIndexOf('.') + 1).toLowerCase()
    let texto = ''
    if (extension === 'txt') texto = datos.toString('utf8')
    else if (extension === 'docx')
      texto = archivosDeZip(datos, (n) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n))
        .map((xml) => textoDeXml(xml.toString('utf8')))
        .join('\n')
    else if (extension === 'xlsx')
      texto = archivosDeZip(datos, (n) => /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(n))
        .map((xml) => textoDeXml(xml.toString('utf8')))
        .join('\n')
    else if (extension === 'pdf') texto = textoDePdf(datos)
    texto = texto.slice(0, MAX_TEXTO)
    // Menos de 20 letras: probablemente una imagen o un PDF escaneado.
    if ((texto.match(/[a-záéíóúñ]/gi) ?? []).length < 20) return sinTexto
    return { nombre, tipo: 'archivo', texto: `${sinTexto.texto}\n${texto}`, legible: true }
  } catch {
    return sinTexto
  }
}
