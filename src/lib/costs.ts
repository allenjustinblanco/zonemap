import type { Part, WorkOrder } from '@/data/schema'

/**
 * Work order total in USD: Σ(part line qty × catalog unitPrice) + laborHours × laborRate.
 * The rate lives on the work order (rates change over time); part prices come
 * from the catalog map. Throws on an unknown partId so bad data fails loudly.
 */
export function computeWorkOrderTotal(
  workOrder: WorkOrder,
  partsById: ReadonlyMap<string, Part>,
): number {
  let partsCost = 0
  for (const line of workOrder.parts) {
    const part = partsById.get(line.partId)
    if (part == null) {
      throw new Error(`computeWorkOrderTotal: unknown partId "${line.partId}"`)
    }
    partsCost += line.quantity * part.unitPrice
  }
  const laborCost = workOrder.laborHours * workOrder.laborRate
  return Math.round((partsCost + laborCost) * 100) / 100
}
