import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth-session'
import { loadScopedEnrichedCooperatives } from '@/lib/coop-regions'
import {
  normalizeFarmerIncomeRow,
  validateFarmerIncomeInput,
  type EntryScope,
  type FarmerIncomeEntry,
  type FarmerProfile,
} from '@/lib/farmer-income'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase-paginate'

const ENTRY_SELECT = [
  'id',
  'cooperative_id',
  'farmer_id',
  'entry_scope',
  'week_start',
  'week_end',
  'year',
  'quarter',
  'month',
  'week_number',
  'lactating_cows',
  'milk_volume_liters',
  'price_per_liter',
  'cost_feeds_forage',
  'cost_biologics',
  'cost_labor',
  'cost_other',
  'gross_income',
  'total_costs',
  'net_income',
  'remarks',
  'submitted_by',
  'updated_by',
  'created_at',
  'updated_at',
  'coop_farmers(id,full_name,is_active)',
  'cooperatives(id,name,short_name,region,is_active)',
].join(',')

const FARMER_SELECT =
  'id,cooperative_id,user_id,full_name,email,default_lactating_cows,is_active,created_by,created_at,updated_at,cooperatives(id,name,short_name,region,is_active)'

export async function GET() {
  try {
    const { user, profile } = await getCurrentUser()
    if (!user || !profile) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const role = profile.role
    if (role !== 'super_admin' && role !== 'encoder' && role !== 'cooperative' && role !== 'farmer') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const supabase = await createClient()

    if (role === 'farmer') {
      const { data: farmerRow } = await supabase
        .from('coop_farmers')
        .select(FARMER_SELECT)
        .eq('user_id', user.id)
        .maybeSingle()

      if (!farmerRow) {
        return NextResponse.json({ entries: [], farmers: [], cooperatives: [] })
      }

      const [coopResult, entriesRaw] = await Promise.all([
        loadScopedEnrichedCooperatives(supabase, { cooperativeId: farmerRow.cooperative_id }),
        fetchAllRows<FarmerIncomeEntry>(() =>
          supabase
            .from('farmer_income_entries')
            .select(ENTRY_SELECT)
            .eq('farmer_id', farmerRow.id)
            .order('year', { ascending: false })
            .order('month', { ascending: false })
            .order('week_start', { ascending: false }),
        ),
      ])

      return NextResponse.json({
        entries: entriesRaw.map(r => normalizeFarmerIncomeRow(r as unknown as Record<string, unknown>)),
        farmers: [farmerRow],
        cooperatives: coopResult.cooperatives,
      })
    }

    if (role === 'cooperative') {
      const coopId = profile.cooperative_id?.trim()
      if (!coopId) {
        return NextResponse.json({ error: 'No cooperative is assigned to this account.' }, { status: 400 })
      }
      const [coopResult, farmers, entriesRaw] = await Promise.all([
        loadScopedEnrichedCooperatives(supabase, { cooperativeId: coopId }),
        fetchAllRows<FarmerProfile>(() =>
          supabase
            .from('coop_farmers')
            .select(FARMER_SELECT)
            .eq('cooperative_id', coopId)
            .order('full_name', { ascending: true }),
        ),
        fetchAllRows<FarmerIncomeEntry>(() =>
          supabase
            .from('farmer_income_entries')
            .select(ENTRY_SELECT)
            .eq('cooperative_id', coopId)
            .order('year', { ascending: false })
            .order('month', { ascending: false })
            .order('week_start', { ascending: false }),
        ),
      ])

      return NextResponse.json({
        entries: entriesRaw.map(r => normalizeFarmerIncomeRow(r as unknown as Record<string, unknown>)),
        farmers,
        cooperatives: coopResult.cooperatives,
      })
    }

    if (role === 'encoder') {
      const coopResult = await loadScopedEnrichedCooperatives(supabase, {
        isCenterScoped: true,
        center: profile.center,
      })
      const allowedIds = coopResult.allowedCoopIds || []
      if (allowedIds.length === 0) {
        return NextResponse.json({ entries: [], farmers: [], cooperatives: [] })
      }

      const [farmers, entriesRaw] = await Promise.all([
        fetchAllRows<FarmerProfile>(() =>
          supabase
            .from('coop_farmers')
            .select(FARMER_SELECT)
            .in('cooperative_id', allowedIds)
            .order('full_name', { ascending: true }),
        ),
        fetchAllRows<FarmerIncomeEntry>(() =>
          supabase
            .from('farmer_income_entries')
            .select(ENTRY_SELECT)
            .in('cooperative_id', allowedIds)
            .order('year', { ascending: false })
            .order('month', { ascending: false })
            .order('week_start', { ascending: false }),
        ),
      ])

      return NextResponse.json({
        entries: entriesRaw.map(r => normalizeFarmerIncomeRow(r as unknown as Record<string, unknown>)),
        farmers,
        cooperatives: coopResult.cooperatives,
      })
    }

    // super_admin
    const [coopResult, farmers, entriesRaw] = await Promise.all([
      loadScopedEnrichedCooperatives(supabase, {}),
      fetchAllRows<FarmerProfile>(() =>
        supabase
          .from('coop_farmers')
          .select(FARMER_SELECT)
          .order('full_name', { ascending: true }),
      ),
      fetchAllRows<FarmerIncomeEntry>(() =>
        supabase
          .from('farmer_income_entries')
          .select(ENTRY_SELECT)
          .order('year', { ascending: false })
          .order('month', { ascending: false })
          .order('week_start', { ascending: false }),
      ),
    ])

    return NextResponse.json({
      entries: entriesRaw.map(r => normalizeFarmerIncomeRow(r as unknown as Record<string, unknown>)),
      farmers,
      cooperatives: coopResult.cooperatives,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load farmer income.' },
      { status: 500 },
    )
  }
}

export async function POST(request: Request) {
  try {
    const { user, profile } = await getCurrentUser()
    if (!user || !profile) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const role = profile.role
    if (role !== 'super_admin' && role !== 'cooperative' && role !== 'farmer') {
      return NextResponse.json(
        { error: 'Only Farmers, Cooperatives, and Super Admin can record income entries.' },
        { status: 403 },
      )
    }

    const body = (await request.json()) as Record<string, unknown>
    const allowedScopes: EntryScope[] =
      role === 'farmer' ? ['weekly'] : ['weekly', 'monthly_override']

    const validated = validateFarmerIncomeInput(body, allowedScopes)
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 })
    }

    let targetFarmerId = ''
    let targetCoopId = ''

    if (role === 'farmer') {
      const { data: myFarmer } = await supabaseAdmin
        .from('coop_farmers')
        .select('id,cooperative_id,is_active')
        .eq('user_id', user.id)
        .maybeSingle()

      if (!myFarmer) {
        return NextResponse.json(
          { error: 'Your farmer profile is not linked to a cooperative yet.' },
          { status: 400 },
        )
      }
      targetFarmerId = myFarmer.id
      targetCoopId = myFarmer.cooperative_id
    } else {
      targetFarmerId = typeof body.farmer_id === 'string' ? body.farmer_id.trim() : ''
      if (!targetFarmerId) {
        return NextResponse.json({ error: 'Please select a farmer.' }, { status: 400 })
      }
      const { data: farmerRow } = await supabaseAdmin
        .from('coop_farmers')
        .select('id,cooperative_id')
        .eq('id', targetFarmerId)
        .maybeSingle()

      if (!farmerRow) {
        return NextResponse.json({ error: 'Selected farmer not found.' }, { status: 404 })
      }
      if (role === 'cooperative' && farmerRow.cooperative_id !== profile.cooperative_id) {
        return NextResponse.json(
          { error: 'You can only record income for farmers in your cooperative.' },
          { status: 403 },
        )
      }
      targetCoopId = farmerRow.cooperative_id
    }

    // Check for existing row manually because partial unique indexes cannot be targeted
    // reliably via PostgREST `.upsert({ onConflict })`.
    let existingQuery = supabaseAdmin
      .from('farmer_income_entries')
      .select('id')
      .eq('farmer_id', targetFarmerId)
      .eq('entry_scope', validated.data.entry_scope)

    if (validated.data.entry_scope === 'weekly') {
      existingQuery = existingQuery.eq('week_start', validated.data.week_start as string)
    } else {
      existingQuery = existingQuery
        .eq('year', validated.data.year)
        .eq('month', validated.data.month)
    }

    const { data: existingRow, error: lookupErr } = await existingQuery.maybeSingle()
    if (lookupErr) {
      return NextResponse.json({ error: lookupErr.message }, { status: 400 })
    }

    let savedRow: unknown = null
    if (existingRow?.id) {
      const { data: updated, error: updErr } = await supabaseAdmin
        .from('farmer_income_entries')
        .update({
          ...validated.data,
          cooperative_id: targetCoopId,
          updated_by: user.id,
        })
        .eq('id', existingRow.id)
        .select(ENTRY_SELECT)
        .single()
      if (updErr) return NextResponse.json({ error: updErr.message }, { status: 400 })
      savedRow = updated
    } else {
      const { data: inserted, error: insErr } = await supabaseAdmin
        .from('farmer_income_entries')
        .insert({
          cooperative_id: targetCoopId,
          farmer_id: targetFarmerId,
          ...validated.data,
          submitted_by: user.id,
          updated_by: user.id,
        })
        .select(ENTRY_SELECT)
        .single()
      if (insErr) return NextResponse.json({ error: insErr.message }, { status: 400 })
      savedRow = inserted
    }

    return NextResponse.json({
      entry: normalizeFarmerIncomeRow(savedRow as Record<string, unknown>),
      updated: Boolean(existingRow?.id),
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save income entry.' },
      { status: 500 },
    )
  }
}
