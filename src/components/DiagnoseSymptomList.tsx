'use client'

import { useState } from 'react'
import { matchesSymptom } from '@/lib/diagnosticScope'
import Link from 'next/link'
import { Zap, Cog, Fuel, Thermometer, CircleStop, ArrowUpDown, Wind, Power, Settings, Wrench } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { GroupedList, ListRow, IconTile } from '@/components/ui/grouped-list'
import { DIFFICULTY_STYLES } from '@/lib/badgeStyles'
import { TreeSkillFlag } from '@/components/SkillNotice'
import type { Motorcycle, DiagnosticTree } from '@/types/database.types'
import type { LucideIcon } from 'lucide-react'

const CATEGORY_CONFIG: Record<string, { icon: LucideIcon; label: string }> = {
  electrical: { icon: Zap, label: 'Electrical' },
  engine: { icon: Cog, label: 'Engine' },
  fuel: { icon: Fuel, label: 'Fuel System' },
  cooling: { icon: Thermometer, label: 'Cooling' },
  brakes: { icon: CircleStop, label: 'Brakes' },
  suspension: { icon: ArrowUpDown, label: 'Suspension' },
  exhaust: { icon: Wind, label: 'Exhaust' },
  starting: { icon: Power, label: 'Starting' },
  transmission: { icon: Settings, label: 'Transmission' },
  general: { icon: Wrench, label: 'General' },
}

interface DiagnoseSymptomListProps {
  motorcycle: Motorcycle | null
  trees: DiagnosticTree[]
  generalTrees?: DiagnosticTree[]
  bikeId: string
  initialSymptom?: string
}

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1)
}

function groupTreesByCategory(trees: DiagnosticTree[]): Record<string, DiagnosticTree[]> {
  const grouped: Record<string, DiagnosticTree[]> = {}
  for (const tree of trees) {
    const category = tree.category || 'general'
    if (!grouped[category]) {
      grouped[category] = []
    }
    grouped[category].push(tree)
  }
  return grouped
}


// iOS Settings-style coloured tiles per category (decorative; the label carries meaning)
const CATEGORY_TILE: Record<string, string> = {
  electrical: 'bg-[#FF9500]',
  engine: 'bg-[#8E8E93]',
  fuel: 'bg-[#34C759]',
  cooling: 'bg-[#0A84FF]',
  brakes: 'bg-[#FF3B30]',
  suspension: 'bg-[#5856D6]',
  exhaust: 'bg-[#636366]',
  starting: 'bg-[#FFCC00]',
  transmission: 'bg-[#AF52DE]',
  general: 'bg-[#8E8E93]',
}

export function DiagnoseSymptomList({ motorcycle, trees, generalTrees = [], bikeId, initialSymptom = '' }: DiagnoseSymptomListProps) {
  const [query, setQuery] = useState(initialSymptom)
  const filtered = trees.filter(tree => matchesSymptom(tree, query))
  const fallback = generalTrees.filter(tree => matchesSymptom(tree, query))
  const grouped = groupTreesByCategory(filtered)

  return (
    <div className="space-y-3" style={{ animation: 'riseIn 0.4s ease-out both' }}>
      {/* Bike context */}
      <div className="flex items-center justify-between gap-3 border-b border-separator pb-2">
        <div className="min-w-0">
          {motorcycle ? (
            <>
              <p className="text-[17px] font-semibold">{motorcycle.make} {motorcycle.model}</p>
              <p className="text-[15px] text-muted-foreground">
                {motorcycle.generation || `${motorcycle.year_start}${motorcycle.year_end ? `-${motorcycle.year_end}` : '-present'}`}
                {motorcycle.category && ` · ${capitalize(motorcycle.category)}`}
              </p>
            </>
          ) : (
            <>
              <p className="text-[17px] font-semibold">General Guides</p>
              <p className="text-[15px] text-muted-foreground">General motorcycle and scooter troubleshooting</p>
            </>
          )}
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link href={query ? `/diagnose?symptom=${encodeURIComponent(query)}` : "/diagnose"}>Change</Link>
        </Button>
      </div>

      <div>
        <h1 className="mb-2 text-[22px] font-semibold tracking-[-0.02em]">What&apos;s the problem?</h1>

        <label className="mb-3 block text-[15px] font-medium">
          Search symptoms
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="e.g. won't start, stalling, battery" className="mt-2 block w-full rounded-[14px] border border-separator bg-card p-3 text-foreground" />
        </label>
        {filtered.length === 0 ? (
          <div className="rounded-[12px] bg-card px-4 py-3 text-left">
            <p className="text-muted-foreground">{query ? (motorcycle ? 'No model-specific results for this symptom.' : 'No matching diagnostic guides.') : motorcycle ? 'No model-specific diagnostic guides yet.' : 'No matching diagnostic guides.'}</p>
            {fallback.length === 0 && <Link href="/diagnose?bike=general" className="mt-2 inline-block text-[15px] text-link hover:underline">Browse general guides</Link>}
            {query && <button type="button" className="ml-3 text-link" onClick={() => setQuery('')}>Clear search</button>}
          </div>
        ) : (
          <div className="space-y-3">
            {Object.entries(grouped).map(([category, categoryTrees]) => {
              const config = CATEGORY_CONFIG[category] || CATEGORY_CONFIG.general
              const Icon = config.icon
              return (
                <GroupedList key={category} header={config.label}>
                  {categoryTrees.map((tree) => (
                    <ListRow
                      key={tree.id}
                      href={`/diagnose/${tree.id}`}
                      leading={
                        <IconTile className={`hidden md:flex ${CATEGORY_TILE[category] ?? CATEGORY_TILE.general}`}>
                          <Icon />
                        </IconTile>
                      }
                      label={<span className="font-medium">{tree.title}</span>}
                      subtitle={
                        <span className="flex flex-col gap-1 pt-0.5">
                          {tree.description && <span className="hidden md:line-clamp-1">{tree.description}</span>}
                          <span className="flex flex-wrap items-center gap-2">
                            {tree.difficulty && DIFFICULTY_STYLES[tree.difficulty] && (
                              <Badge variant="outline" className={DIFFICULTY_STYLES[tree.difficulty].badgeClass}>
                                {DIFFICULTY_STYLES[tree.difficulty].label}
                              </Badge>
                            )}
                            <TreeSkillFlag difficulty={tree.difficulty} />
                          </span>
                        </span>
                      }
                    />
                  ))}
                </GroupedList>
              )
            })}
          </div>
        )}
      </div>
      {motorcycle && fallback.length > 0 && (
        <section aria-label="General guidance" className="space-y-2">
          <details open={filtered.length === 0 || undefined} className="space-y-2">
          <summary className="min-h-11 cursor-pointer py-3 text-[16px] font-semibold text-link">General guidance ({fallback.length})</summary>
          <p className="text-[15px] text-muted-foreground">These guides are not specific to this model. Check that the component and procedure apply; use the correct manufacturer reference for specifications.</p>
          <GroupedList>
            {fallback.map(tree => (
              <ListRow key={tree.id} href={`/diagnose/${tree.id}?bike=${encodeURIComponent(bikeId)}`} label={tree.title} subtitle={<span><span className="block">General guide<span className="hidden md:inline"> · {tree.description}</span></span><TreeSkillFlag difficulty={tree.difficulty} /></span>} />
            ))}
          </GroupedList>
          </details>
        </section>
      )}
    </div>
  )
}
