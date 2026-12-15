import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'

function App() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-6">
      <h1 className="text-4xl font-bold tracking-tight">ZoneMap</h1>
      <p className="text-muted-foreground max-w-md text-center">
        Irrigation zone management. M0 scaffold is live — routes, auth, and maps come in the next
        milestones.
      </p>
      <button
        type="button"
        onClick={() => setDark((d) => !d)}
        className="bg-secondary text-secondary-foreground hover:bg-accent inline-flex h-11 items-center gap-2 border px-4 font-medium transition-colors"
      >
        {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        {dark ? 'Light mode' : 'Dark mode'}
      </button>
    </main>
  )
}

export default App