# DESIGN.md — Dirección estética Editorial / Magazine

## Decisión

Una sola dirección para todo el sistema: **Editorial / Magazine**. El producto es una guía digital, no un panel administrativo genérico. La interfaz se comporta como un libro técnico: índice lateral, capítulos, números de parte protagonistas y notas al pie con las fuentes.

## Tipografía

- Display: **Instrument Serif** (títulos, números de norma, cifras del tablero).
- Cuerpo e interfaz: **Geist Variable** (labels, tablas, botones).
- Dos fuentes, máximo. Nunca Inter por inercia.

## Color (oklch)

| Rol | Token | Valor |
|---|---|---|
| Papel / superficie | `--color-paper` | `oklch(0.975 0.012 85)` |
| Papel secundario | `--color-paper-deep` | `oklch(0.945 0.018 85)` |
| Tinta | `--color-ink` | `oklch(0.23 0.025 250)` |
| Tinta suave | `--color-ink-soft` | `oklch(0.46 0.02 250)` |
| Acento | `--color-accent` | `oklch(0.57 0.19 38)` — vermilión |
| Lavado de acento | `--color-accent-wash` | `oklch(0.95 0.045 38)` |
| Línea | `--color-line` | `oklch(0.86 0.012 85)` |

Los colores de estado (éxito, aviso, riesgo) son una excepción semántica y se usan solo en badges e indicadores, nunca como fondos grandes.

## Sistema

- Spacing: escala de 4 pt (4, 8, 12, 16, 24, 32, 48, 64, 96). Sin valores arbitrarios.
- Radio: `4px` en todos los componentes (token `--radius-editorial`).
- Sombras: una sola nivelación para tarjetas, `0 2px 10px oklch(0.4 0.06 250 / 0.06)`.
- Jerarquía: H1 > H2 > Cuerpo > Meta. Nunca dos niveles iguales consecutivos.
- Bordes: líneas de 1 px en vez de sombras para separar secciones.

## Elementos distintivos

- Mapa de la familia en SVG: nodos agrupados por tipo de documento, clicables hacia la ficha.
- Ficha de norma tipo «spread»: número de parte en serif muy grande, sumario lateral pegajoso y bloque de fuentes al final.
- Lista de verificación con control segmentado de cuatro estados, barra de avance y anillo de cumplimiento.
- Tablero con gráficos y tabla de brechas; historial como línea de tiempo.
- Navegación lateral fija en escritorio; cabecera compacta en móvil.

## Reglas anti-slop

Sin degradados púrpura, sin gradientes en texto, sin emojis, sin iconos de más de una librería (lucide-react), sin tarjetas dentro de tarjetas, sin `shadow-lg` por defecto, sin animaciones en más del 20 % de los elementos. Todo movimiento respeta `prefers-reduced-motion`.
