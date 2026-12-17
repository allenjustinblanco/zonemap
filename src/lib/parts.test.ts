import { describe, expect, it } from 'vitest'
import type { Part } from '@/data/schema'
import { filterParts } from '@/lib/parts'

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

describe('filterParts', () => {
  const items = [
    part(),
    part({ id: 'p2', name: 'Valve', sku: 'V-9', category: 'valves', stock: 3 }),
    part({ id: 'p3', name: 'Spray', sku: 'S-0', category: 'sprays', stock: 0 }),
  ]

  it('filters by category, low stock, and out of stock', () => {
    expect(filterParts(items, { category: 'valves' })).toHaveLength(1)
    expect(filterParts(items, { stock: 'low' })[0].id).toBe('p2')
    expect(filterParts(items, { stock: 'out' })[0].id).toBe('p3')
  })

  it('searches name, sku, and category', () => {
    expect(filterParts(items, { query: 'rh-1' })[0].id).toBe('p1')
    expect(filterParts(items, { query: 'spray' })[0].id).toBe('p3')
  })
})
