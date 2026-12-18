import { describe, expect, it } from 'vitest'
import type { Polygon, Zone } from '@/data/schema'
import {
  clipZoneToAvailable,
  featureToPolygon,
  fillRemainingBoundary,
  filterZones,
  formatDate,
  latLngsToPolygon,
  nextZoneName,
  polygonRingsToLatLngs,
  polygonToLatLngs,
  statusLabel,
  validateZone,
  zoneAreaSqft,
  zonePathClass,
  zonePathStyle,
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
    expect(zonePathStyle('broken', false).fillColor).toBe('var(--zone-broken)')
    expect(zonePathStyle('ok', true).color).toBe('var(--zone-selected)')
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
    expect(filterZones(zones, { status: 'ok' }).map((z) => z.id)).toEqual([
      'z1',
      'z3',
    ])
    expect(filterZones(zones, { status: 'broken' }).map((z) => z.id)).toEqual([
      'z2',
    ])
  })

  it('filters by property', () => {
    expect(filterZones(zones, { propertyId: 'p2' }).map((z) => z.id)).toEqual([
      'z2',
      'z3',
    ])
  })

  it('searches names case-insensitively', () => {
    expect(filterZones(zones, { query: 'a1' }).map((z) => z.id)).toEqual(['z1'])
    expect(filterZones(zones, { query: 'ZONE' }).map((z) => z.id)).toEqual([
      'z4',
    ])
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

describe('latLngsToPolygon', () => {
  it('converts Leaflet [lat,lng] back to GeoJSON [lng,lat] and closes the ring', () => {
    const polygon = latLngsToPolygon([
      [29.4, -98.5],
      [29.4, -98.49],
      [29.41, -98.49],
      [29.41, -98.5],
    ])
    expect(polygon.type).toBe('Polygon')
    expect(polygon.coordinates[0][0]).toEqual([-98.5, 29.4])
    expect(polygon.coordinates[0][0]).toEqual(polygon.coordinates[0].at(-1))
  })

  it('accepts {lat,lng} points and leaves an already-closed ring alone', () => {
    const polygon = latLngsToPolygon([
      { lat: 29.4, lng: -98.5 },
      { lat: 29.41, lng: -98.5 },
      { lat: 29.4, lng: -98.5 },
    ])
    expect(polygon.coordinates[0]).toHaveLength(3)
  })
})

describe('featureToPolygon', () => {
  it('returns the Polygon geometry and rejects other types', () => {
    expect(
      featureToPolygon({
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [0, 0],
              [1, 0],
              [0, 1],
              [0, 0],
            ],
          ],
        },
      }),
    ).toEqual({
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [0, 1],
          [0, 0],
        ],
      ],
    })
    expect(
      featureToPolygon({
        geometry: { type: 'Point', coordinates: [0, 0] as never },
      }),
    ).toBeNull()
    expect(featureToPolygon({})).toBeNull()
  })
})

