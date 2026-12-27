// Optional local browser smoke: install Playwright's browser or supply the
// existing Chrome executable via CHROME_PATH. Isolated disposable browser
// context and loopback fixtures, never the user's real profile or production.
import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const map={'/manifest.json':['public/manifest.json','application/manifest+json'],'/sw.js':['public/sw.js','text/javascript'],'/offline.html':['public/offline.html','text/html'],'/icons/icon-192.png':['public/icons/icon-192.png','image/png'],'/icons/icon-512.png':['public/icons/icon-512.png','image/png']}
const server=createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url,'http://localhost').pathname
  if(map[pathname]){const [file,type]=map[pathname];res.setHeader('content-type',type);res.end(await readFile(file));return}
  res.setHeader('content-type','text/html');res.setHeader('cache-control',pathname==='/diagnose'?'public, max-age=60':'private, no-store')
  if(pathname==='/'){res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="manifest" href="/manifest.json"><h1>Online public landing fixture</h1><script>navigator.serviceWorker.register("/sw.js")</script>');return}
  if(pathname==='/diagnose'){res.end('<h1>Previously loaded public diagnostic fixture</h1>');return}
  if(pathname==='/workspace'){res.end('<h1>PRIVATE-FIXTURE-ONLY</h1>');return}
  res.statusCode=404;res.end('Not found')
 }catch{res.statusCode=500;res.end('Fixture error')}
})
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port
let browser
try {
 browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--disable-background-networking']})
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,serviceWorkers:'allow'})
 let page=await ctx.newPage()
 await page.goto(origin+'/');await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller))
 await page.goto(origin+'/workspace');await page.getByText('PRIVATE-FIXTURE-ONLY').waitFor()
 await page.goto(origin+'/diagnose');await page.getByText('Previously loaded public diagnostic fixture').waitFor()
 const keys=await page.evaluate(async()=>{const c=await caches.open('crankdoc-v6');return(await c.keys()).map(x=>new URL(x.url).pathname).sort()})
 assert(keys.includes('/offline.html'));assert(keys.includes('/diagnose'));assert(!keys.includes('/'));assert(!keys.includes('/workspace'))
 await page.close();await ctx.setOffline(true)
 page=await ctx.newPage();await page.goto(origin+'/');await page.getByRole('heading',{name:"You're offline."}).waitFor();await page.getByRole('link',{name:'Try diagnostics'}).waitFor()
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 await page.getByRole('link',{name:'Try diagnostics'}).click();await page.getByRole('heading',{name:'Previously loaded public diagnostic fixture'}).waitFor()
 let denied=false;try{await page.goto(origin+'/workspace',{timeout:5000})}catch{denied=true};assert(denied)
 console.log('PASS isolated mobile-sized real Chromium: cold offline launch, visible shell, cached public diagnosis, private workspace denied. Not an installed Android/device test.')
 await ctx.close()
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r))}
