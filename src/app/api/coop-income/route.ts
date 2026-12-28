import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth-session'
import {
  enrichIncomeRecordsWithCooperatives,
  normalizeIncomeRow,
  validateCoopIncomeInput,
  type CoopIncomeRecord,
} from '@/lib/coop-income'
import { loadEnrichedCooperatives } from '@/lib/coop-regions'
import { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase-paginate'

const INCOME_SELECT = [
  'id',
  'cooperative_id',
  'week_start',
  'week_end',
  'year',
  'quarter',
  'month',
  'week_number',
  'estimated_income',
  'mfp_income',
  'other_income',
  'active_farmers',
  'milk_volume_liters',
  'remarks',
  'submitted_by',
  'created_at',
  'updated_at',
  'cooperatives(id,name,short_name,region,is_active)',
].join(',')

export async function GET() {
  try {
    const { user, profile } = await getCurrentUser()
    if (!user || !profile) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const role = profile.role
    if (role !== 'super_admin' && role !== 'encoder' && role !== 'cooperative') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const supabase = await createClient()

    if (role === 'cooperative') {
      const coopId = profile.cooperative_id?.trim()
      if (!coopId) {
        return NextResponse.json(
          { error: 'No cooperative is assigned to this account.' },
          { status: 400 },
        )
      }

      const [coopResult, rows] = await Promise.all([
        loadEnrichedCooperatives(supabase, coopId),
        fetchAllRows<CoopIncomeRecord>(() =>
          supabase
            .from('cooperative_weekly_income')
            .select(INCOME_SELECT)
            .eq('cooperative_id', coopId)
            .order('week_start', { ascending: false }),
        ),
      ])

      return NextResponse.json({
        entries: enrichIncomeRecordsWithCooperatives(
          rows.map(normalizeIncomeRow),
          coopResult.cooperatives,
        ),
        cooperatives: coopResult.cooperatives,
      })
    }

    const [coopsResult, rows] = await Promise.all([
      loadEnrichedCooperatives(supabase),
      fetchAllRows<CoopIncomeRecord>(() =>
        supabase
          .from('cooperative_weekly_income')
          .select(INCOME_SELECT)
          .order('week_start', { ascending: false })
          .order('id', { ascending: true }),
      ),
    ])

    if (coopsResult.error) {
      return NextResponse.json({ error: coopsResult.error }, { status: 500 })
    }

    return NextResponse.json({
      entries: enrichIncomeRecordsWithCooperatives(
        rows.map(normalizeIncomeRow),
        coopsResult.cooperatives,
      ),
      cooperatives: coopsResult.cooperatives,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load weekly income.' },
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
    if (role !== 'super_admin' && role !== 'cooperative') {
      return NextResponse.json(
        { error: 'Only Super Admin and Cooperative accounts can submit weekly income.' },
        { status: 403 },
      )
    }

    const body = (await request.json()) as Record<string, unknown>

    let targetCoopId: string | null = null
    if (role === 'cooperative') {
      targetCoopId = profile.cooperative_id?.trim() || null
      if (!targetCoopId) {
        return NextResponse.json(
          { error: 'Your account is not linked to a cooperative yet. Contact an administrator.' },
          { status: 400 },
        )
      }
    } else {
      targetCoopId = typeof body.cooperative_id === 'string' ? body.cooperative_id.trim() : null
      if (!targetCoopId) {
        return NextResponse.json(
          { error: 'Please select a cooperative.' },
          { status: 400 },
        )
      }
    }

    const validated = validateCoopIncomeInput(body)
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 })
    }

    const supabase = await createClient()
    const { data, error } = await supabase
      .from('cooperative_weekly_income')
      .upsert(
        {
          cooperative_id: targetCoopId,
          ...validated.data,
          submitted_by: user.id,
        },
        { onConflict: 'cooperative_id,week_start' },
      )
      .select(INCOME_SELECT)
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    const saved = normalizeIncomeRow(data as unknown as CoopIncomeRecord)
    const { cooperatives: enriched } = await loadEnrichedCooperatives(supabase, targetCoopId)
    const [enrichedEntry] = enrichIncomeRecordsWithCooperatives([saved], enriched)

    return NextResponse.json({
      entry: enrichedEntry,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save weekly income.' },
      { status: 500 },
    )
  }
}
