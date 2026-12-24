import { NextResponse, type NextRequest } from 'next/server'
import { createAuthServerClient } from '@/lib/supabase/auth-server'
import { accountOrigin, ACCOUNT_UNAVAILABLE } from '@/lib/accountAvailability'
import { safeReturnPath } from '@/lib/account'

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')
  const origin = accountOrigin()
  if (!origin) return NextResponse.json({error:ACCOUNT_UNAVAILABLE},{status:503,headers:{'Cache-Control':'private, no-store'}})
  let path = '/account?error=invalid-link'
  if (code) try {
    const client = await createAuthServerClient()
    const { error } = await client.auth.exchangeCodeForSession(code)
    if (!error) path = safeReturnPath(request.nextUrl.searchParams.get('next'))
  } catch { /* show a safe account error page */ }
  const response = NextResponse.redirect(new URL(path, origin))
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}
