# ZoneMap — Progress

Irrigation zone manager. Multi-tenant from day one. Mobile-first (375px).

## Milestones

- [x] **M0: Scaffold** — Vite + React 19 + TS strict, Tailwind v4, shadcn/ui init, ESLint flat config + Prettier, path alias, zone status CSS vars, `.env.example`, git init.
- [x] **M1: Data layer** — Zod schemas (source of truth), repository interface + mock repo (seed 20261215), tenant isolation, idb-keyval cache, TanStack Query hooks. (idb cache deferred to M11; memory repos are in-memory.)
- [x] **M2: Auth & app shell** — auth store (Zustand persist, live-guarded storage), login (tenant → user picker, inactive disabled), role-aware shell/nav filtered by `can()`, RequireAuth/RequireAnon/RequirePermission guards, dark-mode toggle.
- [x] **M3: Map & zone browsing** — Leaflet + Esri imagery, zone polygons, status colors, zone detail.
- [x] **M4: Zone editing** — geoman polygon draw/edit, validation (non-overlap, inside boundary).
- [x] **M5: Properties** — property list/detail, boundary drawing.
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

### M1 — Data layer (2026-12-15)
- Zod schemas in `src/data/schema.ts` are the single source of truth (z.infer types); 26 tests green.
- Repository interface (`src/data/repositories/types.ts`): async list/get/create/update/remove, Zod-validated writes, structuredClone reads. `getRepositories(companyId)` async + memoized per company so the Firebase backend drops in behind the same signature.
- Mock world (`src/data/mock/world.ts`, faker seed 20261215, default now 2026-12-15T12:00:00-06:00): MYGA 17 users / 21 properties / 416 zones / 250 inspections / 60 WOs / 72 parts / 1500 events; Hill Country 8/5/60/30/10/20/200. Determinism verified.
- Zone generation: radial-jitter boundary (~24 verts, ±15%), bbox-split 5×4 / 4×3 grid clipped with turf `intersect` (always 2-feature FC calls), slivers <150 sqft dropped, MultiPolygon normalized to largest piece. No pairwise overlaps.
- Permissions matrix (`src/lib/permissions.ts`), work-order cost calc (`src/lib/costs.ts`), area conversions (`src/lib/geo.ts`) tested.
- TanStack Query hooks (`src/data/hooks.ts`): 7 list hooks keyed `[entity, companyId]`; QueryClient wired in main.tsx (staleTime 60s, retry off).
- `@types/geojson` added explicitly to devDependencies (type imports from 'geojson' were only resolving transitively).

### M3 — Map & zone browsing (2026-12-15)
- Leaflet 1.9 + react-leaflet 5 at `/zones`: Esri World Imagery tiles, zone polygons colored by status via `pathOptions.className` → CSS classes mapped to `--zone-*` vars (never hard-coded hex).
- Search input + status filter chips (`filterZones`); zone detail aside (name, status badge, property, acres, created date).
- `MapBridge` fits bounds on data change and calls `invalidateSize()` via ResizeObserver (panel open/close doesn't fire window resize).
- Zone polygon path classes in `src/index.css`; helpers + tests in `src/lib/zones.ts` (6 helpers, 40 tests green total).
- Build warning: main chunk >500 kB (Leaflet + turf); acceptable for now, revisit code-splitting if needed.

### M4 — Zone editing (2026-12-16)
- Leaflet-Geoman draw/edit on `/zones`, gated by `can(user, 'zones.edit')`. No Geoman toolbar — Draw zone / Edit shape / Save shape are app buttons.
- `window.L` is published in `src/lib/geoman-shim.ts` before the Geoman bundle loads (it resolves Leaflet from the global).
- `validateZone`: area-based containment in the property boundary + bbox-prefiltered overlap (edge-sharing allowed). The page passes same-property siblings; `editingZoneId` skips the zone being reshaped.
- New/edited polygons recompute `areaSqFt` via `zoneAreaSqft`; creates default to status `ok` and `Zone N` names. Rename on blur. Writes go through `useSaveZone` and log `zone_edited`.
- Property filter select + dashed `--zone-selected` boundary while a property is chosen (required before Draw).
- 52 tests green. Main chunk still >500 kB (now includes Geoman).

### M5 — Properties (2026-12-16)
- `/properties` in base nav (LandPlot): searchable list, map of dashed boundaries, selected property aside.
- Create: name/address/city/state/zip + Geoman boundary draw; `center` is turf centroid. Edit boundary same as zones (Save/Cancel, `layerRevision` remount). Field edits save via Save details (one mutation, no on-blur races).
- `validateBoundary`: ≥3 unique vertices and area ≥10 m². No inter-property overlap check.
- Writes via `useSaveProperty` (no activity event — schema has no property action). View is ungated; draw/edit gated by `properties.manage`.
- 59 tests green.