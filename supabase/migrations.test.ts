// @vitest-environment node
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

/** Lo mínimo de Supabase que usa la migración, para probarla en un Postgres en memoria. */
const SUPABASE_STUB = `
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create table auth.sessions (
    id uuid primary key, user_id uuid references auth.users on delete cascade, created_at timestamptz default now());
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table storage.objects (bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select string_to_array(name, '/') $$;
  alter table storage.objects enable row level security;
  grant usage on schema auth, public, storage to anon, authenticated;
  grant select on storage.objects to authenticated;
  grant execute on all functions in schema storage to authenticated;
  grant execute on all functions in schema auth to anon, authenticated;
`

const ANA = '00000000-0000-0000-0000-00000000000a'
const BETO = '00000000-0000-0000-0000-00000000000b'
const session = (n: number) => `00000000-0000-0000-0000-00000000010${n}`

let db: PGlite

/** Ejecuta una consulta como lo haría la aplicación, con el token de ese usuario. */
async function as<T = Record<string, unknown>>(user: string, sql: string, sessionId = session(1)) {
  await db.exec(`set role authenticated; set request.jwt = '{"sub":"${user}","session_id":"${sessionId}"}'`)
  try {
    return (await db.query<T>(sql)).rows
  } finally {
    await db.exec('reset role; reset request.jwt')
  }
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(SUPABASE_STUB)
  await db.exec(readFileSync('supabase/migrations/0001_cuentas.sql', 'utf-8'))
  await db.exec(readFileSync('supabase/migrations/0002_contenido.sql', 'utf-8'))
  await db.exec(readFileSync('supabase/seed/cangrejos.sql', 'utf-8'))
  await db.exec(readFileSync('supabase/migrations/0003_grupos.sql', 'utf-8'))
  await db.exec(readFileSync('supabase/migrations/0004_administracion.sql', 'utf-8'))
  await db.exec(`
    insert into auth.users values ('${ANA}', 'ana@x.com', '{"full_name":"Ana","role":"admin"}');
    insert into auth.users values ('${BETO}', 'beto@x.com', '{"full_name":"Beto","role":"profesor"}');
  `)
}, 60_000)

describe('cuentas en la base de datos', () => {
  it('nadie puede registrarse como admin', async () => {
    const { rows } = await db.query('select email, role from public.profiles order by email')
    expect(rows).toEqual([
      { email: 'ana@x.com', role: 'usuario' },
      { email: 'beto@x.com', role: 'profesor' },
    ])
  })

  it('cada quien ve solo su perfil', async () => {
    expect(await as(ANA, 'select email from public.profiles')).toEqual([{ email: 'ana@x.com' }])
  })

  it('no se puede cambiar el propio rol, ni el perfil ajeno', async () => {
    await expect(as(ANA, "update public.profiles set role = 'admin'")).rejects.toThrow(/permission denied/)
    await as(ANA, `update public.profiles set full_name = 'X' where id = '${BETO}'`)
    const { rows } = await db.query(`select full_name from public.profiles where id = '${BETO}'`)
    expect(rows).toEqual([{ full_name: 'Beto' }])
  })

  it('el admin ve todos los perfiles', async () => {
    await db.exec(`update public.profiles set role = 'admin' where id = '${ANA}'`)
    expect(await as(ANA, 'select email from public.profiles')).toHaveLength(2)
  })

  it('una cuarta sesión cierra la que lleva más tiempo sin usarse', async () => {
    for (const n of [1, 2, 3]) {
      await db.exec(`insert into auth.sessions values ('${session(n)}', '${ANA}', now() - interval '1 day')`)
      await as(ANA, 'select public.touch_session()', session(n))
    }
    await as(ANA, 'select public.touch_session()', session(1)) // la 2 queda como la más olvidada
    await db.exec(`insert into auth.sessions values ('${session(4)}', '${ANA}', now())`)
    await as(ANA, 'select public.touch_session()', session(4))

    const { rows } = await db.query<{ id: string }>('select id from auth.sessions order by id')
    expect(rows.map((r) => r.id)).toEqual([session(1), session(3), session(4)])
    expect(await as(ANA, 'select public.touch_session() as ok', session(2))).toEqual([{ ok: false }])
  })
})

