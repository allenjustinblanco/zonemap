import type { Part } from '@/data/schema'

/** At or below this count a part is treated as low stock. */
export const LOW_STOCK = 5

export type PartStockFilter = 'low' | 'out'

export type PartFilters = {
  query?: string
  category?: string
  stock?: PartStockFilter
}

export function filterParts(parts: Part[], filters: PartFilters): Part[] {
  const query = filters.query?.trim().toLowerCase()
  return parts.filter((part) => {
    if (filters.category !== undefined && part.category !== filters.category) {
      return false
    }
    if (filters.stock === 'out' && part.stock !== 0) return false
    if (
      filters.stock === 'low' &&
      (part.stock === 0 || part.stock > LOW_STOCK)
    ) {
      return false
    }
    if (query !== undefined && query !== '') {
      const hay = `${part.name} ${part.sku} ${part.category}`.toLowerCase()
      if (!hay.includes(query)) return false
    }
    return true
  })
}
