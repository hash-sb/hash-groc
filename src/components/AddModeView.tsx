import React, { useState, useMemo, useEffect, useRef } from 'react'
import {
  Plus,
  Minus,
  Check,
  Search,
  ShoppingBag,
  MoreVertical,
  ArrowDownWideNarrow,
  SlidersHorizontal,
  Lock,
  Unlock,
  BookmarkCheck,
  RotateCcw,
  Repeat,
  ShoppingCart,
  X,
  Square,
  FileText,
  Tag,
  Barcode,
  ArrowUpDown,
  EyeOff,
  Layers,
} from 'lucide-react'
import type { ShoppingItem } from '../types'
import { useShopping } from '../context/ShoppingContext'
import { WeeklyManagerModal } from './WeeklyManagerModal'
import { CategoryManagerModal } from './CategoryManagerModal'
import { KeypadCalculatorModal } from './KeypadCalculatorModal'
import { BarcodeScannerModal } from './BarcodeScannerModal'
import { useConfirmDialog } from './ConfirmDialogModal'
import { matchesWordPrefix } from '../utils/search'
import { sortCategoryNames, isCategoryHidden } from '../utils/categories'
import {
  compareItemsWithGroup,
  getItemGroupLabel,
  getNormalizedGroupKey,
  parseQuickAddGroupInput,
} from '../utils/itemGrouping'
import { useBodyScrollLock } from '../utils/scrollLock'
import { useBackHandler } from '../utils/backNavigation'

interface AddModeViewProps {
  onOpenCreateModal: () => void
  onEditItem: (item: ShoppingItem) => void
  onOpenStoreManager: () => void
}

