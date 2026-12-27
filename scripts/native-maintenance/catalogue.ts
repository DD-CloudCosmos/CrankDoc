import type { Db } from './database'
import type { ChunkResult } from '../../src/lib/rag/chunker'
export interface DiagnosticTree {
  id: string
  title: string
  description: string | null
  category: string | null
  difficulty: string | null
  motorcycle_id: string | null
  tree_data: {
    nodes: Array<{
      id: string
      type: string
      text: string
      safety?: string
      instructions?: string
      warning?: string
      options?: Array<{ text: string; next: string }>
    }>
  } | null
}

export interface DtcCode {
  id: string
  code: string
  description: string | null
  category: string | null
  manufacturer: string | null
  common_causes: string[] | null
  severity: string | null
  system: string | null
  diagnostic_method: string | null
  fix_reference: string | null
}

export interface GlossaryTerm {
  id: string
  term: string
  definition: string | null
  category: string | null
}

export interface Motorcycle {
  id: string
  make: string
  model: string
  year_start: number | null
  year_end: number | null
  category: string | null
}

export interface ServiceInterval {
  id: string
  motorcycle_id: string
  service_name: string
  interval_miles: number | null
  interval_km: number | null
  interval_months: number | null
  description: string | null
  torque_spec: string | null
  fluid_spec: string | null
}

// ---------------------------------------------------------------------------
// Text builders — create human-readable text from DB records
// ---------------------------------------------------------------------------

export function buildTreeText(tree: DiagnosticTree): string {
  const parts: string[] = []

  parts.push(tree.title)

  if (tree.description) {
    parts.push(tree.description)
  }

  if (tree.category) {
    parts.push(`Category: ${tree.category}`)
  }

  if (tree.difficulty) {
    parts.push(`Difficulty: ${tree.difficulty}`)
  }

  if (tree.tree_data?.nodes) {
    const nodeTexts: string[] = []
    for (const node of tree.tree_data.nodes) {
      let nodeText = `${node.type}: ${node.text}`

      if (node.instructions) {
        nodeText += `\n${node.instructions}`
      }

      if (node.warning) {
        nodeText += `\nWARNING: ${node.warning}`
      }

      if (node.options) {
        for (const opt of node.options) {
          nodeText += `\n- ${opt.text}`
        }
      }

      nodeTexts.push(nodeText)
    }

    parts.push('Diagnostic Steps:')
    parts.push(nodeTexts.join('\n\n'))
  }

  return parts.join('\n\n')
}

export function buildDtcText(dtc: DtcCode): string {
  const parts: string[] = []

  parts.push(`DTC ${dtc.code}: ${dtc.description || 'No description'}`)

  if (dtc.manufacturer) {
    parts.push(`Manufacturer: ${dtc.manufacturer}`)
  }

  if (dtc.category) {
    parts.push(`Category: ${dtc.category}`)
  }

  if (dtc.severity) {
    parts.push(`Severity: ${dtc.severity}`)
  }

  if (dtc.system) {
    parts.push(`System: ${dtc.system}`)
  }

  if (dtc.common_causes && dtc.common_causes.length > 0) {
    parts.push(
      `Possible Causes:\n${dtc.common_causes.map((c) => `- ${c}`).join('\n')}`
    )
  }

  if (dtc.diagnostic_method) {
    parts.push(`Diagnostic Method: ${dtc.diagnostic_method}`)
  }

  if (dtc.fix_reference) {
    parts.push(`Fix Reference: ${dtc.fix_reference}`)
  }

  return parts.join('\n\n')
}

export function buildGlossaryText(term: GlossaryTerm): string {
  const parts: string[] = []

  parts.push(`${term.term}: ${term.definition || 'No definition'}`)

  if (term.category) {
    parts.push(`Category: ${term.category}`)
  }

  return parts.join('\n\n')
}

