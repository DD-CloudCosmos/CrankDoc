import { siteOrigin } from './siteOrigin'
export function generateWebApplicationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'CrankDoc',
    description: 'Motorcycle diagnostic troubleshooting web application',
    url: siteOrigin(),
    applicationCategory: 'UtilityApplication',
    operatingSystem: 'Any',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
  }
}
