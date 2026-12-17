import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'

type ListDetailProps = {
  list: ReactNode
  detail: ReactNode | null
  selected: boolean
  emptyHint?: string
}

/**
 * Mobile-first master/detail: on a 375px screen the list fills the viewport
 * until something is selected, then the detail replaces it (Back lives in
 * the detail). From `md` up, list and detail sit side by side.
 */
export function ListDetail({
  list,
  detail,
  selected,
  emptyHint,
}: ListDetailProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <div
        className={cn(
          'min-h-0 overflow-y-auto md:w-72 md:shrink-0 md:border-r md:border-border',
          selected && 'hidden md:block',
        )}
      >
        {list}
      </div>
      {detail !== null ? (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
          {detail}
        </div>
      ) : (
        <div className="text-muted-foreground hidden flex-1 items-center justify-center p-6 text-sm md:flex">
          {emptyHint ?? 'Select an item.'}
        </div>
      )}
    </div>
  )
}
