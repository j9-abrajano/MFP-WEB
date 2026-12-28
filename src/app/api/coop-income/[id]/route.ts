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

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { user, profile } = await getCurrentUser()
    if (!user || !profile) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const role = profile.role
    if (role !== 'super_admin' && role !== 'cooperative') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params
    const supabase = await createClient()

    const { data: existing, error: fetchError } = await supabase
      .from('cooperative_weekly_income')
      .select('id,cooperative_id')
      .eq('id', id)
      .maybeSingle()

    if (fetchError) {
      return NextResponse.json({ error: fetchError.message }, { status: 400 })
    }
    if (!existing) {
      return NextResponse.json({ error: 'Record not found.' }, { status: 404 })
    }

    if (role === 'cooperative') {
      const ownCoopId = profile.cooperative_id?.trim()
      if (!ownCoopId || existing.cooperative_id !== ownCoopId) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
    }

    const body = (await request.json()) as Record<string, unknown>
    const validated = validateCoopIncomeInput(body)
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 })
    }

    const { data, error } = await supabase
      .from('cooperative_weekly_income')
      .update({
        ...validated.data,
        submitted_by: user.id,
      })
      .eq('id', id)
      .select(INCOME_SELECT)
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    const saved = normalizeIncomeRow(data as unknown as CoopIncomeRecord)
    const { cooperatives: enriched } = await loadEnrichedCooperatives(supabase, saved.cooperative_id)
    const [enrichedEntry] = enrichIncomeRecordsWithCooperatives([saved], enriched)

    return NextResponse.json({
      entry: enrichedEntry,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update weekly income.' },
      { status: 500 },
    )
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { user, profile } = await getCurrentUser()
    if (!user || !profile) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (profile.role !== 'super_admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params
    const supabase = await createClient()
    const { error } = await supabase
      .from('cooperative_weekly_income')
      .delete()
      .eq('id', id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete weekly income.' },
      { status: 500 },
    )
  }
}
