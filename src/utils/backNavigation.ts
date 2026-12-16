import { useEffect, useRef, useState } from 'react'

export type BackHandlerCallback = () => boolean | void

interface CloseWatcherLike {
  oncancel: ((event: Event) => void) | null
  onclose: ((event: Event) => void) | null
  close(): void
  destroy(): void
}

type CloseWatcherConstructor = new () => CloseWatcherLike

interface RegisteredHandler {
  id: number
  seq: number
  priority: number
  onBackRef: { current: BackHandlerCallback }
}

interface GuardHistoryState {
  __hgApp?: 'hashgroc'
  __hgDepth?: number
  [key: string]: unknown
}

const GUARD_APP_KEY = 'hashgroc' as const
const EXIT_WARNING_DURATION_MS = 3000
const EXIT_CLICK_GRACE_MS = 350
const EDGE_SWIPE_MARGIN_PX = 44

let isInitialized = false
let mountRefCount = 0
let useCloseWatcherEngine = false

// CloseWatcher engine state (Android Chrome 120+ & Android Installed PWAs):
// Strictly AT MOST ONE CloseWatcher instance exists in the entire app at any moment.
// When `exitPending === true`, `activeWatcher` is guaranteed `null` (0 watchers),
// so the 2nd Back press/swipe ALWAYS passes straight through to Android and exits.
let activeWatcher: CloseWatcherLike | null = null
let rearmWatcherTimer: ReturnType<typeof setTimeout> | null = null

// History API engine state (Desktop browsers, iOS Safari, Firefox, older browsers)
let currentDepth = 0
let guaranteedDepth = 0
let hasPendingGesture = false
let rewindingToZero = false
let rewindSafetyTimer: ReturnType<typeof setTimeout> | null = null

let nextHandlerId = 1
let nextSeq = 1

let exitPending = false
let exitPendingStartedAt = 0
let exitTimer: ReturnType<typeof setTimeout> | null = null

const handlers: RegisteredHandler[] = []
const exitListeners = new Set<(visible: boolean) => void>()

function getCloseWatcherCtor(): CloseWatcherConstructor | null {
  if (typeof window === 'undefined') return null
  const ctor = (window as unknown as { CloseWatcher?: CloseWatcherConstructor }).CloseWatcher
  return typeof ctor === 'function' ? ctor : null
}

/**
 * Use the native W3C CloseWatcher API on Android Chrome / Android Installed PWAs (Chrome 120+),
 * where it integrates directly with Android's hardware Back button & Predictive Back gesture
 * without being skipped by Chrome's History Manipulation Intervention.
 *
 * On desktop browsers, keep the History API engine so clicking the browser Back button works
 * naturally while pressing Escape on the home screen doesn't trigger the exit toast.
 */
function detectUseCloseWatcherEngine(): boolean {
  if (!getCloseWatcherCtor()) return false
  if (typeof window === 'undefined') return false
  const isStandalone =
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
    Boolean(window.matchMedia?.('(display-mode: minimal-ui)').matches) ||
    Boolean(window.matchMedia?.('(display-mode: fullscreen)').matches)
  const isCoarsePointer = Boolean(window.matchMedia?.('(pointer: coarse)').matches)
  const isAndroid = /Android/i.test(navigator.userAgent || '')
  return isStandalone || isCoarsePointer || isAndroid
}

function triggerSubtleHaptic(ms = 15): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(ms)
    } catch {
      // Ignore on unsupported devices
    }
  }
}

function notifyExitListeners(visible: boolean): void {
  exitListeners.forEach((listener) => {
    try {
      listener(visible)
    } catch {
      // Ignore listener errors
    }
  })
}

function pickTopHandler(): RegisteredHandler | null {
  if (handlers.length === 0) return null
  let best = handlers[0]
  for (let i = 1; i < handlers.length; i++) {
    const candidate = handlers[i]
    if (
      candidate.priority > best.priority ||
      (candidate.priority === best.priority && candidate.seq > best.seq)
    ) {
      best = candidate
    }
  }
  return best
}

