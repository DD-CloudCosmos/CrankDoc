'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { workshopCardForBike } from '@/lib/workshopCards'
import { cb1000rFluids, cb1000rSpecSections, cb1000rScheduleNotes, supportsBrakeLesson } from '@/lib/cb1000r'
import { cb650rFluids, cb650rSpecSections, cb650rScheduleNotes, supportsCB650RReference } from '@/lib/cb650r'
import { BikeFluids } from '@/components/BikeFluids'
import { BikeReference } from '@/components/BikeReference'
import { SpecSheet } from '@/components/SpecSheet'
import { ServiceIntervalTable } from '@/components/ServiceIntervalTable'
import { Table, TableBody, TableHead, TableHeader, TableRow, TableCell } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import type { TechnicalDocument, ServiceInterval, Motorcycle, Recall } from '@/types/database.types'

interface BikeDetailTabsProps {
  motorcycle: Motorcycle
  documents: TechnicalDocument[]
  serviceIntervals: ServiceInterval[]
  recalls?: Recall[]
}

type TabId = 'specs' | 'service' | 'fluids' | 'wiring' | 'recalls'

interface TabDef {
  id: TabId
  label: string
}

function getWiringDocs(documents: TechnicalDocument[]) {
  return documents.filter((d) => d.doc_type === 'wiring_diagram')
}

interface FluidItem {
  label: string
  capacity: string | null
  spec: string | null
}

function getFluidItems(
  motorcycle: Motorcycle,
  serviceIntervals: ServiceInterval[]
): FluidItem[] {
  if (supportsBrakeLesson(motorcycle)) return cb1000rFluids
  if (supportsCB650RReference(motorcycle)) return cb650rFluids
  const items: FluidItem[] = []

  if (motorcycle.oil_capacity_liters) {
    const oilSpec = serviceIntervals.find(
      (i) => i.fluid_spec && i.service_name.toLowerCase().includes('oil')
    )
    items.push({
      label: 'Engine Oil',
      capacity: `${motorcycle.oil_capacity_liters} L`,
      spec: oilSpec?.fluid_spec ?? null,
    })
  }

  if (motorcycle.coolant_capacity_liters) {
    items.push({
      label: 'Coolant',
      capacity: `${motorcycle.coolant_capacity_liters} L`,
      spec: null,
    })
  }

  if (motorcycle.fuel_capacity_liters) {
    items.push({
      label: 'Fuel Tank',
      capacity: `${motorcycle.fuel_capacity_liters} L`,
      spec: null,
    })
  }

  const brakeFluid = serviceIntervals.find(
    (i) => i.fluid_spec && i.service_name.toLowerCase().includes('brake')
  )
  if (brakeFluid) {
    items.push({
      label: 'Brake Fluid',
      capacity: null,
      spec: brakeFluid.fluid_spec,
    })
  }

  const forkOil = serviceIntervals.find(
    (i) => i.fluid_spec && i.service_name.toLowerCase().includes('fork')
  )
  if (forkOil) {
    items.push({
      label: 'Fork Oil',
      capacity: null,
      spec: forkOil.fluid_spec,
    })
  }

  return items
}

/**
 * Deduplicate recalls by campaign number (one campaign can span multiple years).
 * Sort by date descending, with park-it recalls pinned to top.
 */
function getDeduplicatedRecalls(recalls: Recall[]): Recall[] {
  const seen = new Set<string>()
  const unique: Recall[] = []

  for (const recall of recalls) {
    if (!seen.has(recall.nhtsa_campaign_number)) {
      seen.add(recall.nhtsa_campaign_number)
      unique.push(recall)
    }
  }

  // Sort: park_it first, then by date descending
  return unique.sort((a, b) => {
    if (a.park_it && !b.park_it) return -1
    if (!a.park_it && b.park_it) return 1
    const dateA = a.report_received_date || ''
    const dateB = b.report_received_date || ''
    return dateB.localeCompare(dateA)
  })
}

