import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Register Service Worker for offline PWA functionality with automatic fresh-update detection
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const hadController = Boolean(navigator.serviceWorker.controller)
    let isRefreshing = false

    // Reload once automatically when a newly deployed service worker takes control
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || isRefreshing) return
      isRefreshing = true
      window.location.reload()
    })

    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        // Immediately check for updates on launch
        reg.update().catch(() => {})

        // Also check for updates whenever the installed PWA returns to the foreground
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => {})
          }
        })
      })
      .catch((err) => {
        console.warn('HashGroc service worker registration failed:', err)
      })
  })
}
