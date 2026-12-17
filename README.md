# ZoneMap

Irrigation zone manager. Multi-tenant from day one. Mobile-first (375px).

## Run

```bash
npm install --legacy-peer-deps
npm run dev
```

Sign in by picking a company (MYGA Irrigation or Hill Country Sprinkler Co.) then a user. Inactive users are listed but disabled.

Live: https://allenjustinblanco.github.io/zonemap/

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

## Data

Default backend is the in-memory mock world (seed `20261215`), persisted to IndexedDB in the browser so edits survive refresh.

To use Firestore, copy `.env.example` to `.env` and set:

```
VITE_DATA_SOURCE=firebase
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_PROJECT_ID=...
```

(plus the other `VITE_FIREBASE_*` keys). Missing keys fail closed instead of falling back to mock.

## Layout

Phone: list or detail (not both); maps stack above a bottom sheet. Tap targets are 44px. Desktop (`md+`) uses side-by-side list/detail.
