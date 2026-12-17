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

/** Every tenant-scoped row carries a companyId — the tenant key. */
export interface TenantRecord {
  companyId: string
}

/** A typed, async CRUD collection. Reads return copies (structuredClone),
 *  writes validate against the entity's Zod schema before storing. */
export interface Repository<T> {
  /** All records for this collection. */
  list(): Promise<T[]>
  /** One record by id, or undefined. */
  get(id: string): Promise<T | undefined>
  /** Insert a new record (id must be unique). */
  create(data: T): Promise<T>
  /** Patch an existing record by id (merge semantics; unknown ids throw). */
  update(id: string, patch: Partial<T>): Promise<T>
  /** Delete by id. Resolves silently when the id is unknown. */
  remove(id: string): Promise<void>
}

export interface Repositories {
  companyId: string
  users: Repository<User>
  properties: Repository<Property>
  zones: Repository<Zone>
  inspections: Repository<Inspection>
  workOrders: Repository<WorkOrder>
  parts: Repository<Part>
  events: Repository<ActivityEvent>
}

/** Company lookup is its own repository — a company's id IS its companyId. */
export type CompanyRepository = Repository<Company>
