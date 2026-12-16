import React, { useState, useMemo } from 'react'
import {
  BarChart3,
  Search,
  Scale,
  MapPin,
  Trophy,
  Share2,
  Check,
  Edit2,
  Wallet,
  Layers,
  FileSpreadsheet,
  X,
} from 'lucide-react'
import { useShopping } from '../context/ShoppingContext'
import { SpendingHistoryView } from './SpendingHistoryView'
import { useConfirmDialog } from './ConfirmDialogModal'
import type { ShoppingItem } from '../types'
import {
  compareShopPrices,
  formatPrice,
  formatUnitPrice,
  getOptimalStorePackage,
  isCheapestAtStore,
} from '../utils/pricing'
import { matchesWordPrefix } from '../utils/search'

interface AnalysisModeViewProps {
  onEditItem: (item: ShoppingItem, shopId?: string, focusField?: 'price' | 'name') => void
}

export const AnalysisModeView: React.FC<AnalysisModeViewProps> = ({ onEditItem }) => {
  const { items, shops, categories, receipts, exportToCSV, updateItemShopDetail } = useShopping()
  const { showAlert } = useConfirmDialog()

  const [analysisTab, setAnalysisTab] = useState<'matrix' | 'spending'>('spending')
  const [activeTab, setActiveTab] = useState<'needed' | 'catalog'>('needed')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [copiedShare, setCopiedShare] = useState(false)
  const [downloadedCsv, setDownloadedCsv] = useState(false)

  const handleExportCSV = () => {
    try {
      const csvContent = exportToCSV()
      const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const dateStr = new Date().toISOString().slice(0, 10)
      const a = document.createElement('a')
      a.href = url
      a.download = `hashgroc-catalog-matrix-${dateStr}.csv`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      setDownloadedCsv(true)
      setTimeout(() => setDownloadedCsv(false), 2500)
    } catch (err: any) {
      showAlert({
        title: 'CSV Export Failed',
        message: err.message || 'Unknown error while exporting CSV spreadsheet.',
        variant: 'danger',
      })
    }
  }

  // Filtered items for matrix
  const matrixItems = useMemo(() => {
    return items.filter((item) => {
      if (activeTab === 'needed' && !item.isNeeded) return false

      if (searchQuery.trim()) {
        if (!matchesWordPrefix(item.name, searchQuery)) {
          return false
        }
      }

      if (selectedCategory !== 'all' && item.category !== selectedCategory) {
        return false
      }

      return true
    })
  }, [items, activeTab, searchQuery, selectedCategory])

  // Total Basket Calculations
  const basketStats = useMemo(() => {
    // Single store totals for the filtered items
    const storeTotals: Record<string, { total: number; itemCount: number }> = {}
    shops.forEach((s) => {
      storeTotals[s.id] = { total: 0, itemCount: 0 }
    })

    let optimalTotal = 0
    let optimalCount = 0

    matrixItems.forEach((item) => {
      const comp = compareShopPrices(item, '', shops)

      // Add to optimal basket
      if (comp.cheapestFulfillmentCost !== null && comp.cheapestFulfillmentCost > 0) {
        optimalTotal += comp.cheapestFulfillmentCost
        optimalCount++
      } else if (comp.cheapestPrice !== null && comp.cheapestPrice > 0) {
        optimalTotal += comp.cheapestPrice * (item.quantity || 1)
        optimalCount++
      }

      // Add to each individual store basket based on selected/optimal package fulfillment
      shops.forEach((shop) => {
        const detail = item.shops[shop.id]
        if (detail && detail.available) {
          const optResult = getOptimalStorePackage(item, shop.id)
          const activeOpt = optResult.selectedOption || optResult.bestOption
          if (activeOpt.price > 0) {
            storeTotals[shop.id].total += activeOpt.fulfillmentCost
            storeTotals[shop.id].itemCount++
          }
        }
      })
    })

    return { storeTotals, optimalTotal, optimalCount }
  }, [matrixItems, shops])

  // Quick WhatsApp / Text Summary Share (Requirement 9)
  const handleShareSummary = () => {
    let text = `🛒 *Family Grocery Price Matrix & Plan*\n`
    text += `Items: ${matrixItems.length}\n`
    text += `Optimal Multi-Store Total: ${formatPrice(basketStats.optimalTotal)}\n\n`

    shops.forEach((s) => {
      const cheapestAtThisStore = matrixItems.filter((i) => isCheapestAtStore(i, s.id, shops))
      if (cheapestAtThisStore.length > 0) {
        text += `*${s.name} (${cheapestAtThisStore.length} best deals):*\n`
        cheapestAtThisStore.forEach((i) => {
          const optResult = getOptimalStorePackage(i, s.id)
          const activeOpt = optResult.selectedOption || optResult.bestOption
          const p = activeOpt.price > 0 ? activeOpt.price : (i.shops[s.id]?.price || 0)
          const sizeLabel = activeOpt.label || `${activeOpt.packageSize} ${activeOpt.packageUnit || i.unit}`
          text += ` • ${i.name} (${sizeLabel}) - ${formatPrice(p)}\n`
        })
        text += `\n`
      }
    })

    navigator.clipboard.writeText(text)
    setCopiedShare(true)
    setTimeout(() => setCopiedShare(false), 2000)
  }

  return (
    <div className="pb-28 pt-3 max-w-7xl mx-auto px-2.5 sm:px-6">
      {/* View Switcher: Price Matrix vs Spending & History */}
      <div className="flex bg-slate-200/80 p-1 rounded-2xl mb-4 w-fit overflow-x-auto max-w-full">
        <button
          onClick={() => setAnalysisTab('matrix')}
          className={`px-2.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
            analysisTab === 'matrix'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-600 shrink-0" />
          <span>Price Matrix</span>
        </button>

        <button
          onClick={() => setAnalysisTab('spending')}
          className={`px-2.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
            analysisTab === 'spending'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span>Spending & History</span>
          <span
            className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
              analysisTab === 'spending'
                ? 'bg-white/25 text-white'
                : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {receipts.length}
          </span>
        </button>
      </div>

      {analysisTab === 'spending' ? (
        <SpendingHistoryView />
      ) : (
        <>
          {/* 1. Header Toolbar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="p-2 rounded-xl bg-indigo-100 text-indigo-700">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Store Price Matrix
              </h1>
              <p className="text-xs text-slate-500">
                Compare prices side-by-side across all stores with normalized sizes
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportCSV}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-2xs cursor-pointer"
            title="Download CSV spreadsheet for Excel or Google Sheets"
          >
            {downloadedCsv ? (
              <>
                <Check className="w-4 h-4 text-emerald-600" />
                <span>CSV Exported!</span>
              </>
            ) : (
              <>
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Export CSV</span>
              </>
            )}
          </button>

          <button
            onClick={handleShareSummary}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-sm cursor-pointer"
          >
            {copiedShare ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span>Summary Copied!</span>
              </>
            ) : (
              <>
                <Share2 className="w-4 h-4" />
                <span>Copy Summary</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 2. Basket Cost Breakdown Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-5">
        {/* Optimal Smart Split Basket */}
        <div className="col-span-2 sm:col-span-1 p-3.5 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-md flex flex-col justify-between">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-200 flex items-center gap-1">
              <Trophy className="w-3.5 h-3.5 text-yellow-300" />
              <span>Optimal Split Trip</span>
            </div>
            <div className="text-2xl font-black mt-1">
              {formatPrice(basketStats.optimalTotal)}
            </div>
          </div>
          <div className="text-[11px] text-emerald-100 mt-2">
            Cheapest store per item ({basketStats.optimalCount} items)
          </div>
        </div>

        {/* Each Individual Store Basket */}
        {shops.map((shop) => {
          const data = basketStats.storeTotals[shop.id] || { total: 0, itemCount: 0 }
          const diffFromOptimal = data.total > 0 ? data.total - basketStats.optimalTotal : 0

          return (
            <div
              key={shop.id}
              className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="text-xs font-bold text-slate-800 truncate flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                  <span className="truncate">{shop.name}</span>
                </div>
                <div className="text-xl font-extrabold text-slate-900 mt-1">
                  {formatPrice(data.total)}
                </div>
              </div>

              <div className="text-[11px] text-slate-500 mt-2">
                <span>{data.itemCount} of {matrixItems.length} carried</span>
                {diffFromOptimal > 0.05 && (
                  <div className="text-amber-700 font-semibold text-[10px] mt-0.5">
                    +${diffFromOptimal.toFixed(2)} vs optimal
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* 3. Filters: Tab (Buy List vs All Items), Categories & Search */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 mb-4">
        {/* Tab switch */}
        <div className="flex bg-slate-200/80 p-1 rounded-xl shrink-0 gap-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('needed')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'needed'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Buy List</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                activeTab === 'needed'
                  ? 'bg-white/25 text-white'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {items.filter((i) => i.isNeeded).length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'catalog'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>All Items</span>
            <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded-full font-bold">
              {items.length}
            </span>
          </button>
        </div>

        {/* Category & Search */}
        <div className="flex gap-2 min-w-0">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filter by category"
            className="px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer min-w-0 max-w-[46%] sm:max-w-none truncate"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="relative flex-1 min-w-0 sm:w-56">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search items..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 p-0.5 rounded hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4. The Price Comparison Grid / Matrix (Requirement 8) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                <th className="py-3 px-4 font-bold text-slate-900 sticky left-0 bg-slate-50 z-10 min-w-[200px] border-r border-slate-100">
                  Product / Item
                </th>
                {shops.map((shop) => (
                  <th key={shop.id} className="py-3 px-4 font-bold text-slate-900 min-w-[150px]">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 shrink-0" />
                      <span>{shop.name}</span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {matrixItems.length === 0 ? (
                <tr>
                  <td colSpan={shops.length + 1} className="py-12 text-center text-slate-400">
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-slate-500">
                        No items match the selected filter.
                      </p>
                      {(searchQuery.trim() || selectedCategory !== 'all' || activeTab === 'needed') && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('')
                            setSelectedCategory('all')
                            setActiveTab('catalog')
                          }}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-2xs"
                        >
                          Show All Catalog Items
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                matrixItems.map((item) => {
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/50 transition">
                      {/* Sticky Left Column: Product Info */}
                      <td className="py-3 px-4 sticky left-0 bg-white hover:bg-slate-50/50 z-10 border-r border-slate-100">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 text-xs sm:text-sm">
                              {item.name}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                              <span className="font-semibold">
                                {item.quantity} {item.unit}
                              </span>
                              <span>•</span>
                              <span>{item.category}</span>
                            </div>
                          </div>
                          <button
                            onClick={() => onEditItem(item)}
                            className="p-1 text-slate-400 hover:text-emerald-700 rounded transition shrink-0"
                            title="Edit Item"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>

                      {/* Store Price Cells */}
                      {shops.map((shop) => {
                        const detail = item.shops[shop.id]
                        const isCarried = detail?.available ?? true
                        const optResult = getOptimalStorePackage(item, shop.id)
                        const bestOpt = optResult.bestOption
                        const activeOpt = optResult.selectedOption || bestOpt
                        const allOpts = optResult.allOptions
                        const hasMultiple = optResult.hasMultipleOptions
                        const price = activeOpt.price > 0 ? activeOpt.price : (detail?.price ?? null)
                        const unitPrice = activeOpt.unitPrice ?? detail?.unitPrice ?? null
                        const packageSize = activeOpt.packageSize || detail?.packageSize
                        const packageUnit = activeOpt.packageUnit || detail?.packageUnit
                        const packs = activeOpt.packsNeeded
                        const fulfillmentCost = price !== null ? price * packs : null
                        const isCheapest =
                          isCarried &&
                          price !== null &&
                          price > 0 &&
                          isCheapestAtStore(item, shop.id, shops)

                        return (
                          <td
                            key={shop.id}
                            className={`py-3 px-4 align-top transition-colors ${
                              !isCarried
                                ? 'bg-slate-50/60 opacity-50'
                                : isCheapest
                                ? 'bg-emerald-50/70 border-x border-emerald-200'
                                : ''
                            }`}
                          >
                            {/* In-Cell Store Identifier */}
                            <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 mb-1.5">
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  !isCarried ? 'bg-rose-400' : 'bg-emerald-600'
                                }`}
                              />
                              <span
                                className={`truncate ${
                                  isCheapest ? 'text-emerald-900 font-extrabold' : 'text-slate-600'
                                }`}
                              >
                                {shop.name}
                              </span>
                            </div>

                            {isCarried ? (
                              price !== null && price > 0 ? (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      className={`text-sm font-black font-mono ${
                                        isCheapest ? 'text-emerald-800' : 'text-slate-800'
                                      }`}
                                    >
                                      {formatPrice(fulfillmentCost)}
                                    </span>

                                    {/* Cheapest Price Highlight Badge */}
                                    {isCheapest && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-black bg-emerald-600 text-white shadow-2xs">
                                        <Trophy className="w-2.5 h-2.5" />
                                        <span>Best</span>
                                      </span>
                                    )}

                                    {hasMultiple && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-indigo-100 text-indigo-800">
                                        <Layers className="w-2.5 h-2.5" />
                                        <span>{allOpts.length} options</span>
                                      </span>
                                    )}
                                  </div>

                                  {/* Pack breakdown if packs > 1 or package size differs */}
                                  {packageSize ? (
                                    <div className="text-[10px] text-slate-600 font-medium">
                                      {packs > 1 ? `${packs} × ${formatPrice(price)} ` : ''}({packageSize} {packageUnit || item.unit}){activeOpt.label ? ` • ${activeOpt.label}` : ''}
                                    </div>
                                  ) : packs > 1 ? (
                                    <div className="text-[10px] text-slate-500 font-medium">
                                      ({packs} × {formatPrice(price)})
                                    </div>
                                  ) : null}

                                  {/* Normalized Unit Price if present */}
                                  {unitPrice && (
                                    <div className="text-[10px] text-indigo-700 font-mono font-medium flex items-center gap-0.5">
                                      <Scale className="w-2.5 h-2.5" />
                                      <span>{formatUnitPrice(unitPrice, packageUnit)}</span>
                                    </div>
                                  )}

                                  {/* All tracked sizes breakdown if multiple sizes exist (Clickable to switch active option!) */}
                                  {hasMultiple && (
                                    <div className="mt-1.5 pt-1.5 border-t border-slate-100 space-y-0.5">
                                      <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                                        Tap option to select:
                                      </div>
                                      <div className="flex flex-col gap-0.5">
                                        {allOpts.map((opt, i) => {
                                          const isOptSelected = opt.id === activeOpt.id
                                          return (
                                            <button
                                              key={opt.id || i}
                                              type="button"
                                              onClick={() =>
                                                updateItemShopDetail(item.id, shop.id, {
                                                  selectedOptionId: opt.id,
                                                })
                                              }
                                              className={`w-full text-left text-[9px] px-1.5 py-1 rounded flex items-center justify-between gap-1 transition cursor-pointer ${
                                                isOptSelected
                                                  ? 'bg-indigo-50 text-indigo-950 font-bold border border-indigo-300 shadow-2xs'
                                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border border-transparent'
                                              }`}
                                              title={`Tap to use ${opt.label ? `${opt.label}: ` : ''}${opt.packageSize} ${opt.packageUnit} @ ${formatPrice(opt.price)}`}
                                            >
                                              <span className="truncate flex items-center gap-1">
                                                {isOptSelected && <Check className="w-2.5 h-2.5 text-indigo-600 shrink-0 stroke-[3]" />}
                                                <span className="truncate">
                                                  {opt.label || `${opt.packageSize} ${opt.packageUnit}`}
                                                </span>
                                              </span>
                                              <span className="font-mono shrink-0">
                                                {formatPrice(opt.price)}
                                                {opt.unitPrice ? ` (${formatUnitPrice(opt.unitPrice, opt.packageUnit)})` : ''}
                                              </span>
                                            </button>
                                          )
                                        })}
                                      </div>
                                    </div>
                                  )}

                                  {/* Location / Aisle */}
                                  {detail.location && (
                                    <div className="text-[10px] text-slate-500 truncate flex items-center gap-1 mt-1">
                                      <MapPin className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                                      <span className="truncate">{detail.location}</span>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onEditItem(item, shop.id, 'price')}
                                  className="text-emerald-700 hover:text-emerald-800 font-semibold text-[11px] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 px-2 py-1 rounded-lg transition cursor-pointer"
                                >
                                  + Add price
                                </button>
                              )
                            ) : (
                              <div className="text-slate-400 text-[11px] line-through">
                                Not carried
                              </div>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </div>
  )
}
