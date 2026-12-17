import type { Part, WorkOrder, WorkOrderStatus } from '@/data/schema'

export function workOrderStatusLabel(status: WorkOrderStatus): string {
  switch (status) {
    case 'open':
      return 'Open'
    case 'in_progress':
      return 'In progress'
    case 'closed':
      return 'Closed'
  }
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount)
}

/**
 * Stock deltas to apply when a work order closes (negative) or is reopened
 * (positive). Throws when closing would drive any part below zero.
 */
export function stockDeltasForClose(
  lines: WorkOrder['parts'],
  partsById: ReadonlyMap<string, Part>,
): { partId: string; nextStock: number }[] {
  const deltas: { partId: string; nextStock: number }[] = []
  for (const line of lines) {
    const part = partsById.get(line.partId)
    if (part === undefined) {
      throw new Error(`Unknown part ${line.partId}`)
    }
    const nextStock = part.stock - line.quantity
    if (nextStock < 0) {
      throw new Error(
        `Not enough stock for ${part.name} (have ${part.stock}, need ${line.quantity}).`,
      )
    }
    deltas.push({ partId: part.id, nextStock })
  }
  return deltas
}

export type WorkOrderFilters = {
  status?: WorkOrderStatus
  assignedToId?: string
  unassigned?: boolean
  propertyId?: string
  query?: string
}

export function filterWorkOrders(
  orders: WorkOrder[],
  filters: WorkOrderFilters,
  zoneNameById: ReadonlyMap<string, string>,
  zonePropertyById?: ReadonlyMap<string, string>,
): WorkOrder[] {
  const query = filters.query?.trim().toLowerCase()
  return orders.filter((order) => {
    if (filters.status !== undefined && order.status !== filters.status)
      return false
    if (filters.unassigned === true && order.assignedToId !== undefined) {
      return false
    }
    if (
      filters.assignedToId !== undefined &&
      order.assignedToId !== filters.assignedToId
    ) {
      return false
    }
    if (
      filters.propertyId !== undefined &&
      zonePropertyById?.get(order.zoneId) !== filters.propertyId
    ) {
      return false
    }
    if (query !== undefined && query !== '') {
      const zoneName = zoneNameById.get(order.zoneId) ?? ''
      if (!`${zoneName} ${order.notes}`.toLowerCase().includes(query))
        return false
    }
    return true
  })
}
