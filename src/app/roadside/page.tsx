import type { Metadata } from 'next'
import { PageContainer, PageHeader } from '@/components/PageHeader'
import { SafeDisclaimer } from '@/components/SafeDisclaimer'
import { RoadsideCheck } from './RoadsideCheck'

export const metadata: Metadata = {
  title: 'Roadside check',
  description: 'Stop, assess obvious dangers and find the next step when a motorcycle develops a fault. Not a roadworthiness assessment.',
}

export default function RoadsidePage() {
  return <PageContainer narrow>
    <PageHeader title="Roadside check" subtitle="Decide what help to seek, not whether a bike is safe to ride." />
    <RoadsideCheck />
    <div className="mt-6"><SafeDisclaimer /></div>
    <details className="mt-4 rounded-[14px] bg-input p-4 text-sm text-muted-foreground">
      <summary className="cursor-pointer font-medium text-foreground">Safety references and limits</summary>
      <p className="mt-3">Road rules and emergency procedures vary by country. Follow local emergency and recovery instructions and your own motorcycle manual. This check is intentionally conservative and cannot inspect the bike or certify roadworthiness.</p>
      <ul className="mt-2 space-y-2">
        <li><a href="https://www.gov.uk/guidance/the-highway-code/breakdowns-and-incidents-274-to-287" className="text-link underline" target="_blank" rel="noreferrer">UK Highway Code: breakdowns and incidents</a></li>
        <li><a href="https://www.police.be/5998/fr/actualites/securite-routiere-panne-accident-comment-securiser-les-lieux" className="text-link underline" target="_blank" rel="noreferrer">Belgian Federal Police: breakdown and incident safety (French)</a></li>
        <li><a href="https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/R_0M01_RM_0620_R1250GS_01.pdf" className="text-link underline" target="_blank" rel="noreferrer">BMW R1250GS rider manual: example warning indicators</a></li>
      </ul>
    </details>
  </PageContainer>
}
