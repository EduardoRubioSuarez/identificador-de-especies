import { useEffect, useMemo, useState } from 'react'
import { createEngine, type Dataset } from '../engine/engine'
import type { AuthService } from './service'

export type Content =
  | { status: 'loading' | 'locked' | 'error' }
  | { status: 'ready'; engine: ReturnType<typeof createEngine> }

/** Pide los datos cuando hay sesión y se está en la clave. Sin Supabase (desarrollo) usa los locales. */
export function useContent(auth: AuthService | null, userId: string | undefined, wanted: boolean, local?: Dataset) {
  const [loaded, setLoaded] = useState<{ userId: string; data: Dataset | null | 'error' }>()
  const current = loaded && loaded.userId === userId ? loaded.data : undefined
  const have = typeof current === 'object' && current !== null

  useEffect(() => {
    // Ya cargados no se vuelven a pedir; si no había licencia o falló, se reintenta al volver a entrar.
    if (!auth || !userId || !wanted || have) return
    let alive = true
    auth.loadContent().then(
      (data) => alive && setLoaded({ userId, data }),
      () => alive && setLoaded({ userId, data: 'error' }),
    )
    return () => {
      alive = false
    }
  }, [auth, userId, wanted, have])

  const data = auth ? current : (local ?? 'error')
  const engine = useMemo(() => (typeof data === 'object' && data ? createEngine(data) : null), [data])

  return useMemo<Content>(() => {
    if (engine) return { status: 'ready', engine }
    if (data === undefined) return { status: 'loading' }
    return { status: data === null ? 'locked' : 'error' }
  }, [engine, data])
}
