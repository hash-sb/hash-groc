/**
 * Sort category names according to the user's custom categoryOrder.
 * Categories in categoryOrder appear first in that exact sequence;
 * any remaining categories appear afterwards in alphabetical A-Z order.
 * If categoryOrder is empty, all categories sort alphabetically A-Z.
 */
export function sortCategoryNames(
  names: string[],
  categoryOrder: string[] = []
): string[] {
  const unique = Array.from(new Set(names))
  if (!categoryOrder || categoryOrder.length === 0) {
    return unique.sort((a, b) => a.localeCompare(b))
  }

  const orderMap = new Map<string, number>()
  categoryOrder.forEach((cat, idx) => {
    const key = cat.trim().toLowerCase()
    if (!orderMap.has(key)) {
      orderMap.set(key, idx)
    }
  })

  return unique.sort((a, b) => {
    const aIdx = orderMap.get(a.trim().toLowerCase())
    const bIdx = orderMap.get(b.trim().toLowerCase())
    if (aIdx !== undefined && bIdx !== undefined) return aIdx - bIdx
    if (aIdx !== undefined) return -1
    if (bIdx !== undefined) return 1
    return a.localeCompare(b)
  })
}

/**
 * Case-insensitive check for whether a category is currently hidden.
 */
export function isCategoryHidden(
  category: string,
  hiddenCategories: string[] = []
): boolean {
  if (!hiddenCategories || hiddenCategories.length === 0) return false
  const target = (category || 'Other').trim().toLowerCase()
  return hiddenCategories.some((c) => c.trim().toLowerCase() === target)
}
