import { beforeEach,describe,it,expect,vi } from 'vitest'
import { EMBEDDING_DIMENSIONS } from '@/lib/rag/rag.types'
import { searchNativeDocumentChunks } from './vector-search'
const { query,withPrivateAdminRead }=vi.hoisted(()=>({query:vi.fn(),withPrivateAdminRead:vi.fn()}))
vi.mock('./cloud-sql',()=>({withPrivateAdminRead}))
describe('native vector query',()=>{
  beforeEach(()=>{vi.clearAllMocks();vi.stubEnv('CRANKDOC_GCP_ADMIN_IAM_VERIFIED','true');query.mockResolvedValue({rows:[]});withPrivateAdminRead.mockImplementation(async f=>f({query}))})
  it('uses the actual migrated 512-dimensional embedding schema',async()=>{
    expect(EMBEDDING_DIMENSIONS).toBe(512)
    const embedding=Array.from({length:EMBEDDING_DIMENSIONS},()=>0.1)
    expect(await searchNativeDocumentChunks({queryEmbedding:embedding,matchCount:3})).toEqual([])
    expect(query).toHaveBeenCalledWith(expect.stringContaining('public.match_document_chunks'),[JSON.stringify(embedding),3,null,null,null,null,0.5])
  })
  it('rejects wrong dimensions before opening the database',async()=>{
    await expect(searchNativeDocumentChunks({queryEmbedding:Array(1536).fill(0.1)})).rejects.toThrow('Invalid vector query')
    expect(withPrivateAdminRead).not.toHaveBeenCalled()
  })
  it('refuses private content access unless admin IAM has been verified',async()=>{
    vi.stubEnv('CRANKDOC_GCP_ADMIN_IAM_VERIFIED','false')
    await expect(searchNativeDocumentChunks({queryEmbedding:Array(EMBEDDING_DIMENSIONS).fill(0.1)})).rejects.toThrow('Private document search unavailable')
    expect(withPrivateAdminRead).not.toHaveBeenCalled()
  })
})
