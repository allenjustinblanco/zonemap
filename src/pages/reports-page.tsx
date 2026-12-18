import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Document, Image, Page, Text, pdf } from '@react-pdf/renderer'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  useCompanies,
  useCurrentUser,
  useInspections,
  useParts,
  useProperties,
  useWorkOrders,
  useZones,
} from '@/data/hooks'
import { useAuthStore } from '@/lib/auth-store'
import { can } from '@/lib/permissions'
import {
  datedForReport,
  formatInTimeZone,
  inspectionStatusCounts,
  lowStockParts,
  workOrderStatusCounts,
  zoneStatusCounts,
  zonesForReport,
} from '@/lib/reports'
import { Button } from '@/components/ui/button'
import { FIELD, PAGE } from '@/lib/ui'

type SignPadHandle = {
  clear: () => void
  isEmpty: () => boolean
  toDataURL: () => string
}

function SignPad({
  padRef,
  onEmptyChange,
}: {
  padRef: RefObject<SignPadHandle | null>
  onEmptyChange: (empty: boolean) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const onEmptyChangeRef = useRef(onEmptyChange)
  onEmptyChangeRef.current = onEmptyChange

  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null) return
    const ctx = canvas.getContext('2d')
    if (ctx === null) return
    const ratio = window.devicePixelRatio || 1
    let drawing = false
    let empty = true

    const resize = () => {
      const box = canvas.getBoundingClientRect()
      canvas.width = Math.max(1, Math.floor(box.width * ratio))
      canvas.height = Math.max(1, Math.floor(box.height * ratio))
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.strokeStyle = getComputedStyle(canvas).color
      ctx.lineWidth = 2
      ctx.lineCap = 'round'
      empty = true
      onEmptyChangeRef.current(true)
    }
    resize()

    const point = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect()
      return { x: event.clientX - box.left, y: event.clientY - box.top }
    }
    const onDown = (event: PointerEvent) => {
      drawing = true
      canvas.setPointerCapture(event.pointerId)
      const p = point(event)
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      if (empty) {
        empty = false
        onEmptyChangeRef.current(false)
      }
    }
    const onMove = (event: PointerEvent) => {
      if (!drawing) return
      const p = point(event)
      ctx.lineTo(p.x, p.y)
      ctx.stroke()
      if (empty) {
        empty = false
        onEmptyChangeRef.current(false)
      }
    }
    const onUp = () => {
      drawing = false
    }

    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    padRef.current = {
      clear: () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        empty = true
        onEmptyChangeRef.current(true)
      },
      isEmpty: () => empty,
      toDataURL: () => {
        const copy = document.createElement('canvas')
        copy.width = canvas.width
        copy.height = canvas.height
        const out = copy.getContext('2d')
        if (out === null) return canvas.toDataURL('image/png')
        out.fillStyle = '#ffffff'
        out.fillRect(0, 0, copy.width, copy.height)
        out.drawImage(canvas, 0, 0)
        return copy.toDataURL('image/png')
      },
    }
    return () => {
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      padRef.current = null
    }
  }, [padRef])

  return (
    <canvas
      ref={canvasRef}
      className="text-foreground h-full w-full touch-none"
    />
  )
}

function ReportPdf({
  companyName,
  timeZone,
  scopeLabel,
  zones,
  inspections,
  workOrders,
  lowStock,
  signature,
}: {
  companyName: string
  timeZone: string
  scopeLabel: string
  zones: ReturnType<typeof zoneStatusCounts>
  inspections: ReturnType<typeof inspectionStatusCounts>
  workOrders: ReturnType<typeof workOrderStatusCounts>
  lowStock: number
  signature: string | null
}) {
  return (
    <Document>
      <Page size="LETTER" style={{ padding: 36, fontSize: 12 }}>
        <Text style={{ fontSize: 18, marginBottom: 8 }}>
          {companyName} — ZoneMap report
        </Text>
        <Text style={{ marginBottom: 8 }}>{scopeLabel}</Text>
        <Text style={{ marginBottom: 16 }}>
          Generated {formatInTimeZone(new Date().toISOString(), timeZone)} (
          {timeZone})
        </Text>
        <Text>
          Zones — OK {zones.ok}, Attention {zones.attention}, Broken{' '}
          {zones.broken}, Off {zones.off}
        </Text>
        <Text>
          Inspections — Pass {inspections.pass}, Partial {inspections.partial},
          Fail {inspections.fail}
        </Text>
        <Text>
          Work orders — Open {workOrders.open}, In progress{' '}
          {workOrders.in_progress}, Closed {workOrders.closed}
        </Text>
        <Text>Low-stock parts: {lowStock}</Text>
        {signature ? (
          <>
            <Text style={{ marginTop: 24, marginBottom: 8 }}>Signed off</Text>
            <Image src={signature} style={{ width: 240, height: 90 }} />
          </>
        ) : null}
      </Page>
    </Document>
  )
}

