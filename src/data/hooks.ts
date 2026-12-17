import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRepositories, listCompanies } from '@/data/repositories'
import { dataSource } from '@/data/source'
import { useAuthStore } from '@/lib/auth-store'
import { enqueueMutation, isOnline } from '@/lib/offline-queue'
import type {
  Inspection,
  Part,
  Property,
  User,
  WorkOrder,
  Zone,
  ZoneStatus,
} from '@/data/schema'

/** Query keys are `[entity, companyId]` — tenant-scoped caches everywhere. */
export const queryKeys = {
  companies: () => ['companies'] as const,
  users: (companyId: string) => ['users', companyId] as const,
  properties: (companyId: string) => ['properties', companyId] as const,
  zones: (companyId: string) => ['zones', companyId] as const,
  inspections: (companyId: string) => ['inspections', companyId] as const,
  workOrders: (companyId: string) => ['workOrders', companyId] as const,
  parts: (companyId: string) => ['parts', companyId] as const,
  events: (companyId: string) => ['events', companyId] as const,
}

/** Queue Firebase writes while offline; mock writes always run locally. */
async function runWrite<T>(
  companyId: string,
  label: string,
  run: () => Promise<T>,
): Promise<T> {
  if (dataSource() === 'firebase' && !isOnline()) {
    await enqueueMutation({
      companyId,
      label,
      run: async () => {
        await run()
      },
    })
    throw new Error('Queued until you are back online.')
  }
  return run()
}

/** All companies (login tenant picker). Not tenant-scoped. */
export function useCompanies() {
  return useQuery({
    queryKey: queryKeys.companies(),
    queryFn: () => listCompanies(),
  })
}

/**
 * One list query per entity, keyed by tenant. The UI only ever reads through
 * these hooks — never from mock data or Firebase directly.
 */
export function useUsers(companyId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.users(companyId ?? ''),
    queryFn: () => getRepositories(companyId ?? '').then((r) => r.users.list()),
    enabled: companyId !== undefined,
  })
}

/**
 * The signed-in user, resolved through the users query of the session's
 * company. `isLoading` is false while signed out (query disabled), so
 * callers can distinguish "no session yet" from "user still loading".
 */
export function useCurrentUser(): {
  user: User | undefined
  isLoading: boolean
} {
  const session = useAuthStore((s) => s.session)
  const usersQuery = useUsers(session?.companyId)
  return {
    user: usersQuery.data?.find((u) => u.id === session?.userId),
    isLoading: usersQuery.isLoading,
  }
}

export function useProperties(companyId: string) {
  return useQuery({
    queryKey: queryKeys.properties(companyId),
    queryFn: () => getRepositories(companyId).then((r) => r.properties.list()),
  })
}

export function useZones(companyId: string) {
  return useQuery({
    queryKey: queryKeys.zones(companyId),
    queryFn: () => getRepositories(companyId).then((r) => r.zones.list()),
  })
}

export function useInspections(companyId: string) {
  return useQuery({
    queryKey: queryKeys.inspections(companyId),
    queryFn: () => getRepositories(companyId).then((r) => r.inspections.list()),
  })
}

export function useWorkOrders(companyId: string) {
  return useQuery({
    queryKey: queryKeys.workOrders(companyId),
    queryFn: () => getRepositories(companyId).then((r) => r.workOrders.list()),
  })
}

export function useParts(companyId: string) {
  return useQuery({
    queryKey: queryKeys.parts(companyId),
    queryFn: () => getRepositories(companyId).then((r) => r.parts.list()),
  })
}

export function useEvents(companyId: string) {
  return useQuery({
    queryKey: queryKeys.events(companyId),
    queryFn: () => getRepositories(companyId).then((r) => r.events.list()),
  })
}

type ZoneWrite =
  | { kind: 'create'; zone: Zone }
  | { kind: 'update'; id: string; patch: Partial<Zone> }

/**
 * Create or update a zone, then record a `zone_edited` activity event.
 * Callers validate geometry before calling this.
 */
export function useSaveZone(companyId: string) {
  const queryClient = useQueryClient()
  const userId = useAuthStore((s) => s.session?.userId)

  return useMutation({
    mutationFn: async (input: ZoneWrite) => {
      return runWrite(companyId, 'save zone', async () => {
        const repos = await getRepositories(companyId)
        const saved =
          input.kind === 'create'
            ? await repos.zones.create(input.zone)
            : await repos.zones.update(input.id, input.patch)
        if (userId !== undefined) {
          await repos.events.create({
            id: crypto.randomUUID(),
            companyId,
            userId,
            action: 'zone_edited',
            entityId: saved.id,
            details: { name: saved.name },
            createdAt: new Date().toISOString(),
          })
        }
        return saved
      })
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.zones(companyId) }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.events(companyId),
        }),
      ])
    },
  })
}

type PropertyWrite =
  | { kind: 'create'; property: Property }
  | { kind: 'update'; id: string; patch: Partial<Property> }

