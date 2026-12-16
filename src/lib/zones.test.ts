import { describe, expect, it } from 'vitest'
import type { Zone } from '@/data/schema'
import {
  filterZones,
  formatDate,
  polygonToLatLngs,
  statusLabel,
  zonePathClass,
  zonesBounds,
} from '@/lib/zones'

const STATUS_LIST = ['ok', 'attention', 'broken', 'off'] as const

const makeZone = (overrides: Partial<Zone> = {}): Zone => ({
  id: 'zone-1',
  companyId: 'c1',
  propertyId: 'prop-1',
  name: 'A1',
  status: 'ok',
  areaSqFt: 1000,
  createdAt: '2026-12-15T12:00:00.000Z',
  polygon: {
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
  },
  ...overrides,
})

describe('statusLabel', () => {
  it('maps every status to a human label', () => {
    expect(statusLabel('ok')).toBe('OK')
    expect(statusLabel('attention')).toBe('Attention')
    expect(statusLabel('broken')).toBe('Broken')
    expect(statusLabel('off')).toBe('Off')
  })
})

describe('zonePathClass', () => {
  it('maps statuses to path classes and layers selection', () => {
    expect(zonePathClass('ok', false)).toBe('zone-path-ok')
    expect(zonePathClass('attention', false)).toBe('zone-path-attention')
    expect(zonePathClass('broken', false)).toBe('zone-path-broken')
    expect(zonePathClass('off', false)).toBe('zone-path-off')
    expect(zonePathClass('ok', true)).toBe('zone-path-ok zone-path-selected')
    for (const status of STATUS_LIST) {
      expect(zonePathClass(status, true)).toContain('zone-path-selected')
    }
  })
})

describe('filterZones', () => {
  const zones = [
    makeZone({ id: 'z1', name: 'A1', status: 'ok', propertyId: 'p1' }),
    makeZone({ id: 'z2', name: 'B3', status: 'broken', propertyId: 'p2' }),
    makeZone({ id: 'z3', name: 'A2', status: 'ok', propertyId: 'p2' }),
    makeZone({ id: 'z4', name: 'zone-4', status: 'off', propertyId: 'p1' }),
  ]

  it('returns everything for an empty filter', () => {
    expect(filterZones(zones, {})).toHaveLength(4)
  })

  it('filters by status', () => {
    expect(filterZones(zones, { status: 'ok' }).map((z) => z.id)).toEqual(['z1', 'z3'])
    expect(filterZones(zones, { status: 'broken' }).map((z) => z.id)).toEqual(['z2'])
  })

  it('filters by property', () => {
    expect(filterZones(zones, { propertyId: 'p2' }).map((z) => z.id)).toEqual(['z2', 'z3'])
  })

  it('searches names case-insensitively', () => {
    expect(filterZones(zones, { query: 'a1' }).map((z) => z.id)).toEqual(['z1'])
    expect(filterZones(zones, { query: 'ZONE' }).map((z) => z.id)).toEqual(['z4'])
  })

  it('combines filters', () => {
    const result = filterZones(zones, { status: 'ok', propertyId: 'p2' })
    expect(result.map((z) => z.id)).toEqual(['z3'])
  })
})

describe('polygonToLatLngs', () => {
  it('converts outer ring [lng,lat] to Leaflet [lat,lng]', () => {
    const zone = makeZone()
    const latlngs = polygonToLatLngs(zone)
    expect(latlngs.length).toBe(5)
    expect(latlngs[0]).toEqual([29.4, -98.5])
    expect(latlngs[2]).toEqual([29.41, -98.49])
  })
})

describe('zonesBounds', () => {
  it('returns null for empty input', () => {
    expect(zonesBounds([])).toBeNull()
  })

  it('computes min/max corner for multiple zones', () => {
    const a = makeZone({
      polygon: {
        type: 'Polygon',
        coordinates: [
          [
            [-99, 29],
            [-98, 29],
            [-98, 30],
            [-99, 30],
            [-99, 29],
          ],
        ],
      },
    })
    const b = makeZone({
      polygon: {
        type: 'Polygon',
        coordinates: [
          [
            [-97, 31],
            [-96, 31],
            [-96, 32],
            [-97, 32],
            [-97, 31],
          ],
        ],
      },
    })
    expect(zonesBounds([a, b])).toEqual([
      [29, -99],
      [32, -96],
    ])
  })
})

describe('formatDate', () => {
  it('renders ISO timestamps as a locale date', () => {
    expect(formatDate('2026-12-15T12:00:00.000Z')).toMatch(/2026/)
  })
})