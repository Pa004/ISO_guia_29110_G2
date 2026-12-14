import type { Role } from '@iso/shared'

export interface PasoTutorial {
  selector: string
  titulo: string
  texto: string
}

export interface GuiaSeccion {
  titulo: string
  pasos: PasoTutorial[]
}

const MENU: PasoTutorial = {
  selector: '[aria-label="Navegación principal"]',
  titulo: 'Menú principal',
  texto:
    'Desde aquí pasas a Evaluaciones, Tablero y Reportes. Cada sección tiene su propio tutorial.',
}

const BOTON_TUTORIAL: PasoTutorial = {
  selector: '[data-tour="tutorial"]',
  titulo: 'Vuelve a ver esta guía',
  texto:
    'Pulsa «Tutorial» en cualquier momento para repasar cómo se usa la sección en la que estás.',
}

const BIBLIOTECA: GuiaSeccion = {
  titulo: 'Biblioteca',
  pasos: [
    {
      selector: 'main h1',
      titulo: 'Bienvenido a la biblioteca',
      texto:
        'Aquí están las 14 partes de la familia ISO/IEC 29110, explicadas con palabras propias y con su fuente.',
    },
    {
      selector: 'input[aria-label="Buscar por palabra clave"]',
      titulo: 'Busca una norma',
      texto: 'Escribe una palabra, por ejemplo «básico» o «evaluación», para filtrar las normas.',
    },
    {
      selector: '[aria-label="Filtrar por grupo"]',
      titulo: 'Filtra por tipo de documento',
      texto:
        'Elige Visión general, Perfiles, Evaluación y certificación o Guías. «Todas» quita el filtro.',
    },
    {
      selector: '[aria-label="Vista de la biblioteca"]',
      titulo: 'Cambia la forma de ver',
      texto:
        '«Mapa de la familia» muestra las normas agrupadas; «Índice general» las muestra en tarjetas.',
    },
    {
      selector: '#panel-mapa, #panel-indice',
      titulo: 'Abre la ficha de una norma',
      texto:
        'Pulsa cualquier norma para ver su ficha: propósito, audiencia, enlace oficial y lista de verificación.',
    },
    MENU,
    BOTON_TUTORIAL,
  ],
}

const FICHA: GuiaSeccion = {
  titulo: 'Ficha de la norma',
  pasos: [
    {
      selector: 'main h1',
      titulo: 'Ficha de la norma',
      texto: 'Aquí ves el código, el título y la edición vigente de la norma.',
    },
    {
      selector: 'main aside',
      titulo: 'Ficha rápida',
      texto:
        'Resume la audiencia, el tipo de acceso y cuántos ítems tiene su lista de verificación.',
    },
    {
      selector: 'main aside a[target="_blank"]',
      titulo: 'Documento oficial',
      texto:
        'Abre la página oficial de ISO. El sistema no guarda copias de documentos protegidos por derechos de autor.',
    },
    {
      selector: 'main aside a[href^="/evaluaciones"]',
      titulo: 'Evalúa esta norma',
      texto:
        'Abre la lista de verificación de esta norma para registrar si la organización cumple.',
    },
    {
      selector: '[aria-labelledby="introduccion"]',
      titulo: 'Introducción',
      texto:
        'Explicación de la norma redactada por el equipo, con las fuentes al final de la página.',
    },
    {
      selector: '[aria-labelledby="verificacion"]',
      titulo: 'Lista de verificación',
      texto:
        'Los ítems que se revisan en una evaluación, agrupados por apartado y con su rol responsable.',
    },
  ],
}

