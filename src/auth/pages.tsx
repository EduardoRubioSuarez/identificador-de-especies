import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { AdminPanel } from '../admin/AdminPanel'
import type { AdminService } from '../admin/service'
import { Licenses } from '../groups/panels'
import type { GroupsService } from '../groups/service'
import type { AuthService, Profile, Role, SignUpRole } from './service'
import type { SessionState } from './useSession'

const MIN_PASSWORD = 8

/** Envía un formulario: bloquea el botón mientras tanto y muestra el error o el aviso de éxito. */
function AuthForm({
  title,
  action,
  onSubmit,
  children,
  footer,
}: {
  title: string
  action: string
  onSubmit: (data: Record<string, string>) => Promise<string | void>
  children: ReactNode
  footer?: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setBusy(true)
    setError('')
    try {
      setDone((await onSubmit(data)) ?? '')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="fa-card">
      <h2>{title}</h2>
      {done ? (
        <p role="status">{done}</p>
      ) : (
        <form onSubmit={submit}>
          {children}
          {error && (
            <p role="alert" className="fa-error">
              {error}
            </p>
          )}
          <button className="btn btn-main" disabled={busy}>
            {action}
          </button>
        </form>
      )}
      {footer}
    </main>
  )
}

function Field({ label, ...input }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="fa-field">
      {label}
      <input required {...input} />
    </label>
  )
}

const email = <Field label="Correo" name="email" type="email" autoComplete="email" />
const newPassword = (label: string) => (
  <Field
    label={`${label} (mínimo ${MIN_PASSWORD} caracteres)`}
    name="password"
    type="password"
    autoComplete="new-password"
    minLength={MIN_PASSWORD}
  />
)

export function SignIn({ session }: { session: SessionState }) {
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/cuenta'
  if (session.profile) return <Navigate to={from} replace />
  return (
    <AuthForm
      title="Iniciar sesión"
      action="Entrar"
      onSubmit={(d) => session.signIn(d.email, d.password)}
      footer={
        <p className="fa-links">
          <Link to="/registro">Crear una cuenta</Link>
          <Link to="/recuperar">Olvidé mi contraseña</Link>
        </p>
      }
    >
      {session.kicked && (
        <p role="status">Tu sesión se cerró porque tu cuenta se abrió en otro dispositivo (máximo 3).</p>
      )}
      {email}
      <Field label="Contraseña" name="password" type="password" autoComplete="current-password" />
    </AuthForm>
  )
}

type SignUpData = { fullName: string; email: string; role: SignUpRole }

const RESEND_SECONDS = 60

