// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST as sessionPost } from './session/route'
import { POST as helperPost } from './auth-helper/[...parts]/route'

const origin = 'https://staging.example.test'
const csrf = 'A'.repeat(43)
const { verifyIdToken, createSessionCookie, upstreamFetch, withNativeSessionAdmission } = vi.hoisted(() => ({
  verifyIdToken: vi.fn(), createSessionCookie: vi.fn(), upstreamFetch: vi.fn(), withNativeSessionAdmission:vi.fn(),
}))
vi.mock('@/lib/gcp/identity-config', () => ({ getNativeIdentityConfig: () => ({ projectId: 'crankdoc-staging', origin: 'https://staging.example.test' }) }))
vi.mock('@/lib/gcp/firebase-admin', () => ({ nativeAdminAuth: () => ({ verifyIdToken, createSessionCookie }) }))
vi.mock('@/lib/gcp/cloud-sql',()=>({withNativeSessionAdmission}))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'A'.repeat(43) }) }) }))

function streamingRequest(path: string, chunks: Uint8Array[], extraHeaders: Record<string, string> = {}) {
  let index = 0
  const cancel = vi.fn()
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index === chunks.length) controller.close()
      else controller.enqueue(chunks[index++])
    }, cancel,
  }, { highWaterMark: 0 })
  const request = new Request(origin + path, {
    method: 'POST', headers: { origin, 'content-type': 'application/json', ...extraHeaders }, body, duplex: 'half',
  } as RequestInit)
  return { request, cancel, chunksRead: () => index }
}
const encode = (value: string) => new TextEncoder().encode(value)
const params = { params: Promise.resolve({ parts: ['handler'] }) }

beforeEach(() => {
  vi.clearAllMocks()
  withNativeSessionAdmission.mockImplementation(async (_identity,issue)=>issue())
  vi.stubEnv('CRANKDOC_GCP_OAUTH_HELPER_ENABLED', 'true')
  vi.stubGlobal('fetch', upstreamFetch)
  upstreamFetch.mockResolvedValue(new Response('synthetic response', { status: 200, headers: { 'content-type': 'text/plain' } }))
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe('session input caps', () => {
  it('rejects a declared oversized body before reading it', async () => {
    const { request, chunksRead } = streamingRequest('/api/gcp/session', [encode('{}')], { 'content-length': '20001' })
    expect((await sessionPost(request)).status).toBe(413)
    expect(chunksRead()).toBe(0)
    expect(verifyIdToken).not.toHaveBeenCalled()
  })
  it('stops consuming an undeclared-size stream as soon as its byte cap is exceeded', async () => {
    const { request, cancel, chunksRead } = streamingRequest('/api/gcp/session', Array.from({ length: 5 }, () => new Uint8Array(8000)))
    expect((await sessionPost(request)).status).toBe(413)
    expect(chunksRead()).toBe(3)
    expect(cancel).toHaveBeenCalledOnce()
    expect(verifyIdToken).not.toHaveBeenCalled()
  })
  it('counts UTF-8 bytes, not JS string length, even for valid JSON', async () => {
    const raw = JSON.stringify({ csrf, logout: true, padding: 'é'.repeat(10000) })
    expect(raw.length).toBeLessThan(20000)
    const { request } = streamingRequest('/api/gcp/session', [encode(raw)])
    expect((await sessionPost(request)).status).toBe(413)
  })
  it('accepts a complete body at the byte limit, even across chunks', async () => {
    const base=JSON.stringify({ csrf, logout: true, padding: '' })
    const raw=encode(JSON.stringify({ csrf, logout: true, padding: 'x'.repeat(20000-base.length) }))
    expect(raw.byteLength).toBe(20000)
    const { request }=streamingRequest('/api/gcp/session',[raw.slice(0,2000),raw.slice(2000)],{'content-length':'20000'})
    expect((await sessionPost(request)).status).toBe(200)
  })
  it('does not consume an untrusted-origin request', async () => {
    const { request, chunksRead } = streamingRequest('/api/gcp/session', [encode('{}')], { origin: 'https://other.example.test' })
    expect((await sessionPost(request)).status).toBe(403)
    expect(chunksRead()).toBe(0)
  })
  it('preserves verified sign-in and protected cookies', async () => {
    verifyIdToken.mockResolvedValue({ uid:'synthetic-user', email:'rider@example.test', email_verified:true, auth_time:Math.floor(Date.now()/1000), firebase:{sign_in_provider:'google.com'} })
    createSessionCookie.mockResolvedValue('synthetic-session')
    const { request }=streamingRequest('/api/gcp/session',[encode(JSON.stringify({csrf,idToken:'synthetic-id-token'}))])
    const response=await sessionPost(request)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ok:true})
    expect(verifyIdToken).toHaveBeenCalledWith('synthetic-id-token',true)
    expect(withNativeSessionAdmission).toHaveBeenCalledOnce()
    expect(withNativeSessionAdmission.mock.calls[0][0].uid).toBe('synthetic-user')
    expect(response.headers.get('set-cookie')).toContain('__Host-crankdoc-gcp-session=synthetic-session')
    expect(response.headers.get('set-cookie')).toContain('HttpOnly')
    expect(response.headers.get('set-cookie')).toContain('Secure')
    expect(response.headers.get('set-cookie')).toContain('SameSite=lax')
  })
  it('never mints or returns a cookie when verified identity admission is denied', async()=>{
    verifyIdToken.mockResolvedValue({uid:'synthetic-deleting',email:'rider@example.test',email_verified:true,auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_provider:'google.com'}})
    withNativeSessionAdmission.mockRejectedValueOnce(Error('Account unavailable'))
    const {request}=streamingRequest('/api/gcp/session',[encode(JSON.stringify({csrf,idToken:'synthetic-id-token'}))])
    const response=await sessionPost(request)
    expect(response.status).toBe(401)
    expect(createSessionCookie).not.toHaveBeenCalled()
    expect(response.headers.get('set-cookie')).toBeNull()
  })
  it('keeps valid same-origin logout (including cookie clearing) working', async () => {
    const raw = encode(JSON.stringify({ csrf, logout: true }))
    const { request } = streamingRequest('/api/gcp/session', [raw.slice(0, 20), raw.slice(20)])
    const response = await sessionPost(request)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(response.headers.get('set-cookie')).toContain('__Host-crankdoc-gcp-session=')
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
    expect(response.headers.get('cache-control')).toBe('private, no-store')
  })
})

