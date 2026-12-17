export type QueuedMutation = {
  id: string
  companyId: string
  createdAt: string
  label: string
  run: () => Promise<void>
}

/** In-memory queue — mutation closures cannot be serialized to IndexedDB. */
const queue: QueuedMutation[] = []

export async function enqueueMutation(
  item: Omit<QueuedMutation, 'id' | 'createdAt'>,
): Promise<void> {
  queue.push({
    ...item,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  })
}

export async function pendingCount(): Promise<number> {
  return queue.length
}

/**
 * Drain the queue in order. A failed item stays at the head so later
 * mutations don't jump a broken write.
 */
export async function flushQueue(): Promise<{
  flushed: number
  remaining: number
}> {
  let flushed = 0
  while (queue.length > 0) {
    const next = queue[0]
    try {
      await next.run()
    } catch {
      return { flushed, remaining: queue.length }
    }
    queue.shift()
    flushed += 1
  }
  return { flushed, remaining: 0 }
}

export function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine
}

/** Test helper. */
export function resetQueue(): void {
  queue.length = 0
}
