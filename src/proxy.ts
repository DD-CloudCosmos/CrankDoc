import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import crypto from 'crypto'
import { isPrivatePath } from '@/lib/privatePaths'
import { updateAccountSession } from '@/lib/supabase/auth-proxy'
import { getNativeIdentityConfig } from '@/lib/gcp/identity-config'
import { SESSION_COOKIE } from '@/lib/gcp/session-security'

function tokensMatch(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a).digest()
  const bHash = crypto.createHash('sha256').update(b).digest()
  return crypto.timingSafeEqual(aHash, bHash)
}

export async function proxy(request: NextRequest) {
  const pathname=request.nextUrl.pathname
  const nativeDeployment=process.env.NEXT_PUBLIC_CRANKDOC_HOSTING==='google'||process.env.CRANKDOC_GCP_DATABASE_ENABLED==='true'
  if(nativeDeployment&&(pathname==='/admin'||pathname.startsWith('/admin/')||pathname.startsWith('/api/admin/'))){
    // Native private admin is a *separate* Cloud Run service, IAM protected.
    // The public service and legacy password endpoints never access this data.
    if(process.env.CRANKDOC_GCP_WORKLOAD!=='private-admin'||process.env.CRANKDOC_GCP_ADMIN_IAM_VERIFIED!=='true'||pathname.startsWith('/api/admin/'))return new NextResponse('Not found',{status:404,headers:{'Cache-Control':'private, no-store'}})
    const response=NextResponse.next()
    response.headers.set('Cache-Control','private, no-store')
    return response
  }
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
  if (nativeDeployment && isPrivatePath(pathname)) {
    // Firebase session cookies are verified (including revocation) by the
    // native server pages/actions. The proxy must never invoke legacy Supabase.
    const unavailable=!getNativeIdentityConfig()
    const hasSession=Boolean(request.cookies.get(SESSION_COOKIE)?.value)
    let response:NextResponse
    if (pathname==='/api/garage'||pathname.startsWith('/api/garage/')) {
      if(unavailable||!hasSession) response=NextResponse.json({error:'Sign in to access your garage.'},{status:unavailable?503:401})
      else response=NextResponse.next()
    } else if ((pathname==='/garage'||pathname.startsWith('/garage/')) && (unavailable||!hasSession)) {
      const target=new URL('/account',request.url)
      target.searchParams.set('next',pathname+request.nextUrl.search)
      if(unavailable)target.searchParams.set('error','unavailable')
      response=NextResponse.redirect(target)
    } else response=NextResponse.next()
    response.headers.set('Cache-Control','private, no-store')
    return response
  }
  if (isPrivatePath(request.nextUrl.pathname)) return updateAccountSession(request)

  return NextResponse.next()
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*', '/workspace/:path*', '/garage/:path*', '/account/:path*', '/auth/:path*', '/api/garage/:path*', '/api/gcp/:path*', '/__/auth/:path*', '/__/firebase/:path*'],
}
