import type { ReactNode } from 'react'
import '@fontsource-variable/figtree/wght.css'
import './ui.css'
import { COPY, type Mode } from './shared'
import { ThemeSwitch } from './ThemeSwitch'

/** Pantalla principal. No necesita los datos de ninguna extensión. */
export function Home({
  mode,
  onModeChange,
  onIdentify,
  account,
}: {
  mode: Mode
  onModeChange: (mode: Mode) => void
  onIdentify: () => void
  account?: ReactNode
}) {
  return (
    <div className="fa" data-mode={mode}>
      <header className="fa-bar fa-bar-end">
        {account}
        <ThemeSwitch mode={mode} onChange={onModeChange} />
      </header>
      <main className="fa-home">
        <h1>{COPY.appName}</h1>
        <button className="btn btn-main big" onClick={onIdentify}>
          {COPY.identify}
        </button>
      </main>
    </div>
  )
}