export function BikeDetailTabs({
  motorcycle,
  documents,
  serviceIntervals,
  recalls = [],
}: BikeDetailTabsProps) {
  const workshopCard = workshopCardForBike(motorcycle)
  const wiringDocs = getWiringDocs(documents)
  const fluidItems = getFluidItems(motorcycle, serviceIntervals)
  const deduplicatedRecalls = getDeduplicatedRecalls(recalls)

  // Specs tab is always shown
  const tabs: TabDef[] = [{ id: 'specs', label: 'Specs' }]
  if (serviceIntervals.length > 0) tabs.push({ id: 'service', label: 'Service' })
  if (fluidItems.length > 0) tabs.push({ id: 'fluids', label: 'Fluids' })
  if (wiringDocs.length > 0 || supportsBrakeLesson(motorcycle)) tabs.push({ id: 'wiring', label: 'Wiring' })
  if (deduplicatedRecalls.length > 0) tabs.push({ id: 'recalls', label: `Recalls (${deduplicatedRecalls.length})` })

  const [activeTab, setActiveTab] = useState<TabId>('specs')
  const [lightboxDoc, setLightboxDoc] = useState<TechnicalDocument | null>(null)

  const showTabBar = tabs.length > 1
  const displayTab = tabs.find((t) => t.id === activeTab) ? activeTab : tabs[0].id

  return (
    <>
      {workshopCard && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-card p-4 shadow-card"><p className="text-sm text-muted-foreground">Most-used service figures, with their model and source.</p><Button asChild variant="outline"><Link href={`/workshop/${workshopCard.slug}`}>Workshop card</Link></Button></div>}
      {/* Tab bar: segmented-control look, real tab semantics */}
      {showTabBar && (
        <div className="-mx-4 mb-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <div className="inline-flex rounded-[10px] bg-input p-0.5" role="tablist" aria-label="Bike reference">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={displayTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] whitespace-nowrap rounded-[8px] px-4 text-[13px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                displayTab === tab.id
                  ? 'bg-card text-foreground shadow-[0_3px_8px_rgba(0,0,0,0.12),0_3px_1px_rgba(0,0,0,0.04)]'
                  : 'text-foreground/80 hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        </div>
      )}

      {/* Tab content */}
      <div className="overflow-hidden rounded-[20px] bg-card p-4 shadow-card sm:p-6">
      {displayTab === 'specs' && <SpecSheet motorcycle={motorcycle} />}
      {displayTab === 'service' && (supportsBrakeLesson(motorcycle) ? <BikeReference sections={cb1000rSpecSections} intervals={serviceIntervals} scheduleNotes={cb1000rScheduleNotes} /> : supportsCB650RReference(motorcycle) ? <BikeReference sections={cb650rSpecSections} intervals={serviceIntervals} scheduleNotes={cb650rScheduleNotes} /> : <ServiceIntervalTable intervals={serviceIntervals} />)}
      {displayTab === 'fluids' && (supportsBrakeLesson(motorcycle) ? <BikeFluids items={cb1000rFluids} note="Quantities depend on the service being performed. Check the CB1000R or CB1000RA procedure where values differ." /> : supportsCB650RReference(motorcycle) ? <BikeFluids items={cb650rFluids} /> : <FluidsContent items={fluidItems} />)}
      {displayTab === 'wiring' && (
        <WiringContent
          docs={wiringDocs}
          hasLesson={supportsBrakeLesson(motorcycle)}
          onOpenLightbox={setLightboxDoc}
        />
      )}
      {displayTab === 'recalls' && (
        <RecallsContent recalls={deduplicatedRecalls} />
      )}
      </div>

      {supportsBrakeLesson(motorcycle) && <details className="mt-4 rounded-[14px] bg-input p-4 text-[13px] text-muted-foreground">
        <summary className="cursor-pointer font-medium text-foreground">Sources and model notes</summary>
        <div className="mt-3 space-y-3">
          <p>Source: Honda CB1000R/RA service manual (April 2008), available from Honda dealers. Factory specifications: manual pages 1-5 to 1-12. Maintenance schedule: 3-4; cold valve checks: 3-11; chain measurement and adjustment: 3-21. Whole-bike dry weight is not stated; the weights shown are curb weights.</p>
          <p>The bike image is an AI-generated reference illustration guided by the early SC60 factory drawing and a real reference photograph. Its small mechanical details are not a substitute for the manual.</p>
          <p>The power and torque figures describe the unrestricted 2008–2017 SC60. Market-restricted motorcycles can differ. CB1000RA has Combined Anti-lock Braking System (ABS); variant-specific quantities and diagrams are labelled.</p>
          <div className="flex flex-wrap gap-x-4 gap-y-3">
            <a className="text-link hover:underline" href="https://commons.wikimedia.org/wiki/File:Honda_CB_1000R_P7040106_01.JPG" target="_blank" rel="noreferrer">Reference photo: Addvisor / Wikimedia Commons</a>
            <a className="text-link hover:underline" href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">Reference photo licence: CC BY-SA 3.0</a>
            <a className="text-link hover:underline" href="https://hondanews.eu/gb/en/motorcycles/media/pressreleases/196743/2020-honda-cb1000r-6" target="_blank" rel="noreferrer">Honda’s SC60 power comparison</a>
          </div>
        </div>
      </details>}

      {/* Lightbox overlay */}
      {lightboxDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxDoc(null)}
          role="dialog"
          aria-label={`Viewing ${lightboxDoc.title}`}
        >
          <div
            className="relative max-h-[90vh] max-w-[90vw]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setLightboxDoc(null)}
              className="absolute -right-3 -top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white text-black shadow-lg hover:bg-gray-200"
              aria-label="Close"
            >
              X
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxDoc.file_url}
              alt={lightboxDoc.title}
              className="max-h-[85vh] max-w-full rounded-lg object-contain"
            />
            {lightboxDoc.source_attribution && (
              <p className="mt-2 text-center text-sm text-white/70">
                Source: {lightboxDoc.source_attribution}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  )
}

// --- Wiring Tab ---

function WiringContent({
  docs,
  hasLesson,
  onOpenLightbox,
}: {
  docs: TechnicalDocument[]
  hasLesson: boolean
  onOpenLightbox: (doc: TechnicalDocument) => void
}) {
  return (
    <div className="space-y-4">
      {hasLesson && <div className="rounded-[14px] bg-input p-4 space-y-3">
        <h3 className="text-[19px] font-semibold">Follow the brake-light circuit</h3>
        <p className="text-[15px] text-muted-foreground">Learn what the switches and wire colours mean, or trace the connections yourself. The brake-light subset is shared by the two 2008 factory sheets. Confirm ABS equipment before using the complete diagrams.</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild className="max-w-full whitespace-normal h-auto min-h-12"><Link href="/bikes/honda-cb1000r-sc60/brake-light">Teach me the brake-light circuit</Link></Button>
          <Button asChild variant="outline" className="max-w-full whitespace-normal h-auto min-h-12"><Link href="/bikes/honda-cb1000r-sc60/brake-light?mode=explore">Explore connections</Link></Button>
        </div>
      </div>}
      {docs.map((doc) => (
        <div key={doc.id}>
          <button
            className="w-full cursor-pointer overflow-hidden rounded-[14px] border border-separator transition-opacity hover:opacity-90"
            onClick={() => onOpenLightbox(doc)}
            aria-label={`View ${doc.title} full size`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={doc.file_url}
              alt={doc.title}
              className="w-full"
            />
          </button>
          {doc.source_attribution && (
            <p className="mt-1 text-xs text-muted-foreground">
              Source: {doc.source_attribution}
            </p>
          )}
        </div>
      ))}
    </div>
  )
}

// --- Recalls Tab ---

function formatRecallDate(dateString: string): string {
  const parts = dateString.split('-')
  if (parts.length === 3) {
    const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  }
  return dateString
}

function RecallsContent({ recalls }: { recalls: Recall[] }) {
  const hasParkIt = recalls.some((r) => r.park_it)

  return (
    <div className="space-y-4">
      {hasParkIt && (
        <div className="rounded-[14px] bg-danger-background p-4">
          <p className="text-sm font-semibold text-danger-foreground">
            One or more recalls advise you to stop driving this vehicle immediately.
            Contact your dealer for a free repair.
          </p>
        </div>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Campaign #</TableHead>
            <TableHead>Component</TableHead>
            <TableHead className="hidden sm:table-cell">Summary</TableHead>
            <TableHead className="w-20">Flags</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {recalls.map((recall) => (
            <TableRow key={recall.id} data-testid="recall-table-row">
              <TableCell className="whitespace-nowrap">
                {recall.report_received_date ? formatRecallDate(recall.report_received_date) : '—'}
              </TableCell>
              <TableCell className="font-mono text-xs">
                {recall.nhtsa_campaign_number}
              </TableCell>
              <TableCell>{recall.component ?? '—'}</TableCell>
              <TableCell className="hidden sm:table-cell max-w-xs truncate">
                {recall.summary ?? '—'}
              </TableCell>
              <TableCell>
                <div className="flex gap-1">
                  {recall.park_it && (
                    <Badge variant="danger">
                      PARK IT
                    </Badge>
                  )}
                  {recall.park_outside && (
                    <Badge variant="caution">
                      PARK OUTSIDE
                    </Badge>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

// --- Fluids Tab ---

function FluidsContent({ items }: { items: FluidItem[] }) {
  return (
    <Table data-testid="fluids-table">
      <TableHeader>
        <TableRow>
          <TableHead>Fluid</TableHead>
          <TableHead>Capacity</TableHead>
          <TableHead>Specification</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.label}>
            <TableCell className="font-medium">{item.label}</TableCell>
            <TableCell>{item.capacity ?? '—'}</TableCell>
            <TableCell>{item.spec ?? '—'}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
