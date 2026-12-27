import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer,configuration } from '../../information-site/server.mjs';
const server=createServer(configuration({CRANKDOC_INFO_OFFICE:'Synthetic test office (not published)',CRANKDOC_INFO_CONTACT_URL:'https://docs.google.com/forms/d/e/synthetic/viewform',CRANKDOC_INFO_EFFECTIVE_DATE:'2026-12-27'}));
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
let browser;try{
 browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--disable-background-networking']});
 for(const width of [360,390,430,768,1440]){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500});
  const page=await ctx.newPage();let remote=0;await page.route('**/*',route=>{if(route.request().url().startsWith(origin+'/'))return route.continue();remote++;return route.abort()});
  let response=await page.goto(origin+'/');assert.equal(response.status(),200);await page.getByRole('heading',{name:/Find the fault/}).waitFor();await page.getByText('The diagnostic tools and accounts are not yet open',{exact:false}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.equal(await page.evaluate(()=>navigator.serviceWorker?.controller??null),null);
  if(process.env.INFO_SCREENSHOTS&&[390,1440].includes(width))await page.screenshot({path:process.env.INFO_SCREENSHOTS+`/information-${width}.png`,fullPage:true});
  await page.getByRole('link',{name:'Contact',exact:true}).click();await page.getByRole('heading',{name:'Legal & privacy'}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.equal(await page.getByRole('link',{name:/send a message through/i}).getAttribute('href'),'https://docs.google.com/forms/d/e/synthetic/viewform');
  await page.getByRole('link',{name:'Terms of use',exact:true}).click();await page.getByRole('heading',{name:'Terms of use'}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.equal(remote,0);assert.equal((await ctx.cookies()).length,0);
  if(width===390){response=await page.goto(origin+'/diagnose');assert.equal(response.status(),404);response=await page.goto(origin+'/api/gcp/session');assert.equal(response.status(),404);}
  console.log(`PASS ${width}px: responsive landing and legal pages, no cookies or third-party requests, private app closed`);await ctx.close();
 }
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
