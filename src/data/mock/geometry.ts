import * as turf from '@turf/turf'
import type { MultiPolygon } from 'geojson'
import type { Polygon } from '@/data/schema'
import { sqmToSqft } from '@/lib/geo'

/** Fixed [lng, lat] tuple. geojson's Position is a variable-length number[]
 *  and is NOT assignable to turf's fixed tuple parameters, so geometry code
 *  uses this local tuple type instead. */
type LngLat = [number, number]

/**
 * Deterministic PRNG (mulberry32). Geometry generation uses this instead of
 * faker so polygon shapes are reproducible per (seed, index) independent of
 * the faker stream consumed by the rest of the world.
 */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const METERS_PER_DEGREE_LAT = 111_320

export interface BoundaryOptions {
  /** Number of ring vertices (default 24). */
  vertices?: number
  /** Base radius in meters (default 150). */
  radiusM?: number
  /** Fractional radius jitter, e.g. 0.15 = ±15% (default 0.15). */
  jitter?: number
}

/**
 * Radial-jitter polygon around `center` ([lng, lat]). Each vertex sits at
 * angle 2πi/n with radius `radiusM * (1 ± jitter)`. Ring is closed and
 * wound counter-clockwise (RFC 7946 exterior order).
 */
export function makeBoundary(
  center: [number, number],
  rng: () => number,
  options: BoundaryOptions = {},
): Polygon {
  const { vertices = 24, radiusM = 150, jitter = 0.15 } = options
  const [lng, lat] = center
  const metersPerDegLng =
    METERS_PER_DEGREE_LAT * Math.cos((lat * Math.PI) / 180)
  const ring: LngLat[] = []
  for (let i = 0; i < vertices; i++) {
    const angle = (2 * Math.PI * i) / vertices
    const r = radiusM * (1 + (rng() * 2 - 1) * jitter)
    ring.push([
      lng + (r * Math.cos(angle)) / metersPerDegLng,
      lat + (r * Math.sin(angle)) / METERS_PER_DEGREE_LAT,
    ])
  }
  ring.push([ring[0][0], ring[0][1]]) // close the ring
  return { type: 'Polygon', coordinates: [ring] }
}

function rectRing(
  west: number,
  south: number,
  width: number,
  height: number,
): LngLat[] {
  return [
    [west, south],
    [west + width, south],
    [west + width, south + height],
    [west, south + height],
    [west, south],
  ]
}

function featureOf(geometry: Polygon) {
  return { type: 'Feature' as const, properties: {}, geometry }
}

/** Largest piece of a MultiPolygon by geodesic area, as a Polygon. */
function largestPiece(multi: MultiPolygon): Polygon {
  // geojson's Position is a variable-length number[] that will not assign to a
  // fixed tuple; generated coordinates are always [lng, lat] pairs, so view
  // them as such.
  const polygons = multi.coordinates as LngLat[][][]
  let best: LngLat[][] = polygons[0]
  let bestArea = -1
  for (const coords of polygons) {
    const area = turf.area(featureOf({ type: 'Polygon', coordinates: coords }))
    if (area > bestArea) {
      bestArea = area
      best = coords
    }
  }
  return { type: 'Polygon', coordinates: best }
}

export interface ZoneCell {
  /** Grid label, e.g. "A1" (letter = column, number = row). */
  name: string
  polygon: Polygon
  areaSqFt: number
}

/**
 * Split `boundary` into a rows×cols grid clipped to the boundary.
 *
 * `turf.intersect` is always called with exactly 2 features (cell, boundary):
 * with ≥3 features it would compute the common intersection of ALL inputs.
 * It returns a Feature with empty properties on a non-empty intersection and
 * `null` when the cell is disjoint from (or merely edge-sharing with) the
 * boundary. Cells smaller than `minAreaSqFt` are dropped as slivers;
 * MultiPolygon results are normalized to their largest piece.
 *
 * Row 0 is the southern edge; labels run A1..{letter}{row+1} per cell.
 */
export function splitZones(
  boundary: Polygon,
  rows: number,
  cols: number,
  minAreaSqFt = 150,
): ZoneCell[] {
  const ring = boundary.coordinates[0]
  let minLng = Infinity
  let maxLng = -Infinity
  let minLat = Infinity
  let maxLat = -Infinity
  for (const [lng, lat] of ring) {
    if (lng < minLng) minLng = lng
    if (lng > maxLng) maxLng = lng
    if (lat < minLat) minLat = lat
    if (lat > maxLat) maxLat = lat
  }
  const cellWidth = (maxLng - minLng) / cols
  const cellHeight = (maxLat - minLat) / rows
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  const cells: ZoneCell[] = []

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cell: Polygon = {
        type: 'Polygon',
        coordinates: [
          rectRing(
            minLng + col * cellWidth,
            minLat + row * cellHeight,
            cellWidth,
            cellHeight,
          ),
        ],
      }
      const intersection = turf.intersect(
        turf.featureCollection([featureOf(cell), featureOf(boundary)]),
      )
      if (intersection == null) continue // disjoint or edge-only contact
      const geometry = intersection.geometry as Polygon | MultiPolygon
      const piece =
        geometry.type === 'MultiPolygon' ? largestPiece(geometry) : geometry
      const areaSqFt = sqmToSqft(turf.area(featureOf(piece)))
      if (areaSqFt < minAreaSqFt) continue // sliver
      cells.push({
        name: `${letters[col]}${row + 1}`,
        polygon: piece,
        areaSqFt,
      })
    }
  }
  return cells
}
