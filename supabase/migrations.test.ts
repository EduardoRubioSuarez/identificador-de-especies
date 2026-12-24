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
  grant usage on schema auth, public to anon, authenticated;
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
