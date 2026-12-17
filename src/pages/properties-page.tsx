import { ArrowLeft } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Polygon as LeafletPolygon } from 'leaflet'
import { MapContainer, Polygon, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import '@/lib/geoman-shim'
import '@geoman-io/leaflet-geoman-free'
import type { Polygon as GeoPolygon, Property } from '@/data/schema'
import {
  useCurrentUser,
  useProperties,
  useSaveProperty,
  useZones,
} from '@/data/hooks'
import { useAuthStore } from '@/lib/auth-store'
import { sqftToAcres } from '@/lib/geo'
import { can } from '@/lib/permissions'
import {
  formatAddress,
  polygonBounds,
  polygonCenter,
  validateBoundary,
} from '@/lib/properties'
import {
  formatDate,
  polygonToLatLngs,
  ringToLatLngs,
  zoneAreaSqft,
  zonePathClass,
} from '@/lib/zones'
import { GeomanDraw, readPolygonFromLayer } from '@/components/geoman-draw'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const FIELD =
  'h-8 w-full rounded-lg border border-border bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'

const emptyDraft = {
  name: '',
  address: '',
  city: '',
  state: 'TX',
  zip: '',
}

function MapBridge({
  bounds,
}: {
  bounds: [[number, number], [number, number]] | null
}) {
  const map = useMap()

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

function allPropertyBounds(
  properties: Property[],
): [[number, number], [number, number]] | null {
  if (properties.length === 0) return null
  let minLat = Infinity
  let minLng = Infinity
  let maxLat = -Infinity
  let maxLng = -Infinity
  for (const property of properties) {
    const box = polygonBounds(property.boundary)
    if (box === null) continue
    if (box[0][0] < minLat) minLat = box[0][0]
    if (box[0][1] < minLng) minLng = box[0][1]
    if (box[1][0] > maxLat) maxLat = box[1][0]
    if (box[1][1] > maxLng) maxLng = box[1][1]
  }
  if (!Number.isFinite(minLat)) return null
  return [
    [minLat, minLng],
    [maxLat, maxLng],
  ]
}

export function PropertiesPage() {
  const companyId = useAuthStore((s) => s.session?.companyId ?? '')
  const { user } = useCurrentUser()
  const propertiesQuery = useProperties(companyId)
  const zonesQuery = useZones(companyId)
  const saveProperty = useSaveProperty(companyId)
  const canManage = user !== undefined && can(user, 'properties.manage')

  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [drawing, setDrawing] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState(emptyDraft)
  const [pendingBoundary, setPendingBoundary] = useState<GeoPolygon | null>(
    null,
  )
  const [layerRevision, setLayerRevision] = useState(0)
  const layersRef = useRef<Record<string, LeafletPolygon>>({})

  const properties = useMemo(
    () =>
      [...(propertiesQuery.data ?? [])].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    [propertiesQuery.data],
  )
  const zones = useMemo(() => zonesQuery.data ?? [], [zonesQuery.data])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (q === '') return properties
    return properties.filter(
      (property) =>
        property.name.toLowerCase().includes(q) ||
        property.address.toLowerCase().includes(q) ||
        property.city.toLowerCase().includes(q),
    )
  }, [properties, query])

  const selected =
    properties.find((property) => property.id === selectedId) ?? null
  const selectedZones = useMemo(
    () => zones.filter((zone) => zone.propertyId === selectedId),
    [zones, selectedId],
  )

  const bounds = useMemo(() => {
    if (pendingBoundary !== null) return polygonBounds(pendingBoundary)
    if (selected !== null) return polygonBounds(selected.boundary)
    return allPropertyBounds(filtered)
  }, [pendingBoundary, selected, filtered])

  const selectProperty = (id: string | null) => {
    setSelectedId(id)
    setCreating(false)
    setDrawing(false)
    setEditingId(null)
    setError(null)
    setPendingBoundary(null)
    const property =
      id === null ? undefined : properties.find((item) => item.id === id)
    setDraft(
      property === undefined
        ? emptyDraft
        : {
            name: property.name,
            address: property.address,
            city: property.city,
            state: property.state,
            zip: property.zip,
          },
    )
  }

  const startCreate = () => {
    setSelectedId(null)
    setCreating(true)
    setDrawing(true)
    setEditingId(null)
    setError(null)
    setPendingBoundary(null)
    setDraft(emptyDraft)
  }

  const handleDrawn = (polygon: GeoPolygon) => {
    setDrawing(false)
    const result = validateBoundary(polygon)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setError(null)
    if (creating) {
      setPendingBoundary(polygon)
      return
    }
    if (selected === null) return
    void saveProperty
      .mutateAsync({
        kind: 'update',
        id: selected.id,
        patch: { boundary: polygon, center: polygonCenter(polygon) },
      })
      .then(
        () => {
          setEditingId(null)
          setLayerRevision((n) => n + 1)
        },
        (reason: unknown) => {
          setError(
            reason instanceof Error
              ? reason.message
              : 'Could not save boundary.',
          )
        },
      )
  }

  const handleSaveBoundary = () => {
    if (selected === null) return
    const layer = layersRef.current[selected.id]
    if (layer === undefined) return
    const polygon = readPolygonFromLayer(layer)
    if (polygon === null) {
      setError('Could not read the edited boundary.')
      return
    }
    const result = validateBoundary(polygon)
    if (!result.ok) {
      setError(result.error)
      return
    }
    void saveProperty
      .mutateAsync({
        kind: 'update',
        id: selected.id,
        patch: { boundary: polygon, center: polygonCenter(polygon) },
      })
      .then(
        () => {
          setError(null)
          setEditingId(null)
          setLayerRevision((n) => n + 1)
        },
        (reason: unknown) => {
          setError(
            reason instanceof Error
              ? reason.message
              : 'Could not save boundary.',
          )
        },
      )
  }

  const persistFields = (target: Property | 'new') => {
    const name = draft.name.trim()
    const address = draft.address.trim()
    const city = draft.city.trim()
    const state = draft.state.trim().toUpperCase()
    const zip = draft.zip.trim()
    if (name.length === 0 || address.length === 0 || city.length === 0) {
      setError('Name, address and city are required.')
      return false
    }
    if (state.length !== 2) {
      setError('State must be a 2-letter code.')
      return false
    }
    if (zip.length < 5) {
      setError('ZIP must be at least 5 characters.')
      return false
    }
    if (target === 'new') {
      if (pendingBoundary === null) {
        setError('Draw a boundary before saving.')
        return false
      }
      const result = validateBoundary(pendingBoundary)
      if (!result.ok) {
        setError(result.error)
        return false
      }
      const property: Property = {
        id: crypto.randomUUID(),
        companyId,
        name,
        address,
        city,
        state,
        zip,
        center: polygonCenter(pendingBoundary),
        boundary: pendingBoundary,
        createdAt: new Date().toISOString(),
      }
      void saveProperty.mutateAsync({ kind: 'create', property }).then(
        (saved) => {
          setError(null)
          setCreating(false)
          setPendingBoundary(null)
          setSelectedId(saved.id)
          setDraft({
            name: saved.name,
            address: saved.address,
            city: saved.city,
            state: saved.state,
            zip: saved.zip,
          })
        },
        (reason: unknown) => {
          setError(
            reason instanceof Error
              ? reason.message
              : 'Could not save property.',
          )
        },
      )
      return true
    }
    if (
      name === target.name &&
      address === target.address &&
      city === target.city &&
      state === target.state &&
      zip === target.zip
    ) {
      return true
    }
    void saveProperty
      .mutateAsync({
        kind: 'update',
        id: target.id,
        patch: { name, address, city, state, zip },
      })
      .then(
        () => setError(null),
        (reason: unknown) => {
          setError(
            reason instanceof Error
              ? reason.message
              : 'Could not save property.',
          )
        },
      )
    return true
  }

  const showAside = creating || selected !== null

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search properties…"
          aria-label="Search properties"
          className="h-8 w-56 rounded-lg border border-border bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        {canManage && (
          <Button
            size="sm"
            variant={creating ? 'default' : 'outline'}
            disabled={editingId !== null || saveProperty.isPending}
            onClick={() => (creating ? selectProperty(null) : startCreate())}
          >
            {creating ? 'Cancel' : 'New property'}
          </Button>
        )}
        <span className="ml-auto text-xs text-muted-foreground">
          {propertiesQuery.isPending
            ? 'Loading…'
            : propertiesQuery.isError
              ? 'Could not load properties.'
              : filtered.length === 0
                ? 'No properties match.'
                : `${filtered.length} of ${properties.length} properties`}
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
        <ul
          className={cn(
            'flex max-h-[32vh] w-full shrink-0 flex-col overflow-y-auto border-b border-border md:max-h-none md:w-64 md:border-b-0 md:border-r',
            (selectedId !== null || creating) && 'hidden md:flex',
          )}
          aria-label="Properties"
        >
          {filtered.map((property) => {
            const active = property.id === selectedId && !creating
            return (
              <li key={property.id}>
                <button
                  type="button"
                  onClick={() => selectProperty(active ? null : property.id)}
                  className={cn(
                    'flex w-full flex-col gap-0.5 border-b border-border px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted',
                    active && 'bg-muted',
                  )}
                >
                  <span className="truncate font-medium">{property.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {formatAddress(property)}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        <MapContainer
          center={[29.76, -98.5]}
          zoom={8}
          className="h-[36vh] w-full md:h-auto md:flex-1"
          aria-label="Property map"
        >
          <TileLayer
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            attribution="Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics"
            maxZoom={19}
          />
          <MapBridge bounds={bounds} />
          {canManage && (
            <GeomanDraw
              drawing={drawing}
              editingId={editingId}
              layersRef={layersRef}
              onDrawn={handleDrawn}
            />
          )}
          {pendingBoundary && (
            <Polygon
              positions={ringToLatLngs(pendingBoundary)}
              pathOptions={{ className: 'property-boundary' }}
              interactive={false}
            />
          )}
          {filtered.map((property) => {
            const isSelected = property.id === selectedId && !creating
            return (
              <Polygon
                key={`${property.id}:${isSelected ? 'sel' : 'unsel'}:${layerRevision}`}
                ref={(layer) => {
                  if (layer) layersRef.current[property.id] = layer
                  else delete layersRef.current[property.id]
                }}
                positions={ringToLatLngs(property.boundary)}
                pathOptions={{
                  className: isSelected
                    ? 'property-boundary property-boundary-selected'
                    : 'property-boundary',
                  pmIgnore: !canManage,
                }}
                eventHandlers={{
                  click: () => {
                    if (editingId !== null || creating) return
                    selectProperty(isSelected ? null : property.id)
                  },
                }}
              />
            )
          })}
          {selectedZones.map((zone) => (
            <Polygon
              key={zone.id}
              positions={polygonToLatLngs(zone)}
              pathOptions={{
                className: zonePathClass(zone.status, false),
                pmIgnore: true,
              }}
              interactive={false}
            />
          ))}
        </MapContainer>

        {showAside && (
          <aside className="flex max-h-[50vh] w-full shrink-0 flex-col gap-3 overflow-y-auto border-t border-border bg-background p-4 md:max-h-none md:w-80 md:border-t-0 md:border-l">
            <button
              type="button"
              className="text-muted-foreground inline-flex min-h-11 items-center gap-2 self-start text-sm md:hidden"
              onClick={() => selectProperty(null)}
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <h2 className="text-lg font-semibold tracking-tight">
              {creating ? 'New property' : selected?.name}
            </h2>
            {canManage ? (
              <div className="flex flex-col gap-2">
                <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                  Name
                  <input
                    className={FIELD}
                    value={draft.name}
                    onChange={(event) =>
                      setDraft((d) => ({ ...d, name: event.target.value }))
                    }
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                  Address
                  <input
                    className={FIELD}
                    value={draft.address}
                    onChange={(event) =>
                      setDraft((d) => ({ ...d, address: event.target.value }))
                    }
                  />
                </label>
                <div className="grid grid-cols-[1fr_4rem_5.5rem] gap-2">
                  <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                    City
                    <input
                      className={FIELD}
                      value={draft.city}
                      onChange={(event) =>
                        setDraft((d) => ({ ...d, city: event.target.value }))
                      }
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                    State
                    <input
                      className={FIELD}
                      maxLength={2}
                      value={draft.state}
                      onChange={(event) =>
                        setDraft((d) => ({
                          ...d,
                          state: event.target.value.toUpperCase(),
                        }))
                      }
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                    ZIP
                    <input
                      className={FIELD}
                      value={draft.zip}
                      onChange={(event) =>
                        setDraft((d) => ({ ...d, zip: event.target.value }))
                      }
                    />
                  </label>
                </div>
              </div>
            ) : (
              selected && (
                <p className="text-sm text-muted-foreground">
                  {formatAddress(selected)}
                </p>
              )
            )}

            {selected && !creating && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
                <dt className="text-muted-foreground">Zones</dt>
                <dd>{selectedZones.length}</dd>
                <dt className="text-muted-foreground">Area</dt>
                <dd>
                  {sqftToAcres(zoneAreaSqft(selected.boundary)).toFixed(2)}{' '}
                  acres
                </dd>
                <dt className="text-muted-foreground">Created</dt>
                <dd>{formatDate(selected.createdAt)}</dd>
              </dl>
            )}

            {creating && (
              <p className="text-xs text-muted-foreground">
                {pendingBoundary === null
                  ? 'Draw the property boundary on the map, then save.'
                  : 'Boundary captured. Save to add this property.'}
              </p>
            )}

            {canManage && creating && (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={saveProperty.isPending}
                  onClick={() => {
                    setError(null)
                    setDrawing(true)
                  }}
                >
                  {pendingBoundary === null ? 'Draw boundary' : 'Redraw'}
                </Button>
                <Button
                  size="sm"
                  disabled={saveProperty.isPending}
                  onClick={() => persistFields('new')}
                >
                  Save property
                </Button>
              </div>
            )}

            {canManage && selected && !creating && (
              <div className="flex flex-wrap gap-2">
                {editingId === selected.id ? (
                  <>
                    <Button
                      size="sm"
                      onClick={handleSaveBoundary}
                      disabled={saveProperty.isPending}
                    >
                      Save boundary
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingId(null)
                        setError(null)
                        setLayerRevision((n) => n + 1)
                      }}
                    >
                      Cancel
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={drawing || saveProperty.isPending}
                      onClick={() => {
                        if (selected !== null) persistFields(selected)
                      }}
                    >
                      Save details
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={drawing || saveProperty.isPending}
                      onClick={() => {
                        setError(null)
                        setEditingId(selected.id)
                      }}
                    >
                      Edit boundary
                    </Button>
                  </>
                )}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}
