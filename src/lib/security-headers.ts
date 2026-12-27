type Header = { key: string; value: string }
type HeaderRule = { source: string; headers: Header[]; has?: { type: 'host'; value: string }[] }
export const MEDIA_CSP = "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'"

/** A narrow, enforced framing/object/form policy, not a complete script CSP. Keep OAuth
 * and Next hydration compatible; tightening scripts needs browser-level tests.
 * Order matters: Next's later matching header rule replaces the earlier key. */
export function getSecurityHeaderRules(env: Record<string, string | undefined> = process.env): HeaderRule[] {
  const rules: HeaderRule[] = [
    {
      source: '/:path*', headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        // Suppress path and query in the browser Referer for app responses.
        { key: 'Referrer-Policy', value: 'strict-origin' },
        // First-party photo selection/capture may be needed on mobile.
        { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()' },
      ],
    },
    // Preserve the reserved provider redirect/helper documents; the exact
    // iframe exception below remains same-origin only.
    { source: '/__/auth/:path*', headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }] },
    { source: '/api/gcp/auth-helper/:path*', headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }] },
    {
      source: '/__/auth/iframe', headers: [
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
      ],
    },
    {
      source: '/media/:path*', headers: [
        { key: 'Content-Security-Policy', value: MEDIA_CSP },
        { key: 'Referrer-Policy', value: 'no-referrer' },
      ],
    },
  ]
  // Initially one day, scoped to the production origin; do not preload or
  // cover subdomains until HTTPS cutover and recovery have been verified.
  // Browsers honor HSTS only when received over HTTPS.
  if (env.NEXT_PUBLIC_CRANKDOC_HOSTING === 'google' && env.NEXT_PUBLIC_CRANKDOC_ENVIRONMENT === 'production') {
    try {
      const site = new URL(env.NEXT_PUBLIC_SITE_URL ?? '')
      if (site.protocol === 'https:' && !site.username && !site.password && !site.port && site.pathname === '/' && !site.search && !site.hash) {
        rules.push({
          source: '/:path*', has: [{ type: 'host', value: site.hostname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }],
          headers: [{ key: 'Strict-Transport-Security', value: 'max-age=86400' }],
        })
      }
    } catch { /* missing/invalid environment: do not activate HSTS */ }
  }
  return rules
}
