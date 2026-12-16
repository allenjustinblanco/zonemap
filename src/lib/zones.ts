import { format } from 'date-fns'
import type { Zone, ZoneStatus } from '@/data/schema'

/** Human label for a zone status, used in chips, badges and detail panels. */
export function statusLabel(status: ZoneStatus): string {
  switch (status) {
    case 'ok':
      return 'OK'
    case 'attention':
      return 'Attention'
    case 'broken':
      return 'Broken'
    case 'off':
      return 'Off'
  }
}

/**
 * Leaflet path class for a zone polygon. Selection is layered on top so the
 * status colour stays intact and the selected state just adds a stronger
 * stroke (see the `zone-path-*` classes in index.css).
 */
export function zonePathClass(status: ZoneStatus, selected: boolean): string {
  const base = `zone-path-${status}`
  return selected ? `${base} zone-path-selected` : base
}

export type ZoneFilters = {
  status?: ZoneStatus
  propertyId?: string
  /** Case-insensitive substring match on the zone name. */
  query?: string
}

/** Applies all provided filters; preserves input order. */
export function filterZones(zones: Zone[], filters: ZoneFilters): Zone[] {
  const query = filters.query?.trim().toLowerCase()
  return zones.filter((zone) => {
    if (filters.status !== undefined && zone.status !== filters.status) return false
    if (filters.propertyId !== undefined && zone.propertyId !== filters.propertyId) return false
    if (query !== undefined && query !== '' && !zone.name.toLowerCase().includes(query)) return false
    return true
  })
}

/** Outer ring of a zone polygon, converted from GeoJSON [lng, lat] to Leaflet [lat, lng]. */
export function polygonToLatLngs(zone: Zone): [number, number][] {
  return zone.polygon.coordinates[0].map(([lng, lat]) => [lat, lng])
}

/**
 * Min/max corner covering every zone's outer ring, as
 * `[[minLat, minLng], [maxLat, maxLng]]` — the shape Leaflet's
 * `fitBounds` accepts. Null when there is nothing to fit.
 */
export function zonesBounds(zones: Zone[]): [[number, number], [number, number]] | null {
  if (zones.length === 0) return null
  let minLat = Infinity
  let minLng = Infinity
  let maxLat = -Infinity
  let maxLng = -Infinity
  for (const zone of zones) {
    for (const [lng, lat] of zone.polygon.coordinates[0]) {
      if (lat < minLat) minLat = lat
      if (lat > maxLat) maxLat = lat
      if (lng < minLng) minLng = lng
      if (lng > maxLng) maxLng = lng
    }
  }
  return [
    [minLat, minLng],
    [maxLat, maxLng],
  ]
}

/** ISO timestamp to a display date, e.g. `Dec 15, 2026`. */
export function formatDate(iso: string): string {
  return format(new Date(iso), 'MMM d, yyyy')
}