describe('contenido protegido', () => {
  const read = (sessionId: string) =>
    as<{ data: { keys: unknown[]; taxa: unknown[] } }>(BETO, 'select data from public.content_versions', sessionId)
  const BETO_SESSION = session(7)

  beforeAll(async () => {
    await db.exec(`insert into auth.sessions values ('${BETO_SESSION}', '${BETO}', now())`)
    await db.exec(`insert into storage.objects values ('extensiones', 'cangrejos/a.jpg')`)
  })

  it('sin licencia no se obtienen datos ni imágenes', async () => {
    expect(await read(BETO_SESSION)).toEqual([])
    expect(await as(BETO, 'select name from storage.objects', BETO_SESSION)).toEqual([])
  })

  it('nadie puede darse una licencia a sí mismo', async () => {
    await expect(
      as(BETO, `insert into public.grants (user_id, extension_id, origin, expires_at)
                values ('${BETO}', 'cangrejos', 'compra', now() + interval '1 year')`, BETO_SESSION),
    ).rejects.toThrow(/permission denied/)
  })

  it('con licencia vigente sí, y deja de verlos al vencer o si se cierra la sesión', async () => {
    await db.exec(`insert into public.grants (user_id, extension_id, origin, expires_at)
                   values ('${BETO}', 'cangrejos', 'compra', now() + interval '6 months')`)
    const rows = await read(BETO_SESSION)
    expect(rows[0].data.keys).toHaveLength(8)
    expect(await as(BETO, 'select name from storage.objects', BETO_SESSION)).toHaveLength(1)

    expect(await read(session(8))).toEqual([]) // sesión que no existe

    await db.exec(`update public.grants set expires_at = now() - interval '1 second'`)
    expect(await read(BETO_SESSION)).toEqual([])
  })

  it('el admin ve el contenido sin licencia', async () => {
    expect(await as(ANA, 'select id from public.content_versions', session(1))).toHaveLength(1)
  })
})

describe('grupos y códigos', () => {
  const uid = (n: number) => `00000000-0000-0000-0000-0000000002${String(n).padStart(2, '0')}`
  const sid = (n: number) => `00000000-0000-0000-0000-0000000003${String(n).padStart(2, '0')}`
  let code = ''
  let group = 0

  const call = async <T = string>(n: number, sql: string) => (await as<{ r: T }>(uid(n), `select ${sql} as r`, sid(n)))[0].r
  const redeem = (n: number, c = code) => call(n, `public.redeem_code('${c}')`)
  const admin = (sql: string) => as<{ r: string }>(ANA, `select ${sql} as r`, session(1))
  const canRead = async (n: number) =>
    (await as(uid(n), 'select id from public.content_versions', sid(n))).length > 0

  beforeAll(async () => {
    for (let n = 0; n <= 12; n++) {
      await db.exec(`insert into auth.users values ('${uid(n)}', 'u${n}@x.com', '{"full_name":"U${n}"}');
                     insert into auth.sessions values ('${sid(n)}', '${uid(n)}', now())`)
    }
    code = (await admin(`public.admin_create_group('Biología', 'u0@x.com', 5, '{cangrejos}', 'externo')`))[0].r
    group = (await db.query<{ id: number }>('select id from public.packages')).rows[0].id
  })

  it('solo el admin crea grupos y nadie lee las tablas directamente', async () => {
    await expect(call(1, `public.admin_create_group('x', '', 5, '{cangrejos}', 'prueba')`)).rejects.toThrow(/sin_permiso/)
    await expect(as(uid(1), 'select code from public.packages', sid(1))).rejects.toThrow(/permission denied/)
  })

  it('el profesor entra sin gastar lugar y los alumnos entran con el código', async () => {
    expect(await canRead(0)).toBe(true)
    expect(await canRead(1)).toBe(false)
    expect(await redeem(1, 'NOEXISTE')).toBe('codigo_invalido')
    expect(await redeem(0)).toBe('propio')
    expect(await redeem(1, code.toLowerCase())).toBe('ok')
    expect(await redeem(1)).toBe('ya_canjeado')
    expect(await canRead(1)).toBe(true)
  })

  it('no se superan los lugares', async () => {
    for (const n of [2, 3, 4, 5]) expect(await redeem(n)).toBe('ok')
    expect(await redeem(6)).toBe('sin_lugares')
  })

  it('quitar corta el acceso, no deja volver solo y el tope es lugares + 20 %', async () => {
    await expect(call(1, `public.set_member(${group}, '${uid(2)}', false)`)).rejects.toThrow(/sin_permiso/)
    await call(0, `public.set_member(${group}, '${uid(1)}', false)`)
    expect(await canRead(1)).toBe(false)
    expect(await redeem(1)).toBe('quitado')
    expect(await redeem(6)).toBe('ok') // sexta cuenta: 5 lugares + 1
    await call(0, `public.set_member(${group}, '${uid(2)}', false)`)
    expect(await redeem(7)).toBe('tope')
  })

  it('reiniciar cambia el código y quien ya contaba puede volver', async () => {
    const old = code
    code = await call(0, `public.reset_members(${group})`)
    expect(code).not.toBe(old)
    expect(await canRead(3)).toBe(false)
    expect(await redeem(3, old)).toBe('codigo_invalido')
    expect(await redeem(3)).toBe('ok')
  })

  it('renovar suma 6 meses y reinicia el tope; vencido ya no se canjea', async () => {
    const before = (await db.query<{ d: Date }>('select expires_at as d from public.packages')).rows[0].d
    await admin(`public.admin_renew_group(${group})`)
    const after = (await db.query<{ d: Date }>('select expires_at as d from public.packages')).rows[0].d
    expect(after.getTime() - before.getTime()).toBeGreaterThan(175 * 86_400_000)
    expect(await redeem(7)).toBe('ok')
    await db.exec(`update public.packages set expires_at = now() - interval '1 second'`)
    expect(await redeem(8)).toBe('vencido')
    expect(await canRead(3)).toBe(false)
    expect(await canRead(0)).toBe(false)
    await expect(admin(`public.admin_renew_group(${group})`)).rejects.toThrow(/grupo_vencido/)
  })

  it('el panel muestra el importe de referencia y los intentos fallidos se limitan', async () => {
    const groups = await call<{ amount: number; code: string }[]>(0, 'public.my_groups()')
    expect(Number(groups[0].amount)).toBe(5 * 70)
    expect(await call<unknown[]>(1, 'public.my_groups()')).toEqual([])
    for (let i = 0; i < 10; i++) await redeem(9, 'MAL')
    expect(await redeem(9, 'MAL')).toBe('demasiados_intentos')
  })
})

