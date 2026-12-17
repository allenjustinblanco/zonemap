# ZoneMap — Decisions

## M0 — Scaffold

- **shadcn style is `base-nova`** (Base UI via `@base-ui/react`), not Radix. The build plan's Radix-specific notes don't apply; use the base-nova component patterns the CLI generates.
- **TypeScript pinned to `~5.9.3`** — typescript-eslint@8.x peer range is `>=4.8.4 <6.1.0`; TS 7.0.2 (scaffold default) violates it.
- **ESLint 10 flat config** replacing the scaffold's oxlint: `@eslint/js` + typescript-eslint (strictTypeChecked) + react-hooks + eslint-plugin-prettier. `npm run lint` is clean.
- **eslint-plugin-react-hooks v7**: `configs.recommended` / `configs['recommended-latest']` are legacy eslintrc format (plugins as array — breaks ESLint 10). The flat-format configs live under `configs.flat['recommended-latest']`.
- **`--legacy-peer-deps` required** for every `npm install` (npm arborist `edgesOut` bug). Test plain `npm install` once the lockfile exists.
- **shadcn CLI writes to a literal `@/` directory** when the alias doesn't resolve; files relocated to `src/` manually. Verify after every `shadcn add`.
- **Theme tokens** from tweakcn (`cmnxpdhkt000004l49lq9b07w`): Manrope / Bitter / Fira Code, `--radius: 1.25rem`, terracotta primary in light, teal primary in dark. Zone status colors stay `--zone-*` CSS vars.
- **Zone status colors** live only as CSS vars (`--zone-ok/attention/broken/off/selected` in oklch, dark variants), surfaced as Tailwind color tokens `--color-zone-*`. Never hard-code zone hex values.
- All package versions match registry latest as of 2026-12-15.

## M1 — Data layer

- **Turf `booleanWithin` gives false negatives on edge-sharing polygons.** Adjacent grid-clipped zones share exact edges, so containment tests use area-based assertions (`area(intersect(zone, boundary)) >= area(zone) - ε`). All 252 apparent "zone not within boundary" failures were this artifact, not generation bugs.
- **Turf `intersect` always called with exactly 2-feature FCs.** With ≥3 features it computes the common intersection of ALL inputs (null when no common region); with the 2-positional-args form it throws. Properties must be attached manually after intersect. `booleanIntersects` counts edge-sharing as true — non-overlap tests use `intersect === null || area < ε`.
- **`@turf/turf` exports no types** (verified via its .d.ts). Type imports (`Feature`, `Polygon`) come from `geojson` — now explicit via `@types/geojson` in devDependencies rather than relying on transitive resolution.
- **geojson `Position` is variable-length `number[]`**, not assignable to turf's fixed `[number, number]` tuples. Local `type LngLat = [number, number]` in geometry.ts; cast once with `as LngLat[][][]` where generated coordinates enter turf calls.
- **`Repository<T>` is unconstrained** (no `TenantRecord` bound) because `Company` has no `companyId` field. Tenant scoping is enforced at the `tenantRepo` factory level; every tenant entity schema carries `companyId: z.uuid()`.
- **Memory repos validate writes via `schema.parse`** (merge semantics: `parse({...current, ...patch})`), duplicate-id create throws, update on unknown id throws, remove is silent, reads return `structuredClone` copies. `resetWorld()` clears the shared world singleton for tests.
- **Geometry uses its own seeded mulberry32 PRNG** (`makeRng`), independent of the faker stream — so geometry is stable regardless of faker call order. Meters→degrees via 111,320 m/deg lat and cos(lat)-scaled lng.
- **Timestamps stored as UTC ISO strings (`Z`)**; America/Chicago conversion happens at display time (M9+). Fixed default "now" = 2026-12-15T12:00:00-06:00.
- **idb-keyval caching deferred to M11** (offline milestone); M1 repos are in-memory only.
- **faker v10 quirks**: `faker.date.between` needs object form `{from, to}`; `commerce.price` returns a string; `number.float({precision})` does NOT constrain — round manually; `weightedArrayElement` expects `{weight, value}` objects, not tuples.
- **MYGA zone count is 416, not 420** — 4 slivers <150 sqft dropped by the clip step. Tests assert ranges, not exact counts. Company IDs are seeded random UUIDs; tests look companies up by name, never hardcode UUIDs.
- **`SQFT_PER_SQUARE_METER` is 10.763910416709722** (exact double of 1/0.09290304); the first written literal was wrong and tripped `no-loss-of-precision`.

## M2 — Auth & app shell

