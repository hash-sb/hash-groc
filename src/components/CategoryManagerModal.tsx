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
  Pencil,
  Trash2,
  Plus,
  AlertTriangle,
} from 'lucide-react'
import { useShopping } from '../context/ShoppingContext'
import { useConfirmDialog } from './ConfirmDialogModal'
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
    addCategory,
    renameCategory,
    deleteCategory,
    setCategoryOrder,
    resetCategoryOrder,
    toggleCategoryHidden,
    setHiddenCategories,
  } = useShopping()
  const { confirm } = useConfirmDialog()

  useBodyScrollLock(isOpen)

  const [draggedIdx, setDraggedIdx] = useState<number | null>(null)
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null)
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null)
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Add new category inline form
  const [isAddingNew, setIsAddingNew] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const newInputRef = useRef<HTMLInputElement | null>(null)

  // Inline rename state
  const [renamingCategory, setRenamingCategory] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const renameInputRef = useRef<HTMLInputElement | null>(null)

  // Delete confirmation overlay (for non-empty categories requiring reassignment)
  const [deletingCategory, setDeletingCategory] = useState<string | null>(null)
  const [deleteMoveTarget, setDeleteMoveTarget] = useState<string>('')

  // Layered back handling: cancel inner overlay/rename before closing modal
  useBackHandler(Boolean(isOpen && deletingCategory), () => setDeletingCategory(null), 65)
  useBackHandler(Boolean(isOpen && renamingCategory), () => setRenamingCategory(null), 60)
  useBackHandler(isOpen, onClose, 55)

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (renamingCategory) {
      setTimeout(() => {
        renameInputRef.current?.focus()
        renameInputRef.current?.select()
      }, 20)
    }
  }, [renamingCategory])

  useEffect(() => {
    if (isAddingNew) {
      setTimeout(() => {
        newInputRef.current?.focus()
      }, 20)
    }
  }, [isAddingNew])

  // Reset transient editing states when modal closes
  useEffect(() => {
    if (!isOpen) {
      setRenamingCategory(null)
      setRenameValue('')
      setDeletingCategory(null)
      setIsAddingNew(false)
      setNewCategoryName('')
    }
  }, [isOpen])

  const showFeedback = (msg: string) => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current)
    setFeedbackMsg(msg)
    feedbackTimerRef.current = setTimeout(() => {
      setFeedbackMsg(null)
    }, 2400)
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

  // Build sorted list of all categories present in catalog or household config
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

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newCategoryName.trim()
    if (!trimmed) return
    const alreadyExists = orderedCategories.some(
      (c) => c.trim().toLowerCase() === trimmed.toLowerCase()
    )
    if (alreadyExists) {
      showFeedback(`"${trimmed}" already exists`)
      return
    }
    triggerHaptic(20)
    await addCategory(trimmed)
    setNewCategoryName('')
    setIsAddingNew(false)
    showFeedback(`Added category "${trimmed}"`)
  }

  const startRename = (cat: string) => {
    triggerHaptic(15)
    setIsAddingNew(false)
    setRenamingCategory(cat)
    setRenameValue(cat)
  }

  const cancelRename = () => {
    setRenamingCategory(null)
    setRenameValue('')
  }

  const mergeTargetForRename = useMemo(() => {
    if (!renamingCategory) return null
    const trimmed = renameValue.trim()
    if (!trimmed) return null
    const oldLower = renamingCategory.trim().toLowerCase()
    const newLower = trimmed.toLowerCase()
    if (oldLower === newLower) return null
    return (
      orderedCategories.find((c) => c.trim().toLowerCase() === newLower) || null
    )
  }, [renamingCategory, renameValue, orderedCategories])

  const submitRename = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!renamingCategory) return
    const trimmed = renameValue.trim()
    if (!trimmed) return

    const oldName = renamingCategory
    if (trimmed === oldName) {
      cancelRename()
      return
    }

    const isMerge = Boolean(mergeTargetForRename)
    const finalTarget = mergeTargetForRename || trimmed
    triggerHaptic(20)
    await renameCategory(oldName, trimmed)
    cancelRename()
    showFeedback(
      isMerge
        ? `Merged "${oldName}" into "${finalTarget}"`
        : `Renamed "${oldName}" to "${finalTarget}"`
    )
  }

  const handleRequestDelete = async (cat: string) => {
    if (orderedCategories.length <= 1) return
    triggerHaptic(20)
    setRenamingCategory(null)

    const stats = categoryStats[cat] || { total: 0, needed: 0, weekly: 0 }
    const otherCats = orderedCategories.filter(
      (c) => c.trim().toLowerCase() !== cat.trim().toLowerCase()
    )
    const defaultTarget =
      otherCats.find((c) => c.trim().toLowerCase() === 'other') || otherCats[0]

    if (stats.total === 0) {
      const ok = await confirm({
        title: `Delete "${cat}"?`,
        message: 'This category is empty and will be removed from your category list.',
        confirmLabel: 'Delete Category',
        variant: 'danger',
      })
      if (ok) {
        await deleteCategory(cat, defaultTarget)
        showFeedback(`Deleted category "${cat}"`)
      }
      return
    }

    // Non-empty category: show reassignment picker so no items are lost
    setDeletingCategory(cat)
    setDeleteMoveTarget(defaultTarget)
  }

  const confirmDeleteWithMove = async () => {
    if (!deletingCategory) return
    const catToDelete = deletingCategory
    const target = deleteMoveTarget
    const count = categoryStats[catToDelete]?.total || 0
    triggerHaptic(25)
    await deleteCategory(catToDelete, target)
    setDeletingCategory(null)
    showFeedback(
      `Deleted "${catToDelete}" • Moved ${count} ${count === 1 ? 'item' : 'items'} to "${target}"`
    )
  }

  // HTML5 Drag Handlers
  const handleDragStart = (e: React.DragEvent, idx: number) => {
    if (renamingCategory) {
      e.preventDefault()
      return
    }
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
    if (renamingCategory) return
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

  const deletingCategoryCount = deletingCategory
    ? categoryStats[deletingCategory]?.total || 0
    : 0
  const remainingCategoriesForDelete = deletingCategory
    ? orderedCategories.filter(
        (c) => c.trim().toLowerCase() !== deletingCategory.trim().toLowerCase()
      )
    : []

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
                Reorder, rename, hide, or delete categories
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
        <div className="px-3 py-2.5 sm:px-4 bg-slate-50 border-b border-slate-200 space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setRenamingCategory(null)
                  setIsAddingNew((v) => !v)
                }}
                className={`px-2.5 sm:px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1 shadow-2xs cursor-pointer active:scale-95 border ${
                  isAddingNew
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white hover:bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
                title="Add a new category"
              >
                <Plus className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
                <span>New</span>
              </button>

              <button
                type="button"
                onClick={handleSortAlphabetical}
                disabled={categoryOrder.length === 0}
                className="px-2.5 sm:px-3 py-1.5 bg-white hover:bg-slate-100 disabled:opacity-45 disabled:pointer-events-none text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition flex items-center gap-1 shadow-2xs cursor-pointer active:scale-95"
                title="Reset category order to alphabetical (A–Z)"
              >
                <ArrowDownAZ className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Sort A–Z</span>
              </button>

              <button
                type="button"
                onClick={handleShowAll}
                disabled={hiddenCount === 0}
                className="px-2.5 sm:px-3 py-1.5 bg-white hover:bg-emerald-50 disabled:opacity-45 disabled:pointer-events-none text-emerald-700 border border-emerald-200 text-xs font-bold rounded-xl transition flex items-center gap-1 shadow-2xs cursor-pointer active:scale-95"
                title="Make all hidden categories visible again"
              >
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>Show All{hiddenCount > 0 ? ` (${hiddenCount})` : ''}</span>
              </button>
            </div>

            <span className="text-[11px] font-semibold text-slate-400 hidden sm:inline">
              Drag or use ↑↓
            </span>
          </div>

          {/* Inline Add New Category Form */}
          {isAddingNew && (
            <form
              onSubmit={handleCreateCategory}
              className="flex items-center gap-1.5 pt-1 animate-in fade-in duration-150 min-w-0"
            >
              <input
                ref={newInputRef}
                type="text"
                placeholder="New category name (e.g. Spices, Baby)..."
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setIsAddingNew(false)
                    setNewCategoryName('')
                  }
                }}
                className="flex-1 min-w-0 px-3 py-1.5 bg-white border border-emerald-300 rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                disabled={!newCategoryName.trim()}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold rounded-xl transition cursor-pointer shrink-0"
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAddingNew(false)
                  setNewCategoryName('')
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-xl transition cursor-pointer shrink-0"
                title="Cancel"
                aria-label="Cancel new category"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>

        {/* Ordered Categories List */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-2.5 sm:p-4 space-y-2">
          {orderedCategories.map((cat, idx) => {
            const hidden = isCategoryHidden(cat, hiddenCategories)
            const stats = categoryStats[cat] || { total: 0, needed: 0, weekly: 0 }
            const isDragging = draggedIdx === idx
            const isDragOver = dragOverIdx === idx && draggedIdx !== null && draggedIdx !== idx
            const isRenaming = renamingCategory === cat
            const canDelete = orderedCategories.length > 1

            return (
              <div
                key={cat}
                data-category-index={idx}
                draggable={!isRenaming}
                onDragStart={(e) => handleDragStart(e, idx)}
                onDragOver={(e) => handleDragOver(e, idx)}
                onDrop={() => handleDrop(idx)}
                onDragEnd={() => {
                  setDraggedIdx(null)
                  setDragOverIdx(null)
                }}
                className={`p-2.5 rounded-2xl border transition select-none min-w-0 ${
                  isRenaming
                    ? 'bg-emerald-50/70 border-emerald-400 shadow-xs'
                    : isDragging
                      ? 'opacity-45 bg-emerald-50 border-2 border-dashed border-emerald-400'
                      : isDragOver
                        ? 'bg-emerald-50/70 border-t-2 border-emerald-500 border-x-slate-200 border-b-slate-200'
                        : hidden
                          ? 'bg-slate-50/90 border-slate-200/80'
                          : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
                }`}
              >
                {isRenaming ? (
                  /* Inline Rename Mode */
                  <form onSubmit={submitRename} className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <input
                        ref={renameInputRef}
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.stopPropagation()
                            cancelRename()
                          }
                        }}
                        aria-label={`Rename ${cat}`}
                        className="flex-1 min-w-0 px-2.5 py-1.5 bg-white border border-emerald-400 rounded-xl text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <button
                        type="submit"
                        disabled={!renameValue.trim()}
                        className="w-8 h-8 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white flex items-center justify-center transition cursor-pointer shrink-0 shadow-2xs"
                        title="Save category name"
                        aria-label="Save category name"
                      >
                        <Check className="w-4 h-4 stroke-[2.5]" />
                      </button>
                      <button
                        type="button"
                        onClick={cancelRename}
                        className="w-8 h-8 rounded-xl bg-white hover:bg-slate-100 text-slate-500 border border-slate-200 flex items-center justify-center transition cursor-pointer shrink-0"
                        title="Cancel rename"
                        aria-label="Cancel rename"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    {mergeTargetForRename && (
                      <div className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>
                          "{mergeTargetForRename}" exists — saving will merge {stats.total}{' '}
                          {stats.total === 1 ? 'item' : 'items'} into it.
                        </span>
                      </div>
                    )}
                  </form>
                ) : (
                  /* Normal Display Row: Responsive 2-line card on <sm (zero truncation on Fold), 1-line on >=sm */
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 min-w-0">
                    {/* Top / Left: Drag Handle + Rank + Full Category Name (+ Mobile Show/Hide Eye) */}
                    <div className="flex items-center justify-between gap-2 min-w-0 sm:flex-1">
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
                              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-200/80 text-slate-600 shrink-0">
                                Hidden
                              </span>
                            )}
                          </div>
                          {/* Desktop stats subtext */}
                          <div className="hidden sm:flex text-[11px] text-slate-400 items-center gap-1 truncate mt-0.5">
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

                      {/* Mobile Eye Toggle on Row 1 */}
                      <button
                        type="button"
                        onClick={() => handleToggleHidden(cat)}
                        className={`sm:hidden h-7 px-2 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition active:scale-95 cursor-pointer shrink-0 ${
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
                          <EyeOff className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </button>
                    </div>

                    {/* Bottom (Mobile) / Right (Desktop): Item Count + Action Controls */}
                    <div className="flex items-center justify-between sm:justify-end gap-1.5 pt-1.5 sm:pt-0 border-t border-slate-100 sm:border-t-0 shrink-0">
                      {/* Mobile stats subtext */}
                      <div className="sm:hidden text-[11px] text-slate-400 flex items-center gap-1 truncate min-w-0 pl-1">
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

                      <div className="flex items-center gap-1 shrink-0">
                        {/* Rename Button */}
                        <button
                          type="button"
                          onClick={() => startRename(cat)}
                          className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-slate-100 hover:bg-teal-100 text-slate-600 hover:text-teal-800 flex items-center justify-center transition active:scale-90 cursor-pointer"
                          title={`Rename "${cat}"`}
                          aria-label={`Rename ${cat}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        {/* Delete Button */}
                        <button
                          type="button"
                          disabled={!canDelete}
                          onClick={() => handleRequestDelete(cat)}
                          className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-slate-100 hover:bg-rose-100 text-slate-500 hover:text-rose-700 disabled:opacity-25 disabled:pointer-events-none flex items-center justify-center transition active:scale-90 cursor-pointer"
                          title={
                            canDelete
                              ? `Delete "${cat}"`
                              : 'At least one category is required'
                          }
                          aria-label={`Delete ${cat}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>

                        <div className="w-px h-4 bg-slate-200 mx-0.5" />

                        {/* Move Up */}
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

                        {/* Move Down */}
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

                        {/* Desktop Eye Toggle */}
                        <button
                          type="button"
                          onClick={() => handleToggleHidden(cat)}
                          className={`hidden sm:flex h-8 px-2.5 rounded-xl border text-[11px] font-bold items-center gap-1 transition active:scale-95 cursor-pointer shrink-0 ${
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
                              <span>Hidden</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5 shrink-0" />
                              <span>Shown</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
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
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-40 animate-in fade-in slide-in-from-bottom-2 duration-150 pointer-events-none max-w-[92%]">
            <div className="bg-slate-900/95 text-white text-xs font-semibold px-3.5 py-2 rounded-full shadow-2xl backdrop-blur-xs flex items-center gap-2 border border-slate-700">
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

        {/* Safe Delete Overlay (for non-empty categories — move items before deleting) */}
        {deletingCategory && (
          <div
            className="absolute inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
            onClick={() => setDeletingCategory(null)}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-category-title"
              className="bg-white rounded-3xl w-full max-w-sm shadow-2xl border border-slate-200 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 sm:p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                    <Trash2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      id="delete-category-title"
                      className="text-base font-extrabold text-slate-900 leading-tight"
                    >
                      Delete "{deletingCategory}"?
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      This category has{' '}
                      <strong className="text-slate-900">
                        {deletingCategoryCount}{' '}
                        {deletingCategoryCount === 1 ? 'item' : 'items'}
                      </strong>
                      . Your items and prices will be kept safe — choose where to move them:
                    </p>
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="delete-category-move-select"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-500"
                  >
                    Move items to
                  </label>
                  <select
                    id="delete-category-move-select"
                    value={deleteMoveTarget}
                    onChange={(e) => setDeleteMoveTarget(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                  >
                    {remainingCategoriesForDelete.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeletingCategory(null)}
                  className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteWithMove}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition shadow-xs cursor-pointer"
                >
                  Move & Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
