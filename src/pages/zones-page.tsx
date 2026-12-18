import {
  ArrowLeft,
  LandPlot,
  LocateFixed,
  SlidersHorizontal,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { Map as LeafletMap, Polygon as LeafletPolygon } from 'leaflet'
import { MapContainer, Polygon, TileLayer, Tooltip, useMap } from 'react-leaflet'
import { useNavigate, useSearchParams } from 'react-router-dom'
import 'leaflet/dist/leaflet.css'
import '@/lib/geoman-shim'
import '@geoman-io/leaflet-geoman-free'
import {
  zoneStatusSchema,
  type Polygon as ZonePolygon,
  type Property,
  type Zone,
  type ZoneStatus,
} from '@/data/schema'
import {
  useCurrentUser,
  useProperties,
  useSaveProperty,
  useSaveZone,
  useZones,
} from '@/data/hooks'
import { useAuthStore } from '@/lib/auth-store'
import { sqftToAcres } from '@/lib/geo'
import { can } from '@/lib/permissions'
import {
  clipZoneToAvailable,
  fillRemainingBoundary,
  filterZones,
  formatDate,
  nextZoneName,
  polygonRingsToLatLngs,
  ringToLatLngs,
  statusLabel,
  validateZone,
  zoneAreaSqft,
  zonePathStyle,
  zonesBounds,
} from '@/lib/zones'
import { GeomanDraw, readPolygonFromLayer } from '@/components/geoman-draw'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { zoneStatusCounts } from '@/lib/reports'
import {
  formatAddress,
  polygonCenter,
  validateBoundary,
} from '@/lib/properties'
import { parseForm, propertyFieldsSchema, zoneNameSchema } from '@/lib/forms'
import { SEARCH, MAP_CHROME, FIELD } from '@/lib/ui'

const emptyPropertyDraft = {
  name: '',
  address: '',
  city: '',
  state: 'TX',
  zip: '',
}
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
  focusBounds,
}: {
  bounds: [[number, number], [number, number]] | null
  focusBounds: [[number, number], [number, number]] | null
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

  useEffect(() => {
    if (focusBounds !== null) {
      map.fitBounds(focusBounds, { padding: [48, 48], maxZoom: 19 })
    }
  }, [map, focusBounds])

  return null
}

function MapCapture({ mapRef }: { mapRef: RefObject<LeafletMap | null> }) {
  const map = useMap()
  useEffect(() => {
    mapRef.current = map
    const el = map.getContainer()
    el.setAttribute('aria-label', 'Zone map')
    el.setAttribute('role', 'application')
    return () => {
      mapRef.current = null
    }
  }, [map, mapRef])
  return null
}

function readStoredProperty(companyId: string): string | undefined {
  if (companyId === '') return undefined
  try {
    const value = sessionStorage.getItem(`zonemap-property:${companyId}`)
    return value === null || value === '' ? undefined : value
  } catch {
    return undefined
  }
}

