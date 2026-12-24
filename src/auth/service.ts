import type { SupabaseClient } from '@supabase/supabase-js'
import type { Dataset } from '../engine/engine'
import { supabaseAdmin, type AdminService } from '../admin/service'
import { supabaseGroups, type GroupsService } from '../groups/service'

export type Role = 'admin' | 'profesor' | 'usuario'
/** Lo que se puede elegir al registrarse. */
export type SignUpRole = Exclude<Role, 'admin'>
export type Profile = { id: string; email: string; fullName: string; role: Role }

export type AuthService = {
  /** Perfil de la sesión guardada en este dispositivo, o null. */
  currentProfile(): Promise<Profile | null>
  signIn(email: string, password: string): Promise<Profile>
  signUp(data: { fullName: string; email: string; password: string; role: SignUpRole }): Promise<void>
  signOut(): Promise<void>
  resendConfirmation(email: string): Promise<void>
  sendPasswordReset(email: string): Promise<void>
  updatePassword(password: string): Promise<void>
  /** false si esta sesión ya fue cerrada (se abrió una cuarta en otro lado). */
  touchSession(): Promise<boolean>
  /** Datos de la extensión, o null si la cuenta no tiene licencia para verlos. */
  loadContent(): Promise<Dataset | null>
  groups: GroupsService
  admin: AdminService
}

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'Correo o contraseña incorrectos.',
  email_not_confirmed: 'Falta confirmar tu correo. Revisa tu bandeja de entrada.',
  weak_password: 'La contraseña es demasiado débil.',
  same_password: 'La contraseña nueva debe ser distinta de la anterior.',
  email_address_not_authorized: 'El servidor de correo todavía no puede enviar a esta dirección.',
  over_email_send_rate_limit: 'Se enviaron demasiados correos. Intenta más tarde.',
  over_request_rate_limit: 'Demasiados intentos. Intenta más tarde.',
}

function check(error: { code?: string; message: string } | null) {
  if (error) throw new Error(MESSAGES[error.code ?? ''] ?? 'No se pudo completar la operación. Intenta de nuevo.')
}

export function supabaseAuth(client: SupabaseClient): AuthService {
  const url = (path: string) => `${window.location.origin}${path}`

  const currentProfile = async (): Promise<Profile | null> => {
    const { data } = await client.auth.getSession()
    if (!data.session) return null
    const { data: row, error } = await client
      .from('profiles')
      .select('id, email, full_name, role')
      .eq('id', data.session.user.id)
      .single()
    check(error)
    return { id: row!.id, email: row!.email, fullName: row!.full_name, role: row!.role as Role }
  }

  return {
    groups: supabaseGroups(client),
    admin: supabaseAdmin(client),
    currentProfile,
    async signIn(email, password) {
      check((await client.auth.signInWithPassword({ email, password })).error)
      return (await currentProfile())!
    },
    async signUp({ fullName, email, password, role }) {
      const options = { data: { full_name: fullName, role }, emailRedirectTo: url('/entrar') }
      check((await client.auth.signUp({ email, password, options })).error)
    },
    async resendConfirmation(email) {
      const options = { emailRedirectTo: url('/entrar') }
      check((await client.auth.resend({ type: 'signup', email, options })).error)
    },
    async signOut() {
      check((await client.auth.signOut({ scope: 'local' })).error)
    },
    async sendPasswordReset(email) {
      check((await client.auth.resetPasswordForEmail(email, { redirectTo: url('/nueva-contrasena') })).error)
    },
    async updatePassword(password) {
      check((await client.auth.updateUser({ password })).error)
    },
    async loadContent() {
      // Las políticas de la base solo devuelven filas a quien tiene licencia vigente.
      const { data, error } = await client
        .from('content_versions')
        .select('data')
        .eq('extension_id', 'cangrejos')
        .order('version', { ascending: false })
        .limit(1)
        .maybeSingle()
      check(error)
      return (data?.data as Dataset | undefined) ?? null
    },
    async touchSession() {
      const { data, error } = await client.rpc('touch_session')
      // Sin conexión o con un fallo del servidor no se expulsa a nadie: solo con un "false" explícito.
      return error ? true : data !== false
    },
  }
}
