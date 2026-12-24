'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { GroupedList, ListRow } from '@/components/ui/grouped-list'
import { RecentDiagnosticJobs } from '@/components/RecentDiagnosticJobs'
import { GarageQuickPicks } from '@/components/GarageQuickPicks'
import type { Motorcycle } from '@/types/database.types'

const CATEGORIES = ['All', 'Sport', 'Naked', 'Cruiser', 'Adventure', 'Scooter'] as const

interface DiagnoseBikeSelectorProps {
  motorcycles: Motorcycle[]
  treeCounts: Record<string, number>
  initialSymptom?: string
}

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1)
}

export function DiagnoseBikeSelector({ motorcycles, treeCounts, initialSymptom = '' }: DiagnoseBikeSelectorProps) {
  const [symptom, setSymptom] = useState(initialSymptom)
  const symptomParam = symptom.trim() ? `&symptom=${encodeURIComponent(symptom.trim())}` : ''
  const [selectedCategory, setSelectedCategory] = useState<string>('All')
  const [bikeQuery, setBikeQuery] = useState('')

  const tokens = bikeQuery.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const filteredMotorcycles = motorcycles.filter(moto => {
    const matchesCategory = selectedCategory === 'All' || moto.category === selectedCategory.toLowerCase()
    const label = [moto.make, moto.model, moto.generation, moto.year_start, moto.year_end].join(' ').toLowerCase()
    return matchesCategory && tokens.every(token => label.includes(token))
  })

  return (
    <div style={{ animation: 'riseIn 0.4s ease-out both' }}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3"><h1 className="text-[25px] font-semibold tracking-[-0.02em]">Select Your Motorcycle</h1><Link href="/roadside" className="inline-flex min-h-11 items-center text-[14px] font-medium text-link">Roadside check</Link></div>
      <label className="mb-2 block text-[15px] font-medium">
        <span className="sr-only">Search bikes</span>
        <input type="search" value={bikeQuery} onChange={event => setBikeQuery(event.target.value)} placeholder="Search make or model" className="block min-h-11 w-full rounded-[14px] border border-separator bg-card p-3 text-foreground" />
      </label>
      <div className="mb-3 flex flex-wrap items-start gap-x-4">
        <Link href={`/diagnose?bike=general${symptomParam}`} className="inline-flex min-h-11 items-center text-[15px] font-medium text-link">Browse general guides</Link>
        <span className="sr-only">Don&apos;t know your model?</span>
        <details className="max-w-full text-[14px] text-muted-foreground">
          <summary className="min-h-11 cursor-pointer py-3 text-link">{symptom.trim() ? 'Edit symptom' : 'Symptom first (optional)'}</summary>
          <label className="mt-1 block">What is happening with your bike?
            <input type="search" value={symptom} maxLength={120} onChange={event => setSymptom(event.target.value)} placeholder="e.g. rough idle, won't start" className="mt-1 block w-full min-h-11 rounded-[14px] border border-separator bg-card p-2 text-foreground" />
          </label>
        </details>
      </div>
      <RecentDiagnosticJobs compact />
      <GarageQuickPicks motorcycles={motorcycles} treeCounts={treeCounts} symptomParam={symptomParam} />

      {/* Category pills - horizontal scroll */}
      <div className="-mx-4 mb-3 hidden gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex md:px-0">
        {CATEGORIES.map((cat) => (
          <Button
            key={cat}
            variant={selectedCategory === cat ? 'pill-active' : 'pill'}
            size="sm"
            className="shrink-0"
            aria-pressed={selectedCategory === cat}
            onClick={() => setSelectedCategory(cat)}
          >
            {cat}
          </Button>
        ))}
      </div>

      {/* Bike list */}
      {filteredMotorcycles.length > 0 && (
        <GroupedList>
          {filteredMotorcycles.map((moto) => (
            <ListRow
              key={moto.id}
              href={`/diagnose?bike=${moto.id}${symptomParam}`}
              label={<span className="font-medium">{moto.make} {moto.model}</span>}
              subtitle={
                <span>
                  {moto.generation || `${moto.year_start}${moto.year_end ? `-${moto.year_end}` : '-present'}`}
                  <span className="hidden md:inline">{moto.category && ` · ${capitalize(moto.category)}`}
                  {moto.displacement_cc && ` · ${moto.displacement_cc}cc`}</span>
                </span>
              }
              detail={
                <span className="block max-w-[90px] text-right text-[13px] leading-snug">
                  {treeCounts[moto.id] ? `${treeCounts[moto.id]} guides` : 'General guidance'}
                </span>
              }
            />
          ))}
        </GroupedList>
      )}

      {filteredMotorcycles.length === 0 && <p className="py-4 text-sm text-muted-foreground">No matching bikes. Try a different model or browse general guides above.</p>}
    </div>
  )
}
