import { describe, expect, it } from 'vitest'
import type { Part, Zone } from '@/data/schema'
import {
  formatInTimeZone,
  inDateRange,
  inspectionStatusCounts,
  lowStockParts,
  workOrderStatusCounts,
  zoneStatusCounts,
  zonesForReport,
} from '@/lib/reports'

describe('zoneStatusCounts', () => {
  it('tallies every status including zeros', () => {
    const zones = [
      { status: 'ok' },
      { status: 'ok' },
      { status: 'broken' },
    ] as Zone[]
    expect(zoneStatusCounts(zones)).toEqual({
      ok: 2,
      attention: 0,
      broken: 1,
      off: 0,
    })
  })
})

describe('inspectionStatusCounts', () => {
  it('tallies pass/partial/fail', () => {
    expect(
      inspectionStatusCounts([
        { status: 'pass' },
        { status: 'fail' },
        { status: 'fail' },
      ] as never),
    ).toEqual({ pass: 1, partial: 0, fail: 2 })
  })
})

describe('workOrderStatusCounts', () => {
  it('tallies lifecycle states', () => {
    expect(
      workOrderStatusCounts([
        { status: 'open' },
        { status: 'open' },
        { status: 'closed' },
      ] as never),
    ).toEqual({ open: 2, in_progress: 0, closed: 1 })
  })
})

describe('lowStockParts', () => {
  it('returns parts at or below the threshold, lowest first', () => {
    const parts = [
      { id: 'a', stock: 8, name: 'A' },
      { id: 'b', stock: 2, name: 'B' },
      { id: 'c', stock: 5, name: 'C' },
    ] as Part[]
    expect(lowStockParts(parts, 5).map((p) => p.id)).toEqual(['b', 'c'])
  })
})

describe('formatInTimeZone', () => {
  it('renders a Chicago wall-clock date for a UTC instant', () => {
    const text = formatInTimeZone('2026-12-15T18:00:00.000Z', 'America/Chicago')
    expect(text).toMatch(/Dec/)
    expect(text).toMatch(/2026/)
  })
})

describe('inDateRange', () => {
  it('keeps instants on the inclusive from/to calendar days', () => {
    expect(
      inDateRange('2026-12-15T18:00:00.000Z', '2026-12-15', '2026-12-15'),
    ).toBe(true)
    expect(
      inDateRange('2026-12-14T18:00:00.000Z', '2026-12-15', undefined),
    ).toBe(false)
  })
})

describe('zonesForReport', () => {
  it('optionally keeps one property', () => {
    const zones = [
      { propertyId: 'a', status: 'ok' },
      { propertyId: 'b', status: 'broken' },
    ] as Zone[]
    expect(zonesForReport(zones).length).toBe(2)
    expect(zonesForReport(zones, 'b')).toHaveLength(1)
  })
})
