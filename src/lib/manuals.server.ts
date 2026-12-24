/**
 * Manual Coverage — Server-Only Functions
 *
 * Supabase fetchers and Storage listing for the admin manual coverage dashboard.
 * Only import from Server Components and API routes, never from client components.
 *
 * Manuals are private (migration 007): the storage bucket and the
 * document_sources table are readable with the service role key only,
 * so those two readers use the service client. Only call them from
 * pages behind the admin login.
 */

import { Storage } from '@google-cloud/storage'
import { withPrivateAdminRead } from '@/lib/gcp/cloud-sql'
import { nativeReferenceEnabled } from '@/lib/gcp/reference-repository'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { parseManualFilename } from '@/lib/manuals'
import type { Motorcycle, DocumentSource } from '@/types/database.types'
import type { StorageManualFile } from '@/lib/manuals'

// --- Supabase Storage Listing ---

const STORAGE_BUCKET = 'service-manuals'

/**
 * List PDF files in the `service-manuals` Supabase Storage bucket.
 * Parses each filename to extract make/model/type metadata.
 * Returns null if the bucket doesn't exist or listing fails.
 */
export async function listStorageManuals(): Promise<StorageManualFile[] | null> {
  try {
    if(nativeReferenceEnabled()){
      if(process.env.CRANKDOC_GCP_WORKLOAD!=='private-admin'||process.env.CRANKDOC_GCP_ADMIN_IAM_VERIFIED!=='true')return null
      const projectId=process.env.CRANKDOC_GCP_PROJECT_ID,bucketName=process.env.CRANKDOC_PRIVATE_MANUAL_BUCKET
      if(!projectId||!bucketName)return null
      const [files]=await new Storage({projectId}).bucket(bucketName).getFiles({prefix:'service-manuals/',autoPaginate:true})
      return files.filter(file=>file.name.endsWith('.pdf')).flatMap(file=>{
        const filename=file.name.split('/').at(-1)??'',parsed=parseManualFilename(filename)
        return parsed?[{filename,parsed}]:[]
      })
    }
    const supabase = createServiceClient()
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .list('', { limit: 1000, sortBy: { column: 'name', order: 'asc' } })

    if (error) {
      console.error('Error listing storage manuals:', error.message)
      return null
    }

    if (!data) return null

    const results: StorageManualFile[] = []
    for (const file of data) {
      if (!file.name.endsWith('.pdf')) continue
      const parsed = parseManualFilename(file.name)
      if (parsed) {
        results.push({ filename: file.name, parsed })
      }
    }
    return results
  } catch {
    return null
  }
}

// --- Supabase Fetchers ---

export async function fetchMotorcycles(): Promise<Motorcycle[]> {
  if(nativeReferenceEnabled()){
    if(process.env.CRANKDOC_GCP_ADMIN_IAM_VERIFIED!=='true')throw new Error('Private admin service not enabled')
    return withPrivateAdminRead(async db=>(await db.query<{row:Motorcycle}>('SELECT to_jsonb(m) AS row FROM public.motorcycles m ORDER BY make,model,id')).rows.map(x=>x.row))
  }
  const supabase = createServerClient()
  const { data, error } = await supabase
    .from('motorcycles')
    .select('*')
    .order('make', { ascending: true })
    .order('model', { ascending: true })

  if (error) {
    console.error('Error fetching motorcycles:', error)
    throw new Error('Failed to fetch motorcycles')
  }
  return data || []
}

export async function fetchDocumentSources(): Promise<DocumentSource[]> {
  if(nativeReferenceEnabled()){
    if(process.env.CRANKDOC_GCP_ADMIN_IAM_VERIFIED!=='true')throw new Error('Private admin service not enabled')
    return withPrivateAdminRead(async db=>(await db.query<{row:DocumentSource}>('SELECT to_jsonb(m) AS row FROM public.document_sources m ORDER BY id')).rows.map(x=>x.row))
  }
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('document_sources')
    .select('*')

  if (error) {
    console.error('Error fetching document sources:', error)
    throw new Error('Failed to fetch document sources')
  }
  return data || []
}