export const AddModeView: React.FC<AddModeViewProps> = ({
  onEditItem,
}) => {
  const {
    items,
    categories,
    categoryOrder,
    hiddenCategories,
    changeItemQuantity,
    updateItem,
    quickAddItem,
    hasCustomDefault,
    saveCurrentAsDefault,
    restoreDefaultList,
    selectWeeklyItems,
    saveCurrentNeededAsWeekly,
    unselectAllItems,
    resetAllItemCounts,
    resetAllItemDescriptions,
    removeAllQuantityDescriptions,
  } = useShopping()
  const { confirm, showAlert } = useConfirmDialog()

  const [activeTab, setActiveTab] = useState<'all' | 'needed' | 'weekly'>('all')
  const [quickInput, setQuickInput] = useState('')
  const [quickCategory, setQuickCategory] = useState<string>(() => {
    return categories.find((c) => c.toLowerCase() === 'other') || categories[0] || 'Other'
  })
  const [quickQuantity, setQuickQuantity] = useState<number>(1)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const focusSearch = () => {
    searchInputRef.current?.focus()
    setTimeout(() => {
      searchInputRef.current?.focus()
    }, 0)
  }
  const [templateSavedFeedback, setTemplateSavedFeedback] = useState(false)
  const [isWeeklyManagerOpen, setIsWeeklyManagerOpen] = useState(false)
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState(false)
  const [weeklyBannerMessage, setWeeklyBannerMessage] = useState<{
    text: string
    count: number
  } | null>(null)
  const [putUncheckedAtBottom, setPutUncheckedAtBottom] = useState<boolean>(() => {
    const saved = localStorage.getItem('hash_groc_unchecked_bottom')
    return saved !== null ? saved === 'true' : false
  })
  const [isLockedItems, setIsLockedItems] = useState<boolean>(() => {
    return localStorage.getItem('hash_groc_lock_items') === 'true'
  })
  const [showOptionsPopover, setShowOptionsPopover] = useState<boolean>(false)

  useBodyScrollLock(showOptionsPopover)
  useBackHandler(showOptionsPopover, () => setShowOptionsPopover(false), 50)

  // Active categories list (reflects renames, deletes, and custom order)
  const categoryOptions = useMemo(() => {
    return categories.length > 0 ? categories : ['Other']
  }, [categories])

  // Keep quickCategory valid if its category was renamed or deleted
  useEffect(() => {
    if (!categoryOptions.includes(quickCategory)) {
      setQuickCategory(
        categoryOptions.find((c) => c.toLowerCase() === 'other') || categoryOptions[0] || 'Other'
      )
    }
  }, [categoryOptions, quickCategory])

  // Calculator modal for list mode quantity editing
  const [calcItem, setCalcItem] = useState<ShoppingItem | null>(null)
  const [isQuickAddCalcOpen, setIsQuickAddCalcOpen] = useState<boolean>(false)
  const [isBarcodeScannerOpen, setIsBarcodeScannerOpen] = useState<boolean>(false)
  const [undoRemovedItem, setUndoRemovedItem] = useState<{
    id: string
    name: string
    quantity: number
    inCart: boolean
  } | null>(null)
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const triggerUndoToast = (item: ShoppingItem) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current)
    setUndoRemovedItem({
      id: item.id,
      name: item.name,
      quantity: Math.max(1, item.quantity || 1),
      inCart: Boolean(item.inCart),
    })
    undoTimerRef.current = setTimeout(() => {
      setUndoRemovedItem(null)
    }, 4500)
  }

  const handleUndoRemove = async () => {
    if (!undoRemovedItem) return
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current)
    const target = undoRemovedItem
    setUndoRemovedItem(null)
    triggerHaptic(25)
    await updateItem(target.id, {
      isNeeded: true,
      quantity: target.quantity,
      inCart: target.inCart,
    })
  }

  // Persist lock items setting
  useEffect(() => {
    localStorage.setItem('hash_groc_lock_items', String(isLockedItems))
  }, [isLockedItems])

  // Persist unchecked at bottom setting
  useEffect(() => {
    localStorage.setItem('hash_groc_unchecked_bottom', String(putUncheckedAtBottom))
  }, [putUncheckedAtBottom])

  const neededCount = items.filter((i) => i.isNeeded).length
  const totalCount = items.length
  const weeklyCount = items.filter((i) => i.isWeekly).length

  const triggerHaptic = (ms: number = 25) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(ms)
      } catch {
        // ignore
      }
    }
  }

  const handleAddItem = async (item: ShoppingItem) => {
    triggerHaptic(30)
    if (quickInput.trim()) {
      setQuickInput('')
      focusSearch()
    }
    await updateItem(item.id, {
      isNeeded: true,
      quantity: Math.max(1, item.quantity || 1),
    })
  }

  const handleIncrement = async (item: ShoppingItem) => {
    triggerHaptic(20)
    if (quickInput.trim()) {
      setQuickInput('')
      focusSearch()
    }
    if (!item.isNeeded) {
      await updateItem(item.id, {
        isNeeded: true,
        quantity: Math.max(1, item.quantity || 1),
      })
    } else {
      await changeItemQuantity(item.id, 1)
    }
  }

  const handleDecrement = async (item: ShoppingItem) => {
    triggerHaptic(20)
    const currentQty = item.quantity || 1
    if (currentQty > 1) {
      await changeItemQuantity(item.id, -1)
    } else {
      // Reached 1 -> pressing minus removes item from the list with Undo support
      triggerUndoToast(item)
      await updateItem(item.id, {
        isNeeded: false,
        inCart: false,
      })
    }
  }

  const handleDirectQuantityChange = async (item: ShoppingItem, newQty: number) => {
    triggerHaptic(20)
    if (newQty <= 0) {
      triggerUndoToast(item)
      await updateItem(item.id, {
        isNeeded: false,
        inCart: false,
      })
    } else {
      await updateItem(item.id, {
        isNeeded: true,
        quantity: newQty,
      })
    }
  }

  const handleQuickInputChange = (val: string) => {
    // When starting to type, automatically switch to 'All' so existing catalog items are visible
    if (val.trim() && !quickInput.trim() && activeTab !== 'all') {
      setActiveTab('all')
    }
    setQuickInput(val)
  }

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = quickInput.trim()
    if (!trimmed) return

    triggerHaptic(30)
    const { name: parsedName, group: parsedGroup } = parseQuickAddGroupInput(trimmed)
    // If already exists in catalog, update existing item to needed rather than duplicating
    const existing = items.find((i) => i.name.trim().toLowerCase() === parsedName.toLowerCase())
    const categoryToUse = quickCategory || categoryOptions[0] || 'Other'
    const addedQty = quickQuantity

    setQuickInput('')
    setQuickQuantity(1)
    setQuickCategory(
      categoryOptions.find((c) => c.toLowerCase() === 'other') || categoryOptions[0] || 'Other'
    )
    focusSearch()

    if (existing) {
      const newQty = existing.isNeeded
        ? (existing.quantity || 1) + addedQty
        : Math.max(existing.quantity || 1, addedQty)
      await updateItem(existing.id, {
        isNeeded: true,
        quantity: newQty,
        ...(parsedGroup && !existing.group ? { group: parsedGroup } : {}),
      })
    } else {
      await quickAddItem(parsedName, categoryToUse, addedQty, 'pieces', parsedGroup)
    }
  }

  const handleSelectWeekly = async (resetOthers: boolean = false) => {
    const count = await selectWeeklyItems(resetOthers)
    setActiveTab('needed')
    setWeeklyBannerMessage({
      text: resetOthers
        ? `Reset shopping list to ${count} weekly essentials! Scan your fridge and deselect any you have in stock.`
        : `Added ${count} weekly essentials to your list! Scan your fridge and deselect any you have in stock.`,
      count,
    })
  }

  // Filter items based on activeTab and unified search/add input
  const filteredItems = useMemo(() => {
    const query = quickInput.trim()
    return items.filter((item) => {
      if (activeTab === 'needed' && !item.isNeeded) return false
      if (activeTab === 'weekly' && !item.isWeekly) return false

      if (query) {
        return matchesWordPrefix([item.name, item.group], query)
      }

      return true
    })
  }, [items, activeTab, quickInput])

  const isSearching = quickInput.trim().length > 0

  // Group items by category, honoring custom categoryOrder & hiddenCategories
  // Hidden categories stay hidden on All/Weekly while browsing, but ALWAYS appear when searching
  // (and any actively needed items in hidden categories still show on the Buy tab)
  const { categorizedGroups, hiddenGroupsSummary } = useMemo(() => {
    const groups: Record<string, { needed: ShoppingItem[]; unneeded: ShoppingItem[] }> = {}
    const query = quickInput.trim().toLowerCase()

    filteredItems.forEach((item) => {
      const cat = item.category || 'Other'
      if (!groups[cat]) {
        groups[cat] = { needed: [], unneeded: [] }
      }
      if (item.isNeeded) {
        groups[cat].needed.push(item)
      } else {
        groups[cat].unneeded.push(item)
      }
    })

    const sortedCats = sortCategoryNames(Object.keys(groups), categoryOrder)
    const shouldHideCategories = !query && activeTab !== 'needed'
    const hiddenCatNames: string[] = []
    let hiddenItemCount = 0

    const visibleGroups: Array<{
      category: string
      items: ShoppingItem[]
      neededCount: number
      totalCount: number
      isHiddenCategory: boolean
    }> = []

    sortedCats.forEach((cat) => {
      const { needed, unneeded } = groups[cat]
      const catIsHidden = isCategoryHidden(cat, hiddenCategories)

      if (shouldHideCategories && catIsHidden) {
        hiddenCatNames.push(cat)
        hiddenItemCount += needed.length + unneeded.length
        return
      }

      const sortItems = (a: ShoppingItem, b: ShoppingItem) => {
        if (query) {
          const aExact = a.name.trim().toLowerCase() === query
          const bExact = b.name.trim().toLowerCase() === query
          if (aExact && !bExact) return -1
          if (!aExact && bExact) return 1

          const aStarts = a.name.trim().toLowerCase().startsWith(query)
          const bStarts = b.name.trim().toLowerCase().startsWith(query)
          if (aStarts && !bStarts) return -1
          if (!aStarts && bStarts) return 1
        }
        return compareItemsWithGroup(a, b)
      }

      needed.sort(sortItems)
      unneeded.sort(sortItems)

      let orderedItems: ShoppingItem[] = []
      if (putUncheckedAtBottom) {
        orderedItems = [...needed, ...unneeded]
      } else {
        orderedItems = [...needed, ...unneeded].sort(sortItems)
      }

      visibleGroups.push({
        category: cat,
        items: orderedItems,
        neededCount: needed.length,
        totalCount: needed.length + unneeded.length,
        isHiddenCategory: catIsHidden,
      })
    })

    return {
      categorizedGroups: visibleGroups,
      hiddenGroupsSummary: {
        categories: hiddenCatNames,
        itemCount: hiddenItemCount,
      },
    }
  }, [filteredItems, putUncheckedAtBottom, quickInput, categoryOrder, hiddenCategories, activeTab])

  return (
    <div className="pb-28 max-w-2xl mx-auto px-2.5 sm:px-4">
      {/* Sticky Header Group: Add Row + All/Buy/Weekly Tabs */}
      <div className="sticky top-14 sm:top-[60px] z-20 bg-slate-50/95 backdrop-blur-md pt-2 pb-2 -mx-2.5 px-2.5 sm:-mx-4 sm:px-4 border-b border-slate-200/60 shadow-2xs mb-3">
        {/* 1. Unified Search & Add Bar: Real-time Catalog Filter + Add */}
        <form
          onSubmit={handleQuickAdd}
          className="mb-2 bg-white border border-slate-300 rounded-2xl p-1 sm:p-2 shadow-xs focus-within:ring-2 focus-within:ring-emerald-500 focus-within:border-emerald-500 transition"
        >
        <div className="flex items-center gap-1 sm:gap-2 min-w-0">
          {/* Search Icon (hidden on ultra-narrow cover screens to preserve input space) */}
          <Search className="hidden min-[380px]:block w-4 h-4 text-slate-400 shrink-0 ml-1" />

          {/* Unified Search / Add Input */}
          <div className="flex-1 min-w-0 flex items-center relative">
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search or add..."
              value={quickInput}
              onChange={(e) => handleQuickInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setQuickInput('')
                  focusSearch()
                }
              }}
              className={`w-full min-w-0 pl-1.5 sm:pl-1 ${quickInput ? 'pr-5 sm:pr-6' : 'pr-1'} py-1 text-xs sm:text-sm bg-transparent border-none outline-none font-medium placeholder:text-slate-400`}
            />
            {quickInput && (
              <button
                type="button"
                onClick={() => {
                  setQuickInput('')
                  focusSearch()
                }}
                className="absolute right-0 text-slate-400 hover:text-slate-600 p-0.5 sm:p-1 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                title="Clear search"
                aria-label="Clear input"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Quantity Stepper (No label) */}
          <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 overflow-hidden shadow-2xs shrink-0">
            <button
              type="button"
              onClick={() => setQuickQuantity((q) => Math.max(1, q - 1))}
              className="w-5.5 sm:w-7 h-7 flex items-center justify-center text-slate-600 hover:bg-slate-200 active:bg-slate-300 transition cursor-pointer"
              title="Decrease quantity"
            >
              <Minus className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => setIsQuickAddCalcOpen(true)}
              className="min-w-[18px] sm:min-w-[24px] px-0.5 sm:px-1 text-center font-bold text-xs text-slate-800 hover:bg-slate-200/60 rounded transition cursor-pointer select-none"
              title="Click to set quantity with calculator"
            >
              {quickQuantity}
            </button>

            <button
              type="button"
              onClick={() => setQuickQuantity((q) => q + 1)}
              className="w-5.5 sm:w-7 h-7 flex items-center justify-center text-emerald-700 hover:bg-emerald-100 active:bg-emerald-200 transition cursor-pointer"
              title="Increase quantity"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          {/* Category Dropdown (No label, defaults to Other) */}
          <select
            value={quickCategory}
            onChange={(e) => setQuickCategory(e.target.value)}
            className="text-[11px] sm:text-xs bg-slate-50 border border-slate-200 rounded-xl px-1 sm:px-2 py-1.5 font-semibold text-slate-700 outline-none w-[64px] min-[380px]:w-[78px] sm:w-auto sm:max-w-[130px] truncate shrink-0 cursor-pointer"
            title="Category"
          >
            {categoryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {/* Add Button */}
          <button
            type="submit"
            disabled={!quickInput.trim()}
            className="w-7.5 h-7.5 sm:w-9 sm:h-9 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold rounded-xl transition flex items-center justify-center shadow-xs shrink-0 cursor-pointer active:scale-95"
            title={
              items.some(
                (i) => i.name.trim().toLowerCase() === quickInput.trim().toLowerCase()
              )
                ? 'Update item quantity in list'
                : 'Add item to list'
            }
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
          </button>

          {/* Scan Barcode Button */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(25)
              setIsBarcodeScannerOpen(true)
            }}
            className="w-7.5 h-7.5 sm:w-9 sm:h-9 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 rounded-xl transition flex items-center justify-center shadow-2xs shrink-0 cursor-pointer active:scale-95"
            title="Scan barcode from pantry or store"
          >
            <Barcode className="w-4 h-4 text-emerald-600" />
          </button>
        </div>
      </form>

      {/* 2. Clean View Controls: All / Buy / Weekly + Options */}
      <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
        {/* Left: View Tabs (All vs Buy vs Weekly) */}
        <div className="flex bg-slate-200/80 p-0.5 sm:p-1 rounded-xl shrink-0 gap-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            title={`All: Master pantry catalog (${totalCount} total items)`}
            className={`px-1.5 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition flex items-center gap-1 cursor-pointer shrink-0 ${
              activeTab === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>All</span>
            <span className="text-[10px] bg-slate-100 text-slate-600 px-1 sm:px-1.5 py-0.2 rounded-full font-bold">
              {totalCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('needed')}
            title={`Buy: Active shopping list (${neededCount} items needed)`}
            className={`px-1.5 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition flex items-center gap-1 cursor-pointer shrink-0 ${
              activeTab === 'needed'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Buy</span>
            <span
              className={`text-[10px] px-1 sm:px-1.5 py-0.2 rounded-full font-bold ${
                activeTab === 'needed'
                  ? 'bg-white/25 text-white'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {neededCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('weekly')}
            title={`Weekly: Items consumed weekly (${weeklyCount} items)`}
            aria-label="Weekly staples"
            className={`px-1.5 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition flex items-center gap-1 cursor-pointer shrink-0 ${
              activeTab === 'weekly'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            <span
              className={`text-[10px] px-1 sm:px-1.5 py-0.2 rounded-full font-bold ${
                activeTab === 'weekly'
                  ? 'bg-white/25 text-white'
                  : 'bg-teal-100 text-teal-800'
              }`}
            >
              {weeklyCount}
            </span>
          </button>
        </div>

        {/* Right: Active Match Count Pill (when searching) & 3-Dot Options Button */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 min-w-0">
          {quickInput.trim() && (
            <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 sm:px-2 py-1 rounded-xl shadow-2xs animate-in fade-in">
              <Search className="w-3 h-3 text-emerald-600 shrink-0" />
              <span>
                {filteredItems.length}
                <span className="hidden min-[390px]:inline">
                  {' '}
                  {filteredItems.length === 1 ? 'match' : 'matches'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setQuickInput('')
                  focusSearch()
                }}
                className="text-emerald-600 hover:text-emerald-900 ml-0.5 p-0.5 rounded hover:bg-emerald-100 cursor-pointer"
                title="Clear filter"
                aria-label="Clear filter"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* 1-Tap Organize Categories (Sort & Show/Hide) Button */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(15)
              setIsCategoryManagerOpen(true)
            }}
            className={`relative p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl border transition shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer text-xs font-bold shrink-0 ${
              hiddenCategories.length > 0
                ? 'border-teal-400 bg-teal-50 text-teal-800 hover:bg-teal-100'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-800'
            }`}
            title={
              hiddenCategories.length > 0
                ? `Organize categories (${hiddenCategories.length} hidden)`
                : 'Sort & hide categories'
            }
            aria-label="Organize categories"
          >
            <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Categories</span>
            {hiddenCategories.length > 0 && (
              <>
                <span className="hidden sm:inline-flex items-center gap-0.5 text-[10px] bg-teal-600 text-white px-1.5 py-0.2 rounded-full font-bold">
                  <EyeOff className="w-2.5 h-2.5" />
                  <span>{hiddenCategories.length}</span>
                </span>
                <span className="sm:hidden absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-teal-600 text-white text-[9px] font-black flex items-center justify-center border border-white">
                  {hiddenCategories.length}
                </span>
              </>
            )}
          </button>

          {/* 3 Vertical Dots View Options Button & Modal */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setShowOptionsPopover(!showOptionsPopover)}
              className={`p-1.5 rounded-xl border transition shadow-2xs flex items-center justify-center cursor-pointer ${
                showOptionsPopover || isLockedItems
                  ? 'border-amber-400 bg-amber-50 text-amber-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
              title="View Options & Settings"
            >
              {isLockedItems ? (
                <Lock className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <MoreVertical className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>
      </div>

      {/* Dismissible Feedback Banner */}
      {weeklyBannerMessage && (
        <div className="mb-3 bg-teal-50 border border-teal-200 text-teal-900 rounded-xl p-3 flex items-start justify-between gap-2 shadow-xs animate-in fade-in duration-150">
          <div className="flex items-start gap-2">
            <Check className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
            <div className="text-xs font-semibold leading-relaxed">
              {weeklyBannerMessage.text}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setWeeklyBannerMessage(null)}
            className="text-teal-700 hover:text-teal-900 p-0.5 rounded-md hover:bg-teal-100 cursor-pointer"
            title="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Weekly Tab Helper Bar */}
      {activeTab === 'weekly' && (
        <div className="mb-3 p-3 bg-gradient-to-r from-teal-50 to-emerald-50 border border-teal-200 rounded-2xl flex items-center justify-between gap-2 shadow-2xs">
          <div className="flex items-center gap-2 min-w-0">
            <Repeat className="w-4 h-4 text-teal-600 shrink-0" />
            <div className="min-w-0 text-xs text-teal-950 font-semibold truncate">
              {weeklyCount > 0 ? (
                <span>
                  {weeklyCount} recurring staples • Tap "Manage Staples" to configure
                </span>
              ) : (
                <span>No weekly staples designated yet</span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsWeeklyManagerOpen(true)}
            className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-2xs shrink-0 cursor-pointer"
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>Manage Staples</span>
          </button>
        </div>
      )}

      {/* 3. Categorized Items List */}
      {categorizedGroups.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-slate-200 p-6">
          {!isSearching && hiddenGroupsSummary.categories.length > 0 ? (
            <>
              <EyeOff className="w-10 h-10 text-teal-500/70 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-800">
                All categories in this view are hidden
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                {hiddenGroupsSummary.categories.length}{' '}
                {hiddenGroupsSummary.categories.length === 1 ? 'category is' : 'categories are'} hidden ({hiddenGroupsSummary.itemCount}{' '}
                {hiddenGroupsSummary.itemCount === 1 ? 'item' : 'items'}). You can still search for any item above, or unhide categories below.
              </p>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setIsCategoryManagerOpen(true)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Organize Categories</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-800">
                {quickInput.trim()
                  ? `No items matching "${quickInput.trim()}"`
                  : activeTab === 'needed'
                  ? 'No items marked as needed to buy'
                  : activeTab === 'weekly'
                  ? 'No weekly staples marked yet'
                  : 'No items in catalog'}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                {quickInput.trim()
                  ? 'Press the Add (+) button above or hit Enter to add this as a new item.'
                  : activeTab === 'needed'
                  ? 'Open List Options (⋮) or browse "All" to pick items for your trip.'
                  : activeTab === 'weekly'
                  ? 'Quickly pick recurring staples from your catalog.'
                  : 'Add items using the bar above to get started.'}
              </p>
              {activeTab === 'weekly' && (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => setIsWeeklyManagerOpen(true)}
                    className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    <span>Manage Weekly Staples</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {categorizedGroups.map(({ category, items: groupItems, neededCount: catNeeded, isHiddenCategory }) => {
            return (
              <div
                key={category}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
              >
                {/* Category Header (Theme-fitting emerald banner for high contrast against items) */}
                <div className="px-3 sm:px-4 py-2.5 sm:py-3 bg-emerald-700 border-b border-emerald-800/40 flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
                    <div className="w-6.5 h-6.5 sm:w-7 sm:h-7 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0 border border-white/25 shadow-2xs">
                      <Tag className="w-3.5 h-3.5 stroke-[2.5]" />
                    </div>
                    <span className="font-extrabold text-xs sm:text-base text-white uppercase tracking-wide truncate">
                      {category}
                    </span>
                    {isHiddenCategory && (
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/15 text-emerald-50 border border-white/25 text-[10px] font-bold shrink-0"
                        title="This category is hidden from normal browsing"
                      >
                        <EyeOff className="w-2.5 h-2.5" />
                        <span>Hidden</span>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    {catNeeded > 0 ? (
                      <span className="px-2 sm:px-2.5 py-0.5 rounded-full bg-white text-emerald-800 font-extrabold text-[11px] sm:text-xs shadow-2xs">
                        {catNeeded} to buy
                      </span>
                    ) : (
                      <span className="px-2 sm:px-2.5 py-0.5 rounded-full bg-emerald-800/60 text-emerald-100 font-medium text-[11px] sm:text-xs border border-emerald-600/50">
                        0 to buy
                      </span>
                    )}
                    <span className="hidden min-[360px]:inline text-xs font-semibold text-emerald-100/90">
                      • {groupItems.length} total
                    </span>
                  </div>
                </div>

                {/* Items in Category */}
                <div className="divide-y divide-slate-100">
                  {groupItems.map((item, idx) => {
                    const groupKey = getNormalizedGroupKey(item)
                    const groupLabel = getItemGroupLabel(item)
                    const prevKey = idx > 0 ? getNormalizedGroupKey(groupItems[idx - 1]) : ''
                    const nextKey =
                      idx < groupItems.length - 1 ? getNormalizedGroupKey(groupItems[idx + 1]) : ''
                    const isInCluster = Boolean(groupKey) && (groupKey === prevKey || groupKey === nextKey)
                    const isClusterStart = isInCluster && groupKey !== prevKey

                    let clusterLen = 0
                    if (isClusterStart) {
                      for (let j = idx; j < groupItems.length; j++) {
                        if (getNormalizedGroupKey(groupItems[j]) === groupKey) {
                          clusterLen++
                        } else {
                          break
                        }
                      }
                    }

                    const showSoloGroupBadge =
                      Boolean(groupLabel) &&
                      !isInCluster &&
                      !item.name.toLowerCase().includes(groupLabel.toLowerCase())

                    return (
                      <React.Fragment key={item.id}>
                        {isClusterStart && (
                          <div className="px-3 sm:px-3.5 py-1 bg-teal-50/75 border-l-[3px] border-l-teal-500 flex items-center gap-1.5">
                            <Layers className="w-3 h-3 text-teal-600 shrink-0" />
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-teal-800 truncate">
                              {groupLabel}
                            </span>
                            <span className="text-[10px] font-bold text-teal-600/80 shrink-0">
                              ({clusterLen})
                            </span>
                          </div>
                        )}
                        <div
                          className={`p-3 sm:p-3.5 flex items-center justify-between gap-3 transition-colors ${
                            isInCluster
                              ? 'border-l-[3px] border-l-teal-400/75 bg-teal-50/15 hover:bg-teal-50/40'
                              : 'hover:bg-slate-50/50'
                          }`}
                        >
                          {/* Left: Item Name & Indicators (Clickable to edit when not locked) */}
                          <div
                            className={`min-w-0 flex-1 ${
                              !isLockedItems ? 'cursor-pointer group' : ''
                            }`}
                            onClick={() => {
                              if (!isLockedItems) onEditItem(item)
                            }}
                            title={!isLockedItems ? 'Click to edit item & details' : undefined}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`text-sm tracking-tight truncate ${
                                  item.isNeeded
                                    ? 'font-bold text-slate-900'
                                    : 'font-medium text-slate-600'
                                } ${!isLockedItems ? 'group-hover:text-emerald-700' : ''}`}
                              >
                                {item.name}
                              </span>

                              {showSoloGroupBadge && (
                                <span
                                  className="text-[10px] font-semibold px-1.5 py-0.2 rounded-full bg-teal-50 text-teal-700 border border-teal-200/70 shrink-0"
                                  title={`Grouped under ${groupLabel}`}
                                >
                                  {groupLabel}
                                </span>
                              )}

                            {/* Weekly Recurring Icon (shown on All Items & To Buy tabs) */}
                            {item.isWeekly && (activeTab === 'all' || activeTab === 'needed') && (
                              <span
                                title="Weekly recurring staple"
                                className="inline-flex items-center text-teal-600 shrink-0"
                              >
                                <Repeat className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Right: Unified Action Stepper (When needed) or [+] (When not needed) */}
                        {item.isNeeded ? (
                          <div className="h-8 sm:h-9 flex items-center rounded-xl border border-slate-200 bg-slate-50 overflow-hidden shadow-2xs shrink-0">
                            <button
                              type="button"
                              onClick={() => handleDecrement(item)}
                              className="w-8 sm:w-9 h-full flex items-center justify-center text-slate-600 hover:bg-slate-200 active:bg-slate-300 transition cursor-pointer"
                              title={item.quantity <= 1 ? 'Remove from shopping list' : 'Decrease quantity'}
                            >
                              <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setCalcItem(item)}
                              className="min-w-[28px] sm:min-w-[32px] px-1.5 h-full flex items-center justify-center text-xs sm:text-sm font-bold text-slate-800 hover:bg-slate-200/60 transition cursor-pointer select-none"
                              title="Click to set quantity with calculator"
                            >
                              {item.quantity}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleIncrement(item)}
                              className="w-8 sm:w-9 h-full flex items-center justify-center text-slate-700 hover:bg-slate-200 active:bg-slate-300 transition cursor-pointer"
                              title="Increase quantity"
                            >
                              <Plus className="w-4 h-4 stroke-[2.5]" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAddItem(item)}
                            className="w-8 sm:w-9 h-8 sm:h-9 rounded-xl font-bold transition-all flex items-center justify-center shrink-0 shadow-2xs border bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200 cursor-pointer active:scale-95"
                            title="Add to shopping list"
                          >
                            <Plus className="w-4 h-4 stroke-[2.5]" />
                          </button>
                        )}
                        </div>
                      </React.Fragment>
                    )
                  })}
                </div>
              </div>
            )
          })}

          {/* Compact Hidden Categories Summary Strip at Bottom of List */}
          {!isSearching && hiddenGroupsSummary.categories.length > 0 && (
            <div className="p-3 rounded-2xl bg-slate-100/90 border border-slate-200/90 flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-500 flex items-center justify-center shrink-0">
                  <EyeOff className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-700 truncate">
                    {hiddenGroupsSummary.categories.length}{' '}
                    {hiddenGroupsSummary.categories.length === 1
                      ? 'hidden category'
                      : 'hidden categories'}{' '}
                    <span className="font-semibold text-slate-400">
                      ({hiddenGroupsSummary.itemCount}{' '}
                      {hiddenGroupsSummary.itemCount === 1 ? 'item' : 'items'})
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {hiddenGroupsSummary.categories.join(', ')} • Search above to find items
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCategoryManagerOpen(true)}
                className="px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-200 hover:border-emerald-300 text-xs font-bold rounded-xl transition shrink-0 shadow-2xs cursor-pointer active:scale-95"
              >
                Manage
              </button>
            </div>
          )}
        </div>
      )}

      {/* List Settings & Actions Modal (Rendered at root level so it renders on top of the entire page) */}
      {showOptionsPopover && (
        <div
          className="fixed inset-0 z-[60] flex flex-col items-center justify-start sm:justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto overscroll-contain animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowOptionsPopover(false)
          }}
        >
          <div
            className="relative bg-white rounded-3xl w-full max-w-lg max-h-[calc(100dvh-1.5rem)] sm:max-h-[90dvh] my-auto shadow-2xl flex flex-col overflow-hidden border border-slate-200 overscroll-contain shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                    List Settings & Actions
                  </h2>
                  <p className="text-xs text-slate-500">
                    Display options, bulk resets, and templates
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowOptionsPopover(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-200/60 transition cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain space-y-4 flex-1">
              {/* Section 1: Display Settings */}
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                  <span>Display Preferences</span>
                </div>

                <div className="space-y-1.5">
                  {/* Option 1: Lock Items */}
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-slate-200 hover:border-slate-300 cursor-pointer text-xs transition">
                    <div className="flex items-center gap-2.5">
                      {isLockedItems ? (
                        <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                      ) : (
                        <Unlock className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <div>
                        <div className="font-bold text-slate-800">Lock Items</div>
                        <div className="text-[10px] text-slate-400">
                          {isLockedItems ? 'Tapping title is disabled' : 'Tap item title to edit'}
                        </div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={isLockedItems}
                      onChange={(e) => {
                        setIsLockedItems(e.target.checked)
                      }}
                      className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400 accent-amber-500 shrink-0 ml-2 cursor-pointer"
                    />
                  </label>

                  {/* Option 2: Put unchecked at bottom */}
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-slate-200 hover:border-slate-300 cursor-pointer text-xs transition">
                    <div className="flex items-center gap-2.5">
                      <ArrowDownWideNarrow className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-bold text-slate-800">Unchecked at bottom</div>
                        <div className="text-[10px] text-slate-400">Sort needed items to top</div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={putUncheckedAtBottom}
                      onChange={(e) => {
                        setPutUncheckedAtBottom(e.target.checked)
                      }}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 accent-emerald-600 shrink-0 ml-2 cursor-pointer"
                    />
                  </label>

                  {/* Option 3: Organize Categories (Sort & Show/Hide) */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowOptionsPopover(false)
                      setIsCategoryManagerOpen(true)
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 cursor-pointer text-xs transition text-left"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Layers className="w-4 h-4 text-teal-600 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800">Organize Categories</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          Reorder list categories & hide occasional ones
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0 ml-2 ${
                        hiddenCategories.length > 0
                          ? 'bg-teal-100 text-teal-800'
                          : categoryOrder.length > 0
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {hiddenCategories.length > 0
                        ? `${hiddenCategories.length} hidden`
                        : categoryOrder.length > 0
                          ? 'Custom'
                          : 'A–Z'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Section 2: Reset Actions */}
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                  Reset Actions
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {/* 1. Unselect Everything */}
                  <button
                    type="button"
                    onClick={async () => {
                      if (neededCount === 0) {
                        await showAlert({
                          title: 'Already Unselected',
                          message: 'All items on your shopping list are already unselected.',
                          variant: 'info',
                        })
                        return
                      }
                      const ok = await confirm({
                        title: 'Unselect All Items?',
                        message: `Unselect all ${neededCount} item${neededCount === 1 ? '' : 's'} from your active shopping list? Your catalog and prices will remain untouched.`,
                        confirmLabel: 'Unselect All',
                        variant: 'danger',
                      })
                      if (ok) {
                        await unselectAllItems()
                        setShowOptionsPopover(false)
                      }
                    }}
                    className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 transition flex items-center justify-between cursor-pointer"
                    title="Unselect everything from the active shopping list"
                  >
                    <div className="flex items-center gap-2">
                      <Square className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Unselect All</span>
                    </div>
                    <span className="text-[10px] bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full font-bold">
                      {neededCount}
                    </span>
                  </button>

                  {/* 2. Reset Counts to 1 */}
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'Reset All Counts to 1?',
                        message: `Reset the quantity of all ${items.length} items back to 1?`,
                        confirmLabel: 'Reset Counts',
                        variant: 'warning',
                      })
                      if (ok) {
                        await resetAllItemCounts()
                        setShowOptionsPopover(false)
                      }
                    }}
                    className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition flex items-center justify-between cursor-pointer"
                    title="Reset all item quantities to 1"
                  >
                    <div className="flex items-center gap-2">
                      <RotateCcw className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>Reset Counts to 1</span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-bold">
                      1 ea
                    </span>
                  </button>

                  {/* 3. Reset All Descriptions */}
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'Clear All Descriptions?',
                        message: `Reset and clear custom notes/descriptions for all ${items.length} items?`,
                        confirmLabel: 'Clear Notes',
                        variant: 'warning',
                      })
                      if (ok) {
                        await resetAllItemDescriptions()
                        setShowOptionsPopover(false)
                      }
                    }}
                    className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition flex items-center justify-between cursor-pointer"
                    title="Clear descriptions/notes for all items"
                  >
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>Clear Descriptions</span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-bold">
                      Clear
                    </span>
                  </button>

                  {/* 4. Remove All Quantity Descriptions */}
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'Clear Quantity Labels?',
                        message: `Remove all quantity descriptions and custom size labels across all ${items.length} items?`,
                        confirmLabel: 'Clear Labels',
                        variant: 'warning',
                      })
                      if (ok) {
                        await removeAllQuantityDescriptions()
                        setShowOptionsPopover(false)
                      }
                    }}
                    className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition flex items-center justify-between cursor-pointer"
                    title="Remove all quantity descriptions and size labels"
                  >
                    <div className="flex items-center gap-2">
                      <Tag className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>Clear Qty Labels</span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-bold">
                      Clear
                    </span>
                  </button>
                </div>
              </div>

              {/* Section 3: Weekly Routine */}
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                  Weekly Routine
                </div>

                <div className="space-y-2">
                  {/* 1-Click: Add Weekly Staples to Buy List */}
                  <button
                    type="button"
                    onClick={async () => {
                      await handleSelectWeekly(false)
                      setShowOptionsPopover(false)
                    }}
                    className="w-full py-2.5 px-3 rounded-xl text-xs font-semibold text-emerald-800 bg-emerald-50/80 hover:bg-emerald-100 border border-emerald-200 transition flex items-center justify-between cursor-pointer"
                    title="Add all recurring weekly staples to your active Buy list"
                  >
                    <div className="flex items-center gap-2">
                      <ShoppingCart className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div className="text-left">
                        <div className="font-bold">Add Weekly to Buy List</div>
                        <div className="text-[10px] text-emerald-600 font-normal">Add staples to current shopping list</div>
                      </div>
                    </div>
                    <span className="text-[10px] bg-emerald-600 text-white px-2 py-0.5 rounded-full font-bold">
                      +{weeklyCount}
                    </span>
                  </button>

                  {/* Start Fresh with Weekly Only */}
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'Start Fresh Trip?',
                        message: `Start a fresh shopping trip with only your ${weeklyCount} weekly staples? Any other currently selected items will be unchecked.`,
                        confirmLabel: 'Start Fresh',
                        variant: 'emerald',
                      })
                      if (ok) {
                        await handleSelectWeekly(true)
                        setShowOptionsPopover(false)
                      }
                    }}
                    className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <RotateCcw className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>Start Fresh (Weekly Only)</span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-bold">
                      {weeklyCount}
                    </span>
                  </button>

                  {/* Set Current 'To Buy' as Weekly */}
                  <button
                    type="button"
                    onClick={async () => {
                      if (neededCount === 0) {
                        await showAlert({
                          title: 'Shopping List Empty',
                          message: 'Your "To Buy" list is currently empty. Add or mark items first to save them as weekly staples.',
                          variant: 'info',
                        })
                        return
                      }
                      const count = await saveCurrentNeededAsWeekly(false)
                      setShowOptionsPopover(false)
                      setWeeklyBannerMessage({
                        text: `Saved your ${neededCount} active items as weekly staples! (Total: ${count})`,
                        count,
                      })
                    }}
                    className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition flex items-center justify-between cursor-pointer"
                    title="Save current trip's items as your weekly staples"
                  >
                    <div className="flex items-center gap-2">
                      <BookmarkCheck className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>Set "To Buy" as Weekly</span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-bold">
                      {neededCount} items
                    </span>
                  </button>

                  {/* Open Checklist Modal */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsWeeklyManagerOpen(true)
                      setShowOptionsPopover(false)
                    }}
                    className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 transition flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Repeat className="w-4 h-4 text-teal-600 shrink-0" />
                      <span>Manage Staples Checklist</span>
                    </div>
                    <span className="text-[10px] bg-teal-600 text-white px-2 py-0.5 rounded-full font-bold">
                      {weeklyCount} staples
                    </span>
                  </button>
                </div>
              </div>

              {/* Section 4: Default Template Actions */}
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                  Default Template
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await saveCurrentAsDefault()
                      setTemplateSavedFeedback(true)
                      setTimeout(() => {
                        setTemplateSavedFeedback(false)
                        setShowOptionsPopover(false)
                      }, 1800)
                    }}
                    className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-emerald-800 bg-white border border-emerald-200 hover:bg-emerald-50 transition flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      {templateSavedFeedback ? (
                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <BookmarkCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      )}
                      <span>
                        {templateSavedFeedback ? 'Saved as Default!' : 'Save Current as Default'}
                      </span>
                    </div>
                    <span className="text-[10px] text-emerald-600 font-bold">
                      {items.length} items
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const confirmMsg = hasCustomDefault
                        ? `Restore your saved default template (${items.length} items will be replaced)?`
                        : 'Restore default list? Current list items will be replaced.'
                      const ok = await confirm({
                        title: hasCustomDefault ? 'Restore Saved Default?' : 'Restore Default List?',
                        message: confirmMsg,
                        confirmLabel: 'Restore List',
                        variant: 'warning',
                      })
                      if (ok) {
                        await restoreDefaultList()
                        setShowOptionsPopover(false)
                      }
                    }}
                    className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <RotateCcw className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>
                        {hasCustomDefault ? 'Restore Saved Default' : 'Restore Default List'}
                      </span>
                    </div>
                    {hasCustomDefault && (
                      <span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded-full font-bold">
                        Custom
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-3 sm:p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setShowOptionsPopover(false)}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold rounded-xl transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rapid Weekly Staples Manager Modal */}
      <WeeklyManagerModal
        isOpen={isWeeklyManagerOpen}
        onClose={() => setIsWeeklyManagerOpen(false)}
      />

      {/* Category Order & Visibility Manager Modal */}
      <CategoryManagerModal
        isOpen={isCategoryManagerOpen}
        onClose={() => setIsCategoryManagerOpen(false)}
      />

      {/* Calculator Modal for Item Quantity in List */}
      {calcItem && (
        <KeypadCalculatorModal
          isOpen={Boolean(calcItem)}
          onClose={() => setCalcItem(null)}
          title="Set Quantity"
          itemName={calcItem.name}
          storeName=""
          initialValue={calcItem.quantity || 1}
          mode="quantity"
          unit={calcItem.unit || ''}
          onApply={async (newQty) => {
            await handleDirectQuantityChange(calcItem, newQty)
            setCalcItem(null)
          }}
        />
      )}

      {/* Calculator Modal for Quick Add Quantity */}
      {isQuickAddCalcOpen && (
        <KeypadCalculatorModal
          isOpen={isQuickAddCalcOpen}
          onClose={() => setIsQuickAddCalcOpen(false)}
          title="Set Add Quantity"
          itemName={quickInput.trim() || 'New Item'}
          storeName=""
          initialValue={quickQuantity}
          mode="quantity"
          onApply={(newQty) => {
            setQuickQuantity(newQty)
            setIsQuickAddCalcOpen(false)
          }}
        />
      )}

      {/* Barcode Scanner Modal */}
      {isBarcodeScannerOpen && (
        <BarcodeScannerModal
          isOpen={isBarcodeScannerOpen}
          onClose={() => setIsBarcodeScannerOpen(false)}
        />
      )}

      {/* Floating Undo Toast when an item is removed from Buy list */}
      {undoRemovedItem && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-bottom-3 duration-150 max-w-[92vw]">
          <div className="bg-slate-900/95 text-white text-xs font-semibold px-4 py-2.5 rounded-2xl shadow-2xl backdrop-blur-xs flex items-center gap-3 border border-slate-700">
            <span className="truncate max-w-[200px] sm:max-w-[280px]">
              Removed <span className="font-bold text-emerald-300">"{undoRemovedItem.name}"</span> from Buy list
            </span>
            <button
              type="button"
              onClick={handleUndoRemove}
              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold rounded-lg transition cursor-pointer shrink-0 flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Undo</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
