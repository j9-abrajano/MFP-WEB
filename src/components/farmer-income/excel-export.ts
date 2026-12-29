import {
  coopSummaryFromFarmersToMatrix,
  farmerMonthlyToExcelData,
  weeklyFarmerEntriesToMatrix,
  type CoopAggregatedRow,
  type ExcelCellSpec,
  type FarmerIncomeEntry,
  type FarmerMonthlyRecord,
  type FarmerProfile,
} from '@/lib/farmer-income'
import type { CoopOption } from '@/lib/coop-income'

type StyledCell = {
  v?: string | number
  t?: string
  f?: string
  z?: string
  s?: Record<string, unknown>
}

type StyledSheet = {
  '!ref'?: string
  '!cols'?: Array<{ wch: number }>
  [addr: string]: unknown
}

type XlsxStyleLib = {
  utils: {
    aoa_to_sheet: (data: Array<Array<string | number>>) => StyledSheet
    decode_range: (ref: string) => { s: { r: number; c: number }; e: { r: number; c: number } }
    encode_cell: (cell: { r: number; c: number }) => string
    book_new: () => unknown
    book_append_sheet: (wb: unknown, ws: StyledSheet, name: string) => void
  }
  writeFile: (wb: unknown, filename: string) => void
}

function applyCellStyle(cell: StyledCell, isHeader: boolean, isEvenRow: boolean, isTotal: boolean, colHeader: string) {
  const isNumber = typeof cell.v === 'number' || typeof cell.f === 'string'
  const isIntCol = colHeader.includes('lactating cows') || colHeader.includes('Farmers') || colHeader === 'ISO Week'
  cell.s = {
    font: {
      name: 'Calibri',
      sz: 10,
      bold: isHeader || isTotal,
      color: { rgb: isHeader ? 'FFFFFF' : isTotal ? 'FBBF24' : '0F172A' },
    },
    fill: {
      fgColor: {
        rgb: isHeader ? '0A1628' : isTotal ? '0F2040' : isEvenRow ? 'F8FAFC' : 'FFFFFF',
      },
    },
    alignment: {
      horizontal: isNumber ? 'right' : 'left',
      vertical: 'center',
      wrapText: isHeader,
    },
    border: {
      top: { style: isTotal ? 'medium' : 'thin', color: { rgb: isTotal ? 'F5A623' : 'CBD5E1' } },
      bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
      left: { style: 'thin', color: { rgb: 'E2E8F0' } },
      right: { style: 'thin', color: { rgb: 'E2E8F0' } },
    },
  }
  if (!isHeader && isNumber) {
    cell.z = isIntCol ? '#,##0' : '#,##0.00'
  }
}

