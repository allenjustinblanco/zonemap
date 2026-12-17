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
