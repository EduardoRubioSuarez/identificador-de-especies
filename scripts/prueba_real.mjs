// Prueba contra el Supabase de DESARROLLO con tres cuentas de prueba. Deja un grupo "PRUEBA AUTOMÁTICA".
// Uso: node --env-file=.env.local scripts/prueba_real.mjs
import { createClient } from '@supabase/supabase-js'

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key, PRUEBA_PASSWORD: password } = process.env
if (!url || !key || !password) throw new Error('Faltan variables en .env.local')

let failures = 0
const check = (ok, text, detail) => {
  console.log(ok ? 'OK   ' : 'FALLA', text, ok || detail === undefined ? '' : JSON.stringify(detail))
  if (!ok) failures++
}

async function login(email) {
  const client = createClient(url.trim(), key.trim(), { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await client.auth.signInWithPassword({ email, password: password.trim() })
  if (error) throw new Error(`No se pudo entrar con ${email}: ${error.message}`)
  client.userId = data.user.id
  return client
}

const rpc = async (c, name, args) => {
  const { data, error } = await c.rpc(name, args)
  return error ? { error: error.message } : data
}
const canRead = async (c) => ((await c.from('content_versions').select('id')).data?.length ?? 0) > 0
const role = async (c) => (await c.from('profiles').select('role').eq('id', c.userId).single()).data?.role

const admin = await login('admin@prueba.com')
const teacher = await login('profe@prueba.com')
const student = await login('alumno@prueba.com')

check((await role(admin)) === 'admin', 'admin@prueba.com es administrador', await role(admin))
check(await canRead(admin), 'el administrador lee el contenido')
const studentHadAccess = await canRead(student)

const code = await rpc(admin, 'admin_create_group', {
  group_name: 'PRUEBA AUTOMÁTICA', teacher_email: 'profe@prueba.com', seat_count: 2, extensions: ['cangrejos'], kind: 'externo',
})
check(typeof code === 'string', 'el administrador crea un grupo', code)
check((await role(teacher)) === 'profesor', 'la cuenta asignada pasa a profesor')
check(await canRead(teacher), 'el profesor lee el contenido sin canjear')

const group = async () => (await rpc(teacher, 'my_groups')).find((g) => g.code === current)
let current = code
const g = await group()
check(Boolean(g), 'el profesor ve su grupo y código')
check(Number(g?.amount) === 140, 'importe de referencia: 2 x 70 = 140', g?.amount)

check(!studentHadAccess, 'el alumno sin licencia no lee contenido (si falla: ya tenía una)')
check((await rpc(student, 'redeem_code', { input: 'NOEXISTE00' })) === 'codigo_invalido', 'código inexistente rechazado')
check((await rpc(student, 'redeem_code', { input: code.toLowerCase() })) === 'ok', 'el alumno canjea')
check(await canRead(student), 'el alumno lee el contenido')
check((await rpc(student, 'my_groups')).length === 0, 'el alumno no ve grupos ni códigos')

check(Boolean((await student.from('packages').select('code')).error), 'nadie lee la tabla de grupos directo')
check(Boolean((await student.from('profiles').update({ role: 'admin' }).eq('id', student.userId)).error), 'no puede hacerse admin')
const selfGrant = await student.from('grants').insert({
  user_id: student.userId, extension_id: 'cangrejos', origin: 'compra', expires_at: '2099-01-01',
})
check(Boolean(selfGrant.error), 'no puede darse una licencia')
check(Boolean((await rpc(student, 'admin_renew_group', { package: g.id }))?.error), 'no puede renovar grupos')

await rpc(teacher, 'set_member', { package: g.id, member: student.userId, active: false })
check(!(await canRead(student)), 'al quitarlo pierde el acceso')
check((await rpc(student, 'redeem_code', { input: code })) === 'quitado', 'quitado no vuelve solo')
await rpc(teacher, 'set_member', { package: g.id, member: student.userId, active: true })
check(await canRead(student), 'restaurado recupera el acceso')

current = await rpc(teacher, 'reset_members', { package: g.id })
check(typeof current === 'string' && current !== code, 'reiniciar genera código nuevo', current)
check(!(await canRead(student)), 'tras reiniciar pierde el acceso')
check((await rpc(student, 'redeem_code', { input: code })) === 'codigo_invalido', 'el código viejo ya no sirve')
check((await rpc(student, 'redeem_code', { input: current })) === 'ok', 'vuelve con el código nuevo')

const before = (await group()).expires_at
const renewal = await rpc(admin, 'admin_renew_group', { package: g.id })
const after = (await group()).expires_at
check(new Date(after) - new Date(before) > 175 * 86_400_000, 'renovar suma 6 meses', renewal)

const update = await rpc(admin, 'admin_update_group', {
  package: g.id, seat_count: 1, extensions: ['cangrejos'], discount: 40, discount_extra: 20, accounts_extra: 0,
})
check(!update?.error && Number((await group()).amount) === 60, 'ajustar lugares y descuento', update)

// Administración
for (const [name, args] of [
  ['admin_accounts', { search: '' }],
  ['admin_set_role', { account: student.userId, new_role: 'admin' }],
  ['admin_grant', { account: student.userId, extension: 'cangrejos' }],
  ['admin_publish', { extension: 'cangrejos', content: { keys: [], taxa: [] } }],
  ['admin_log', {}],
])
  check((await rpc(teacher, name, args))?.error === 'sin_permiso', `un profesor no puede usar ${name}`)

const account = async () => (await rpc(admin, 'admin_accounts', { search: 'alumno@prueba.com' }))[0]
check((await account())?.email === 'alumno@prueba.com', 'buscar una cuenta')

await rpc(admin, 'admin_set_role', { account: student.userId, new_role: 'profesor' })
check((await role(student)) === 'profesor', 'cambiar un rol')
await rpc(admin, 'admin_set_role', { account: student.userId, new_role: 'usuario' })
check((await rpc(admin, 'admin_set_role', { account: admin.userId, new_role: 'usuario' }))?.error === 'cuenta_propia',
  'el admin no puede quitarse su rol')

await rpc(teacher, 'reset_members', { package: g.id })
const previous = new Set((await account()).grants.map((x) => x.id))
await rpc(admin, 'admin_grant', { account: student.userId, extension: 'cangrejos' })
check(await canRead(student), 'una licencia dada a mano da acceso')
for (const x of (await account()).grants.filter((x) => !previous.has(x.id)))
  await rpc(admin, 'admin_revoke_grant', { grant_id: x.id })
check((await canRead(student)) === previous.size > 0, 'al quitarla pierde el acceso')

const content = async () =>
  (await admin.from('content_versions').select('data').eq('extension_id', 'cangrejos')
    .order('version', { ascending: false }).limit(1).single()).data.data
const original = await content()
const published = await rpc(admin, 'admin_publish', { extension: 'cangrejos', content: original })
check(typeof published === 'number', 'publicar una versión (mismo contenido)', published)
check(typeof (await rpc(admin, 'admin_restore', { extension: 'cangrejos', old_version: published - 1 })) === 'number',
  'restaurar la versión anterior')
check((await content()).keys.length === original.keys.length, 'el contenido sigue igual')
check((await rpc(admin, 'admin_log')).some((l) => l.action === 'publicar'), 'queda en la bitácora')

// Cuatro sesiones del mismo usuario: la primera debe cerrarse.
const sessions = [student]
for (let i = 0; i < 3; i++) sessions.push(await login('alumno@prueba.com'))
for (const s of sessions.slice(1)) await rpc(s, 'touch_session')
check((await rpc(sessions[0], 'touch_session')) === false, 'una cuarta sesión cierra la más antigua')
check(!(await canRead(sessions[0])), 'la sesión cerrada ya no lee contenido')

// Limpieza: el alumno sale del grupo para que la prueba se pueda repetir.
await rpc(teacher, 'reset_members', { package: g.id })
for (const c of [admin, teacher, ...sessions]) await c.auth.signOut({ scope: 'local' })
console.log(failures ? `\n${failures} fallas` : '\nTodo correcto')
process.exit(failures ? 1 : 0)
