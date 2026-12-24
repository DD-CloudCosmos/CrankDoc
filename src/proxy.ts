import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import crypto from 'crypto'
import { isPrivatePath } from '@/lib/privatePaths'
import { updateAccountSession } from '@/lib/supabase/auth-proxy'

function tokensMatch(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a).digest()
  const bHash = crypto.createHash('sha256').update(b).digest()
  return crypto.timingSafeEqual(aHash, bHash)
}

export async function proxy(request: NextRequest) {
  // Only protect /admin routes (except the login page itself)
  if (
    request.nextUrl.pathname.startsWith('/admin') &&
    !request.nextUrl.pathname.startsWith('/admin/login')
  ) {
    const adminToken = request.cookies.get('admin-token')?.value
    const expectedToken = process.env.ADMIN_SESSION_SECRET

    if (!adminToken || !expectedToken || !tokensMatch(adminToken, expectedToken)) {
      const loginUrl = new URL('/admin/login', request.url)
      loginUrl.searchParams.set('from', request.nextUrl.pathname)
      return NextResponse.redirect(loginUrl)
    }
  }

  // Native auth and Firebase reserved handler requests must not consult the
  // legacy provider or be cached, including redirects and errors.
  if (['/api/gcp','/__/auth','/__/firebase'].some(path => request.nextUrl.pathname === path || request.nextUrl.pathname.startsWith(path + '/'))) {
    const response=NextResponse.next()
    response.headers.set('Cache-Control','private, no-store')
    return response
  }
  if (isPrivatePath(request.nextUrl.pathname)) return updateAccountSession(request)

  return NextResponse.next()
}

export const config = {
  matcher: ['/admin/:path*', '/workspace/:path*', '/garage/:path*', '/account/:path*', '/auth/:path*', '/api/garage/:path*', '/api/gcp/:path*', '/__/auth/:path*', '/__/firebase/:path*'],
}
