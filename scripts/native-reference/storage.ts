import { Storage } from '@google-cloud/storage'
import { digest,refAssetKey } from './patch'
export type Config={project:string,inputBucket:string,referenceBucket:string}
export async function readApprovedObject(config:Config,key:string,generation:string,sha256:string,maxBytes:number){
 if(!/^reviewed\/[A-Za-z0-9][A-Za-z0-9._/-]{0,250}$/.test(key)||key.split('/').some(x=>!x||x==='.'||x==='..')||!/^\d{1,24}$/.test(generation)||!/^[a-f0-9]{64}$/.test(sha256)||!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>64*1024*1024)throw Error('Invalid reviewed object selection')
 const file=new Storage({projectId:config.project}).bucket(config.inputBucket).file(key,{generation})
 const [meta]=await file.getMetadata()
 if(String(meta.generation)!==generation||!Number.isSafeInteger(Number(meta.size))||Number(meta.size)<1||Number(meta.size)>maxBytes)throw Error('Input generation or byte limit mismatch')
 const [bytes]=await file.download({validation:'crc32c'})
 if(bytes.length!==Number(meta.size)||digest(bytes)!==sha256)throw Error('Reviewed input hash mismatch')
 return {bytes,mime:meta.contentType??''}
}
function verifyMagic(bytes:Buffer,mime:string){
 return (mime==='image/jpeg'&&bytes.subarray(0,3).equals(Buffer.from([0xff,0xd8,0xff])))||
 (mime==='image/png'&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))||
 (mime==='image/webp'&&bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP')||
 (mime==='application/pdf'&&bytes.subarray(0,5).toString()==='%PDF-')
}
export function verifyReferenceAsset(bytes:Buffer,mime:string,path:string){
 const key=refAssetKey('/media/'+path)
 const extensions:Record<string,RegExp>={'image/jpeg':/\.jpe?g$/i,'image/png':/\.png$/i,'image/webp':/\.webp$/i,'application/pdf':/\.pdf$/i}
 if(!extensions[mime]?.test(key))throw Error('Reference extension and MIME mismatch')
 if(key.startsWith('motorcycle-images/')&&!mime.startsWith('image/')||key.startsWith('technical-docs/')&&mime!=='application/pdf'||!verifyMagic(bytes,mime))throw Error('MIME and bytes do not match approved reference namespace')
 return key
}
export async function checkAssets(config:Config,keys:string[]){
 const bucket=new Storage({projectId:config.project}).bucket(config.referenceBucket)
 for(const key of keys){const [m]=await bucket.file(key).getMetadata();if(!m.size||Number(m.size)<1||!['image/jpeg','image/png','image/webp','image/gif','image/svg+xml','application/pdf'].includes(m.contentType??''))throw Error('Reference object missing or incompatible')}
}
export async function copyApprovedAsset(config:Config,object:{bytes:Buffer,mime:string},destination:string,apply:boolean){
 const key=verifyReferenceAsset(object.bytes,object.mime,destination)
 if(!apply)return {key,bytes:object.bytes.length,sha256:digest(object.bytes),applied:false}
 const file=new Storage({projectId:config.project}).bucket(config.referenceBucket).file(key)
 try{await file.save(object.bytes,{metadata:{contentType:object.mime,metadata:{sha256:digest(object.bytes)}},resumable:false,validation:'crc32c',preconditionOpts:{ifGenerationMatch:0}})}
 catch(e){if(typeof e!=='object'||e===null||!('code' in e)||Number(e.code)!==412)throw e;const [m]=await file.getMetadata();if(Number(m.size)!==object.bytes.length||m.contentType!==object.mime)throw Error('Existing reference object cannot be overwritten');const [old]=await file.download({validation:'crc32c'});if(digest(old)!==digest(object.bytes))throw Error('Existing reference object cannot be overwritten');return {key,applied:true,duplicate:true}}
 return {key,applied:true,duplicate:false}
}
