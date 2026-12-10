/**
 * Pure helpers for SBFP spoiled milk pack tracking and spoilage percentage formatting.
 */

export function sanitizeSpoilagePacks(value: unknown): number {
  if (value == null || value === '') return 0
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.max(0, Math.round(n))
}

export function spoilagePercentage(
  spoilagePacks: unknown,
  packsToDeliver: unknown,
): number | null {
  const spoiled = sanitizeSpoilagePacks(spoilagePacks)
  const target = Number(packsToDeliver) || 0
  if (spoiled <= 0 || target <= 0) return null
  return (spoiled / target) * 100
}

export function formatSpoilagePercentage(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct) || pct <= 0) return '—'
  return `${pct.toFixed(2)}%`
}