export function dismissExitWarning(): void {
  if (exitTimer) {
    clearTimeout(exitTimer)
    exitTimer = null
  }
  if (exitPending) {
    exitPending = false
    exitPendingStartedAt = 0
    notifyExitListeners(false)
  }
}

// ============================================================================
// Engine 1: Single-Watcher Native CloseWatcher Engine (Android Chrome & PWAs)
// ============================================================================

function clearRearmTimer(): void {
  if (rearmWatcherTimer) {
    clearTimeout(rearmWatcherTimer)
    rearmWatcherTimer = null
  }
}

function destroyActiveWatcher(): void {
  clearRearmTimer()
  if (activeWatcher) {
    const w = activeWatcher
    activeWatcher = null
    try {
      w.destroy()
    } catch {
      // Ignore already-closed watcher errors
    }
  }
}

function armActiveWatcher(): void {
  if (!isInitialized || !useCloseWatcherEngine) return
  // Critical invariant: NEVER arm a CloseWatcher while the exit confirmation window is open
  if (exitPending || activeWatcher) return

  const Ctor = getCloseWatcherCtor()
  if (!Ctor) return

  try {
    const watcher = new Ctor()
    watcher.onclose = () => {
      if (activeWatcher !== watcher) return
      activeWatcher = null

      // 1. If any modal, drawer, or secondary view (Shop/Prices) is active, close the topmost one
      const top = pickTopHandler()
      if (top) {
        triggerSubtleHaptic(12)
        const result = top.onBackRef.current()
        if (result !== false) {
          const idx = handlers.indexOf(top)
          if (idx !== -1) {
            handlers.splice(idx, 1)
          }
        }
        // Re-arm a single free CloseWatcher after Chromium finishes tearing down this watcher
        clearRearmTimer()
        rearmWatcherTimer = setTimeout(() => {
          rearmWatcherTimer = null
          armActiveWatcher()
        }, 0)
        return
      }

      // 2. User pressed Back on the Home Screen (List view, 0 handlers active):
      // Show "Press back again to exit HashGroc". Because activeWatcher is now null and
      // 0 CloseWatchers exist in the document, the 2nd Back click/swipe within 3s exits immediately!
      showExitWarning()
    }
    activeWatcher = watcher
  } catch {
    // Ignore restricted CloseWatcher environments
  }
}

// ============================================================================
// Engine 2: History API Engine (Desktop, iOS Safari, Firefox, Chrome < 120)
// ============================================================================

function hasActiveUserGesture(): boolean {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & {
    userActivation?: { isActive?: boolean; hasBeenActive?: boolean }
  }
  if (nav.userActivation) {
    return Boolean(nav.userActivation.isActive)
  }
  return hasPendingGesture
}

function getTargetGuaranteedDepth(): number {
  return 1 + handlers.length
}

function pushHistoryEntry(isGuaranteedByUserGesture: boolean): void {
  if (typeof window === 'undefined' || useCloseWatcherEngine) return
  const nextDepth = currentDepth + 1
  const nextState: GuardHistoryState = {
    __hgApp: GUARD_APP_KEY,
    __hgDepth: nextDepth,
  }
  try {
    window.history.pushState(nextState, '', window.location.href)
    currentDepth = nextDepth
    if (isGuaranteedByUserGesture) {
      guaranteedDepth = Math.min(currentDepth, guaranteedDepth + 1)
      hasPendingGesture = false
    }
  } catch {
    // Ignore restricted history API environments
  }
}

function syncHistoryForGesture(): void {
  if (!isInitialized || useCloseWatcherEngine || typeof window === 'undefined') return
  if (rewindingToZero || exitPending) return
  if (!hasPendingGesture) return

  const target = getTargetGuaranteedDepth()
  if (guaranteedDepth >= target) return
  if (!hasActiveUserGesture()) return

  pushHistoryEntry(true)
}

