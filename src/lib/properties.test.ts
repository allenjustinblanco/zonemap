import { describe, expect, it } from 'vitest'
import type { Property } from '@/data/schema'
import {
  formatAddress,
  polygonBounds,
  polygonCenter,
  validateBoundary,
} from '@/lib/properties'

const square: Property['boundary'] = {
  type: 'Polygon',
  coordinates: [
    [
      [-98.5, 29.4],
      [-98.49, 29.4],
      [-98.49, 29.41],
      [-98.5, 29.41],
      [-98.5, 29.4],
    ],
  ],
}

const makeProperty = (overrides: Partial<Property> = {}): Property => ({
  id: 'p1',
  companyId: 'c1',
  name: 'Stone Oak Ranch',
  address: '123 Main St',
  city: 'San Antonio',
  state: 'TX',
  zip: '78230',
  center: [-98.495, 29.405],
  boundary: square,
  createdAt: '2026-12-15T12:00:00.000Z',
  ...overrides,
})

describe('formatAddress', () => {
  it('joins street, city, state and zip', () => {
    expect(formatAddress(makeProperty())).toBe(
      '123 Main St, San Antonio, TX 78230',
    )
  })
})

describe('polygonCenter', () => {
  it('lands inside the test square', () => {
    const [lng, lat] = polygonCenter(square)
    expect(lng).toBeGreaterThan(-98.5)
    expect(lng).toBeLessThan(-98.49)
    expect(lat).toBeGreaterThan(29.4)
    expect(lat).toBeLessThan(29.41)
  })
})

describe('polygonBounds', () => {
  it('returns null for an empty ring', () => {
    expect(polygonBounds({ type: 'Polygon', coordinates: [[]] })).toBeNull()
  })

  it('covers the outer ring in Leaflet [[minLat,minLng],[maxLat,maxLng]] order', () => {
    expect(polygonBounds(square)).toEqual([
      [29.4, -98.5],
      [29.41, -98.49],
    ])
  })
})

describe('validateBoundary', () => {
  it('accepts the test square', () => {
    expect(validateBoundary(square)).toEqual({ ok: true })
  })

  it('rejects a ring that is not closed with 3 unique vertices', () => {
    const result = validateBoundary({
      type: 'Polygon',
      coordinates: [
        [
          [-98.5, 29.4],
          [-98.49, 29.4],
          [-98.5, 29.4],
        ],
      ],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(/3 vertices/i)
  })

  it('rejects a degenerate sliver', () => {
    const result = validateBoundary({
      type: 'Polygon',
      coordinates: [
        [
          [-98.5, 29.4],
          [-98.5000001, 29.4],
          [-98.5000001, 29.4000001],
          [-98.5, 29.4],
        ],
      ],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(/small/i)
  })
})
