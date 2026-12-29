import type { TableColumnDef, TableViewConfig } from '@/lib/table-generator-engine'

export type TableSourceId =
  | 'mfp'
  | 'sbfp'
  | 'sbfp_dropoffs'
  | 'all_programs'
  | 'dswd'
  | 'lds'
  | 'lgu'
  | 'others'
  | 'coop_income'

export type TablePreset = {
  id: string
  label: string
  columns: string[]
  uniqueOnly?: boolean
  showTotals?: boolean
}

export type TableSourceDef = {
  id: TableSourceId
  label: string
  shortLabel: string
  description: string
  columns: TableColumnDef[]
  presets: TablePreset[]
  restrictFromViewer?: boolean
}

const MFP_COLUMNS: TableColumnDef[] = [
  { id: 'year', label: 'Year', group: 'Time', kind: 'category', format: 'integer', defaultVisible: true },
  { id: 'funded_by', label: 'Funded By', group: 'Program', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'batch', label: 'Batch', group: 'Program', kind: 'category', format: 'text' },
  { id: 'region', label: 'Region', group: 'Location', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'center', label: 'Center', group: 'Location', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'province', label: 'Province', group: 'Location', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'division', label: 'Division / SDO', group: 'Location', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'municipality', label: 'Municipality', group: 'Location', kind: 'category', format: 'text' },
  { id: 'elementary_school', label: 'School / Drop-off', group: 'Location', kind: 'text', format: 'text', defaultVisible: true },
  { id: 'milk_type', label: 'Milk Type', group: 'Metrics', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'beneficiaries', label: 'Beneficiaries', group: 'Metrics', kind: 'number', format: 'integer', summable: true, defaultVisible: true },
  { id: 'feeding_days', label: 'Feeding Days', group: 'Metrics', kind: 'number', format: 'decimal' },
  { id: 'milk_packs', label: 'Milk Packs', group: 'Metrics', kind: 'number', format: 'integer', summable: true, defaultVisible: true },
  { id: 'target_milk_packs_to_deliver', label: 'Target Packs', group: 'Metrics', kind: 'number', format: 'integer', summable: true },
  { id: 'total_milk_packs_delivered', label: 'Delivered Packs', group: 'Metrics', kind: 'number', format: 'integer', summable: true },
  { id: 'total_volume_requirements', label: 'Total Volume (L)', group: 'Formulation', kind: 'number', format: 'decimal', summable: true },
  { id: 'raw_milk_liters', label: 'Raw Milk (L)', group: 'Formulation', kind: 'number', format: 'decimal', summable: true },
  { id: 'whole_milk_kg', label: 'Whole Milk (kg)', group: 'Formulation', kind: 'number', format: 'decimal', summable: true },
  { id: 'skimmed_milk_kg', label: 'Skimmed Milk (kg)', group: 'Formulation', kind: 'number', format: 'decimal', summable: true },
  { id: 'sugar', label: 'Sugar (kg)', group: 'Formulation', kind: 'number', format: 'decimal', summable: true },
  { id: 'supplier_name', label: 'Supplier (Cooperative)', group: 'Finance & Procurement', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'price', label: 'Unit Price (₱)', group: 'Finance & Procurement', kind: 'number', format: 'currency' },
  { id: 'milk_cost', label: 'Milk Cost (₱)', group: 'Finance & Procurement', kind: 'number', format: 'currency', summable: true, defaultVisible: true },
  { id: 'service_fee', label: 'Service Fee (₱)', group: 'Finance & Procurement', kind: 'number', format: 'currency', summable: true },
  { id: 'total_funds_transferred', label: 'Total Funds (₱)', group: 'Finance & Procurement', kind: 'number', format: 'currency', summable: true },
  { id: 'mode_of_procurement', label: 'Mode of Procurement', group: 'Procurement & Dates', kind: 'category', format: 'text' },
  { id: 'moa_signing', label: 'MOA Signing Date', group: 'Procurement & Dates', kind: 'date', format: 'date' },
  { id: 'fund_transfer', label: 'Fund Transfer Date', group: 'Procurement & Dates', kind: 'date', format: 'date' },
  { id: 'date_started', label: 'Date Started', group: 'Procurement & Dates', kind: 'date', format: 'date' },
  { id: 'date_completed', label: 'Date Completed', group: 'Procurement & Dates', kind: 'date', format: 'date' },
  { id: 'liquidation', label: 'Liquidation Date', group: 'Procurement & Dates', kind: 'date', format: 'date' },
]

