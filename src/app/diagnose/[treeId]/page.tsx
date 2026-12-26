import { nativeReferenceEnabled, readReferenceOne } from '@/lib/gcp/reference-repository'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'
import { TreeWalker } from '@/components/TreeWalker'
import { DiagnoseStepIndicator } from '@/components/DiagnoseStepIndicator'
import { Badge } from '@/components/ui/badge'
import { PageContainer, PageHeader } from '@/components/PageHeader'
import { DIFFICULTY_STYLES } from '@/lib/badgeStyles'
import { BackButton } from '@/components/BackButton'
import type { Motorcycle, DiagnosticTree, DecisionTreeData } from '@/types/database.types'

interface PageProps {
  params: Promise<{ treeId: string }>
  searchParams?: Promise<{ bike?: string | string[] }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { treeId } = await params
  const supabase = nativeReferenceEnabled()?null:createServerClient()
  const { data: tree } = supabase ? await supabase
    .from('diagnostic_trees')
    .select('title, motorcycle_id')
    .eq('id', treeId)
    .single() : {data:await readReferenceOne('diagnostic_trees',{filters:[{column:'id',op:'eq',value:treeId}]})}

  if (!tree) {
    return { title: 'Diagnostic Tree | CrankDoc' }
  }

  let bikeName = 'Universal'
  if (tree.motorcycle_id) {
    const { data: motorcycle } = supabase ? await supabase
      .from('motorcycles')
      .select('make, model')
      .eq('id', tree.motorcycle_id)
      .single() : {data:await readReferenceOne('motorcycles',{filters:[{column:'id',op:'eq',value:tree.motorcycle_id}]})}
    if (motorcycle) {
      bikeName = `${motorcycle.make} ${motorcycle.model}`
    }
  }

  const title = `${tree.title} — ${bikeName} | CrankDoc`
  const description = `Step-by-step diagnostic guide: ${tree.title} for ${bikeName}. Follow guided troubleshooting to find and fix the issue.`

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
    },
  }
}

async function getTree(treeId: string): Promise<DiagnosticTree | null> {
  if(nativeReferenceEnabled())return readReferenceOne("diagnostic_trees",{filters:[{column:"id",op:"eq",value:treeId}]})
  const supabase = createServerClient()

  const { data, error } = await supabase
    .from('diagnostic_trees')
    .select('*')
    .eq('id', treeId)
    .single()

  if (error) {
    console.error('Error fetching diagnostic tree:', error)
    return null
  }

  return data
}

async function getMotorcycleName(motorcycleId: string): Promise<string | null> {
  const supabase = nativeReferenceEnabled()?null:createServerClient()

  const { data, error } = supabase ? await supabase
    .from('motorcycles')
    .select('*')
    .eq('id', motorcycleId)
    .single() : {data:await readReferenceOne('motorcycles',{filters:[{column:'id',op:'eq',value:motorcycleId}]}),error:null}

  if (error || !data) {
    console.error('Error fetching motorcycle:', error)
    return null
  }

  const motorcycle = data as Motorcycle
  const years = motorcycle.year_start ? motorcycle.year_end === motorcycle.year_start ? String(motorcycle.year_start) : `${motorcycle.year_start}–${motorcycle.year_end ?? 'present (catalogue)'}` : ''
  return [`${motorcycle.make} ${motorcycle.model}`, motorcycle.generation || years].filter(Boolean).join(' · ')
}

export default async function DiagnoseTreePage({ params, searchParams }: PageProps) {
  const { treeId } = await params
  const tree = await getTree(treeId)

  if (!tree) {
    notFound()
  }

  // A model-specific guide always retains its exact bike. A general guide
  // may carry a selected bike for the job card, but is never reclassified.
  const requestedBike = (await searchParams)?.bike
  const contextBike = tree.motorcycle_id ?? (typeof requestedBike === 'string' ? requestedBike : null)
  const motorcycleName = contextBike ? await getMotorcycleName(contextBike) : null
  const bikeId = motorcycleName ? contextBike : null

  const treeData = tree.tree_data as unknown as DecisionTreeData

  const backHref = bikeId ? `/diagnose?bike=${encodeURIComponent(bikeId)}` : '/diagnose?bike=general'

  return (
    <PageContainer narrow className="py-3 md:py-6">
      <DiagnoseStepIndicator currentStep={3} bikeId={bikeId ?? 'general'} />
      <BackButton href={backHref} label="Symptoms" ariaLabel="Back to symptoms" />
      <PageHeader
        eyebrow={tree.motorcycle_id ? motorcycleName ?? 'Model-specific guide' : motorcycleName ? `${motorcycleName} · General guide` : 'General guide'}
        title={tree.title}
        className="mb-2 [&_h1]:text-[25px] md:[&_h1]:text-[32px]"
      />
      {!tree.motorcycle_id && <p className="mb-3 rounded-[12px] bg-caution-background px-3 py-2 text-[14px] text-caution-foreground">This is general troubleshooting, not an exact-model procedure. Confirm the components and manufacturer specifications before work.</p>}
      <TreeWalker key={`${tree.id}:${bikeId ?? 'general'}`} treeData={treeData} treeTitle={tree.title} guideId={tree.id} guideScope={tree.motorcycle_id ? 'model-specific' : 'general'} bikeId={bikeId ?? undefined} bikeName={motorcycleName ?? undefined} showTitle={false} />
      <details className="mt-3 text-[13px] text-muted-foreground"><summary className="min-h-11 cursor-pointer py-3 text-link">About this guide</summary>{tree.description && <p className="mb-2">{tree.description}</p>}<div className="flex flex-wrap items-center gap-2">
        {tree.difficulty && (
          <Badge variant="outline" className={DIFFICULTY_STYLES[tree.difficulty]?.badgeClass}>
            {DIFFICULTY_STYLES[tree.difficulty]?.label ?? tree.difficulty}
          </Badge>
        )}
        {tree.category && (
          <Badge variant="secondary" className="capitalize">{tree.category}</Badge>
        )}
      </div></details>
    </PageContainer>
  )
}
