import { useMemo, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import type { User, UserRole } from '@/data/schema'
import { userRoleSchema } from '@/data/schema'
import { useSaveUser, useUsers } from '@/data/hooks'
import { useAuthStore } from '@/lib/auth-store'
import { ALL_PERMISSIONS, permissionsForRole } from '@/lib/permissions'
import { FIELD, SEARCH } from '@/lib/ui'
import { ListDetail } from '@/components/list-detail'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const ROLES = Object.values(userRoleSchema.enum)

export function TeamPage() {
  const companyId = useAuthStore((s) => s.session?.companyId ?? '')
  const usersQuery = useUsers(companyId)
  const save = useSaveUser(companyId)
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState({
    name: '',
    email: '',
    role: 'tech' as UserRole,
  })

  const users = useMemo(() => {
    const list = [...(usersQuery.data ?? [])]
    list.sort((a, b) => a.name.localeCompare(b.name))
    return list
  }, [usersQuery.data])
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (q === '') return users
    return users.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q),
    )
  }, [users, query])
  const selected = users.find((item) => item.id === selectedId) ?? null

  const fail = (reason: unknown) => {
    setError(reason instanceof Error ? reason.message : 'Could not save user.')
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className={cn(
          'flex flex-wrap items-center gap-2 border-b border-border p-3',
          (creating || selected !== null) && 'hidden md:flex',
        )}
      >
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search team…"
          aria-label="Search team"
          className={SEARCH}
        />
        <Button
          size="touch"

          onClick={() => {
            setCreating(true)
            setSelectedId(null)
            setDraft({ name: '', email: '', role: 'tech' })
            setError(null)
          }}
        >
          Invite
        </Button>
        {error && <p className="text-destructive w-full text-sm">{error}</p>}
      </div>
      <ListDetail
        selected={creating || selected !== null}
        emptyHint="Select a teammate."
        list={
          <ul aria-label="Team">
            {usersQuery.isPending && (
              <li className="text-muted-foreground p-4 text-sm">Loading…</li>
            )}
            {filtered.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="hover:bg-muted flex min-h-14 w-full flex-col items-start gap-0.5 border-b border-border px-4 py-3 text-left"
                  onClick={() => {
                    setCreating(false)
                    setSelectedId(item.id)
                  }}
                >
                  <span className="font-medium">{item.name}</span>
                  <span className="text-muted-foreground text-xs">
                    {item.role}
                    {item.active ? '' : ' · inactive'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        }
        detail={
          creating ? (
            <div className="flex flex-col gap-3 p-4">
              <button
                type="button"
                className="text-muted-foreground inline-flex min-h-11 items-center gap-2 self-start text-sm md:hidden"
                onClick={() => setCreating(false)}
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <h2 className="text-lg font-semibold">Invite user</h2>
              <label className="text-muted-foreground flex flex-col gap-1 text-xs">
                Name
                <input
                  className={FIELD}
                  value={draft.name}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, name: e.target.value }))
                  }
                />
              </label>
              <label className="text-muted-foreground flex flex-col gap-1 text-xs">
                Email
                <input
                  className={FIELD}
                  value={draft.email}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, email: e.target.value }))
                  }
                />
              </label>
              <label className="text-muted-foreground flex flex-col gap-1 text-xs">
                Role
                <select
                  className={FIELD}
                  value={draft.role}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      role: e.target.value as UserRole,
                    }))
                  }
                >
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                className="min-h-11 w-full"
                disabled={save.isPending}
                onClick={() => {
                  if (draft.name.trim() === '' || draft.email.trim() === '') {
                    setError('Name and email are required.')
                    return
                  }
                  const next: User = {
                    id: crypto.randomUUID(),
                    companyId,
                    name: draft.name.trim(),
                    email: draft.email.trim(),
                    role: draft.role,
                    active: true,
                    createdAt: new Date().toISOString(),
                  }
                  void save
                    .mutateAsync({ kind: 'create', user: next })
                    .then((saved) => {
                      setCreating(false)
                      setSelectedId(saved.id)
                      setError(null)
                    }, fail)
                }}
              >
                Send invite
              </Button>
            </div>
          ) : selected ? (
            <div className="flex flex-col gap-3 p-4">
              <button
                type="button"
                className="text-muted-foreground inline-flex min-h-11 items-center gap-2 self-start text-sm md:hidden"
                onClick={() => setSelectedId(null)}
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <h2 className="text-lg font-semibold">{selected.name}</h2>
              <p className="text-sm">{selected.email}</p>
              <label className="text-muted-foreground flex flex-col gap-1 text-xs">
                Role
                <select
                  className={FIELD}
                  value={selected.role}
                  onChange={(event) => {
                    void save
                      .mutateAsync({
                        kind: 'update',
                        id: selected.id,
                        patch: { role: event.target.value as UserRole },
                      })
                      .then(() => setError(null), fail)
                  }}
                >
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                className="min-h-11 w-full"
                variant="outline"
                onClick={() => {
                  void save
                    .mutateAsync({
                      kind: 'update',
                      id: selected.id,
                      patch: { active: !selected.active },
                    })
                    .then(() => setError(null), fail)
                }}
              >
                {selected.active ? 'Deactivate' : 'Reactivate'}
              </Button>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[28rem] text-left text-sm">
                  <caption className="text-muted-foreground mb-2 text-left text-xs">
                    Role matrix
                  </caption>
                  <thead>
                    <tr>
                      <th className="p-2">Permission</th>
                      {ROLES.map((role) => (
                        <th key={role} className="p-2">
                          {role}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ALL_PERMISSIONS.map((permission) => (
                      <tr key={permission} className="border-t border-border">
                        <td className="p-2 font-mono text-xs">{permission}</td>
                        {ROLES.map((role) => (
                          <td key={role} className="p-2">
                            {permissionsForRole(role).includes(permission)
                              ? 'yes'
                              : '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null
        }
      />
    </div>
  )
}
