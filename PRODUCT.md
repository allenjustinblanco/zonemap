# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary (inferred from seed, roles, and mobile-first chrome):** field irrigation technicians. They stand on a property, look at satellite imagery, tap a zone, inspect it, and open a work order. Often one-handed, outdoors, on a phone around 375px wide.
- **Secondary (inferred):** company owners and managers. They map properties and zone polygons, assign work, watch stock, and export reports.
- Inactive users remain visible but cannot sign in.

## Product Purpose

ZoneMap is a multi-tenant irrigation zone manager. A company maps each customer property as a polygon, splits it into irrigation zones, records inspections that change zone status (OK, Attention, Broken, Off), and turns that into work orders, parts, and a signed PDF report.

Success is a tech who can find the right zone on a live map and complete an inspection without a desktop.

## Positioning

The map is the system of record, not a decoration on a spreadsheet. Zones are real polygons that must not overlap and must sit inside the property boundary. Status is a field color on Esri imagery, not a row in a table.

## Operating Context

- Phone in the field (375px standing requirement) and a tablet or laptop in the office.
- Two seeded tenants (MYGA Irrigation, Hill Country Sprinkler Co.) with America/Chicago wall times.
- Offline-capable PWA with an in-memory mutation queue.
- Mock data by default; Firebase behind `VITE_DATA_SOURCE`.

## Capabilities and Constraints

- Tenants isolated from day one. Session is `{companyId, userId}`; role is loaded, not stored.
- Roles: owner, manager, tech. Techs can edit zones, create work orders, and view reports. They cannot manage properties, users, or company settings.
- Zone colors only via CSS variables `--zone-ok/attention/broken/off/selected`. Never hard-coded hex.
- Square corners (`--radius: 0`). shadcn `base-nova`.
- Draw and edit polygons with Geoman, no Geoman toolbar.
- Name fields persist with one save, not per-input blur.
- **Open (inferred, not confirmed with the operator):** whether dark mode should persist; whether property-vs-property overlap should ever be forbidden.

## Brand Commitments

- Name: ZoneMap.
- Voice: short, operational, no marketing claims.
- No separate brand kit on disk.

## Evidence on Hand

- App at `D:/Dev` (Vite + React). Seed 20261215: MYGA 17 users / 21 properties / 416 zones.
- `DECISIONS.md`, `PROGRESS.md`.
- No customer interviews, photos, or testimonials.

## Product Principles

1. The map is the work surface. Chrome yields to imagery.
2. Field-first: 44px targets, 16px inputs, thumb-reachable primary actions.
3. Tenant isolation is non-negotiable.
4. Status must be readable on satellite imagery in sun and in dark mode.
5. Do not invent customer or performance claims.

## Accessibility & Inclusion

No formal WCAG target is recorded. Standing bar is 44px touch targets and `text-base` inputs so iOS does not zoom. Keyboard focus rings exist on login and primary buttons. **Inferred, not a certified standard.**
