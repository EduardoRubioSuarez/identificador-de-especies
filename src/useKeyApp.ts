import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import type { Engine } from './engine/engine'
import type { Session } from './engine/types'

/** Una decisión ya tomada, con las dos ramas que existían en ese paso. */
export type Fork =
  | {
      kind: 'choice'
      index: number
      keyId: string
      step: number
      chosen: string
      options: { label: string; text: string }[]
    }
  | { kind: 'enter'; index: number; keyId: string; taxon: string }

/** Por dónde va el usuario. Vive fuera de la pantalla de la clave para no perderse al cambiar de página. */
export type Progress = { started: boolean; session: Session | null }
export const NO_PROGRESS: Progress = { started: false, session: null }

export function useProgress() {
  return useState<Progress>(NO_PROGRESS)
}

/** Estado de la clave, independiente del diseño. */
export function useKeyApp(engine: Engine, [progress, setProgress]: ReturnType<typeof useProgress>) {
  const navigate = useNavigate()
  const session = progress.session ?? engine.start()
  const update = (change: (s: Session) => Session) =>
    setProgress((p) => ({ ...p, session: change(p.session ?? engine.start()) }))

  const node = engine.currentNode(session)
  const keyInfo = engine.currentKey(session)
  const result = engine.result(session)
  const path = useMemo(() => engine.path(session), [engine, session])

  const forks = useMemo<Fork[]>(
    () =>
      session.history.map((e, index) => {
        if (e.kind === 'enter-key') return { kind: 'enter', index, keyId: e.keyId, taxon: e.from.taxon }
        const stepNode = engine.getKey(e.from.keyId).nodes.find((n) => n.step === e.from.step)!
        return {
          kind: 'choice',
          index,
          keyId: e.from.keyId,
          step: e.from.step,
          chosen: e.option.label,
          options: stepNode.options.map((o) => ({ label: o.label, text: o.text })),
        }
      }),
    [engine, session],
  )

  return {
    engine,
    goHome: () => navigate('/'),
    started: progress.started,
    begin: () => setProgress((p) => ({ ...p, started: true })),
    restart: () => setProgress(NO_PROGRESS),
    session,
    node,
    keyInfo,
    result,
    path,
    forks,
    historyLength: session.history.length,
    canGoBack: session.history.length > 0,
    choose: (label: string) => update((s) => engine.choose(s, label)),
    back: () => update((s) => engine.back(s)),
    goTo: (index: number) => update((s) => engine.goTo(s, index)),
    /** Vuelve a un paso anterior y toma la otra rama. */
    switchBranch: (index: number, label: string) => update((s) => engine.choose(engine.goTo(s, index), label)),
    enterKey: () => update((s) => engine.enterKey(s)),
  }
}

export type KeyApp = ReturnType<typeof useKeyApp>
