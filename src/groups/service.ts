import type { SupabaseClient } from '@supabase/supabase-js'

export type Extension = { id: string; name: string }
export type Access = { extensionId: string; name: string; expiresAt: string }
export type Member = { id: string; name: string; email: string; status: 'activo' | 'quitado' }
export type GroupKind = 'externo' | 'prueba'
export type Group = {
  id: number
  name: string
  origin: 'paddle' | GroupKind
  seats: number
  code: string
  expiresAt: string
  teacherEmail: string | null
  extensions: string[]
  members: Member[]
  accountLimit: number
  accountsUsed: number
  groupDiscount: number
  extraDiscount: number
  extraAccounts: number
  /** Importe de referencia en MXN para cobrar por fuera. */
  amount: number
}
export type NewGroup = { name: string; teacherEmail: string; seats: number; extensions: string[]; kind: GroupKind }
export type GroupChanges = {
  seats: number
  extensions: string[]
  groupDiscount: number
  extraDiscount: number
  extraAccounts: number
}

export type GroupsService = {
  extensions(): Promise<Extension[]>
  myAccess(): Promise<Access[]>
  redeem(code: string): Promise<void>
  myGroups(): Promise<Group[]>
  setMember(groupId: number, userId: string, active: boolean): Promise<void>
  resetMembers(groupId: number): Promise<void>
  regenerateCode(groupId: number): Promise<void>
  createGroup(data: NewGroup): Promise<string>
  updateGroup(groupId: number, changes: GroupChanges): Promise<void>
  renewGroup(groupId: number): Promise<void>
}

const REDEEM: Record<string, string> = {
  codigo_invalido: 'El código no existe. Revisa que esté bien escrito.',
  vencido: 'Ese grupo ya venció.',
  propio: 'Eres el profesor de ese grupo: ya tienes acceso.',
  ya_canjeado: 'Ya estás en ese grupo.',
  quitado: 'El profesor te quitó de ese grupo.',
  sin_lugares: 'El grupo ya no tiene lugares libres.',
  tope: 'El grupo llegó al máximo de cuentas permitidas en este periodo.',
  demasiados_intentos: 'Demasiados intentos fallidos. Intenta dentro de una hora.',
}

const ERRORS: Record<string, string> = {
  sin_permiso: 'No tienes permiso para hacer esto.',
  sin_lugares: 'El grupo ya no tiene lugares libres.',
  sin_extensiones: 'Elige al menos una extensión.',
  profesor_no_existe: 'No hay ninguna cuenta con ese correo de profesor.',
  hay_mas_integrantes: 'Hay más integrantes activos que lugares. Quita integrantes primero.',
  grupo_vencido: 'El grupo ya venció. Hay que crear uno nuevo.',
}

export function supabaseGroups(client: SupabaseClient): GroupsService {
  const rpc = async <T>(name: string, args?: Record<string, unknown>) => {
    const { data, error } = await client.rpc(name, args)
    if (error) throw new Error(ERRORS[error.message] ?? 'No se pudo completar la operación. Intenta de nuevo.')
    return data as T
  }

  return {
    async extensions() {
      const { data, error } = await client.from('extensions').select('id, name').order('name')
      if (error) throw new Error('No se pudieron cargar las extensiones.')
      return data
    },
    async myAccess() {
      const rows = await rpc<{ extension_id: string; name: string; expires_at: string }[]>('my_access')
      return rows.map((r) => ({ extensionId: r.extension_id, name: r.name, expiresAt: r.expires_at }))
    },
    async redeem(input) {
      const result = await rpc<string>('redeem_code', { input })
      if (result !== 'ok') throw new Error(REDEEM[result] ?? 'No se pudo canjear el código.')
    },
    async myGroups() {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rows = await rpc<any[]>('my_groups')
      return rows.map((g) => ({
        id: g.id,
        name: g.name,
        origin: g.origin,
        seats: g.seats,
        code: g.code,
        expiresAt: g.expires_at,
        teacherEmail: g.teacher_email,
        extensions: g.extensions,
        members: g.members,
        accountLimit: g.account_limit,
        accountsUsed: g.accounts_used,
        groupDiscount: g.group_discount,
        extraDiscount: g.extra_discount,
        extraAccounts: g.extra_accounts,
        amount: Number(g.amount),
      }))
    },
    async setMember(groupId, userId, active) {
      await rpc('set_member', { package: groupId, member: userId, active })
    },
    async resetMembers(groupId) {
      await rpc('reset_members', { package: groupId })
    },
    async regenerateCode(groupId) {
      await rpc('regenerate_code', { package: groupId })
    },
    createGroup: (d) =>
      rpc<string>('admin_create_group', {
        group_name: d.name,
        teacher_email: d.teacherEmail,
        seat_count: d.seats,
        extensions: d.extensions,
        kind: d.kind,
      }),
    async updateGroup(groupId, c) {
      await rpc('admin_update_group', {
        package: groupId,
        seat_count: c.seats,
        extensions: c.extensions,
        discount: c.groupDiscount,
        discount_extra: c.extraDiscount,
        accounts_extra: c.extraAccounts,
      })
    },
    async renewGroup(groupId) {
      await rpc('admin_renew_group', { package: groupId })
    },
  }
}
