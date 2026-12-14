import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  ClipboardCheck,
  FileBarChart,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  X,
} from 'lucide-react'
import { ROLE_LABELS } from '@iso/shared'
import { useAuth } from '../context/AuthContext'
import { Tutorial } from './Tutorial'
import { guiaDeRuta } from './tutorialPasos'

const links = [
  { to: '/', label: 'Biblioteca', icon: BookOpen },
  { to: '/evaluaciones', label: 'Evaluaciones', icon: ClipboardCheck },
  { to: '/tablero', label: 'Tablero', icon: LayoutDashboard },
  { to: '/reportes', label: 'Reportes', icon: FileBarChart },
  { to: '/admin', label: 'Administración', icon: Settings, adminOnly: true },
]

function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return []
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((element) => getComputedStyle(element).display !== 'none')
}

export function Layout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia('(min-width: 768px)').matches)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const asideRef = useRef<HTMLElement>(null)
  const wasOpenRef = useRef(false)
  const { user, logout, isAdmin } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)')
    const handleChange = () => setIsDesktop(media.matches)
    media.addEventListener('change', handleChange)
    return () => media.removeEventListener('change', handleChange)
  }, [])

  useEffect(() => {
    if (isDesktop) {
      if (open) setOpen(false)
      wasOpenRef.current = false
      return
    }
    if (open) {
      wasOpenRef.current = true
      const focusables = getFocusableElements(asideRef.current)
      ;(focusables[0] ?? asideRef.current)?.focus()
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false
      toggleRef.current?.focus()
    }
  }, [open, isDesktop])

  useEffect(() => {
    if (!open || isDesktop) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        return
      }
      if (event.key !== 'Tab') return
      const focusables = getFocusableElements(asideRef.current)
      if (focusables.length === 0) {
        event.preventDefault()
        asideRef.current?.focus()
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement
      if (event.shiftKey) {
        if (active === first || !asideRef.current?.contains(active)) {
          event.preventDefault()
          last.focus()
        }
      } else if (active === last || !asideRef.current?.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, isDesktop])

  // El tutorial guía la sección abierta; se cierra al cambiar de página.
  const location = useLocation()
  const guia = guiaDeRuta(location.pathname, location.search, user?.rol)
  const [tutorial, setTutorial] = useState(false)
  useEffect(() => setTutorial(false), [location.pathname])
  const iniciarTutorial = () => {
    setOpen(false)
    setTutorial(true)
  }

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
        inert={open && !isDesktop}
        aria-hidden={open && !isDesktop}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-editorial focus:bg-paper focus:px-4 focus:py-2"
      >
        Saltar al contenido principal
      </a>
      <header
        inert={open && !isDesktop}
        aria-hidden={open && !isDesktop}
        className="fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between border-b border-line bg-paper/95 px-4 backdrop-blur md:hidden"
      >
        <button
          ref={toggleRef}
          type="button"
          className="inline-flex min-h-11 items-center gap-2 px-2"
          aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={open}
          aria-controls="menu-navegacion"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
          <span className="font-display text-xl">ISO‑Guía 29110</span>
        </button>
        <button
          type="button"
          onClick={iniciarTutorial}
          disabled={!guia}
          aria-label="Ver el tutorial de esta sección"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-editorial border border-line px-3 text-sm disabled:opacity-40"
        >
          <GraduationCap size={18} aria-hidden="true" /> Tutorial
        </button>
      </header>

      <aside
        id="menu-navegacion"
        ref={asideRef}
        tabIndex={-1}
        role={!isDesktop && open ? 'dialog' : undefined}
        aria-modal={!isDesktop && open ? true : undefined}
        aria-label={!isDesktop && open ? 'Menú de navegación' : undefined}
        inert={!open && !isDesktop}
        aria-hidden={!open && !isDesktop}
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-line bg-paper px-5 py-6 transition-transform md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="mb-10 flex items-start justify-between gap-2 border-b border-line pb-6">
          <div>
            <p className="font-display text-2xl leading-none">ISO‑Guía</p>
            <p className="mt-1 text-xs tracking-[0.3em] text-accent">29110</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Cerrar menú"
            className="inline-flex size-11 items-center justify-center text-ink-soft hover:text-ink md:hidden"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {nav}
        {isDesktop && (
          <button
            type="button"
            data-tour="tutorial"
            onClick={iniciarTutorial}
            disabled={!guia}
            className="mt-6 inline-flex min-h-11 items-center gap-3 rounded-editorial border border-accent/40 bg-accent-wash px-3 text-sm font-medium text-ink hover:border-accent disabled:opacity-40"
          >
            <GraduationCap size={17} aria-hidden="true" className="text-accent" />
            Tutorial de esta sección
          </button>
        )}
        <div className="mt-auto border-t border-line pt-5">
          <p className="text-sm font-medium">{user?.nombre}</p>
          <p data-tour="rol" className="label-caps mt-1">
            {user ? ROLE_LABELS[user.rol] : ''}
          </p>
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
        inert={open && !isDesktop}
        aria-hidden={open && !isDesktop}
        className="min-h-dvh px-4 pt-20 pb-16 md:ml-64 md:px-10 md:pt-10"
      >
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>

      {tutorial && guia && (
        <Tutorial
          key={location.pathname + location.search}
          titulo={guia.titulo}
          pasos={guia.pasos}
          onCerrar={() => setTutorial(false)}
        />
      )}
    </div>
  )
}
