import {
  ChartColumn,
  ClipboardCheck,
  LandPlot,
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
  { to: '/zones', label: 'Zones', icon: Map },
  { to: '/properties', label: 'Properties', icon: LandPlot },
  { to: '/inspections', label: 'Inspect', icon: ClipboardCheck },
  { to: '/work-orders', label: 'Work Orders', icon: Wrench },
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

/** Authenticated layout: sticky header, permission-filtered nav, routed content. */
export function AppShell({ isDark, onToggleDark }: AppShellProps) {
  const { user } = useCurrentUser()
  const signOut = useAuthStore((s) => s.signOut)

  const navItems = user
    ? [...BASE_NAV, ...GATED_NAV.filter((item) => can(user, item.permission!))]
    : BASE_NAV

  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-border bg-background sticky top-0 z-10 border-b">
        <div className="flex h-14 items-center justify-between gap-2 px-4">
          <NavLink to="/zones" className="text-lg font-bold tracking-tight">
            ZoneMap
          </NavLink>
          <div className="flex items-center">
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
          className="border-border flex overflow-x-auto border-t"
          aria-label="Main"
        >
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'text-muted-foreground hover:text-foreground hover:bg-muted inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 border-transparent px-4 text-sm font-medium whitespace-nowrap transition-colors',
                  isActive && 'text-foreground border-primary',
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <OfflineBanner />
      <main className="flex min-h-0 flex-1 flex-col">
        <Outlet />
      </main>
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
  const { user } = useCurrentUser()
  if (session === null || !user || !can(user, permission)) {
    return <Navigate to="/zones" replace />
  }
  return <>{children}</>
}
