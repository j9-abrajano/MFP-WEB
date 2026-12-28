import type { SupabaseClient } from '@supabase/supabase-js'
import {
  enrichCooperativesWithRegions,
  type CoopOption,
} from '@/lib/coop-income'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { fetchAllRows } from '@/lib/supabase-paginate'

export type CoopRegionLink = {
  supplier_id: string | null
  region: string | null
}

async function queryTableRegionLinks(
  client: SupabaseClient,
  table: 'sbfp_data' | 'mfp_program_procurement' | 'mfp_data',
  cooperativeId?: string,
): Promise<CoopRegionLink[]> {
  try {
    return await fetchAllRows<CoopRegionLink>(() => {
      let q = client
        .from(table)
        .select('supplier_id,region')
        .not('supplier_id', 'is', null)
        .not('region', 'is', null)
      if (cooperativeId) {
        q = q.eq('supplier_id', cooperativeId)
      }
      return q
    })
  } catch {
    return []
  }
}

/**
 * Loads supplier_id -> region participation links from SBFP, monitoring programs,
 * and unified MFP masterlist. Defensively ignores individual table failures.
 */
export async function loadCooperativeRegionLinks(
  client: SupabaseClient,
  cooperativeId?: string,
): Promise<CoopRegionLink[]> {
  const [sbfpLinks, programLinks, mfpLinks] = await Promise.all([
    queryTableRegionLinks(client, 'sbfp_data', cooperativeId),
    queryTableRegionLinks(client, 'mfp_program_procurement', cooperativeId),
    queryTableRegionLinks(client, 'mfp_data', cooperativeId),
  ])
  return [...sbfpLinks, ...programLinks, ...mfpLinks]
}

/**
 * Loads cooperatives (all or a single cooperativeId) enriched with all participating
 * regions derived from `cooperatives.region`, `sbfp_data`, `mfp_program_procurement`,
 * and `mfp_data`.
 *
 * When `cooperativeId` is provided (e.g., cooperative user portal), uses `supabaseAdmin`
 * strictly scoped to `.eq('supplier_id', cooperativeId)` so the user still sees their
 * own participating regions even if operational tables restrict their role via RLS.
 */
export async function loadEnrichedCooperatives(
  supabase: SupabaseClient,
  cooperativeId?: string,
): Promise<{ cooperatives: CoopOption[]; error: string | null }> {
  let coopQuery = supabase
    .from('cooperatives')
    .select('id,name,short_name,region,is_active')
    .order('name', { ascending: true })

  if (cooperativeId) {
    coopQuery = coopQuery.eq('id', cooperativeId)
  }

  const linkClient = cooperativeId ? supabaseAdmin : supabase
  const [coopsRes, links] = await Promise.all([
    coopQuery,
    loadCooperativeRegionLinks(linkClient, cooperativeId),
  ])

  if (coopsRes.error) {
    return { cooperatives: [], error: coopsRes.error.message }
  }

  const baseCoops = (coopsRes.data || []) as CoopOption[]
  return {
    cooperatives: enrichCooperativesWithRegions(baseCoops, links),
    error: null,
  }
}
