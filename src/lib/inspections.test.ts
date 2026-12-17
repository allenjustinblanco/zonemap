import { describe, expect, it } from 'vitest'
import type { Inspection } from '@/data/schema'
import {
  filterInspections,
  inspectionStatusLabel,
  zoneStatusFromInspection,
} from '@/lib/inspections'

const makeInspection = (overrides: Partial<Inspection> = {}): Inspection => ({
  id: 'i1',
  companyId: 'c1',
  zoneId: 'z1',
  inspectorId: 'u1',
  date: '2026-12-15T12:00:00.000Z',
  status: 'pass',
  notes: 'All heads operating',
  findings: [],
  ...overrides,
})

describe('inspectionStatusLabel', () => {
  it('labels every status', () => {
    expect(inspectionStatusLabel('pass')).toBe('Pass')
    expect(inspectionStatusLabel('partial')).toBe('Partial')
    expect(inspectionStatusLabel('fail')).toBe('Fail')
  })
})

describe('zoneStatusFromInspection', () => {
  it('maps pass/partial/fail onto ok/attention/broken', () => {
    expect(zoneStatusFromInspection('pass')).toBe('ok')
    expect(zoneStatusFromInspection('partial')).toBe('attention')
    expect(zoneStatusFromInspection('fail')).toBe('broken')
  })
})

describe('filterInspections', () => {
  const names = new Map([
    ['z1', 'A1'],
    ['z2', 'B2'],
  ])
  const items = [
    makeInspection(),
    makeInspection({
      id: 'i2',
      zoneId: 'z2',
      status: 'fail',
      notes: 'Solenoid',
    }),
  ]

  it('filters by status and zone, and searches notes + zone name', () => {
    expect(filterInspections(items, { status: 'fail' }, names)).toHaveLength(1)
    expect(filterInspections(items, { zoneId: 'z2' }, names)[0].id).toBe('i2')
    expect(filterInspections(items, { query: 'a1' }, names)).toHaveLength(1)
    expect(filterInspections(items, { query: 'solenoid' }, names)[0].id).toBe(
      'i2',
    )
    const properties = new Map([
      ['z1', 'prop-a'],
      ['z2', 'prop-b'],
    ])
    expect(
      filterInspections(items, { propertyId: 'prop-b' }, names, properties)[0]
        .id,
    ).toBe('i2')
  })
})
