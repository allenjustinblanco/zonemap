import { format } from 'date-fns'
import * as turf from '@turf/turf'
import type {
  Feature,
  MultiPolygon,
  Polygon as GeoJsonPolygon,
} from 'geojson'
import type { Zone, ZoneStatus, Polygon } from '@/data/schema'
import { sqmToSqft } from '@/lib/geo'

/** Fixed [lng, lat] — geojson `Position` is a variable-length `number[]`. */
type LngLat = [number, number]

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

/** Leaflet Path options so fill/stroke do not depend on CSS beating SVG attributes. */
export function zonePathStyle(status: ZoneStatus, selected: boolean) {
  const fill = `var(--zone-${status})`
  return {
    className: zonePathClass(status, selected),
    color: selected ? 'var(--zone-selected)' : fill,
    fillColor: fill,
    fillOpacity: selected ? 0.65 : 0.45,
    weight: selected ? 3 : 2,
    fill: true,
    stroke: true,
  }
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
    if (filters.status !== undefined && zone.status !== filters.status)
      return false
    if (
      filters.propertyId !== undefined &&
      zone.propertyId !== filters.propertyId
    )
      return false
    if (
      query !== undefined &&
      query !== '' &&
      !zone.name.toLowerCase().includes(query)
    )
      return false
    return true
  })
}

/** Outer ring of a GeoJSON polygon, converted from [lng, lat] to Leaflet [lat, lng]. */
export function ringToLatLngs(polygon: Polygon): [number, number][] {
  return polygon.coordinates[0].map(([lng, lat]) => [lat, lng])
}

/** All rings of a GeoJSON polygon (outer + holes), converted from [lng, lat] to Leaflet [lat, lng]. */
export function polygonRingsToLatLngs(polygon: Polygon): [number, number][][] {
  return polygon.coordinates.map((ring) =>
    ring.map(([lng, lat]) => [lat, lng]),
  )
}

/** Outer ring of a zone polygon, converted from GeoJSON [lng, lat] to Leaflet [lat, lng]. */
export function polygonToLatLngs(zone: Zone): [number, number][] {
  return ringToLatLngs(zone.polygon)
}

/**
 * Leaflet [lat, lng] (or `{lat,lng}`) outer ring → GeoJSON Polygon in [lng, lat].
 * Closes the ring if the caller didn't.
 */
export function latLngsToPolygon(
  ring: Array<[number, number] | { lat: number; lng: number }>,
): Polygon {
  const coords: LngLat[] = ring.map((point) =>
    Array.isArray(point) ? [point[1], point[0]] : [point.lng, point.lat],
  )
  if (coords.length > 0) {
    const first = coords[0]
    const last = coords[coords.length - 1]
    if (first[0] !== last[0] || first[1] !== last[1]) {
      coords.push([first[0], first[1]])
    }
  }
  return { type: 'Polygon', coordinates: [coords] }
}

/** Pull a Polygon geometry out of a GeoJSON Feature (e.g. Leaflet `toGeoJSON()`). */
export function featureToPolygon(feature: {
  geometry?: { type: string; coordinates: number[][][] }
}): Polygon | null {
  if (feature.geometry?.type !== 'Polygon') return null
  const coordinates = feature.geometry.coordinates.map((ring) =>
    ring.map((pos) => [pos[0], pos[1]] as LngLat),
  )
  return { type: 'Polygon', coordinates }
}

/** Next unused `Zone N` name among zones already on the property. */
export function nextZoneName(existingOnProperty: Zone[]): string {
  const names = new Set(existingOnProperty.map((zone) => zone.name))
  let n = 1
  while (names.has(`Zone ${n}`)) n += 1
  return `Zone ${n}`
}

/**
 * Min/max corner covering every zone's outer ring, as
 * `[[minLat, minLng], [maxLat, maxLng]]` — the shape Leaflet's
 * `fitBounds` accepts. Null when there is nothing to fit.
 */
