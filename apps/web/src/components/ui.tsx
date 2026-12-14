// Componentes visuales pequeños compartidos por las páginas.
import type { ReactNode } from 'react'
import { APPLICATION_STATUSES, STATUS_LABELS, type ApplicationStatus } from '@iso/shared'

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const colors: Record<ApplicationStatus, string> = {
    'no-iniciado': 'border-line bg-paper-deep text-ink-soft',
    'en-inicio': 'border-warning/60 bg-warning/10 text-ink',
    'en-progreso': 'border-accent/60 bg-accent-wash text-ink',
    'casi-conforme': 'border-success/60 bg-success/10 text-ink',
    conforme: 'border-success bg-success/15 text-ink',
    'no-aplicable': 'border-line bg-paper text-ink-soft',
  }
  return (
    <span
      className={`inline-flex min-h-0 items-center rounded-editorial border px-2 py-1 text-[11px] font-semibold uppercase tracking-wider ${colors[status] ?? colors['no-iniciado']}`}
    >
      {STATUS_LABELS[status]}
    </span>
  )
}

export function StatusSelect({
  value,
  onChange,
}: {
  value: ApplicationStatus | ''
  onChange: (value: ApplicationStatus) => void
}) {
  return (
    <select
      className="field"
      aria-label="Filtrar por estado de aplicación"
      value={value}
      onChange={(event) => onChange(event.target.value as ApplicationStatus)}
    >
      <option value="">Todos los estados</option>
      {APPLICATION_STATUSES.map((status) => (
        <option key={status} value={status}>
          {STATUS_LABELS[status]}
        </option>
      ))}
    </select>
  )
}

export function ProgressRing({ value }: { value: number }) {
  const radius = 42
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - Math.min(Math.max(value, 0), 100) / 100)
  return (
    <div className="relative size-28 shrink-0">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={radius} fill="none" stroke="var(--color-line)" strokeWidth="7" />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-3xl text-ink">
        {value}%
      </span>
    </div>
  )
}

export function PageHeader({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string
  title: string
  children?: ReactNode
}) {
  return (
    <header className="mb-8 border-b border-line pb-6">
      <p className="label-caps mb-2">{eyebrow}</p>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-4xl leading-tight text-ink md:text-5xl">{title}</h1>
        {children}
      </div>
    </header>
  )
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="card text-center text-ink-soft" role="status">
      {message}
    </div>
  )
}

export function ErrorMessage({ message }: { message: string }) {
  return (
    <div
      className="rounded-editorial border border-danger/60 bg-danger/10 p-3 text-sm text-ink"
      role="alert"
    >
      {message}
    </div>
  )
}