- **Session stores `{companyId, userId}` only** — role is derived by fetching the user (never trusted from storage), so role changes take effect on next load.
- **Auth store uses a live-guarded `PersistStorage`**: `typeof localStorage` check with an in-memory Map fallback. The store module imports cleanly in node tests without stubbing; persistence-path tests stub `globalThis.localStorage` before importing the module fresh (`vi.resetModules()`).
- **zustand 5 `persist` typing**: annotate the options object as a standalone `const persistOptions: PersistOptions<AuthState, { session: Session | null }>` — inline generic inference hits TS2322 on `partialize`.
- **persist does not delete the storage key on sign-out** — it rewrites it with `{state:{session:null}}`. The auth-store test asserts that contract rather than key deletion.
- **Redirect-loop guard**: RequireAuth signs out when `session !== null && user === undefined && !isLoading` — a session pointing at a deleted/inactive user would otherwise bounce forever.
- **Dark mode lives in App.tsx** (`useState` + `useEffect` toggling `document.documentElement.classList`); it is not persisted (deliberately minimal; revisit if the plan asks).
- **Nav gating uses `can()` from permissions** — inactive users are denied everything, and the login page disables inactive user rows rather than hiding them.

## M3 — Map & zone browsing

- **Leaflet reads `pathOptions.className` only at path creation** — changing it later has no effect, so zone polygons use a remount `key` that incorporates selection state.
- **Esri World Imagery** tiles (`server.arcgisonline.com/.../World_Imagery/MapServer/tile/{z}/{y}/{x}`) with Esri attribution; `leaflet/dist/leaflet.css` imported in the zones page.
- **`ZONE_STATUSES` is a Zod enum object, not an array** — the page derives its ordered list with `Object.values(zoneStatusSchema.enum)`.
- **`MapBridge` + ResizeObserver** — opening/closing the detail aside doesn't fire a window resize, so the map container is observed and `invalidateSize()` is called; `fitBounds` re-runs whenever zone bounds change.
- **`zonesBounds` returns `null` for empty** — fit-bounds is skipped rather than throwing; initial view is a fixed center/zoom until data arrives.
- **`cn` import convention is split** in this codebase (`from 'cn'` in ui/button.tsx, `from '@/lib/utils'` elsewhere); zones-page uses `@/lib/utils` to match app-shell.

## M4 — Zone editing

- **Geoman must see `window.L`**. The dist bundle looks up a free global `L`, so `src/lib/geoman-shim.ts` assigns it before `@geoman-io/leaflet-geoman-free` is imported. Consumer files import the shim first.
- **No Geoman toolbar.** `map.pm.enableDraw('Polygon')` / `layer.pm.enable()` are driven by our buttons so the chrome stays mobile-sized and themed. `pmIgnore` is false for every zone path when the user can edit; only the zone with `editingId` is actually enabled.
- **Overlap is property-scoped at the call site.** `validateZone` checks whatever `existing` array it is given; the page passes zones of the selected property so a neighbouring property's grid cannot block a legal draw. Edge-sharing is non-overlapping (area < ε), matching M1's turf lesson.
- **Schema `Polygon` uses `[lng, lat]` tuples**, not geojson `Position`. Leaflet `toGeoJSON()` is mapped through `featureToPolygon` so Zod writes don't see variable-length positions.
- **Name saves on blur**; shape saves are explicit because validation can fail and must leave the in-progress vertices in place until Cancel remounts the path (`layerRevision`).

## M5 — Properties

- **Everyone can browse properties**; create/edit/draw require `properties.manage` (owner/manager, not tech).
- **Address fields save through a single “Save details” mutation**, not per-input blur, so tabbing through the form cannot race two overlapping patches.
- **`Property.center` is recomputed** from `turf.centroid` whenever the boundary is drawn or saved — it is not independently edited.
- **No property-vs-property overlap rule.** Boundaries may sit next to each other; zone overlap remains the M4 property-scoped check.
- **No `property_*` activity action** in the schema, so property writes skip the events collection rather than inventing a new enum value.
- **GeomanDraw is shared** with zone editing; `editingId` is a layer key (property id here, zone id on `/zones`).

## M6–M12

- **Mobile-first list/detail**: `ListDetail` shows the list until a row is selected, then replaces it on `< md` with a Back control. Map pages fill remaining viewport (`flex-1 min-h-0`); the selected record is a `max-h-[45vh]` sheet under the map. Inputs are `min-h-11` / `text-base` so iOS does not zoom.
- **Phone chrome**: bottom tab bar (6 primary routes) on `< md`; Team/Settings are header icons. Desktop keeps the top nav with labels. Filter chips use Button `size="touch"` (44px).
- **Inspection photos** are optional data URLs on the schema so seed records stay valid; capture uses the phone camera input.
- **Closing a work order deducts stock** (fails loud if a line would go negative). Parts are only recorded on the WO until close.
- **Offline queue is in-memory** — queued `run` closures cannot round-trip through IndexedDB.
- **Firebase is a drop-in `Repository`**: Firestore collections named after the entity, `where('companyId','==', companyId)`. The module is code-split and only loaded when `VITE_DATA_SOURCE=firebase`.
- **Reports signature pad is a native canvas.** `react-signature-canvas` is a CJS `__esModule` bundle; Vite's default import is the module object, so React 19 throws "Element type is invalid" and unmounts the tree.
- **/zones is field-first:** All-properties paints property outlines only. Zones appear after a property pick (persisted in sessionStorage). Status chips wrap with `--zone-*` dots. Sheet has Inspect (`/inspections?zone=`).