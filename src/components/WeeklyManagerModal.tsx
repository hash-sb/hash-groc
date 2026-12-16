import React, { useState, useMemo } from 'react'
import {
  X,
  Search,
  Check,
  Repeat,
  ShoppingCart,
  BookmarkCheck,
  ShoppingBag,
  Trash2,
  CheckSquare,
  Square,
} from 'lucide-react'
import { useShopping } from '../context/ShoppingContext'
import { useConfirmDialog } from './ConfirmDialogModal'
import { matchesWordPrefix } from '../utils/search'
import { useBodyScrollLock } from '../utils/scrollLock'
import { useBackHandler } from '../utils/backNavigation'

interface WeeklyManagerModalProps {
  isOpen: boolean
  onClose: () => void
}

export const WeeklyManagerModal: React.FC<WeeklyManagerModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    items,
    categories,
    toggleWeeklyItem,
    saveCurrentNeededAsWeekly,
    bulkSetWeekly,
    clearAllWeekly,
    selectWeeklyItems,
  } = useShopping()
  const { confirm } = useConfirmDialog()

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('All')
  const [filterMode, setFilterMode] = useState<'all' | 'weekly_only' | 'non_weekly'>('all')
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null)

  useBodyScrollLock(isOpen)
  useBackHandler(isOpen, onClose, 50)

  const neededCount = items.filter((i) => i.isNeeded).length
  const weeklyCount = items.filter((i) => i.isWeekly).length
  const totalCount = items.length

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      // Filter by category
      if (selectedCategory !== 'All' && item.category !== selectedCategory) {
        return false
      }

      // Filter by weekly status
      if (filterMode === 'weekly_only' && !item.isWeekly) return false
      if (filterMode === 'non_weekly' && item.isWeekly) return false

      // Filter by search query
      if (searchQuery.trim()) {
        return matchesWordPrefix(item.name, searchQuery)
      }

      return true
    })
  }, [items, selectedCategory, filterMode, searchQuery])

  // Count weekly items in the current filtered view
  const weeklyInViewCount = filteredItems.filter((i) => i.isWeekly).length
  const allInViewAreWeekly =
    filteredItems.length > 0 && weeklyInViewCount === filteredItems.length

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg)
    setTimeout(() => setFeedbackMsg(null), 3000)
  }

  const handleUseCurrentToBuy = async () => {
    if (neededCount === 0) {
      showFeedback('Your "To Buy" list is currently empty!')
      return
    }
    const count = await saveCurrentNeededAsWeekly(false)
    showFeedback(`Saved ${neededCount} active items as weekly staples (Total: ${count})!`)
  }

  const handleToggleSelectAllInView = async () => {
    const itemIds = filteredItems.map((i) => i.id)
    if (itemIds.length === 0) return

    if (allInViewAreWeekly) {
      // Unmark all in view
      await bulkSetWeekly(itemIds, false)
      showFeedback(`Unmarked ${itemIds.length} items from weekly staples`)
    } else {
      // Mark all in view
      await bulkSetWeekly(itemIds, true)
      showFeedback(`Marked ${itemIds.length} items as weekly staples!`)
    }
  }

  const handleClearAll = async () => {
    const ok = await confirm({
      title: 'Clear All Weekly Staples?',
      message: `Are you sure you want to remove weekly staple status from all ${weeklyCount} items?`,
      confirmLabel: 'Clear Staples',
      variant: 'danger',
    })
    if (ok) {
      await clearAllWeekly()
      showFeedback('Cleared all weekly staples.')
    }
  }

  const handleSelectWeeklyAndShop = async () => {
    await selectWeeklyItems(false)
    onClose()
  }

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col items-center justify-start sm:justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto overscroll-contain animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="relative bg-white rounded-3xl w-full max-w-2xl h-[calc(100dvh-1.5rem)] sm:h-[85dvh] max-h-[760px] my-auto shadow-2xl flex flex-col overflow-hidden border border-slate-200 overscroll-contain shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-teal-50 via-emerald-50 to-teal-50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-xs">
              <Repeat className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight">
                  Manage Weekly Staples
                </h2>
                <span className="text-xs bg-teal-600 text-white px-2 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0">
                  {weeklyCount} / {totalCount}
                </span>
              </div>
              <p className="text-xs text-slate-500 min-h-[18px]">
                {feedbackMsg ? (
                  <span className="text-teal-700 font-bold flex items-center gap-1 animate-in fade-in">
                    <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span>{feedbackMsg}</span>
                  </span>
                ) : (
                  <span>Tap any item to toggle it as a recurring weekly staple</span>
                )}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-200/60 transition cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1-Click Fast Action Bar (Always stable height — no conditional unmounting) */}
        <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Button: Copy To Buy list to weekly staples */}
            <button
              type="button"
              onClick={handleUseCurrentToBuy}
              disabled={neededCount === 0}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95"
              title="Save every item currently on your 'Buy' list as a weekly staple"
            >
              <BookmarkCheck className="w-3.5 h-3.5 text-teal-600" />
              <span>Set "To Buy" as Weekly</span>
              <span className="text-[10px] bg-teal-100 text-teal-800 px-1.5 py-0.2 rounded-full font-bold">
                {neededCount}
              </span>
            </button>

            {/* Toggle all currently filtered items */}
            <button
              type="button"
              onClick={handleToggleSelectAllInView}
              disabled={filteredItems.length === 0}
              className="px-2.5 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
              title={allInViewAreWeekly ? 'Unmark all in view' : 'Mark all in view as weekly'}
            >
              {allInViewAreWeekly ? (
                <>
                  <CheckSquare className="w-3.5 h-3.5 text-teal-600" />
                  <span>Unmark View ({filteredItems.length})</span>
                </>
              ) : (
                <>
                  <Square className="w-3.5 h-3.5 text-slate-400" />
                  <span>Mark View ({filteredItems.length})</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={handleClearAll}
            disabled={weeklyCount === 0}
            className="px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:pointer-events-none text-xs font-semibold rounded-xl transition flex items-center gap-1 cursor-pointer"
            title="Remove weekly tag from all items"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear All</span>
          </button>
        </div>

        {/* Search & Filter Controls */}
        <div className="p-3 border-b border-slate-200 bg-white space-y-2 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Quick search items (e.g. Milk, Eggs, Bread)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filter Toggle (All vs Weekly vs Non-Weekly) */}
            <div className="grid grid-cols-3 sm:flex bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-xs font-bold shrink-0">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer text-center whitespace-nowrap ${
                  filterMode === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('weekly_only')}
                className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer text-center whitespace-nowrap ${
                  filterMode === 'weekly_only'
                    ? 'bg-teal-600 text-white shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Weekly ({weeklyCount})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('non_weekly')}
                className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer text-center whitespace-nowrap ${
                  filterMode === 'non_weekly'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Other
              </button>
            </div>
          </div>

          {/* Category Filter Pills (Scrollable horizontally) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className={`px-2.5 py-1 rounded-full font-bold whitespace-nowrap transition cursor-pointer ${
                selectedCategory === 'All'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => {
              const catWeeklyCount = items.filter(
                (i) => i.category === cat && i.isWeekly
              ).length
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 rounded-full font-semibold whitespace-nowrap transition flex items-center gap-1 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-teal-700 text-white font-bold'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <span>{cat}</span>
                  {catWeeklyCount > 0 && (
                    <span
                      className={`text-[10px] px-1 rounded-full font-bold ${
                        selectedCategory === cat
                          ? 'bg-white/30 text-white'
                          : 'bg-teal-100 text-teal-800'
                      }`}
                    >
                      {catWeeklyCount}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Items Checklist (Fast 1-Tap Toggle) */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4 divide-y divide-slate-100">
          {filteredItems.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <ShoppingBag className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-xs font-semibold">No items match your filter</p>
            </div>
          ) : (
            filteredItems.map((item) => {
              const isW = !!item.isWeekly
              return (
                <div
                  key={item.id}
                  onClick={() => toggleWeeklyItem(item.id)}
                  className={`group py-2.5 px-3 rounded-2xl flex items-center justify-between gap-3 transition-colors cursor-pointer select-none mb-1 ${
                    isW
                      ? 'bg-teal-50/70 hover:bg-teal-100/70 border border-teal-200/80 shadow-2xs'
                      : 'hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {/* Checkbox Icon */}
                    <div
                      className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        isW
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'border-2 border-slate-300 bg-white group-hover:border-teal-400'
                      }`}
                    >
                      {isW && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>

                    {/* Item Details */}
                    <div className="min-w-0">
                      <div
                        className={`text-sm truncate ${
                          isW ? 'font-bold text-teal-950' : 'font-medium text-slate-800'
                        }`}
                      >
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                        <span>{item.category || 'Other'}</span>
                        <span>•</span>
                        <span>
                          {item.quantity} {item.unit}
                        </span>
                        {item.isNeeded && (
                          <>
                            <span>•</span>
                            <span className="text-emerald-600 font-semibold">On Buy List</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Consistent Repeat Toggle Pill */}
                  <div className="shrink-0">
                    {isW ? (
                      <span className="text-[11px] font-bold bg-teal-600 text-white px-2.5 py-1 rounded-full flex items-center gap-1 shadow-2xs">
                        <Repeat className="w-3 h-3 stroke-[2.5]" />
                        <span>Weekly</span>
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold bg-slate-100 text-slate-500 border border-slate-200/80 px-2.5 py-1 rounded-full flex items-center gap-1 group-hover:border-teal-300 group-hover:text-teal-700 group-hover:bg-teal-50/50 transition-colors">
                        <Repeat className="w-3 h-3 opacity-60" />
                        <span>Weekly</span>
                      </span>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Floating Toast Notification (Zero Layout Shift) */}
        {feedbackMsg && (
          <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-40 animate-in fade-in slide-in-from-bottom-2 duration-150 pointer-events-none max-w-[90%]">
            <div className="bg-slate-900/95 text-white text-xs font-semibold px-4 py-2 rounded-full shadow-2xl backdrop-blur-xs flex items-center gap-2 border border-slate-700 whitespace-nowrap">
              <Check className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span>{feedbackMsg}</span>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="p-3 sm:p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 sm:gap-3 shrink-0 min-w-0">
          <div className="hidden sm:block text-xs text-slate-600 font-semibold shrink-0">
            <span className="text-teal-700 font-bold">{weeklyCount}</span> weekly staples
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end min-w-0">
            <button
              type="button"
              onClick={handleSelectWeeklyAndShop}
              disabled={weeklyCount === 0}
              className="flex-1 sm:flex-none justify-center px-2.5 sm:px-3.5 py-2 bg-white hover:bg-emerald-50 disabled:opacity-40 disabled:pointer-events-none text-emerald-700 border border-emerald-300 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95 whitespace-nowrap min-w-0"
              title="Add all weekly staples to your active 'Buy' shopping list"
            >
              <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Add to Buy List ({weeklyCount})</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-4 sm:px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold rounded-xl transition shadow-xs cursor-pointer shrink-0"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
