import { Storage } from '@google-cloud/storage'
import { Readable } from 'node:stream'
import { referenceKey,publicMediaType } from '@/lib/gcp/media-path'
export const runtime='nodejs'
export const dynamic='force-dynamic'
function unavailable(status=404) {return new Response('Reference unavailable',{status,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'}})}
export async function GET(_request:Request,{params}:{params:Promise<{namespace:string;key:string[]}>}) {
  if(process.env.CRANKDOC_GCP_STORAGE_ENABLED!=='true'||process.env.CRANKDOC_GCP_WORKLOAD!=='public')return unavailable()
  const {namespace,key}=await params
  const objectName=referenceKey(namespace,key)
  const projectId=process.env.CRANKDOC_GCP_PROJECT_ID
  const bucketName=process.env.CRANKDOC_REFERENCE_BUCKET
  if(!objectName||!projectId||!bucketName)return unavailable()
  try {
    // ADC for the public service account; its IAM allows only reference bucket.
    const file=new Storage({projectId}).bucket(bucketName).file(objectName)
    const [metadata]=await file.getMetadata()
    const contentType=publicMediaType(metadata.contentType)
    const bytes=Number(metadata.size)
    if(!contentType||!Number.isSafeInteger(bytes)||bytes<1||bytes>128*1024*1024||(metadata.contentEncoding&&metadata.contentEncoding!=='identity'))return unavailable()
    const body=Readable.toWeb(file.createReadStream({validation:'crc32c'})) as ReadableStream<Uint8Array>
    return new Response(body,{status:200,headers:{
      'Content-Type':contentType,'Content-Length':String(bytes),
      'Cache-Control':'public, max-age=3600',
      'X-Content-Type-Options':'nosniff',
      // Even if a reference SVG is navigated directly it cannot execute scripts
      // or interact with the app/session as a same-origin document.
      'Content-Security-Policy':"sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:",
      'Referrer-Policy':'no-referrer',
    }})
  }catch{return unavailable()}
}
