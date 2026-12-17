import { describe, expect, it } from 'vitest'
import { dataSource, firebaseConfigured } from '@/data/source'

describe('dataSource', () => {
  it('defaults to mock in tests', () => {
    expect(dataSource()).toBe('mock')
  })

  it('reports firebase as unconfigured without env keys', () => {
    expect(firebaseConfigured()).toBe(false)
  })
})
