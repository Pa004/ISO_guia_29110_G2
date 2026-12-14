// Gestión de usuarios: tabla con búsqueda y formulario en ventana modal.
import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import {
  ROLE_LABELS,
  ROLES,
  unirEspacios,
  validarContrasena,
  validarNombrePersona,
  type Role,
  type Usuario,
} from '@iso/shared'
import { api } from '../../lib/api'
import { Modal } from '../Modal'
import { useAuth } from '../../context/AuthContext'
import { Paginacion, paginar } from '../Paginacion'
import { mensajeDeError, type AccionesAdmin } from './tipos'
import { Campo, useValidacion } from './formularios'

const DESCRIPCION_ROL: Record<Role, string> = {
  administrador: 'Gestiona usuarios y contenido normativo',
  evaluador: 'Registra organizaciones y evaluaciones',
  consultor: 'Solo consulta y exporta reportes',
}

const VACIO = { nombre: '', correo: '', contrasena: '', rol: 'evaluador' as Role }

export function UsuariosAdmin({ acciones }: { acciones: AccionesAdmin }) {
  const { user } = useAuth()
  const [usuarios, setUsuarios] = useState<Usuario[] | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [pagina, setPagina] = useState(1)
  // null: formulario cerrado; 0: crear; otro número: id del usuario que se edita.
  const [editandoId, setEditandoId] = useState<number | null>(null)
  const [campos, setCampos] = useState(VACIO)

  const cargar = () => {
    api<Usuario[]>('/api/admin/usuarios')
      .then(setUsuarios)
      .catch((cause: unknown) => acciones.fallar(mensajeDeError(cause, 'Error al cargar usuarios')))
  }

  useEffect(cargar, [])

  const filtrados = useMemo(() => {
    const termino = busqueda.trim().toLowerCase()
    return (usuarios ?? []).filter((item) =>
      `${item.nombre} ${item.correo} ${ROLE_LABELS[item.rol as Role] ?? item.rol}`
        .toLowerCase()
        .includes(termino),
    )
  }, [usuarios, busqueda])
  const { visibles, paginas, actual, inicio } = paginar(filtrados, pagina)

  const abrir = (usuario?: Usuario) => {
    setEditandoId(usuario?.id ?? 0)
    setCampos(
      usuario
        ? {
            nombre: usuario.nombre,
            correo: usuario.correo,
            contrasena: '',
            rol: usuario.rol as Role,
          }
        : VACIO,
    )
  }

  return (
    <div>
      <p className="mb-5 max-w-3xl text-sm text-ink-soft">
        Cuentas que pueden entrar al sistema. El rol decide qué puede hacer cada persona:
        administrador, evaluador o consultor.
      </p>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft"
            size={16}
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Buscar usuario"
            placeholder="Buscar nombre, correo o rol"
            className="field pl-9"
            value={busqueda}
            onChange={(event) => {
              setBusqueda(event.target.value)
              setPagina(1)
            }}
          />
        </div>
        <button
          type="button"
          data-tour="nuevo-usuario"
          className="button-primary"
          onClick={() => abrir()}
        >
          <Plus size={16} aria-hidden="true" /> Nuevo usuario
        </button>
      </div>

      {editandoId !== null && (
        <FormularioUsuario
          key={editandoId}
          id={editandoId}
          inicial={campos}
          propio={editandoId === user?.id}
          acciones={acciones}
          onCerrar={() => setEditandoId(null)}
          onGuardado={() => {
            setEditandoId(null)
            cargar()
          }}
        />
      )}

      <div
        className="card overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-label="Tabla de usuarios"
      >
        {usuarios === null ? (
          <p className="text-sm text-ink-soft" role="status">
            Cargando usuarios…
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wider text-ink-soft">
                <th scope="col" className="pb-3 pr-4">
                  Nombre
                </th>
                <th scope="col" className="pb-3 pr-4">
                  Correo
                </th>
                <th scope="col" className="pb-3 pr-4">
                  Rol
                </th>
                <th scope="col" className="pb-3 text-right">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visibles.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-ink-soft">
                    Ningún usuario coincide con la búsqueda.
                  </td>
                </tr>
              )}
              {visibles.map((item) => (
                <tr key={item.id}>
                  <td className="py-3 pr-4 font-medium">
                    {item.nombre}
                    {item.id === user?.id && (
                      <span className="ml-2 text-xs font-normal text-ink-soft">(tu cuenta)</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-ink-soft">{item.correo}</td>
                  <td className="py-3 pr-4">
                    {ROLE_LABELS[item.rol as Role] ?? item.rol}
                    <span className="block text-xs text-ink-soft">
                      {DESCRIPCION_ROL[item.rol as Role]}
                    </span>
                  </td>
                  <td className="py-3">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        className="inline-flex size-11 items-center justify-center text-ink-soft hover:text-accent"
                        aria-label={`Editar usuario ${item.nombre}`}
                        onClick={() => abrir(item)}
                      >
                        <Pencil size={15} aria-hidden="true" />
                      </button>
                      {item.id !== user?.id && (
                        <button
                          type="button"
                          className="inline-flex size-11 items-center justify-center text-ink-soft hover:text-danger"
                          aria-label={`Eliminar usuario ${item.nombre}`}
                          onClick={() =>
                            acciones.pedirBorrado({
                              url: `/api/admin/usuarios/${item.id}`,
                              titulo: `Eliminar el usuario ${item.nombre}`,
                              detalle: [],
                              alTerminar: cargar,
                            })
                          }
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Paginacion
          etiqueta="Paginación de usuarios"
          unidad="usuarios"
          total={filtrados.length}
          inicio={inicio}
          mostrados={visibles.length}
          pagina={actual}
          paginas={paginas}
          onCambiar={setPagina}
        />
      </div>
    </div>
  )
}

function FormularioUsuario({
  id,
  inicial,
  propio,
  acciones,
  onCerrar,
  onGuardado,
}: {
  id: number
  inicial: typeof VACIO
  propio: boolean
  acciones: AccionesAdmin
  onCerrar: () => void
  onGuardado: () => void
}) {
  const [campos, setCampos] = useState(inicial)
  const [guardando, setGuardando] = useState(false)
  const validacion = useValidacion()
  const creando = id === 0
  const errores = {
    nombre: validarNombrePersona(campos.nombre),
    correo: /^[^s@]+@[^s@]+.[^s@]{2,}$/.test(campos.correo.trim())
      ? null
      : 'Escribe un correo válido, p. ej. nombre@dominio.com',
    // Al editar, la contraseña vacía conserva la actual.
    contrasena: !creando && campos.contrasena === '' ? null : validarContrasena(campos.contrasena),
  }

  const guardar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (guardando || !validacion.intentar(event, Object.values(errores))) return
    setGuardando(true)
    const cuerpo = { ...campos, nombre: unirEspacios(campos.nombre), correo: campos.correo.trim() }
    try {
      await api(creando ? '/api/admin/usuarios' : `/api/admin/usuarios/${id}`, {
        method: creando ? 'POST' : 'PUT',
        body: JSON.stringify(cuerpo),
      })
      acciones.avisar(
        creando ? `Usuario ${cuerpo.nombre} creado` : `Usuario ${cuerpo.nombre} actualizado`,
      )
      onGuardado()
    } catch (cause) {
      acciones.fallar(mensajeDeError(cause, 'No se pudo guardar el usuario'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      titulo={creando ? 'Nuevo usuario' : `Editar a ${inicial.nombre}`}
      descripcion="El rol decide qué puede hacer la persona dentro del sistema."
      onCerrar={onCerrar}
    >
      <form onSubmit={guardar} noValidate>
        <fieldset
          className="grid gap-4 sm:grid-cols-2"
          disabled={guardando}
          onBlur={validacion.alSalir}
        >
          <Campo
            id="usuario-nombre"
            etiqueta="Nombre y apellido"
            error={validacion.ver('usuario-nombre', errores.nombre)}
          >
            <input
              id="usuario-nombre"
              className="field"
              value={campos.nombre}
              onChange={(event) => setCampos({ ...campos, nombre: event.target.value })}
              placeholder="Ana Pérez"
              autoFocus
            />
          </Campo>
          <Campo
            id="usuario-correo"
            etiqueta="Correo"
            error={validacion.ver('usuario-correo', errores.correo)}
          >
            <input
              id="usuario-correo"
              type="email"
              className="field"
              value={campos.correo}
              onChange={(event) => setCampos({ ...campos, correo: event.target.value })}
              placeholder="nombre@dominio.com"
            />
          </Campo>
          <Campo
            id="usuario-contrasena"
            etiqueta={creando ? 'Contraseña' : 'Nueva contraseña (opcional)'}
            error={validacion.ver('usuario-contrasena', errores.contrasena)}
            ayuda={
              creando
                ? 'Mínimo 8 caracteres, con letras y números'
                : 'Déjala vacía para conservar la actual'
            }
          >
            <input
              id="usuario-contrasena"
              type="password"
              className="field"
              value={campos.contrasena}
              onChange={(event) => setCampos({ ...campos, contrasena: event.target.value })}
              autoComplete="new-password"
            />
          </Campo>
          <Campo
            id="usuario-rol"
            etiqueta="Rol"
            ayuda={propio ? 'No puedes cambiar tu propio rol.' : undefined}
          >
            <select
              id="usuario-rol"
              className="field"
              value={campos.rol}
              onChange={(event) => setCampos({ ...campos, rol: event.target.value as Role })}
              disabled={propio}
            >
              {ROLES.map((rol) => (
                <option key={rol} value={rol}>
                  {ROLE_LABELS[rol]} — {DESCRIPCION_ROL[rol]}
                </option>
              ))}
            </select>
          </Campo>
          <div className="mt-2 flex flex-wrap justify-end gap-3 border-t border-line pt-4 sm:col-span-2">
            <button type="button" className="button-secondary" onClick={onCerrar}>
              Cancelar
            </button>
            <button type="submit" className="button-primary">
              {guardando ? 'Guardando…' : creando ? 'Crear usuario' : 'Guardar cambios'}
            </button>
          </div>
        </fieldset>
      </form>
    </Modal>
  )
}
