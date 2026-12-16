import React, { useState } from 'react'
import { LogOut } from 'lucide-react'
import { AuthProvider } from './firebase/AuthContext'
import { ShoppingProvider, useShopping } from './context/ShoppingContext'
import { Navbar } from './components/Navbar'
import { AddModeView } from './components/AddModeView'
import { ShoppingModeView } from './components/ShoppingModeView'
import { AnalysisModeView } from './components/AnalysisModeView'
import { MenuDrawer } from './components/MenuDrawer'
import { ItemEditorModal } from './components/ItemEditorModal'
import { ShopManagerModal } from './components/ShopManagerModal'
import { HouseholdModal } from './components/HouseholdModal'
import { FirebaseConfigModal } from './components/FirebaseConfigModal'
import { BackupModal } from './components/BackupModal'
import { UpgradeModal } from './components/UpgradeModal'
import { ReceiptScannerModal } from './components/ReceiptScannerModal'
import { ConfirmDialogProvider } from './components/ConfirmDialogModal'
import { ErrorBoundary } from './components/ErrorBoundary'
import { useBackNavigationRoot, useBackHandler } from './utils/backNavigation'
import type { ShoppingItem } from './types'

const AppContent: React.FC = () => {
  const {
    mode,
    setMode,
    loading,
    isUpgradeModalOpen,
    closeUpgradeModal,
    upgradeTrigger,
    activateProTrial,
  } = useShopping()

  const showExitToast = useBackNavigationRoot()

  // Pressing Back from Shop or Prices mode returns to List mode instead of exiting the app
  useBackHandler(mode !== 'add', () => setMode('add'), 10)

  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<ShoppingItem | null>(null)
  const [editingShopId, setEditingShopId] = useState<string | undefined>(undefined)
  const [editingFocusField, setEditingFocusField] = useState<'price' | 'name' | undefined>(undefined)
  const [editingFocusOptionId, setEditingFocusOptionId] = useState<string | undefined>(undefined)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isStoreManagerOpen, setIsStoreManagerOpen] = useState(false)
  const [isHouseholdModalOpen, setIsHouseholdModalOpen] = useState(false)
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false)
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false)
  const [isReceiptScannerOpen, setIsReceiptScannerOpen] = useState(false)

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-semibold text-slate-600">Loading your grocery list...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans overflow-x-clip w-full">
      <Navbar onOpenMenu={() => setIsMenuOpen(true)} />

      <main>
        {mode === 'add' && (
          <AddModeView
            onOpenCreateModal={() => setIsCreateModalOpen(true)}
            onEditItem={(item) => setEditingItem(item)}
            onOpenStoreManager={() => setIsStoreManagerOpen(true)}
          />
        )}

        {mode === 'shopping' && (
          <ShoppingModeView
            onEditItem={(item, shopId, focusField, focusOptionId) => {
              setEditingItem(item)
              setEditingShopId(shopId)
              setEditingFocusField(focusField || (shopId ? 'price' : undefined))
              setEditingFocusOptionId(focusOptionId)
            }}
            onOpenStoreModal={() => setIsStoreManagerOpen(true)}
          />
        )}

        {mode === 'analysis' && (
          <AnalysisModeView
            onEditItem={(item, shopId, focusField) => {
              setEditingItem(item)
              setEditingShopId(shopId)
              setEditingFocusField(focusField || (shopId ? 'price' : undefined))
            }}
          />
        )}
      </main>

      {/* Slide-out Menu Drawer for all secondary options */}
      <MenuDrawer
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        onOpenStoreManager={() => setIsStoreManagerOpen(true)}
        onOpenHousehold={() => setIsHouseholdModalOpen(true)}
        onOpenConfig={() => setIsConfigModalOpen(true)}
        onOpenBackupModal={() => setIsBackupModalOpen(true)}
        onOpenReceiptScanner={() => setIsReceiptScannerOpen(true)}
      />

      {/* Item Create / Edit Modal */}
      {(isCreateModalOpen || editingItem) && (
        <ItemEditorModal
          item={editingItem}
          initialShopId={editingShopId}
          initialFocusField={editingFocusField}
          initialFocusOptionId={editingFocusOptionId}
          onClose={() => {
            setIsCreateModalOpen(false)
            setEditingItem(null)
            setEditingShopId(undefined)
            setEditingFocusField(undefined)
            setEditingFocusOptionId(undefined)
          }}
        />
      )}

      {/* Store Manager Modal */}
      {isStoreManagerOpen && (
        <ShopManagerModal onClose={() => setIsStoreManagerOpen(false)} />
      )}

      {/* Household / Family Share Modal */}
      {isHouseholdModalOpen && (
        <HouseholdModal onClose={() => setIsHouseholdModalOpen(false)} />
      )}

      {/* Cloud Config Modal */}
      {isConfigModalOpen && (
        <FirebaseConfigModal onClose={() => setIsConfigModalOpen(false)} />
      )}

      {/* Backup & Restore Modal */}
      {isBackupModalOpen && (
        <BackupModal onClose={() => setIsBackupModalOpen(false)} />
      )}

      {/* Groc Plus Upgrade Modal */}
      <UpgradeModal
        isOpen={isUpgradeModalOpen}
        onClose={closeUpgradeModal}
        trigger={upgradeTrigger}
        onSelectPlan={activateProTrial}
      />

      {/* AI Receipt Scanner Modal */}
      {isReceiptScannerOpen && (
        <ReceiptScannerModal
          isOpen={isReceiptScannerOpen}
          onClose={() => setIsReceiptScannerOpen(false)}
        />
      )}

      {/* Accidental Back-Exit Prevention Toast */}
      {showExitToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[90] pointer-events-none animate-in fade-in slide-in-from-bottom-3 duration-150 max-w-[92vw]"
        >
          <div className="bg-slate-900/95 text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-full shadow-2xl border border-slate-700/80 backdrop-blur-sm flex items-center gap-2 whitespace-nowrap">
            <LogOut className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Press back again to exit HashGroc</span>
          </div>
        </div>
      )}
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ShoppingProvider>
          <ConfirmDialogProvider>
            <AppContent />
          </ConfirmDialogProvider>
        </ShoppingProvider>
      </AuthProvider>
    </ErrorBoundary>
  )
}
