import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { proxy } from './proxy'
const { updateAccountSession } = vi.hoisted(() => ({ updateAccountSession: vi.fn() }))
vi.mock('@/lib/supabase/auth-proxy', () => ({ updateAccountSession }))

function createRequest(path: string, cookies?: Record<string, string>): NextRequest {
  const url = `http://localhost${path}`
  const request = new NextRequest(url)

  if (cookies) {
    for (const [name, value] of Object.entries(cookies)) {
      request.cookies.set(name, value)
    }
  }

  return request
}

describe('Admin auth proxy', () => {
  beforeEach(() => {
    vi.unstubAllEnvs()
  })

  it('redirects unauthenticated requests to /admin/login', async () => {
    vi.stubEnv('ADMIN_SESSION_SECRET', 'test-secret')

    const request = createRequest('/admin')
    const response = await proxy(request)

    expect(response.status).toBe(307)
    const location = response.headers.get('location')
    expect(location).toContain('/admin/login')
    expect(location).toContain('from=%2Fadmin')
  })

  it('redirects unauthenticated requests to /admin/manuals to login', async () => {
    vi.stubEnv('ADMIN_SESSION_SECRET', 'test-secret')

    const request = createRequest('/admin/manuals')
    const response = await proxy(request)

    expect(response.status).toBe(307)
    const location = response.headers.get('location')
    expect(location).toContain('/admin/login')
    expect(location).toContain('from=%2Fadmin%2Fmanuals')
  })

  it('allows authenticated requests through', async () => {
    vi.stubEnv('ADMIN_SESSION_SECRET', 'test-secret')

    const request = createRequest('/admin', { 'admin-token': 'test-secret' })
    const response = await proxy(request)

    expect(response.status).toBe(200)
  })

  it('does not redirect the login page itself', async () => {
    vi.stubEnv('ADMIN_SESSION_SECRET', 'test-secret')

    const request = createRequest('/admin/login')
    const response = await proxy(request)

    expect(response.status).toBe(200)
  })

  it('redirects when token does not match', async () => {
    vi.stubEnv('ADMIN_SESSION_SECRET', 'test-secret')

    const request = createRequest('/admin', { 'admin-token': 'wrong-token' })
    const response = await proxy(request)

    expect(response.status).toBe(307)
  })

  it('redirects when ADMIN_SESSION_SECRET is not set', async () => {
    vi.stubEnv('ADMIN_SESSION_SECRET', '')

    const request = createRequest('/admin', { 'admin-token': 'any-token' })
    const response = await proxy(request)

    expect(response.status).toBe(307)
  })
})

it('uses personal session protection only for private paths', async () => {
  const response = NextResponse.next()
  response.headers.set('cache-control', 'private, no-store')
  updateAccountSession.mockResolvedValue(response)
  for (const path of ['/garage', '/account', '/auth/callback', '/api/garage/bikes']) {
    expect(await proxy(createRequest(path))).toBe(response)
  }
  expect(updateAccountSession).toHaveBeenCalledTimes(4)
  expect((await proxy(createRequest('/bikes'))).status).toBe(200)
  expect(updateAccountSession).toHaveBeenCalledTimes(4)
})

describe('native Firebase private routes',()=>{
  beforeEach(()=>{
    vi.clearAllMocks();vi.unstubAllEnvs()
    vi.stubEnv('NEXT_PUBLIC_CRANKDOC_HOSTING','google')
    vi.stubEnv('CRANKDOC_GCP_AUTH_ENABLED','true')
    vi.stubEnv('CRANKDOC_GCP_PROJECT_ID','crankdoc-staging')
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID','crankdoc-staging')
    vi.stubEnv('CRANKDOC_GCP_SITE_URL','https://staging.example.test')
    vi.stubEnv('NEXT_PUBLIC_SITE_URL','https://staging.example.test')
  })
  it('lets the native server verify the Firebase cookie, not legacy Supabase',async()=>{
    for(const path of ['/garage','/garage/bikes','/garage/diagnose/123','/workspace','/account','/api/garage/bikes']){
      const response=await proxy(createRequest(path,{'__Host-crankdoc-gcp-session':'synthetic-cookie'}))
      expect(response.status).toBe(200)
      expect(response.headers.get('cache-control')).toBe('private, no-store')
    }
    expect(updateAccountSession).not.toHaveBeenCalled()
  })
  it('guards private paths without a cookie and preserves the requested destination',async()=>{
    const r=await proxy(createRequest('/garage/bikes?make=Honda'))
    expect(r.status).toBe(307)
    const target=new URL(r.headers.get('location')!)
    expect(target.pathname).toBe('/account')
    expect(target.searchParams.get('next')).toBe('/garage/bikes?make=Honda')
    expect(r.headers.get('cache-control')).toBe('private, no-store')
    expect((await proxy(createRequest('/api/garage/bikes'))).status).toBe(401)
    expect(updateAccountSession).not.toHaveBeenCalled()
  })
  it('does not open a native garage with account services disabled',async()=>{
    vi.stubEnv('CRANKDOC_GCP_AUTH_ENABLED','false')
    const r=await proxy(createRequest('/garage',{'__Host-crankdoc-gcp-session':'synthetic-cookie'}))
    expect(r.status).toBe(307)
    expect(new URL(r.headers.get('location')!).searchParams.get('error')).toBe('unavailable')
    expect(updateAccountSession).not.toHaveBeenCalled()
  })
})