const EVALUACIONES: GuiaSeccion = {
  titulo: 'Evaluaciones',
  pasos: [
    {
      selector: '[aria-labelledby="organizaciones"]',
      titulo: 'Organizaciones',
      texto: 'Son las empresas o proyectos que se evalúan.',
    },
    {
      selector: '[data-tour="registrar-organizacion"]',
      titulo: 'Registra una organización',
      texto:
        'Abre una ventana para registrar el nombre, el número de personas y el perfil objetivo.',
    },
    {
      selector: '#org-consulta',
      titulo: 'Elige una organización',
      texto: 'Selecciónala para ver sus datos o pulsar «Editar» y corregirlos.',
    },
    {
      selector: '[data-tour="nueva-evaluacion"]',
      titulo: 'Crea una evaluación',
      texto:
        'Elige la organización y la norma. Si ya existe una evaluación igual, el sistema te ofrece abrirla.',
    },
    {
      selector: '[aria-label="Tabla desplazable de evaluaciones"]',
      titulo: 'Evaluaciones registradas',
      texto: 'Pulsa el estado de una evaluación para abrir su lista de verificación.',
    },
  ],
}

const LISTA: GuiaSeccion = {
  titulo: 'Lista de verificación',
  pasos: [
    {
      selector: '[aria-label="Resumen de la evaluación"]',
      titulo: 'Resultado de la evaluación',
      texto:
        'El porcentaje se calcula solo: (Cumple + 0,5 × Parcial) ÷ ítems aplicables. Debajo ves el estado.',
    },
    {
      selector: '[data-tour="asistente"]',
      titulo: 'Asistente de evaluación',
      texto:
        'Adjunta las evidencias y pulsa «Proponer respuestas con IA». Cada propuesta trae un botón «¿Por qué?» con su justificación; tú la aceptas o eliges otra respuesta.',
    },
    {
      selector: 'button[aria-controls^="contenido-apartado"]',
      titulo: 'Apartados',
      texto: 'Cada apartado es un proceso (por ejemplo GP o IS). Púlsalo para abrirlo o cerrarlo.',
    },
    {
      selector: 'article [role="group"]',
      titulo: 'Marca la respuesta',
      texto:
        'Elige Cumple, Cumple parcialmente, No cumple o No aplica. El color del borde muestra la respuesta.',
    },
    {
      selector: 'article button[aria-controls^="detalles-item-"]',
      titulo: 'Detalles y evidencias',
      texto: 'Registra responsable, fecha, observación y adjunta evidencias como enlace o archivo.',
    },
    {
      selector: '[data-tour="guardar"]',
      titulo: 'Guarda tu trabajo',
      texto:
        '«Guardar respuestas» guarda el avance. «Finalizar y registrar» además deja una foto en el historial.',
    },
    {
      selector: '[aria-labelledby="brechas"]',
      titulo: 'Brechas pendientes',
      texto: 'Los ítems que no cumplen o cumplen a medias aparecen aquí con su acción de mejora.',
    },
  ],
}

const TABLERO: GuiaSeccion = {
  titulo: 'Tablero',
  pasos: [
    {
      selector: '#org-tablero',
      titulo: 'Elige la organización',
      texto: 'El tablero muestra el avance de la organización que elijas.',
    },
    {
      selector: '[aria-label="Cumplimiento de la organización"]',
      titulo: 'Cumplimiento de la organización',
      texto:
        'Porcentaje global de la empresa: la fórmula de la guía sobre todos los ítems de las normas que ya empezó a evaluar.',
    },
    {
      selector: '[aria-labelledby="avance-normas"]',
      titulo: 'Cumplimiento por norma',
      texto: 'Cada barra es el porcentaje de cumplimiento de una norma.',
    },
    {
      selector: '[aria-labelledby="distribucion"]',
      titulo: 'Distribución de estados',
      texto: 'Cuántas normas están en cada estado: No iniciado, En inicio, En progreso, etc.',
    },
    {
      selector: '[aria-labelledby="procesos-tablero"]',
      titulo: 'Cumplimiento por proceso',
      texto: 'El avance de cada proceso (por ejemplo GP e IS) de las normas evaluadas.',
    },
    {
      selector: 'input[aria-label="Buscar norma en el detalle"]',
      titulo: 'Busca en el detalle',
      texto: 'Filtra la tabla por código, título, grupo o estado.',
    },
    {
      selector: '[aria-label="Tabla desplazable del tablero"]',
      titulo: 'Detalle por norma',
      texto: 'Avance, estado y brechas de cada norma, de 10 en 10.',
    },
  ],
}