/** Create or update a property. Callers validate the boundary before calling. */
export function useSaveProperty(companyId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: PropertyWrite) => {
      return runWrite(companyId, 'save property', async () => {
        const repos = await getRepositories(companyId)
        return input.kind === 'create'
          ? repos.properties.create(input.property)
          : repos.properties.update(input.id, input.patch)
      })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.properties(companyId),
      })
    },
  })
}

async function invalidate(
  queryClient: ReturnType<typeof useQueryClient>,
  companyId: string,
  ...entities: Array<
    'inspections' | 'zones' | 'events' | 'workOrders' | 'parts' | 'users'
  >
) {
  await Promise.all(
    entities.map((entity) =>
      queryClient.invalidateQueries({ queryKey: queryKeys[entity](companyId) }),
    ),
  )
}

export function useRecordInspection(companyId: string) {
  const queryClient = useQueryClient()
  const userId = useAuthStore((s) => s.session?.userId)

  return useMutation({
    mutationFn: async (input: {
      inspection: Inspection
      zoneStatus: ZoneStatus
    }) => {
      return runWrite(companyId, 'record inspection', async () => {
        const repos = await getRepositories(companyId)
        const saved = await repos.inspections.create(input.inspection)
        await repos.zones.update(saved.zoneId, { status: input.zoneStatus })
        if (userId !== undefined) {
          const now = new Date().toISOString()
          await repos.events.create({
            id: crypto.randomUUID(),
            companyId,
            userId,
            action: 'inspection_created',
            entityId: saved.id,
            createdAt: now,
          })
          await repos.events.create({
            id: crypto.randomUUID(),
            companyId,
            userId,
            action: 'zone_status_changed',
            entityId: saved.zoneId,
            details: { status: input.zoneStatus },
            createdAt: now,
          })
        }
        return saved
      })
    },
    onSuccess: async () => {
      await invalidate(queryClient, companyId, 'inspections', 'zones', 'events')
    },
  })
}

export function useSaveWorkOrder(companyId: string) {
  const queryClient = useQueryClient()
  const userId = useAuthStore((s) => s.session?.userId)

  return useMutation({
    mutationFn: async (input: {
      kind: 'create' | 'update'
      workOrder?: WorkOrder
      id?: string
      patch?: Partial<WorkOrder>
      event?: 'work_order_created' | 'work_order_assigned' | 'work_order_closed'
      stock?: { partId: string; stock: number }[]
    }) => {
      return runWrite(companyId, 'save work order', async () => {
        const repos = await getRepositories(companyId)
        const saved =
          input.kind === 'create' && input.workOrder
            ? await repos.workOrders.create(input.workOrder)
            : await repos.workOrders.update(input.id ?? '', input.patch ?? {})
        if (input.stock) {
          for (const line of input.stock) {
            await repos.parts.update(line.partId, { stock: line.stock })
          }
        }
        if (userId !== undefined && input.event !== undefined) {
          await repos.events.create({
            id: crypto.randomUUID(),
            companyId,
            userId,
            action: input.event,
            entityId: saved.id,
            createdAt: new Date().toISOString(),
          })
        }
        return saved
      })
    },
    onSuccess: async () => {
      await invalidate(queryClient, companyId, 'workOrders', 'parts', 'events')
    },
  })
}

export function useSavePart(companyId: string) {
  const queryClient = useQueryClient()
  const userId = useAuthStore((s) => s.session?.userId)

  return useMutation({
    mutationFn: async (input: {
      kind: 'create' | 'update'
      part?: Part
      id?: string
      patch?: Partial<Part>
      stockEvent?: boolean
    }) => {
      return runWrite(companyId, 'save part', async () => {
        const repos = await getRepositories(companyId)
        const saved =
          input.kind === 'create' && input.part
            ? await repos.parts.create(input.part)
            : await repos.parts.update(input.id ?? '', input.patch ?? {})
        if (userId !== undefined && input.stockEvent) {
          await repos.events.create({
            id: crypto.randomUUID(),
            companyId,
            userId,
            action: 'part_stock_adjusted',
            entityId: saved.id,
            details: { stock: saved.stock },
            createdAt: new Date().toISOString(),
          })
        }
        return saved
      })
    },
    onSuccess: async () => {
      await invalidate(queryClient, companyId, 'parts', 'events')
    },
  })
}

export function useSaveUser(companyId: string) {
  const queryClient = useQueryClient()
  const userId = useAuthStore((s) => s.session?.userId)

  return useMutation({
    mutationFn: async (input: {
      kind: 'create' | 'update'
      user?: User
      id?: string
      patch?: Partial<User>
    }) => {
      return runWrite(companyId, 'save user', async () => {
        const repos = await getRepositories(companyId)
        const saved =
          input.kind === 'create' && input.user
            ? await repos.users.create(input.user)
            : await repos.users.update(input.id ?? '', input.patch ?? {})
        if (userId !== undefined && input.kind === 'create') {
          await repos.events.create({
            id: crypto.randomUUID(),
            companyId,
            userId,
            action: 'user_invited',
            entityId: saved.id,
            createdAt: new Date().toISOString(),
          })
        }
        return saved
      })
    },
    onSuccess: async () => {
      await invalidate(queryClient, companyId, 'users', 'events')
    },
  })
}