function buildFormulaSheet(XLSX: XlsxStyleLib, rows: ExcelCellSpec[][]): StyledSheet {
  const valuesMatrix = rows.map(r => r.map(c => c.v))
  const ws = XLSX.utils.aoa_to_sheet(valuesMatrix)
  const headers = (rows[0] || []).map(c => String(c.v))

  for (let R = 0; R < rows.length; R++) {
    for (let C = 0; C < rows[R].length; C++) {
      const addr = XLSX.utils.encode_cell({ r: R, c: C })
      const spec = rows[R][C]
      const cell = (ws[addr] || { v: spec.v }) as StyledCell
      if (spec.f) {
        cell.f = spec.f
        cell.t = 'n'
      }
      applyCellStyle(cell, R === 0, R % 2 === 0, false, headers[C] || '')
      ws[addr] = cell
    }
  }

  // Add GRAND TOTAL row with live SUM formulas for numeric columns
  if (rows.length > 1) {
    const dataEnd = rows.length // 1-indexed last data row
    const totalRowIdx = rows.length // 0-indexed new row
    const totalExcelRow = totalRowIdx + 1
    const sumCols = new Map<number, string>([
      [3, `SUM(D2:D${dataEnd})`],
      [4, `SUM(E2:E${dataEnd})`],
      [6, `SUM(G2:G${dataEnd})`],
      [7, `SUM(H2:H${dataEnd})`],
      [8, `SUM(I2:I${dataEnd})`],
      [9, `SUM(J2:J${dataEnd})`],
      [10, `SUM(K2:K${dataEnd})`],
      [11, `SUM(L2:L${dataEnd})`],
      [12, `SUM(M2:M${dataEnd})`],
    ])
    for (let C = 0; C < headers.length; C++) {
      const addr = XLSX.utils.encode_cell({ r: totalRowIdx, c: C })
      let cell: StyledCell
      if (C === 0) {
        cell = { v: 'GRAND TOTAL', t: 's' }
      } else if (C === 5) {
        cell = { f: `IF(E${totalExcelRow}>0,G${totalExcelRow}/E${totalExcelRow},0)`, t: 'n' }
      } else if (sumCols.has(C)) {
        cell = { f: sumCols.get(C)!, t: 'n' }
      } else {
        cell = { v: '', t: 's' }
      }
      applyCellStyle(cell, false, false, true, headers[C] || '')
      ws[addr] = cell
    }
    ws['!ref'] = `A1:${XLSX.utils.encode_cell({ r: totalRowIdx, c: headers.length - 1 })}`
  }

  ws['!cols'] = headers.map((h, colIdx) => {
    let maxLen = h.length
    for (let r = 1; r < rows.length; r++) {
      const len = String(rows[r]?.[colIdx]?.v ?? '').length
      if (len > maxLen) maxLen = len
    }
    return { wch: Math.min(36, Math.max(13, maxLen + 3)) }
  })
  return ws
}

function buildMatrixSheet(XLSX: XlsxStyleLib, matrix: Array<Array<string | number>>): StyledSheet {
  const ws = XLSX.utils.aoa_to_sheet(matrix)
  const headers = (matrix[0] || []).map(h => String(h))
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1')
  for (let R = range.s.r; R <= range.e.r; R++) {
    for (let C = range.s.c; C <= range.e.c; C++) {
      const addr = XLSX.utils.encode_cell({ r: R, c: C })
      const cell = ws[addr] as StyledCell | undefined
      if (!cell) continue
      applyCellStyle(cell, R === 0, R % 2 === 0, false, headers[C] || '')
    }
  }
  ws['!cols'] = headers.map((h, colIdx) => {
    let maxLen = h.length
    for (let r = 1; r < matrix.length; r++) {
      const len = String(matrix[r]?.[colIdx] ?? '').length
      if (len > maxLen) maxLen = len
    }
    return { wch: Math.min(36, Math.max(12, maxLen + 3)) }
  })
  return ws
}

export async function exportFarmerIncomeWorkbook(options: {
  filename: string
  monthlyRecords: FarmerMonthlyRecord[]
  weeklyEntries: FarmerIncomeEntry[]
  farmers: FarmerProfile[]
  cooperatives: CoopOption[]
  coopSummary?: CoopAggregatedRow[]
}) {
  const mod = await import('xlsx-js-style')
  const XLSX = (mod.default || mod) as unknown as XlsxStyleLib
  const wb = XLSX.utils.book_new()

  const monthlySheet = buildFormulaSheet(XLSX, farmerMonthlyToExcelData(options.monthlyRecords))
  XLSX.utils.book_append_sheet(wb, monthlySheet, 'Farmers Monthly Income')

  if (options.coopSummary && options.coopSummary.length > 0) {
    const coopSheet = buildMatrixSheet(XLSX, coopSummaryFromFarmersToMatrix(options.coopSummary))
    XLSX.utils.book_append_sheet(wb, coopSheet, 'Cooperative Summary')
  }

  const farmersById = new Map(options.farmers.map(f => [f.id, f]))
  const coopsById = new Map(options.cooperatives.map(c => [c.id, c]))
  const weeklySheet = buildMatrixSheet(
    XLSX,
    weeklyFarmerEntriesToMatrix(options.weeklyEntries, farmersById, coopsById),
  )
  XLSX.utils.book_append_sheet(wb, weeklySheet, 'Weekly Entries')

  XLSX.writeFile(wb, options.filename)
}
