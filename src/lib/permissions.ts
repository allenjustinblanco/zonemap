import type { User, UserRole } from '@/data/schema'

export type Permission =
  | 'users.manage'
  | 'zones.edit'
  | 'properties.manage'
  | 'workOrders.create'
  | 'workOrders.assign'
  | 'workOrders.close'
  | 'parts.adjustStock'
  | 'reports.view'
  | 'company.settings'

const OWNER: readonly Permission[] = [
  'users.manage',
  'zones.edit',
  'properties.manage',
  'workOrders.create',
  'workOrders.assign',
  'workOrders.close',
  'parts.adjustStock',
  'reports.view',
  'company.settings',
]

const MANAGER: readonly Permission[] = [
  'users.manage',
  'zones.edit',
  'properties.manage',
  'workOrders.create',
  'workOrders.assign',
  'workOrders.close',
  'parts.adjustStock',
  'reports.view',
]

const TECH: readonly Permission[] = [
  'zones.edit',
  'workOrders.create',
  'reports.view',
]

const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  owner: OWNER,
  manager: MANAGER,
  tech: TECH,
}

export function permissionsForRole(role: UserRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role]
}

export const ALL_PERMISSIONS: readonly Permission[] = OWNER

/**
 * Single source of truth for authorization. Inactive users are denied
 * everything regardless of role — the role matrix only applies to active users.
 */
export function can(user: User, permission: Permission): boolean {
  if (!user.active) return false
  return ROLE_PERMISSIONS[user.role].includes(permission)
}
