// Rutas de la interfaz. Protected exige sesión y, cuando se indica, el rol necesario para la página.
import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { Layout } from './components/Layout'
import { Login } from './pages/Login'
import { Biblioteca } from './pages/Biblioteca'
import { FichaNorma } from './pages/FichaNorma'
import { Evaluaciones } from './pages/Evaluaciones'
import { NuevaEvaluacion } from './pages/NuevaEvaluacion'
import { EvaluacionDetalle } from './pages/EvaluacionDetalle'
import { Tablero } from './pages/Tablero'
import { Reportes } from './pages/Reportes'
import { Admin } from './pages/Admin'
import { Route, Routes } from 'react-router-dom'

// La API valida los permisos; estas guardas solo evitan mostrar pantallas que el rol no puede usar.
function Protected({
  children,
  requires,
}: {
  children: ReactNode
  requires?: 'escritura' | 'administrador'
}) {
  const { user, loading, canWrite, isAdmin } = useAuth()
  if (loading)
    return (
      <div className="p-10 text-ink-soft" role="status">
        Cargando…
      </div>
    )
  if (!user) return <Navigate to="/login" replace />
  if (requires === 'administrador' && !isAdmin) return <Navigate to="/" replace />
  if (requires === 'escritura' && !canWrite) return <Navigate to="/evaluaciones" replace />
  return <Layout>{children}</Layout>
}

export function App() {
  const { user, loading } = useAuth()
  if (loading)
    return (
      <div className="p-10 text-ink-soft" role="status">
        Cargando…
      </div>
    )

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route
        path="/"
        element={
          <Protected>
            <Biblioteca />
          </Protected>
        }
      />
      <Route
        path="/normas/:id"
        element={
          <Protected>
            <FichaNorma />
          </Protected>
        }
      />
      <Route
        path="/evaluaciones"
        element={
          <Protected>
            <Evaluaciones />
          </Protected>
        }
      />
      <Route
        path="/evaluaciones/nueva/:normaId"
        element={
          <Protected requires="escritura">
            <NuevaEvaluacion />
          </Protected>
        }
      />
      <Route
        path="/evaluaciones/:id"
        element={
          <Protected>
            <EvaluacionDetalle />
          </Protected>
        }
      />
      <Route
        path="/tablero"
        element={
          <Protected>
            <Tablero />
          </Protected>
        }
      />
      <Route
        path="/reportes"
        element={
          <Protected>
            <Reportes />
          </Protected>
        }
      />
      <Route
        path="/admin"
        element={
          <Protected requires="administrador">
            <Admin />
          </Protected>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
