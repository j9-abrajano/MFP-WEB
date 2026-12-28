import type { PivotConfig, PivotFieldDef } from '@/lib/pivot-engine'

export type PivotSourceId =
  | 'mfp'
  | 'sbfp'
  | 'dswd'
  | 'lds'
  | 'lgu'
  | 'others'
  | 'all_programs'

export type PivotSourceDef = {
  id: PivotSourceId
  label: string
  shortLabel: string
  description: string
  fields: PivotFieldDef[]
  defaultConfig: PivotConfig
  presets: Array<{
    id: string
    label: string
    config: PivotConfig
  }>
}

export const MFP_FIELDS: PivotFieldDef[] = [
  { id: 'year', label: 'Year', group: 'Time', type: 'dimension' },
  { id: 'started_month', label: 'Start Month', group: 'Time', type: 'dimension' },
  { id: 'completed_month', label: 'Completed Month', group: 'Time', type: 'dimension' },
  { id: 'funded_by', label: 'Funded By', group: 'Program', type: 'dimension' },
  { id: 'batch', label: 'Batch', group: 'Program', type: 'dimension' },
  { id: 'milk_type', label: 'Milk Type', group: 'Product', type: 'dimension' },
  { id: 'mode_of_procurement', label: 'Mode of Procurement', group: 'Procurement', type: 'dimension' },
  { id: 'supplier_name', label: 'Supplier (Cooperative)', group: 'Procurement', type: 'dimension' },
  { id: 'region', label: 'Region', group: 'Location', type: 'dimension' },
  { id: 'center', label: 'Center', group: 'Location', type: 'dimension' },
  { id: 'province', label: 'Province', group: 'Location', type: 'dimension' },
  { id: 'division', label: 'Division / SDO', group: 'Location', type: 'dimension' },
  { id: 'municipality', label: 'Municipality', group: 'Location', type: 'dimension' },
  { id: 'elementary_school', label: 'School / Drop-off', group: 'Location', type: 'dimension' },

  { id: 'beneficiaries', label: 'Beneficiaries', group: 'Metrics', type: 'number', format: 'integer', defaultAgg: 'sum' },
  { id: 'milk_packs', label: 'Milk Packs', group: 'Metrics', type: 'number', format: 'integer', defaultAgg: 'sum' },
  { id: 'target_milk_packs_to_deliver', label: 'Target Packs', group: 'Metrics', type: 'number', format: 'integer', defaultAgg: 'sum' },
  { id: 'total_milk_packs_delivered', label: 'Delivered Packs', group: 'Metrics', type: 'number', format: 'integer', defaultAgg: 'sum' },
  { id: 'feeding_days', label: 'Feeding Days', group: 'Metrics', type: 'number', format: 'decimal', defaultAgg: 'avg' },
  { id: 'total_volume_requirements', label: 'Total Volume (L)', group: 'Formulation', type: 'number', format: 'decimal', defaultAgg: 'sum' },
  { id: 'raw_milk_liters', label: 'Raw Milk (L)', group: 'Formulation', type: 'number', format: 'decimal', defaultAgg: 'sum' },
  { id: 'whole_milk_kg', label: 'Whole Milk (kg)', group: 'Formulation', type: 'number', format: 'decimal', defaultAgg: 'sum' },
  { id: 'skimmed_milk_kg', label: 'Skimmed Milk (kg)', group: 'Formulation', type: 'number', format: 'decimal', defaultAgg: 'sum' },
  { id: 'sugar', label: 'Sugar (kg)', group: 'Formulation', type: 'number', format: 'decimal', defaultAgg: 'sum' },
  { id: 'milk_cost', label: 'Milk Cost (₱)', group: 'Finance', type: 'number', format: 'currency', defaultAgg: 'sum' },
  { id: 'service_fee', label: 'Service Fee (₱)', group: 'Finance', type: 'number', format: 'currency', defaultAgg: 'sum' },
  { id: 'total_funds_transferred', label: 'Total Funds (₱)', group: 'Finance', type: 'number', format: 'currency', defaultAgg: 'sum' },
]