const REPORTES: GuiaSeccion = {
  titulo: 'Reportes',
  pasos: [
    {
      selector: 'main article',
      titulo: 'Una tarjeta por evaluación',
      texto: 'Cada tarjeta muestra la organización, la norma, la fecha y el porcentaje.',
    },
    {
      selector: 'main article a[href$="/pdf"]',
      titulo: 'Descarga en PDF',
      texto: 'Reporte listo para imprimir o entregar.',
    },
    {
      selector: 'main article a[href$="/xlsx"]',
      titulo: 'Descarga en Excel',
      texto: 'La misma información en una hoja de cálculo editable.',
    },
  ],
}

const ADMIN_USUARIOS: GuiaSeccion = {
  titulo: 'Administración',
  pasos: [
    {
      selector: '[aria-label="Secciones de administración"]',
      titulo: 'Dos secciones',
      texto:
        '«Usuarios» gestiona las cuentas; «Contenido normativo» gestiona normas, apartados e ítems.',
    },
    {
      selector: 'input[aria-label="Buscar usuario"]',
      titulo: 'Busca un usuario',
      texto: 'Filtra por nombre, correo o rol.',
    },
    {
      selector: '[data-tour="nuevo-usuario"]',
      titulo: 'Crea una cuenta',
      texto: 'Abre una ventana para registrar nombre, correo, contraseña y rol.',
    },
    {
      selector: '[aria-label="Tabla de usuarios"]',
      titulo: 'Edita o elimina',
      texto:
        'Usa el lápiz para editar y la papelera para eliminar. Tu propia cuenta no se puede borrar.',
    },
  ],
}

const ADMIN_CONTENIDO: GuiaSeccion = {
  titulo: 'Administración',
  pasos: [
    {
      selector: '#admin-familia',
      titulo: 'Familia de normas',
      texto: 'Elige la familia; con «Nueva familia» puedes agregar otra, por ejemplo ISO 9001.',
    },
    {
      selector: '[data-tour="nueva-norma"]',
      titulo: 'Registra una norma',
      texto:
        'Abre una ventana con todos los datos de la ficha. El sistema avisa si algo está mal escrito.',
    },
    {
      selector: 'button[aria-label^="Ver apartados e ítems"]',
      titulo: 'Apartados e ítems',
      texto:
        'El ojo abre los apartados e ítems de la norma, donde puedes agregarlos, editarlos o borrarlos.',
    },
    {
      selector: 'button[aria-label^="Editar norma"]',
      titulo: 'Edita la ficha',
      texto: 'El lápiz abre la ficha de la norma para corregirla.',
    },
  ],
}

// El consultor solo consulta: sus guías hablan de revisar y descargar, no de registrar.
const FICHA_CONSULTOR: GuiaSeccion = {
  titulo: 'Ficha de la norma',
  pasos: [
    ...FICHA.pasos.slice(0, 3),
    {
      selector: 'main aside a[href="/evaluaciones"]',
      titulo: 'Consulta las evaluaciones',
      texto:
        'Como consultor no registras evaluaciones: este botón te lleva a las ya realizadas para revisarlas.',
    },
    ...FICHA.pasos.slice(4),
  ],
}

const EVALUACIONES_CONSULTOR: GuiaSeccion = {
  titulo: 'Evaluaciones',
  pasos: [
    {
      selector: '[aria-labelledby="organizaciones"]',
      titulo: 'Organizaciones evaluadas',
      texto: 'Las empresas o proyectos que el equipo evaluador ha registrado.',
    },
    {
      selector: '#org-consulta',
      titulo: 'Elige una organización',
      texto: 'Selecciónala para ver cuántas personas tiene y su perfil objetivo.',
    },
    {
      selector: '[aria-label="Tabla desplazable de evaluaciones"]',
      titulo: 'Revisa una evaluación',
      texto:
        'Pulsa el estado de una evaluación para ver sus respuestas, evidencias y brechas en modo consulta.',
    },
  ],
}