function handlePopState(event: PopStateEvent): void {
  if (useCloseWatcherEngine) return
  const state = (event.state || null) as GuardHistoryState | null

  if (rewindingToZero) {
    rewindingToZero = false
    if (rewindSafetyTimer) {
      clearTimeout(rewindSafetyTimer)
      rewindSafetyTimer = null
    }
    if (state && state.__hgApp === GUARD_APP_KEY && typeof state.__hgDepth === 'number') {
      currentDepth = state.__hgDepth
    } else {
      currentDepth = 0
    }
    guaranteedDepth = Math.min(guaranteedDepth, currentDepth)
    return
  }

  if (!state || state.__hgApp !== GUARD_APP_KEY || typeof state.__hgDepth !== 'number') {
    return
  }

  const prevDepth = currentDepth
  const newDepth = state.__hgDepth
  currentDepth = newDepth

  if (newDepth >= prevDepth) {
    return
  }

  const stepsBack = prevDepth - newDepth
  guaranteedDepth = Math.max(0, Math.min(newDepth, guaranteedDepth - stepsBack))

  if (exitPending) {
    dismissExitWarning()
    window.history.go(-(currentDepth + 1))
    return
  }

  const top = pickTopHandler()
  if (top) {
    triggerSubtleHaptic(12)
    const result = top.onBackRef.current()
    if (result !== false) {
      const idx = handlers.indexOf(top)
      if (idx !== -1) {
        handlers.splice(idx, 1)
      }
    }
    return
  }

  showExitWarning()
  if (currentDepth > 0) {
    rewindingToZero = true
    if (rewindSafetyTimer) clearTimeout(rewindSafetyTimer)
    rewindSafetyTimer = setTimeout(() => {
      rewindingToZero = false
      rewindSafetyTimer = null
    }, 300)
    window.history.go(-currentDepth)
  }
}

// ============================================================================
// Shared Exit Toast & Interaction Lifecycle
// ============================================================================

function showExitWarning(): void {
  if (exitTimer) {
    clearTimeout(exitTimer)
  }
  exitPending = true
  exitPendingStartedAt = Date.now()
  if (useCloseWatcherEngine) {
    destroyActiveWatcher()
  }
  triggerSubtleHaptic(20)
  notifyExitListeners(true)
  exitTimer = setTimeout(() => {
    exitTimer = null
    exitPending = false
    exitPendingStartedAt = 0
    notifyExitListeners(false)

    if (!isInitialized) return
    if (useCloseWatcherEngine) {
      // Re-arm the single root CloseWatcher once the 3s exit window expires
      armActiveWatcher()
    } else if (!rewindingToZero && currentDepth === 0) {
      pushHistoryEntry(false)
    }
  }, EXIT_WARNING_DURATION_MS)
}

function isIntentionalInteractiveClick(e: MouseEvent): boolean {
  if (Date.now() - exitPendingStartedAt < EXIT_CLICK_GRACE_MS) {
    return false
  }
  // Ignore taps/swipes near left or right screen edges (Android edge-swipe Back gesture zone)
  if (
    typeof window !== 'undefined' &&
    (e.clientX <= EDGE_SWIPE_MARGIN_PX || e.clientX >= window.innerWidth - EDGE_SWIPE_MARGIN_PX)
  ) {
    return false
  }
  const target = e.target as HTMLElement | null
  if (!target || typeof target.closest !== 'function') return false
  return Boolean(
    target.closest('button, a, input, select, textarea, label, [role="button"], [role="tab"]')
  )
}

function handleGestureStart(): void {
  // Never dismiss exitPending or re-arm CloseWatcher on touchstart/pointerdown!
  // On Android gesture navigation, swiping from the screen edge fires touchstart/pointerdown
  // right before the Back gesture completes — re-arming here would swallow the 2nd Back press!
  if (exitPending) return
  hasPendingGesture = true
  if (useCloseWatcherEngine && !activeWatcher) {
    armActiveWatcher()
  }
}