export const SBFP_FIELDS: PivotFieldDef[] = [
  { id: 'year', label: 'Year', group: 'Time', type: 'dimension' },
  { id: 'center', label: 'Center', group: 'Location', type: 'dimension' },
  { id: 'region', label: 'Region', group: 'Location', type: 'dimension' },
  { id: 'sdo', label: 'SDO', group: 'Location', type: 'dimension' },
  { id: 'procurement_status', label: 'Procurement Status', group: 'Status', type: 'dimension' },
  { id: 'status_of_payment', label: 'Payment Status', group: 'Status', type: 'dimension' },
  { id: 'milk_type', label: 'Milk Type', group: 'Product', type: 'dimension' },
  { id: 'mode_of_procurement', label: 'Mode of Procurement', group: 'Procurement', type: 'dimension' },
  { id: 'supplier_name', label: 'Supplier (Cooperative)', group: 'Procurement', type: 'dimension' },
  { id: 'batch', label: 'Batch', group: 'Program', type: 'dimension' },

  { id: 'packs_to_deliver', label: 'Packs to Deliver', group: 'Metrics', type: 'number', format: 'integer', defaultAgg: 'sum' },
  { id: 'packs_delivered', label: 'Packs Delivered', group: 'Metrics', type: 'number', format: 'integer', defaultAgg: 'sum' },
  { id: 'remaining_packs', label: 'Remaining Packs', group: 'Metrics', type: 'number', format: 'integer', defaultAgg: 'sum' },
  { id: 'spoilage_packs', label: 'Spoilage Packs', group: 'Metrics', type: 'number', format: 'integer', defaultAgg: 'sum' },
  { id: 'beneficiaries', label: 'Beneficiaries', group: 'Metrics', type: 'number', format: 'integer', defaultAgg: 'sum' },
  { id: 'feeding_days', label: 'Feeding Days', group: 'Metrics', type: 'number', format: 'decimal', defaultAgg: 'avg' },
  { id: 'amount', label: 'Amount (₱)', group: 'Finance', type: 'number', format: 'currency', defaultAgg: 'sum' },
  { id: 'contract_amount', label: 'Contract Amount (₱)', group: 'Finance', type: 'number', format: 'currency', defaultAgg: 'sum' },
  { id: 'pack_unit_price', label: 'Unit Price (₱)', group: 'Finance', type: 'number', format: 'currency', defaultAgg: 'avg' },
]

export const PROGRAM_FIELDS: PivotFieldDef[] = [
  { id: 'program', label: 'Program', group: 'Program', type: 'dimension' },
  { id: 'year', label: 'Year', group: 'Time', type: 'dimension' },
  { id: 'month_label', label: 'Month', group: 'Time', type: 'dimension' },
  { id: 'center', label: 'Center', group: 'Location', type: 'dimension' },
  { id: 'region', label: 'Region', group: 'Location', type: 'dimension' },
  { id: 'province', label: 'Province', group: 'Location', type: 'dimension' },
  { id: 'label', label: 'Area / SDO / LGU', group: 'Location', type: 'dimension' },
  { id: 'procurement_status', label: 'Procurement Status', group: 'Status', type: 'dimension' },
  { id: 'status_of_payment', label: 'Payment Status', group: 'Status', type: 'dimension' },
  { id: 'milk_type', label: 'Milk Type', group: 'Product', type: 'dimension' },
  { id: 'mode_of_procurement', label: 'Mode of Procurement', group: 'Procurement', type: 'dimension' },
  { id: 'supplier_name', label: 'Supplier (Cooperative)', group: 'Procurement', type: 'dimension' },
  { id: 'batch', label: 'Batch', group: 'Program', type: 'dimension' },

  { id: 'packs_to_deliver', label: 'Packs to Deliver', group: 'Metrics', type: 'number', format: 'integer', defaultAgg: 'sum' },
  { id: 'packs_delivered', label: 'Packs Delivered', group: 'Metrics', type: 'number', format: 'integer', defaultAgg: 'sum' },
  { id: 'remaining_packs', label: 'Remaining Packs', group: 'Metrics', type: 'number', format: 'integer', defaultAgg: 'sum' },
  { id: 'spoilage_packs', label: 'Spoilage Packs', group: 'Metrics', type: 'number', format: 'integer', defaultAgg: 'sum' },
  { id: 'beneficiaries', label: 'Beneficiaries', group: 'Metrics', type: 'number', format: 'integer', defaultAgg: 'sum' },
  { id: 'amount', label: 'Amount (₱)', group: 'Finance', type: 'number', format: 'currency', defaultAgg: 'sum' },
  { id: 'contract_amount', label: 'Contract Amount (₱)', group: 'Finance', type: 'number', format: 'currency', defaultAgg: 'sum' },
]