describe('administración en la base de datos', () => {
  const run = <T = unknown>(user: string, sql: string, sid: string) => as<{ r: T }>(user, `select ${sql} as r`, sid)
  const admin = async <T = unknown>(sql: string) => (await run<T>(ANA, sql, session(1)))[0].r

  it('nadie más que el admin usa estas funciones', async () => {
    for (const sql of [
      `public.admin_accounts('')`,
      `public.admin_set_role('${BETO}', 'admin')`,
      `public.admin_grant('${BETO}', 'cangrejos')`,
      `public.admin_publish('cangrejos', '{"keys":[],"taxa":[]}')`,
      `public.admin_restore('cangrejos', 1)`,
      'public.admin_log()',
    ])
      await expect(run(BETO, sql, session(7))).rejects.toThrow(/sin_permiso/)
  })

  it('da licencias de 6 meses que se acumulan y se pueden quitar', async () => {
    await db.exec('delete from public.grants')
    await admin(`public.admin_grant('${BETO}', 'cangrejos')`)
    await admin(`public.admin_grant('${BETO}', 'cangrejos')`)
    const [beto] = await admin<{ grants: { id: number; expires_at: string }[] }[]>(`public.admin_accounts('beto')`)
    expect(beto.grants).toHaveLength(2)
    const days = (new Date(beto.grants[1].expires_at).getTime() - Date.now()) / 86_400_000
    expect(days).toBeGreaterThan(355)
    for (const g of beto.grants) await admin(`public.admin_revoke_grant(${g.id})`)
    expect((await admin<{ grants: unknown[] }[]>(`public.admin_accounts('beto')`))[0].grants).toEqual([])
  })

  it('publicar crea versiones y restaurar no borra ninguna', async () => {
    await expect(admin(`public.admin_publish('cangrejos', '{"keys":1}')`)).rejects.toThrow(/contenido_invalido/)
    expect(await admin(`public.admin_publish('cangrejos', '{"keys":[],"taxa":[]}')`)).toBe(2)
    expect(await admin(`public.admin_restore('cangrejos', 1)`)).toBe(3)
    const { rows } = await db.query<{ n: number }>(
      "select jsonb_array_length(data -> 'keys') as n from public.content_versions where version = 3",
    )
    expect(rows[0].n).toBe(8)
  })

  it('el admin no puede quitarse su propio rol y todo queda en la bitácora', async () => {
    await expect(admin(`public.admin_set_role('${ANA}', 'usuario')`)).rejects.toThrow(/cuenta_propia/)
    const log = await admin<{ action: string }[]>('public.admin_log()')
    expect(log.map((l) => l.action)).toEqual(expect.arrayContaining(['publicar', 'dar_licencia', 'crear_grupo']))
  })
})
