import { useState, type ReactNode } from 'react'
import { MotionConfig } from 'motion/react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router'
import { Account, NewPassword, Recover, SignIn, SignUp } from './auth/pages'
import { supabaseAuth, type AuthService } from './auth/service'
import { useSession } from './auth/useSession'
import { supabase } from './lib/supabase'
import { useKeyApp } from './useKeyApp'
import { AppView } from './ui/AppView'
import { PageShell } from './ui/PageShell'
import type { Mode } from './ui/shared'

const KEY_MODE = 'identificador:modo'
const defaultAuth = supabase ? supabaseAuth(supabase) : null

/** Modo guardado; si no hay, el del sistema. */
function initialMode(): Mode {
  const saved = localStorage.getItem(KEY_MODE)
  if (saved === 'light' || saved === 'dark') return saved
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function Shell({ auth }: { auth: AuthService | null }) {
  const app = useKeyApp()
  const session = useSession(auth)
  const { pathname } = useLocation()
  const [mode, setMode] = useState<Mode>(initialMode)

  const changeMode = (next: Mode) => {
    setMode(next)
    localStorage.setItem(KEY_MODE, next)
  }

  const accountLink = auth ? (
    <Link className="btn" to={session.profile ? '/cuenta' : '/entrar'}>
      {session.profile ? 'Mi cuenta' : 'Iniciar sesión'}
    </Link>
  ) : null
  const view = <AppView app={app} mode={mode} onModeChange={changeMode} account={accountLink} />
  const page = (children: ReactNode) => (
    <PageShell mode={mode} onModeChange={changeMode}>
      {children}
    </PageShell>
  )

  // Sin Supabase configurado solo se trabaja en desarrollo; una versión publicada no se abre sin cuentas.
  if (!auth && import.meta.env.PROD) return page(<p className="fa-card">El servicio no está configurado.</p>)

  const loading = session.profile === undefined
  /** Páginas que exigen sesión. */
  const guarded = (children: ReactNode) => {
    if (!auth) return children
    if (loading) return page(<p className="fa-card">Cargando…</p>)
    if (!session.profile) return <Navigate to="/entrar" state={{ from: pathname }} replace />
    return children
  }

  return (
    <MotionConfig reducedMotion="user">
      <Routes>
        <Route path="/identificar" element={guarded(view)} />
        {auth && (
          <>
            <Route path="/entrar" element={page(loading ? null : <SignIn session={session} />)} />
            <Route path="/registro" element={page(<SignUp auth={auth} />)} />
            <Route path="/recuperar" element={page(<Recover auth={auth} />)} />
            <Route
              path="/nueva-contrasena"
              element={page(loading ? null : <NewPassword auth={auth} profile={session.profile ?? null} />)}
            />
            <Route
              path="/cuenta"
              element={guarded(
                session.profile ? page(<Account profile={session.profile} onSignOut={session.signOut} />) : null,
              )}
            />
          </>
        )}
        <Route path="*" element={view} />
      </Routes>
    </MotionConfig>
  )
}

export default function App({ auth = defaultAuth }: { auth?: AuthService | null }) {
  return (
    <BrowserRouter>
      <Shell auth={auth} />
    </BrowserRouter>
  )
}