export function ReportsPage() {
  const companyId = useAuthStore((s) => s.session?.companyId ?? '')
  const { user } = useCurrentUser()
  const companies = useCompanies()
  const zonesQuery = useZones(companyId)
  const propertiesQuery = useProperties(companyId)
  const inspectionsQuery = useInspections(companyId)
  const workOrdersQuery = useWorkOrders(companyId)
  const partsQuery = useParts(companyId)
  const pad = useRef<SignPadHandle | null>(null)
  const [signature, setSignature] = useState<string | null>(null)
  const [signed, setSigned] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [propertyId, setPropertyId] = useState<string | undefined>()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const allowed = user !== undefined && can(user, 'reports.view')
  const company = companies.data?.find((item) => item.id === companyId)
  const timeZone = company?.timezone ?? 'America/Chicago'

  const properties = useMemo(
    () =>
      [...(propertiesQuery.data ?? [])].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    [propertiesQuery.data],
  )
  const zonePropertyById = useMemo(
    () => new Map((zonesQuery.data ?? []).map((z) => [z.id, z.propertyId])),
    [zonesQuery.data],
  )
  const scopedZones = useMemo(
    () => zonesForReport(zonesQuery.data ?? [], propertyId),
    [zonesQuery.data, propertyId],
  )
  const scopedInspections = useMemo(
    () =>
      datedForReport(
        inspectionsQuery.data ?? [],
        (item) => item.date,
        { propertyId, from, to },
        zonePropertyById,
      ),
    [inspectionsQuery.data, propertyId, from, to, zonePropertyById],
  )
  const scopedOrders = useMemo(
    () =>
      datedForReport(
        workOrdersQuery.data ?? [],
        (item) => item.createdAt,
        { propertyId, from, to },
        zonePropertyById,
      ),
    [workOrdersQuery.data, propertyId, from, to, zonePropertyById],
  )
  const zoneCounts = useMemo(() => zoneStatusCounts(scopedZones), [scopedZones])
  const inspectionCounts = useMemo(
    () => inspectionStatusCounts(scopedInspections),
    [scopedInspections],
  )
  const woCounts = useMemo(
    () => workOrderStatusCounts(scopedOrders),
    [scopedOrders],
  )
  const low = useMemo(
    () => lowStockParts(partsQuery.data ?? []),
    [partsQuery.data],
  )
  const propertyName =
    propertyId === undefined
      ? 'All properties'
      : (properties.find((p) => p.id === propertyId)?.name ?? 'Property')
  const rangeLabel =
    from === '' && to === ''
      ? 'All dates'
      : `${from === '' ? '…' : from} → ${to === '' ? '…' : to}`
  const scopeLabel = `${propertyName} · ${rangeLabel}`

  const chartData = [
    { name: 'OK', value: zoneCounts.ok, fill: 'var(--zone-ok)' },
    {
      name: 'Attention',
      value: zoneCounts.attention,
      fill: 'var(--zone-attention)',
    },
    { name: 'Broken', value: zoneCounts.broken, fill: 'var(--zone-broken)' },
    { name: 'Off', value: zoneCounts.off, fill: 'var(--zone-off)' },
  ]

  const loading =
    zonesQuery.isPending ||
    inspectionsQuery.isPending ||
    workOrdersQuery.isPending ||
    partsQuery.isPending
  const loadError =
    zonesQuery.isError ||
    inspectionsQuery.isError ||
    workOrdersQuery.isError ||
    partsQuery.isError

  if (!allowed) {
    return (
      <p className="text-muted-foreground p-4 text-sm">
        You cannot view reports.
      </p>
    )
  }

  const exportPdf = async () => {
    const fromPad =
      pad.current !== null && !pad.current.isEmpty()
        ? pad.current.toDataURL()
        : null
    const mark = fromPad ?? signature
    if (fromPad !== null) setSignature(fromPad)
    try {
      const blob = await pdf(
        <ReportPdf
          companyName={company?.name ?? 'Company'}
          timeZone={timeZone}
          scopeLabel={scopeLabel}
          zones={zoneCounts}
          inspections={inspectionCounts}
          workOrders={woCounts}
          lowStock={low.length}
          signature={mark}
        />,
      ).toBlob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'zonemap-report.pdf'
      link.click()
      URL.revokeObjectURL(url)
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Could not export PDF.',
      )
    }
  }

  return (
    <div className={PAGE}>
      <h1 className="text-lg font-semibold">Reports</h1>
      <p className="text-muted-foreground text-sm">
        Times shown in {timeZone}.{' '}
        {formatInTimeZone(new Date().toISOString(), timeZone)}
      </p>
      <div className="flex flex-col gap-2">
        <select
          value={propertyId ?? ''}
          onChange={(event) =>
            setPropertyId(
              event.target.value === '' ? undefined : event.target.value,
            )
          }
          aria-label="Filter by property"
          className={FIELD}
        >
          <option value="">All properties</option>
          {properties.map((property) => (
            <option key={property.id} value={property.id}>
              {property.name}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-2">
          <label className="text-muted-foreground flex min-w-0 flex-1 flex-col gap-1 text-xs">
            From
            <input
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className={FIELD}
            />
          </label>
          <label className="text-muted-foreground flex min-w-0 flex-1 flex-col gap-1 text-xs">
            To
            <input
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className={FIELD}
            />
          </label>
        </div>
        <p className="text-muted-foreground text-xs">{scopeLabel}</p>
      </div>
      {error && <p className="text-destructive text-sm">{error}</p>}
      {loadError && (
        <p className="text-destructive text-sm">Could not load report data.</p>
      )}
      {loading && <p className="text-muted-foreground text-sm">Loading…</p>}
      <div className="h-[14rem] w-full min-w-0 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="value">
              {chartData.map((row) => (
                <Cell key={row.name} fill={row.fill} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        <li>
          Inspections — pass {inspectionCounts.pass}, partial{' '}
          {inspectionCounts.partial}, fail {inspectionCounts.fail}
        </li>
        <li>
          Work orders — open {woCounts.open}, in progress {woCounts.in_progress}
          , closed {woCounts.closed}
        </li>
        <li>
          Low stock (≤5):{' '}
          {low.length === 0
            ? 'none'
            : `${low.length} parts — ${low
                .slice(0, 4)
                .map((p) => p.name)
                .join(', ')}${low.length > 4 ? '…' : ''}`}
        </li>
      </ul>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Sign off</p>
        <div className="border-border h-32 w-full max-w-md border">
          <SignPad
            padRef={pad}
            onEmptyChange={(empty) => {
              setSigned(!empty)
              if (empty) setSignature(null)
            }}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="touch"
            variant="outline"
            onClick={() => {
              pad.current?.clear()
              setSignature(null)
              setSigned(false)
            }}
          >
            Clear signature
          </Button>
          <Button
            size="touch"
            variant="outline"
            onClick={() => {
              const data = pad.current?.toDataURL()
              setSignature(data && !pad.current?.isEmpty() ? data : null)
            }}
          >
            Capture signature
          </Button>
        </div>
        {signature && (
          <p className="text-muted-foreground text-xs">Signature captured.</p>
        )}
      </div>
      <Button
        size="touch"
        className="w-full max-w-md"
        disabled={!signed}
        onClick={() => void exportPdf()}
      >
        Download PDF
      </Button>
    </div>
  )
}
