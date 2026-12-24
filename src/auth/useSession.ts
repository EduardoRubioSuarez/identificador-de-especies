import { useCallback, useEffect, useState } from 'react'
import type { AuthService, Profile } from './service'

const CHECK_MS = 60_000

/** Sesión del usuario. `profile` es undefined mientras se está comprobando. */
export function useSession(auth: AuthService | null) {
  const [profile, setProfile] = useState<Profile | null | undefined>(auth ? undefined : null)
  const [kicked, setKicked] = useState(false)

  useEffect(() => {
    if (!auth) return
    let alive = true
    auth.currentProfile().then(
      (p) => alive && setProfile(p),
      () => alive && setProfile(null),
    )
    return () => {
      alive = false
    }
  }, [auth])

  const signedIn = Boolean(profile)
  useEffect(() => {
    if (!auth || !signedIn) return
    const verify = async () => {
      if (await auth.touchSession()) return
      await auth.signOut().catch(() => {})
      setKicked(true)
      setProfile(null)
    }
    void verify()
    const timer = window.setInterval(verify, CHECK_MS)
    window.addEventListener('focus', verify)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', verify)
    }
  }, [auth, signedIn])

  const signIn = useCallback(
    async (email: string, password: string) => {
      const next = await auth!.signIn(email, password)
      setKicked(false)
      setProfile(next)
    },
    [auth],
  )
  const signOut = useCallback(async () => {
    await auth!.signOut()
    setProfile(null)
  }, [auth])

  return { profile, kicked, signIn, signOut }
}

export type SessionState = ReturnType<typeof useSession>
