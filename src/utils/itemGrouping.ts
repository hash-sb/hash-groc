import type { ShoppingItem } from '../types'

/**
 * Normalized group key (trimmed, lowercase) or empty string if ungrouped.
 */
export function getNormalizedGroupKey(item: Pick<ShoppingItem, 'group'>): string {
  return (item.group || '').trim().toLowerCase()
}

/**
 * Display label for an item's group (trimmed) or empty string.
 */
export function getItemGroupLabel(item: Pick<ShoppingItem, 'group'>): string {
  return (item.group || '').trim()
}

/**
 * Compares two items so items sharing a `group` sort together under the group's
 * alphabetical position (e.g., "Red Potato" and "Yellow Potato" with group "Potato"
 * sit side-by-side at "P"), while keeping natural display names intact.
 * If an item's own name equals the group name, it appears first within its group.
 */
export function compareItemsWithGroup(
  a: Pick<ShoppingItem, 'name' | 'group'>,
  b: Pick<ShoppingItem, 'name' | 'group'>
): number {
  const groupA = getNormalizedGroupKey(a)
  const groupB = getNormalizedGroupKey(b)
  const nameA = (a.name || '').trim().toLowerCase()
  const nameB = (b.name || '').trim().toLowerCase()

  const primaryA = groupA || nameA
  const primaryB = groupB || nameB

  const primaryCmp = primaryA.localeCompare(primaryB)
  if (primaryCmp !== 0) return primaryCmp

  // If one item's name exactly matches the shared primary key, place it first
  const aIsBase = nameA === primaryA
  const bIsBase = nameB === primaryB
  if (aIsBase && !bIsBase) return -1
  if (!aIsBase && bIsBase) return 1

  return (a.name || '').localeCompare(b.name || '')
}

/**
 * Parses an optional Quick Add shorthand like "Potato: Yellow Potato" or
 * "Cheese: Sharp Cheddar" into `{ name, group }`.
 * Standard inputs without ":" are returned untouched as `{ name }`.
 */
export function parseQuickAddGroupInput(rawInput: string): {
  name: string
  group?: string
} {
  const trimmed = rawInput.trim()
  const colonIdx = trimmed.indexOf(':')
  if (colonIdx > 0 && colonIdx < trimmed.length - 1) {
    const left = trimmed.slice(0, colonIdx).trim()
    const right = trimmed.slice(colonIdx + 1).trim()
    if (left.length >= 2 && right.length >= 1) {
      return { name: right, group: left }
    }
  }
  return { name: trimmed }
}

/**
 * Suggests a likely base-food group name from a multi-word item name
 * (e.g. "Yellow Potato" -> "Potato", "Organic Whole Milk" -> "Milk").
 */
export function suggestGroupFromName(itemName: string): string | null {
  const words = itemName
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, ''))
    .filter(Boolean)

  if (words.length < 2) return null
  const lastWord = words[words.length - 1]
  if (lastWord.length < 3 || /^\d+$/.test(lastWord)) return null
  return lastWord.charAt(0).toUpperCase() + lastWord.slice(1)
}
