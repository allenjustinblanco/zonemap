import { ArrowLeft } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Polygon as LeafletPolygon } from 'leaflet'
import { MapContainer, Polygon, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import '@/lib/geoman-shim'
import '@geoman-io/leaflet-geoman-free'
import {
  zoneStatusSchema,
  type Polygon as ZonePolygon,
  type Zone,
  type ZoneStatus,
} from '@/data/schema'
import {
  useCurrentUser,
  useProperties,
  useSaveZone,
  useZones,
} from '@/data/hooks'
import { useAuthStore } from '@/lib/auth-store'
import { sqftToAcres } from '@/lib/geo'
import { can } from '@/lib/permissions'
import {
  filterZones,
  formatDate,
  nextZoneName,
  polygonToLatLngs,
  ringToLatLngs,
  statusLabel,
  validateZone,
  zoneAreaSqft,
  zonePathClass,
  zonesBounds,
} from '@/lib/zones'
import { GeomanDraw, readPolygonFromLayer } from '@/components/geoman-draw'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { SEARCH } from '@/lib/ui'

/** All zone statuses as an ordered list, for the filter chips. */
const ALL_STATUSES = Object.values(zoneStatusSchema.enum)

/** Status badge classes — theme colors only, mapped from `--zone-*` vars. */
const badgeClasses: Record<ZoneStatus, string> = {
  ok: 'bg-zone-ok/15 text-zone-ok',
  attention: 'bg-zone-attention/15 text-zone-attention',
  broken: 'bg-zone-broken/15 text-zone-broken',
  off: 'bg-zone-off/15 text-zone-off',
}

/** Fits the view to the filtered zones and keeps the map sized to its box. */
function MapBridge({
  bounds,
}: {
  bounds: [[number, number], [number, number]] | null
}) {
  const map = useMap()

  // The detail panel opening/closing resizes the container without a window
  // resize event — Leaflet only reacts to the latter, so observe the box.
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])

  useEffect(() => {
    if (bounds !== null) {
      map.fitBounds(bounds, { padding: [24, 24] })
    }
  }, [map, bounds])

  return null
}

function propertyBounds(
  boundary: ZonePolygon,
): [[number, number], [number, number]] | null {
  return zonesBounds([
    {
      polygon: boundary,
    } as Zone,
  ])
}

