import { get, set } from 'idb-keyval'
import type { z } from 'zod'
import type { Repository } from './types'

/** True in the browser outside vitest — IndexedDB is how mock writes survive refresh. */
function canPersist(): boolean {
  return typeof indexedDB !== 'undefined' && import.meta.env.MODE !== 'test'
}

/** In-memory repository: validates writes against the entity's Zod schema and
 *  returns deep copies on reads, so callers can't mutate stored state by
 *  accident. Duplicate ids throw. */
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

/**
 * Memory repo hydrated from IndexedDB when a previous session stored rows,
 * otherwise from `seed`. Every write is flushed back to idb.
 */
export async function createPersistedRepository<T extends { id: string }>(
  schema: z.ZodType<T>,
  storageKey: string,
  seed: T[],
): Promise<Repository<T>> {
  const repo = createMemoryRepository(schema)
  let rows = seed
  if (canPersist()) {
    const ready = await get<boolean>(`${storageKey}:ready`)
    if (ready) {
      rows = (await get<T[]>(storageKey)) ?? []
    } else {
      await set(`${storageKey}:ready`, true)
      await set(storageKey, seed)
    }
  }
  for (const row of rows) {
    await repo.create(row)
  }
  if (!canPersist()) return repo

  const flush = async () => {
    await set(storageKey, await repo.list())
  }
  return {
    list: () => repo.list(),
    get: (id) => repo.get(id),
    async create(data) {
      const saved = await repo.create(data)
      await flush()
      return saved
    },
    async update(id, patch) {
      const saved = await repo.update(id, patch)
      await flush()
      return saved
    },
    async remove(id) {
      await repo.remove(id)
      await flush()
    },
  }
}
