import { create } from 'zustand'
import { persist, type PersistOptions } from 'zustand/middleware'

export type Session = { companyId: string; userId: string }

type AuthState = {
  session: Session | null
  signIn: (session: Session) => void
  signOut: () => void
}

/**
 * Live-guarded storage adapter: works in the browser (localStorage) and in
 * node tests / SSR (in-memory Map fallback) without warning spam. JSON
 * (de)serialization happens inside these methods so the persist middleware
 * only ever sees strings.
 */
const memory = new Map<string, string>()

const liveStorage = {
  getItem: (name: string): string | null => {
    if (typeof localStorage !== 'undefined') {
      try {
        return localStorage.getItem(name)
      } catch {
        return null
      }
    }
    return memory.get(name) ?? null
  },
  setItem: (name: string, value: string): void => {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(name, value)
        return
      } catch {
        // Fall through to memory (e.g. private mode quota errors).
      }
    }
    memory.set(name, value)
  },
  removeItem: (name: string): void => {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(name)
        return
      } catch {
        // Fall through to memory.
      }
    }
    memory.delete(name)
  },
}

const persistOptions: PersistOptions<AuthState, { session: Session | null }> = {
  name: 'zonemap-auth',
  storage: {
    getItem: (name) => {
      const raw = liveStorage.getItem(name)
      return raw === null ? null : JSON.parse(raw)
    },
    setItem: (name, value) => {
      liveStorage.setItem(name, JSON.stringify(value))
    },
    removeItem: (name) => {
      liveStorage.removeItem(name)
    },
  },
  partialize: (state) => ({ session: state.session }),
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      signIn: (session: Session) => set({ session }),
      signOut: () => set({ session: null }),
    }),
    persistOptions,
  ),
)
