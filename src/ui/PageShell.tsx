import type { ReactNode } from 'react'
import { Link } from 'react-router'
import '@fontsource-variable/figtree/wght.css'
import './ui.css'
import { COPY, type Mode } from './shared'
import { ThemeSwitch } from './ThemeSwitch'

/** Marco de las páginas de cuenta: mismo encabezado y tema que el identificador. */
export function PageShell({
  mode,
  onModeChange,
  children,
}: {
  mode: Mode
  onModeChange: (mode: Mode) => void
  children: ReactNode
}) {
  return (
    <div className="fa" data-mode={mode}>
      <header className="fa-bar">
        <h1>
          <Link className="fa-title" to="/">
            {COPY.appName}
          </Link>
        </h1>
        <ThemeSwitch mode={mode} onChange={onModeChange} />
      </header>
      {children}
    </div>
  )
}
