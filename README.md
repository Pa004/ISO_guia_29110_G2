# ISO‑Guía 29110

Biblioteca digital, listas de verificación y tablero de estado de aplicación de la familia ISO/IEC 29110. Proyecto final del parcial 2 de Aseguramiento de la Calidad del Software (ESPE).

## Requisitos previos

- Node.js 24.22.1 o superior (verificado; `node:sqlite` requiere Node 22.13+).
- npm 12.2.1 o superior.
- Navegador moderno con soporte de `dialog`, `fetch` y CSS moderno.

Sin GPU, sin bases de datos externas y sin servicios de pago.

## Instalación

```powershell
git clone https://github.com/Pa004/ISO_guia_29110_G2.git
cd ISO_guia_29110_G2
npm install
npm run seed
npm run dev
```

Abre `http://127.0.0.1:5173`. El backend queda en `http://127.0.0.1:3000` y el proxy de Vite reenvía `/api`.

## Producción local

```powershell
npm run build
npm start
```

`npm start` sirve la interfaz compilada desde `apps/web/dist` en `http://127.0.0.1:3000`.

## Usuarios de prueba

La siembra crea cuentas locales para los roles de administrador, evaluador y consultor. Para una instalación de prueba local, consulta la [configuración de la semilla](apps/api/src/seed.ts). En un entorno compartido, pide el acceso a la persona que lo administra.

La organización de ejemplo es **MicroTec** (6 personas, perfil Básico) y viene con una evaluación de la guía `29110-5-1-2`.

## Variables de entorno

Copia `.env.example` a `.env` si necesitas cambiar los valores. Ningún valor real debe versionarse.

| Variable | Descripción | Valor por defecto |
|---|---|---|
| `PORT` | Puerto del backend | `3000` |
| `DB_PATH` | Ruta del archivo SQLite | `data/iso29110.db` |
| `SESSION_SECRET` | Secreto de las sesiones firmadas | valor de desarrollo |

## Estructura

```
apps/api/src/       servidor Fastify, rutas, servicios y repositorio SQLite
apps/web/src/       interfaz React (biblioteca, fichas, checklist, tablero, reportes, administración)
packages/shared/    tipos, esquemas Zod, constantes y cálculo compartidos
content/            contenido normativo en JSON, editable sin recompilar
docs/               informe técnico y manuales (HTML imprimible)
evidencias/         productos de GP e IS del Perfil Básico
reporte_evaluacion/ reporte generado por el propio sistema
tests/              pruebas de cálculo y API
```

## Contenido editable

Edita `content/familias/iso-iec-29110.json` y ejecuta `npm run seed`. Los cambios se aplican sin recompilar. Revisa `content/README.md` para los campos y valores permitidos.

Desde **Administración** puedes registrar nuevas familias (ISO 9001, ISO/IEC 25010) y asignarlas a las normas, sin modificar el código. Los archivos de evidencia se guardan en `data/evidencias` (PDF, imágenes, DOCX, XLSX o TXT, máximo 5 MB) y se sirven desde `/api/evidencias/`.

## Pruebas y calidad

```powershell
npm test
npm run lint
```

Las 17 pruebas cubren la fórmula `(C + 0,5·P)/(T − NA)·100`, los cinco estados, el caso «No aplicable», el control de acceso por rol, el guardado de respuestas, la carga de evidencias, el registro de familias y la generación de PDF/XLSX.

Verificado el 2026-12-13: carga de ficha y lista de verificación con medianas de 234,9 ms y 216,7 ms (CP-29); el 2026-12-06: cero violaciones de axe-core con reglas WCAG 2.0/2.1/2.2 A y AA en biblioteca, ficha, checklist y tablero, e instalación reproducible en un clon fresco (`npm ci`, `npm run seed`, `npm run build`, servidor activo en el puerto 3100). `docs/presentacion.pdf` y `docs/guion_demo.pdf` contienen la exposición y el guion de 10 minutos.

## Notas

- `node:sqlite` está en etapa «release candidate» en Node 24; la API usada (`DatabaseSync`) es estable en la práctica y no requiere módulos nativos compilados.
- El botón de acceso a normas enlaza a la ficha oficial de ISO. El sistema no guarda ni redistribuye documentos protegidos.
- Los documentos de `docs/` y `evidencias/` están en HTML con estilo APA 7; se imprimen a PDF desde el navegador o con el script `npm run pdf:docs`.