function writeStoredProperty(
  companyId: string,
  propertyId: string | undefined,
) {
  if (companyId === '') return
  try {
    if (propertyId === undefined) {
      sessionStorage.removeItem(`zonemap-property:${companyId}`)
    } else {
      sessionStorage.setItem(`zonemap-property:${companyId}`, propertyId)
    }
  } catch {
    /* private mode */
  }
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
  const saveProperty = useSaveProperty(companyId)
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const mapRef = useRef<LeafletMap | null>(null)

  const canEdit = user !== undefined && can(user, 'zones.edit')
  const canManage = user !== undefined && can(user, 'properties.manage')

  const [statusFilter, setStatusFilter] = useState<ZoneStatus | undefined>()
  const [propertyId, setPropertyId] = useState<string | undefined>(() =>
    readStoredProperty(companyId),
  )
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [drawing, setDrawing] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftPolygon, setDraftPolygon] = useState<ZonePolygon | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')
  const [layerRevision, setLayerRevision] = useState(0)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const [propertiesOpen, setPropertiesOpen] = useState(
    searchParams.get('sites') === '1',
  )
  const [creatingProperty, setCreatingProperty] = useState(false)
  const [drawingBoundary, setDrawingBoundary] = useState(false)
  const [editingPropertyId, setEditingPropertyId] = useState<string | null>(
    null,
  )
  const [propertyDraft, setPropertyDraft] = useState(emptyPropertyDraft)
  const [pendingBoundary, setPendingBoundary] = useState<ZonePolygon | null>(
    null,
  )
  const [siteQuery, setSiteQuery] = useState('')
  const [editingSite, setEditingSite] = useState(false)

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
  const atlasBounds = useMemo(() => {
    if (properties.length === 0) return null
    return zonesBounds(
      properties.map(
        (property) =>
          ({
            polygon: property.boundary,
          }) as Zone,
      ),
    )
  }, [properties])
  const bounds = useMemo(() => {
    if (selectedProperty !== undefined) {
      const fromZones = zonesBounds(filtered)
      if (fromZones !== null) return fromZones
      return propertyBounds(selectedProperty.boundary)
    }
    return atlasBounds
  }, [filtered, selectedProperty, atlasBounds])
  const statusCounts = useMemo(
    () => zoneStatusCounts(propertyId === undefined ? [] : filtered),
    [filtered, propertyId],
  )

  const selected = zones.find((zone) => zone.id === selectedId) ?? null
  const selectedZoneProperty = selected
    ? properties.find((property) => property.id === selected.propertyId)
    : undefined
  const listedZones = useMemo(
    () => [...filtered].sort((a, b) => a.name.localeCompare(b.name)),
    [filtered],
  )
  const focusBounds = useMemo(() => {
    if (selected === null) return null
    return zonesBounds([selected])
  }, [selected])

  const listedSites = useMemo(() => {
    const q = siteQuery.trim().toLowerCase()
    if (q === '') return properties
    return properties.filter(
      (property) =>
        property.name.toLowerCase().includes(q) ||
        property.address.toLowerCase().includes(q) ||
        property.city.toLowerCase().includes(q),
    )
  }, [properties, siteQuery])

  const selectZone = (id: string | null) => {
    setSelectedId(id)
    setEditingId(null)
    setDraftPolygon(null)
    setDrawing(false)
    setDrawingBoundary(false)
    setEditingPropertyId(null)
    setError(null)
    const zone = id === null ? undefined : zones.find((item) => item.id === id)
    setDraftName(zone?.name ?? '')
  }

  const chooseProperty = (id: string | undefined) => {
    setPropertyId(id)
    writeStoredProperty(companyId, id)
    setDrawing(false)
    setDrawingBoundary(false)
    setEditingId(null)
    setDraftPolygon(null)
    setEditingPropertyId(null)
    setCreatingProperty(false)
    setEditingSite(false)
    setPropertiesOpen(false)
    const property =
      id === undefined ? undefined : properties.find((item) => item.id === id)
    setPropertyDraft(
      property === undefined
        ? emptyPropertyDraft
        : {
            name: property.name,
            address: property.address,
            city: property.city,
            state: property.state,
            zip: property.zip,
          },
    )
    selectZone(null)
  }

  const startCreateProperty = () => {
    selectZone(null)
    setPropertyId(undefined)
    setCreatingProperty(true)
    setPropertiesOpen(false)
    setDrawingBoundary(false)
    setPendingBoundary(null)
    setPropertyDraft(emptyPropertyDraft)
    setError(null)
  }

  const boundaryFor = (property: Property): ZonePolygon => {
    const layer = layersRef.current[property.id]
    const live = layer === undefined ? null : readPolygonFromLayer(layer)
    return live ?? property.boundary
  }

  const persistLiveBoundary = (property: Property, boundary: ZonePolygon) => {
    if (
      JSON.stringify(boundary.coordinates) ===
      JSON.stringify(property.boundary.coordinates)
    ) {
      return
    }
    void saveProperty.mutateAsync({
      kind: 'update',
      id: property.id,
      patch: { boundary, center: polygonCenter(boundary) },
    })
  }

  const handleDrawn = (polygon: ZonePolygon) => {
    if (creatingProperty || drawingBoundary || editingPropertyId !== null) {
      setDrawingBoundary(false)
      const result = validateBoundary(polygon)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setError(null)
      if (creatingProperty) {
        setPendingBoundary(polygon)
        return
      }
      if (selectedProperty === undefined) return
      void saveProperty
        .mutateAsync({
          kind: 'update',
          id: selectedProperty.id,
          patch: { boundary: polygon, center: polygonCenter(polygon) },
        })
        .then(
          () => {
            setEditingPropertyId(null)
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
      return
    }
    setDrawing(false)
    if (selectedProperty === undefined) {
      setError('Select a property before drawing a zone.')
      return
    }
    const siblings = zones.filter(
      (zone) => zone.propertyId === selectedProperty.id,
    )
    const boundary = boundaryFor(selectedProperty)
    const result = validateZone(polygon, boundary, siblings)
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
        persistLiveBoundary(selectedProperty, boundary)
      },
      (reason: unknown) => {
        setError(
          reason instanceof Error ? reason.message : 'Could not save zone.',
        )
      },
    )
  }

  const handleFillRemaining = () => {
    if (selected === null || selectedZoneProperty === undefined) return
    const siblings = zones.filter(
      (zone) => zone.propertyId === selected.propertyId,
    )
    const boundary = boundaryFor(selectedZoneProperty)
    const result = fillRemainingBoundary(boundary, siblings, selected.id)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setDraftPolygon(result.polygon)
    setLayerRevision((n) => n + 1)
    setError(null)
  }

  const handleTrimToFit = () => {
    if (selected === null || selectedZoneProperty === undefined) return
    const layer = layersRef.current[selected.id]
    const polygon =
      (layer === undefined ? null : readPolygonFromLayer(layer)) ??
      draftPolygon ??
      selected.polygon
    const siblings = zones.filter(
      (zone) => zone.propertyId === selected.propertyId,
    )
    const boundary = boundaryFor(selectedZoneProperty)
    const result = clipZoneToAvailable(polygon, boundary, siblings, selected.id)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setDraftPolygon(result.polygon)
    setLayerRevision((n) => n + 1)
    setError(null)
  }

  const handleSaveShape = () => {
    if (selected === null || selectedZoneProperty === undefined) return
    const layer = layersRef.current[selected.id]
    const polygon =
      (layer === undefined ? null : readPolygonFromLayer(layer)) ??
      draftPolygon ??
      selected.polygon
    const siblings = zones.filter(
      (zone) => zone.propertyId === selected.propertyId,
    )
    const boundary = boundaryFor(selectedZoneProperty)
    const result = validateZone(polygon, boundary, siblings, selected.id)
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
          setDraftPolygon(null)
          setLayerRevision((n) => n + 1)
          persistLiveBoundary(selectedZoneProperty, boundary)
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
    setDraftPolygon(null)
    setError(null)
    setLayerRevision((n) => n + 1)
  }

  const handleSaveName = () => {
    if (selected === null) return
    const parsed = parseForm(zoneNameSchema, { name: draftName })
    if (!parsed.ok) {
      setError(parsed.error)
      return
    }
    if (parsed.data.name === selected.name) return
    void saveZone
      .mutateAsync({
        kind: 'update',
        id: selected.id,
        patch: { name: parsed.data.name },
      })
      .then(
        () => setError(null),
        (reason: unknown) => {
          setError(
            reason instanceof Error ? reason.message : 'Could not save name.',
          )
        },
      )
  }

  const persistPropertyFields = (target: Property | 'new') => {
    const parsed = parseForm(propertyFieldsSchema, propertyDraft)
    if (!parsed.ok) {
      setError(parsed.error)
      return
    }
    const { name, address, city, state, zip } = parsed.data
    if (target === 'new') {
      if (pendingBoundary === null) {
        setError('Draw a boundary before saving.')
        setCreatingProperty(false)
        setDrawingBoundary(true)
        return
      }
      const result = validateBoundary(pendingBoundary)
      if (!result.ok) {
        setError(result.error)
        return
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
          setCreatingProperty(false)
          setPendingBoundary(null)
          chooseProperty(saved.id)
        },
        (reason: unknown) => {
          setError(
            reason instanceof Error
              ? reason.message
              : 'Could not save property.',
          )
        },
      )
      return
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
  }

  const handleSaveBoundary = () => {
    if (selectedProperty === undefined) return
    const layer = layersRef.current[selectedProperty.id]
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
        id: selectedProperty.id,
        patch: { boundary: polygon, center: polygonCenter(polygon) },
      })
      .then(
        () => {
          setError(null)
          setEditingPropertyId(null)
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

  const showList = listOpen || query.trim() !== ''

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden">
      <div className="relative z-0 h-full min-h-0 overflow-hidden bg-background">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] flex flex-col gap-2 p-3">
          <div className="flex gap-2">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search zones…"
              aria-label="Search zones by name"
              className={`${SEARCH} ${MAP_CHROME} md:w-auto flex-1`}
            />
            <button
              type="button"
              aria-label="Filters"
              aria-pressed={filtersOpen}
              className={cn(
                MAP_CHROME,
                'inline-flex h-11 w-11 shrink-0 items-center justify-center',
                filtersOpen && 'bg-muted',
              )}
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <SlidersHorizontal className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Properties"
              aria-pressed={propertiesOpen}
              className={cn(
                MAP_CHROME,
                'inline-flex h-11 w-11 shrink-0 items-center justify-center',
                propertiesOpen && 'bg-muted',
              )}
              onClick={() => {
                setPropertiesOpen((open) => !open)
                setFiltersOpen(false)
              }}
            >
              <LandPlot className="h-5 w-5" />
            </button>
          </div>
          {filtersOpen && (
            <div className={`${MAP_CHROME} flex flex-col gap-2 p-3`}>
              <select
                value={propertyId ?? ''}
                onChange={(event) => {
                  const value = event.target.value
                  chooseProperty(value === '' ? undefined : value)
                }}
                aria-label="Filter by property"
                className={SEARCH}
              >
                <option value="">All properties</option>
                {properties.map((property) => (
                  <option key={property.id} value={property.id}>
                    {property.name}
                  </option>
                ))}
              </select>
              <div
                className="flex flex-wrap gap-1"
                role="group"
                aria-label="Filter by status"
              >
                <Button
                  size="touch"
                  variant={statusFilter === undefined ? 'default' : 'outline'}
                  aria-pressed={statusFilter === undefined}
                  onClick={() => setStatusFilter(undefined)}
                >
                  All
                </Button>
                {ALL_STATUSES.map((status) => (
                  <Button
                    key={status}
                    size="touch"
                    variant={statusFilter === status ? 'default' : 'outline'}
                    aria-pressed={statusFilter === status}
                    onClick={() =>
                      setStatusFilter(
                        statusFilter === status ? undefined : status,
                      )
                    }
                  >
                    <span
                      className={cn(
                        'mr-1.5 inline-block h-2.5 w-2.5 shrink-0',
                        {
                          'bg-zone-ok': status === 'ok',
                          'bg-zone-attention': status === 'attention',
                          'bg-zone-broken': status === 'broken',
                          'bg-zone-off': status === 'off',
                        },
                      )}
                      aria-hidden
                    />
                    {statusLabel(status)}
                  </Button>
                ))}
              </div>
              {canEdit && propertyId !== undefined && (
                <Button
                  size="touch"
                  variant={drawing ? 'default' : 'outline'}
                  disabled={editingId !== null || saveZone.isPending}
                  onClick={() => {
                    setError(null)
                    setDrawing((on) => !on)
                    setFiltersOpen(false)
                  }}
                >
                  {drawing ? 'Cancel draw' : 'Draw zone'}
                </Button>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={`${MAP_CHROME} px-3 py-2 text-xs tabular-nums`}
              onClick={() => {
                if (propertyId === undefined) {
                  setPropertiesOpen(true)
                  setFiltersOpen(false)
                  return
                }
                setListOpen((open) => !open)
              }}
            >
              {zonesQuery.isPending
                ? 'Loading…'
                : zonesQuery.isError
                  ? 'Could not load zones.'
                  : propertyId === undefined
                    ? 'Pick a property'
                    : filtered.length === 0
                      ? 'No zones match'
                      : `${statusCounts.broken} broken · ${filtered.length} zones`}
            </button>
          </div>
          {error && (
            <div
              className={`${MAP_CHROME} flex flex-wrap items-center justify-between gap-2 p-2`}
            >
              <p className="text-destructive text-sm">{error}</p>
              {editingId !== null && selected !== null && (
                <Button
                  size="touch"
                  variant="outline"
                  disabled={saveZone.isPending}
                  onClick={handleTrimToFit}
                >
                  Trim to fit
                </Button>
              )}
            </div>
          )}
          {drawing && (
            <p className={`${MAP_CHROME} text-muted-foreground p-2 text-xs`}>
              Tap the map to place vertices. Tap the first point to close.
            </p>
          )}
          {showList && propertyId !== undefined && (
            <ul
              className={`${MAP_CHROME} max-h-48 overflow-y-auto`}
              aria-label="Zones"
            >
              {listedZones.map((zone) => {
                const active = zone.id === selectedId
                return (
                  <li key={zone.id}>
                    <button
                      type="button"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => {
                        selectZone(active ? null : zone.id)
                        setListOpen(false)
                      }}
                      className={cn(
                        'hover:bg-muted flex min-h-11 w-full items-center justify-between gap-2 border-b border-border px-3 text-left text-sm last:border-b-0',
                        active && 'bg-muted',
                      )}
                    >
                      <span className="truncate font-medium">{zone.name}</span>
                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center px-1.5 py-0.5 text-xs',
                          badgeClasses[zone.status],
                        )}
                      >
                        {statusLabel(zone.status)}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <div className="absolute inset-0">
          <MapContainer
            center={[29.76, -98.5]}
            zoom={8}
            className="absolute inset-0 h-full w-full"
            aria-label="Zone map"
          >
            <TileLayer
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              attribution="Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics"
              maxZoom={19}
            />
            <MapBridge bounds={bounds} focusBounds={focusBounds} />
            <MapCapture mapRef={mapRef} />
            {canManage || canEdit ? (
              <GeomanDraw
                drawing={drawing || drawingBoundary}
                editingId={editingPropertyId ?? editingId}
                layerRevision={layerRevision}
                layersRef={layersRef}
                onDrawn={handleDrawn}
              />
            ) : null}
            {propertyId === undefined
              ? properties.map((property) => (
                  <Polygon
                    key={`${property.id}:${layerRevision}`}
                    ref={(layer) => {
                      if (layer) layersRef.current[property.id] = layer
                      else delete layersRef.current[property.id]
                    }}
                    positions={ringToLatLngs(property.boundary)}
                    pathOptions={{
                      className: 'property-boundary',
                      pmIgnore: editingPropertyId !== property.id,
                    }}
                    eventHandlers={{
                      click: () => chooseProperty(property.id),
                    }}
                  />
                ))
              : selectedProperty && (
                  <Polygon
                    key={`${selectedProperty.id}:${layerRevision}`}
                    ref={(layer) => {
                      if (layer) layersRef.current[selectedProperty.id] = layer
                      else delete layersRef.current[selectedProperty.id]
                    }}
                    positions={ringToLatLngs(
                      pendingBoundary ?? selectedProperty.boundary,
                    )}
                    pathOptions={{
                      className: 'property-boundary property-boundary-selected',
                      pmIgnore: editingPropertyId !== selectedProperty.id,
                    }}
                    interactive={editingPropertyId === null}
                    eventHandlers={{
                      click: () => {
                        if (editingPropertyId !== null) return
                        selectZone(null)
                      },
                    }}
                  />
                )}
            {propertyId !== undefined &&
              filtered.map((zone) => {
                const isSelected = zone.id === selectedId
                const showZoneLabels =
                  selected !== null && propertyId !== undefined
                const activePolygon =
                  zone.id === editingId && draftPolygon !== null
                    ? draftPolygon
                    : zone.polygon
                return (
                  <Polygon
                    key={`${zone.id}:${isSelected ? 'sel' : 'unsel'}:${showZoneLabels ? 'lbl' : 'nolbl'}:${layerRevision}`}
                    ref={(layer) => {
                      if (layer) layersRef.current[zone.id] = layer
                      else delete layersRef.current[zone.id]
                    }}
                    positions={polygonRingsToLatLngs(activePolygon)}
                    pathOptions={{
                      ...zonePathStyle(zone.status, isSelected),
                      pmIgnore: !canEdit,
                    }}
                    eventHandlers={{
                      click: () => {
                        if (editingId !== null) return
                        selectZone(selectedId === zone.id ? null : zone.id)
                      },
                    }}
                  >
                    {showZoneLabels && (
                      <Tooltip
                        permanent
                        direction="center"
                        interactive={false}
                        className="zone-label"
                      >
                        {zone.name}
                      </Tooltip>
                    )}
                  </Polygon>
                )
              })}
          </MapContainer>
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-[1000] flex items-end justify-between gap-2 px-3">
            <ul
              className="pointer-events-auto bg-background/90 border-border max-w-[70%] border px-2 py-1.5 text-xs"
              aria-label="Zone status legend"
            >
              {ALL_STATUSES.map((status) => (
                <li key={status} className="flex items-center gap-1.5">
                  <span
                    className={cn('inline-block h-2.5 w-2.5', {
                      'bg-zone-ok': status === 'ok',
                      'bg-zone-attention': status === 'attention',
                      'bg-zone-broken': status === 'broken',
                      'bg-zone-off': status === 'off',
                    })}
                    aria-hidden
                  />
                  {statusLabel(status)}
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            aria-label="My location"
            className={`${MAP_CHROME} absolute right-3 bottom-28 z-[1000] inline-flex h-11 w-11 items-center justify-center`}
            onClick={() => {
              mapRef.current?.locate({ setView: true, maxZoom: 18 })
            }}
          >
            <LocateFixed className="h-5 w-5" />
          </button>
        </div>

        {propertiesOpen && (
          <div className="bg-background absolute inset-0 z-[1300] flex flex-col">
            <div className="flex items-center gap-2 border-b border-border p-3">
              <button
                type="button"
                className="text-muted-foreground inline-flex min-h-11 items-center gap-2 text-sm"
                onClick={() => setPropertiesOpen(false)}
              >
                <ArrowLeft className="h-4 w-4" />
                Map
              </button>
              <h2 className="text-lg font-semibold">Properties</h2>
              {canManage && (
                <Button
                  size="touch"
                  className="ml-auto"
                  onClick={startCreateProperty}
                >
                  New
                </Button>
              )}
            </div>
            <div className="px-3 pb-3">
              <input
                type="search"
                value={siteQuery}
                onChange={(event) => setSiteQuery(event.target.value)}
                placeholder="Search properties…"
                aria-label="Search properties"
                className={SEARCH}
              />
            </div>
            <ul
              className="min-h-0 flex-1 overflow-y-auto"
              aria-label="Properties"
            >
              {listedSites.map((property) => {
                const active = property.id === propertyId
                return (
                  <li key={property.id}>
                    <button
                      type="button"
                      onClick={() => chooseProperty(property.id)}
                      className={cn(
                        'hover:bg-muted flex min-h-14 w-full flex-col justify-center gap-0.5 border-b border-border px-4 text-left',
                        active && 'bg-muted',
                      )}
                    >
                      <span className="font-medium">{property.name}</span>
                      <span className="text-muted-foreground truncate text-xs">
                        {formatAddress(property)}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        {creatingProperty && (
          <div className="bg-background absolute inset-0 z-[1300] flex flex-col gap-3 overflow-y-auto p-4">
            <button
              type="button"
              className="text-muted-foreground inline-flex min-h-11 items-center gap-2 self-start text-sm"
              onClick={() => {
                setCreatingProperty(false)
                setDrawingBoundary(false)
                setPendingBoundary(null)
              }}
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <h2 className="text-lg font-semibold">New property</h2>
            {(
              [
                ['name', 'Name'],
                ['address', 'Address'],
                ['city', 'City'],
                ['state', 'State'],
                ['zip', 'ZIP'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="text-muted-foreground flex flex-col gap-1 text-xs"
              >
                {label}
                <input
                  className={FIELD}
                  value={propertyDraft[key]}
                  onChange={(event) =>
                    setPropertyDraft((d) => ({
                      ...d,
                      [key]: event.target.value,
                    }))
                  }
                />
              </label>
            ))}
            <p className="text-muted-foreground text-xs">
              {pendingBoundary
                ? 'Boundary drawn.'
                : 'Save after drawing a boundary on the map.'}
            </p>
            {error && <p className="text-destructive text-sm">{error}</p>}
            <Button
              size="touch"
              variant="outline"
              onClick={() => {
                setCreatingProperty(false)
                setDrawingBoundary(true)
              }}
            >
              {pendingBoundary ? 'Redraw boundary' : 'Draw boundary'}
            </Button>
            <Button
              size="touch"
              disabled={saveProperty.isPending}
              onClick={() => persistPropertyFields('new')}
            >
              Save property
            </Button>
          </div>
        )}

        {selectedProperty && selected === null && !creatingProperty && (
          <aside className="absolute inset-x-0 bottom-0 z-[1100] flex max-h-[42vh] w-full flex-col gap-3 overflow-y-auto rounded-t-xl border-t border-border bg-background p-4 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">
                  {selectedProperty.name}
                </h2>
                <p className="text-muted-foreground truncate text-sm">
                  {formatAddress(selectedProperty)}
                </p>
              </div>
              <button
                type="button"
                className="text-muted-foreground inline-flex min-h-11 shrink-0 items-center px-2 text-sm"
                onClick={() => chooseProperty(undefined)}
              >
                Close
              </button>
            </div>
            {canManage && editingSite ? (
              <>
                <div className="flex flex-wrap gap-2">
                  {editingPropertyId === selectedProperty.id ? (
                    <Button size="touch" onClick={handleSaveBoundary}>
                      Save boundary
                    </Button>
                  ) : (
                    <Button
                      size="touch"
                      variant="outline"
                      onClick={() => {
                        setEditingPropertyId(selectedProperty.id)
                        setDrawing(false)
                      }}
                    >
                      Edit boundary
                    </Button>
                  )}
                  <Button
                    size="touch"
                    onClick={() => persistPropertyFields(selectedProperty)}
                  >
                    Save details
                  </Button>
                  <Button
                    size="touch"
                    variant="ghost"
                    onClick={() => {
                      setEditingSite(false)
                      setEditingPropertyId(null)
                    }}
                  >
                    Done
                  </Button>
                </div>
                {(
                  [
                    ['name', 'Name'],
                    ['address', 'Address'],
                    ['city', 'City'],
                    ['state', 'State'],
                    ['zip', 'ZIP'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="text-muted-foreground flex flex-col gap-1 text-xs"
                  >
                    {label}
                    <input
                      className={FIELD}
                      value={propertyDraft[key]}
                      onChange={(event) =>
                        setPropertyDraft((d) => ({
                          ...d,
                          [key]: event.target.value,
                        }))
                      }
                    />
                  </label>
                ))}
              </>
            ) : (
              canManage && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="touch"
                    variant="outline"
                    onClick={() => setEditingSite(true)}
                  >
                    Edit site
                  </Button>
                  {editingPropertyId === selectedProperty.id ? (
                    <Button size="touch" onClick={handleSaveBoundary}>
                      Save boundary
                    </Button>
                  ) : (
                    <Button
                      size="touch"
                      variant="outline"
                      onClick={() => {
                        setEditingPropertyId(selectedProperty.id)
                        setDrawing(false)
                      }}
                    >
                      Edit boundary
                    </Button>
                  )}
                </div>
              )
            )}
          </aside>
        )}

        {selected && (
          <aside className="absolute inset-x-0 bottom-0 z-[1100] flex max-h-[38vh] w-full flex-col gap-3 overflow-y-auto rounded-t-xl border-t border-border bg-background p-4 shadow-lg md:static md:z-auto md:max-h-none md:w-80 md:shrink-0 md:rounded-none md:border-t-0 md:border-l md:shadow-none">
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
                  className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 text-lg font-semibold tracking-tight outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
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
              <dd>
                {sqftToAcres(
                  editingId === selected.id && draftPolygon !== null
                    ? zoneAreaSqft(draftPolygon)
                    : selected.areaSqFt,
                ).toFixed(2)}{' '}
                acres
              </dd>
              <dt className="text-muted-foreground hidden md:block">Created</dt>
              <dd className="hidden md:block">
                {formatDate(selected.createdAt)}
              </dd>
            </dl>
            <div className="flex flex-wrap gap-2">
              <Button
                size="touch"
                onClick={() =>
                  void navigate(`/inspections?zone=${selected.id}`)
                }
              >
                Inspect
              </Button>
              {canEdit &&
                (editingId === selected.id ? (
                  <>
                    <Button
                      size="touch"
                      onClick={handleSaveShape}
                      disabled={saveZone.isPending}
                    >
                      Save shape
                    </Button>
                    <Button
                      size="touch"
                      variant="outline"
                      onClick={handleFillRemaining}
                      disabled={saveZone.isPending}
                    >
                      Fill remaining
                    </Button>
                    <Button
                      size="touch"
                      variant="outline"
                      onClick={handleTrimToFit}
                      disabled={saveZone.isPending}
                    >
                      Trim to fit
                    </Button>
                    <Button
                      size="touch"
                      variant="ghost"
                      onClick={handleCancelEdit}
                    >
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button
                    size="touch"
                    variant="outline"
                    disabled={drawing}
                    onClick={() => {
                      setError(null)
                      setEditingPropertyId(null)
                      setDrawingBoundary(false)
                      setPropertyId(selected.propertyId)
                      setEditingId(selected.id)
                    }}
                  >
                    Edit shape
                  </Button>
                ))}
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}
