import React, { useMemo, useState, useRef, useEffect } from 'react'
import {
  X,
  GripVertical,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  ArrowDownAZ,
  Check,
  Search,
  Layers,
} from 'lucide-react'
import { useShopping } from '../context/ShoppingContext'
import { useBodyScrollLock } from '../utils/scrollLock'
import { useBackHandler } from '../utils/backNavigation'
import { sortCategoryNames, isCategoryHidden } from '../utils/categories'

interface CategoryManagerModalProps {
  isOpen: boolean
  onClose: () => void
}

function reorderList<T>(list: T[], fromIdx: number, toIdx: number): T[] {
  const result = Array.from(list)
  const [moved] = result.splice(fromIdx, 1)
  result.splice(toIdx, 0, moved)
  return result
}

export const CategoryManagerModal: React.FC<CategoryManagerModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    items,
    categories,
    categoryOrder,
    hiddenCategories,
    setCategoryOrder,
    resetCategoryOrder,
    toggleCategoryHidden,
    setHiddenCategories,
  } = useShopping()

  useBodyScrollLock(isOpen)
  useBackHandler(isOpen, onClose, 55)

  const [draggedIdx, setDraggedIdx] = useState<number | null>(null)
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null)
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null)
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current)
    }
  }, [])

  const showFeedback = (msg: string) => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current)
    setFeedbackMsg(msg)
    feedbackTimerRef.current = setTimeout(() => {
      setFeedbackMsg(null)
    }, 2200)
  }

  const triggerHaptic = (ms: number = 15) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(ms)
      } catch {
        // ignore
      }
    }
  }

  // Build sorted list of all categories present in catalog or defaults
  const orderedCategories = useMemo(() => {
    const allCats = new Set<string>(categories)
    items.forEach((item) => {
      allCats.add(item.category || 'Other')
    })
    return sortCategoryNames(Array.from(allCats), categoryOrder)
  }, [categories, items, categoryOrder])

  // Precompute per-category item counts
  const categoryStats = useMemo(() => {
    const map: Record<string, { total: number; needed: number; weekly: number }> = {}
    items.forEach((item) => {
      const cat = item.category || 'Other'
      if (!map[cat]) {
        map[cat] = { total: 0, needed: 0, weekly: 0 }
      }
      map[cat].total += 1
      if (item.isNeeded) map[cat].needed += 1
      if (item.isWeekly) map[cat].weekly += 1
    })
    return map
  }, [items])

  const hiddenCount = useMemo(() => {
    return orderedCategories.filter((cat) => isCategoryHidden(cat, hiddenCategories)).length
  }, [orderedCategories, hiddenCategories])

  const visibleCount = orderedCategories.length - hiddenCount

  const handleMove = async (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= orderedCategories.length ||
      toIdx >= orderedCategories.length
    ) {
      return
    }
    triggerHaptic(15)
    const nextOrder = reorderList(orderedCategories, fromIdx, toIdx)
    await setCategoryOrder(nextOrder)
  }

  const handleSortAlphabetical = async () => {
    triggerHaptic(20)
    await resetCategoryOrder()
    showFeedback('Categories sorted A–Z')
  }

  const handleShowAll = async () => {
    if (hiddenCount === 0) return
    triggerHaptic(20)
    await setHiddenCategories([])
    showFeedback('All categories are now visible')
  }

  const handleToggleHidden = async (cat: string) => {
    triggerHaptic(15)
    const currentlyHidden = isCategoryHidden(cat, hiddenCategories)
    await toggleCategoryHidden(cat)
    showFeedback(
      currentlyHidden
        ? `"${cat}" is now visible in List`
        : `"${cat}" hidden from List (still searchable)`
    )
  }

  // HTML5 Drag Handlers
  const handleDragStart = (e: React.DragEvent, idx: number) => {
    setDraggedIdx(idx)
    e.dataTransfer.effectAllowed = 'move'
    try {
      e.dataTransfer.setData('text/plain', String(idx))
    } catch {
      // ignore
    }
  }

  const handleDragOver = (e: React.DragEvent, idx: number) => {
    e.preventDefault()
    if (dragOverIdx !== idx) {
      setDragOverIdx(idx)
    }
  }

  const handleDrop = async (idx: number) => {
    if (draggedIdx !== null && draggedIdx !== idx) {
      await handleMove(draggedIdx, idx)
    }
    setDraggedIdx(null)
    setDragOverIdx(null)
  }

  // Touch Drag Handlers (for mobile & Fold cover screen)
  const handleTouchStart = (idx: number) => {
    setDraggedIdx(idx)
    setDragOverIdx(idx)
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (draggedIdx === null) return
    const touch = e.touches[0]
    if (!touch) return
    const targetEl = document.elementFromPoint(touch.clientX, touch.clientY)
    const rowEl = targetEl?.closest('[data-category-index]')
    if (rowEl) {
      const targetIdx = Number(rowEl.getAttribute('data-category-index'))
      if (!Number.isNaN(targetIdx) && targetIdx !== dragOverIdx) {
        setDragOverIdx(targetIdx)
      }
    }
  }

  const handleTouchEnd = async () => {
    if (draggedIdx !== null && dragOverIdx !== null && draggedIdx !== dragOverIdx) {
      await handleMove(draggedIdx, dragOverIdx)
    }
    setDraggedIdx(null)
    setDragOverIdx(null)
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
        role="dialog"
        aria-modal="true"
        aria-labelledby="category-manager-title"
        className="relative bg-white rounded-3xl w-full max-w-xl h-[calc(100dvh-1.5rem)] sm:h-[85dvh] max-h-[760px] my-auto shadow-2xl flex flex-col overflow-hidden border border-slate-200 overscroll-contain shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-3.5 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Layers className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="category-manager-title"
                  className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight"
                >
                  Organize Categories
                </h2>
                <span className="text-[11px] sm:text-xs bg-emerald-600 text-white px-2 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0">
                  {visibleCount} / {orderedCategories.length} shown
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                Reorder your List view or hide occasional categories
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-200/60 transition cursor-pointer shrink-0"
            title="Close"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Actions Toolbar */}
        <div className="px-3 py-2.5 sm:px-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleSortAlphabetical}
              disabled={categoryOrder.length === 0}
              className="px-2.5 sm:px-3 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-45 disabled:pointer-events-none text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95"
              title="Reset category order to alphabetical (A–Z)"
            >
              <ArrowDownAZ className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Sort A–Z</span>
            </button>

            <button
              type="button"
              onClick={handleShowAll}
              disabled={hiddenCount === 0}
              className="px-2.5 sm:px-3 py-1.5 bg-white hover:bg-emerald-50 disabled:opacity-45 disabled:pointer-events-none text-emerald-700 border border-emerald-200 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95"
              title="Make all hidden categories visible again"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>Show All{hiddenCount > 0 ? ` (${hiddenCount})` : ''}</span>
            </button>
          </div>

          <span className="text-[11px] font-semibold text-slate-400 hidden min-[420px]:inline">
            Drag handle or use ↑↓
          </span>
        </div>

        {/* Ordered Categories List */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-2.5 sm:p-4 space-y-1.5">
          {orderedCategories.map((cat, idx) => {
            const hidden = isCategoryHidden(cat, hiddenCategories)
            const stats = categoryStats[cat] || { total: 0, needed: 0, weekly: 0 }
            const isDragging = draggedIdx === idx
            const isDragOver = dragOverIdx === idx && draggedIdx !== null && draggedIdx !== idx

            return (
              <div
                key={cat}
                data-category-index={idx}
                draggable
                onDragStart={(e) => handleDragStart(e, idx)}
                onDragOver={(e) => handleDragOver(e, idx)}
                onDrop={() => handleDrop(idx)}
                onDragEnd={() => {
                  setDraggedIdx(null)
                  setDragOverIdx(null)
                }}
                className={`p-2 sm:p-2.5 rounded-2xl border transition flex items-center justify-between gap-1.5 sm:gap-2.5 select-none min-w-0 ${
                  isDragging
                    ? 'opacity-45 bg-emerald-50 border-2 border-dashed border-emerald-400'
                    : isDragOver
                      ? 'bg-emerald-50/70 border-t-2 border-emerald-500 border-x-slate-200 border-b-slate-200'
                      : hidden
                        ? 'bg-slate-50/90 border-slate-200/80'
                        : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
                }`}
              >
                {/* Left: Drag Handle + Rank + Name & Stats */}
                <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
                  <div
                    onTouchStart={() => handleTouchStart(idx)}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                    className="cursor-grab active:cursor-grabbing p-1 text-slate-400 hover:text-emerald-600 transition shrink-0 touch-none"
                    title="Drag to reorder category"
                    aria-label={`Drag to reorder ${cat}`}
                  >
                    <GripVertical className="w-4 h-4" />
                  </div>

                  <div
                    className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0 text-[11px] sm:text-xs font-black border ${
                      hidden
                        ? 'bg-slate-100 text-slate-400 border-slate-200'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200/80'
                    }`}
                  >
                    {idx + 1}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`text-xs sm:text-sm truncate ${
                          hidden
                            ? 'font-semibold text-slate-400 line-through'
                            : 'font-bold text-slate-900'
                        }`}
                      >
                        {cat}
                      </span>
                      {hidden && (
                        <span className="hidden min-[380px]:inline-block text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-200/80 text-slate-600 shrink-0">
                          Hidden
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-slate-400 flex items-center gap-1 truncate mt-0.5">
                      <span>
                        {stats.total} {stats.total === 1 ? 'item' : 'items'}
                      </span>
                      {stats.needed > 0 && (
                        <>
                          <span>•</span>
                          <span className="text-emerald-600 font-semibold">
                            {stats.needed} to buy
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Up/Down Reorder + Show/Hide Toggle */}
                <div className="shrink-0 flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, idx - 1)}
                    className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-slate-100 hover:bg-emerald-100 text-slate-600 hover:text-emerald-800 disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition active:scale-90 cursor-pointer"
                    title={`Move ${cat} up`}
                    aria-label={`Move ${cat} up`}
                  >
                    <ChevronUp className="w-4 h-4 stroke-[2.5]" />
                  </button>

                  <button
                    type="button"
                    disabled={idx === orderedCategories.length - 1}
                    onClick={() => handleMove(idx, idx + 1)}
                    className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-slate-100 hover:bg-emerald-100 text-slate-600 hover:text-emerald-800 disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition active:scale-90 cursor-pointer"
                    title={`Move ${cat} down`}
                    aria-label={`Move ${cat} down`}
                  >
                    <ChevronDown className="w-4 h-4 stroke-[2.5]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleHidden(cat)}
                    className={`h-7 sm:h-8 px-2 sm:px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition active:scale-95 cursor-pointer shrink-0 ${
                      hidden
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-500 border-slate-200'
                        : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                    }`}
                    title={
                      hidden
                        ? `Show "${cat}" in List view`
                        : `Hide "${cat}" from List view (items still appear in search)`
                    }
                    aria-label={hidden ? `Show ${cat}` : `Hide ${cat}`}
                  >
                    {hidden ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5 shrink-0" />
                        <span className="hidden min-[410px]:inline">Hidden</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        <span className="hidden min-[410px]:inline">Shown</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        {/* Search-Visibility Assurance Callout */}
        <div className="px-3.5 py-2 bg-teal-50/80 border-t border-teal-200/70 flex items-center gap-2 text-[11px] text-teal-900 shrink-0">
          <Search className="w-3.5 h-3.5 text-teal-600 shrink-0" />
          <span>
            Items in hidden categories <strong>still appear when searching</strong> so you never add duplicates.
          </span>
        </div>

        {/* Floating Feedback Toast */}
        {feedbackMsg && (
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-40 animate-in fade-in slide-in-from-bottom-2 duration-150 pointer-events-none max-w-[90%]">
            <div className="bg-slate-900/95 text-white text-xs font-semibold px-3.5 py-2 rounded-full shadow-2xl backdrop-blur-xs flex items-center gap-2 border border-slate-700 whitespace-nowrap">
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">{feedbackMsg}</span>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="p-3 sm:p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="text-xs text-slate-600 font-semibold truncate">
            {hiddenCount > 0 ? (
              <span>
                <strong className="text-emerald-700">{visibleCount}</strong> shown •{' '}
                <strong className="text-slate-700">{hiddenCount}</strong> hidden
              </span>
            ) : (
              <span>All {orderedCategories.length} categories shown</span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold rounded-xl transition shadow-xs cursor-pointer shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
