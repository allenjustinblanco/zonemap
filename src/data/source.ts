export type DataSource = 'mock' | 'firebase'

/** Env-driven backend switch. Defaults to mock when the key is missing/blank. */
export function dataSource(): DataSource {
  const raw = import.meta.env.VITE_DATA_SOURCE
  return raw === 'firebase' ? 'firebase' : 'mock'
}

export function firebaseConfig() {
  return {
    apiKey: String(import.meta.env.VITE_FIREBASE_API_KEY ?? ''),
    authDomain: String(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? ''),
    projectId: String(import.meta.env.VITE_FIREBASE_PROJECT_ID ?? ''),
    storageBucket: String(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? ''),
    messagingSenderId: String(
      import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
    ),
    appId: String(import.meta.env.VITE_FIREBASE_APP_ID ?? ''),
  }
}

export function firebaseConfigured(): boolean {
  const config = firebaseConfig()
  return config.apiKey.length > 0 && config.projectId.length > 0
}
