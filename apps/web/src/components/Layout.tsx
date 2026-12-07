import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  ClipboardCheck,
  FileBarChart,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  X,
} from 'lucide-react'
import { ROLE_LABELS } from '@iso/shared'
import { useAuth } from '../context/AuthContext'

const links = [
  { to: '/', label: 'Biblioteca', icon: BookOpen },
  { to: '/evaluaciones', label: 'Evaluaciones', icon: ClipboardCheck },
  { to: '/tablero', label: 'Tablero', icon: LayoutDashboard },
  { to: '/reportes', label: 'Reportes', icon: FileBarChart },
  { to: '/admin', label: 'Administración', icon: Settings, adminOnly: true },
]

export function Layout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia('(min-width: 768px)').matches)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const { user, logout, isAdmin } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)')
    const handleChange = () => setIsDesktop(media.matches)
    media.addEventListener('change', handleChange)
    return () => media.removeEventListener('change', handleChange)
  }, [])

  useEffect(() => {
    if (!open) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        toggleRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open])

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  const nav = (
    <nav aria-label="Navegación principal" className="flex flex-col gap-1">
      {links
        .filter((link) => !link.adminOnly || isAdmin)
        .map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              `flex min-h-11 items-center gap-3 rounded-editorial px-3 text-sm transition-colors ${
                isActive ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-paper-deep hover:text-ink'
              }`
            }
          >
            <Icon size={17} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
    </nav>
  )

  return (
    <div className="min-h-dvh">
      <a
        href="#contenido-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-editorial focus:bg-paper focus:px-4 focus:py-2"
      >
        Saltar al contenido principal
      </a>
      <header className="fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between border-b border-line bg-paper/95 px-4 backdrop-blur md:hidden">
        <button
          ref={toggleRef}
          type="button"
          className="inline-flex min-h-11 items-center gap-2 px-2"
          aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
          <span className="font-display text-xl">ISO‑Guía 29110</span>
        </button>
        <span className="label-caps">{user?.nombre}</span>
      </header>

      <aside
        inert={!open && !isDesktop}
        aria-hidden={!open && !isDesktop}
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-line bg-paper px-5 py-6 transition-transform md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="mb-10 border-b border-line pb-6">
          <p className="font-display text-2xl leading-none">ISO‑Guía</p>
          <p className="mt-1 text-xs tracking-[0.3em] text-accent">29110</p>
        </div>
        {nav}
        <div className="mt-auto border-t border-line pt-5">
          <p className="text-sm font-medium">{user?.nombre}</p>
          <p className="label-caps mt-1">{user ? ROLE_LABELS[user.rol] : ''}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm text-ink-soft hover:text-accent"
          >
            <LogOut size={16} aria-hidden="true" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {open && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Cerrar menú"
          className="fixed inset-0 z-40 bg-ink/30 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <main
        id="contenido-principal"
        className="min-h-dvh px-4 pt-20 pb-16 md:ml-64 md:px-10 md:pt-10"
      >
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  )
}
