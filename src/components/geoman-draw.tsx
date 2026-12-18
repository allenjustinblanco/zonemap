import { useEffect, useRef, type RefObject } from 'react'
import { useMap } from 'react-leaflet'
import type { Layer, Polygon as LeafletPolygon } from 'leaflet'
import type { Polygon } from '@/data/schema'
import '@/lib/geoman-shim'
import '@geoman-io/leaflet-geoman-free'
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css'
import { featureToPolygon } from '@/lib/zones'

function layerToPolygon(layer: Layer): Polygon | null {
  if (!('toGeoJSON' in layer) || typeof layer.toGeoJSON !== 'function')
    return null
  // Pass `false` so Leaflet keeps full float64 precision instead of rounding
  // to 6 decimal places (~0.11m), which shifts shared edges into neighbors.
  const feature = (
    layer.toGeoJSON as (precision?: number | false) => {
      geometry?: { type: string; coordinates: number[][][] }
    }
  )(false)
  const polygon = featureToPolygon(feature)
  if (polygon === null) return null
  const ring = polygon.coordinates[0]
  if (ring.length > 0) {
    const first = ring[0]
    const last = ring[ring.length - 1]
    if (first[0] !== last[0] || first[1] !== last[1]) {
      ring.push([first[0], first[1]])
    }
  }
  return polygon
}

type GeomanDrawProps = {
  /** When true, polygon draw is armed; finish by closing the ring. */
  drawing: boolean
  /** Layer id currently in vertex-edit mode. */
  editingId: string | null
  /** Bumped when an edited layer is remounted so vertex editing re-attaches. */
  layerRevision?: number
  layersRef: RefObject<Record<string, LeafletPolygon>>
  onDrawn: (polygon: Polygon) => void
}

/**
 * Bridges Leaflet-Geoman onto a react-leaflet map. Draw/edit are driven by
 * props (no Geoman toolbar) so the chrome stays the app's own buttons.
 */
export function GeomanDraw({
  drawing,
  editingId,
  layerRevision,
  layersRef,
  onDrawn,
}: GeomanDrawProps) {
  const map = useMap()
  const onDrawnRef = useRef(onDrawn)
  useEffect(() => {
    onDrawnRef.current = onDrawn
  }, [onDrawn])

  useEffect(() => {
    if (!drawing) {
      map.pm.disableDraw()
      return
    }
    map.pm.enableDraw('Polygon', {
      snappable: true,
      allowSelfIntersection: false,
    })
    const onCreate = (event: { layer: Layer }) => {
      const polygon = layerToPolygon(event.layer)
      map.removeLayer(event.layer)
      if (polygon !== null) onDrawnRef.current(polygon)
    }
    map.on('pm:create', onCreate)
    return () => {
      map.off('pm:create', onCreate)
      map.pm.disableDraw()
    }
  }, [map, drawing])

  useEffect(() => {
    if (editingId === null) return
    const layer = layersRef.current[editingId]
    if (layer === undefined) return
    layer.pm.enable({
      allowSelfIntersection: false,
      snappable: true,
      draggable: false,
    })
    return () => {
      layer.pm.disable()
    }
  }, [editingId, layersRef, layerRevision])

  return null
}

export function readPolygonFromLayer(layer: LeafletPolygon): Polygon | null {
  return layerToPolygon(layer)
}
