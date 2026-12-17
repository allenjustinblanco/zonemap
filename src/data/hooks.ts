import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRepositories, listCompanies } from '@/data/repositories'
import { useAuthStore } from '@/lib/auth-store'
import type { Property, User, Zone } from '@/data/schema'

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
      const repos = await getRepositories(companyId)
      return input.kind === 'create'
        ? repos.properties.create(input.property)
        : repos.properties.update(input.id, input.patch)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.properties(companyId),
      })
    },
  })
}