const SBFP_COLUMNS: TableColumnDef[] = [
  { id: 'year', label: 'Year', group: 'Program', kind: 'category', format: 'integer', defaultVisible: true },
  { id: 'region', label: 'Region', group: 'Location', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'center', label: 'Center', group: 'Location', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'sdo', label: 'SDO Division', group: 'Location', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'procurement_status', label: 'Procurement Status', group: 'Procurement & PO', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'milk_type', label: 'Milk Type', group: 'Program', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'mode_of_procurement', label: 'Mode of Procurement', group: 'Procurement & PO', kind: 'category', format: 'text' },
  { id: 'supplier_name', label: 'Supplier (Cooperative)', group: 'Procurement & PO', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'pr_date_received', label: 'PR Date Received', group: 'Procurement & PO', kind: 'date', format: 'date' },
  { id: 'pr_number', label: 'PR Number', group: 'Procurement & PO', kind: 'text', format: 'text' },
  { id: 'ors_date', label: 'ORS Date', group: 'Procurement & PO', kind: 'date', format: 'date' },
  { id: 'po_number', label: 'PO Number', group: 'Procurement & PO', kind: 'text', format: 'text' },
  { id: 'batch', label: 'Batch', group: 'Program', kind: 'category', format: 'text' },
  { id: 'beneficiaries', label: 'Beneficiaries', group: 'Delivery', kind: 'number', format: 'integer', summable: true },
  { id: 'feeding_days', label: 'Feeding Days', group: 'Delivery', kind: 'number', format: 'decimal' },
  { id: 'delivery_start', label: 'Delivery Start', group: 'Delivery', kind: 'date', format: 'date' },
  { id: 'delivery_end', label: 'Delivery End', group: 'Delivery', kind: 'date', format: 'date' },
  { id: 'packs_to_deliver', label: 'Packs to Deliver', group: 'Delivery', kind: 'number', format: 'integer', summable: true, defaultVisible: true },
  { id: 'packs_delivered', label: 'Delivered Packs', group: 'Delivery', kind: 'number', format: 'integer', summable: true, defaultVisible: true },
  { id: 'remaining_packs', label: 'Remaining Packs', group: 'Delivery', kind: 'number', format: 'integer', summable: true },
  { id: 'accomplishment_pct', label: 'Delivery %', group: 'Delivery', kind: 'number', format: 'percent' },
  { id: 'spoilage_packs', label: 'Spoilage Packs', group: 'Delivery', kind: 'number', format: 'integer', summable: true },
  { id: 'spoilage_pct', label: 'Spoilage %', group: 'Delivery', kind: 'number', format: 'percent' },
  { id: 'amount', label: 'Amount (₱)', group: 'Finance', kind: 'number', format: 'currency', summable: true },
  { id: 'contract_amount', label: 'Contract Amount (₱)', group: 'Finance', kind: 'number', format: 'currency', summable: true, defaultVisible: true },
  { id: 'pack_unit_price', label: 'Unit Price (₱)', group: 'Finance', kind: 'number', format: 'currency' },
  { id: 'status_of_payment', label: 'Payment Status', group: 'Finance', kind: 'category', format: 'text' },
  { id: 'amount_paid', label: 'Amount Paid (₱)', group: 'Finance', kind: 'number', format: 'currency', summable: true },
  { id: 'balance_to_pay', label: 'Balance to Pay (₱)', group: 'Finance', kind: 'number', format: 'currency', summable: true },
  { id: 'remarks', label: 'Remarks', group: 'Notes', kind: 'text', format: 'text' },
]

