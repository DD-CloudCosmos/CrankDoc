/** Fixed same-origin reverse-proxy target for Firebase redirect helper.
 * Never turn this endpoint into a user-controlled open proxy. */
export function helperUrl(projectId:string,parts:string[],query:string):URL|null {
 if(!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId)||!parts.length||parts.length>5||parts.some(part=>!part||part==='.'||part==='..'||!/^[a-zA-Z0-9_.-]+$/.test(part)))return null
 const url=new URL('https://'+projectId+'.firebaseapp.com/__/auth/'+parts.join('/'))
 url.search=query
 return url
}
export function helperRedirect(location:string,upstream:URL,siteOrigin:string):string|null {
 try{
  const target=new URL(location,upstream)
  if(target.protocol!=='https:'||target.username||target.password)return null
  if(target.origin===upstream.origin&&target.pathname.startsWith('/__/auth/'))return siteOrigin+target.pathname+target.search+target.hash
  if(target.origin===siteOrigin||target.origin==='https://accounts.google.com'||target.origin==='https://appleid.apple.com')return target.toString()
  return null
 }catch{return null}
}
