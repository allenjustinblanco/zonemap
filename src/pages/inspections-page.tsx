import { useMemo, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import {
  inspectionStatusSchema,
  type Inspection,
  type InspectionFinding,
  type InspectionStatus,
} from '@/data/schema'
import {
  useCurrentUser,
  useInspections,
  useProperties,
  useRecordInspection,
  useZones,
} from '@/data/hooks'
import { useAuthStore } from '@/lib/auth-store'
import {
  filterInspections,
  inspectionStatusLabel,
  zoneStatusFromInspection,
} from '@/lib/inspections'
import { formatDate } from '@/lib/zones'
import { FIELD, SEARCH } from '@/lib/ui'
import { ListDetail } from '@/components/list-detail'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const STATUSES = Object.values(inspectionStatusSchema.enum)

function readPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read photo'))
    reader.readAsDataURL(file)
  })
}

export function InspectionsPage() {
  const companyId = useAuthStore((s) => s.session?.companyId ?? '')
  const userId = useAuthStore((s) => s.session?.userId ?? '')
  const { user } = useCurrentUser()
  const inspectionsQuery = useInspections(companyId)
  const propertiesQuery = useProperties(companyId)
  const zonesQuery = useZones(companyId)
  const record = useRecordInspection(companyId)
  const [searchParams] = useSearchParams()
  const seededZone = searchParams.get('zone') ?? ''

  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<
    InspectionStatus | undefined
  >()
  const [propertyFilter, setPropertyFilter] = useState<string | undefined>()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(seededZone !== '')
  const [error, setError] = useState<string | null>(null)

  const [zoneId, setZoneId] = useState(seededZone)
  const [status, setStatus] = useState<InspectionStatus>('pass')
  const [notes, setNotes] = useState('')
  const [findingNote, setFindingNote] = useState('')
  const [findings, setFindings] = useState<InspectionFinding[]>([])
  const [photos, setPhotos] = useState<string[]>([])

  const zones = useMemo(
    () =>
      [...(zonesQuery.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [zonesQuery.data],
  )
  const properties = useMemo(
    () =>
      [...(propertiesQuery.data ?? [])].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    [propertiesQuery.data],
  )
  const zoneNameById = useMemo(
    () => new Map(zones.map((z) => [z.id, z.name])),
    [zones],
  )
  const zonePropertyById = useMemo(
    () => new Map(zones.map((z) => [z.id, z.propertyId])),
    [zones],
  )
  const propertyNameById = useMemo(
    () => new Map(properties.map((p) => [p.id, p.name])),
    [properties],
  )
  const inspections = useMemo(() => {
    const list = [...(inspectionsQuery.data ?? [])]
    list.sort((a, b) => b.date.localeCompare(a.date))
    return list
  }, [inspectionsQuery.data])
  const filtered = useMemo(
    () =>
      filterInspections(
        inspections,
        { status: statusFilter, propertyId: propertyFilter, query },
        zoneNameById,
        zonePropertyById,
      ),
    [
      inspections,
      statusFilter,
      propertyFilter,
      query,
      zoneNameById,
      zonePropertyById,
    ],
  )
  const selected = inspections.find((item) => item.id === selectedId) ?? null

  const resetForm = () => {
    setZoneId(zones[0]?.id ?? '')
    setStatus('pass')
    setNotes('')
    setFindingNote('')
    setFindings([])
    setPhotos([])
    setError(null)
  }

  const startCreate = () => {
    resetForm()
    setSelectedId(null)
    setCreating(true)
  }

  const handlePhoto = async (files: FileList | null) => {
    if (files === null || files.length === 0) return
    try {
      const next = await readPhoto(files[0])
      setPhotos((current) =>
        current.length >= 4 ? current : [...current, next],
      )
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Could not read photo.',
      )
    }
  }

  const submit = () => {
    if (user === undefined) return
    if (zoneId === '') {
      setError('Pick a zone.')
      return
    }
    const inspection: Inspection = {
      id: crypto.randomUUID(),
      companyId,
      zoneId,
      inspectorId: userId,
      date: new Date().toISOString(),
      status,
      notes: notes.trim(),
      findings,
      photos: photos.length > 0 ? photos : undefined,
    }
    void record
      .mutateAsync({ inspection, zoneStatus: zoneStatusFromInspection(status) })
      .then(
        (saved) => {
          setCreating(false)
          setSelectedId(saved.id)
          setError(null)
        },
        (reason: unknown) => {
          setError(
            reason instanceof Error
              ? reason.message
              : 'Could not save inspection.',
          )
        },
      )
  }

  const selectedVisible = creating || selected !== null

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className={cn(
          'flex flex-wrap items-center gap-2 border-b border-border p-3',
          selectedVisible && 'hidden md:flex',
        )}
      >
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search inspections…"
          aria-label="Search inspections"
          className={`${SEARCH} min-w-0 flex-1`}
        />
        <select
          value={propertyFilter ?? ''}
          onChange={(event) =>
            setPropertyFilter(
              event.target.value === '' ? undefined : event.target.value,
            )
          }
          aria-label="Filter by property"
          className={`${FIELD} md:w-56`}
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
          aria-label="Filter by result"
        >
          <Button
            size="touch"
            variant={statusFilter === undefined ? 'default' : 'outline'}
            onClick={() => setStatusFilter(undefined)}
          >
            All
          </Button>
          {STATUSES.map((value) => (
            <Button
              key={value}
              size="touch"
              variant={statusFilter === value ? 'default' : 'outline'}
              onClick={() =>
                setStatusFilter(statusFilter === value ? undefined : value)
              }
            >
              {inspectionStatusLabel(value)}
            </Button>
          ))}
        </div>
        <Button
          size="touch"

          onClick={startCreate}
        >
          New inspection
        </Button>
        {error && <p className="text-destructive w-full text-sm">{error}</p>}
      </div>

      <ListDetail
        selected={selectedVisible}
        emptyHint="Select an inspection."
        list={
          <ul aria-label="Inspections">
            {inspectionsQuery.isPending && (
              <li className="text-muted-foreground p-4 text-sm">Loading…</li>
            )}
            {inspectionsQuery.isError && (
              <li className="text-destructive p-4 text-sm">
                Could not load inspections.
              </li>
            )}
            {filtered.map((inspection) => (
              <li key={inspection.id}>
                <button
                  type="button"
                  onClick={() => {
                    setCreating(false)
                    setSelectedId(inspection.id)
                  }}
                  className="hover:bg-muted flex min-h-14 w-full flex-col items-start gap-0.5 border-b border-border px-4 py-3 text-left"
                >
                  <span className="font-medium">
                    {zoneNameById.get(inspection.zoneId) ?? 'Zone'}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {inspectionStatusLabel(inspection.status)} ·{' '}
                    {propertyNameById.get(
                      zonePropertyById.get(inspection.zoneId) ?? '',
                    ) ?? 'Site'}{' '}
                    · {formatDate(inspection.date)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        }
        detail={
          creating ? (
            <div className="flex flex-col gap-3 p-4">
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center gap-2 self-start text-sm md:hidden"
                onClick={() => setCreating(false)}
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <h2 className="text-lg font-semibold">New inspection</h2>
              <label className="text-muted-foreground flex flex-col gap-1 text-xs">
                Zone
                <select
                  className={FIELD}
                  value={zoneId}
                  onChange={(event) => setZoneId(event.target.value)}
                >
                  <option value="">Select zone</option>
                  {zones.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {zone.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-muted-foreground flex flex-col gap-1 text-xs">
                Result
                <select
                  className={FIELD}
                  value={status}
                  onChange={(event) =>
                    setStatus(event.target.value as InspectionStatus)
                  }
                >
                  {STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {inspectionStatusLabel(value)}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-muted-foreground text-xs">
                Saving will set the zone to {zoneStatusFromInspection(status)}.
              </p>
              <label className="text-muted-foreground flex flex-col gap-1 text-xs">
                Notes
                <textarea
                  className={`${FIELD} min-h-24 py-2`}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </label>
              <div className="flex flex-col gap-2">
                <p className="text-muted-foreground text-xs">Findings</p>
                {findings.map((finding) => (
                  <p key={finding.id} className="text-sm">
                    {finding.severity}: {finding.note}
                  </p>
                ))}
                <div className="flex gap-2">
                  <input
                    className={FIELD}
                    placeholder="Finding note"
                    value={findingNote}
                    onChange={(event) => setFindingNote(event.target.value)}
                  />
                  <Button
                    className="min-h-11"
                    variant="outline"
                    onClick={() => {
                      const note = findingNote.trim()
                      if (note.length === 0) return
                      setFindings((current) => [
                        ...current,
                        {
                          id: crypto.randomUUID(),
                          note,
                          severity: status === 'fail' ? 'high' : 'medium',
                          resolved: false,
                        },
                      ])
                      setFindingNote('')
                    }}
                  >
                    Add
                  </Button>
                </div>
              </div>
              <label className="text-muted-foreground flex min-h-11 flex-col gap-1 text-xs">
                Photo
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="text-foreground min-h-11 text-sm"
                  onChange={(event) => {
                    void handlePhoto(event.target.files)
                    event.target.value = ''
                  }}
                />
              </label>
              {photos.length > 0 && (
                <div className="flex gap-2 overflow-x-auto">
                  {photos.map((src, index) => (
                    <img
                      key={index}
                      src={src}
                      alt={`Inspection photo ${index + 1}`}
                      className="h-24 w-24 shrink-0 rounded-lg object-cover"
                    />
                  ))}
                </div>
              )}
              <Button
                className="min-h-11 w-full"
                disabled={record.isPending}
                onClick={submit}
              >
                Save inspection
              </Button>
            </div>
          ) : selected ? (
            <div className="flex flex-col gap-3 p-4">
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center gap-2 self-start text-sm md:hidden"
                onClick={() => setSelectedId(null)}
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <h2 className="text-lg font-semibold">
                {zoneNameById.get(selected.zoneId) ?? 'Zone'}
              </h2>
              <p className="text-sm">
                {inspectionStatusLabel(selected.status)} ·{' '}
                {formatDate(selected.date)}
              </p>
              {selected.notes && <p className="text-sm">{selected.notes}</p>}
              {selected.findings.length > 0 && (
                <ul className="flex flex-col gap-1 text-sm">
                  {selected.findings.map((finding) => (
                    <li key={finding.id}>
                      {finding.severity}: {finding.note}
                      {finding.resolved ? ' (resolved)' : ''}
                    </li>
                  ))}
                </ul>
              )}
              {selected.photos && selected.photos.length > 0 && (
                <div className="flex gap-2 overflow-x-auto">
                  {selected.photos.map((src, index) => (
                    <img
                      key={index}
                      src={src}
                      alt={`Photo ${index + 1}`}
                      className="h-24 w-24 shrink-0 rounded-lg object-cover"
                    />
                  ))}
                </div>
              )}
            </div>
          ) : null
        }
      />
    </div>
  )
}
