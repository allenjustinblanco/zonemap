/** Shared form control class — 44px min height, 16px type on phones (no iOS zoom). */
export const FIELD =
  'min-h-11 w-full rounded-lg border border-border bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm'

export const SEARCH =
  'min-h-11 w-full rounded-lg border border-border bg-background px-3 text-base text-foreground placeholder:text-foreground/80 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:w-56 md:text-sm'

/** Floating chrome on a full-bleed map. */
export const MAP_CHROME =
  'pointer-events-auto rounded-xl border border-border bg-background shadow-md'

/** Scrollable page body. Extra bottom padding clears the phone tab bar. */
export const PAGE =
  'flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 pb-20 md:pb-4'
