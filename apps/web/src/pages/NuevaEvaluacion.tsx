// Atajo desde la ficha: abre la evaluación existente de la norma o crea una para la primera organización.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { Evaluacion, Organizacion } from '@iso/shared'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { ErrorMessage } from '../components/ui'

export function NuevaEvaluacion() {
  const { normaId } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')

  useEffect(() => {
    let activo = true
    const preparar = async () => {
      const organizaciones = await api<Organizacion[]>('/api/organizaciones')
      if (organizaciones.length === 0) {
        navigate('/evaluaciones', { replace: true })
        return
      }
      const organizacionId = organizaciones[0]?.id as number
      const existentes = await api<Evaluacion[]>(
        `/api/evaluaciones?organizacionId=${organizacionId}&normaId=${normaId}`,
      )
      if (existentes[0]) {
        navigate(`/evaluaciones/${existentes[0].id}`, { replace: true })
        return
      }
      const creada = await api<{ id: number }>('/api/evaluaciones', {
        method: 'POST',
        body: JSON.stringify({
          organizacionId,
          normaId: Number(normaId),
          evaluador: user?.nombre ?? 'Evaluador',
        }),
      })
      navigate(`/evaluaciones/${creada.id}`, { replace: true })
    }
    preparar().catch((cause: unknown) => {
      if (activo)
        setError(cause instanceof Error ? cause.message : 'No se pudo preparar la evaluación')
    })
    return () => {
      activo = false
    }
  }, [normaId, user?.nombre, navigate])

  if (error) return <ErrorMessage message={error} />
  return (
    <p className="p-10 text-ink-soft" role="status">
      Preparando la lista de verificación…
    </p>
  )
}
