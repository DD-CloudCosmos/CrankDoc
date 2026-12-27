// Source only: no Cloud Run service, IAM bindings or activation in IaC.
import {createServer} from 'node:http'
import {Readable} from 'node:stream'
import {assertReceiptServiceConfig} from './receipt-config'
import {receiptCaller} from './receipt-caller'
import {ScopedReceiptRepository,withErasureClient,withExclusiveRequest} from './database'
import {receiptWriterLedger} from './ledger'
import {confirmReceipt,handleReceiptRequest} from './receipt-intake'
function main(){
 const config=assertReceiptServiceConfig(),verify=receiptCaller(config),ledger=receiptWriterLedger(config.project,config.bucket)
 const confirm=(id:string)=>withErasureClient(config,client=>withExclusiveRequest(client,id,()=>confirmReceipt(id,new ScopedReceiptRepository(client,config,id),ledger)))
 const port=Number(process.env.PORT??8080);if(!Number.isSafeInteger(port)||port<1||port>65535)throw Error('Invalid private service port')
 const server=createServer(async(req,res)=>{
  try{
   if(req.method!=='POST'||req.url!=='/receipt'||req.headersDistinct.authorization?.length!==1){res.writeHead(404,{'Cache-Control':'no-store'});res.end();return}
   const headers=new Headers();for(const [key,value] of Object.entries(req.headers)){if(typeof value==='string')headers.set(key,value);else if(Array.isArray(value))for(const item of value)headers.append(key,item)}
   const request=new Request(config.origin+'/receipt',{method:'POST',headers,body:Readable.toWeb(req) as ReadableStream<Uint8Array>,duplex:'half'} as RequestInit)
   const response=await handleReceiptRequest(request,config.origin,verify,confirm)
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text())
  }catch{if(!res.headersSent)res.writeHead(503,{'Cache-Control':'no-store'});res.end()}
 })
 server.headersTimeout=5000;server.requestTimeout=15000;server.listen(port,'0.0.0.0')
}
try{main()}catch{console.error('Private receipt service disabled or unavailable. No credentials or private contents logged.');process.exitCode=1}
