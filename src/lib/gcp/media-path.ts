/** Public reference namespaces only. The private manuals bucket is never an
 * HTTP-serving input, even if a caller forges a namespace or traversal path. */
export type ReferenceNamespace='motorcycle-images'|'technical-docs'
export function referenceKey(namespace:unknown,key:unknown):string|null {
  if(namespace!=='motorcycle-images'&&namespace!=='technical-docs')return null
  if(!Array.isArray(key)||!key.length||key.length>50)return null
  if(key.some(segment=>typeof segment!=='string'||!segment||segment==='.'||segment==='..'||/[/\\\x00-\x1f\x7f%]/.test(segment)))return null
  const path=namespace+'/'+key.join('/')
  if(path.length>1024)return null
  return path
}
export function publicMediaType(type:unknown):string|null {
  return typeof type==='string'&&['image/jpeg','image/png','image/webp','image/gif','image/svg+xml','application/pdf'].includes(type)?type:null
}
