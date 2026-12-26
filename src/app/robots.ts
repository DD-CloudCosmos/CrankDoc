import type { MetadataRoute } from 'next'
import { isIndexable,siteOrigin } from '@/lib/siteOrigin'
export default function robots():MetadataRoute.Robots {
  if(!isIndexable())return {rules:{userAgent:'*',disallow:'/'}}
  return {rules:{userAgent:'*',allow:'/',disallow:['/admin','/garage','/account','/api','/preview','/__/auth']},sitemap:siteOrigin()+'/sitemap.xml'}
}
