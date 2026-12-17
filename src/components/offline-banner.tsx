import { useEffect, useState } from 'react'
import { flushQueue, isOnline, pendingCount } from '@/lib/offline-queue'

/** Slim banner: queued writes flush when the browser comes back online. */
export function OfflineBanner() {
  const [online, setOnline] = useState(isOnline)
  const [pending, setPending] = useState(0)

  useEffect(() => {
    const sync = () => {
      setOnline(isOnline())
      void pendingCount().then(setPending)
    }
    sync()
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    const timer = window.setInterval(sync, 4000)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!online) return
    void flushQueue().then(() => pendingCount().then(setPending))
  }, [online])

  if (online && pending === 0) return null

  return (
    <p className="bg-muted px-4 py-2 text-xs">
      {online
        ? `Syncing ${pending} queued change${pending === 1 ? '' : 's'}…`
        : `You're offline${pending > 0 ? ` · ${pending} queued` : ''}.`}
    </p>
  )
}
