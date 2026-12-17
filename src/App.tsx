import { useEffect, useState, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell, RequirePermission } from '@/components/app-shell'
import { useCurrentUser } from '@/data/hooks'
import { LoginPage } from '@/pages/login-page'
import { InspectionsPage } from '@/pages/inspections-page'
import { WorkOrdersPage } from '@/pages/work-orders-page'
import { PartsPage } from '@/pages/parts-page'
import { ReportsPage } from '@/pages/reports-page'
import { TeamPage } from '@/pages/team-page'
import { SettingsPage } from '@/pages/settings-page'
import { ZonesPage } from '@/pages/zones-page'
import { useAuthStore } from '@/lib/auth-store'

function RequireAuth({ children }: { children: ReactNode }) {
  const session = useAuthStore((s) => s.session)
  const signOut = useAuthStore((s) => s.signOut)
  const { user, isLoading } = useCurrentUser()

  useEffect(() => {
    if (session !== null && user === undefined && !isLoading) {
      signOut()
    }
  }, [session, user, isLoading, signOut])

  if (session === null) {
    return <Navigate to="/login" replace />
  }
  return <>{children}</>
}

function RequireAnon({ children }: { children: ReactNode }) {
  const session = useAuthStore((s) => s.session)
  if (session !== null) {
    return <Navigate to="/zones" replace />
  }
  return <>{children}</>
}

function App() {
  const [isDark, setIsDark] = useState(() =>
    document.documentElement.classList.contains('dark'),
  )

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark)
  }, [isDark])

  const toggleDark = () => setIsDark((d) => !d)

  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Routes>
        <Route
          path="/login"
          element={
            <RequireAnon>
              <LoginPage isDark={isDark} onToggleDark={toggleDark} />
            </RequireAnon>
          }
        />
        <Route
          element={
            <RequireAuth>
              <AppShell isDark={isDark} onToggleDark={toggleDark} />
            </RequireAuth>
          }
        >
          <Route path="/zones" element={<ZonesPage />} />
          <Route
            path="/properties"
            element={<Navigate to="/zones?sites=1" replace />}
          />
          <Route path="/inspections" element={<InspectionsPage />} />
          <Route path="/work-orders" element={<WorkOrdersPage />} />
          <Route path="/parts" element={<PartsPage />} />
          <Route
            path="/reports"
            element={
              <RequirePermission permission="reports.view">
                <ReportsPage />
              </RequirePermission>
            }
          />
          <Route
            path="/team"
            element={
              <RequirePermission permission="users.manage">
                <TeamPage />
              </RequirePermission>
            }
          />
          <Route
            path="/settings"
            element={
              <RequirePermission permission="company.settings">
                <SettingsPage />
              </RequirePermission>
            }
          />
        </Route>
        <Route path="/" element={<Navigate to="/zones" replace />} />
        <Route path="*" element={<Navigate to="/zones" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
