import Link from 'next/link'
import { vinLookupEnabled } from '@/lib/gcp/vin-lookup'
import { VinDecoder } from '@/components/VinDecoder'
import { PageContainer, PageHeader } from '@/components/PageHeader'

export const dynamic='force-dynamic'
export default function VinPage() {
  if(!vinLookupEnabled())return <PageContainer><PageHeader title="Find your motorcycle" subtitle="VIN lookup is temporarily unavailable. Choose the exact make, model and year instead."/><Link className="inline-flex min-h-11 items-center rounded-full bg-primary px-4 font-medium text-primary-foreground" href="/bikes">Browse motorcycles</Link></PageContainer>
  return (
    <PageContainer>
      <PageHeader
        title="VIN Decoder"
        subtitle="Decode your motorcycle's Vehicle Identification Number using NHTSA data."
      />
      <VinDecoder />
    </PageContainer>
  )
}