export function zonesBounds(
  zones: Zone[],
): [[number, number], [number, number]] | null {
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

/**
 * Geodesic area of a zone polygon in square feet, rounded to 2 decimals —
 * the same convention the seed data uses.
 */
export function zoneAreaSqft(polygon: Polygon): number {
  return Math.round(sqmToSqft(turf.area(toFeature(polygon))) * 100) / 100
}

export type ZoneValidation = { ok: true } | { ok: false; error: string }

export type ZoneGeometryResult =
  | { ok: true; polygon: Polygon }
  | { ok: false; error: string }

/** Overlap slivers smaller than this (m²) are clip noise, not a real overlap. */
const AREA_EPSILON = 1

function toFeature(geometry: Polygon) {
  return { type: 'Feature' as const, properties: {}, geometry }
}

function closeRing(ring: number[][]): LngLat[] {
  const coords: LngLat[] = ring.map((pos) => [pos[0], pos[1]])
  if (coords.length === 0) return coords
  const first = coords[0]
  const last = coords[coords.length - 1]
  if (first[0] !== last[0] || first[1] !== last[1]) {
    coords.push([first[0], first[1]])
  }
  return coords
}

function normalizePolygon(geometry: Polygon): Polygon {
  const coordinates = geometry.coordinates.map((ring) => closeRing(ring))
  const cleaned = turf.cleanCoords(
    toFeature({ type: 'Polygon', coordinates }),
  ) as { geometry: Polygon }
  return cleaned.geometry
}

function areaOutsideBoundary(candidate: Polygon, boundary: Polygon): number {
  const zone = toFeature(normalizePolygon(candidate))
  const site = toFeature(normalizePolygon(boundary))
  const buffered = turf.buffer(site, 2, { units: 'meters' })
  const container = buffered ?? site
  const outside = turf.difference(turf.featureCollection([zone, container]))
  if (outside === null) return 0
  return turf.area(outside)
}

/**
 * Validates a candidate zone polygon before it is committed:
 *  1. it must lie entirely inside the property boundary (area-based, so
 *     edge-sharing polygons don't false-negative the way `booleanWithin` does),
 *  2. it must not overlap any other zone in `existing` (the page passes
 *     same-property siblings; bbox prefilter, then an area check —
 *     edge-sharing counts as non-overlapping).
 *
 * `editingZoneId` excludes the zone being edited from the overlap check so a
 * drag that reshapes a zone never conflicts with its own previous geometry.
 */
export function validateZone(
  candidate: Polygon,
  boundary: Polygon,
  existing: Zone[],
  editingZoneId?: string,
): ZoneValidation {
  const candidateArea = turf.area(toFeature(normalizePolygon(candidate)))
  const outside = areaOutsideBoundary(candidate, boundary)
  const slack = Math.max(AREA_EPSILON, candidateArea * 1e-4)
  if (outside > slack) {
    return { ok: false, error: 'Zone must be inside the property boundary.' }
  }

  const candidateBbox = turf.bbox(toFeature(candidate))
  for (const zone of existing) {
    if (zone.id === editingZoneId) continue
    const zonePolygon = zone.polygon
    const zoneBbox = turf.bbox(toFeature(zonePolygon))
    // Rough prefilter: skip the expensive intersect when the boxes are apart.
    if (
      candidateBbox[0] > zoneBbox[2] ||
      zoneBbox[0] > candidateBbox[2] ||
      candidateBbox[1] > zoneBbox[3] ||
      zoneBbox[1] > candidateBbox[3]
    ) {
      continue
    }
    const overlap = turf.intersect(
      turf.featureCollection([toFeature(candidate), toFeature(zonePolygon)]),
    )
    if (overlap !== null && turf.area(overlap) >= AREA_EPSILON) {
      return { ok: false, error: `Zone overlaps "${zone.name}".` }
    }
  }

  return { ok: true }
}

function toPolygonRings(rings: number[][][]): Polygon {
  return {
    type: 'Polygon',
    coordinates: rings.map((ring) => ring.map((pos) => [pos[0], pos[1]] as LngLat)),
  }
}

/**
 * Converts a Polygon or MultiPolygon GeoJSON geometry into a single Polygon.
 * When a MultiPolygon is produced, picks the piece with the largest overlap
 * with `preferredPolygon` (if provided and overlapping), else the largest piece.
 */
function pickLargestPolygon(
  geometry: GeoJsonPolygon | MultiPolygon,
  preferredPolygon?: Polygon,
): Polygon | null {
  if (geometry.type === 'Polygon') {
    return toPolygonRings(geometry.coordinates)
  }
  const pieces = geometry.coordinates.map((rings) => toPolygonRings(rings))
  if (pieces.length === 0) return null

  if (preferredPolygon !== undefined) {
    const preferredFeature = toFeature(normalizePolygon(preferredPolygon))
    let bestOverlapPiece: Polygon | null = null
    let bestOverlapArea = 0
    for (const piece of pieces) {
      const overlap = turf.intersect(
        turf.featureCollection([toFeature(piece), preferredFeature]),
      )
      const area = overlap === null ? 0 : turf.area(overlap)
      if (area > bestOverlapArea) {
        bestOverlapArea = area
        bestOverlapPiece = piece
      }
    }
    if (bestOverlapPiece !== null) return bestOverlapPiece
  }

  let bestPiece = pieces[0]
  let bestArea = turf.area(toFeature(bestPiece))
  for (let i = 1; i < pieces.length; i++) {
    const area = turf.area(toFeature(pieces[i]))
    if (area > bestArea) {
      bestArea = area
      bestPiece = pieces[i]
    }
  }
  return bestPiece
}

/**
 * Expands a zone to fill all remaining open space inside `boundary` after
 * subtracting every sibling zone in `existing` (excluding `editingZoneId`).
 */
export function fillRemainingBoundary(
  boundary: Polygon,
  existing: Zone[],
  editingZoneId?: string,
): ZoneGeometryResult {
  let remaining: Feature<GeoJsonPolygon | MultiPolygon> | null = toFeature(
    normalizePolygon(boundary),
  )
  for (const zone of existing) {
    if (zone.id === editingZoneId) continue
    if (remaining === null) break
    remaining = turf.difference(
      turf.featureCollection([
        remaining,
        toFeature(normalizePolygon(zone.polygon)),
      ]),
    )
  }
  if (remaining === null || turf.area(remaining) < AREA_EPSILON) {
    return { ok: false, error: 'No open space remains inside the boundary.' }
  }
  const editingZone =
    editingZoneId === undefined
      ? undefined
      : existing.find((zone) => zone.id === editingZoneId)
  const preferred =
    editingZone === undefined
      ? undefined
      : normalizePolygon(editingZone.polygon)
  const polygon = pickLargestPolygon(remaining.geometry, preferred)
  if (polygon === null || turf.area(toFeature(polygon)) < AREA_EPSILON) {
    return { ok: false, error: 'No open space remains inside the boundary.' }
  }
  return { ok: true, polygon: normalizePolygon(polygon) }
}

/**
 * Clips a candidate zone polygon to `boundary` and subtracts every sibling
 * zone in `existing` (excluding `editingZoneId`).
 */
export function clipZoneToAvailable(
  candidate: Polygon,
  boundary: Polygon,
  existing: Zone[],
  editingZoneId?: string,
): ZoneGeometryResult {
  let remaining: Feature<GeoJsonPolygon | MultiPolygon> | null = turf.intersect(
    turf.featureCollection([
      toFeature(normalizePolygon(candidate)),
      toFeature(normalizePolygon(boundary)),
    ]),
  )
  for (const zone of existing) {
    if (zone.id === editingZoneId) continue
    if (remaining === null) break
    remaining = turf.difference(
      turf.featureCollection([
        remaining,
        toFeature(normalizePolygon(zone.polygon)),
      ]),
    )
  }
  if (remaining === null || turf.area(remaining) < AREA_EPSILON) {
    return {
      ok: false,
      error: 'No space left after clipping to the boundary and other zones.',
    }
  }
  const polygon = pickLargestPolygon(remaining.geometry)
  if (polygon === null || turf.area(toFeature(polygon)) < AREA_EPSILON) {
    return {
      ok: false,
      error: 'No space left after clipping to the boundary and other zones.',
    }
  }
  return { ok: true, polygon: normalizePolygon(polygon) }
}
