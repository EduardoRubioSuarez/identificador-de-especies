import { useEffect, useState, type ChangeEvent } from 'react'
import type { Role } from '../auth/service'
import { validateDataset } from '../engine/validate'
import type { Extension } from '../groups/service'
import type { AccountRow, AdminService, LogEntry, Version } from './service'

const when = (iso: string) => new Date(iso).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })
const message = (err: unknown) => (err instanceof Error ? err.message : String(err))

const ACTIONS: Record<string, string> = {
  canje: 'Canjeó un código',
  crear_grupo: 'Creó un grupo',
  ajustar_grupo: 'Ajustó un grupo',
  renovar: 'Renovó un grupo',
  quitar: 'Quitó a un integrante',
  restaurar: 'Restauró a un integrante',
  reiniciar: 'Reinició una lista',
  codigo_nuevo: 'Generó un código nuevo',
  cambiar_rol: 'Cambió un rol',
  dar_licencia: 'Dio una licencia',
  quitar_licencia: 'Quitó una licencia',
  publicar: 'Publicó contenido',
}

function Accounts({ admin, extensions }: { admin: AdminService; extensions: Extension[] }) {
  const [search, setSearch] = useState('')
  const [rows, setRows] = useState<AccountRow[]>()
  const [error, setError] = useState('')

  const run = async (action?: () => Promise<unknown>) => {
    setError('')
    try {
      await action?.()
      setRows(await admin.accounts(search))
    } catch (err) {
      setError(message(err))
    }
  }

  return (
    <details className="fa-card">
      <summary>Cuentas y licencias</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void run()
        }}
      >
        <label className="fa-field">
          Buscar por nombre o correo
          <input value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <button className="btn">Buscar</button>
      </form>
      {error && (
        <p role="alert" className="fa-error">
          {error}
        </p>
      )}
      {rows?.length === 0 && <p>No hay cuentas que coincidan.</p>}
      <ul className="fa-members">
        {rows?.map((a) => (
          <li key={a.id} aria-label={a.email}>
            <span>
              {a.name || a.email} <small>{a.email}</small>
            </span>
            <select
              aria-label={`Rol de ${a.email}`}
              value={a.role}
              onChange={(e) =>
                window.confirm(`¿Cambiar el rol de ${a.email} a ${e.target.value}?`) &&
                void run(() => admin.setRole(a.id, e.target.value as Role))
              }
            >
              <option value="usuario">Usuario</option>
              <option value="profesor">Profesor</option>
              <option value="admin">Administrador</option>
            </select>
            {a.grants.map((g) => (
              <span key={g.id}>
                {g.extension} hasta {when(g.expiresAt)}{' '}
                <button
                  className="btn btn-link"
                  onClick={() => window.confirm('¿Quitar esta licencia?') && void run(() => admin.revokeGrant(g.id))}
                >
                  Quitar
                </button>
              </span>
            ))}
            {extensions.map((x) => (
              <button
                key={x.id}
                className="btn"
                onClick={() =>
                  window.confirm(`¿Dar 6 meses de ${x.name} a ${a.email}?`) && void run(() => admin.grant(a.id, x.id))
                }
              >
                Dar 6 meses de {x.name}
              </button>
            ))}
          </li>
        ))}
      </ul>
    </details>
  )
}

