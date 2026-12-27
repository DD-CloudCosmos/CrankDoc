import { nativeReferenceEnabled, readReference } from '@/lib/gcp/reference-repository'
import { createServerClient } from '@/lib/supabase/server'
import type { Motorcycle, MotorcycleImage } from '@/types/database.types'
import type { GarageBikeOption } from '@/lib/garage'

export interface GarageBikeData {
  bikes: GarageBikeOption[]
  /** Guides with no motorcycle_id; compatibility varies by vehicle type. */
  universalTreeCount: number
}

/**
 * Load every motorcycle with its primary photo and guide count, shaped for
 * the garage picker and home page. Never throws: if Supabase is unavailable
 * the page still renders, just without bikes.
 */
export async function getGarageBikeData(): Promise<GarageBikeData> {
  try {
    const supabase = nativeReferenceEnabled()?null:createServerClient()
    const [bikesResult, imagesResult, treesResult] = supabase ? await Promise.all([
      supabase.from('motorcycles').select('*').order('make').order('model'),
      supabase.from('motorcycle_images').select('*').eq('is_primary', true),
      supabase.from('diagnostic_trees').select('id, motorcycle_id'),
    ]) : await Promise.all([
      readReference('motorcycles',{order:[{column:'make'},{column:'model'}]}).then(r=>({data:r.rows})),
      readReference('motorcycle_images',{filters:[{column:'is_primary',op:'eq',value:true}]}).then(r=>({data:r.rows})),
      readReference('diagnostic_trees').then(r=>({data:r.rows})),
    ])

    const motorcycles = (bikesResult.data ?? []) as Motorcycle[]
    const images = (imagesResult.data ?? []) as MotorcycleImage[]
    const trees = (treesResult.data ?? []) as Array<{ id: string; motorcycle_id: string | null }>

    const imageByBike = new Map(images.map((image) => [image.motorcycle_id, image]))
    const treeCounts = new Map<string, number>()
    let universalTreeCount = 0
    for (const tree of trees) {
      if (tree.motorcycle_id) {
        treeCounts.set(tree.motorcycle_id, (treeCounts.get(tree.motorcycle_id) ?? 0) + 1)
      } else {
        universalTreeCount += 1
      }
    }

    const bikes = motorcycles.map((moto) => {
      const image = imageByBike.get(moto.id)
      return {
        id: moto.id,
        make: moto.make,
        model: moto.model,
        generation: moto.generation,
        yearStart: moto.year_start,
        yearEnd: moto.year_end,
        imageUrl: image?.image_url ?? null,
        imageAlt: image?.alt_text ?? null,
        treeCount: treeCounts.get(moto.id) ?? 0,
      }
    })

    return { bikes, universalTreeCount }
  } catch (error) {
    console.error('Error loading garage bikes:', error)
    return { bikes: [], universalTreeCount: 0 }
  }
}
