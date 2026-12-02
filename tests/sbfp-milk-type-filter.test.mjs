import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/load-typescript.mjs'

const {
  resolveRowSbfpMilkType,
  rowMatchesSbfpMilkTypeFilter,
  SBFP_MILK_TYPE_FILTER_OPTIONS,
} = load('src/lib/sbfp-report-sync.ts')

test('resolveRowSbfpMilkType normalizes explicit values, infers from SDO label, and defaults to PM', () => {
  assert.equal(SBFP_MILK_TYPE_FILTER_OPTIONS.length, 4)
  assert.equal(resolveRowSbfpMilkType({ milk_type: 'SM', sdo: 'Apayao - SM' }), 'SM')
  assert.equal(resolveRowSbfpMilkType({ milk_type: 'Sterilized Milk', sdo: 'Apayao' }), 'SM')
  assert.equal(resolveRowSbfpMilkType({ milk_type: 'Pasteurized Milk', sdo: 'Dagupan' }), 'PM')
  assert.equal(resolveRowSbfpMilkType({ milk_type: 'Commercial Milk', sdo: 'Bayawan' }), 'CM')
  assert.equal(resolveRowSbfpMilkType({ milk_type: null, sdo: 'Bais City - SM' }), 'SM')
  assert.equal(resolveRowSbfpMilkType({ milk_type: '', sdo: 'Bayawan City - CM' }), 'CM')
  assert.equal(resolveRowSbfpMilkType({ milk_type: '', sdo: 'Unknown Division' }), 'PM')
})

test('rowMatchesSbfpMilkTypeFilter handles ALL, PM, SM, and CM accurately', () => {
  const pmRow = { milk_type: 'PM', sdo: 'La Union - PM' }
  const smRow = { milk_type: 'SM', sdo: 'La Union - SM' }
  const cmRow = { milk_type: null, sdo: 'Antique - CM' }

  for (const row of [pmRow, smRow, cmRow]) {
    assert.equal(rowMatchesSbfpMilkTypeFilter(row, 'ALL'), true)
    assert.equal(rowMatchesSbfpMilkTypeFilter(row, ''), true)
  }

  assert.equal(rowMatchesSbfpMilkTypeFilter(pmRow, 'PM'), true)
  assert.equal(rowMatchesSbfpMilkTypeFilter(pmRow, 'SM'), false)
  assert.equal(rowMatchesSbfpMilkTypeFilter(smRow, 'SM'), true)
  assert.equal(rowMatchesSbfpMilkTypeFilter(smRow, 'CM'), false)
  assert.equal(rowMatchesSbfpMilkTypeFilter(cmRow, 'CM'), true)
  assert.equal(rowMatchesSbfpMilkTypeFilter(cmRow, 'PM'), false)
})