describe('nextZoneName', () => {
  it('starts at Zone 1 and skips names already used on the property', () => {
    expect(nextZoneName([])).toBe('Zone 1')
    expect(
      nextZoneName([
        makeZone({ name: 'Zone 1' }),
        makeZone({ name: 'Zone 2' }),
      ]),
    ).toBe('Zone 3')
    expect(nextZoneName([makeZone({ name: 'Zone 2' })])).toBe('Zone 1')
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

describe('validateZone', () => {
  const makePolygon = (ring: [number, number][]): Polygon => ({
    type: 'Polygon',
    coordinates: [ring],
  })

  /** Boundary comfortably containing the default makeZone polygon. */
  const BOUNDARY = makePolygon([
    [-98.51, 29.39],
    [-98.48, 29.39],
    [-98.48, 29.42],
    [-98.51, 29.42],
    [-98.51, 29.39],
  ])

  const defaultRing: [number, number][] = [
    [-98.5, 29.4],
    [-98.49, 29.4],
    [-98.49, 29.41],
    [-98.5, 29.41],
    [-98.5, 29.4],
  ]

  it('accepts a candidate fully inside the boundary with no existing zones', () => {
    expect(validateZone(makePolygon(defaultRing), BOUNDARY, [])).toEqual({
      ok: true,
    })
  })

  it('accepts a candidate that only barely crosses the boundary', () => {
    const barelyOut: [number, number][] = [
      [-98.509, 29.391],
      [-98.481, 29.391],
      [-98.481, 29.419],
      [-98.509, 29.419],
      [-98.509, 29.391],
    ]
    expect(validateZone(makePolygon(barelyOut), BOUNDARY, [])).toEqual({
      ok: true,
    })
  })

  it('rejects a candidate that pokes outside the boundary', () => {
    const outsideRing: [number, number][] = [
      [-98.485, 29.4],
      [-98.47, 29.4],
      [-98.47, 29.41],
      [-98.485, 29.41],
      [-98.485, 29.4],
    ]
    const result = validateZone(makePolygon(outsideRing), BOUNDARY, [])
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(/boundary/i)
  })

  it('rejects a candidate overlapping another zone of the same company', () => {
    const existing = makeZone({ id: 'z1', name: 'Front Yard' })
    const result = validateZone(makePolygon(defaultRing), BOUNDARY, [existing])
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('Front Yard')
  })

  it('allows a candidate that only shares an edge with an existing zone', () => {
    const existing = makeZone({ id: 'z1', name: 'A1' })
    const edgeSharingRing: [number, number][] = [
      [-98.49, 29.4],
      [-98.48, 29.4],
      [-98.48, 29.41],
      [-98.49, 29.41],
      [-98.49, 29.4],
    ]
    expect(
      validateZone(makePolygon(edgeSharingRing), BOUNDARY, [existing]),
    ).toEqual({
      ok: true,
    })
  })

  it('excludes the zone being edited from the overlap check', () => {
    const editing = makeZone({ id: 'z-edit', name: 'Editing' })
    // The candidate IS the editing zone's own geometry — only legal when the
    // overlap check skips it.
    const result = validateZone(
      makePolygon(defaultRing),
      BOUNDARY,
      [editing],
      'z-edit',
    )
    expect(result).toEqual({ ok: true })
  })

  it('still checks zones after the skipped one', () => {
    const editing = makeZone({
      id: 'z-edit',
      name: 'Editing',
      propertyId: 'p1',
    })
    const other = makeZone({ id: 'z-other', name: 'Other', propertyId: 'p2' })
    const result = validateZone(
      makePolygon(defaultRing),
      BOUNDARY,
      [editing, other],
      'z-edit',
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('Other')
  })
})

describe('zoneAreaSqft', () => {
  it('computes a plausible geodesic area for the test polygon', () => {
    // 0.01° × 0.01° around lat 29.4 ≈ 1.08 km² ≈ 1.16e7 sq ft.
    const area = zoneAreaSqft(makeZone().polygon)
    expect(area).toBeGreaterThan(1e7)
    expect(area).toBeLessThan(1.3e7)
  })

  it('rounds to 2 decimals like the seed data', () => {
    const area = zoneAreaSqft(makeZone().polygon)
    expect(Math.round(area * 100)).toBe(area * 100)
  })
})

describe('fillRemainingBoundary', () => {
  const rect = (
    west: number,
    south: number,
    east: number,
    north: number,
  ): Polygon => ({
    type: 'Polygon',
    coordinates: [
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ],
  })

  const boundary = rect(-98.5, 29.4, -98.48, 29.41)

  it('fills the entire boundary when no other zones exist', () => {
    const result = fillRemainingBoundary(boundary, [])
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(zoneAreaSqft(result.polygon)).toBeCloseTo(zoneAreaSqft(boundary), 0)
    expect(validateZone(result.polygon, boundary, [])).toEqual({ ok: true })
  })

  it('subtracts sibling zones and excludes editingZoneId', () => {
    const sibling = makeZone({
      id: 'sibling',
      name: 'West',
      polygon: rect(-98.5, 29.4, -98.49, 29.41),
    })
    const editing = makeZone({
      id: 'editing',
      name: 'East',
      polygon: rect(-98.49, 29.4, -98.485, 29.41),
    })
    const result = fillRemainingBoundary(
      boundary,
      [sibling, editing],
      'editing',
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const expected = rect(-98.49, 29.4, -98.48, 29.41)
    expect(zoneAreaSqft(result.polygon)).toBeCloseTo(zoneAreaSqft(expected), 0)
    expect(
      validateZone(result.polygon, boundary, [sibling, editing], 'editing'),
    ).toEqual({ ok: true })
  })

  it('returns an error when the boundary is fully covered by siblings', () => {
    const full = makeZone({ id: 'full', name: 'Full', polygon: boundary })
    const result = fillRemainingBoundary(boundary, [full], 'editing')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(/no open space/i)
  })

  it('picks the piece overlapping the editing zone when siblings split remaining space', () => {
    // Divider spans full height from -98.496 to -98.494, leaving a smaller
    // west pocket (0.004 wide) and a larger east pocket (0.014 wide).
    const divider = makeZone({
      id: 'divider',
      name: 'Divider',
      polygon: rect(-98.496, 29.4, -98.494, 29.41),
    })
    const editingWest = makeZone({
      id: 'editing-west',
      name: 'Small West',
      polygon: rect(-98.499, 29.402, -98.497, 29.408),
    })
    const result = fillRemainingBoundary(
      boundary,
      [divider, editingWest],
      'editing-west',
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const westPocket = rect(-98.5, 29.4, -98.496, 29.41)
    expect(zoneAreaSqft(result.polygon)).toBeCloseTo(
      zoneAreaSqft(westPocket),
      0,
    )
    expect(
      validateZone(
        result.polygon,
        boundary,
        [divider, editingWest],
        'editing-west',
      ),
    ).toEqual({ ok: true })
  })
})

describe('clipZoneToAvailable', () => {
  const rect = (
    west: number,
    south: number,
    east: number,
    north: number,
  ): Polygon => ({
    type: 'Polygon',
    coordinates: [
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ],
  })

  const boundary = rect(-98.5, 29.4, -98.48, 29.41)

  it('trims a polygon poking outside the boundary', () => {
    const pokingOut = rect(-98.49, 29.4, -98.47, 29.41)
    const result = clipZoneToAvailable(pokingOut, boundary, [])
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const expected = rect(-98.49, 29.4, -98.48, 29.41)
    expect(zoneAreaSqft(result.polygon)).toBeCloseTo(zoneAreaSqft(expected), 0)
    expect(validateZone(result.polygon, boundary, [])).toEqual({ ok: true })
  })

  it('trims a polygon overlapping a sibling zone while keeping non-overlapping area', () => {
    const sibling = makeZone({
      id: 'sibling',
      name: 'West',
      polygon: rect(-98.5, 29.4, -98.49, 29.41),
    })
    const overlapping = rect(-98.495, 29.4, -98.485, 29.41)
    const result = clipZoneToAvailable(overlapping, boundary, [sibling])
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const expected = rect(-98.49, 29.4, -98.485, 29.41)
    expect(zoneAreaSqft(result.polygon)).toBeCloseTo(zoneAreaSqft(expected), 0)
    expect(validateZone(result.polygon, boundary, [sibling])).toEqual({
      ok: true,
    })
  })

  it('leaves a valid non-overlapping polygon intact', () => {
    const valid = rect(-98.49, 29.402, -98.482, 29.408)
    const sibling = makeZone({
      id: 'sibling',
      name: 'West',
      polygon: rect(-98.5, 29.4, -98.49, 29.41),
    })
    const result = clipZoneToAvailable(valid, boundary, [sibling])
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(zoneAreaSqft(result.polygon)).toBeCloseTo(zoneAreaSqft(valid), 0)
  })

  it('returns an error when completely covered by a sibling', () => {
    const sibling = makeZone({
      id: 'sibling',
      name: 'Cover',
      polygon: rect(-98.5, 29.4, -98.48, 29.41),
    })
    const covered = rect(-98.495, 29.402, -98.485, 29.408)
    const result = clipZoneToAvailable(covered, boundary, [sibling])
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(/no space left/i)
  })

  it('returns an error when completely outside the boundary', () => {
    const outside = rect(-98.47, 29.4, -98.46, 29.41)
    const result = clipZoneToAvailable(outside, boundary, [])
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(/no space left/i)
  })

  it('preserves cutout holes through polygonRingsToLatLngs so validateZone passes', () => {
    const island = makeZone({
      id: 'island',
      name: 'Island',
      polygon: rect(-98.498, 29.402, -98.492, 29.408),
    })
    const result = clipZoneToAvailable(boundary, boundary, [island])
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.polygon.coordinates.length).toBeGreaterThan(1)
    const roundTripped: Polygon = {
      type: 'Polygon',
      coordinates: polygonRingsToLatLngs(result.polygon).map((ring) =>
        ring.map(([lat, lng]) => [lng, lat]),
      ),
    }
    expect(validateZone(roundTripped, boundary, [island])).toEqual({ ok: true })
  })
})
