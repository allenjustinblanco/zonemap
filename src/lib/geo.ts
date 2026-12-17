/** Area unit conversions. @turf/area returns geodesic square meters. */

export const SQFT_PER_SQUARE_METER = 10.763910416709722
export const SQFT_PER_ACRE = 43_560

export function sqmToSqft(squareMeters: number): number {
  return squareMeters * SQFT_PER_SQUARE_METER
}

export function sqftToAcres(squareFeet: number): number {
  return squareFeet / SQFT_PER_ACRE
}
