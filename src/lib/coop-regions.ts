import type { SupabaseClient } from '@supabase/supabase-js'
import { mfpCenterAliases, sbfpCenterAliases } from '@/lib/center-aliases'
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

async function queryCenterSupplierIds(
  client: SupabaseClient,
  table: 'sbfp_data' | 'mfp_program_procurement' | 'mfp_data',
  aliases: string[],
): Promise<string[]> {
  if (aliases.length === 0) return []
  try {
    const rows = await fetchAllRows<{ supplier_id: string | null }>(() =>
      client
        .from(table)
        .select('supplier_id')
        .in('center', aliases)
        .not('supplier_id', 'is', null),
    )
    return rows
      .map(r => (r.supplier_id ? String(r.supplier_id).trim() : ''))
      .filter(Boolean)
  } catch {
    return []
  }
}

/**
 * Returns distinct cooperative UUIDs participating in SDOs/programs belonging
 * to the given center across sbfp_data, mfp_program_procurement, and mfp_data.
 * Respects NIZ / NHQ aliases. Returns [] when center is blank.
 */
export async function loadCenterParticipatingCoopIds(
  client: SupabaseClient,
  center: string | null | undefined,
): Promise<string[]> {
  const trimmed = (center || '').trim()
  if (!trimmed) return []

  const sbfpAliases = sbfpCenterAliases(trimmed)
  const mfpAliases = mfpCenterAliases(trimmed)

  const [sbfpIds, programIds, mfpIds] = await Promise.all([
    queryCenterSupplierIds(client, 'sbfp_data', sbfpAliases),
    queryCenterSupplierIds(client, 'mfp_program_procurement', mfpAliases),
    queryCenterSupplierIds(client, 'mfp_data', mfpAliases),
  ])

  return Array.from(new Set([...sbfpIds, ...programIds, ...mfpIds]))
}

/**
 * Loads cooperatives (all or a single cooperativeId) enriched with all participating
 * regions derived from `cooperatives.region`, `sbfp_data`, `mfp_program_procurement`,
 * and `mfp_data`.
 *
 * When `cooperativeId` is provided (e.g., cooperative/farmer portal), uses `supabaseAdmin`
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

/**
 * Loads cooperatives scoped either to a single cooperativeId (cooperative/farmer)
 * OR to the cooperatives participating in SDOs belonging to `center` (encoder).
 * When `center` is supplied (even if empty string), restricts strictly to that
 * center's participating cooperatives — returning [] if the center is unassigned
 * or has no participating suppliers.
 */
export async function loadScopedEnrichedCooperatives(
  supabase: SupabaseClient,
  scope: { cooperativeId?: string; center?: string | null; isCenterScoped?: boolean },
): Promise<{ cooperatives: CoopOption[]; allowedCoopIds: string[] | null; error: string | null }> {
  if (scope.cooperativeId) {
    const res = await loadEnrichedCooperatives(supabase, scope.cooperativeId)
    return {
      cooperatives: res.cooperatives,
      allowedCoopIds: [scope.cooperativeId],
      error: res.error,
    }
  }

  if (scope.isCenterScoped) {
    const center = (scope.center || '').trim()
    if (!center) {
      return { cooperatives: [], allowedCoopIds: [], error: null }
    }
    const allowedIds = await loadCenterParticipatingCoopIds(supabaseAdmin, center)
    if (allowedIds.length === 0) {
      return { cooperatives: [], allowedCoopIds: [], error: null }
    }
    const res = await loadEnrichedCooperatives(supabase)
    if (res.error) {
      return { cooperatives: [], allowedCoopIds: allowedIds, error: res.error }
    }
    const allowedSet = new Set(allowedIds)
    return {
      cooperatives: res.cooperatives.filter(c => allowedSet.has(c.id)),
      allowedCoopIds: allowedIds,
      error: null,
    }
  }

  const res = await loadEnrichedCooperatives(supabase)
  return {
    cooperatives: res.cooperatives,
    allowedCoopIds: null,
    error: res.error,
  }
}
