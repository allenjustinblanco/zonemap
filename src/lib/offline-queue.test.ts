import { beforeEach, describe, expect, it } from 'vitest'
import {
  enqueueMutation,
  flushQueue,
  pendingCount,
  resetQueue,
} from '@/lib/offline-queue'

beforeEach(() => {
  resetQueue()
})

describe('offline queue', () => {
  it('runs queued mutations in order and reports empty remaining', async () => {
    const seen: string[] = []
    await enqueueMutation({
      companyId: 'c1',
      label: 'a',
      run: async () => {
        seen.push('a')
      },
    })
    await enqueueMutation({
      companyId: 'c1',
      label: 'b',
      run: async () => {
        seen.push('b')
      },
    })
    expect(await pendingCount()).toBe(2)
    const result = await flushQueue()
    expect(result).toEqual({ flushed: 2, remaining: 0 })
    expect(seen).toEqual(['a', 'b'])
    expect(await pendingCount()).toBe(0)
  })

  it('stops at the first failure and keeps the rest', async () => {
    await enqueueMutation({
      companyId: 'c1',
      label: 'fail',
      run: async () => {
        throw new Error('nope')
      },
    })
    await enqueueMutation({
      companyId: 'c1',
      label: 'after',
      run: async () => undefined,
    })
    const result = await flushQueue()
    expect(result.flushed).toBe(0)
    expect(result.remaining).toBe(2)
  })
})
