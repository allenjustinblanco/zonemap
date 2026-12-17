import type { z } from 'zod'
import { createMockWorld } from '@/data/mock/world'
import type {
  ActivityEvent,
  Company,
  Inspection,
  Part,
  Property,
  User,
  WorkOrder,
  Zone,
} from '@/data/schema'
import {
  activityEventSchema,
  inspectionSchema,
  partSchema,
  propertySchema,
  userSchema,
  workOrderSchema,
  zoneSchema,
} from '@/data/schema'
import { createPersistedRepository } from './memory'
import type { Repository, Repositories } from './types'
import { dataSource, firebaseConfigured } from '@/data/source'

/** Single shared mock world for the whole session (one seed, one "now"). */
let world: ReturnType<typeof createMockWorld> | undefined

function getWorld() {
  world ??= createMockWorld()
  return world
}

/** Test helper: reset the shared world (e.g. between test cases). */
export function resetWorld() {
  world = undefined
  cache.clear()
}

/** A memory repository pre-seeded with one tenant's rows (idb in the browser). */
async function tenantRepo<T extends { id: string; companyId: string }>(
  all: T[],
  companyId: string,
  schema: z.ZodType<T>,
  entity: string,
): Promise<Repository<T>> {
  const seed = all.filter((item) => item.companyId === companyId)
  return createPersistedRepository(
    schema,
    `zonemap:${companyId}:${entity}`,
    seed,
  )
}

const cache = new Map<string, Promise<Repositories>>()

/** Repositories scoped to one company. The mock backend is a single world;
 *  the repository layer hides that from the UI. Returns a promise so the
 *  Firebase backend can drop in behind the same signature. */
export function getRepositories(companyId: string): Promise<Repositories> {
  if (dataSource() === 'firebase') {
    if (!firebaseConfigured()) {
      return Promise.reject(
        new Error('Firebase is selected but VITE_FIREBASE_* keys are missing.'),
      )
    }
    return import('./firebase').then((mod) =>
      mod.getFirebaseRepositories(companyId),
    )
  }
  let pending = cache.get(companyId)
  if (!pending) {
    pending = buildRepositories(companyId)
    cache.set(companyId, pending)
  }
  return pending
}

async function buildRepositories(companyId: string): Promise<Repositories> {
  const w = getWorld()
  const repos: Repositories = {
    companyId,
    users: await tenantRepo<User>(w.users, companyId, userSchema, 'users'),
    properties: await tenantRepo<Property>(
      w.properties,
      companyId,
      propertySchema,
      'properties',
    ),
    zones: await tenantRepo<Zone>(w.zones, companyId, zoneSchema, 'zones'),
    inspections: await tenantRepo<Inspection>(
      w.inspections,
      companyId,
      inspectionSchema,
      'inspections',
    ),
    workOrders: await tenantRepo<WorkOrder>(
      w.workOrders,
      companyId,
      workOrderSchema,
      'workOrders',
    ),
    parts: await tenantRepo<Part>(w.parts, companyId, partSchema, 'parts'),
    events: await tenantRepo<ActivityEvent>(
      w.events,
      companyId,
      activityEventSchema,
      'events',
    ),
  }
  return repos
}

/** Companies visible in the session (both tenants exist in the mock world). */
export async function listCompanies(): Promise<Company[]> {
  return getWorld()
    .companies.slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((company) => structuredClone(company))
}

export type { Repository, Repositories } from './types'
