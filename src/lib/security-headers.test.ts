import { describe, expect, it } from 'vitest'
import { getSecurityHeaderRules, MEDIA_CSP } from './security-headers'

const header = (rule: { headers: { key: string; value: string }[] } | undefined, key: string) => rule?.headers.find(h => h.key.toLowerCase() === key.toLowerCase())?.value

describe('browser security headers', () => {
  it('denies framing by default and permits only the reserved Firebase iframe on the same origin', () => {
    const rules = getSecurityHeaderRules({})
    const baseline = rules.find(r => r.source === '/:path*' && !r.has)
    expect(header(baseline, 'X-Frame-Options')).toBe('DENY')
    expect(header(baseline, 'Content-Security-Policy')).toBe("frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'")
    const auth = rules.find(r=>r.source==='/__/auth/:path*')
    expect(header(auth,'Content-Security-Policy')).toBe("frame-ancestors 'none'")
    const alias=rules.find(r=>r.source==='/api/gcp/auth-helper/:path*')
    expect(header(alias,'Content-Security-Policy')).toBe("frame-ancestors 'none'")
    expect(header(baseline, 'X-Content-Type-Options')).toBe('nosniff')
    expect(header(baseline, 'Referrer-Policy')).toBe('strict-origin')
    expect(header(baseline, 'Permissions-Policy')).toContain('microphone=()')
    const exceptions = rules.filter(r => header(r, 'X-Frame-Options') === 'SAMEORIGIN')
    expect(exceptions.map(r => r.source)).toEqual(['/__/auth/iframe'])
    expect(header(exceptions[0], 'Content-Security-Policy')).toBe("frame-ancestors 'self'")
  })
  it('never replaces the stricter reference media sandbox with just a frame directive', () => {
    const media = getSecurityHeaderRules({}).find(r => r.source === '/media/:path*')
    expect(header(media, 'Content-Security-Policy')).toBe(MEDIA_CSP)
    expect(MEDIA_CSP).toContain("sandbox; default-src 'none'")
    expect(MEDIA_CSP).toContain("frame-ancestors 'none'")
    expect(header(media, 'Referrer-Policy')).toBe('no-referrer')
  })
  it('sets initial HSTS only for a configured native production HTTPS hostname', () => {
    const env = { NEXT_PUBLIC_CRANKDOC_HOSTING: 'google', NEXT_PUBLIC_CRANKDOC_ENVIRONMENT: 'production', NEXT_PUBLIC_SITE_URL: 'https://crankdoc.com' }
    const hsts = getSecurityHeaderRules(env).find(r => header(r, 'Strict-Transport-Security'))
    expect(header(hsts, 'Strict-Transport-Security')).toBe('max-age=86400')
    expect(hsts?.has).toEqual([{ type: 'host', value: 'crankdoc\\.com' }])
    expect(getSecurityHeaderRules({ ...env, NEXT_PUBLIC_CRANKDOC_ENVIRONMENT: 'staging' }).some(r => header(r, 'Strict-Transport-Security'))).toBe(false)
    expect(getSecurityHeaderRules({ ...env, NEXT_PUBLIC_SITE_URL: 'http://crankdoc.com' }).some(r => header(r, 'Strict-Transport-Security'))).toBe(false)
    expect(getSecurityHeaderRules({ ...env, NEXT_PUBLIC_CRANKDOC_HOSTING: 'vercel' }).some(r => header(r, 'Strict-Transport-Security'))).toBe(false)
  })
})
