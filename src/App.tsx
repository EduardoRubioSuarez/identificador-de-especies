import { useEffect, useState, type ReactNode } from 'react'
import { MotionConfig } from 'motion/react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { Account, NewPassword, Recover, SignIn, SignUp } from './auth/pages'
import { supabaseAuth, type AuthService } from './auth/service'
import { useContent } from './auth/useContent'
import { useSession } from './auth/useSession'
import type { Dataset, Engine } from './engine/engine'
import { supabase } from './lib/supabase'
import { NO_PROGRESS, useKeyApp, useProgress } from './useKeyApp'
import { AppView } from './ui/AppView'
import { Home } from './ui/Home'
import { PageShell } from './ui/PageShell'
import type { Mode } from './ui/shared'

const KEY_MODE = 'identificador:modo'
const KEY_PATH = '/identificar'
const defaultAuth = supabase ? supabaseAuth(supabase) : null

/** Modo guardado; si no hay, el del sistema. */
function initialMode(): Mode {
  const saved = localStorage.getItem(KEY_MODE)
  if (saved === 'light' || saved === 'dark') return saved
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const NOTICES = {
  loading: 'Cargando…',
  locked: 'Tu cuenta no tiene una licencia activa para cangrejos.',
  error: 'No se pudieron cargar los datos. Revisa tu conexión y recarga.',
}

type Props = { auth?: AuthService | null; localData?: Dataset }

function KeyScreen({
  engine,
  progress,
  ...view
}: {
  engine: Engine
  progress: ReturnType<typeof useProgress>
  mode: Mode
  onModeChange: (mode: Mode) => void
  account: ReactNode
}) {
  const app = useKeyApp(engine, progress)
  return <AppView app={app} {...view} />
}

function Shell({ auth, localData }: { auth: AuthService | null; localData?: Dataset }) {
  const session = useSession(auth)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const progress = useProgress()
  const [mode, setMode] = useState<Mode>(initialMode)
  const content = useContent(auth, session.profile?.id, pathname === KEY_PATH, localData)

  // Al cambiar de cuenta o cerrar sesión no se hereda el recorrido anterior.
  const userId = session.profile?.id
  const [, setProgress] = progress
  useEffect(() => setProgress(NO_PROGRESS), [userId, setProgress])

  const changeMode = (next: Mode) => {
    setMode(next)
    localStorage.setItem(KEY_MODE, next)
  }

  const accountLink = auth ? (
    <Link className="btn" to={session.profile ? '/cuenta' : '/entrar'}>
      {session.profile ? 'Mi cuenta' : 'Iniciar sesión'}
    </Link>
  ) : null
  const page = (children: ReactNode) => (
    <PageShell mode={mode} onModeChange={changeMode}>
      {children}
    </PageShell>
  )
  const notice = (text: string) => page(<p className="fa-card">{text}</p>)

  // Sin Supabase configurado solo se trabaja en desarrollo; una versión publicada no se abre sin cuentas.
  if (!auth && !localData) return notice('El servicio no está configurado.')

  const loading = session.profile === undefined
  /** Páginas que exigen sesión. */
  const guarded = (children: ReactNode) => {
    if (!auth) return children
    if (loading) return notice('Cargando…')
    if (!session.profile) return <Navigate to="/entrar" state={{ from: pathname }} replace />
    return children
  }

  const keyScreen = () => {
    if (content.status === 'locked' && auth)
      return page(
        <p className="fa-card">
          {NOTICES.locked} <Link to="/cuenta">Canjea un código</Link>
        </p>,
      )
    if (content.status !== 'ready') return notice(NOTICES[content.status])
    return (
      <KeyScreen
        engine={content.engine}
        progress={progress}
        mode={mode}
        onModeChange={changeMode}
        account={accountLink}
      />
    )
  }

  const home = (
    <Home mode={mode} onModeChange={changeMode} onIdentify={() => navigate(KEY_PATH)} account={accountLink} />
  )

  return (
    <MotionConfig reducedMotion="user">
      <Routes>
        <Route path={KEY_PATH} element={guarded(session.profile || !auth ? keyScreen() : null)} />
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
                session.profile ? page(<Account profile={session.profile} groups={auth.groups} admin={auth.admin} onSignOut={session.signOut} />) : null,
              )}
            />
          </>
        )}
        <Route path="*" element={home} />
      </Routes>
    </MotionConfig>
  )
}

export default function App({ auth = defaultAuth, localData }: Props) {
  return (
    <BrowserRouter>
      <Shell auth={auth} localData={localData} />
    </BrowserRouter>
  )
}
