import {
  ChartColumn,
  ClipboardCheck,
  LogOut,
  Map,
  Moon,
  Package,
  Settings,
  Sun,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Navigate, NavLink, Outlet } from 'react-router-dom'
import { OfflineBanner } from '@/components/offline-banner'
import { useCurrentUser } from '@/data/hooks'
import { useAuthStore } from '@/lib/auth-store'
import { can, type Permission } from '@/lib/permissions'
import { cn } from '@/lib/utils'

type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  permission?: Permission
}

/** Ungated nav items — visible to every active user. */
const BASE_NAV: NavItem[] = [
  { to: '/zones', label: 'Map', icon: Map },
  { to: '/inspections', label: 'Inspect', icon: ClipboardCheck },
  { to: '/work-orders', label: 'Work', icon: Wrench },
  { to: '/parts', label: 'Parts', icon: Package },
  { to: '/reports', label: 'Reports', icon: ChartColumn },
]

/** Gated nav items — only shown when the current user has the permission. */
const GATED_NAV: NavItem[] = [
  { to: '/team', label: 'Team', icon: Users, permission: 'users.manage' },
  {
    to: '/settings',
    label: 'Settings',
    icon: Settings,
    permission: 'company.settings',
  },
]

type AppShellProps = {
  isDark: boolean
  onToggleDark: () => void
}

function navClass({ isActive }: { isActive: boolean }, compact: boolean) {
  return cn(
    compact
      ? 'text-muted-foreground inline-flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium'
      : 'text-muted-foreground hover:text-foreground hover:bg-muted inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 border-transparent px-4 text-sm font-medium whitespace-nowrap transition-colors',
    isActive &&
      (compact ? 'text-foreground' : 'text-foreground border-primary'),
  )
}

function NavItems({ items, compact }: { items: NavItem[]; compact: boolean }) {
  return (
    <>
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          aria-label={item.label}
          className={(state) => navClass(state, compact)}
        >
          <item.icon className={compact ? 'h-5 w-5' : 'h-4 w-4'} />
          {item.label}
        </NavLink>
      ))}
    </>
  )
}

/** Authenticated layout: sticky header, permission-filtered nav, routed content. */
export function AppShell({ isDark, onToggleDark }: AppShellProps) {
  const { user } = useCurrentUser()
  const signOut = useAuthStore((s) => s.signOut)

  const gated = user
    ? GATED_NAV.filter((item) => can(user, item.permission!))
    : []
  const desktopNav = user ? [...BASE_NAV, ...gated] : BASE_NAV

  return (
    <div className="flex h-svh flex-col overflow-hidden">
      <header className="border-border bg-background sticky top-0 z-20 border-b">
        <div className="flex h-14 items-center justify-between gap-2 px-4">
          <NavLink to="/zones" className="text-lg font-bold tracking-tight">
            ZoneMap
          </NavLink>
          <div className="flex items-center">
            {gated.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                aria-label={item.label}
                className="hover:bg-muted text-muted-foreground aria-[current=page]:text-foreground inline-flex h-11 w-11 items-center justify-center md:hidden"
              >
                <item.icon className="h-5 w-5" />
              </NavLink>
            ))}
            <button
              type="button"
              onClick={onToggleDark}
              aria-label={
                isDark ? 'Switch to light mode' : 'Switch to dark mode'
              }
              className="hover:bg-muted inline-flex h-11 w-11 items-center justify-center transition-colors"
            >
              {isDark ? (
                <Sun className="h-5 w-5" />
              ) : (
                <Moon className="h-5 w-5" />
              )}
            </button>
            <button
              type="button"
              onClick={signOut}
              aria-label="Sign out"
              className="hover:bg-muted inline-flex h-11 w-11 items-center justify-center transition-colors"
            >
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </div>
        <nav
          className="border-border hidden overflow-x-auto border-t md:flex"
          aria-label="Main"
        >
          <NavItems items={desktopNav} compact={false} />
        </nav>
      </header>
      <OfflineBanner />
      <main className="flex min-h-0 flex-1 flex-col">
        <Outlet />
      </main>
      <nav
        className="border-border bg-background sticky bottom-0 z-20 flex border-t pb-[max(0.25rem,env(safe-area-inset-bottom))] md:hidden"
        aria-label="Main"
      >
        <NavItems items={BASE_NAV} compact />
      </nav>
    </div>
  )
}

/** Renders its children only for signed-in users with the given permission. */
export function RequirePermission({
  permission,
  children,
}: {
  permission: Permission
  children: ReactNode
}) {
  const session = useAuthStore((s) => s.session)
  const { user, isLoading } = useCurrentUser()
  if (session === null) {
    return <Navigate to="/login" replace />
  }
  if (isLoading) {
    return <p className="text-muted-foreground p-4 text-sm">Loading…</p>
  }
  if (!user || !can(user, permission)) {
    return <Navigate to="/zones" replace />
  }
  return <>{children}</>
}
