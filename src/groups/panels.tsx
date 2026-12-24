import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { Role } from '../auth/service'
import type { Access, Extension, Group, GroupKind, GroupsService } from './service'

const day = (iso: string) => new Date(iso).toLocaleDateString('es-MX', { dateStyle: 'long' })
const daysLeft = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)
const money = (n: number) => n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })

/** Ejecuta una acción, muestra su error y después vuelve a cargar los datos. */
function useAction(reload: () => Promise<void>) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try {
      await action()
      await reload()
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

const Error_ = ({ text }: { text: string }) =>
  text ? (
    <p role="alert" className="fa-error">
      {text}
    </p>
  ) : null

function ExtensionChoice({ all, selected }: { all: Extension[]; selected: string[] }) {
  return (
    <fieldset>
      <legend>Extensiones</legend>
      {all.map((e) => (
        <label key={e.id}>
          <input type="checkbox" name="extensions" value={e.id} defaultChecked={selected.includes(e.id)} /> {e.name}
        </label>
      ))}
    </fieldset>
  )
}

function Num({ label, name, value, min = 0, max }: { label: string; name: string; value: number; min?: number; max?: number }) {
  return (
    <label className="fa-field">
      {label}
      <input type="number" name={name} defaultValue={value} min={min} max={max} required />
    </label>
  )
}

const submitted = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault()
  return new FormData(e.currentTarget)
}

