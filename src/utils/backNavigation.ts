import { useEffect, useRef, useState } from 'react'

export type BackHandlerCallback = () => boolean | void

interface RegisteredHandler {
  id: number
  seq: number
  priority: number
  onBackRef: { current: BackHandlerCallback }
}

interface GuardHistoryState {
  __hgId?: string
  __hgDepth?: number
  [key: string]: unknown
}

const EXIT_WARNING_DURATION_MS = 2500

let isInitialized = false
let mountRefCount = 0
let sessionId = ''
let currentDepth = 0
let nextHandlerId = 1
let nextSeq = 1

let gestureToken = 0
let lastPushedGestureToken = -1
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
  }, EXIT_WARNING_DURATION_MS)
}

function hasUserActivation(): boolean {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & {
    userActivation?: { isActive?: boolean; hasBeenActive?: boolean }
  }
  if (nav.userActivation) {
    return Boolean(nav.userActivation.isActive)
  }
  return gestureToken > 0
}

function getDesiredDepth(): number {
  // Always keep 1 base guard layer on Home so accidental Back shows "Press back again to exit",
  // plus 1 layer for each active navigation mode / open modal in the LIFO stack.
  return 1 + handlers.length
}

/**
 * Pushes at most ONE history entry per genuine user gesture when currentDepth < desiredDepth.
 * Strictly tying pushState to active user gestures ensures Chrome's History Manipulation
 * Intervention never flags entries as "skippable".
 */
function syncHistoryOnUserGesture(): void {
  if (!isInitialized || typeof window === 'undefined') return
  if (rewindingToZero || exitPending) return

  const desiredDepth = getDesiredDepth()
  if (currentDepth >= desiredDepth) return
  if (gestureToken === 0 || lastPushedGestureToken === gestureToken) return
  if (!hasUserActivation()) return

  const nextDepth = currentDepth + 1
  const nextState: GuardHistoryState = {
    __hgId: sessionId,
    __hgDepth: nextDepth,
  }
  try {
    window.history.pushState(nextState, '', window.location.href)
    currentDepth = nextDepth
    lastPushedGestureToken = gestureToken
  } catch {
    // Ignore restricted history API environments
  }
}

function handlePointerDown(): void {
  gestureToken += 1
  if (exitPending) {
    dismissExitWarning()
  }
}

function handleUserInteractionEnd(): void {
  if (gestureToken === 0) {
    gestureToken += 1
  }
  if (exitPending) {
    dismissExitWarning()
  }
  syncHistoryOnUserGesture()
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
  gestureToken += 1
  if (exitPending) {
    dismissExitWarning()
  }
  syncHistoryOnUserGesture()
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
    if (state && state.__hgId === sessionId && typeof state.__hgDepth === 'number') {
      currentDepth = state.__hgDepth
    } else {
      currentDepth = 0
    }
    return
  }

  // Ignore history entries belonging to external pages / previous sessions
  if (!state || state.__hgId !== sessionId || typeof state.__hgDepth !== 'number') {
    return
  }

  const prevDepth = currentDepth
  const newDepth = state.__hgDepth
  currentDepth = newDepth

  // Ignore browser Forward navigation
  if (newDepth >= prevDepth) {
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
  // Show "Press back again to exit" toast and rewind pointer to depth 0 so a 2nd Back exits natively.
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
  sessionId = `hg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  currentDepth = 0
  gestureToken = 0
  lastPushedGestureToken = -1
  rewindingToZero = false

  // Tag the base entry without pushing (avoids Chrome's History Manipulation Intervention)
  try {
    const existingState =
      window.history.state && typeof window.history.state === 'object'
        ? (window.history.state as GuardHistoryState)
        : {}
    window.history.replaceState(
      { ...existingState, __hgId: sessionId, __hgDepth: 0 },
      '',
      window.location.href
    )
  } catch {
    // Ignore restricted history contexts
  }

  window.addEventListener('popstate', handlePopState)
  window.addEventListener('pointerdown', handlePointerDown, { capture: true, passive: true })
  window.addEventListener('pointerup', handleUserInteractionEnd, { capture: true, passive: true })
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
  window.removeEventListener('pointerdown', handlePointerDown, { capture: true })
  window.removeEventListener('pointerup', handleUserInteractionEnd, { capture: true })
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
    syncHistoryOnUserGesture()

    return () => {
      const idx = handlers.indexOf(entry)
      if (idx !== -1) {
        handlers.splice(idx, 1)
      }
    }
  }, [isActive, priority])
}
