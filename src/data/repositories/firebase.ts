import { initializeApp, getApps } from 'firebase/app'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore'
import type { z } from 'zod'
import { firebaseConfig } from '@/data/source'
import type { Repository, Repositories } from '@/data/repositories/types'
import {
  activityEventSchema,
  inspectionSchema,
  partSchema,
  propertySchema,
  userSchema,
  workOrderSchema,
  zoneSchema,
} from '@/data/schema'
import type {
  ActivityEvent,
  Inspection,
  Part,
  Property,
  User,
  WorkOrder,
  Zone,
} from '@/data/schema'

let db: Firestore | undefined

function firestore(): Firestore {
  if (db) return db
  const app = getApps()[0] ?? initializeApp(firebaseConfig())
  db = getFirestore(app)
  return db
}

function firebaseRepo<T extends { id: string; companyId: string }>(
  collectionName: string,
  companyId: string,
  schema: z.ZodType<T>,
): Repository<T> {
  const col = () => collection(firestore(), collectionName)

  return {
    async list() {
      const snap = await getDocs(
        query(col(), where('companyId', '==', companyId)),
      )
      return snap.docs.map((row) => schema.parse(row.data()))
    },
    async get(id) {
      const snap = await getDoc(doc(firestore(), collectionName, id))
      if (!snap.exists()) return undefined
      const parsed = schema.parse(snap.data())
      return parsed.companyId === companyId ? parsed : undefined
    },
    async create(data) {
      const parsed = schema.parse(data)
      await setDoc(doc(firestore(), collectionName, parsed.id), parsed)
      return parsed
    },
    async update(id, patch) {
      const current = await this.get(id)
      if (current === undefined) {
        throw new Error(`Repository: no record with id "${id}"`)
      }
      const parsed = schema.parse({ ...current, ...patch })
      await setDoc(doc(firestore(), collectionName, id), parsed)
      return parsed
    },
    async remove(id) {
      await deleteDoc(doc(firestore(), collectionName, id))
    },
  }
}

export async function getFirebaseRepositories(
  companyId: string,
): Promise<Repositories> {
  return {
    companyId,
    users: firebaseRepo<User>('users', companyId, userSchema),
    properties: firebaseRepo<Property>('properties', companyId, propertySchema),
    zones: firebaseRepo<Zone>('zones', companyId, zoneSchema),
    inspections: firebaseRepo<Inspection>(
      'inspections',
      companyId,
      inspectionSchema,
    ),
    workOrders: firebaseRepo<WorkOrder>(
      'workOrders',
      companyId,
      workOrderSchema,
    ),
    parts: firebaseRepo<Part>('parts', companyId, partSchema),
    events: firebaseRepo<ActivityEvent>(
      'events',
      companyId,
      activityEventSchema,
    ),
  }
}
