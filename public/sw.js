// Bump on every visual redesign so installed apps drop stale pages.
const PRIVATE_PATHS = ['/workspace', '/garage', '/account', '/auth', '/api/garage', '/api/gcp', '/__/auth', '/__/firebase','/api/health']
const CACHE_NAME = 'crankdoc-v6'
const OFFLINE_PAGE = '/offline.html'
// Only self-contained public assets, never dynamic HTML, RSC or API data.
// The native landing can legitimately be private/no-store at runtime.
const STATIC_ASSETS = [OFFLINE_PAGE, '/icons/icon-192.png', '/icons/icon-512.png']
const CACHEABLE_API_PATHS = ['/api/search', '/api/dtc', '/api/glossary', '/api/diagnose']
const PUBLIC_PAGE_PATHS = ['/diagnose','/bikes','/dtc','/glossary','/recalls','/roadside','/workshop']
const isPath = (pathname, path) => pathname === path || pathname.startsWith(path + '/')
const publicStatic = pathname => pathname.startsWith('/_next/static/') || pathname.startsWith('/icons/') || pathname.startsWith('/images/') || pathname === '/favicon.ico' || pathname === OFFLINE_PAGE
const canCache = response => response.ok && !/(private|no-store)/i.test(response.headers?.get('cache-control') ?? '')

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS)))
})

async function cacheRead(request) {
  try { return await (await caches.open(CACHE_NAME)).match(request) } catch { return undefined }
}

async function cacheWrite(request, response) {
  if (!canCache(response)) return
  try { await (await caches.open(CACHE_NAME)).put(request, response.clone()) } catch { /* Network response remains usable. */ }
}

const unavailable = () => new Response('Not available offline', {status:503,headers:{'Content-Type':'text/plain','Cache-Control':'no-store'}})
async function offlineNavigation(request) {
  return (await cacheRead(request)) || (await cacheRead(OFFLINE_PAGE)) ||
    new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CrankDoc — Offline</title><h1>You\'re offline.</h1><p>Reconnect to open CrankDoc.</p><a href="/">Try again</a></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})
}

async function networkFirst(request, navigation) {
  try {
    const response = await fetch(request)
    await cacheWrite(request,response)
    return response
  } catch {
    return navigation ? offlineNavigation(request) : (await cacheRead(request)) || unavailable()
  }
}

async function staticFirst(request) {
  const cached = await cacheRead(request)
  if (cached) return cached
  const response = await fetch(request)
  await cacheWrite(request,response)
  return response
}

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      isPath(url.pathname,'/admin') || isPath(url.pathname,'/api/admin') || isPath(url.pathname,'/api/vin') ||
      PRIVATE_PATHS.some(path => isPath(url.pathname,path))) return

  // This public app surface must never cache private HTML/RSC, signed-in
  // workspace, auth or account recovery. Unknown API calls remain network-only.
  const navigation = request.mode === 'navigate'
  if (CACHEABLE_API_PATHS.some(path => isPath(url.pathname,path)) || url.pathname.startsWith('/diagnose/')) {
    event.respondWith(networkFirst(request,navigation))
    return
  }
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(request).catch(unavailable))
    return
  }
  if (navigation && (url.pathname === '/' || url.pathname === OFFLINE_PAGE || PUBLIC_PAGE_PATHS.some(path => isPath(url.pathname,path)))) {
    event.respondWith(networkFirst(request,true))
    return
  }
  // Cache only known public static assets. Do not retain arbitrary RSC or
  // other same-origin requests. Hashed Next assets can hydrate loaded pages.
  if (publicStatic(url.pathname)) {
    event.respondWith(staticFirst(request))
  }
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(key => key.startsWith('crankdoc-') && key !== CACHE_NAME).map(key => caches.delete(key)))
  ).then(() => self.clients.claim()))
})
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting()
})
