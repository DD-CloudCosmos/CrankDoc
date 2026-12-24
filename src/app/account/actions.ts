'use server'

import { createAuthServerClient } from '@/lib/supabase/auth-server'
import { getAccount } from '@/lib/account'
import { accountOrigin, accountsAvailable, ACCOUNT_UNAVAILABLE } from '@/lib/accountAvailability'

export type AuthResult = { ok: true } | { ok: false; message: string }
const offline = ():AuthResult => ({ok:false,message:ACCOUNT_UNAVAILABLE})
const invalid = (message:string):AuthResult => ({ok:false,message})
const passwordValid = (password:unknown):password is string => typeof password==='string' && password.length>=8 && password.length<=1024
const emailValid = (email:unknown):email is string => typeof email==='string' && email.trim().length<=320 && /^[^\s@]+@[^\s@]+$/.test(email.trim())

export async function signUp(email: string, password: string): Promise<AuthResult> {
  const origin = accountOrigin(); if (!origin) return offline()
  if (!passwordValid(password)) return invalid('Use a password with at least eight characters.')
  if (!emailValid(email)) return invalid('Enter a valid email address.')
  try {
    const client = await createAuthServerClient()
    const { data, error } = await client.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${origin}/auth/callback?next=/garage` } })
    // Mandatory confirmation should return no session. Refuse an immediate signup session
    // if the selected backend's email confirmation setting is accidentally disabled.
    if (data?.session) {
      await client.auth.signOut({scope:'local'})
      return invalid('Account email confirmation is not ready here yet. Please try again later.')
    }
    if (!error) return {ok:true}
  } catch { /* do not expose provider details */ }
  return invalid('Could not create your account. Please try again.')
}
export async function signIn(email: string, password: string): Promise<AuthResult> {
  if (!accountsAvailable()) return offline()
  if (!emailValid(email) || typeof password!=='string' || password.length>1024) return invalid('Enter your email and password.')
  try {
    const client = await createAuthServerClient()
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
    if (!error) return {ok:true}
  } catch { /* do not expose provider details */ }
  return invalid('Could not sign in. Check your email and password, and confirm your email first.')
}
export async function sendRecovery(email: string): Promise<AuthResult> {
  const origin = accountOrigin(); if (!origin) return offline()
  if (!emailValid(email)) return invalid('Enter a valid email address.')
  try {
    const client = await createAuthServerClient()
    const { error } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${origin}/auth/callback?next=/account/reset-password` })
    if (!error) return {ok:true}
  } catch { /* do not expose provider details */ }
  return invalid('Could not send a recovery link. Please try again.')
}
export async function setPassword(password: string): Promise<AuthResult> {
  if (!accountsAvailable()) return offline()
  if (!passwordValid(password)) return invalid('Use a password with at least eight characters.')
  const account = await getAccount()
  if (!account) return invalid('Your session expired. Request a new recovery link and try again.')
  try {
    const { error } = await account.client.auth.updateUser({ password })
    if (!error) return {ok:true}
  } catch { /* do not expose provider details */ }
  return invalid('Could not save your password. Please try again or request a new recovery link.')
}
export async function signOut(): Promise<AuthResult> {
  if (!accountsAvailable()) return offline()
  try {
    const client = await createAuthServerClient()
    const { error } = await client.auth.signOut({ scope: 'local' })
    if (!error) return {ok:true}
  } catch { /* do not expose provider details */ }
  return invalid('Could not sign out. Please try again.')
}
