import { describe, expect, it } from 'vitest'
import type { Part, WorkOrder } from '@/data/schema'
import {
  filterWorkOrders,
  formatUsd,
  stockDeltasForClose,
  workOrderStatusLabel,
} from '@/lib/work-orders'

const part = (overrides: Partial<Part> = {}): Part => ({
  id: 'p1',
  companyId: 'c1',
  name: 'Rotor Head',
  sku: 'RH-1',
  unitPrice: 12.5,
  stock: 10,
  category: 'heads',
  ...overrides,
})

const order = (overrides: Partial<WorkOrder> = {}): WorkOrder => ({
  id: 'w1',
  companyId: 'c1',
  zoneId: 'z1',
  createdById: 'u1',
  status: 'open',
  parts: [{ partId: 'p1', quantity: 2 }],
  laborHours: 1,
  laborRate: 65,
  notes: 'Heads not popping',
  createdAt: '2026-12-15T12:00:00.000Z',
  ...overrides,
})

describe('workOrderStatusLabel', () => {
  it('labels every status', () => {
    expect(workOrderStatusLabel('open')).toBe('Open')
    expect(workOrderStatusLabel('in_progress')).toBe('In progress')
    expect(workOrderStatusLabel('closed')).toBe('Closed')
  })
})

describe('formatUsd', () => {
  it('formats USD with cents', () => {
    expect(formatUsd(12.5)).toBe('$12.50')
  })
})

describe('stockDeltasForClose', () => {
  it('subtracts line quantities from stock', () => {
    expect(
      stockDeltasForClose(order().parts, new Map([['p1', part()]])),
    ).toEqual([{ partId: 'p1', nextStock: 8 }])
  })

  it('throws when stock would go negative', () => {
    expect(() =>
      stockDeltasForClose(order().parts, new Map([['p1', part({ stock: 1 })]])),
    ).toThrow(/Not enough stock/)
  })
})

describe('filterWorkOrders', () => {
  const names = new Map([['z1', 'A1']])
  it('filters by status and searches notes', () => {
    const items = [
      order(),
      order({ id: 'w2', status: 'closed', notes: 'Done' }),
    ]
    expect(filterWorkOrders(items, { status: 'open' }, names)).toHaveLength(1)
    expect(filterWorkOrders(items, { query: 'done' }, names)[0].id).toBe('w2')
  })

  it('filters by assignee, unassigned, and property', () => {
    const items = [
      order({ assignedToId: 'u1' }),
      order({ id: 'w2', zoneId: 'z2' }),
    ]
    const names = new Map([
      ['z1', 'A1'],
      ['z2', 'B2'],
    ])
    const properties = new Map([
      ['z1', 'prop-a'],
      ['z2', 'prop-b'],
    ])
    expect(filterWorkOrders(items, { assignedToId: 'u1' }, names)).toHaveLength(
      1,
    )
    expect(filterWorkOrders(items, { unassigned: true }, names)[0].id).toBe(
      'w2',
    )
    expect(
      filterWorkOrders(items, { propertyId: 'prop-b' }, names, properties)[0]
        .id,
    ).toBe('w2')
  })
})
