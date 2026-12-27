import type { MetadataRoute } from 'next'
import { siteOrigin,isIndexable } from '@/lib/siteOrigin'
import { workshopCards } from '@/lib/workshopCards'

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = siteOrigin()
  if(!isIndexable())return []

  return [
    { url: baseUrl, lastModified: new Date(), changeFrequency: 'weekly', priority: 1 },
    { url: `${baseUrl}/roadside`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/diagnose`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.9 },
    { url: `${baseUrl}/bikes`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/dtc`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.8 },
    ...workshopCards.map(card => ({ url: `${baseUrl}/workshop/${card.slug}`, lastModified: new Date(), changeFrequency: 'monthly' as const, priority: 0.7 })),
    { url: `${baseUrl}/vin`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.7 },
  ]
}
