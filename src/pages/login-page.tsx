import { ArrowLeft, Building2, Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import { useCompanies, useUsers } from '@/data/hooks'
import { useAuthStore } from '@/lib/auth-store'
import type { User, UserRole } from '@/data/schema'

const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Owner',
  manager: 'Manager',
  tech: 'Tech',
}

type LoginPageProps = {
  isDark: boolean
  onToggleDark: () => void
}

/**
 * Two-step sign-in: pick a company (tenant), then pick a user. Inactive users
 * are listed but disabled. On success the auth store updates and RequireAnon
 * redirects to /zones — no manual navigation here.
 */
export function LoginPage({ isDark, onToggleDark }: LoginPageProps) {
  const companies = useCompanies()
  const signIn = useAuthStore((s) => s.signIn)
  const [companyId, setCompanyId] = useState<string | null>(null)
  const users = useUsers(companyId ?? undefined)

  const selectedCompany = companies.data?.find((c) => c.id === companyId)

  const handleSignIn = (user: User) => {
    if (companyId === null) return
    signIn({ companyId, userId: user.id })
  }

  return (
    <main className="flex min-h-svh flex-col">
      <header className="border-border bg-background sticky top-0 z-10 flex h-14 items-center justify-between border-b px-4">
        <h1 className="text-lg font-bold tracking-tight">ZoneMap</h1>
        <button
          type="button"
          onClick={onToggleDark}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="hover:bg-muted inline-flex h-11 w-11 items-center justify-center transition-colors"
        >
          {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>
      </header>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-3 p-4">
        {companyId === null ? (
          <>
            <h2 className="pt-4 text-2xl font-semibold tracking-tight">
              Sign in
            </h2>
            <p className="text-muted-foreground text-sm">
              Choose your company.
            </p>
            {companies.isLoading && (
              <p className="text-muted-foreground text-sm">
                Loading companies…
              </p>
            )}
            {companies.isError && (
              <p className="text-destructive text-sm">
                Could not load companies. Try reloading.
              </p>
            )}
            {companies.data?.map((company) => (
              <button
                key={company.id}
                type="button"
                onClick={() => setCompanyId(company.id)}
                className="border-border bg-card hover:bg-accent flex min-h-14 items-center gap-3 rounded-xl border px-4 text-left transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <Building2 className="text-muted-foreground h-5 w-5 shrink-0" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{company.name}</span>
                  <span className="text-muted-foreground text-xs">
                    {company.timezone}
                  </span>
                </span>
              </button>
            ))}
            {companies.data?.length === 0 && (
              <p className="text-muted-foreground text-sm">
                No companies available.
              </p>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setCompanyId(null)}
              className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              All companies
            </button>
            <p className="text-sm">
              Signing in to{' '}
              <span className="font-medium">{selectedCompany?.name}</span> —
              choose your user.
            </p>
            {users.isLoading && (
              <p className="text-muted-foreground text-sm">Loading users…</p>
            )}
            {users.isError && (
              <p className="text-destructive text-sm">
                Could not load users. Go back and retry.
              </p>
            )}
            {users.data?.map((user) => (
              <button
                key={user.id}
                type="button"
                disabled={!user.active}
                onClick={() => handleSignIn(user)}
                className="border-border bg-card hover:bg-accent flex min-h-14 items-center justify-between gap-3 rounded-xl border px-4 text-left transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{user.name}</span>
                  <span className="text-muted-foreground truncate text-xs">
                    {user.email}
                  </span>
                </span>
                <span className="border-border text-muted-foreground inline-flex shrink-0 items-center border px-2 py-0.5 text-xs">
                  {user.active ? ROLE_LABELS[user.role] : 'Inactive'}
                </span>
              </button>
            ))}
          </>
        )}
      </div>
    </main>
  )
}