const LISTA_CONSULTOR: GuiaSeccion = {
  titulo: 'Lista de verificación',
  pasos: [
    {
      selector: '[aria-label="Resumen de la evaluación"]',
      titulo: 'Resultado de la evaluación',
      texto:
        'Porcentaje de cumplimiento y estado de la norma, calculados a partir de las respuestas del evaluador.',
    },
    {
      selector: '[data-tour="modo-consulta"]',
      titulo: 'Modo consulta',
      texto:
        'Puedes revisar todo, pero los botones y campos están bloqueados para que nada cambie.',
    },
    {
      selector: 'button[aria-controls^="contenido-apartado"]',
      titulo: 'Apartados',
      texto: 'Cada proceso muestra su propio avance. Púlsalo para abrir o cerrar sus ítems.',
    },
    {
      selector: 'article [role="group"]',
      titulo: 'Respuesta registrada',
      texto:
        'El botón resaltado es la respuesta del evaluador; el color del borde del ítem la resume: verde cumple, ámbar parcial, rojo no cumple.',
    },
    {
      selector: 'article button[aria-controls^="detalles-item-"]',
      titulo: 'Detalles y evidencias',
      texto: 'Abre responsable, fecha, observación y las evidencias adjuntas para revisarlas.',
    },
    {
      selector: '[aria-labelledby="brechas"]',
      titulo: 'Brechas pendientes',
      texto: 'Lo que la organización aún no cumple, con la acción de mejora recomendada.',
    },
    {
      selector: '[aria-labelledby="historial"]',
      titulo: 'Historial',
      texto: 'Cada vez que el evaluador finaliza, queda registrado aquí para comparar el avance.',
    },
  ],
}

// Lo que cada rol puede hacer, explicado en el primer recorrido de la biblioteca.
const PASO_ROL: Record<Role, PasoTutorial> = {
  evaluador: {
    selector: '[data-tour="rol"]',
    titulo: 'Eres evaluador',
    texto:
      'Puedes registrar organizaciones, crear evaluaciones y llenar sus listas de verificación con respuestas y evidencias. Después revisas el avance en el Tablero y exportas en Reportes.',
  },
  consultor: {
    selector: '[data-tour="rol"]',
    titulo: 'Eres consultor',
    texto:
      'Puedes consultar las normas, las evaluaciones y el Tablero, y descargar reportes. No puedes modificar respuestas ni registrar datos.',
  },
  administrador: {
    selector: '[data-tour="rol"]',
    titulo: 'Eres administrador',
    texto:
      'Puedes hacer todo lo que hace un evaluador y, además, gestionar usuarios y el contenido normativo en Administración.',
  },
}

// Cada ruta tiene su propia guía; Administración cambia según la pestaña abierta.
export function guiaDeRuta(ruta: string, busqueda: string, rol?: Role): GuiaSeccion | null {
  if (ruta === '/') {
    if (!rol) return BIBLIOTECA
    const [bienvenida, ...resto] = BIBLIOTECA.pasos
    return { ...BIBLIOTECA, pasos: [bienvenida as PasoTutorial, PASO_ROL[rol], ...resto] }
  }
  const consultor = rol === 'consultor'
  if (/^\/normas\/\d+$/.test(ruta)) return consultor ? FICHA_CONSULTOR : FICHA
  if (ruta === '/evaluaciones') return consultor ? EVALUACIONES_CONSULTOR : EVALUACIONES
  if (/^\/evaluaciones\/\d+$/.test(ruta)) return consultor ? LISTA_CONSULTOR : LISTA
  if (ruta === '/tablero') return TABLERO
  if (ruta === '/reportes') return REPORTES
  if (ruta === '/admin')
    return new URLSearchParams(busqueda).get('seccion') === 'contenido'
      ? ADMIN_CONTENIDO
      : ADMIN_USUARIOS
  return null
}