function Content({ admin, extensions }: { admin: AdminService; extensions: Extension[] }) {
  const [chosen, setChosen] = useState('')
  const extension = chosen || extensions[0]?.id || ''
  const [versions, setVersions] = useState<Version[]>([])
  const [notice, setNotice] = useState('')
  const [errors, setErrors] = useState<string[]>([])

  useEffect(() => {
    if (!extension) return
    let alive = true
    admin.versions(extension).then(
      (v) => alive && setVersions(v),
      (err) => alive && setErrors([message(err)]),
    )
    return () => {
      alive = false
    }
  }, [admin, extension])

  const run = async (action: () => Promise<string>) => {
    setNotice('')
    setErrors([])
    try {
      setNotice(await action())
      setVersions(await admin.versions(extension))
    } catch (err) {
      setErrors([message(err)])
    }
  }

  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    setNotice('')
    let data: unknown
    try {
      data = JSON.parse(await file.text())
    } catch {
      input.value = ''
      return setErrors(['El archivo no es un JSON válido.'])
    }
    input.value = ''
    const found = validateDataset(data)
    if (found.length) return setErrors(found)
    if (!window.confirm(`El archivo es válido. ¿Publicarlo para todos los usuarios de ${extension}?`)) return
    await run(async () => `Versión ${await admin.publish(extension, data)} publicada.`)
  }

  const download = () =>
    run(async () => {
      const data = await admin.content(extension)
      if (!data) return 'Todavía no hay contenido publicado.'
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
      link.download = `${extension}.json`
      link.click()
      URL.revokeObjectURL(link.href)
      return 'Archivo descargado.'
    })

  return (
    <details className="fa-card">
      <summary>Contenido</summary>
      <label className="fa-field">
        Extensión
        <select value={extension} onChange={(e) => setChosen(e.target.value)}>
          {extensions.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      <p>Descarga el archivo actual, corrígelo y súbelo. Se revisa antes de publicar.</p>
      <button className="btn" onClick={() => void download()}>
        Descargar versión actual
      </button>
      <label className="fa-field">
        Publicar archivo corregido
        <input type="file" accept="application/json,.json" onChange={(e) => void upload(e)} />
      </label>
      {notice && <p role="status">{notice}</p>}
      {errors.length > 0 && (
        <ul role="alert" className="fa-error">
          {errors.slice(0, 10).map((text) => (
            <li key={text}>{text}</li>
          ))}
          {errors.length > 10 && <li>…y {errors.length - 10} más.</li>}
        </ul>
      )}
      <ul className="fa-members">
        {versions.map((v, i) => (
          <li key={v.version}>
            <span>
              Versión {v.version} <small>{when(v.publishedAt)}</small>
            </span>
            {i === 0 ? (
              <b>En uso</b>
            ) : (
              <button
                className="btn"
                onClick={() =>
                  window.confirm(`¿Volver a publicar la versión ${v.version}?`) &&
                  void run(async () => `Versión ${await admin.restore(extension, v.version)} publicada.`)
                }
              >
                Restaurar
              </button>
            )}
          </li>
        ))}
      </ul>
    </details>
  )
}

function Log({ admin }: { admin: AdminService }) {
  const [rows, setRows] = useState<LogEntry[]>()
  const [error, setError] = useState('')
  const load = () => admin.log().then(setRows, (err) => setError(message(err)))
  return (
    <details className="fa-card" onToggle={(e) => e.currentTarget.open && void load()}>
      <summary>Bitácora</summary>
      {error && (
        <p role="alert" className="fa-error">
          {error}
        </p>
      )}
      {rows?.length === 0 && <p>Sin movimientos todavía.</p>}
      <ul>
        {rows?.map((l) => (
          <li key={l.id}>
            {when(l.at)} · {l.who ?? 'cuenta eliminada'} · {ACTIONS[l.action] ?? l.action}
            {l.group && ` (${l.group})`}
          </li>
        ))}
      </ul>
    </details>
  )
}

export function AdminPanel({ admin, extensions }: { admin: AdminService; extensions: () => Promise<Extension[]> }) {
  const [list, setList] = useState<Extension[]>([])
  useEffect(() => {
    let alive = true
    extensions().then(
      (x) => alive && setList(x),
      () => {},
    )
    return () => {
      alive = false
    }
  }, [extensions])
  return (
    <>
      <Accounts admin={admin} extensions={list} />
      <Content admin={admin} extensions={list} />
      <Log admin={admin} />
    </>
  )
}
