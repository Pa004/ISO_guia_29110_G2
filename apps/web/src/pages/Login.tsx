import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ErrorMessage } from '../components/ui'

export function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [correo, setCorreo] = useState('admin@isoguia.local')
  const [contrasena, setContrasena] = useState('Admin1234')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await login(correo, contrasena)
      navigate('/')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo iniciar sesión')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-dvh md:grid-cols-2">
      <section className="flex flex-col justify-between border-r border-line bg-paper-deep px-8 py-12 md:px-16">
        <div>
          <p className="label-caps">Universidad de las Fuerzas Armadas ESPE</p>
          <p className="mt-10 font-display text-6xl leading-[0.95] md:text-7xl">
            ISO‑Guía
            <br />
            <span className="text-accent">29110</span>
          </p>
          <p className="mt-8 max-w-md text-lg leading-relaxed text-ink-soft">
            Biblioteca digital, listas de verificación y tablero de estado de aplicación de la
            familia ISO/IEC 29110.
          </p>
        </div>
        <p className="mt-16 text-xs text-ink-soft">
          Aseguramiento de la Calidad del Software · Proyecto final parcial 2
        </p>
      </section>

      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <h1 className="mb-2 text-3xl">Ingreso al sistema</h1>
          <p className="mb-8 text-sm text-ink-soft">Usa una de las cuentas de demostración.</p>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="label-caps mb-2 block" htmlFor="correo">
                Correo
              </label>
              <input
                id="correo"
                type="email"
                className="field"
                value={correo}
                onChange={(event) => setCorreo(event.target.value)}
                required
              />
            </div>
            <div>
              <label className="label-caps mb-2 block" htmlFor="contrasena">
                Contraseña
              </label>
              <input
                id="contrasena"
                type="password"
                className="field"
                value={contrasena}
                onChange={(event) => setContrasena(event.target.value)}
                required
                minLength={8}
              />
            </div>
            {error && <ErrorMessage message={error} />}
            <button type="submit" className="button-primary w-full" disabled={busy}>
              {busy ? 'Ingresando…' : 'Ingresar'}
            </button>
          </form>
          <div className="mt-8 border-t border-line pt-5 text-xs leading-6 text-ink-soft">
            <p className="label-caps mb-2">Usuarios de prueba</p>
            <p>admin@isoguia.local · Admin1234</p>
            <p>evaluador@isoguia.local · Evaluador1234</p>
            <p>consultor@isoguia.local · Consultor1234</p>
          </div>
        </div>
      </section>
    </div>
  )
}
