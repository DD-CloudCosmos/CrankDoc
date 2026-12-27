/** Native identity configuration. The server requires matching project identity
 * and an explicitly approved frontend origin; no legacy Supabase fallback. */
export type NativeIdentityConfig = { projectId: string; origin: string }
export function getNativeIdentityConfig(env: Record<string, string | undefined> = process.env): NativeIdentityConfig | null {
  if (env.CRANKDOC_GCP_AUTH_ENABLED !== 'true') return null
  const projectId = env.CRANKDOC_GCP_PROJECT_ID
  if (!projectId || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId) || env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== projectId) return null
  try {
    const url = new URL(env.CRANKDOC_GCP_SITE_URL ?? '')
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null
    if (env.NEXT_PUBLIC_SITE_URL !== url.origin) return null
    return {projectId,origin:url.origin}
  } catch { return null }
}