function handleUserInteractionEnd(): void {
  if (exitPending) return
  if (useCloseWatcherEngine) {
    if (!activeWatcher) {
      armActiveWatcher()
    }
  } else {
    syncHistoryForGesture()
  }
}

function handleClick(e: MouseEvent): void {
  if (exitPending) {
    // Only cancel the exit window early if the user intentionally taps an interactive UI control
    if (isIntentionalInteractiveClick(e)) {
      dismissExitWarning()
      if (useCloseWatcherEngine) {
        armActiveWatcher()
      } else {
        hasPendingGesture = true
        syncHistoryForGesture()
      }
    }
    return
  }

  if (useCloseWatcherEngine) {
    if (!activeWatcher) {
      armActiveWatcher()
    }
  } else {
    syncHistoryForGesture()
  }
}

function handleKeyDown(e: KeyboardEvent): void {
  if (
    e.key === 'Shift' ||
    e.key === 'Control' ||
    e.key === 'Alt' ||
    e.key === 'Meta' ||
    e.key === 'Escape' ||
    e.key === 'BrowserBack'
  ) {
    return
  }
  hasPendingGesture = true
  if (exitPending) {
    dismissExitWarning()
  }
  if (useCloseWatcherEngine) {
    if (!activeWatcher) {
      armActiveWatcher()
    }
  } else {
    syncHistoryForGesture()
  }
}

function handleVisibilityChange(): void {
  if (typeof document === 'undefined' || !isInitialized) return
  if (document.hidden) {
    // App just went to background (e.g. user exited PWA) — clear any stale exit toast
    dismissExitWarning()
    return
  }
  // App returned to foreground — ensure root guard is cleanly armed
  if (useCloseWatcherEngine) {
    if (!activeWatcher && !exitPending) {
      armActiveWatcher()
    }
  } else if (!rewindingToZero && !exitPending && currentDepth === 0) {
    pushHistoryEntry(false)
  }
}

function handlePageShow(event: PageTransitionEvent): void {
  if (!event.persisted || !isInitialized || exitPending) return
  if (useCloseWatcherEngine) {
    if (!activeWatcher) {
      armActiveWatcher()
    }
  } else if (currentDepth === 0) {
    pushHistoryEntry(false)
  }
}

function mountBackNavigation(): void {
  if (typeof window === 'undefined') return
  mountRefCount += 1
  if (isInitialized) return

  isInitialized = true
  useCloseWatcherEngine = detectUseCloseWatcherEngine()
  hasPendingGesture = false
  rewindingToZero = false

  if (useCloseWatcherEngine) {
    // Native Android Chrome / PWA engine: strictly 1 active CloseWatcher at a time
    armActiveWatcher()
  } else {
    // History API fallback engine: reuse existing depth across StrictMode / reloads
    try {
      const existingState =
        window.history.state && typeof window.history.state === 'object'
          ? (window.history.state as GuardHistoryState)
          : null

      if (
        existingState &&
        existingState.__hgApp === GUARD_APP_KEY &&
        typeof existingState.__hgDepth === 'number'
      ) {
        currentDepth = existingState.__hgDepth
        guaranteedDepth = 0
        if (currentDepth === 0) {
          pushHistoryEntry(false)
        }
      } else {
        currentDepth = 0
        guaranteedDepth = 0
        window.history.replaceState(
          { ...(existingState || {}), __hgApp: GUARD_APP_KEY, __hgDepth: 0 },
          '',
          window.location.href
        )
        pushHistoryEntry(false)
      }
    } catch {
      // Ignore restricted history contexts
    }
    window.addEventListener('popstate', handlePopState)
  }

  window.addEventListener('pageshow', handlePageShow)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('pointerdown', handleGestureStart, { capture: true, passive: true })
  window.addEventListener('touchstart', handleGestureStart, { capture: true, passive: true })
  window.addEventListener('pointerup', handleUserInteractionEnd, { capture: true, passive: true })
  window.addEventListener('touchend', handleUserInteractionEnd, { capture: true, passive: true })
  window.addEventListener('click', handleClick, { passive: true })
  window.addEventListener('keydown', handleKeyDown, { capture: true, passive: true })
}