describe('Firebase helper input caps', () => {
  it('rejects a declared oversized body before consuming or forwarding it', async () => {
    const { request, chunksRead } = streamingRequest('/__/auth/handler', [encode('code=synthetic')], { 'content-length': '100001' })
    expect((await helperPost(request, params)).status).toBe(413)
    expect(chunksRead()).toBe(0)
    expect(upstreamFetch).not.toHaveBeenCalled()
  })
  it('stops an undeclared-size stream at the byte cap without contacting the provider', async () => {
    const { request, cancel, chunksRead } = streamingRequest('/__/auth/handler', Array.from({ length: 5 }, () => new Uint8Array(40000)))
    const response = await helperPost(request, params)
    expect(response.status).toBe(413)
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    expect(chunksRead()).toBe(3)
    expect(cancel).toHaveBeenCalledOnce()
    expect(upstreamFetch).not.toHaveBeenCalled()
  })
  it('allows an in-limit request of exactly 100000 bytes', async () => {
    const bytes=new Uint8Array(100000)
    const { request }=streamingRequest('/__/auth/handler',[bytes.slice(0,60000),bytes.slice(60000)],{'content-length':'100000'})
    expect((await helperPost(request,params)).status).toBe(200)
    expect(upstreamFetch.mock.calls[0][1].body.byteLength).toBe(100000)
  })
  it('preserves allowed form-post bytes and does not forward app credentials', async () => {
    const bytes = encode('state=synthetic&value=é')
    const { request } = streamingRequest('/__/auth/handler', [bytes.slice(0, 5), bytes.slice(5)], {
      'content-type': 'application/x-www-form-urlencoded', cookie: 'private=synthetic', authorization: 'Bearer synthetic',
    })
    expect((await helperPost(request, params)).status).toBe(200)
    expect(upstreamFetch).toHaveBeenCalledOnce()
    const [url, options] = upstreamFetch.mock.calls[0]
    expect(String(url)).toBe('https://crankdoc-staging.firebaseapp.com/__/auth/handler')
    expect(options.body).toEqual(bytes)
    expect(options.headers.get('content-type')).toBe('application/x-www-form-urlencoded')
    expect(options.headers.has('cookie')).toBe(false)
    expect(options.headers.has('authorization')).toBe(false)
    expect(options.redirect).toBe('manual')
  })
})
