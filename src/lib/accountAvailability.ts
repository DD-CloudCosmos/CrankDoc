/** Server-only deploy gate. Never infer that account migrations exist from a URL or an anon key. */
export const ACCOUNT_UNAVAILABLE = 'Accounts and cloud sync aren’t available here yet. You can still use CrankDoc on this device.'
function normalizedOrigin(value: string | undefined): string | null {
  try {
    if (!value) return null
    const url = new URL(value)
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/') return null
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname))) return null
    return url.origin
  } catch { return null }
}
export function accountOrigin(): string | null {
  if (process.env.NEXT_PUBLIC_CRANKDOC_HOSTING === 'google') return null
  if (process.env.CRANKDOC_ACCOUNTS_ENABLED !== 'true' || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null
  const actual = normalizedOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const approved = normalizedOrigin(process.env.CRANKDOC_ACCOUNT_BACKEND_URL)
  const site = normalizedOrigin(process.env.NEXT_PUBLIC_SITE_URL)
  if (!actual || actual !== approved || !site) return null
  if (process.env.VERCEL_ENV === 'preview') {
    const production = normalizedOrigin(process.env.CRANKDOC_PRODUCTION_SUPABASE_URL)
    if (!production || actual === production) return null
  }
  return site
}
export function accountsAvailable(): boolean { return accountOrigin() !== null }