function GroupCard({
  group,
  groups,
  extensions,
  isAdmin,
  reload,
}: {
  group: Group
  groups: GroupsService
  extensions: Extension[]
  isAdmin: boolean
  reload: () => Promise<void>
}) {
  const { busy, error, run } = useAction(reload)
  const [copied, setCopied] = useState(false)
  const left = daysLeft(group.expiresAt)
  const active = group.members.filter((m) => m.status === 'activo').length
  const names = group.extensions.map((id) => extensions.find((e) => e.id === id)?.name ?? id).join(', ')

  return (
    <article className="fa-card" aria-label={`Grupo ${group.name}`}>
      <h3>{group.name}</h3>
      <p>
        {names} · {active} de {group.seats} lugares ocupados
        {group.origin === 'prueba' && ' · prueba'}
        {isAdmin && group.teacherEmail && ` · ${group.teacherEmail}`}
      </p>
      <p>
        {left > 0 ? `Vence el ${day(group.expiresAt)} (quedan ${left} días).` : `Venció el ${day(group.expiresAt)}.`}
      </p>
      {left > 0 && left <= 7 && group.origin === 'externo' && !isAdmin && (
        <p role="status" className="fa-error">
          Tu grupo está por vencer. Contacta al administrador para renovarlo.
        </p>
      )}
      {left > 0 && (
        <p>
          Código de acceso: <code className="fa-code">{group.code}</code>{' '}
          <button
            className="btn btn-link"
            onClick={() => void navigator.clipboard.writeText(group.code).then(() => setCopied(true))}
          >
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </p>
      )}
      <p>
        Cuentas usadas en este periodo: {group.accountsUsed} de {group.accountLimit}.
      </p>

      {group.members.length === 0 ? (
        <p>Nadie ha canjeado el código todavía.</p>
      ) : (
        <ul className="fa-members">
          {group.members.map((m) => (
            <li key={m.id}>
              <span>
                {m.name || m.email} <small>{m.email}</small>
              </span>
              <button
                className="btn"
                disabled={busy}
                onClick={() => void run(() => groups.setMember(group.id, m.id, m.status !== 'activo'))}
              >
                {m.status === 'activo' ? 'Quitar' : 'Restaurar'}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="fa-actions">
        <button
          className="btn"
          disabled={busy || active === 0}
          onClick={() =>
            window.confirm('Todos tendrán que ingresar un código nuevo para volver. ¿Reiniciar la lista?') &&
            void run(() => groups.resetMembers(group.id))
          }
        >
          Reiniciar lista
        </button>
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            window.confirm('El código actual dejará de funcionar. ¿Generar otro?') &&
            void run(() => groups.regenerateCode(group.id))
          }
        >
          Generar código nuevo
        </button>
      </div>

      {isAdmin && (
        <>
          <p>Importe de referencia: {money(group.amount)}</p>
          <button className="btn" disabled={busy || left <= 0} onClick={() => void run(() => groups.renewGroup(group.id))}>
            Renovar 6 meses
          </button>
          <details>
            <summary>Ajustar grupo</summary>
            <form
              onSubmit={(e) => {
                const f = submitted(e)
                void run(() =>
                  groups.updateGroup(group.id, {
                    seats: Number(f.get('seats')),
                    extensions: f.getAll('extensions') as string[],
                    groupDiscount: Number(f.get('groupDiscount')),
                    extraDiscount: Number(f.get('extraDiscount')),
                    extraAccounts: Number(f.get('extraAccounts')),
                  }),
                )
              }}
            >
              <Num label="Lugares" name="seats" value={group.seats} min={1} />
              <ExtensionChoice all={extensions} selected={group.extensions} />
              <Num label="Descuento de grupo (%)" name="groupDiscount" value={group.groupDiscount} max={100} />
              <Num label="Descuento de extensión extra (%)" name="extraDiscount" value={group.extraDiscount} max={100} />
              <Num label="Cuentas adicionales sobre el tope" name="extraAccounts" value={group.extraAccounts} />
              <button className="btn btn-main" disabled={busy}>
                Guardar cambios
              </button>
            </form>
          </details>
        </>
      )}
      <Error_ text={error} />
    </article>
  )
}

function CreateGroup({
  groups,
  extensions,
  reload,
}: {
  groups: GroupsService
  extensions: Extension[]
  reload: () => Promise<void>
}) {
  const { busy, error, run } = useAction(reload)
  return (
    <section className="fa-card">
      <h3>Crear grupo</h3>
      <form
        onSubmit={async (e) => {
          const form = e.currentTarget
          const f = submitted(e)
          const ok = await run(() =>
            groups.createGroup({
              name: String(f.get('name')),
              teacherEmail: String(f.get('teacherEmail')),
              seats: Number(f.get('seats')),
              extensions: f.getAll('extensions') as string[],
              kind: f.get('kind') as GroupKind,
            }),
          )
          if (ok) form.reset()
        }}
      >
        <label className="fa-field">
          Nombre del grupo
          <input name="name" required maxLength={120} />
        </label>
        <fieldset>
          <legend>Tipo</legend>
          <label>
            <input type="radio" name="kind" value="externo" defaultChecked /> Pago externo
          </label>
          <label>
            <input type="radio" name="kind" value="prueba" /> Prueba
          </label>
        </fieldset>
        <label className="fa-field">
          Correo del profesor (opcional en pruebas)
          <input name="teacherEmail" type="email" />
        </label>
        <Num label="Lugares" name="seats" value={20} min={1} />
        <ExtensionChoice all={extensions} selected={[]} />
        <button className="btn btn-main" disabled={busy}>
          Crear grupo
        </button>
        <Error_ text={error} />
      </form>
    </section>
  )
}

/** Licencias propias, canje de códigos y, según el rol, los grupos que se administran. */
export function Licenses({ groups, role }: { groups: GroupsService; role: Role }) {
  const [data, setData] = useState<{ access: Access[]; list: Group[]; extensions: Extension[] }>()
  const [loadError, setLoadError] = useState('')
  const [done, setDone] = useState('')

  const reload = useCallback(async () => {
    const [access, list, extensions] = await Promise.all([groups.myAccess(), groups.myGroups(), groups.extensions()])
    setData({ access, list, extensions })
  }, [groups])

  useEffect(() => {
    reload().catch((err: Error) => setLoadError(err.message))
  }, [reload])

  const redeem = useAction(reload)

  if (loadError) return <Error_ text={loadError} />
  if (!data) return <p className="fa-card">Cargando licencias…</p>
  const isAdmin = role === 'admin'

  return (
    <>
      <section className="fa-card">
        <h3>Mis licencias</h3>
        {data.access.length === 0 ? (
          <p>No tienes licencias activas.</p>
        ) : (
          <ul>
            {data.access.map((a) => (
              <li key={a.extensionId}>
                <b>{a.name}</b>: hasta el {day(a.expiresAt)}
              </li>
            ))}
          </ul>
        )}
        <form
          onSubmit={async (e) => {
            const form = e.currentTarget
            const code = String(submitted(e).get('code'))
            setDone('')
            if (await redeem.run(() => groups.redeem(code))) {
              setDone('Código canjeado.')
              form.reset()
            }
          }}
        >
          <label className="fa-field">
            Código de grupo
            <input name="code" required autoComplete="off" spellCheck={false} />
          </label>
          <button className="btn btn-main" disabled={redeem.busy}>
            Canjear código
          </button>
          <Error_ text={redeem.error} />
          {done && <p role="status">{done}</p>}
        </form>
      </section>

      {(role !== 'usuario' || data.list.length > 0) && <h2 className="fa-title-row">Grupos</h2>}
      {role === 'profesor' && data.list.length === 0 && (
        <p className="fa-card">
          Todavía no tienes grupos. La compra en línea estará disponible pronto; para pago por transferencia o efectivo,
          contacta al administrador.
        </p>
      )}
      {isAdmin && <CreateGroup groups={groups} extensions={data.extensions} reload={reload} />}
      {data.list.map((g) => (
        <GroupCard key={g.id} group={g} groups={groups} extensions={data.extensions} isAdmin={isAdmin} reload={reload} />
      ))}
    </>
  )
}
