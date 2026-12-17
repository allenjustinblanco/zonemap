import { z } from 'zod'

// ---------------------------------------------------------------------------
// Common primitives
// ---------------------------------------------------------------------------

export const idSchema = z.uuid()

/** UTC timestamp with offset, e.g. `2026-12-15T12:00:00.000Z`. Display-time
 *  conversion to America/Chicago happens in the UI layer (M9+), never here. */
export const timestampSchema = z.iso.datetime()

/** GeoJSON Polygon geometry. Coordinates are [lng, lat] rings. */
export const polygonSchema = z.object({
  type: z.literal('Polygon'),
  coordinates: z.array(z.array(z.tuple([z.number(), z.number()]))),
})
export type Polygon = z.infer<typeof polygonSchema>

export const companySchema = z.object({
  id: idSchema,
  name: z.string().min(1),
  timezone: z.string().min(1),
  createdAt: timestampSchema,
})
export type Company = z.infer<typeof companySchema>

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export const userRoleSchema = z.enum(['owner', 'manager', 'tech'])
export type UserRole = z.infer<typeof userRoleSchema>

export const userSchema = z.object({
  id: idSchema,
  companyId: idSchema,
  name: z.string().min(1),
  email: z.email(),
  role: userRoleSchema,
  active: z.boolean(),
  createdAt: timestampSchema,
})
export type User = z.infer<typeof userSchema>

// ---------------------------------------------------------------------------
// Properties & zones
// ---------------------------------------------------------------------------

export const propertySchema = z.object({
  id: idSchema,
  companyId: idSchema,
  name: z.string().min(1),
  address: z.string().min(1),
  city: z.string().min(1),
  state: z.string().length(2),
  zip: z.string().min(5),
  /** [lng, lat] centroid the boundary was generated around. */
  center: z.tuple([z.number(), z.number()]),
  boundary: polygonSchema,
  createdAt: timestampSchema,
})
export type Property = z.infer<typeof propertySchema>

export const zoneStatusSchema = z.enum(['ok', 'attention', 'broken', 'off'])
export type ZoneStatus = z.infer<typeof zoneStatusSchema>
export const ZONE_STATUSES = zoneStatusSchema.enum

export const zoneSchema = z.object({
  id: idSchema,
  companyId: idSchema,
  propertyId: idSchema,
  name: z.string().min(1),
  status: zoneStatusSchema,
  /** Geodesic area in square feet, computed from `polygon` at generation time. */
  areaSqFt: z.number().min(0),
  polygon: polygonSchema,
  createdAt: timestampSchema,
})
export type Zone = z.infer<typeof zoneSchema>

// ---------------------------------------------------------------------------
// Inspections
// ---------------------------------------------------------------------------

export const inspectionStatusSchema = z.enum(['pass', 'partial', 'fail'])
export type InspectionStatus = z.infer<typeof inspectionStatusSchema>

export const findingSeveritySchema = z.enum(['low', 'medium', 'high'])
export type FindingSeverity = z.infer<typeof findingSeveritySchema>

export const inspectionFindingSchema = z.object({
  id: idSchema,
  note: z.string(),
  severity: findingSeveritySchema,
  resolved: z.boolean(),
})
export type InspectionFinding = z.infer<typeof inspectionFindingSchema>

export const inspectionSchema = z.object({
  id: idSchema,
  companyId: idSchema,
  zoneId: idSchema,
  inspectorId: idSchema,
  date: timestampSchema,
  status: inspectionStatusSchema,
  notes: z.string(),
  findings: z.array(inspectionFindingSchema),
  /** Data-URL snapshots from the phone camera; omitted on seed records. */
  photos: z.array(z.string()).optional(),
})
export type Inspection = z.infer<typeof inspectionSchema>

// ---------------------------------------------------------------------------
// Work orders, parts, activity
// ---------------------------------------------------------------------------

export const workOrderStatusSchema = z.enum(['open', 'in_progress', 'closed'])
export type WorkOrderStatus = z.infer<typeof workOrderStatusSchema>

export const workOrderPartLineSchema = z.object({
  partId: idSchema,
  quantity: z.number().int().min(1),
})
export type WorkOrderPartLine = z.infer<typeof workOrderPartLineSchema>

export const workOrderSchema = z.object({
  id: idSchema,
  companyId: idSchema,
  zoneId: idSchema,
  createdById: idSchema,
  assignedToId: idSchema.optional(),
  status: workOrderStatusSchema,
  parts: z.array(workOrderPartLineSchema),
  /** Hours of labor billed on this order. */
  laborHours: z.number().min(0),
  /** USD per hour, carried on the order itself (rates change over time). */
  laborRate: z.number().min(0),
  notes: z.string(),
  createdAt: timestampSchema,
  closedAt: timestampSchema.optional(),
})
export type WorkOrder = z.infer<typeof workOrderSchema>

export const partSchema = z.object({
  id: idSchema,
  companyId: idSchema,
  name: z.string().min(1),
  sku: z.string().min(1),
  unitPrice: z.number().min(0),
  stock: z.number().int().min(0),
  category: z.string().min(1),
})
export type Part = z.infer<typeof partSchema>

export const activityActionSchema = z.enum([
  'zone_status_changed',
  'inspection_created',
  'work_order_created',
  'work_order_assigned',
  'work_order_closed',
  'part_stock_adjusted',
  'user_invited',
  'zone_edited',
])
export type ActivityAction = z.infer<typeof activityActionSchema>

export const activityEventSchema = z.object({
  id: idSchema,
  companyId: idSchema,
  userId: idSchema,
  action: activityActionSchema,
  entityId: idSchema.optional(),
  details: z.record(z.string(), z.unknown()).optional(),
  createdAt: timestampSchema,
})
export type ActivityEvent = z.infer<typeof activityEventSchema>
