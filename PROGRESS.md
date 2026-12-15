# ZoneMap — Progress

Irrigation zone manager. Multi-tenant from day one. Mobile-first (375px).

## Milestones

- [x] **M0: Scaffold** — Vite + React 19 + TS strict, Tailwind v4, shadcn/ui init, ESLint flat config + Prettier, path alias, zone status CSS vars, `.env.example`, git init.
- [ ] **M1: Data layer** — Zod schemas (source of truth), repository interface + mock repo (seed 20261215), tenant isolation, idb-keyval cache, TanStack Query hooks.
- [ ] **M2: Auth & app shell** — auth store (Zustand), login, role-aware shell/nav, route guards.
- [ ] **M3: Map & zone browsing** — Leaflet + Esri imagery, zone polygons, status colors, zone detail.
- [ ] **M4: Zone editing** — geoman polygon draw/edit, validation (non-overlap, inside boundary).
- [ ] **M5: Properties** — property list/detail, boundary drawing.
- [ ] **M6: Inspections** — inspection form, photo capture, zone status updates.
- [ ] **M7: Work orders** — WO lifecycle, assignment, parts usage.
- [ ] **M8: Parts & inventory** — catalog, stock adjustments.
- [ ] **M9: Reports & PDF** — recharts dashboards, @react-pdf export, signature capture.
- [ ] **M10: Teams & permissions** — user management, role matrix.
- [ ] **M11: Offline & PWA** — vite-plugin-pwa, offline queue sync.
- [ ] **M12: Firebase backend** — modular Firebase repos behind same interface, env-driven switch.

## Log

### M0 — Scaffold (2026-12-15)
- Vite React-TS scaffold; TS pinned ~5.9.3 (typescript-eslint 8.76 peer range <6.1).
- ESLint 10 flat config (js + typescript-eslint + react-hooks + prettier); oxlint removed.
- Tailwind v4 via @tailwindcss/vite; theme in src/index.css: `--radius: 0`, zone status vars (--zone-ok/attention/broken/off/selected) as oklch, dark mode via .dark class.
- shadcn/ui init (base-nova style, @base-ui/react, neutral base, Geist font). Components added via CLI only.
- package.json: all deps pinned to registry-confirmed versions; `npm install` needs `--legacy-peer-deps` (arborist edgesOut bug).
- Prettier: no semicolons, single quotes, trailing commas.
- `.env.example` with VITE_DATA_SOURCE + VITE_FIREBASE_* keys.