/** Aviso de correo enviado: permite reenviarlo o volver a corregir los datos. */
function CheckEmail({ auth, email, onBack }: { auth: AuthService; email: string; onBack: () => void }) {
  const [wait, setWait] = useState(RESEND_SECONDS)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState({ text: '', error: false })

  useEffect(() => {
    if (wait === 0) return
    const timer = window.setTimeout(() => setWait(wait - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [wait])

  const resend = async () => {
    setBusy(true)
    try {
      await auth.resendConfirmation(email)
      setNotice({ text: 'Correo reenviado.', error: false })
      setWait(RESEND_SECONDS)
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : String(err), error: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="fa-card">
      <h2>Revisa tu correo</h2>
      <p role="status">
        Te enviamos un correo a <b>{email}</b> para confirmar tu cuenta. Si ya tenías una, inicia sesión o recupera tu
        contraseña.
      </p>
      <p>¿No recibiste el correo? Revisa la carpeta de spam o vuelve a enviarlo.</p>
      <button className="btn btn-main" onClick={() => void resend()} disabled={busy || wait > 0}>
        {wait > 0 ? `Volver a enviar (${wait} s)` : 'Volver a enviar'}
      </button>
      {notice.text && (
        <p role={notice.error ? 'alert' : 'status'} className={notice.error ? 'fa-error' : undefined}>
          {notice.text}
        </p>
      )}
      <button className="btn" onClick={onBack}>
        Volver y cambiar mis datos
      </button>
      <p className="fa-links">
        <Link to="/entrar">Ir a iniciar sesión</Link>
      </p>
    </main>
  )
}

export function SignUp({ auth }: { auth: AuthService }) {
  const [draft, setDraft] = useState<SignUpData>({ fullName: '', email: '', role: 'usuario' })
  const [sent, setSent] = useState(false)
  if (sent) return <CheckEmail auth={auth} email={draft.email} onBack={() => setSent(false)} />
  return (
    <AuthForm
      title="Crear cuenta"
      action="Registrarme"
      onSubmit={async (d) => {
        const data = { fullName: d.fullName, email: d.email, role: d.role as SignUpRole }
        await auth.signUp({ ...data, password: d.password })
        setDraft(data)
        setSent(true)
      }}
      footer={
        <p className="fa-links">
          <Link to="/entrar">Ya tengo cuenta</Link>
        </p>
      }
    >
      <fieldset>
        <legend>Me registro como</legend>
        <label>
          <input type="radio" name="role" value="usuario" defaultChecked={draft.role === 'usuario'} /> Usuario
        </label>
        <label>
          <input type="radio" name="role" value="profesor" defaultChecked={draft.role === 'profesor'} /> Profesor o
          representante
        </label>
      </fieldset>
      <Field label="Nombre" name="fullName" autoComplete="name" maxLength={120} defaultValue={draft.fullName} />
      <Field label="Correo" name="email" type="email" autoComplete="email" defaultValue={draft.email} />
      {newPassword('Contraseña')}
    </AuthForm>
  )
}

export function Recover({ auth }: { auth: AuthService }) {
  return (
    <AuthForm
      title="Recuperar contraseña"
      action="Enviar correo"
      onSubmit={async (d) => {
        await auth.sendPasswordReset(d.email)
        return 'Si el correo tiene una cuenta, recibirás un enlace para elegir otra contraseña.'
      }}
      footer={
        <p className="fa-links">
          <Link to="/entrar">Volver a iniciar sesión</Link>
        </p>
      }
    >
      {email}
    </AuthForm>
  )
}

export function NewPassword({ auth, profile }: { auth: AuthService; profile: Profile | null }) {
  if (!profile)
    return (
      <main className="fa-card">
        <h2>Enlace no válido</h2>
        <p>
          El enlace venció o ya se usó. <Link to="/recuperar">Pide otro</Link>.
        </p>
      </main>
    )
  return (
    <AuthForm
      title="Nueva contraseña"
      action="Guardar"
      onSubmit={async (d) => {
        await auth.updatePassword(d.password)
        return 'Contraseña actualizada.'
      }}
      footer={
        <p className="fa-links">
          <Link to="/cuenta">Ir a mi cuenta</Link>
        </p>
      }
    >
      {newPassword('Contraseña nueva')}
    </AuthForm>
  )
}

const PANELS: Record<Role, string> = {
  admin: 'Panel de administración',
  profesor: 'Panel de profesor',
  usuario: 'Mi cuenta',
}

export function Account({
  profile,
  groups,
  admin,
  onSignOut,
}: {
  profile: Profile
  groups: GroupsService
  admin: AdminService
  onSignOut: () => Promise<void>
}) {
  return (
    <main>
      <section className="fa-card">
        <h2>{PANELS[profile.role]}</h2>
        <p>
          {profile.fullName} · {profile.email}
        </p>
        <Link className="btn btn-main" to="/identificar">
          Ir al identificador
        </Link>
        <button className="btn" onClick={() => void onSignOut()}>
          Cerrar sesión
        </button>
      </section>
      <Licenses groups={groups} role={profile.role} />
      {profile.role === 'admin' && <AdminPanel admin={admin} extensions={groups.extensions} />}
    </main>
  )
}
