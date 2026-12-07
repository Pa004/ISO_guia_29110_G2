# Contenido semilla

`familias/iso-iec-29110.json` contiene un único objeto `FamiliaSeed`: la familia ISO/IEC 29110 y sus 14 documentos. Cada documento incluye su ficha descriptiva y listas de verificación con productos esperados y roles.

## Estructura

- `codigo`, `nombre`, `descripcion`: identificación general de la familia.
- `normas[]`: un objeto por documento de la serie, ordenado según `orden`.
- Cada norma tiene `apartados[]`, y cada apartado tiene `items[]`.

## Campos principales

| Campo | Significado |
| --- | --- |
| `codigo` | Identificador de la norma, apartado o ítem; debe ser único en su nivel. |
| `titulo`, `tituloResumido` | Título oficial de la ficha ISO y nombre corto para la interfaz. |
| `edicion`, `anio` | Edición publicada y año entero de publicación. |
| `tipo`, `grupo` | Naturaleza del documento y bloque al que pertenece. |
| `audiencia`, `proposito`, `introduccion` | Texto descriptivo redactado en español; la introducción lleva de 2 a 3 párrafos separados por `\n\n`. |
| `fuentes`, `contenidoPrincipal`, `perfilesRelacionados`, `normasVinculadas` | Arreglos de cadenas; las fuentes usan formato APA 7. |
| `enlaceOficial`, `acceso` | URL de la ficha ISO y modalidad de acceso. |
| `apartados[]`, `items[]` | Arreglos de objetos con `codigo`, `nombre` o `enunciado`, y `orden`. |
| `enunciado`, `productoEsperado`, `rolResponsable` | Criterio verificable, evidencia que lo demuestra y rol que lo ejecuta. |

Valores permitidos:

- `grupo`: `vision-general`, `perfiles`, `evaluacion-certificacion`, `guias`.
- `acceso`: `gratuito`, `pago`, `institucional`.
- `tipo`: `Norma`, `Informe técnico`, `Guía`, `Especificación`.

## Edición y aplicación

Edita el JSON directamente: sin comentarios, sin comas finales y con claves entre comillas dobles. Mantén `orden` correlativo desde 1 dentro de cada nivel y códigos únicos.

Los cambios se aplican desde la raíz del proyecto con `npm run seed`, sin necesidad de recompilar: el script lee este archivo y actualiza la base de datos.
