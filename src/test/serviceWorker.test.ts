import { describe, it, expect, vi, beforeEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'

/** Fixture runs the actual worker with mocked fetch/CacheStorage. This is
 * routing and privacy behavior, not an installed-device hydration test. */
type Handler = (event: unknown) => void
function loadServiceWorker() {
  const listeners: Record<string, Handler> = {}
  const cache = { put: vi.fn(), addAll: vi.fn(), match: vi.fn(async (request: unknown): Promise<unknown> => { void request; return 'cached-response' }) }
  const caches = {open:vi.fn(async () => cache),keys:vi.fn(async ():Promise<string[]>=>[]),delete:vi.fn()}
  const fetchMock=vi.fn()
  const sandbox={self:{location:{origin:'https://crankdoc.app'},addEventListener:(type:string,fn:Handler)=>(listeners[type]=fn),clients:{claim:vi.fn()}},caches,fetch:fetchMock,URL,Promise,Response}
  const source=fs.readFileSync(path.join(process.cwd(),'public/sw.js'),'utf8')
  vm.runInNewContext(source,sandbox)
  async function dispatchFetch(url:string,mode='no-cors',method='GET'){
    let responded:Promise<unknown>|undefined
    listeners.fetch({request:{url,mode,method},respondWith:(p:Promise<unknown>)=>(responded=p)})
    return responded
  }
  async function lifecycle(name:'install'|'activate'){
    let result:Promise<unknown>|undefined
    listeners[name]({waitUntil:(p:Promise<unknown>)=>(result=p)})
    await result
  }
  return {listeners,caches,cache,fetchMock,dispatchFetch,lifecycle,source}
}
const okResponse={ok:true,clone:()=> 'clone'}
describe('service worker',()=>{
  let sw:ReturnType<typeof loadServiceWorker>
  beforeEach(()=>{sw=loadServiceWorker()})

  it('pins the legacy same-origin manifest identity and public launch route',()=>{
    const manifest=JSON.parse(fs.readFileSync(path.join(process.cwd(),'public/manifest.json'),'utf8'))
    expect(manifest.id).toBe('/')
    expect(manifest.start_url).toBe('/')
    expect(manifest.scope).toBe('/')
    expect(sw.source).toContain("const CACHE_NAME = 'crankdoc-v6'")
  })
  it('installs only a static offline shell and icons, never dynamic or private pages',async()=>{
    await sw.lifecycle('install')
    expect(sw.cache.addAll).toHaveBeenCalledWith(['/offline.html','/icons/icon-192.png','/icons/icon-512.png'])
    const shell=fs.readFileSync(path.join(process.cwd(),'public/offline.html'),'utf8')
    expect(shell).toContain("You're offline.")
    expect(shell).toContain('synced workshop need an internet connection')
    expect(shell).not.toMatch(/<script|https?:\/\//i)
  })
  it('renders the normal public launch online and safely caches only permitted responses',async()=>{
    sw.fetchMock.mockResolvedValue(okResponse)
    expect(await sw.dispatchFetch('https://crankdoc.app/','navigate')).toBe(okResponse)
    expect(sw.cache.match).not.toHaveBeenCalled()
    expect(sw.cache.put).toHaveBeenCalled()
  })
  it('opens a self-contained offline shell from the manifest start URL even when dynamic landing is not cached',async()=>{
    sw.fetchMock.mockRejectedValue(new Error('offline'))
    sw.cache.match.mockImplementation(async request=>request==='/offline.html'?'static-offline-shell':undefined)
    expect(await sw.dispatchFetch('https://crankdoc.app/','navigate')).toBe('static-offline-shell')
    expect(sw.cache.put).not.toHaveBeenCalled()
  })
  it('has a readable offline error even when the cache was evicted',async()=>{
    sw.fetchMock.mockRejectedValue(new Error('offline'))
    sw.cache.match.mockResolvedValue(undefined)
    const result=await sw.dispatchFetch('https://crankdoc.app/','navigate') as Response
    expect(result.status).toBe(503)
    expect(result.headers.get('Content-Type')).toContain('text/html')
    expect(await result.text()).toContain("You're offline.")
  })
  it('falls back to the previously cached public page in this version when offline',async()=>{
    sw.fetchMock.mockRejectedValue(new Error('offline'))
    expect(await sw.dispatchFetch('https://crankdoc.app/bikes','navigate')).toBe('cached-response')
    expect(sw.caches.open).toHaveBeenCalledWith('crankdoc-v6')
  })
  it('keeps cache-first for known public static assets and stores fetched hashed assets',async()=>{
    expect(await sw.dispatchFetch('https://crankdoc.app/icons/icon-192.png')).toBe('cached-response')
    expect(sw.fetchMock).not.toHaveBeenCalled()
    sw.cache.match.mockResolvedValue(undefined)
    sw.fetchMock.mockResolvedValue(okResponse)
    expect(await sw.dispatchFetch('https://crankdoc.app/_next/static/chunks/123.js')).toBe(okResponse)
    expect(sw.cache.put).toHaveBeenCalled()
  })
  it('never caches admin, VIN, cross-origin or non-GET traffic',async()=>{
    for(const url of ['https://crankdoc.app/admin/manuals','https://crankdoc.app/api/admin/login','https://crankdoc.app/api/vin?vin=test','https://other.example/']){
      expect(await sw.dispatchFetch(url,'navigate')).toBeUndefined()
    }
    expect(await sw.dispatchFetch('https://crankdoc.app/api/search','cors','POST')).toBeUndefined()
    expect(sw.cache.put).not.toHaveBeenCalled()
  })
  it('does not intercept or cache private workspace and auth requests online or offline',async()=>{
    sw.fetchMock.mockRejectedValue(new Error('offline'))
    for(const path of ['/workspace','/workspace?_rsc=x','/garage','/garage/diagnose/123','/account','/account/erasure','/auth/callback','/api/garage/jobs','/api/gcp/session','/__/auth/handler','/__/firebase/init.json','/api/health']){
      expect(await sw.dispatchFetch('https://crankdoc.app'+path,'navigate')).toBeUndefined()
      expect(await sw.dispatchFetch('https://crankdoc.app'+path,'cors')).toBeUndefined()
    }
    expect(sw.cache.put).not.toHaveBeenCalled()
    expect(sw.cache.match).not.toHaveBeenCalled()
  })
  it('does not cache arbitrary navigation, media, RSC or unknown API responses',async()=>{
    for(const path of ['/guest-transfer','/preview/workspace','/privacy','/media/private-manuals/example.pdf']){
      expect(await sw.dispatchFetch('https://crankdoc.app'+path,'navigate')).toBeUndefined()
    }
    expect(await sw.dispatchFetch('https://crankdoc.app/?_rsc=x','cors')).toBeUndefined()
    sw.fetchMock.mockResolvedValue(okResponse)
    expect(await sw.dispatchFetch('https://crankdoc.app/api/unknown')).toBe(okResponse)
    expect(sw.cache.put).not.toHaveBeenCalled()
  })
  it('does not cache responses explicitly marked private or no-store',async()=>{
    sw.fetchMock.mockResolvedValue({...okResponse,headers:new Headers({'Cache-Control':'private, no-store'})})
    await sw.dispatchFetch('https://crankdoc.app/','navigate')
    await sw.dispatchFetch('https://crankdoc.app/diagnose/abc','navigate')
    await sw.dispatchFetch('https://crankdoc.app/api/dtc?q=P0107')
    expect(sw.cache.put).not.toHaveBeenCalled()
  })
  it('uses network-first for guide pages and the DTC API',async()=>{
    sw.fetchMock.mockResolvedValue(okResponse)
    expect(await sw.dispatchFetch('https://crankdoc.app/diagnose/abc')).toBe(okResponse)
    expect(await sw.dispatchFetch('https://crankdoc.app/api/dtc?q=P0107')).toBe(okResponse)
  })
  it('purges only old CrankDoc caches, preserving unrelated origin caches',async()=>{
    sw.caches.keys.mockResolvedValue(['crankdoc-v5','crankdoc-v6','unrelated-cache'])
    await sw.lifecycle('activate')
    expect(sw.caches.delete).toHaveBeenCalledTimes(1)
    expect(sw.caches.delete).toHaveBeenCalledWith('crankdoc-v5')
  })
})
