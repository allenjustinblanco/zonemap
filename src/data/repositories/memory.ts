import type { z } from 'zod'
import type { Repository } from './types'

/** In-memory repository: validates writes against the entity's Zod schema and
 *  returns deep copies on reads, so callers can't mutate stored state by
 *  accident. Duplicate ids throw.
 *
 *  M1 keeps everything in module state; M11 swaps the backend for IndexedDB
 *  (idb-keyval) behind the same Repository interface — the UI never changes. */
export function createMemoryRepository<T extends { id: string }>(
  schema: z.ZodType<T>,
): Repository<T> {
  const items = new Map<string, T>()

  return {
    async list() {
      return [...items.values()].map((item) => structuredClone(item))
    },
    async get(id) {
      const item = items.get(id)
      return item === undefined ? undefined : structuredClone(item)
    },
    async create(data) {
      const parsed = schema.parse(data)
      if (items.has(parsed.id)) {
        throw new Error(`Repository: duplicate id "${parsed.id}"`)
      }
      items.set(parsed.id, structuredClone(parsed))
      return structuredClone(parsed)
    },
    async update(id, patch) {
      const current = items.get(id)
      if (current === undefined) {
        throw new Error(`Repository: no record with id "${id}"`)
      }
      const parsed = schema.parse({ ...current, ...patch })
      items.set(id, structuredClone(parsed))
      return structuredClone(parsed)
    },
    async remove(id) {
      items.delete(id)
    },
  }
}