const SBFP_DROPOFF_COLUMNS: TableColumnDef[] = [
  { id: 'year', label: 'Year', group: 'Program', kind: 'category', format: 'integer', defaultVisible: true },
  { id: 'region', label: 'Region', group: 'Location', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'center', label: 'Center', group: 'Location', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'province', label: 'Province', group: 'Location', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'municipality', label: 'Municipality', group: 'Location', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'district', label: 'District', group: 'Location', kind: 'category', format: 'text' },
  { id: 'sdo', label: 'SDO', group: 'Location', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'dropoff_name', label: 'School / Drop-off', group: 'Location', kind: 'text', format: 'text', defaultVisible: true },
  { id: 'beneficiaries', label: 'Beneficiaries', group: 'Metrics', kind: 'number', format: 'integer', summable: true, defaultVisible: true },
  { id: 'feeding_days', label: 'Feeding Days', group: 'Metrics', kind: 'number', format: 'decimal', defaultVisible: true },
  { id: 'milk_packs', label: 'Milk Packs', group: 'Metrics', kind: 'number', format: 'integer', summable: true, defaultVisible: true },
  { id: 'contract_amount', label: 'Contract Amount (₱)', group: 'Finance', kind: 'number', format: 'currency', summable: true },
  { id: 'service_fee', label: 'Service Fee (₱)', group: 'Finance', kind: 'number', format: 'currency', summable: true },
  { id: 'include_in_masterlist', label: 'In Masterlist', group: 'Status', kind: 'boolean', format: 'boolean' },
  { id: 'remarks', label: 'Remarks', group: 'Notes', kind: 'text', format: 'text' },
]

const PROGRAM_COLUMNS: TableColumnDef[] = [
  { id: 'program', label: 'Program', group: 'Program', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'year', label: 'Year', group: 'Program', kind: 'category', format: 'integer', defaultVisible: true },
  { id: 'month_label', label: 'Month', group: 'Program', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'region', label: 'Region', group: 'Location', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'center', label: 'Center', group: 'Location', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'province', label: 'Province', group: 'Location', kind: 'category', format: 'text' },
  { id: 'label', label: 'Area / SDO / LGU', group: 'Location', kind: 'text', format: 'text', defaultVisible: true },
  { id: 'procurement_status', label: 'Procurement Status', group: 'Procurement & PO', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'milk_type', label: 'Milk Type', group: 'Program', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'mode_of_procurement', label: 'Mode of Procurement', group: 'Procurement & PO', kind: 'category', format: 'text' },
  { id: 'supplier_name', label: 'Supplier (Cooperative)', group: 'Procurement & PO', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'pr_date_received', label: 'PR Date Received', group: 'Procurement & PO', kind: 'date', format: 'date' },
  { id: 'pr_number', label: 'PR Number', group: 'Procurement & PO', kind: 'text', format: 'text' },
  { id: 'ors_date', label: 'ORS Date', group: 'Procurement & PO', kind: 'date', format: 'date' },
  { id: 'po_number', label: 'PO Number', group: 'Procurement & PO', kind: 'text', format: 'text' },
  { id: 'batch', label: 'Batch', group: 'Program', kind: 'category', format: 'text' },
  { id: 'beneficiaries', label: 'Beneficiaries', group: 'Delivery', kind: 'number', format: 'integer', summable: true },
  { id: 'delivery_start', label: 'Delivery Start', group: 'Delivery', kind: 'date', format: 'date' },
  { id: 'delivery_end', label: 'Delivery End', group: 'Delivery', kind: 'date', format: 'date' },
  { id: 'packs_to_deliver', label: 'Packs to Deliver', group: 'Delivery', kind: 'number', format: 'integer', summable: true, defaultVisible: true },
  { id: 'packs_delivered', label: 'Delivered Packs', group: 'Delivery', kind: 'number', format: 'integer', summable: true, defaultVisible: true },
  { id: 'remaining_packs', label: 'Remaining Packs', group: 'Delivery', kind: 'number', format: 'integer', summable: true },
  { id: 'accomplishment_pct', label: 'Delivery %', group: 'Delivery', kind: 'number', format: 'percent' },
  { id: 'spoilage_packs', label: 'Spoilage Packs', group: 'Delivery', kind: 'number', format: 'integer', summable: true },
  { id: 'spoilage_pct', label: 'Spoilage %', group: 'Delivery', kind: 'number', format: 'percent' },
  { id: 'amount', label: 'Amount (₱)', group: 'Finance', kind: 'number', format: 'currency', summable: true },
  { id: 'contract_amount', label: 'Contract Amount (₱)', group: 'Finance', kind: 'number', format: 'currency', summable: true, defaultVisible: true },
  { id: 'pack_unit_price', label: 'Unit Price (₱)', group: 'Finance', kind: 'number', format: 'currency' },
  { id: 'status_of_payment', label: 'Payment Status', group: 'Finance', kind: 'category', format: 'text' },
  { id: 'amount_paid', label: 'Amount Paid (₱)', group: 'Finance', kind: 'number', format: 'currency', summable: true },
  { id: 'balance_to_pay', label: 'Balance to Pay (₱)', group: 'Finance', kind: 'number', format: 'currency', summable: true },
  { id: 'remarks', label: 'Remarks', group: 'Notes', kind: 'text', format: 'text' },
]

