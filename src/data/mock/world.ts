import { faker } from '@faker-js/faker'
import type {
  ActivityAction,
  ActivityEvent,
  Company,
  Inspection,
  InspectionFinding,
  Part,
  Property,
  User,
  UserRole,
  WorkOrder,
  Zone,
  ZoneStatus,
} from '@/data/schema'
import { makeBoundary, makeRng, splitZones } from './geometry'

export const DEFAULT_SEED = 20261215
export const DEFAULT_NOW = '2026-12-15T12:00:00-06:00'

const DAY_MS = 86_400_000

export interface MockWorld {
  companies: Company[]
  users: User[]
  properties: Property[]
  zones: Zone[]
  inspections: Inspection[]
  workOrders: WorkOrder[]
  parts: Part[]
  events: ActivityEvent[]
}

export interface CreateMockWorldOptions {
  /** ISO timestamp treated as "now" (default `DEFAULT_NOW`). */
  now?: string
  /** faker + geometry seed (default `DEFAULT_SEED`). */
  seed?: number
}

// ---------------------------------------------------------------------------
// Composition vocabularies (mock data reads better than lorem ipsum)
// ---------------------------------------------------------------------------

const PROPERTY_PREFIXES = [
  'Stone Oak',
  'Cypress Creek',
  'Blanco Springs',
  'Live Oak',
  ' Pecan Grove',
  'Sun Ridge',
  'Wildflower',
  'Cedar Bend',
  'Rolling Meadows',
  'HillVIEW',
  'Lost Creek',
  'Chaparral',
] as const

const PROPERTY_SUFFIXES = [
  'Ranch',
  'Estates',
  'Commons',
  'Gardens',
  'Meadows',
  'HOA',
  'Vista',
  'Trails',
] as const

const PART_TYPE_NAMES = [
  'Rotor Head',
  'Spray Head',
  'Popup Spray',
  'Gate Valve',
  'Solenoid',
  'Controller',
  'Pipe Fitting',
  'Backflow Assembly',
  'Drip Emitter',
  'Pressure Regulator',
  'Quick Coupler',
  'Filter',
] as const

const PART_CATEGORIES = [
  'heads',
  'rotors',
  'valves',
  'controllers',
  'pipes',
  'backflow',
  'sprays',
  'misc',
] as const

const INSPECTION_NOTES = [
  'All heads operating; pressure nominal.',
  'Minor overspray onto walkway noted.',
  'Two clogged heads cleaned on site.',
  'Solenoid failure; zone was dry.',
  'Emergent vegetation interfering with heads.',
  'Pressure regulation slightly high; adjusted.',
] as const

const FINDING_NOTES = [
  'Head not popping up.',
  'Overspray onto hardscape.',
  'Clogged nozzle; debris in line.',
  'Solenoid wiring corroded.',
  'Low pressure at lateral.',
  'Vegetation blocking spray pattern.',
] as const

const WORK_ORDER_NOTES = [
  'Zone failed inspection; heads not popping.',
  'Overspray onto sidewalk reported by resident.',
  'Scheduled preventive maintenance.',
  'Valve solenoid replacement after storm.',
  'Pressure regulation issue on lateral.',
  'Customer request for coverage expansion.',
] as const

// Hill Country tenant: one property per city, real-ish centers and zips.
const HC_PROPERTY_LOCATIONS = [
  {
    city: 'New Braunfels',
    center: [-98.1245, 29.703] as [number, number],
    zip: '78130',
  },
  {
    city: 'Fredericksburg',
    center: [-98.872, 30.2752] as [number, number],
    zip: '78624',
  },
  {
    city: 'Boerne',
    center: [-98.7319, 29.7958] as [number, number],
    zip: '78006',
  },
  {
    city: 'Bandera',
    center: [-99.2501, 29.7553] as [number, number],
    zip: '78003',
  },
  {
    city: 'Kerrville',
    center: [-99.1403, 30.0475] as [number, number],
    zip: '78028',
  },
] as const

const ZONE_STATUS_WEIGHTS: readonly (readonly [ZoneStatus, number])[] = [
  ['ok', 68],
  ['attention', 17],
  ['broken', 8],
  ['off', 7],
]

const INSPECTION_STATUS_WEIGHTS: readonly (readonly [
  'pass' | 'partial' | 'fail',
  number,
])[] = [
  ['pass', 70],
  ['partial', 20],
  ['fail', 10],
]

