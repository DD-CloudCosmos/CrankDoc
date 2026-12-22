import { Suspense } from 'react'
import { RecallList } from '@/components/RecallList'
import { PageContainer, PageHeader } from '@/components/PageHeader'

export default function RecallsPage() {
  return (
    <PageContainer>
      <PageHeader title="Recalls" subtitle="Browse cached US NHTSA safety recall records by make, model or year. Coverage is incomplete; absence here does not mean your bike is clear." />
      <p className="mb-4 text-muted-foreground text-[15px]">Verify your VIN with the manufacturer or <a href="https://www.nhtsa.gov/recalls" className="text-link underline">official US recall lookup</a>. For Europe, consult <a href="https://ec.europa.eu/safety-gate/" className="text-link underline">EU Safety Gate</a> and your local dealer.</p>
      <Suspense fallback={<div className="p-8 text-center text-muted-foreground">Loading...</div>}>
        <RecallList />
      </Suspense>
    </PageContainer>
  )
}
