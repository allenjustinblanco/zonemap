import { useMemo, useRef, useState } from 'react'
import { Document, Page, Text, pdf } from '@react-pdf/renderer'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import SignatureCanvas from 'react-signature-canvas'
import {
  useCompanies,
  useCurrentUser,
  useInspections,
  useParts,
  useWorkOrders,
  useZones,
} from '@/data/hooks'
import { useAuthStore } from '@/lib/auth-store'
import { can } from '@/lib/permissions'
import {
  formatInTimeZone,
  inspectionStatusCounts,
  lowStockParts,
  workOrderStatusCounts,
  zoneStatusCounts,
} from '@/lib/reports'
import { Button } from '@/components/ui/button'

function ReportPdf({
  companyName,
  timeZone,
  zones,
  inspections,
  workOrders,
  lowStock,
  signature,
}: {
  companyName: string
  timeZone: string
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
        {signature && (
          <Text style={{ marginTop: 24 }}>Signed off on device.</Text>
        )}
      </Page>
    </Document>
  )
}

export function ReportsPage() {
  const companyId = useAuthStore((s) => s.session?.companyId ?? '')
  const { user } = useCurrentUser()
  const companies = useCompanies()
  const zonesQuery = useZones(companyId)
  const inspectionsQuery = useInspections(companyId)
  const workOrdersQuery = useWorkOrders(companyId)
  const partsQuery = useParts(companyId)
  const pad = useRef<SignatureCanvas>(null)
  const [signature, setSignature] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const allowed = user !== undefined && can(user, 'reports.view')
  const company = companies.data?.find((item) => item.id === companyId)
  const timeZone = company?.timezone ?? 'America/Chicago'

  const zoneCounts = useMemo(
    () => zoneStatusCounts(zonesQuery.data ?? []),
    [zonesQuery.data],
  )
  const inspectionCounts = useMemo(
    () => inspectionStatusCounts(inspectionsQuery.data ?? []),
    [inspectionsQuery.data],
  )
  const woCounts = useMemo(
    () => workOrderStatusCounts(workOrdersQuery.data ?? []),
    [workOrdersQuery.data],
  )
  const low = useMemo(
    () => lowStockParts(partsQuery.data ?? []),
    [partsQuery.data],
  )

  const chartData = [
    { name: 'OK', value: zoneCounts.ok },
    { name: 'Attention', value: zoneCounts.attention },
    { name: 'Broken', value: zoneCounts.broken },
    { name: 'Off', value: zoneCounts.off },
  ]

  if (!allowed) {
    return (
      <p className="text-muted-foreground p-4 text-sm">
        You cannot view reports.
      </p>
    )
  }

  const exportPdf = async () => {
    try {
      const blob = await pdf(
        <ReportPdf
          companyName={company?.name ?? 'Company'}
          timeZone={timeZone}
          zones={zoneCounts}
          inspections={inspectionCounts}
          workOrders={woCounts}
          lowStock={low.length}
          signature={signature}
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
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <h1 className="text-lg font-semibold">Reports</h1>
      <p className="text-muted-foreground text-sm">
        Times shown in {timeZone}.{' '}
        {formatInTimeZone(new Date().toISOString(), timeZone)}
      </p>
      {error && <p className="text-destructive text-sm">{error}</p>}
      <div className="h-56 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="value" fill="var(--color-primary)" />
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
          {low.length === 0 ? 'none' : low.map((p) => p.name).join(', ')}
        </li>
      </ul>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Sign off</p>
        <div className="border-border h-32 w-full max-w-md border">
          <SignatureCanvas
            ref={pad}
            penColor="currentColor"
            canvasProps={{ className: 'h-full w-full touch-none' }}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            className="min-h-11"
            variant="outline"
            onClick={() => {
              pad.current?.clear()
              setSignature(null)
            }}
          >
            Clear signature
          </Button>
          <Button
            className="min-h-11"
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
        className="min-h-11 w-full max-w-md"
        onClick={() => void exportPdf()}
      >
        Download PDF
      </Button>
    </div>
  )
}