export function ZonesPage() {
  const companyId = useAuthStore((s) => s.session?.companyId ?? '')
  const { user } = useCurrentUser()
  const zonesQuery = useZones(companyId)
  const propertiesQuery = useProperties(companyId)
  const saveZone = useSaveZone(companyId)

  const canEdit = user !== undefined && can(user, 'zones.edit')

  const [statusFilter, setStatusFilter] = useState<ZoneStatus | undefined>()
  const [propertyId, setPropertyId] = useState<string | undefined>()
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [drawing, setDrawing] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')
  const [layerRevision, setLayerRevision] = useState(0)

  const layersRef = useRef<Record<string, LeafletPolygon>>({})

  // Stable identity while the query is loading so downstream memos don't churn.
  const zones = useMemo(() => zonesQuery.data ?? [], [zonesQuery.data])
  const properties = useMemo(
    () =>
      [...(propertiesQuery.data ?? [])].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    [propertiesQuery.data],
  )
  const filtered = useMemo(
    () => filterZones(zones, { status: statusFilter, query, propertyId }),
    [zones, statusFilter, query, propertyId],
  )
  const selectedProperty = properties.find(
    (property) => property.id === propertyId,
  )
  const bounds = useMemo(() => {
    const fromZones = zonesBounds(filtered)
    if (fromZones !== null) return fromZones
    if (selectedProperty !== undefined)
      return propertyBounds(selectedProperty.boundary)
    return null
  }, [filtered, selectedProperty])

  const selected = zones.find((zone) => zone.id === selectedId) ?? null
  const selectedZoneProperty = selected
    ? properties.find((property) => property.id === selected.propertyId)
    : undefined

  const selectZone = (id: string | null) => {
    setSelectedId(id)
    setEditingId(null)
    setDrawing(false)
    setError(null)
    const zone = id === null ? undefined : zones.find((item) => item.id === id)
    setDraftName(zone?.name ?? '')
  }

  const handleDrawn = (polygon: ZonePolygon) => {
    setDrawing(false)
    if (selectedProperty === undefined) {
      setError('Select a property before drawing a zone.')
      return
    }
    const siblings = zones.filter(
      (zone) => zone.propertyId === selectedProperty.id,
    )
    const result = validateZone(polygon, selectedProperty.boundary, siblings)
    if (!result.ok) {
      setError(result.error)
      return
    }
    const zone: Zone = {
      id: crypto.randomUUID(),
      companyId,
      propertyId: selectedProperty.id,
      name: nextZoneName(siblings),
      status: 'ok',
      areaSqFt: zoneAreaSqft(polygon),
      polygon,
      createdAt: new Date().toISOString(),
    }
    void saveZone.mutateAsync({ kind: 'create', zone }).then(
      (saved) => {
        setError(null)
        setSelectedId(saved.id)
        setDraftName(saved.name)
        setEditingId(null)
      },
      (reason: unknown) => {
        setError(
          reason instanceof Error ? reason.message : 'Could not save zone.',
        )
      },
    )
  }

  const handleSaveShape = () => {
    if (selected === null || selectedZoneProperty === undefined) return
    const layer = layersRef.current[selected.id]
    if (layer === undefined) return
    const polygon = readPolygonFromLayer(layer)
    if (polygon === null) {
      setError('Could not read the edited shape.')
      return
    }
    const siblings = zones.filter(
      (zone) => zone.propertyId === selected.propertyId,
    )
    const result = validateZone(
      polygon,
      selectedZoneProperty.boundary,
      siblings,
      selected.id,
    )
    if (!result.ok) {
      setError(result.error)
      return
    }
    void saveZone
      .mutateAsync({
        kind: 'update',
        id: selected.id,
        patch: { polygon, areaSqFt: zoneAreaSqft(polygon) },
      })
      .then(
        () => {
          setError(null)
          setEditingId(null)
          setLayerRevision((n) => n + 1)
        },
        (reason: unknown) => {
          setError(
            reason instanceof Error ? reason.message : 'Could not save zone.',
          )
        },
      )
  }

  const handleCancelEdit = () => {
    setEditingId(null)
    setError(null)
    setLayerRevision((n) => n + 1)
  }

  const handleSaveName = () => {
    if (selected === null) return
    const name = draftName.trim()
    if (name.length === 0) {
      setError('Zone name is required.')
      return
    }
    if (name === selected.name) return
    void saveZone
      .mutateAsync({ kind: 'update', id: selected.id, patch: { name } })
      .then(
        () => setError(null),
        (reason: unknown) => {
          setError(
            reason instanceof Error ? reason.message : 'Could not save name.',
          )
        },
      )
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search zones…"
          aria-label="Search zones by name"
          className={SEARCH}
        />
        <select
          value={propertyId ?? ''}
          onChange={(event) => {
            const value = event.target.value
            setPropertyId(value === '' ? undefined : value)
            setDrawing(false)
            setEditingId(null)
          }}
          aria-label="Filter by property"
          className={`${SEARCH} md:max-w-56`}
        >
          <option value="">All properties</option>
          {properties.map((property) => (
            <option key={property.id} value={property.id}>
              {property.name}
            </option>
          ))}
        </select>
        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Filter by status"
        >
          <Button
            size="sm"
            variant={statusFilter === undefined ? 'default' : 'outline'}
            onClick={() => setStatusFilter(undefined)}
          >
            All
          </Button>
          {ALL_STATUSES.map((status) => (
            <Button
              key={status}
              size="sm"
              variant={statusFilter === status ? 'default' : 'outline'}
              onClick={() =>
                setStatusFilter(statusFilter === status ? undefined : status)
              }
            >
              {statusLabel(status)}
            </Button>
          ))}
        </div>
        {canEdit && (
          <Button
            size="sm"
            variant={drawing ? 'default' : 'outline'}
            disabled={
              propertyId === undefined ||
              editingId !== null ||
              saveZone.isPending
            }
            onClick={() => {
              setError(null)
              setDrawing((on) => !on)
            }}
            title={
              propertyId === undefined
                ? 'Select a property first'
                : 'Draw a new zone'
            }
          >
            {drawing ? 'Cancel draw' : 'Draw zone'}
          </Button>
        )}
        <span className="ml-auto text-xs text-muted-foreground">
          {zonesQuery.isPending
            ? 'Loading…'
            : zonesQuery.isError
              ? 'Could not load zones.'
              : filtered.length === 0
                ? 'No zones match.'
                : `${filtered.length} of ${zones.length} zones`}
        </span>
        {error && <p className="w-full text-sm text-destructive">{error}</p>}
        {drawing && (
          <p className="w-full text-xs text-muted-foreground">
            Click the map to place vertices. Click the first point to close the
            polygon.
          </p>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <MapContainer
          center={[29.76, -98.5]}
          zoom={8}
          className="h-[42vh] w-full md:h-auto md:flex-1"
          aria-label="Zone map"
        >
          <TileLayer
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            attribution="Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics"
            maxZoom={19}
          />
          <MapBridge bounds={bounds} />
          {canEdit && (
            <GeomanDraw
              drawing={drawing}
              editingId={editingId}
              layersRef={layersRef}
              onDrawn={handleDrawn}
            />
          )}
          {selectedProperty && (
            <Polygon
              positions={ringToLatLngs(selectedProperty.boundary)}
              pathOptions={{ className: 'property-boundary', pmIgnore: true }}
              interactive={false}
            />
          )}
          {filtered.map((zone) => {
            const isSelected = zone.id === selectedId
            return (
              <Polygon
                // Leaflet reads `className` only when the path is created, so
                // remount on selection change to swap the stroke styles. Bump
                // `layerRevision` after a cancelled edit so vertices snap back.
                key={`${zone.id}:${isSelected ? 'sel' : 'unsel'}:${layerRevision}`}
                ref={(layer) => {
                  if (layer) layersRef.current[zone.id] = layer
                  else delete layersRef.current[zone.id]
                }}
                positions={polygonToLatLngs(zone)}
                pathOptions={{
                  className: zonePathClass(zone.status, isSelected),
                  pmIgnore: !canEdit,
                }}
                eventHandlers={{
                  click: () => {
                    if (editingId !== null) return
                    selectZone(selectedId === zone.id ? null : zone.id)
                  },
                }}
              />
            )
          })}
        </MapContainer>

        {selected && (
          <aside className="flex max-h-[58vh] w-full shrink-0 flex-col gap-3 overflow-y-auto border-t border-border bg-background p-4 md:max-h-none md:w-80 md:border-t-0 md:border-l">
            <button
              type="button"
              className="text-muted-foreground inline-flex min-h-11 items-center gap-2 self-start text-sm md:hidden"
              onClick={() => selectZone(null)}
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <div className="flex items-start justify-between gap-2">
              {canEdit ? (
                <input
                  value={draftName}
                  onChange={(event) => setDraftName(event.target.value)}
                  onBlur={handleSaveName}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.currentTarget.blur()
                    }
                  }}
                  aria-label="Zone name"
                  className="h-8 min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 text-lg font-semibold tracking-tight outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                />
              ) : (
                <h2 className="text-lg font-semibold tracking-tight">
                  {selected.name}
                </h2>
              )}
              <span
                className={cn(
                  'inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium',
                  badgeClasses[selected.status],
                )}
              >
                {statusLabel(selected.status)}
              </span>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">Property</dt>
              <dd>{selectedZoneProperty?.name ?? '—'}</dd>
              <dt className="text-muted-foreground">Area</dt>
              <dd>{sqftToAcres(selected.areaSqFt).toFixed(2)} acres</dd>
              <dt className="text-muted-foreground">Created</dt>
              <dd>{formatDate(selected.createdAt)}</dd>
            </dl>
            {canEdit && (
              <div className="flex flex-wrap gap-2">
                {editingId === selected.id ? (
                  <>
                    <Button
                      size="sm"
                      onClick={handleSaveShape}
                      disabled={saveZone.isPending}
                    >
                      Save shape
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleCancelEdit}
                    >
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={drawing}
                    onClick={() => {
                      setError(null)
                      setPropertyId(selected.propertyId)
                      setEditingId(selected.id)
                    }}
                  >
                    Edit shape
                  </Button>
                )}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}
