# ZoneMap — Decisions

## M0 — Scaffold

- **shadcn style is `base-nova`** (Base UI via `@base-ui/react`), not Radix. The build plan's Radix-specific notes don't apply; use the base-nova component patterns the CLI generates.
- **TypeScript pinned to `~5.9.3`** — typescript-eslint@8.x peer range is `>=4.8.4 <6.1.0`; TS 7.0.2 (scaffold default) violates it.
- **ESLint 10 flat config** replacing the scaffold's oxlint: `@eslint/js` + typescript-eslint (strictTypeChecked) + react-hooks + eslint-plugin-prettier. `npm run lint` is clean.
- **`--legacy-peer-deps` required** for every `npm install` (npm arborist `edgesOut` bug). Test plain `npm install` once the lockfile exists.
- **shadcn CLI writes to a literal `@/` directory** when the alias doesn't resolve; files relocated to `src/` manually. Verify after every `shadcn add`.
- **`--radius: 0`** per plan (square corners everywhere). The shadcn merge initially set it to 0.625rem; fixed back.
- **Zone status colors** live only as CSS vars (`--zone-ok/attention/broken/off/selected` in oklch, dark variants), surfaced as Tailwind color tokens `--color-zone-*`. Never hard-code zone hex values.
- All package versions match registry latest as of 2026-12-15.