import type { Inspection, InspectionStatus, ZoneStatus } from '@/data/schema'

export function inspectionStatusLabel(status: InspectionStatus): string {
  switch (status) {
    case 'pass':
      return 'Pass'
    case 'partial':
      return 'Partial'
    case 'fail':
      return 'Fail'
  }
}

/** Maps an inspection outcome onto a zone status (does not touch `off`). */
export function zoneStatusFromInspection(status: InspectionStatus): ZoneStatus {
  switch (status) {
    case 'pass':
      return 'ok'
    case 'partial':
      return 'attention'
    case 'fail':
      return 'broken'
  }
}

export type InspectionFilters = {
  status?: InspectionStatus
  zoneId?: string
  propertyId?: string
  query?: string
}

export function filterInspections(
  inspections: Inspection[],
  filters: InspectionFilters,
  zoneNameById: ReadonlyMap<string, string>,
  zonePropertyById?: ReadonlyMap<string, string>,
): Inspection[] {
  const query = filters.query?.trim().toLowerCase()
  return inspections.filter((inspection) => {
    if (filters.status !== undefined && inspection.status !== filters.status)
      return false
    if (filters.zoneId !== undefined && inspection.zoneId !== filters.zoneId)
      return false
    if (
      filters.propertyId !== undefined &&
      zonePropertyById?.get(inspection.zoneId) !== filters.propertyId
    ) {
      return false
    }
    if (query !== undefined && query !== '') {
      const zoneName = zoneNameById.get(inspection.zoneId) ?? ''
      const hay = `${zoneName} ${inspection.notes}`.toLowerCase()
      if (!hay.includes(query)) return false
    }
    return true
  })
}
