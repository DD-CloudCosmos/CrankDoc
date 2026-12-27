export function siteOrigin():string {
  const hint=process.env.NEXT_PUBLIC_SITE_URL
  if(hint)try{const url=new URL(hint);if(url.protocol==='https:'&&url.pathname==='/'&&!url.username&&!url.password&&!url.search&&!url.hash)return url.origin}catch{ /* use legacy default only outside GCP */ }
  if(process.env.NEXT_PUBLIC_CRANKDOC_HOSTING==='google')throw new Error('Google Cloud requires an approved HTTPS origin at build time')
  return 'https://crankdoc.vercel.app'
}
export function isIndexable() {
  return process.env.VERCEL_ENV!=='preview'&&
    (process.env.NEXT_PUBLIC_CRANKDOC_HOSTING!=='google'||process.env.NEXT_PUBLIC_CRANKDOC_ENVIRONMENT==='production')
}
