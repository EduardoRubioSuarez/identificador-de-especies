import type { SupabaseClient } from '@supabase/supabase-js'
import type { Role } from '../auth/service'
import type { Dataset } from '../engine/engine'

export type AccountRow = {
  id: string
  name: string
  email: string
  role: Role
  grants: { id: number; extension: string; expiresAt: string }[]
}
export type Version = { version: number; publishedAt: string }
export type LogEntry = { id: number; at: string; who: string | null; action: string; group: string | null }

export type AdminService = {
  accounts(search: string): Promise<AccountRow[]>
  setRole(userId: string, role: Role): Promise<void>
  grant(userId: string, extensionId: string): Promise<void>
  revokeGrant(grantId: number): Promise<void>
  content(extensionId: string): Promise<Dataset | null>
  publish(extensionId: string, data: unknown): Promise<number>
  versions(extensionId: string): Promise<Version[]>
  restore(extensionId: string, version: number): Promise<number>
  log(): Promise<LogEntry[]>
}

const ERRORS: Record<string, string> = {
  sin_permiso: 'No tienes permiso para hacer esto.',
  cuenta_propia: 'No puedes cambiar tu propio rol.',
  contenido_invalido: 'El contenido no tiene el formato esperado.',
}

export function supabaseAdmin(client: SupabaseClient): AdminService {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rpc = async <T = any>(name: string, args?: Record<string, unknown>) => {
    const { data, error } = await client.rpc(name, args)
    if (error) throw new Error(ERRORS[error.message] ?? 'No se pudo completar la operación. Intenta de nuevo.')
    return data as T
  }

  return {
    async accounts(search) {
      const rows = await rpc('admin_accounts', { search })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return rows.map((a: any) => ({
        id: a.id,
        name: a.full_name,
        email: a.email,
        role: a.role,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        grants: a.grants.map((g: any) => ({ id: g.id, extension: g.extension, expiresAt: g.expires_at })),
      }))
    },
    async setRole(account, new_role) {
      await rpc('admin_set_role', { account, new_role })
    },
    async grant(account, extension) {
      await rpc('admin_grant', { account, extension })
    },
    async revokeGrant(grant_id) {
      await rpc('admin_revoke_grant', { grant_id })
    },
    async content(extensionId) {
      const { data, error } = await client
        .from('content_versions')
        .select('data')
        .eq('extension_id', extensionId)
        .order('version', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw new Error('No se pudo descargar el contenido.')
      return (data?.data as Dataset | undefined) ?? null
    },
    publish: (extension, content) => rpc<number>('admin_publish', { extension, content }),
    async versions(extension) {
      const rows = await rpc<{ version: number; published_at: string }[]>('admin_versions', { extension })
      return rows.map((v) => ({ version: v.version, publishedAt: v.published_at }))
    },
    restore: (extension, old_version) => rpc<number>('admin_restore', { extension, old_version }),
    async log() {
      const rows = await rpc('admin_log')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return rows.map((l: any) => ({ id: l.id, at: l.at, who: l.who, action: l.action, group: l.group_name }))
    },
  }
}
