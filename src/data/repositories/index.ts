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
import { createMemoryRepository } from './memory'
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
}

/** A memory repository pre-seeded with one tenant's rows. */
async function tenantRepo<T extends { id: string; companyId: string }>(
  all: T[],
  companyId: string,
  schema: z.ZodType<T>,
): Promise<Repository<T>> {
  const repo = createMemoryRepository(schema)
  await Promise.all(
    all
      .filter((item) => item.companyId === companyId)
      .map((item) => repo.create(item)),
  )
  return repo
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
    users: await tenantRepo<User>(w.users, companyId, userSchema),
    properties: await tenantRepo<Property>(
      w.properties,
      companyId,
      propertySchema,
    ),
    zones: await tenantRepo<Zone>(w.zones, companyId, zoneSchema),
    inspections: await tenantRepo<Inspection>(
      w.inspections,
      companyId,
      inspectionSchema,
    ),
    workOrders: await tenantRepo<WorkOrder>(
      w.workOrders,
      companyId,
      workOrderSchema,
    ),
    parts: await tenantRepo<Part>(w.parts, companyId, partSchema),
    events: await tenantRepo<ActivityEvent>(
      w.events,
      companyId,
      activityEventSchema,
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
