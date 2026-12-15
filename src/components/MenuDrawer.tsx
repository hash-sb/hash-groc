import React, { useState, useEffect } from 'react'
import {
  X,
  ShoppingCart,
  BarChart3,
  Store,
  Users,
  Cloud,
  LogIn,
  ChevronRight,
  RotateCcw,
  BookmarkCheck,
  Check,
  Download,
  HardDrive,
  Sparkles,
  Receipt,
  MessageSquarePlus,
  ShieldCheck,
} from 'lucide-react'
import { useShopping } from '../context/ShoppingContext'
import { useAuth } from '../firebase/AuthContext'
import { useConfirmDialog } from './ConfirmDialogModal'
import { useBodyScrollLock } from '../utils/scrollLock'
import { useBackHandler } from '../utils/backNavigation'

interface MenuDrawerProps {
  isOpen: boolean
  onClose: () => void
  onOpenStoreManager: () => void
  onOpenHousehold: () => void
  onOpenConfig: () => void
  onOpenBackupModal: () => void
  onOpenReceiptScanner?: () => void
}

export const MenuDrawer: React.FC<MenuDrawerProps> = ({
  isOpen,
  onClose,
  onOpenStoreManager,
  onOpenHousehold,
  onOpenConfig,
  onOpenBackupModal,
  onOpenReceiptScanner,
}) => {
  const {
    items,
    setMode,
    household,
    hasCustomDefault,
    customDefaultSavedAt,
    saveCurrentAsDefault,
    restoreDefaultList,
    resetToSampleData,
    isPro,
    openUpgradeModal,
  } = useShopping()
  const { user, signInWithGoogle, signOut, isConfigured } = useAuth()
  const { confirm, showAlert } = useConfirmDialog()
  const [savedFeedback, setSavedFeedback] = useState(false)
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null)
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)
    )
  })

  useBodyScrollLock(isOpen)
  useBackHandler(isOpen, onClose, 50)

  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e)
    }

    const handleAppInstalled = () => {
      setIsInstalled(true)
      setDeferredPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstall)
    window.addEventListener('appinstalled', handleAppInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  const handleInstallApp = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt()
      const choice = await deferredPrompt.userChoice
      if (choice && choice.outcome === 'accepted') {
        setIsInstalled(true)
      }
      setDeferredPrompt(null)
    } else {
      await showAlert({
        title: 'Install HashGroc App',
        message:
          '• On iPhone / iPad (Safari): Tap the Share button (square with arrow), then select "Add to Home Screen".\n\n• On Android / Chrome: Tap the browser menu (⋮), then select "Install app" or "Add to Home screen".',
        buttonLabel: 'Got It',
        variant: 'emerald',
      })
    }
  }

  const neededCount = items.filter((i) => i.isNeeded).length
  const inCartCount = items.filter((i) => i.isNeeded && i.inCart).length

  const handleSaveDefault = async () => {
    await saveCurrentAsDefault()
    setSavedFeedback(true)
    setTimeout(() => setSavedFeedback(false), 2500)
  }

  const handleRestoreDefault = async () => {
    const confirmMsg = hasCustomDefault
      ? `Restore your saved default template (${items.length} items will be replaced with your saved default)?`
      : 'Restore default grocery list? Current list items will be replaced.'
    const ok = await confirm({
      title: hasCustomDefault ? 'Restore Saved Default?' : 'Restore Default List?',
      message: confirmMsg,
      confirmLabel: 'Restore List',
      variant: 'warning',
    })
    if (ok) {
      await restoreDefaultList()
      onClose()
    }
  }

  const handleResetFactory = async () => {
    const ok = await confirm({
      title: 'Reset to Standard Catalog?',
      message: 'Reset your catalog back to the comprehensive standard catalog and default stores?',
      confirmLabel: 'Reset Catalog',
      variant: 'danger',
    })
    if (ok) {
      await resetToSampleData()
      onClose()
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[60] flex justify-end overflow-hidden overscroll-contain animate-in fade-in duration-200">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity overscroll-contain"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <div className="relative w-full max-w-sm bg-white h-full max-h-[100dvh] shadow-2xl flex flex-col z-10 overflow-hidden overscroll-contain">
        {/* Drawer Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">App Menu</h2>
              <p className="text-xs text-slate-500">Settings, stores & analysis</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-200/60 transition cursor-pointer"
            title="Close Menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">
          {/* User & Household Card */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                Shared Family Space
              </span>
              <span className="font-mono text-xs font-black text-emerald-700">
                #{household.inviteCode}
              </span>
            </div>
            <div className="font-extrabold text-slate-900 text-sm">{household.name}</div>

            {user ? (
              <div className="flex items-center justify-between mt-2 pt-2 border-t border-emerald-200/60 text-xs">
                <span className="text-slate-600 truncate">{user.displayName || user.email}</span>
                <button
                  onClick={() => signOut()}
                  className="text-rose-600 font-bold hover:underline shrink-0 ml-2"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  signInWithGoogle()
                  onClose()
                }}
                className="mt-2 w-full py-1.5 bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Google Sign In</span>
              </button>
            )}
          </div>

          {/* Groc Plus Subscription Status Card */}
          <div
            onClick={() => {
              openUpgradeModal('general')
              onClose()
            }}
            className={`p-3.5 rounded-2xl border transition cursor-pointer select-none ${
              isPro
                ? 'bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border-emerald-300 hover:border-emerald-400'
                : 'bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-emerald-500/10 border-amber-300 hover:border-amber-400 hover:shadow-xs'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-7 h-7 rounded-xl flex items-center justify-center text-white shrink-0 shadow-2xs ${
                    isPro ? 'bg-emerald-600' : 'bg-amber-500'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-black text-slate-900 flex items-center gap-1.5 flex-wrap">
                    <span>Groc Plus</span>
                    {isPro ? (
                      <span className="px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[9px] font-black uppercase tracking-wider">
                        Active
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[9px] font-black uppercase tracking-wider">
                        14-Day Free Trial
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {isPro
                      ? 'Unlimited stores & household sync active'
                      : 'Unlock unlimited stores & multi-device sync'}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
            </div>
          </div>

          {/* Menu Sections */}
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 py-1">
              Features & Tools
            </div>

            {/* Shop Mode */}
            <button
              onClick={() => {
                setMode('shopping')
                onClose()
              }}
              className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-emerald-50/70 transition text-left group border border-emerald-100 bg-emerald-50/30"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-emerald-600 text-white shadow-xs">
                  <ShoppingCart className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <span>Shop</span>
                    {neededCount > 0 && (
                      <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded-full">
                        {inCartCount}/{neededCount} in cart
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">
                    In-store runner with aisle grouping & check-off
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-emerald-600 group-hover:translate-x-0.5 transition" />
            </button>

            {/* 1. Price Analysis Matrix */}
            <button
              onClick={() => {
                setMode('analysis')
                onClose()
              }}
              className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 transition text-left group border border-transparent hover:border-slate-200"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-700">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">Price Matrix & Analysis</div>
                  <div className="text-xs text-slate-500">
                    Compare store prices & normalized sizes
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700" />
            </button>

            {/* AI Receipt Scanner */}
            {onOpenReceiptScanner && (
              <button
                onClick={() => {
                  const scansUsed = Number(localStorage.getItem('hash_groc_receipt_scans_used') || '0')
                  if (!isPro && scansUsed >= 1) {
                    onClose()
                    openUpgradeModal('receipt')
                    return
                  }
                  onOpenReceiptScanner()
                  onClose()
                }}
                className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 transition text-left group border border-transparent hover:border-slate-200"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-amber-50 text-amber-700">
                    <Receipt className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <span>AI Receipt Scanner</span>
                      <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 text-[9px] font-black uppercase tracking-wider">
                        ✨ OCR
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      Snap paper receipts to auto-update prices
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700" />
              </button>
            )}

            {/* 2. Manage Stores */}
            <button
              onClick={() => {
                onOpenStoreManager()
                onClose()
              }}
              className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 transition text-left group border border-transparent hover:border-slate-200"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-700">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">Manage Stores</div>
                  <div className="text-xs text-slate-500">
                    Add custom stores & default aisle orders
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700" />
            </button>

            {/* 3. Household & Sync Sharing */}
            <button
              onClick={() => {
                onOpenHousehold()
                onClose()
              }}
              className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 transition text-left group border border-transparent hover:border-slate-200"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">Family & Household Sync</div>
                  <div className="text-xs text-slate-500">Share invite code with family</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700" />
            </button>

            {/* 4. Cloud / Firebase Settings */}
            <button
              onClick={() => {
                onOpenConfig()
                onClose()
              }}
              className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 transition text-left group border border-transparent hover:border-slate-200"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-purple-50 text-purple-700">
                  <Cloud className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">Cloud & Database Setup</div>
                  <div className="text-xs text-slate-500">
                    {isConfigured ? 'Connected to Firebase' : 'Running in local mode'}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700" />
            </button>

            {/* 5. Backup & Export Data */}
            <button
              onClick={() => {
                onOpenBackupModal()
                onClose()
              }}
              className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 transition text-left group border border-transparent hover:border-slate-200"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-amber-50 text-amber-700">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">Backup & Export Data</div>
                  <div className="text-xs text-slate-500">
                    JSON snapshot, CSV spreadsheet, restore
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700" />
            </button>

            {/* 6. Install Offline App (PWA) */}
            {!isInstalled && (
              <button
                onClick={handleInstallApp}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-emerald-50/80 hover:bg-emerald-100/70 border border-emerald-200 transition text-left group"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-emerald-600 text-white shadow-2xs">
                    <Download className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-emerald-950 flex items-center gap-1.5">
                      <span>Install App</span>
                      <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.2 bg-emerald-200 text-emerald-900 rounded-full">
                        Offline Ready
                      </span>
                    </div>
                    <div className="text-xs text-emerald-700">
                      Works without cellular reception in stores
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-emerald-600" />
              </button>
            )}
          </div>

          {/* List Templates & Defaults Section */}
          <div className="pt-3 border-t border-slate-200">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 py-1 mb-2">
              Default List & Templates
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
              {/* Status / Saved Info */}
              <div className="flex items-center justify-between text-xs text-slate-600 px-0.5">
                <span className="font-medium">Current items:</span>
                <span className="font-bold text-slate-900 bg-white border border-slate-200 px-2 py-0.5 rounded-lg shadow-2xs">
                  {items.length} items
                </span>
              </div>

              {hasCustomDefault && customDefaultSavedAt && (
                <div className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 font-medium">
                  <BookmarkCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="truncate">
                    Saved default active ({new Date(customDefaultSavedAt).toLocaleDateString()})
                  </span>
                </div>
              )}

              {/* 1. Save Current as Default Button */}
              <button
                type="button"
                onClick={handleSaveDefault}
                className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-2xs"
              >
                {savedFeedback ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-200" />
                    <span>Saved Current List as Default!</span>
                  </>
                ) : (
                  <>
                    <BookmarkCheck className="w-4 h-4" />
                    <span>Save Current List as Default</span>
                  </>
                )}
              </button>

              {/* 2. Restore Default List Button */}
              <button
                type="button"
                onClick={handleRestoreDefault}
                className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 transition flex items-center justify-center gap-1.5 shadow-2xs"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                <span>{hasCustomDefault ? 'Restore My Saved Default' : 'Restore Default List'}</span>
              </button>

              {/* 3. Revert to Factory Sample Data */}
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={handleResetFactory}
                  className="text-[11px] font-medium text-slate-400 hover:text-slate-600 hover:underline transition"
                >
                  Reset to comprehensive sample catalog
                </button>
              </div>
            </div>
          </div>

          {/* Support, Feedback & Privacy Section */}
          <div className="pt-3 border-t border-slate-200 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 py-1">
              Support & Trust
            </div>

            <button
              type="button"
              onClick={async () => {
                const subject = encodeURIComponent('HashGroc App Feedback / Issue Report')
                const body = encodeURIComponent(
                  `Hi HashGroc Team,\n\nHere is my feedback or issue report:\n\n- What I was doing:\n- What happened / suggestion:\n\n(App Context: ${items.length} items, ${isConfigured ? 'Cloud Sync' : 'Local Mode'})`
                )
                window.location.href = `mailto:feedback@hashgroc.app?subject=${subject}&body=${body}`
                await showAlert({
                  title: 'Thank You for Your Feedback!',
                  message:
                    'Your email client has been opened with a pre-filled feedback template.\n\nYour suggestions directly shape the next updates to HashGroc!',
                  buttonLabel: 'Done',
                  variant: 'emerald',
                })
              }}
              className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 transition text-left group border border-transparent hover:border-slate-200 cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-teal-50 text-teal-700">
                  <MessageSquarePlus className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Send Feedback / Report Issue</div>
                  <div className="text-[11px] text-slate-500">
                    Share ideas or report a bug directly
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700" />
            </button>

            <button
              type="button"
              onClick={async () => {
                await showAlert({
                  title: 'Privacy & Data Security Promise',
                  message:
                    '• Offline-First Ownership: Your grocery catalog, store prices, and receipts are stored locally on your device first so the app works even with zero cell signal inside stores.\n\n• Private Household Sync: When signed in, your list syncs strictly within your private household invite code.\n\n• Full Portability: You own your data 100% and can export or restore it anytime as JSON or CSV.',
                  buttonLabel: 'Got It',
                  variant: 'emerald',
                })
              }}
              className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 transition text-left group border border-transparent hover:border-slate-200 cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Privacy & Data Security</div>
                  <div className="text-[11px] text-slate-500">
                    How your grocery data is protected
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700" />
            </button>
          </div>
        </div>

        {/* Drawer Footer */}
        <div className="p-3 sm:p-4 border-t border-slate-200 bg-slate-50 text-center shrink-0">
          <button
            onClick={onClose}
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer shadow-xs"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