const SEVERITY_WEIGHTS: readonly (readonly [
  'low' | 'medium' | 'high',
  number,
])[] = [
  ['low', 50],
  ['medium', 35],
  ['high', 15],
]

const WORK_ORDER_STATUS_WEIGHTS: readonly (readonly [
  'open' | 'in_progress' | 'closed',
  number,
])[] = [
  ['closed', 55],
  ['in_progress', 25],
  ['open', 20],
]

const STOCK_WEIGHTS: readonly (readonly [number, number])[] = [
  [0, 15],
  [5, 20],
  [12, 20],
  [45, 25],
  [120, 20],
]

const EVENT_ACTION_WEIGHTS: readonly (readonly [ActivityAction, number])[] = [
  ['zone_status_changed', 30],
  ['inspection_created', 18],
  ['work_order_created', 14],
  ['work_order_assigned', 9],
  ['work_order_closed', 9],
  ['part_stock_adjusted', 7],
  ['zone_edited', 8],
  ['user_invited', 3],
]

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function pickWeighted<T>(weights: readonly (readonly [T, number])[]): T {
  return faker.helpers.weightedArrayElement(
    weights.map(([value, weight]) => ({ weight, value })),
  )
}

/** Deterministic local-part-per-name with numeric suffix on collision. */
function uniqueEmails(names: readonly string[], domain: string): string[] {
  const seen = new Set<string>()
  return names.map((name) => {
    const parts = name
      .toLowerCase()
      .replace(/[^a-z ]/g, '')
      .split(' ')
      .filter(Boolean)
    const first = parts[0] ?? 'user'
    const last = parts[1] ?? first
    let local = `${first[0]}${last}`
    let n = 1
    while (seen.has(local)) {
      local = `${first[0]}${last}${n}`
      n += 1
    }
    seen.add(local)
    return `${local}@${domain}`
  })
}

function makeUsers(
  companyId: string,
  roles: readonly UserRole[],
  domain: string,
  withinDays: (maxDays: number) => string,
): User[] {
  const names = roles.map(() => faker.person.fullName())
  const emails = uniqueEmails(names, domain)
  return roles.map((role, i) => ({
    id: faker.string.uuid(),
    companyId,
    name: names[i],
    email: emails[i],
    role,
    active: true,
    createdAt: withinDays(400),
  }))
}

function makePart(companyId: string): Part {
  const type = faker.helpers.arrayElement(PART_TYPE_NAMES)
  const model = `${faker.string.alphanumeric({ length: 3, casing: 'upper' })}${faker.number.int(
    {
      min: 10,
      max: 99,
    },
  )}`
  return {
    id: faker.string.uuid(),
    companyId,
    name: `${type} ${model}`,
    sku: faker.string.alphanumeric({ length: 8, casing: 'upper' }),
    unitPrice:
      Math.round(parseFloat(faker.commerce.price({ min: 2, max: 400 })) * 100) /
      100,
    stock: pickWeighted(STOCK_WEIGHTS),
    category: faker.helpers.arrayElement(PART_CATEGORIES),
  }
}

// ---------------------------------------------------------------------------
// World
// ---------------------------------------------------------------------------

