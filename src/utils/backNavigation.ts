import { useEffect, useRef, useState } from 'react'

export type BackHandlerCallback = () => boolean | void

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
const EXIT_WARNING_DURATION_MS = 2500

let isInitialized = false
let mountRefCount = 0

// Current browser history depth within this app (0 = true root/exit entry)
let currentDepth = 0
// Number of user-gesture-backed (guaranteed non-skippable in Chrome) entries strictly below currentDepth
let guaranteedDepth = 0
// Set true on pointerdown/touchstart/keydown, consumed when a gesture-backed entry is pushed
let hasPendingGesture = false

let nextHandlerId = 1
let nextSeq = 1

let rewindingToZero = false
let rewindSafetyTimer: ReturnType<typeof setTimeout> | null = null

let exitPending = false
let exitTimer: ReturnType<typeof setTimeout> | null = null

const handlers: RegisteredHandler[] = []
const exitListeners = new Set<(visible: boolean) => void>()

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

export function dismissExitWarning(): void {
  if (exitTimer) {
    clearTimeout(exitTimer)
    exitTimer = null
  }
  if (exitPending) {
    exitPending = false
    notifyExitListeners(false)
  }
}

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
  // Always keep 1 guaranteed Home Exit Guard entry + 1 guaranteed entry per open view/modal
  return 1 + handlers.length
}

