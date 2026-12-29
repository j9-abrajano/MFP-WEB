import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth-session'
import {
  normalizeFarmerIncomeRow,
  validateFarmerIncomeInput,
  type EntryScope,
} from '@/lib/farmer-income'
import { supabaseAdmin } from '@/lib/supabase/admin'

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
    if (role !== 'super_admin' && role !== 'cooperative' && role !== 'farmer') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params
    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('farmer_income_entries')
      .select('id,cooperative_id,farmer_id,entry_scope,week_start,year,month')
      .eq('id', id)
      .maybeSingle()

    if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 400 })
    if (!existing) return NextResponse.json({ error: 'Income entry not found.' }, { status: 404 })

    if (role === 'cooperative' && existing.cooperative_id !== profile.cooperative_id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    if (role === 'farmer') {
      if (existing.entry_scope !== 'weekly') {
        return NextResponse.json({ error: 'Farmers can only edit weekly entries.' }, { status: 403 })
      }
      const { data: myFarmer } = await supabaseAdmin
        .from('coop_farmers')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle()
      if (!myFarmer || myFarmer.id !== existing.farmer_id) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
    }

    const body = (await request.json()) as Record<string, unknown>
    const allowedScopes: EntryScope[] =
      role === 'farmer' ? ['weekly'] : ['weekly', 'monthly_override']

    const payload = {
      ...body,
      entry_scope: body.entry_scope ?? existing.entry_scope,
      week_start: body.week_start ?? existing.week_start ?? undefined,
      year: body.year ?? existing.year,
      month: body.month ?? existing.month,
    }

    const validated = validateFarmerIncomeInput(payload, allowedScopes)
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 })
    }

    const { data: updated, error: updErr } = await supabaseAdmin
      .from('farmer_income_entries')
      .update({
        ...validated.data,
        updated_by: user.id,
      })
      .eq('id', id)
      .select(ENTRY_SELECT)
      .single()

    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 400 })

    return NextResponse.json({
      entry: normalizeFarmerIncomeRow(updated as unknown as Record<string, unknown>),
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update income entry.' },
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

    const role = profile.role
    if (role !== 'super_admin' && role !== 'cooperative') {
      return NextResponse.json(
        { error: 'Only Cooperatives and Super Admin can delete income entries.' },
        { status: 403 },
      )
    }

    const { id } = await params
    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('farmer_income_entries')
      .select('id,cooperative_id')
      .eq('id', id)
      .maybeSingle()

    if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 400 })
    if (!existing) return NextResponse.json({ error: 'Income entry not found.' }, { status: 404 })

    if (role === 'cooperative' && existing.cooperative_id !== profile.cooperative_id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { error: delErr } = await supabaseAdmin
      .from('farmer_income_entries')
      .delete()
      .eq('id', id)
    if (delErr) return NextResponse.json({ error: delErr.message }, { status: 400 })

    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete income entry.' },
      { status: 500 },
    )
  }
}
