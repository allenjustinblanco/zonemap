import { useEffect, useState, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell, RequirePermission } from '@/components/app-shell'
import { useCurrentUser } from '@/data/hooks'
import { LoginPage } from '@/pages/login-page'
import { PropertiesPage } from '@/pages/properties-page'
import { PlaceholderPage } from '@/pages/placeholder-page'
import { ZonesPage } from '@/pages/zones-page'
import { useAuthStore } from '@/lib/auth-store'

/** Redirects to /login when signed out; clears stale sessions that never resolve. */
function RequireAuth({ children }: { children: ReactNode }) {
  const session = useAuthStore((s) => s.session)
  const signOut = useAuthStore((s) => s.signOut)
  const { user, isLoading } = useCurrentUser()

  // A session pointing at a user that no longer exists would bounce between
  // RequireAuth and RequireAnon forever — drop it instead.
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

/** Redirects to /zones when already signed in. */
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
    <BrowserRouter>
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
          <Route path="/properties" element={<PropertiesPage />} />
          <Route
            path="/work-orders"
            element={<PlaceholderPage title="Work Orders" />}
          />
          <Route path="/parts" element={<PlaceholderPage title="Parts" />} />
          <Route
            path="/reports"
            element={<PlaceholderPage title="Reports" />}
          />
          <Route
            path="/team"
            element={
              <RequirePermission permission="users.manage">
                <PlaceholderPage title="Team" />
              </RequirePermission>
            }
          />
          <Route
            path="/settings"
            element={
              <RequirePermission permission="company.settings">
                <PlaceholderPage title="Settings" />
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
