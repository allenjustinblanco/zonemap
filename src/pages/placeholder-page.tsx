/**
 * Generic stand-in for milestone pages that are not built yet. Every authenticated
 * route renders this until its milestone lands (M3+).
 */
export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-muted-foreground text-sm">
        Coming in a future milestone.
      </p>
    </div>
  )
}
