'use client'

import Link from 'next/link'
import { Plus, ChevronRight } from 'lucide-react'
import { BikeThumb } from '@/components/BikeThumb'
import { GroupedList, ListRow } from '@/components/ui/grouped-list'
import { useGarage } from '@/hooks/useGarage'
import { garageBikeVariant, type GarageBikeOption } from '@/lib/garage'

interface GarageStripProps {
  bikes: GarageBikeOption[]
  /** When supplied by Home, allow a visitor to opt in to setup. */
  onEdit?: () => void
}

export function GarageStrip({ bikes, onEdit }: GarageStripProps) {
  const { garage, reopenOnboarding } = useGarage()
  if (!garage || (!garage.onboarded && !onEdit)) return null

  const myBikes = bikes.filter(bike => garage.bikeIds.includes(bike.id))
  const edit = onEdit ?? reopenOnboarding

  function row(bike: GarageBikeOption) {
    return (
      <Link key={bike.id} href={`/diagnose?bike=${bike.id}`}
        aria-label={['Diagnose', bike.make, bike.model, garageBikeVariant(bike)].filter(Boolean).join(' ')}
        className="flex min-h-[64px] items-center gap-3 border-b border-separator px-4 py-2 last:border-b-0 hover:bg-accent/60 focus-visible:bg-accent focus-visible:outline-none">
        <BikeThumb imageUrl={bike.imageUrl} alt="" className="h-11 w-14 shrink-0 rounded-[8px]" />
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-medium leading-snug">{bike.make} {bike.model}</span>
          <span className="block text-[13px] leading-snug text-muted-foreground">
            {garageBikeVariant(bike) && <span>{garageBikeVariant(bike)} · </span>}
            <span>{bike.treeCount ? `${bike.treeCount} model-specific ${bike.treeCount === 1 ? 'guide' : 'guides'}` : 'General guidance'}</span>
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
      </Link>
    )
  }

  return (
    <section aria-labelledby="garage-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="garage-title" className="text-[20px] font-semibold tracking-[-0.02em]">Your Garage</h2>
        {myBikes.length > 0 && <button id="garage-edit" type="button" onClick={edit} className="min-h-11 px-2 text-[15px] font-medium text-link">Edit</button>}
      </div>
      {myBikes.length ? (
        <div className="mt-1 space-y-2">
          <GroupedList>{myBikes.slice(0, 3).map(row)}</GroupedList>
          {myBikes.length > 3 && <details className="text-[15px]"><summary className="min-h-11 cursor-pointer py-3 text-link">Show {myBikes.length - 3} more bikes</summary><GroupedList>{myBikes.slice(3).map(row)}</GroupedList></details>}
        </div>
      ) : (
        <GroupedList className="mt-2">
          <ListRow label="Add a bike" subtitle="Optional. Jump straight to your guides." leading={<Plus aria-hidden="true" className="h-5 w-5 text-muted-foreground" />} chevron onClick={edit} buttonProps={{ id: "garage-edit", "aria-label": "Add a bike" }} />
        </GroupedList>
      )}
    </section>
  )
}
