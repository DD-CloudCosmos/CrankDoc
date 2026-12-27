import { getNativeIdentityConfig } from '@/lib/gcp/identity-config'
import { helperUrl,helperRedirect } from '@/lib/gcp/auth-helper'
import { readBoundedBody } from '@/lib/gcp/request-body'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const blocked=()=>new Response('Authentication helper unavailable',{status:503,headers:{'Cache-Control':'private, no-store'}})
async function proxyHelper(request:Request,{params}:{params:Promise<{parts:string[]}>}){
  const config=getNativeIdentityConfig()
  if(!config||process.env.CRANKDOC_GCP_OAUTH_HELPER_ENABLED!=='true')return blocked()
  const upstream=helperUrl(config.projectId,(await params).parts,new URL(request.url).search)
  if(!upstream)return new Response('Not found',{status:404,headers:{'Cache-Control':'private, no-store'}})
  try {
    const headers=new Headers()
    // Never pass our app session/CSRF cookies, admin credentials, Authorization,
    // forwarded headers, or original user IP to the upstream helper.
    for(const name of ['accept','content-type','user-agent']){
      const value=request.headers.get(name);if(value)headers.set(name,value)
    }
    const body=request.method==='POST'?await readBoundedBody(request,100000):undefined
    if(body===null)return new Response('Invalid request',{status:413,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
    const response=await fetch(upstream,{method:request.method,headers,body,redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)})
    const output=new Headers({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'})
    const content=response.headers.get('content-type');if(content)output.set('Content-Type',content)
    // Keep redirect semantics, but only to the same approved app and actual
    // configured providers. Do not expose upstream Set-Cookie or auth headers.
    const location=response.headers.get('location')
    if(location){const redirected=helperRedirect(location,upstream,config.origin);if(!redirected)return blocked();output.set('Location',redirected)}
    return new Response(response.body,{status:response.status,headers:output})
  }catch{return blocked()}
}
export const GET=proxyHelper
export const POST=proxyHelper
