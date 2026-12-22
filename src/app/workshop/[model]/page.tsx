import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { PageContainer, PageHeader } from '@/components/PageHeader'
import { SafeDisclaimer } from '@/components/SafeDisclaimer'
import { findWorkshopCard, workshopCards } from '@/lib/workshopCards'
import { PrintCardButton } from './PrintCardButton'

interface Props { params: Promise<{ model:string }> }
export function generateStaticParams() { return workshopCards.map(card => ({model:card.slug})) }
export async function generateMetadata({params}:Props):Promise<Metadata> {
  const card=findWorkshopCard((await params).model)
  return {title:card ? `${card.model} workshop card` : 'Workshop card not found'}
}

export default async function WorkshopPage({params}:Props) {
  const card=findWorkshopCard((await params).model)
  if (!card) notFound()
  return <PageContainer narrow className="print:max-w-none print:p-0 print:text-black">
    <Link href={card.referencePath} className="mb-4 inline-block text-sm text-link underline print:hidden">Back to full bike reference</Link>
    <article aria-label="Workshop card" className="space-y-5 rounded-[20px] bg-card p-4 shadow-card sm:p-6 print:bg-white print:p-0 print:shadow-none">
      <PageHeader title={card.model} eyebrow="Workshop card" subtitle={card.scope} actions={<PrintCardButton />} />
      <p className="text-sm text-muted-foreground print:text-black">Quick reference, not a workshop procedure. Confirm the exact model and market, measurement conditions and manual before work. Values not available in the source are omitted.</p>
      {card.sections.map(section => <section key={section.title} className="break-inside-avoid">
        <h2 className="mb-2 text-lg font-semibold">{section.title}</h2>
        <dl className="overflow-hidden rounded-[12px] border border-separator">
          {section.rows.map(row => <div key={row.label} className="grid grid-cols-1 gap-1 border-b border-separator px-3 py-2 text-sm last:border-b-0 sm:grid-cols-[1fr_2fr] print:grid-cols-[1fr_2fr]"><dt className="text-muted-foreground print:text-black">{row.label}</dt><dd className="font-medium">{row.value}</dd></div>)}
        </dl>
      </section>)}
      <div className="break-inside-avoid text-sm text-muted-foreground print:text-black"><p className="font-semibold text-foreground print:text-black">Source</p><p>{card.source}</p>{card.sourceUrl && <a className="text-link underline print:text-black" href={card.sourceUrl} target="_blank" rel="noreferrer">Manufacturer reference</a>}</div>
      <SafeDisclaimer />
    </article>
    <Link href={`/diagnose?bike=${card.bikeId}`} className="mt-4 inline-block text-link underline print:hidden">Diagnose this model</Link>
  </PageContainer>
}
