'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { replaceDocument } from '@/lib/documentNavigation'
import { announceGarageSignOut } from '@/lib/garageSession'
import { signUp, signIn, sendRecovery, setPassword, signOut, type AuthResult } from './actions'

type Mode = 'sign-in' | 'sign-up' | 'recovery' | 'password'

export function AccountForm({ signedIn = false, emailAddress, resetPassword = false, invalidLink = false, demo = false, next = '/garage' }: {
  signedIn?: boolean; emailAddress?: string; resetPassword?: boolean; invalidLink?: boolean; demo?: boolean; next?: string
}) {
  const [mode, setMode] = useState<Mode>(resetPassword ? 'password' : invalidLink ? 'recovery' : 'sign-in')
  const [email, setEmail] = useState('')
  const [password, setPasswordValue] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(invalidLink ? 'This link is invalid or expired. Request a new link below.' : '')
  const [message, setMessage] = useState('')

  function changeMode(value: Mode) {
    setMode(value); setError(''); setMessage(''); setPasswordValue(''); setVisible(false)
  }
  async function perform(action: Mode | 'sign-out') {
    if (demo) { setMessage('This is a visual preview. Account creation and sign-in are disabled here.'); return }
    setBusy(true); setError(''); setMessage('')
    try {
      let result: AuthResult
      if (action === 'sign-out') result = await signOut()
      else if (action === 'password') result = await setPassword(password)
      else if (action === 'recovery') result = await sendRecovery(email)
      else if (action === 'sign-up') result = await signUp(email, password)
      else result = await signIn(email, password)
      if (!result.ok) { setError(result.message); return }
      if (action === 'sign-up') { setPasswordValue(''); setMessage('Check your email to confirm your account, then sign in.') }
      else if (action === 'recovery') setMessage('If an account uses this email, a recovery link is on its way. Check your inbox.')
      else if (action === 'password') { setPasswordValue(''); setMessage('Password saved. You can reopen your workspace.') }
      else {
        setEmail(''); setPasswordValue('')
        if (action === 'sign-out') announceGarageSignOut()
        replaceDocument(action === 'sign-out' ? '/workspace' : next)
      }
    } catch { setError('Could not complete the request. Check your connection and try again.') }
    finally { setBusy(false) }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void perform(mode)
  }

  const title = mode === 'sign-up' ? 'Create your account' : mode === 'recovery' ? 'Reset your password' : mode === 'password' ? 'Choose a new password' : 'Welcome back'
  const primary = mode === 'sign-up' ? 'Create account' : mode === 'recovery' ? 'Send recovery link' : mode === 'password' ? 'Save password' : 'Sign in'
  return (
    <section className="rounded-[20px] bg-card p-5 shadow-card sm:p-8">
      {demo && <div role="note" className="mb-4 rounded-xl bg-caution-background p-3 text-sm text-caution-foreground"><p>Design preview only: sign-in does not authenticate. Please do not enter real credentials.</p><a href="/preview/workspace" className="mt-2 inline-flex min-h-11 items-center font-semibold underline">View example workshop →</a></div>}
      <div className="mb-5">
        <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground"><LockKeyhole aria-hidden className="h-4 w-4" /> Private workspace</p>
        <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.03em]">{signedIn && !resetPassword && !invalidLink ? 'Your account' : title}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">Keep your bikes and diagnostic work private, and open them on your other devices.</p>
      </div>
      {demo && <div className="mb-4 space-y-2"><Button disabled variant="outline" type="button" className="w-full h-12">Continue with Google (preview)</Button><Button disabled variant="outline" type="button" className="w-full h-12">Continue with Apple (preview)</Button></div>}
      {error && <p id="account-error" role="alert" className="mb-4 rounded-[12px] bg-danger-background p-3 text-[14px] text-danger-foreground">{error}</p>}
      {message && <p role="status" className="mb-4 rounded-[12px] bg-secondary p-3 text-[14px]">{message}</p>}
      {signedIn && !resetPassword && !invalidLink ? (
        <div className="space-y-3">
          {emailAddress && <p className="break-all text-[15px] text-muted-foreground">{emailAddress}</p>}
          <Button asChild size="lg" className="w-full justify-between"><Link href="/garage">Open workspace <ArrowRight aria-hidden /></Link></Button>
          <Button className="w-full" variant="outline" disabled={busy} onClick={() => void perform('sign-out')}>{busy ? 'Signing out…' : 'Sign out'}</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" aria-describedby={error ? 'account-error' : undefined}>
          {mode !== 'password' && <div className="space-y-2"><label className="text-[15px] font-medium" htmlFor="account-email">Email</label><Input id="account-email" className="h-12" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></div>}
          {mode !== 'recovery' && <div className="space-y-2">
            <label className="text-[15px] font-medium" htmlFor="account-password">Password</label>
            <div className="relative"><Input id="account-password" className="h-12 pr-12" type={visible ? 'text' : 'password'} autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} minLength={8} required value={password} onChange={event => setPasswordValue(event.target.value)} />
              <button type="button" className="absolute right-0 top-0 inline-flex h-12 w-12 items-center justify-center text-muted-foreground" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>
            </div>
            {mode !== 'sign-in' && <p className="text-[13px] text-muted-foreground">Use at least eight characters.</p>}
          </div>}
          {mode === 'sign-in' && <button type="button" className="min-h-11 text-[14px] text-link" onClick={() => changeMode('recovery')}>Forgot password?</button>}
          <Button size="lg" type="submit" className="w-full justify-between" disabled={busy}>{busy ? 'Please wait…' : primary}<ArrowRight aria-hidden /></Button>
          <div className="border-t border-separator pt-3">
            {mode === 'sign-in' ? <p className="flex flex-wrap items-center justify-between gap-2 text-[14px] text-muted-foreground">New to CrankDoc?<button type="button" className="min-h-11 text-link font-medium" onClick={() => changeMode('sign-up')}>Create an account</button></p> :
              mode !== 'password' ? <button type="button" className="min-h-11 text-[14px] font-medium text-link" onClick={() => changeMode('sign-in')}>Back to sign in</button> :
                <Link href="/account" className="inline-flex min-h-11 items-center text-[14px] text-link">Request a new recovery link</Link>}
            {mode === 'password' && message && <Link href="/garage" className="inline-flex min-h-11 items-center text-link">Open workspace</Link>}
          </div>
        </form>
      )}
    </section>
  )
}