export function createMockWorld(
  options: CreateMockWorldOptions = {},
): MockWorld {
  const seed = options.seed ?? DEFAULT_SEED
  const now = options.now ?? DEFAULT_NOW
  faker.seed(seed)

  const nowMs = Date.parse(now)
  const rng = makeRng(seed)
  const iso = (ms: number): string => new Date(ms).toISOString()
  const withinDays = (maxDays: number): string =>
    faker.date
      .between({
        from: new Date(nowMs - maxDays * DAY_MS),
        to: new Date(nowMs),
      })
      .toISOString()

  // --- companies ---
  const myga: Company = {
    id: faker.string.uuid(),
    name: 'MYGA Irrigation',
    timezone: 'America/Chicago',
    createdAt: iso(nowMs - 730 * DAY_MS),
  }
  const hc: Company = {
    id: faker.string.uuid(),
    name: 'Hill Country Sprinkler Co.',
    timezone: 'America/Chicago',
    createdAt: iso(nowMs - 540 * DAY_MS),
  }

  // --- users ---
  const mygaUsers = makeUsers(
    myga.id,
    [
      'owner',
      'manager',
      'manager',
      ...Array.from({ length: 14 }, () => 'tech' as const),
    ],
    'myga-irrigation.com',
    withinDays,
  )
  // Exactly one inactive tech in MYGA.
  const techIndices = mygaUsers.flatMap((u, i) =>
    u.role === 'tech' ? [i] : [],
  )
  mygaUsers[
    techIndices[faker.number.int({ min: 0, max: techIndices.length - 1 })]
  ].active = false

  const hcUsers = makeUsers(
    hc.id,
    [
      'owner',
      'manager',
      'manager',
      ...Array.from({ length: 5 }, () => 'tech' as const),
    ],
    'hcsprinkler.com',
    withinDays,
  )

  // --- properties ---
  const mygaPropertyNames = faker.helpers
    .shuffle(
      PROPERTY_PREFIXES.flatMap((p) =>
        PROPERTY_SUFFIXES.map((s) => `${p} ${s}`),
      ),
    )
    .slice(0, 21)
  const mygaProperties: Property[] = mygaPropertyNames.map((name) => {
    const center: [number, number] = [
      Math.round((-98.49 + (rng() * 2 - 1) * 0.08) * 1e6) / 1e6,
      Math.round((29.42 + (rng() * 2 - 1) * 0.06) * 1e6) / 1e6,
    ]
    return {
      id: faker.string.uuid(),
      companyId: myga.id,
      name,
      address: faker.location.streetAddress(),
      city: 'San Antonio',
      state: 'TX',
      zip: `782${faker.number.int({ min: 10, max: 99 })}`,
      center,
      boundary: makeBoundary(center, rng),
      createdAt: withinDays(380),
    }
  })

  const hcPropertyNames = faker.helpers
    .shuffle(
      PROPERTY_PREFIXES.flatMap((p) =>
        PROPERTY_SUFFIXES.map((s) => `${p} ${s}`),
      ),
    )
    .slice(0, 5)
  const hcProperties: Property[] = HC_PROPERTY_LOCATIONS.map((loc, i) => ({
    id: faker.string.uuid(),
    companyId: hc.id,
    name: hcPropertyNames[i],
    address: faker.location.streetAddress(),
    city: loc.city,
    state: 'TX',
    zip: loc.zip,
    center: loc.center,
    boundary: makeBoundary(loc.center, rng),
    createdAt: withinDays(380),
  }))

  // --- zones (grid split of each property boundary) ---
  const zones: Zone[] = []
  for (const property of mygaProperties) {
    for (const cell of splitZones(property.boundary, 4, 5)) {
      zones.push({
        id: faker.string.uuid(),
        companyId: myga.id,
        propertyId: property.id,
        name: cell.name,
        status: pickWeighted(ZONE_STATUS_WEIGHTS),
        areaSqFt: Math.round(cell.areaSqFt * 100) / 100,
        polygon: cell.polygon,
        createdAt: property.createdAt,
      })
    }
  }
  for (const property of hcProperties) {
    for (const cell of splitZones(property.boundary, 3, 4)) {
      zones.push({
        id: faker.string.uuid(),
        companyId: hc.id,
        propertyId: property.id,
        name: cell.name,
        status: pickWeighted(ZONE_STATUS_WEIGHTS),
        areaSqFt: Math.round(cell.areaSqFt * 100) / 100,
        polygon: cell.polygon,
        createdAt: property.createdAt,
      })
    }
  }

  // --- parts ---
  const mygaParts: Part[] = Array.from({ length: 72 }, () => makePart(myga.id))
  const hcParts: Part[] = Array.from({ length: 20 }, () => makePart(hc.id))

  // --- inspections ---
  const allUsers = [...mygaUsers, ...hcUsers]
  const activeByCompany = (companyId: string): User[] =>
    allUsers.filter((u) => u.companyId === companyId && u.active)

  const inspections: Inspection[] = []
  for (const [companyId, count] of [
    [myga.id, 250],
    [hc.id, 30],
  ] as const) {
    const pool = activeByCompany(companyId)
    const zonePool = zones.filter((z) => z.companyId === companyId)
    for (let i = 0; i < count; i++) {
      const zone = faker.helpers.arrayElement(zonePool)
      const inspector = faker.helpers.arrayElement(pool)
      const status = pickWeighted(INSPECTION_STATUS_WEIGHTS)
      const findingCount =
        status === 'pass'
          ? faker.number.int({ min: 0, max: 1 })
          : faker.number.int({ min: 1, max: 3 })
      const findings: InspectionFinding[] = Array.from(
        { length: findingCount },
        () => ({
          id: faker.string.uuid(),
          note: faker.helpers.arrayElement(FINDING_NOTES),
          severity: pickWeighted(SEVERITY_WEIGHTS),
          resolved: faker.datatype.boolean(),
        }),
      )
      inspections.push({
        id: faker.string.uuid(),
        companyId,
        zoneId: zone.id,
        inspectorId: inspector.id,
        date: withinDays(365),
        status,
        notes: faker.helpers.arrayElement(INSPECTION_NOTES),
        findings,
      })
    }
  }

  // --- work orders ---
  const workOrders: WorkOrder[] = []
  for (const [companyId, parts, count] of [
    [myga.id, mygaParts, 60],
    [hc.id, hcParts, 10],
  ] as const) {
    const creators = activeByCompany(companyId)
    const assigners = creators.filter((u) => u.role !== 'owner')
    const zonePool = zones.filter((z) => z.companyId === companyId)
    for (let i = 0; i < count; i++) {
      const zone = faker.helpers.arrayElement(zonePool)
      const status = pickWeighted(WORK_ORDER_STATUS_WEIGHTS)
      const createdAt = withinDays(180)
      const closedAt =
        status === 'closed'
          ? faker.date
              .between({
                from: new Date(Date.parse(createdAt)),
                to: new Date(nowMs),
              })
              .toISOString()
          : undefined
      const lineCount = pickWeighted([
        [0, 20],
        [1, 35],
        [2, 25],
        [3, 20],
      ] as const)
      const lines = Array.from({ length: lineCount }, () => ({
        partId: faker.helpers.arrayElement(parts).id,
        quantity: faker.number.int({ min: 1, max: 8 }),
      }))
      workOrders.push({
        id: faker.string.uuid(),
        companyId,
        zoneId: zone.id,
        createdById: faker.helpers.arrayElement(creators).id,
        assignedToId:
          status === 'open'
            ? undefined
            : faker.helpers.arrayElement(assigners).id,
        status,
        parts: lines,
        laborHours: faker.number.int({ min: 0, max: 16 }) / 2,
        laborRate: faker.number.int({ min: 45, max: 95 }),
        notes: faker.helpers.arrayElement(WORK_ORDER_NOTES),
        createdAt,
        closedAt,
      })
    }
  }

  // --- activity events ---
  const events: ActivityEvent[] = []
  for (const [companyId, count] of [
    [myga.id, 1500],
    [hc.id, 200],
  ] as const) {
    const pool = activeByCompany(companyId)
    const pools: Record<ActivityAction, string[]> = {
      zone_status_changed: zones
        .filter((z) => z.companyId === companyId)
        .map((z) => z.id),
      zone_edited: zones
        .filter((z) => z.companyId === companyId)
        .map((z) => z.id),
      inspection_created: inspections
        .filter((x) => x.companyId === companyId)
        .map((x) => x.id),
      work_order_created: workOrders
        .filter((w) => w.companyId === companyId)
        .map((w) => w.id),
      work_order_assigned: workOrders
        .filter((w) => w.companyId === companyId)
        .map((w) => w.id),
      work_order_closed: workOrders
        .filter((w) => w.companyId === companyId)
        .map((w) => w.id),
      part_stock_adjusted: (companyId === myga.id ? mygaParts : hcParts).map(
        (p) => p.id,
      ),
      user_invited: pool.map((u) => u.id),
    }
    for (let i = 0; i < count; i++) {
      const action = pickWeighted(EVENT_ACTION_WEIGHTS)
      events.push({
        id: faker.string.uuid(),
        companyId,
        userId: faker.helpers.arrayElement(pool).id,
        action,
        entityId: faker.datatype.boolean()
          ? faker.helpers.arrayElement(pools[action])
          : undefined,
        details: faker.datatype.boolean() ? { source: 'mock' } : undefined,
        createdAt: withinDays(90),
      })
    }
  }

  return {
    companies: [myga, hc],
    users: allUsers,
    properties: [...mygaProperties, ...hcProperties],
    zones,
    inspections,
    workOrders,
    parts: [...mygaParts, ...hcParts],
    events,
  }
}