const COOP_INCOME_COLUMNS: TableColumnDef[] = [
  { id: 'month_year', label: 'Month and Year', group: 'Period', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'year', label: 'Year', group: 'Period', kind: 'category', format: 'integer' },
  { id: 'quarter', label: 'Quarter', group: 'Period', kind: 'category', format: 'text' },
  { id: 'month_label', label: 'Month', group: 'Period', kind: 'category', format: 'text' },
  { id: 'farmer_name', label: 'Name of Farmer', group: 'Farmer', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'cooperative_name', label: 'Name of Cooperative/Enterprise', group: 'Cooperative', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'regions', label: 'Region(s)', group: 'Cooperative', kind: 'category', format: 'text', defaultVisible: true },
  { id: 'lactating_cows', label: 'No. of lactating cows', group: 'Production', kind: 'number', format: 'integer', summable: true, defaultVisible: true },
  { id: 'milk_volume_liters', label: 'Volume of Milk Delivered (L)', group: 'Production', kind: 'number', format: 'decimal', summable: true, defaultVisible: true },
  { id: 'price_per_liter', label: 'Price/L', group: 'Revenue', kind: 'number', format: 'currency', defaultVisible: true },
  { id: 'gross_income', label: 'Gross Income', group: 'Revenue', kind: 'number', format: 'currency', summable: true, defaultVisible: true },
  { id: 'cost_feeds_forage', label: 'Cost of Feeds/Forage', group: 'Costs', kind: 'number', format: 'currency', summable: true, defaultVisible: true },
  { id: 'cost_biologics', label: 'Cost of Biologics', group: 'Costs', kind: 'number', format: 'currency', summable: true, defaultVisible: true },
  { id: 'cost_labor', label: 'Cost of Labor', group: 'Costs', kind: 'number', format: 'currency', summable: true, defaultVisible: true },
  { id: 'cost_other', label: 'Other Costs', group: 'Costs', kind: 'number', format: 'currency', summable: true, defaultVisible: true },
  { id: 'total_costs', label: 'Total Costs', group: 'Costs', kind: 'number', format: 'currency', summable: true, defaultVisible: true },
  { id: 'net_income', label: 'Net Income', group: 'Profitability', kind: 'number', format: 'currency', summable: true, defaultVisible: true },
  { id: 'margin_pct', label: 'Net Margin (%)', group: 'Profitability', kind: 'number', format: 'percent' },
  { id: 'source_label', label: 'Data Source', group: 'Tracking', kind: 'category', format: 'text' },
  { id: 'weeks_count', label: 'Weeks Logged', group: 'Tracking', kind: 'number', format: 'integer' },
  { id: 'remarks', label: 'Remarks', group: 'Notes', kind: 'text', format: 'text' },
]

function defaultColumns(columns: TableColumnDef[]): string[] {
  return columns.filter(c => c.defaultVisible).map(c => c.id)
}

