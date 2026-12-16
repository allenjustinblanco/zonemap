import { useEffect, useMemo, useState } from 'react'
import { MapContainer, Polygon, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { zoneStatusSchema, type ZoneStatus } from '@/data/schema'
import { useProperties, useZones } from '@/data/hooks'
import { useAuthStore } from '@/lib/auth-store'
import { sqftToAcres } from '@/lib/geo'
import {
  filterZones,
  formatDate,
  polygonToLatLngs,
  statusLabel,
  zonePathClass,
  zonesBounds,
} from '@/lib/zones'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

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
function MapBridge({ bounds }: { bounds: [[number, number], [number, number]] | null }) {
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

export function ZonesPage() {
  const companyId = useAuthStore((s) => s.session?.companyId ?? '')
  const zonesQuery = useZones(companyId)
  const propertiesQuery = useProperties(companyId)

  const [statusFilter, setStatusFilter] = useState<ZoneStatus | undefined>()
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  // Stable identity while the query is loading so downstream memos don't churn.
  const zones = useMemo(() => zonesQuery.data ?? [], [zonesQuery.data])
  const filtered = useMemo(
    () => filterZones(zones, { status: statusFilter, query }),
    [zones, statusFilter, query],
  )
  const bounds = useMemo(() => zonesBounds(filtered), [filtered])

  const selected = zones.find((zone) => zone.id === selectedId) ?? null
  const selectedProperty = selected
    ? propertiesQuery.data?.find((property) => property.id === selected.propertyId)
    : undefined

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search zones…"
          aria-label="Search zones by name"
          className="h-8 w-56 rounded-lg border border-border bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <div className="flex items-center gap-1" role="group" aria-label="Filter by status">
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
              onClick={() => setStatusFilter(statusFilter === status ? undefined : status)}
            >
              {statusLabel(status)}
            </Button>
          ))}
        </div>
        <span className="ml-auto text-xs text-muted-foreground">
          {zones.length === 0
            ? 'Loading…'
            : filtered.length === 0
              ? 'No zones match.'
              : `${filtered.length} of ${zones.length} zones`}
        </span>
      </div>

      <div className="flex min-h-0 flex-1">
        <MapContainer
          center={[29.76, -98.5]}
          zoom={8}
          className="flex-1"
          aria-label="Zone map"
        >
          <TileLayer
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            attribution="Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics"
            maxZoom={19}
          />
          <MapBridge bounds={bounds} />
          {filtered.map((zone) => {
            const isSelected = zone.id === selectedId
            return (
              <Polygon
                // Leaflet reads `className` only when the path is created, so
                // remount on selection change to swap the stroke styles.
                key={`${zone.id}:${isSelected ? 'sel' : 'unsel'}`}
                positions={polygonToLatLngs(zone)}
                pathOptions={{ className: zonePathClass(zone.status, isSelected) }}
                eventHandlers={{
                  click: () => setSelectedId((id) => (id === zone.id ? null : zone.id)),
                }}
              />
            )
          })}
        </MapContainer>

        {selected && (
          <aside className="flex w-80 shrink-0 flex-col gap-3 overflow-y-auto border-l border-border bg-background p-4">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight">{selected.name}</h2>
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
              <dd>{selectedProperty?.name ?? '—'}</dd>
              <dt className="text-muted-foreground">Area</dt>
              <dd>{sqftToAcres(selected.areaSqFt).toFixed(2)} acres</dd>
              <dt className="text-muted-foreground">Created</dt>
              <dd>{formatDate(selected.createdAt)}</dd>
            </dl>
          </aside>
        )}
      </div>
    </div>
  )
}