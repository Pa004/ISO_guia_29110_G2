// Carga inicial: la familia ISO/IEC 29110 desde content/familias, los usuarios de prueba y la
// organización de ejemplo MicroTec. Se puede ejecutar varias veces sin duplicar registros.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { FamiliaSeed } from '@iso/shared'
import { getDb } from './db/client.js'
import {
  crearEvaluacion,
  crearOrganizacion,
  crearTrabajador,
  crearUsuario,
  guardarApartado,
  guardarItem,
  guardarNorma,
  listarEvaluaciones,
  listarFamilias,
  listarOrganizaciones,
  listarTrabajadores,
  obtenerNormaPorCodigo,
  obtenerUsuarioPorCorreo,
} from './db/repository.js'
import { hashPassword } from './services/auth.js'
import { finalizar, guardarYRecalcular } from './services/evaluacion.js'

const contenido = JSON.parse(
  readFileSync(resolve('content/familias/iso-iec-29110.json'), 'utf8'),
) as FamiliaSeed

getDb()
  .prepare('INSERT OR IGNORE INTO familia (codigo, nombre, descripcion) VALUES (?, ?, ?)')
  .run(contenido.codigo, contenido.nombre, contenido.descripcion)

const familia = listarFamilias().find((item) => item.codigo === contenido.codigo)
if (!familia) throw new Error('No se pudo registrar la familia ISO/IEC 29110')

for (const norma of contenido.normas) {
  const normaId = guardarNorma(norma.codigo, familia.id, [
    norma.titulo,
    norma.tituloResumido,
    norma.edicion,
    norma.anio,
    norma.tipo,
    norma.grupo,
    norma.audiencia,
    norma.proposito,
    norma.introduccion,
    JSON.stringify(norma.fuentes),
    JSON.stringify(norma.contenidoPrincipal),
    JSON.stringify(norma.perfilesRelacionados),
    JSON.stringify(norma.normasVinculadas),
    norma.enlaceOficial,
    norma.acceso,
    norma.orden,
  ])
  for (const apartado of norma.apartados) {
    const apartadoId = guardarApartado({
      normaId,
      codigo: apartado.codigo,
      nombre: apartado.nombre,
      orden: apartado.orden,
    })
    for (const item of apartado.items) {
      guardarItem({
        apartadoId,
        codigo: item.codigo,
        enunciado: item.enunciado,
        productoEsperado: item.productoEsperado,
        rolResponsable: item.rolResponsable,
        orden: item.orden,
      })
    }
  }
}

const usuarios = [
  {
    nombre: 'Alisson Ayo',
    correo: 'admin@isoguia.local',
    contrasena: 'Admin1234',
    rol: 'administrador',
  },
  {
    nombre: 'Xavier Altamirano',
    correo: 'evaluador@isoguia.local',
    contrasena: 'Evaluador1234',
    rol: 'evaluador',
  },
  {
    nombre: 'Steven Egas',
    correo: 'consultor@isoguia.local',
    contrasena: 'Consultor1234',
    rol: 'consultor',
  },
]
for (const usuario of usuarios) {
  if (!obtenerUsuarioPorCorreo(usuario.correo)) {
    crearUsuario({ ...usuario, ...hashPassword(usuario.contrasena) })
  }
}

let microtec = listarOrganizaciones().find((organizacion) => organizacion.nombre === 'MicroTec')
if (!microtec) {
  microtec = crearOrganizacion({
    nombre: 'MicroTec',
    numeroPersonas: 6,
    perfilObjetivo: 'Básico',
  })
}

const trabajadores = [
  { nombre: 'Andrés Vinueza', puesto: 'Ingeniero de sistemas' },
  { nombre: 'Camila Torres', puesto: 'Ingeniera de software' },
  { nombre: 'Diego Salazar', puesto: 'Analista de sistemas' },
  { nombre: 'Lucía Mendoza', puesto: 'Líder técnico' },
  { nombre: 'Mateo Ponce', puesto: 'Gestor del proyecto' },
]
const existentes = listarTrabajadores(microtec.id).map((trabajador) => trabajador.nombre)
for (const trabajador of trabajadores) {
  if (!existentes.includes(trabajador.nombre))
    crearTrabajador({ ...trabajador, organizacionId: microtec.id })
}

const basico = obtenerNormaPorCodigo('29110-5-1-2')
if (basico && listarEvaluaciones({ organizacionId: microtec.id }).length === 0) {
  const evaluacionId = crearEvaluacion({
    organizacionId: microtec.id,
    normaId: basico.id,
    fecha: new Date().toISOString().slice(0, 10),
    evaluador: 'Xavier Altamirano',
    observaciones: 'Evaluación de ejemplo generada automáticamente para la demostración.',
  })
  const items = basico.apartados.flatMap((apartado) => apartado.items)
  guardarYRecalcular(
    evaluacionId,
    items.map((item, indice) => ({
      itemId: item.id,
      valor: (indice < 20 ? 'C' : indice < 25 ? 'P' : indice < 27 ? 'NC' : 'NA') as
        'C' | 'P' | 'NC' | 'NA',
      observacion: '',
      responsable: item.rolResponsable,
      evidencias: [],
    })),
  )
  finalizar(evaluacionId)
}

console.log(
  `Seed completado: ${contenido.normas.length} normas, 3 usuarios, organización MicroTec y ${trabajadores.length} trabajadores.`,
)
