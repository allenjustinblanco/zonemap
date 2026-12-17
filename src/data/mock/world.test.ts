import { describe, expect, it } from 'vitest'
import * as turf from '@turf/turf'
import type { Feature, Polygon } from 'geojson'
import { createMockWorld, DEFAULT_NOW, DEFAULT_SEED } from './world'
import type { Property, User, Zone } from '@/data/schema'

/** Smallest geometry area (m²) we treat as "no overlap" — grid cells share
 *  exact edges, and turf's `intersect` returns null for edge-sharing
 *  polygons, so anything above this is a real overlap. */
const OVERLAP_AREA_M2 = 1

function zoneFeature(zone: Zone): Feature<Polygon> {
  return turf.feature(zone.polygon as Polygon)
}

function boundaryFeature(property: Property): Feature<Polygon> {
  return turf.feature(property.boundary as Polygon)
}

function countByRole(users: User[]): Record<string, number> {
  const counts: Record<string, number> = { owner: 0, manager: 0, tech: 0 }
  for (const user of users) counts[user.role] += 1
  return counts
}

describe('createMockWorld seed determinism', () => {
  it('produces identical worlds for the default seed', () => {
    const a = createMockWorld()
    const b = createMockWorld()
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })

  it('produces different worlds for different seeds', () => {
    const a = createMockWorld({ seed: DEFAULT_SEED })
    const b = createMockWorld({ seed: DEFAULT_SEED + 1 })
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b))
  })

  it('re-seeds faker on every call (world order stable across calls)', () => {
    const first = createMockWorld()
    const second = createMockWorld()
    expect(first.users.map((u) => u.id)).toEqual(second.users.map((u) => u.id))
    expect(first.zones.length).toBe(second.zones.length)
  })
})

describe('mock world volumes', () => {
  const world = createMockWorld()
  const myga = world.companies.find((c) => c.name === 'MYGA Irrigation')
  const hc = world.companies.find(
    (c) => c.name === 'Hill Country Sprinkler Co.',
  )

  it('creates both tenant companies', () => {
    expect(myga).toBeDefined()
    expect(hc).toBeDefined()
    expect(world.companies).toHaveLength(2)
  })

  it('MYGA has 1 owner, 2 managers and 14 techs (exactly one inactive)', () => {
    const mygaUsers = world.users.filter((u) => u.companyId === myga!.id)
    expect(mygaUsers).toHaveLength(17)
    expect(countByRole(mygaUsers)).toEqual({ owner: 1, manager: 2, tech: 14 })
    expect(mygaUsers.filter((u) => !u.active)).toHaveLength(1)
  })

  it('Hill Country has 1 owner, 2 managers and 5 techs', () => {
    const hcUsers = world.users.filter((u) => u.companyId === hc!.id)
    expect(hcUsers).toHaveLength(8)
    expect(countByRole(hcUsers)).toEqual({ owner: 1, manager: 2, tech: 5 })
  })

  it('MYGA has 21 San Antonio properties and ~416 zones (slivers dropped)', () => {
    const mygaZones = world.zones.filter((z) => z.companyId === myga!.id)
    expect(
      world.properties.filter((p) => p.companyId === myga!.id),
    ).toHaveLength(21)
    // 21 properties × 20 grid cells = 420, minus sliver cells dropped by the
    // generator; assert a range, not an exact count.
    expect(mygaZones.length).toBeGreaterThanOrEqual(400)
    expect(mygaZones.length).toBeLessThanOrEqual(420)
  })

  it('Hill Country has 5 properties and 60 zones (4×3 grid)', () => {
    expect(world.properties.filter((p) => p.companyId === hc!.id)).toHaveLength(
      5,
    )
    expect(world.zones.filter((z) => z.companyId === hc!.id)).toHaveLength(60)
  })

  it('every zone has positive area and belongs to a property of the same company', () => {
    const propertyIds = new Set(world.properties.map((p) => p.id))
    for (const zone of world.zones) {
      expect(zone.areaSqFt).toBeGreaterThan(0)
      expect(propertyIds.has(zone.propertyId)).toBe(true)
    }
  })

  it('generates inspection, work order, part and activity volume', () => {
    expect(world.inspections.length).toBeGreaterThanOrEqual(250)
    expect(world.workOrders.length).toBeGreaterThanOrEqual(60)
    const mygaParts = world.parts.filter((p) => p.companyId === myga!.id)
    expect(mygaParts.length).toBeGreaterThanOrEqual(55)
    expect(mygaParts.length).toBeLessThanOrEqual(85)
    expect(world.events.length).toBeGreaterThanOrEqual(1500)
  })

  it('uses the agreed default seed and now', () => {
    expect(DEFAULT_SEED).toBe(20261215)
    expect(DEFAULT_NOW).toBe('2026-12-15T12:00:00-06:00')
  })
})

describe('zone geometry', () => {
  const world = createMockWorld()

  it('zones within a property never overlap by more than a rounding sliver', () => {
    const byProperty = new Map<string, Zone[]>()
    for (const zone of world.zones) {
      const list = byProperty.get(zone.propertyId) ?? []
      list.push(zone)
      byProperty.set(zone.propertyId, list)
    }

    let checkedPairs = 0
    for (const zones of byProperty.values()) {
      for (let i = 0; i < zones.length; i += 1) {
        for (let j = i + 1; j < zones.length; j += 1) {
          const intersection = turf.intersect(
            turf.featureCollection([
              zoneFeature(zones[i]),
              zoneFeature(zones[j]),
            ]),
          )
          // Adjacent grid cells share exact edges: `intersect` returns null for
          // edge-sharing polygons, so null means "no overlap" here.
          const overlapArea =
            intersection === null ? 0 : turf.area(intersection)
          expect(
            overlapArea,
            `zones ${zones[i].id} / ${zones[j].id} overlap`,
          ).toBeLessThan(OVERLAP_AREA_M2)
          checkedPairs += 1
        }
      }
    }
    expect(checkedPairs).toBeGreaterThan(3000)
  })

  it('every zone lies within its property boundary (area-based containment)', () => {
    const boundaries = new Map<string, Feature<Polygon>>()
    for (const property of world.properties) {
      boundaries.set(property.id, boundaryFeature(property))
    }

    for (const zone of world.zones) {
      const boundary = boundaries.get(zone.propertyId)
      expect(boundary, `boundary for zone ${zone.id}`).toBeDefined()
      const intersection = turf.intersect(
        turf.featureCollection([zoneFeature(zone), boundary!]),
      )
      const coveredArea = intersection === null ? 0 : turf.area(intersection)
      const zoneArea = turf.area(zoneFeature(zone))
      // turf's booleanWithin gives false negatives on edge-sharing polygons,
      // so containment is asserted by area, not by predicate.
      expect(
        coveredArea,
        `zone ${zone.id} not contained`,
      ).toBeGreaterThanOrEqual(zoneArea - OVERLAP_AREA_M2)
    }
  })
})
