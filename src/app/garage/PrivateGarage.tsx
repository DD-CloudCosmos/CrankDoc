'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { onGarageSignOut } from '@/lib/garageSession'
import { createAuthBrowserClient } from '@/lib/supabase/auth-browser'

/** Hide private children when backgrounded or restored, and verify owner before showing them. */
export function PrivateGarage({ ownerId, children }: { ownerId: string; children: ReactNode }) {
  const [status, setStatus] = useState<'checking' | 'allowed' | 'expired' | 'revoked'>('checking')
  useEffect(() => {
    const client = createAuthBrowserClient()
    let active = true
    let generation = 0
    let revoked = false
    const revoke = () => { revoked = true; generation++; setStatus('revoked') }
    const hide = () => { generation++; if (!revoked) flushSync(() => setStatus('checking')) }
    const check = async () => {
      if (revoked) return
      const current = ++generation
      setStatus('checking')
      try {
        const { data, error } = await client.auth.getUser()
        if (!active || current !== generation || revoked) return
        if (data.user && data.user.id !== ownerId) revoke()
        else if (error || !data.user) setStatus('expired')
        else setStatus('allowed')
      } catch {
        if (active && current === generation && !revoked) setStatus('expired')
      }
    }
    void check()
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (session && session.user.id !== ownerId) revoke()
      else if (event === 'SIGNED_OUT') revoke()
    })
    const stop = onGarageSignOut(revoke)
    const resume = () => { void check() }
    const visibility = () => { if (document.visibilityState === 'visible') resume(); else hide() }
    const restore = () => { hide(); resume() }
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', resume)
    window.addEventListener('popstate', restore)
    window.addEventListener('focus', resume)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      active = false; generation++
      subscription.unsubscribe(); stop()
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', resume)
      window.removeEventListener('popstate', restore)
      window.removeEventListener('focus', resume)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [ownerId])
  return <>
    {status !== 'allowed' && <div role="status" className="mx-auto max-w-[640px] p-5">
      {status === 'checking' ? 'Checking your account…' : <><p className="mb-3">Sign in to open your private workspace.</p><a href="/account?next=/garage" className="text-link">Sign in</a></>}
    </div>}
    <div hidden={status !== 'allowed'}>{status !== 'revoked' && children}</div>
  </>
}