function baseConfig(partial: Partial<PivotConfig> & Pick<PivotConfig, 'rows' | 'cols' | 'values'>): PivotConfig {
  return {
    filters: {},
    showAs: 'normal',
    showRowGrandTotal: true,
    showColGrandTotal: true,
    showSubtotals: true,
    rowSort: 'value_desc',
    colSort: 'label_asc',
    emptyDisplay: 'dash',
    ...partial,
  }
}

const mfpDefault = baseConfig({
  rows: ['center'],
  cols: ['funded_by'],
  values: [{ id: 'v1', field: 'milk_packs', agg: 'sum' }],
})

const sbfpDefault = baseConfig({
  rows: ['center'],
  cols: ['procurement_status'],
  values: [{ id: 'v1', field: 'packs_to_deliver', agg: 'sum' }],
})

function programDefault(includeProgramCol: boolean): PivotConfig {
  return baseConfig({
    rows: ['center'],
    cols: includeProgramCol ? ['program'] : ['procurement_status'],
    values: [{ id: 'v1', field: 'packs_to_deliver', agg: 'sum' }],
  })
}

function makeProgramPresets(includeProgramCol: boolean) {
  return [
    {
      id: 'default',
      label: includeProgramCol ? 'Packs by Center × Program' : 'Packs by Center × Status',
      config: programDefault(includeProgramCol),
    },
    {
      id: 'delivered_vs_target',
      label: 'Target vs Delivered by Center',
      config: baseConfig({
        rows: ['center'],
        cols: [],
        values: [
          { id: 'v1', field: 'packs_to_deliver', agg: 'sum' },
          { id: 'v2', field: 'packs_delivered', agg: 'sum' },
          { id: 'v3', field: 'spoilage_packs', agg: 'sum' },
        ],
      }),
    },
    {
      id: 'monthly_trend',
      label: 'Delivered Packs by Month × Center',
      config: baseConfig({
        rows: ['month_label'],
        cols: ['center'],
        values: [{ id: 'v1', field: 'packs_delivered', agg: 'sum' }],
        rowSort: 'label_asc',
      }),
    },
    {
      id: 'coop_contract',
      label: 'Contract Amount by Cooperative',
      config: baseConfig({
        rows: ['supplier_name'],
        cols: includeProgramCol ? ['program'] : ['milk_type'],
        values: [{ id: 'v1', field: 'contract_amount', agg: 'sum' }],
      }),
    },
  ]
}

