import { useCompanies, useCurrentUser } from '@/data/hooks'
import { dataSource, firebaseConfigured } from '@/data/source'
import { useAuthStore } from '@/lib/auth-store'
import { can } from '@/lib/permissions'

export function SettingsPage() {
  const companyId = useAuthStore((s) => s.session?.companyId ?? '')
  const { user } = useCurrentUser()
  const companies = useCompanies()
  const company = companies.data?.find((item) => item.id === companyId)
  const source = dataSource()

  if (user === undefined || !can(user, 'company.settings')) {
    return (
      <p className="text-muted-foreground p-4 text-sm">
        You cannot change company settings.
      </p>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 pb-20 md:pb-4">
      <h1 className="text-lg font-semibold">Settings</h1>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
        <dt className="text-muted-foreground">Company</dt>
        <dd>{company?.name ?? '—'}</dd>
        <dt className="text-muted-foreground">Timezone</dt>
        <dd>{company?.timezone ?? '—'}</dd>
        <dt className="text-muted-foreground">Data source</dt>
        <dd>{source}</dd>
        <dt className="text-muted-foreground">Firebase</dt>
        <dd>
          {firebaseConfigured()
            ? 'configured'
            : 'not configured (mock is active)'}
        </dd>
      </dl>
      <p className="text-muted-foreground text-sm">
        Switch backends with <code>VITE_DATA_SOURCE=firebase</code> and the
        Firebase keys in <code>.env</code>. Company name and timezone are owned
        by the tenant record — editing them lands with the Firebase backend.
      </p>
    </div>
  )
}
