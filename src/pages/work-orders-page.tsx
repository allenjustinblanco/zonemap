import { useMemo, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import {
  workOrderStatusSchema,
  type WorkOrder,
  type WorkOrderStatus,
} from '@/data/schema'
import {
  useCurrentUser,
  useParts,
  useProperties,
  useSaveWorkOrder,
  useUsers,
  useWorkOrders,
  useZones,
} from '@/data/hooks'
import { useAuthStore } from '@/lib/auth-store'
import { computeWorkOrderTotal } from '@/lib/costs'
import { can } from '@/lib/permissions'
import { FIELD, SEARCH } from '@/lib/ui'
import {
  filterWorkOrders,
  formatUsd,
  stockDeltasForClose,
  workOrderStatusLabel,
} from '@/lib/work-orders'
import { formatDate } from '@/lib/zones'
import { ListDetail } from '@/components/list-detail'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const STATUSES = Object.values(workOrderStatusSchema.enum)

export function WorkOrdersPage() {
  const companyId = useAuthStore((s) => s.session?.companyId ?? '')
  const userId = useAuthStore((s) => s.session?.userId ?? '')
  const { user } = useCurrentUser()
  const ordersQuery = useWorkOrders(companyId)
  const propertiesQuery = useProperties(companyId)
  const zonesQuery = useZones(companyId)
  const partsQuery = useParts(companyId)
  const usersQuery = useUsers(companyId)
  const save = useSaveWorkOrder(companyId)

  const canCreate = user !== undefined && can(user, 'workOrders.create')
  const canAssign = user !== undefined && can(user, 'workOrders.assign')
  const canClose = user !== undefined && can(user, 'workOrders.close')

  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<
    WorkOrderStatus | undefined
  >()
  const [propertyFilter, setPropertyFilter] = useState<string | undefined>()
  const [assigneeFilter, setAssigneeFilter] = useState<string>('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [zoneId, setZoneId] = useState('')
  const [notes, setNotes] = useState('')
  const [assignee, setAssignee] = useState('')
  const [partId, setPartId] = useState('')
  const [qty, setQty] = useState('1')
  const [hours, setHours] = useState('1')

  const zones = useMemo(
    () =>
      [...(zonesQuery.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [zonesQuery.data],
  )
  const parts = useMemo(
    () =>
      [...(partsQuery.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [partsQuery.data],
  )
  const users = useMemo(
    () => (usersQuery.data ?? []).filter((item) => item.active),
    [usersQuery.data],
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
  const userNameById = useMemo(
    () => new Map(users.map((u) => [u.id, u.name])),
    [users],
  )
  const partsById = useMemo(() => new Map(parts.map((p) => [p.id, p])), [parts])
  const orders = useMemo(() => {
    const list = [...(ordersQuery.data ?? [])]
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    return list
  }, [ordersQuery.data])
  const filtered = useMemo(
    () =>
      filterWorkOrders(
        orders,
        {
          status: statusFilter,
          propertyId: propertyFilter,
          assignedToId:
            assigneeFilter === '' || assigneeFilter === 'unassigned'
              ? undefined
              : assigneeFilter,
          unassigned: assigneeFilter === 'unassigned',
          query,
        },
        zoneNameById,
        zonePropertyById,
      ),
    [
      orders,
      statusFilter,
      propertyFilter,
      assigneeFilter,
      query,
      zoneNameById,
      zonePropertyById,
    ],
  )
  const selected = orders.find((item) => item.id === selectedId) ?? null

  const submitCreate = () => {
    if (zoneId === '') {
      setError('Pick a zone.')
      return
    }
    const workOrder: WorkOrder = {
      id: crypto.randomUUID(),
      companyId,
      zoneId,
      createdById: userId,
      status: 'open',
      parts: [],
      laborHours: 0,
      laborRate: 65,
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    }
    void save
      .mutateAsync({ kind: 'create', workOrder, event: 'work_order_created' })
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
              : 'Could not create work order.',
          )
        },
      )
  }

  const fail = (reason: unknown) => {
    setError(
      reason instanceof Error ? reason.message : 'Could not update work order.',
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
          placeholder="Search work orders…"
          aria-label="Search work orders"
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
        <select
          value={assigneeFilter}
          onChange={(event) => setAssigneeFilter(event.target.value)}
          aria-label="Filter by assignee"
          className={`${FIELD} md:w-56`}
        >
          <option value="">Anyone</option>
          <option value="unassigned">Unassigned</option>
          {users.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-1">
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
              {workOrderStatusLabel(value)}
            </Button>
          ))}
        </div>
        {canCreate && (
          <Button
            size="touch"

            onClick={() => {
              setCreating(true)
              setSelectedId(null)
              setZoneId(zones[0]?.id ?? '')
              setNotes('')
              setError(null)
            }}
          >
            New work order
          </Button>
        )}
        {error && <p className="text-destructive w-full text-sm">{error}</p>}
      </div>

      <ListDetail
        selected={selectedVisible}
        emptyHint="Select a work order."
        list={
          <ul aria-label="Work orders">
            {ordersQuery.isPending && (
              <li className="text-muted-foreground p-4 text-sm">Loading…</li>
            )}
            {filtered.map((order) => (
              <li key={order.id}>
                <button
                  type="button"
                  className="hover:bg-muted flex min-h-14 w-full flex-col items-start gap-0.5 border-b border-border px-4 py-3 text-left"
                  onClick={() => {
                    setCreating(false)
                    setSelectedId(order.id)
                    setAssignee(order.assignedToId ?? '')
                  }}
                >
                  <span className="font-medium">
                    {zoneNameById.get(order.zoneId) ?? 'Zone'}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {workOrderStatusLabel(order.status)} ·{' '}
                    {propertyNameById.get(
                      zonePropertyById.get(order.zoneId) ?? '',
                    ) ?? 'Site'}{' '}
                    · {formatDate(order.createdAt)}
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
                className="text-muted-foreground inline-flex min-h-11 items-center gap-2 self-start text-sm md:hidden"
                onClick={() => setCreating(false)}
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <h2 className="text-lg font-semibold">New work order</h2>
              <label className="text-muted-foreground flex flex-col gap-1 text-xs">
                Zone
                <select
                  className={FIELD}
                  value={zoneId}
                  onChange={(e) => setZoneId(e.target.value)}
                >
                  {zones.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {zone.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-muted-foreground flex flex-col gap-1 text-xs">
                Notes
                <textarea
                  className={`${FIELD} min-h-24 py-2`}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
              <Button
                className="min-h-11 w-full"
                disabled={save.isPending}
                onClick={submitCreate}
              >
                Create
              </Button>
            </div>
          ) : selected ? (
            <div className="flex flex-col gap-3 p-4">
              <button
                type="button"
                className="text-muted-foreground inline-flex min-h-11 items-center gap-2 self-start text-sm md:hidden"
                onClick={() => setSelectedId(null)}
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <h2 className="text-lg font-semibold">
                {zoneNameById.get(selected.zoneId) ?? 'Zone'}
              </h2>
              <p className="text-sm">
                {workOrderStatusLabel(selected.status)} ·{' '}
                {formatDate(selected.createdAt)}
              </p>
              {selected.notes && <p className="text-sm">{selected.notes}</p>}
              <p className="text-sm">
                Total {formatUsd(computeWorkOrderTotal(selected, partsById))}
              </p>
              <p className="text-muted-foreground text-xs">
                Assigned to{' '}
                {selected.assignedToId
                  ? (userNameById.get(selected.assignedToId) ?? '—')
                  : 'nobody'}
              </p>
              {canAssign && selected.status !== 'closed' && (
                <div className="flex flex-col gap-2">
                  <select
                    className={FIELD}
                    value={assignee}
                    onChange={(e) => setAssignee(e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {users.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                  <Button
                    className="min-h-11 w-full"
                    variant="outline"
                    disabled={save.isPending || assignee === ''}
                    onClick={() => {
                      void save
                        .mutateAsync({
                          kind: 'update',
                          id: selected.id,
                          patch: {
                            assignedToId: assignee,
                            status:
                              selected.status === 'open'
                                ? 'in_progress'
                                : selected.status,
                          },
                          event: 'work_order_assigned',
                        })
                        .then(() => setError(null), fail)
                    }}
                  >
                    Assign
                  </Button>
                </div>
              )}
              {selected.status !== 'closed' && (
                <div className="flex flex-col gap-2">
                  <p className="text-muted-foreground text-xs">Add part</p>
                  <select
                    className={FIELD}
                    value={partId}
                    onChange={(e) => setPartId(e.target.value)}
                  >
                    <option value="">Part</option>
                    {parts.map((part) => (
                      <option key={part.id} value={part.id}>
                        {part.name} ({part.stock} in stock)
                      </option>
                    ))}
                  </select>
                  <input
                    className={FIELD}
                    inputMode="numeric"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    aria-label="Quantity"
                  />
                  <Button
                    className="min-h-11 w-full"
                    variant="outline"
                    disabled={partId === '' || save.isPending}
                    onClick={() => {
                      const quantity = Number.parseInt(qty, 10)
                      if (!Number.isFinite(quantity) || quantity < 1) {
                        setError('Quantity must be at least 1.')
                        return
                      }
                      void save
                        .mutateAsync({
                          kind: 'update',
                          id: selected.id,
                          patch: {
                            parts: [...selected.parts, { partId, quantity }],
                          },
                        })
                        .then(() => {
                          setPartId('')
                          setError(null)
                        }, fail)
                    }}
                  >
                    Add part
                  </Button>
                  <label className="text-muted-foreground flex flex-col gap-1 text-xs">
                    Labor hours
                    <input
                      className={FIELD}
                      inputMode="decimal"
                      value={hours}
                      onChange={(e) => setHours(e.target.value)}
                    />
                  </label>
                  <Button
                    className="min-h-11 w-full"
                    variant="outline"
                    disabled={save.isPending}
                    onClick={() => {
                      const laborHours = Number.parseFloat(hours)
                      if (!Number.isFinite(laborHours) || laborHours < 0) {
                        setError('Hours must be 0 or more.')
                        return
                      }
                      void save
                        .mutateAsync({
                          kind: 'update',
                          id: selected.id,
                          patch: { laborHours },
                        })
                        .then(() => setError(null), fail)
                    }}
                  >
                    Save hours
                  </Button>
                </div>
              )}
              {canClose && selected.status !== 'closed' && (
                <Button
                  className="min-h-11 w-full"
                  disabled={save.isPending}
                  onClick={() => {
                    try {
                      const stock = stockDeltasForClose(
                        selected.parts,
                        partsById,
                      ).map((d) => ({
                        partId: d.partId,
                        stock: d.nextStock,
                      }))
                      void save
                        .mutateAsync({
                          kind: 'update',
                          id: selected.id,
                          patch: {
                            status: 'closed',
                            closedAt: new Date().toISOString(),
                          },
                          event: 'work_order_closed',
                          stock,
                        })
                        .then(() => setError(null), fail)
                    } catch (reason) {
                      fail(reason)
                    }
                  }}
                >
                  Close & deduct stock
                </Button>
              )}
            </div>
          ) : null
        }
      />
    </div>
  )
}