function makeProgramPresets(includeProgram: boolean): TablePreset[] {
  const lead = includeProgram ? ['program'] : []
  return [
    {
      id: 'default',
      label: 'Procurement & Delivery',
      columns: [
        ...lead, 'year', 'month_label', 'region', 'center', 'label',
        'procurement_status', 'milk_type', 'supplier_name',
        'packs_to_deliver', 'packs_delivered', 'contract_amount',
      ],
    },
    {
      id: 'po_checklist',
      label: 'PO & Contract Details',
      columns: [
        ...lead, 'region', 'center', 'label', 'supplier_name',
        'mode_of_procurement', 'pr_date_received', 'pr_number',
        'ors_date', 'po_number', 'batch', 'procurement_status',
      ],
    },
    {
      id: 'finance_payments',
      label: 'Finance & Payments',
      columns: [
        ...lead, 'region', 'center', 'label', 'supplier_name',
        'amount', 'contract_amount', 'status_of_payment',
        'amount_paid', 'balance_to_pay',
      ],
    },
  ]
}

export const TABLE_SOURCES: Record<TableSourceId, TableSourceDef> = {
  mfp: {
    id: 'mfp',
    label: 'MFP Masterlist',
    shortLabel: 'MFP Data',
    description: 'All unified masterlist columns (mfp_data + 2026 DepEd SBFP schools)',
    columns: MFP_COLUMNS,
    presets: [
      { id: 'default', label: 'Default Overview', columns: defaultColumns(MFP_COLUMNS) },
      {
        id: 'formulation',
        label: 'Formulation & Volume',
        columns: [
          'year', 'funded_by', 'center', 'province', 'elementary_school', 'milk_type',
          'milk_packs', 'total_volume_requirements', 'raw_milk_liters',
          'whole_milk_kg', 'skimmed_milk_kg', 'sugar',
        ],
      },
      {
        id: 'finance',
        label: 'Finance & Funds',
        columns: [
          'year', 'funded_by', 'region', 'center', 'division', 'supplier_name',
          'beneficiaries', 'milk_packs', 'price', 'milk_cost', 'service_fee', 'total_funds_transferred',
        ],
      },
      {
        id: 'dates',
        label: 'Procurement & Dates',
        columns: [
          'year', 'funded_by', 'center', 'division', 'elementary_school',
          'supplier_name', 'mode_of_procurement', 'moa_signing',
          'fund_transfer', 'date_started', 'date_completed', 'liquidation',
        ],
      },
    ],
  },
  sbfp: {
    id: 'sbfp',
    label: 'SBFP Procurement (DepEd)',
    shortLabel: 'SBFP',
    description: 'All SDO procurement, PO/PR dates, delivery, spoilage, and payment columns',
    columns: SBFP_COLUMNS,
    presets: [
      { id: 'default', label: 'Executive Delivery', columns: defaultColumns(SBFP_COLUMNS) },
      {
        id: 'po_checklist',
        label: 'PO & PR Checklist',
        columns: [
          'region', 'center', 'sdo', 'supplier_name', 'procurement_status',
          'mode_of_procurement', 'pr_date_received', 'pr_number',
          'ors_date', 'po_number', 'batch', 'delivery_start', 'delivery_end',
        ],
      },
      {
        id: 'spoilage',
        label: 'Delivery & Spoilage',
        columns: [
          'region', 'center', 'sdo', 'milk_type', 'supplier_name',
          'packs_to_deliver', 'packs_delivered', 'remaining_packs',
          'accomplishment_pct', 'spoilage_packs', 'spoilage_pct', 'remarks',
        ],
      },
      {
        id: 'finance',
        label: 'Finance & Payments',
        columns: [
          'region', 'center', 'sdo', 'supplier_name', 'milk_type',
          'amount', 'contract_amount', 'pack_unit_price',
          'status_of_payment', 'amount_paid', 'balance_to_pay',
        ],
      },
    ],
  },
  sbfp_dropoffs: {
    id: 'sbfp_dropoffs',
    label: 'SBFP Schools / Drop-offs',
    shortLabel: 'SBFP Schools',
    description: 'School-level drop-off allocations, feeding days, packs, and finances',
    columns: SBFP_DROPOFF_COLUMNS,
    presets: [
      { id: 'default', label: 'School Masterlist', columns: defaultColumns(SBFP_DROPOFF_COLUMNS) },
      {
        id: 'finances',
        label: 'School Finances',
        columns: [
          'region', 'center', 'sdo', 'dropoff_name', 'beneficiaries',
          'feeding_days', 'milk_packs', 'contract_amount', 'service_fee', 'include_in_masterlist',
        ],
      },
    ],
  },
  all_programs: {
    id: 'all_programs',
    label: 'All Monitoring Programs',
    shortLabel: 'DSWD/LDS/LGU/Others',
    description: 'Combined procurement columns across DSWD, LDS, LGU, and Others',
    columns: PROGRAM_COLUMNS,
    presets: makeProgramPresets(true),
  },
  dswd: {
    id: 'dswd',
    label: 'DSWD Monitoring',
    shortLabel: 'DSWD',
    description: 'DSWD procurement & delivery records',
    columns: PROGRAM_COLUMNS,
    presets: makeProgramPresets(false),
  },
  lds: {
    id: 'lds',
    label: 'LDS Monitoring',
    shortLabel: 'LDS',
    description: 'LDS procurement & delivery records',
    columns: PROGRAM_COLUMNS,
    presets: makeProgramPresets(false),
  },
  lgu: {
    id: 'lgu',
    label: 'LGU Monitoring',
    shortLabel: 'LGU',
    description: 'LGU procurement & delivery records',
    columns: PROGRAM_COLUMNS,
    presets: makeProgramPresets(false),
  },
  others: {
    id: 'others',
    label: 'Others Monitoring',
    shortLabel: 'Others',
    description: 'Other funders procurement & delivery records',
    columns: PROGRAM_COLUMNS,
    presets: makeProgramPresets(false),
  },
  coop_income: {
    id: 'coop_income',
    label: 'Farmer / Coop MFP Income',
    shortLabel: 'Farmer Income',
    description: 'Monthly accumulated farmer MFP income, costs, and net income (center-scoped for center users)',
    columns: COOP_INCOME_COLUMNS,
    restrictFromViewer: true,
    presets: [
      { id: 'default', label: 'All Required Columns (+ Region)', columns: defaultColumns(COOP_INCOME_COLUMNS) },
      {
        id: 'profitability',
        label: 'Production & Net Income',
        columns: [
          'month_year', 'farmer_name', 'cooperative_name', 'regions',
          'lactating_cows', 'milk_volume_liters', 'price_per_liter',
          'gross_income', 'total_costs', 'net_income', 'margin_pct',
        ],
      },
      {
        id: 'costs',
        label: 'Cost Breakdown',
        columns: [
          'month_year', 'farmer_name', 'cooperative_name',
          'cost_feeds_forage', 'cost_biologics', 'cost_labor', 'cost_other', 'total_costs',
        ],
      },
    ],
  },
}

export const TABLE_SOURCE_LIST: TableSourceDef[] = [
  TABLE_SOURCES.mfp,
  TABLE_SOURCES.sbfp,
  TABLE_SOURCES.sbfp_dropoffs,
  TABLE_SOURCES.all_programs,
  TABLE_SOURCES.dswd,
  TABLE_SOURCES.lds,
  TABLE_SOURCES.lgu,
  TABLE_SOURCES.others,
  TABLE_SOURCES.coop_income,
]

export function parseTableSource(
  value: string | undefined | null,
  allowCoopIncome: boolean,
): TableSourceId {
  const v = String(value || '').toLowerCase()
  if (v === 'coop_income' && !allowCoopIncome) return 'mfp'
  if (v in TABLE_SOURCES) return v as TableSourceId
  return 'mfp'
}

export function buildDefaultTableConfig(source: TableSourceId): TableViewConfig {
  const def = TABLE_SOURCES[source]
  return {
    columns: def.presets[0]?.columns || defaultColumns(def.columns),
    filters: {},
    search: '',
    sort: null,
    uniqueOnly: false,
    showTotals: true,
  }
}
