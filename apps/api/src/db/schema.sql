PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS familia (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  descripcion TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS norma (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  familia_id INTEGER NOT NULL REFERENCES familia(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL UNIQUE,
  titulo TEXT NOT NULL,
  titulo_resumido TEXT NOT NULL,
  edicion TEXT NOT NULL,
  anio INTEGER NOT NULL,
  tipo TEXT NOT NULL,
  grupo TEXT NOT NULL,
  audiencia TEXT NOT NULL,
  proposito TEXT NOT NULL,
  introduccion TEXT NOT NULL,
  fuentes TEXT NOT NULL,
  contenido_principal TEXT NOT NULL,
  perfiles_relacionados TEXT NOT NULL,
  normas_vinculadas TEXT NOT NULL,
  enlace_oficial TEXT NOT NULL,
  acceso TEXT NOT NULL,
  orden INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS apartado (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  norma_id INTEGER NOT NULL REFERENCES norma(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  nombre TEXT NOT NULL,
  orden INTEGER NOT NULL,
  UNIQUE (norma_id, codigo)
);

CREATE TABLE IF NOT EXISTS item (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  apartado_id INTEGER NOT NULL REFERENCES apartado(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  enunciado TEXT NOT NULL,
  producto_esperado TEXT NOT NULL,
  rol_responsable TEXT NOT NULL,
  orden INTEGER NOT NULL,
  UNIQUE (apartado_id, codigo)
);

CREATE TABLE IF NOT EXISTS organizacion (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  numero_personas INTEGER NOT NULL,
  perfil_objetivo TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evaluacion (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organizacion_id INTEGER NOT NULL REFERENCES organizacion(id) ON DELETE CASCADE,
  norma_id INTEGER NOT NULL REFERENCES norma(id) ON DELETE CASCADE,
  fecha TEXT NOT NULL,
  evaluador TEXT NOT NULL,
  porcentaje REAL NOT NULL DEFAULT 0,
  estado TEXT NOT NULL DEFAULT 'no-iniciado',
  observaciones TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS respuesta (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  evaluacion_id INTEGER NOT NULL REFERENCES evaluacion(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES item(id) ON DELETE CASCADE,
  valor TEXT NOT NULL,
  observacion TEXT NOT NULL DEFAULT '',
  responsable TEXT NOT NULL DEFAULT '',
  fecha TEXT NOT NULL,
  origen TEXT NOT NULL DEFAULT 'manual',
  propuesta TEXT,
  revisado_por TEXT NOT NULL DEFAULT '',
  UNIQUE (evaluacion_id, item_id)
);

CREATE TABLE IF NOT EXISTS evidencia (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  respuesta_id INTEGER NOT NULL REFERENCES respuesta(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  ruta TEXT NOT NULL,
  descripcion TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS usuario (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  correo TEXT NOT NULL UNIQUE,
  rol TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS historial (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  evaluacion_id INTEGER NOT NULL REFERENCES evaluacion(id) ON DELETE CASCADE,
  fecha TEXT NOT NULL,
  porcentaje REAL NOT NULL,
  estado TEXT NOT NULL,
  snapshot TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trabajador (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organizacion_id INTEGER NOT NULL REFERENCES organizacion(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  puesto TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS accion_correctiva (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  evaluacion_id INTEGER NOT NULL REFERENCES evaluacion(id) ON DELETE CASCADE,
  respuesta_id INTEGER NOT NULL REFERENCES respuesta(id) ON DELETE CASCADE,
  trabajador_id INTEGER NOT NULL REFERENCES trabajador(id) ON DELETE RESTRICT,
  estado TEXT NOT NULL DEFAULT 'pendiente',
  fecha_limite TEXT NOT NULL,
  comentario TEXT NOT NULL DEFAULT '',
  creada_por TEXT NOT NULL,
  fecha_creacion TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS accion_evento (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  accion_id INTEGER NOT NULL REFERENCES accion_correctiva(id) ON DELETE CASCADE,
  fecha TEXT NOT NULL,
  tipo TEXT NOT NULL,
  detalle TEXT NOT NULL DEFAULT '',
  valor_anterior TEXT,
  valor_nuevo TEXT,
  actor TEXT NOT NULL,
  rol TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_norma_grupo ON norma(grupo);
CREATE INDEX IF NOT EXISTS idx_apartado_norma ON apartado(norma_id);
CREATE INDEX IF NOT EXISTS idx_item_apartado ON item(apartado_id);
CREATE INDEX IF NOT EXISTS idx_respuesta_evaluacion ON respuesta(evaluacion_id);
CREATE INDEX IF NOT EXISTS idx_historial_evaluacion ON historial(evaluacion_id);
CREATE INDEX IF NOT EXISTS idx_trabajador_organizacion ON trabajador(organizacion_id);
CREATE INDEX IF NOT EXISTS idx_accion_evaluacion ON accion_correctiva(evaluacion_id);
CREATE INDEX IF NOT EXISTS idx_accion_evento_accion ON accion_evento(accion_id);
