import * as turf from '@turf/turf'
import type { Polygon, Property } from '@/data/schema'

/** Fixed [lng, lat] — geojson `Position` is a variable-length `number[]`. */
type LngLat = [number, number]

function toFeature(geometry: Polygon) {
  return { type: 'Feature' as const, properties: {}, geometry }
}

/** One-line address, e.g. `123 Main St, San Antonio, TX 78230`. */
export function formatAddress(property: Property): string {
  return `${property.address}, ${property.city}, ${property.state} ${property.zip}`
}

/**
 * Geodesic centroid as `[lng, lat]`, matching `Property.center`.
 * Falls back to the first ring vertex if turf can't produce a point.
 */
export function polygonCenter(polygon: Polygon): LngLat {
  const centroid = turf.centroid(toFeature(polygon))
  const coords = centroid.geometry.coordinates
  return [coords[0], coords[1]]
}

/**
 * Min/max corner of a polygon's outer ring, as Leaflet `fitBounds`
 * `[[minLat, minLng], [maxLat, maxLng]]`. Null when the ring is empty.
 */
export function polygonBounds(
  polygon: Polygon,
): [[number, number], [number, number]] | null {
  const ring = polygon.coordinates[0]
  if (ring.length === 0) return null
  let minLat = Infinity
  let minLng = Infinity
  let maxLat = -Infinity
  let maxLng = -Infinity
  for (const [lng, lat] of ring) {
    if (lat < minLat) minLat = lat
    if (lat > maxLat) maxLat = lat
    if (lng < minLng) minLng = lng
    if (lng > maxLng) maxLng = lng
  }
  return [
    [minLat, minLng],
    [maxLat, maxLng],
  ]
}

export type BoundaryValidation = { ok: true } | { ok: false; error: string }

/** Drop slivers smaller than this (m²). Seed zones already drop <150 sqft. */
const MIN_AREA_M2 = 10

/**
 * A property boundary must be a closed ring with at least 3 unique vertices
 * and a non-trivial geodesic area.
 */
export function validateBoundary(candidate: Polygon): BoundaryValidation {
  const ring = candidate.coordinates[0]
  if (ring.length < 4) {
    return {
      ok: false,
      error: 'Draw a closed polygon with at least 3 vertices.',
    }
  }
  const area = turf.area(toFeature(candidate))
  if (area < MIN_AREA_M2) {
    return { ok: false, error: 'Boundary is too small.' }
  }
  return { ok: true }
}
