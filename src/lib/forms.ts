import { z } from 'zod'
import {
  findingSeveritySchema,
  inspectionStatusSchema,
  userRoleSchema,
} from '@/data/schema'

export type FormParse<T> =
  | { ok: true; data: T }
  | { ok: false; error: string }

export function parseForm<T>(
  schema: z.ZodType<T>,
  value: unknown,
): FormParse<T> {
  const result = schema.safeParse(value)
  if (result.success) return { ok: true, data: result.data }
  return {
    ok: false,
    error: result.error.issues[0]?.message ?? 'Invalid input.',
  }
}

const required = (label: string) =>
  z.string().trim().min(1, `${label} is required.`)

export const searchQuerySchema = z.string().max(200, 'Search is too long.')

export const zoneNameSchema = z.object({
  name: required('Zone name'),
})

export const propertyFieldsSchema = z.object({
  name: required('Name'),
  address: required('Address'),
  city: required('City'),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'State must be a 2-letter code.'),
  zip: z
    .string()
    .trim()
    .regex(/^\d{5}(-\d{4})?$/, 'ZIP must be 5 digits or ZIP+4.'),
})

export const inspectionFormSchema = z.object({
  zoneId: z.uuid('Pick a zone.'),
  status: inspectionStatusSchema,
  notes: z.string(),
})

export const findingNoteSchema = z.object({
  note: required('Finding note'),
  severity: findingSeveritySchema,
})

export const inspectionPhotoSchema = z
  .string()
  .startsWith('data:image/', 'Photo must be an image.')

export const workOrderCreateSchema = z.object({
  zoneId: z.uuid('Pick a zone.'),
  notes: z.string(),
})

export const workOrderAssignSchema = z.object({
  assignedToId: z.uuid('Pick a teammate.'),
})

export const workOrderPartQtySchema = z.object({
  partId: z.uuid('Pick a part.'),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1.'),
})

export const laborHoursSchema = z.object({
  laborHours: z.coerce.number().min(0, 'Hours must be 0 or more.'),
})

export const partFormSchema = z.object({
  name: required('Name'),
  sku: required('SKU'),
  category: required('Category'),
  unitPrice: z.coerce.number().min(0, 'Price must be 0 or more.'),
  stock: z.coerce.number().int().min(0, 'Stock must be 0 or more.'),
})

export const stockDeltaSchema = z.object({
  delta: z.coerce
    .number()
    .int('Enter a non-zero integer.')
    .refine((n) => n !== 0, 'Enter a non-zero integer.'),
})

export const teamInviteSchema = z.object({
  name: required('Name'),
  email: z.email('Enter a valid email.'),
  role: userRoleSchema,
})

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.')
  .or(z.literal(''))

export const reportScopeFormSchema = z
  .object({
    propertyId: z.uuid().or(z.literal('')),
    from: isoDate,
    to: isoDate,
  })
  .refine(
    (value) =>
      value.from === '' || value.to === '' || value.from <= value.to,
    { message: 'From date must be on or before To date.', path: ['from'] },
  )