export const PIVOT_SOURCES: Record<PivotSourceId, PivotSourceDef> = {
  mfp: {
    id: 'mfp',
    label: 'MFP Masterlist',
    shortLabel: 'MFP Data',
    description: 'Unified masterlist (mfp_data + 2026 DepEd SBFP projection)',
    fields: MFP_FIELDS,
    defaultConfig: mfpDefault,
    presets: [
      { id: 'center_funder', label: 'Milk Packs: Center × Funder', config: mfpDefault },
      {
        id: 'year_funder_benef',
        label: 'Beneficiaries: Year × Funder',
        config: baseConfig({
          rows: ['year'],
          cols: ['funded_by'],
          values: [{ id: 'v1', field: 'beneficiaries', agg: 'sum' }],
          rowSort: 'label_asc',
        }),
      },
      {
        id: 'region_center_funds',
        label: 'Funds by Region / Center',
        config: baseConfig({
          rows: ['region', 'center'],
          cols: ['milk_type'],
          values: [{ id: 'v1', field: 'total_funds_transferred', agg: 'sum' }],
        }),
      },
      {
        id: 'coop_summary',
        label: 'Cooperative Summary (Packs & Cost)',
        config: baseConfig({
          rows: ['supplier_name'],
          cols: [],
          values: [
            { id: 'v1', field: 'elementary_school', agg: 'count_distinct', label: 'Unique Schools' },
            { id: 'v2', field: 'milk_packs', agg: 'sum' },
            { id: 'v3', field: 'milk_cost', agg: 'sum' },
          ],
        }),
      },
      {
        id: 'share_pct',
        label: '% Share: Center × Milk Type',
        config: baseConfig({
          rows: ['center'],
          cols: ['milk_type'],
          values: [{ id: 'v1', field: 'milk_packs', agg: 'sum' }],
          showAs: 'pct_grand',
        }),
      },
    ],
  },
  sbfp: {
    id: 'sbfp',
    label: 'SBFP Procurement (DepEd)',
    shortLabel: 'SBFP',
    description: 'School-Based Feeding Program SDO procurement & delivery records',
    fields: SBFP_FIELDS,
    defaultConfig: sbfpDefault,
    presets: [
      { id: 'center_status', label: 'Target Packs: Center × Status', config: sbfpDefault },
      {
        id: 'delivery_progress',
        label: 'Target vs Delivered vs Spoilage',
        config: baseConfig({
          rows: ['center'],
          cols: [],
          values: [
            { id: 'v1', field: 'packs_to_deliver', agg: 'sum' },
            { id: 'v2', field: 'packs_delivered', agg: 'sum' },
            { id: 'v3', field: 'remaining_packs', agg: 'sum' },
            { id: 'v4', field: 'spoilage_packs', agg: 'sum' },
          ],
        }),
      },
      {
        id: 'sdo_milk_type',
        label: 'Center / SDO × Milk Type',
        config: baseConfig({
          rows: ['center', 'sdo'],
          cols: ['milk_type'],
          values: [{ id: 'v1', field: 'packs_delivered', agg: 'sum' }],
        }),
      },
      {
        id: 'coop_contracts',
        label: 'Cooperative Contract Amount',
        config: baseConfig({
          rows: ['supplier_name'],
          cols: ['procurement_status'],
          values: [{ id: 'v1', field: 'contract_amount', agg: 'sum' }],
        }),
      },
    ],
  },
  all_programs: {
    id: 'all_programs',
    label: 'All Monitoring Programs',
    shortLabel: 'DSWD/LDS/LGU/Others',
    description: 'Combined procurement records across DSWD, LDS, LGU, and Others',
    fields: PROGRAM_FIELDS,
    defaultConfig: programDefault(true),
    presets: makeProgramPresets(true),
  },
  dswd: {
    id: 'dswd',
    label: 'DSWD Monitoring',
    shortLabel: 'DSWD',
    description: 'DSWD Supplementary Feeding Program procurement records',
    fields: PROGRAM_FIELDS,
    defaultConfig: programDefault(false),
    presets: makeProgramPresets(false),
  },
  lds: {
    id: 'lds',
    label: 'LDS Monitoring',
    shortLabel: 'LDS',
    description: 'LDS Church-affiliated feeding program procurement records',
    fields: PROGRAM_FIELDS,
    defaultConfig: programDefault(false),
    presets: makeProgramPresets(false),
  },
  lgu: {
    id: 'lgu',
    label: 'LGU Monitoring',
    shortLabel: 'LGU',
    description: 'Local Government Unit feeding program procurement records',
    fields: PROGRAM_FIELDS,
    defaultConfig: programDefault(false),
    presets: makeProgramPresets(false),
  },
  others: {
    id: 'others',
    label: 'Others Monitoring',
    shortLabel: 'Others',
    description: 'Other funders feeding program procurement records',
    fields: PROGRAM_FIELDS,
    defaultConfig: programDefault(false),
    presets: makeProgramPresets(false),
  },
}

export const PIVOT_SOURCE_LIST: PivotSourceDef[] = [
  PIVOT_SOURCES.mfp,
  PIVOT_SOURCES.sbfp,
  PIVOT_SOURCES.all_programs,
  PIVOT_SOURCES.dswd,
  PIVOT_SOURCES.lds,
  PIVOT_SOURCES.lgu,
  PIVOT_SOURCES.others,
]

export function parsePivotSource(value: string | undefined | null): PivotSourceId {
  const v = String(value || '').toLowerCase()
  if (v in PIVOT_SOURCES) return v as PivotSourceId
  return 'mfp'
}