export function buildMotorcycleText(
  moto: Motorcycle,
  intervals: ServiceInterval[]
): string {
  const parts: string[] = []

  const yearRange = moto.year_end
    ? `${moto.year_start}-${moto.year_end}`
    : moto.year_start
      ? `${moto.year_start}`
      : 'Unknown year'

  parts.push(`${moto.make} ${moto.model} (${yearRange})`)

  if (moto.category) {
    parts.push(`Category: ${moto.category}`)
  }

  if (intervals.length > 0) {
    const intervalTexts = intervals.map((i) => {
      const lineParts = [i.service_name]

      if (i.interval_km) {
        lineParts.push(`Every ${i.interval_km} km`)
      }
      if (i.interval_miles) {
        lineParts.push(`/ ${i.interval_miles} miles`)
      }
      if (i.interval_months) {
        lineParts.push(`/ ${i.interval_months} months`)
      }
      if (i.description) {
        lineParts.push(`— ${i.description}`)
      }
      if (i.torque_spec) {
        lineParts.push(`Torque: ${i.torque_spec}`)
      }
      if (i.fluid_spec) {
        lineParts.push(`Fluid: ${i.fluid_spec}`)
      }

      return lineParts.join(' ')
    })

    parts.push(`Service Intervals:\n${intervalTexts.join('\n')}`)
  }

  return parts.join('\n\n')
}


export type CatalogueItem={key:string,title:string,text:string,make:string|null,model:string|null,yearStart:number|null,yearEnd:number|null,motorcycleId:string|null,contentType:ChunkResult['contentType']|null}
function group<T>(rows:T[],key:(r:T)=>string){const items=new Map<string,T[]>();for(const r of rows){const k=key(r);items.set(k,[...(items.get(k)??[]),r])}return items}
const slug=(s:string)=>s.toLowerCase().replace(/\s+/g,'-')
export async function catalogueItems(db:Db):Promise<CatalogueItem[]> {
 const [trees,dtcs,terms,motos,intervals]=await Promise.all([
  db.query<DiagnosticTree>('SELECT id,title,description,category,difficulty,motorcycle_id,tree_data FROM public.diagnostic_trees ORDER BY id'),
  db.query<DtcCode>('SELECT id,code,description,category,manufacturer,common_causes,severity,system,diagnostic_method,fix_reference FROM public.dtc_codes ORDER BY code,id'),
  db.query<GlossaryTerm>('SELECT id,term,definition,category FROM public.glossary_terms ORDER BY term,id'),
  db.query<Motorcycle>('SELECT id,make,model,year_start,year_end,category FROM public.motorcycles ORDER BY id'),
  db.query<ServiceInterval>('SELECT id,motorcycle_id,service_name,interval_miles,interval_km,interval_months,description,torque_spec,fluid_spec FROM public.service_intervals ORDER BY id')
 ])
 const byId=new Map(motos.rows.map(m=>[m.id,m]));const byMoto=group(intervals.rows,r=>r.motorcycle_id)
 const items:CatalogueItem[]=trees.rows.map(t=>{const m=t.motorcycle_id?byId.get(t.motorcycle_id):undefined;return {key:'diagnostic_tree:'+t.id,title:'Diagnostic: '+t.title,text:buildTreeText(t),make:m?.make??null,model:m?.model??null,yearStart:m?.year_start??null,yearEnd:m?.year_end??null,motorcycleId:t.motorcycle_id,contentType:null}})
 for(const [name,rows] of group(dtcs.rows,x=>x.manufacturer||'Universal'))items.push({key:'dtc_codes:'+slug(name),title:'DTC Codes: '+name,text:rows.map(buildDtcText).join('\n\n---\n\n'),make:name==='Universal'?null:name,model:null,yearStart:null,yearEnd:null,motorcycleId:null,contentType:'spec_table'})
 for(const [name,rows] of group(terms.rows,x=>x.category||'General'))items.push({key:'glossary:'+slug(name),title:'Glossary: '+name,text:rows.map(buildGlossaryText).join('\n\n---\n\n'),make:null,model:null,yearStart:null,yearEnd:null,motorcycleId:null,contentType:null})
 for(const m of motos.rows)items.push({key:'motorcycle:'+m.id,title:m.make+' '+m.model+' Specs',text:buildMotorcycleText(m,byMoto.get(m.id)??[]),make:m.make,model:m.model,yearStart:m.year_start,yearEnd:m.year_end,motorcycleId:m.id,contentType:'spec_table'})
 if(new Set(items.map(x=>x.key)).size!==items.length)throw Error('Ambiguous catalogue source keys; review before embedding')
 return items
}
