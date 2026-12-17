import type {
  Inspection,
  Part,
  WorkOrder,
  Zone,
  ZoneStatus,
} from '@/data/schema'

export function zoneStatusCounts(zones: Zone[]): Record<ZoneStatus, number> {
  const counts: Record<ZoneStatus, number> = {
    ok: 0,
    attention: 0,
    broken: 0,
    off: 0,
  }
  for (const zone of zones) counts[zone.status] += 1
  return counts
}

export function inspectionStatusCounts(inspections: Inspection[]) {
  const counts = { pass: 0, partial: 0, fail: 0 }
  for (const inspection of inspections) counts[inspection.status] += 1
  return counts
}

export function workOrderStatusCounts(orders: WorkOrder[]) {
  const counts = { open: 0, in_progress: 0, closed: 0 }
  for (const order of orders) counts[order.status] += 1
  return counts
}

export function lowStockParts(parts: Part[], threshold = 5): Part[] {
  return parts
    .filter((part) => part.stock <= threshold)
    .sort((a, b) => a.stock - b.stock)
}

export function formatInTimeZone(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
}

export type ReportScope = {
  propertyId?: string
  from?: string
  to?: string
}

export function inDateRange(iso: string, from?: string, to?: string): boolean {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return false
  if (from !== undefined && from !== '') {
    const start = Date.parse(`${from}T00:00:00`)
    if (t < start) return false
  }
  if (to !== undefined && to !== '') {
    const end = Date.parse(`${to}T23:59:59.999`)
    if (t > end) return false
  }
  return true
}

export function zonesForReport(zones: Zone[], propertyId?: string): Zone[] {
  if (propertyId === undefined) return zones
  return zones.filter((zone) => zone.propertyId === propertyId)
}

export function datedForReport<T extends { zoneId: string }>(
  items: T[],
  dateOf: (item: T) => string,
  scope: ReportScope,
  zonePropertyById: ReadonlyMap<string, string>,
): T[] {
  return items.filter((item) => {
    if (
      scope.propertyId !== undefined &&
      zonePropertyById.get(item.zoneId) !== scope.propertyId
    ) {
      return false
    }
    return inDateRange(dateOf(item), scope.from, scope.to)
  })
}
