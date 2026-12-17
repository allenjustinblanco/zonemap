import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session } from '@/lib/auth-store'

type AuthModule = typeof import('@/lib/auth-store')

/** Map-backed localStorage shim, installed before the store module is imported. */
function installLocalStorageShim(): Map<string, string> {
  const store = new Map<string, string>()
  const shim = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  }
  vi.stubGlobal('localStorage', shim)
  return store
}

/** Fresh store module per test — module scope (memory fallback, hydration) resets. */
async function freshAuth(): Promise<AuthModule> {
  vi.resetModules()
  return import('@/lib/auth-store')
}

const session: Session = { companyId: 'c1', userId: 'u1' }

beforeEach(() => {
  vi.unstubAllGlobals()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('auth store (node, no localStorage)', () => {
  it('starts signed out and uses the memory fallback without errors', async () => {
    const mod = await freshAuth()
    expect(mod.useAuthStore.getState().session).toBeNull()

    mod.useAuthStore.getState().signIn(session)
    expect(mod.useAuthStore.getState().session).toEqual(session)

    mod.useAuthStore.getState().signOut()
    expect(mod.useAuthStore.getState().session).toBeNull()
  })
})

describe('auth store persistence', () => {
  it('round-trips the session through localStorage across module reloads', async () => {
    const backing = installLocalStorageShim()

    // First life: sign in, session is written through to the shim.
    const first = await freshAuth()
    first.useAuthStore.getState().signIn(session)
    expect(first.useAuthStore.getState().session).toEqual(session)
    expect(backing.has('zonemap-auth')).toBe(true)

    // Second life: a fresh module hydrates from the same backing store.
    const second = await freshAuth()
    expect(second.useAuthStore.getState().session).toEqual(session)

    // Signing out clears in-memory state; persist rewrites the key with a null
    // session (it never removes the key itself).
    second.useAuthStore.getState().signOut()
    expect(second.useAuthStore.getState().session).toBeNull()
    const signedOut = JSON.parse(backing.get('zonemap-auth') ?? '{}')
    expect(signedOut.state.session).toBeNull()

    // Third life: still signed out.
    const third = await freshAuth()
    expect(third.useAuthStore.getState().session).toBeNull()
  })

  it('persists only the session (no role, no extra state)', async () => {
    const backing = installLocalStorageShim()
    const mod = await freshAuth()
    mod.useAuthStore.getState().signIn(session)

    const raw = backing.get('zonemap-auth')
    expect(raw).toBeDefined()
    const parsed = JSON.parse(raw ?? '')
    expect(parsed.state.session).toEqual(session)
    expect(Object.keys(parsed.state)).toEqual(['session'])
  })
})