function pushHistoryEntry(isGuaranteedByUserGesture: boolean): void {
  if (typeof window === 'undefined') return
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

/**
 * Ensures we have enough user-gesture-backed history entries for all open views/modals plus the
 * Home "Press back again to exit" guard. Pushes at most ONE entry per user gesture so Chromium's
 * History Manipulation Intervention never marks entries as skippable.
 */
function syncHistoryForGesture(): void {
  if (!isInitialized || typeof window === 'undefined') return
  if (rewindingToZero || exitPending) return
  if (!hasPendingGesture) return

  const target = getTargetGuaranteedDepth()
  if (guaranteedDepth >= target) return
  if (!hasActiveUserGesture()) return

  pushHistoryEntry(true)
}

function showExitWarning(): void {
  if (exitTimer) {
    clearTimeout(exitTimer)
  }
  exitPending = true
  triggerSubtleHaptic(20)
  notifyExitListeners(true)
  exitTimer = setTimeout(() => {
    exitTimer = null
    exitPending = false
    notifyExitListeners(false)
    // Re-arm a soft guard after the exit window expires so subsequent accidental Back presses
    // are caught again (and promoted to non-skippable on the next tap).
    if (isInitialized && !rewindingToZero && currentDepth === 0) {
      pushHistoryEntry(false)
    }
  }, EXIT_WARNING_DURATION_MS)
}

function handleGestureStart(): void {
  hasPendingGesture = true
  if (exitPending) {
    dismissExitWarning()
  }
}

function handleUserInteractionEnd(): void {
  if (exitPending) {
    dismissExitWarning()
  }
  syncHistoryForGesture()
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
  syncHistoryForGesture()
}

function handlePageShow(event: PageTransitionEvent): void {
  if (event.persisted && isInitialized && currentDepth === 0 && !exitPending) {
    pushHistoryEntry(false)
  }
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

function handlePopState(event: PopStateEvent): void {
  const state = (event.state || null) as GuardHistoryState | null

  // Complete internal rewind back down to depth 0 without re-triggering handlers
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

  // Ignore history entries belonging to external pages
  if (!state || state.__hgApp !== GUARD_APP_KEY || typeof state.__hgDepth !== 'number') {
    return
  }

  const prevDepth = currentDepth
  const newDepth = state.__hgDepth
  currentDepth = newDepth

  // Ignore browser Forward navigation
  if (newDepth >= prevDepth) {
    return
  }

  const stepsBack = prevDepth - newDepth
  guaranteedDepth = Math.max(0, Math.min(newDepth, guaranteedDepth - stepsBack))

  // Safety exit: if user pressed Back a 2nd time while exit toast is active, exit immediately
  if (exitPending) {
    dismissExitWarning()
    window.history.go(-(currentDepth + 1))
    return
  }

  // 1. If any modal, drawer, bottom sheet, or secondary mode is open, close ONLY the topmost one
  const top = pickTopHandler()
  if (top) {
    triggerSubtleHaptic(12)
    const result = top.onBackRef.current()
    // Remove immediately unless the handler explicitly returned `false` (e.g. busy saving)
    if (result !== false) {
      const idx = handlers.indexOf(top)
      if (idx !== -1) {
        handlers.splice(idx, 1)
      }
    }
    return
  }

  // 2. Already on the Home Screen (List view) with no overlays open:
  // Show "Press back again to exit HashGroc" toast and rewind pointer to depth 0 so a 2nd Back exits natively.
  showExitWarning()
  if (currentDepth > 0) {
    rewindingToZero = true
    if (rewindSafetyTimer) clearTimeout(rewindSafetyTimer)
    rewindSafetyTimer = setTimeout(() => {
      rewindingToZero = false
      rewindSafetyTimer = null
    }, 500)
    window.history.go(-currentDepth)
  }
}

function mountBackNavigation(): void {
  if (typeof window === 'undefined') return
  mountRefCount += 1
  if (isInitialized) return

  isInitialized = true
  hasPendingGesture = false
  rewindingToZero = false

  // Reuse existing HashGroc history depth if remounting (StrictMode or page reload)
  // so we never stack orphaned root entries behind depth 0.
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
  window.addEventListener('pageshow', handlePageShow)
  window.addEventListener('pointerdown', handleGestureStart, { capture: true, passive: true })
  window.addEventListener('touchstart', handleGestureStart, { capture: true, passive: true })
  window.addEventListener('pointerup', handleUserInteractionEnd, { capture: true, passive: true })
  window.addEventListener('touchend', handleUserInteractionEnd, { capture: true, passive: true })
  window.addEventListener('click', handleUserInteractionEnd, { passive: true })
  window.addEventListener('keydown', handleKeyDown, { capture: true, passive: true })
}

function unmountBackNavigation(): void {
  if (typeof window === 'undefined') return
  mountRefCount = Math.max(0, mountRefCount - 1)
  if (mountRefCount > 0 || !isInitialized) return

  isInitialized = false
  dismissExitWarning()
  if (rewindSafetyTimer) {
    clearTimeout(rewindSafetyTimer)
    rewindSafetyTimer = null
  }
  window.removeEventListener('popstate', handlePopState)
  window.removeEventListener('pageshow', handlePageShow)
  window.removeEventListener('pointerdown', handleGestureStart, { capture: true })
  window.removeEventListener('touchstart', handleGestureStart, { capture: true })
  window.removeEventListener('pointerup', handleUserInteractionEnd, { capture: true })
  window.removeEventListener('touchend', handleUserInteractionEnd, { capture: true })
  window.removeEventListener('click', handleUserInteractionEnd)
  window.removeEventListener('keydown', handleKeyDown, { capture: true })
}

/**
 * Root hook mounted once in App.tsx.
 * Initializes the browser Back-button guard and returns whether the exit warning toast is visible.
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
 * - 60: Secondary action modals (Receipt Scanner, Zero-Qty confirm, Cancel-confirm)
 * - 65: Barcode Scanner (can open standalone or inside ItemEditorModal)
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

    const entry: RegisteredHandler = {
      id: nextHandlerId++,
      seq: nextSeq++,
      priority,
      onBackRef,
    }
    handlers.push(entry)

    if (hasPendingGesture && hasActiveUserGesture()) {
      syncHistoryForGesture()
    } else if (
      isInitialized &&
      !rewindingToZero &&
      !exitPending &&
      currentDepth < getTargetGuaranteedDepth()
    ) {
      // Fallback for modals opened asynchronously (e.g. after camera barcode scan or gallery return)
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