function unmountBackNavigation(): void {
  if (typeof window === 'undefined') return
  mountRefCount = Math.max(0, mountRefCount - 1)
  if (mountRefCount > 0 || !isInitialized) return

  isInitialized = false
  dismissExitWarning()
  destroyActiveWatcher()

  if (rewindSafetyTimer) {
    clearTimeout(rewindSafetyTimer)
    rewindSafetyTimer = null
  }
  window.removeEventListener('popstate', handlePopState)
  window.removeEventListener('pageshow', handlePageShow)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  window.removeEventListener('pointerdown', handleGestureStart, { capture: true })
  window.removeEventListener('touchstart', handleGestureStart, { capture: true })
  window.removeEventListener('pointerup', handleUserInteractionEnd, { capture: true })
  window.removeEventListener('touchend', handleUserInteractionEnd, { capture: true })
  window.removeEventListener('click', handleClick)
  window.removeEventListener('keydown', handleKeyDown, { capture: true })
}

/**
 * Root hook mounted once in App.tsx.
 * Initializes the Back-button guard and returns whether the exit warning toast is visible.
 */
export function useBackNavigationRoot(): boolean {
  const [showExitToast, setShowExitToast] = useState(false)

  useEffect(() => {
    mountBackNavigation()
    exitListeners.add(setShowExitToast)
    return () => {
      exitListeners.delete(setShowExitToast)
      unmountBackNavigation()
    }
  }, [])

  return showExitToast
}

/**
 * Registers a modal, drawer, bottom sheet, or app mode so pressing the hardware/browser Back button
 * closes this layer cleanly instead of exiting the app.
 *
 * Recommended priority scale:
 * - 10: Top-level app modes (Shop / Prices -> back to List)
 * - 30: In-view sub-modes (e.g. Shelf Reorder mode)
 * - 50: Standard modals, drawers, and bottom sheets
 * - 55: Category Manager modal
 * - 60: Secondary action modals (Receipt Scanner, Zero-Qty confirm, Cancel-confirm)
 * - 65: Barcode Scanner & inner overlays
 * - 70: Nested sub-modals (KeypadCalculatorModal, Aisle Picker)
 * - 80: Global ConfirmDialogModal (z-[80])
 */
export function useBackHandler(
  isActive: boolean,
  onBack: BackHandlerCallback,
  priority: number = 50
): void {
  const onBackRef = useRef<BackHandlerCallback>(onBack)

  useEffect(() => {
    onBackRef.current = onBack
  }, [onBack])

  useEffect(() => {
    if (!isActive) return

    // Opening a modal or switching to a secondary view means the user is continuing to use the app
    if (exitPending) {
      dismissExitWarning()
    }

    const entry: RegisteredHandler = {
      id: nextHandlerId++,
      seq: nextSeq++,
      priority,
      onBackRef,
    }
    handlers.push(entry)

    if (useCloseWatcherEngine) {
      armActiveWatcher()
    } else if (hasPendingGesture && hasActiveUserGesture()) {
      syncHistoryForGesture()
    } else if (
      isInitialized &&
      !rewindingToZero &&
      !exitPending &&
      currentDepth < getTargetGuaranteedDepth()
    ) {
      pushHistoryEntry(false)
    }

    return () => {
      const idx = handlers.indexOf(entry)
      if (idx !== -1) {
        handlers.splice(idx, 1)
      }
    }
  }, [isActive, priority])
}
