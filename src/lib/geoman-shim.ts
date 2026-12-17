// Geoman's dist bundle resolves Leaflet through a free global `L`, so we must
// publish `window.L` BEFORE importing '@geoman-io/leaflet-geoman-free'.
// ESM imports evaluate in declaration order: import this module first, then
// geoman, in any consumer file that needs geoman.
import L from 'leaflet'

declare global {
  interface Window {
    L?: typeof L
  }
}

if (typeof window !== 'undefined') window.L = L
