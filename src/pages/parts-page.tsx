import { useMemo, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import type { Part } from '@/data/schema'
import { useCurrentUser, useParts, useSavePart } from '@/data/hooks'
import { useAuthStore } from '@/lib/auth-store'
import { can } from '@/lib/permissions'
import { FIELD, SEARCH } from '@/lib/ui'
import { filterParts, type PartStockFilter } from '@/lib/parts'
import { formatUsd } from '@/lib/work-orders'
import { ListDetail } from '@/components/list-detail'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function PartsPage() {
  const companyId = useAuthStore((s) => s.session?.companyId ?? '')
  const { user } = useCurrentUser()
  const partsQuery = useParts(companyId)
  const save = useSavePart(companyId)
  const canAdjust = user !== undefined && can(user, 'parts.adjustStock')

  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string | undefined>()
  const [stockFilter, setStockFilter] = useState<PartStockFilter | undefined>()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [delta, setDelta] = useState('1')
  const [draft, setDraft] = useState({
    name: '',
    sku: '',
    unitPrice: '0',
    stock: '0',
    category: 'misc',
  })

  const parts = useMemo(() => {
    const list = [...(partsQuery.data ?? [])]
    list.sort((a, b) => a.name.localeCompare(b.name))
    return list
  }, [partsQuery.data])
  const categories = useMemo(() => {
    const names = new Set(parts.map((part) => part.category))
    return [...names].sort((a, b) => a.localeCompare(b))
  }, [parts])
  const filtered = useMemo(
    () =>
      filterParts(parts, {
        query,
        category: categoryFilter,
        stock: stockFilter,
      }),
    [parts, query, categoryFilter, stockFilter],
  )
  const selected = parts.find((part) => part.id === selectedId) ?? null

  const fail = (reason: unknown) => {
    setError(reason instanceof Error ? reason.message : 'Could not save part.')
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
          placeholder="Search parts…"
          aria-label="Search parts"
          className={`${SEARCH} min-w-0 flex-1`}
        />
        <select
          value={categoryFilter ?? ''}
          onChange={(event) =>
            setCategoryFilter(
              event.target.value === '' ? undefined : event.target.value,
            )
          }
          aria-label="Filter by category"
          className={`${FIELD} md:w-44`}
        >
          <option value="">All categories</option>
          {categories.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
        <div
          className="flex flex-wrap gap-1"
          role="group"
          aria-label="Filter by stock"
        >
          <Button
            size="touch"
            variant={stockFilter === undefined ? 'default' : 'outline'}
            aria-pressed={stockFilter === undefined}
            onClick={() => setStockFilter(undefined)}
          >
            All
          </Button>
          <Button
            size="touch"
            variant={stockFilter === 'low' ? 'default' : 'outline'}
            aria-pressed={stockFilter === 'low'}
            onClick={() =>
              setStockFilter(stockFilter === 'low' ? undefined : 'low')
            }
          >
            Low
          </Button>
          <Button
            size="touch"
            variant={stockFilter === 'out' ? 'default' : 'outline'}
            aria-pressed={stockFilter === 'out'}
            onClick={() =>
              setStockFilter(stockFilter === 'out' ? undefined : 'out')
            }
          >
            Out
          </Button>
        </div>
        {canAdjust && (
          <Button
            size="touch"

            onClick={() => {
              setCreating(true)
              setSelectedId(null)
              setDraft({
                name: '',
                sku: '',
                unitPrice: '0',
                stock: '0',
                category: 'misc',
              })
              setError(null)
            }}
          >
            New part
          </Button>
        )}
        {error && <p className="text-destructive w-full text-sm">{error}</p>}
      </div>
      <ListDetail
        selected={selectedVisible}
        emptyHint="Select a part."
        list={
          <ul aria-label="Parts">
            {partsQuery.isPending && (
              <li className="text-muted-foreground p-4 text-sm">Loading…</li>
            )}
            {filtered.map((part) => (
              <li key={part.id}>
                <button
                  type="button"
                  className="hover:bg-muted flex min-h-14 w-full flex-col items-start gap-0.5 border-b border-border px-4 py-3 text-left"
                  onClick={() => {
                    setCreating(false)
                    setSelectedId(part.id)
                  }}
                >
                  <span className="font-medium">{part.name}</span>
                  <span className="text-muted-foreground text-xs">
                    {part.sku} · {part.stock} in stock ·{' '}
                    {formatUsd(part.unitPrice)}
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
              <h2 className="text-lg font-semibold">New part</h2>
              {(['name', 'sku', 'category', 'unitPrice', 'stock'] as const).map(
                (key) => (
                  <label
                    key={key}
                    className="text-muted-foreground flex flex-col gap-1 text-xs"
                  >
                    {key}
                    <input
                      className={FIELD}
                      value={draft[key]}
                      onChange={(event) =>
                        setDraft((d) => ({ ...d, [key]: event.target.value }))
                      }
                    />
                  </label>
                ),
              )}
              <Button
                className="min-h-11 w-full"
                disabled={save.isPending}
                onClick={() => {
                  const unitPrice = Number.parseFloat(draft.unitPrice)
                  const stock = Number.parseInt(draft.stock, 10)
                  if (draft.name.trim() === '' || draft.sku.trim() === '') {
                    setError('Name and SKU are required.')
                    return
                  }
                  if (
                    !Number.isFinite(unitPrice) ||
                    unitPrice < 0 ||
                    !Number.isInteger(stock) ||
                    stock < 0
                  ) {
                    setError(
                      'Price and stock must be valid non-negative numbers.',
                    )
                    return
                  }
                  const part: Part = {
                    id: crypto.randomUUID(),
                    companyId,
                    name: draft.name.trim(),
                    sku: draft.sku.trim(),
                    category: draft.category.trim() || 'misc',
                    unitPrice,
                    stock,
                  }
                  void save
                    .mutateAsync({ kind: 'create', part })
                    .then((saved) => {
                      setCreating(false)
                      setSelectedId(saved.id)
                      setError(null)
                    }, fail)
                }}
              >
                Save part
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
              <h2 className="text-lg font-semibold">{selected.name}</h2>
              <p className="text-sm">
                {selected.sku} · {selected.category}
              </p>
              <p className="text-sm">
                {formatUsd(selected.unitPrice)} · {selected.stock} in stock
              </p>
              {canAdjust && (
                <div className="flex flex-col gap-2">
                  <label className="text-muted-foreground flex flex-col gap-1 text-xs">
                    Adjust by (use negative to remove)
                    <input
                      className={FIELD}
                      inputMode="numeric"
                      value={delta}
                      onChange={(event) => setDelta(event.target.value)}
                    />
                  </label>
                  <Button
                    className="min-h-11 w-full"
                    disabled={save.isPending}
                    onClick={() => {
                      const amount = Number.parseInt(delta, 10)
                      if (!Number.isInteger(amount) || amount === 0) {
                        setError('Enter a non-zero integer.')
                        return
                      }
                      const stock = selected.stock + amount
                      if (stock < 0) {
                        setError('Stock cannot go below zero.')
                        return
                      }
                      void save
                        .mutateAsync({
                          kind: 'update',
                          id: selected.id,
                          patch: { stock },
                          stockEvent: true,
                        })
                        .then(() => setError(null), fail)
                    }}
                  >
                    Apply stock change
                  </Button>
                </div>
              )}
            </div>
          ) : null
        }
      />
    </div>
  )
}
