import { Component, StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geom/wght.css'
import './index.css'
import App from './App.jsx'
import { motionCssVars } from './constants/motion'

const AppRuntime = () => <App />

// Telemetry is non-essential to the first interaction. Load it only after the
// browser has idle time so analytics bundles do not compete with the app shell.
function DeferredTelemetry() {
  const [modules, setModules] = useState(null)

  useEffect(() => {
    let cancelled = false
    let idleId = null
    let timerId = null
    const load = () => {
      Promise.all([
        import('@vercel/analytics/react'),
        import('@vercel/speed-insights/react'),
      ]).then(([analytics, speed]) => {
        if (!cancelled) setModules({ Analytics: analytics.Analytics, SpeedInsights: speed.SpeedInsights })
      }).catch(() => {})
    }
    if ('requestIdleCallback' in window) {
      idleId = window.requestIdleCallback(load, { timeout: 5000 })
    } else {
      timerId = window.setTimeout(load, 2500)
    }
    return () => {
      cancelled = true
      if (idleId !== null) window.cancelIdleCallback?.(idleId)
      if (timerId !== null) window.clearTimeout(timerId)
    }
  }, [])

  if (!modules) return null
  const { Analytics, SpeedInsights } = modules
  return <><Analytics /><SpeedInsights /></>
}

Object.entries(motionCssVars).forEach(([key, value]) => {
  document.documentElement.style.setProperty(key, value)
})

// Apply persisted appearance before the first paint. Without this the light
// palette (and the fresh interface) only kick in after Settings mounts, which
// left the detail view and other overlays rendering with dark colours.
const readStored = (key, fallback) => {
  try {
    return localStorage.getItem(key) || fallback
  } catch {
    return fallback
  }
}
// Restore the user's explicit Performance mode preference before first paint.
const performanceMode = readStored('performance-mode', '0') === '1';
document.documentElement.classList.toggle('performance-mode', performanceMode);

const storedTheme = readStored('theme', 'light')
document.documentElement.setAttribute('data-theme', storedTheme)

document.documentElement.classList.toggle('dark', storedTheme !== 'light')

document.documentElement.setAttribute('data-ui', readStored('ui-variant', 'fresh'))

// Keep Android/Chrome's system status bar in step with the active app surface.
const syncBrowserThemeColor = () => {
  const dark = document.documentElement.getAttribute('data-theme') !== 'light';
  const color = dark ? '#0b0d13' : '#f6f7fb';
  let themeMeta = document.querySelector('meta[name="theme-color"]');
  if (!themeMeta) {
    themeMeta = document.createElement('meta');
    themeMeta.name = 'theme-color';
    document.head.appendChild(themeMeta);
  }
  themeMeta.setAttribute('content', color);
};
syncBrowserThemeColor();
const themeColorObserver = new MutationObserver(syncBrowserThemeColor);
themeColorObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });


// The packaged Android/iOS build draws underneath the system status bar. Flag it
// before the first paint so the shell can reserve that strip even on devices
// where env(safe-area-inset-top) comes back as zero.
const nativePlatform = window.Capacitor?.isNativePlatform?.() || window.Capacitor?.platform === 'android' || window.Capacitor?.platform === 'ios';
if (nativePlatform) document.documentElement.classList.add('is-native');
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(registrations => {
    registrations.forEach(registration => registration.unregister());
  }).catch(() => {});
}
if (!nativePlatform && import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then(registration => registration.update()).catch(error => {
      console.warn('Offline cache registration failed:', error);
    });
  }, { once: true });
}

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '', errorStack: '', componentStack: '' }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'Unknown error',
      errorStack: error?.stack || '',
    }
  }

  componentDidCatch(error, info) {
    console.error('App render error:', error, info)
    this.setState({ errorStack: error?.stack || '', componentStack: info?.componentStack || '' })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100svh',
            display: 'grid',
            placeItems: 'center',
            padding: 24,
            background: '#090d1f',
            color: '#f4f7ff',
            fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
            textAlign: 'center',
          }}
        >
          <div>
            <h1 style={{ marginBottom: 8, fontSize: 20 }}>App failed to load</h1>
            <p style={{ opacity: 0.8, fontSize: 14, margin: '0 0 16px' }}>{this.state.message}</p>
            <details style={{ maxWidth: 'min(900px, 90vw)', textAlign: 'left', margin: '0 auto' }}>
              <summary style={{ cursor: 'pointer', opacity: 0.85, fontSize: 13, padding: '8px 0' }}>Technical error details</summary>
              <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '45svh', overflow: 'auto', padding: 12, borderRadius: 10, background: 'rgba(255,255,255,.08)', fontSize: 11, lineHeight: 1.45 }}>
{[this.state.errorStack, this.state.componentStack && 'React component stack:\\n' + this.state.componentStack].filter(Boolean).join('\\n\\n') || 'No stack trace was provided by the browser.'}
              </pre>
            </details>
            <p style={{ opacity: 0.65, fontSize: 12, marginTop: 12 }}>Open Technical error details and send a screenshot to support.</p>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppErrorBoundary>
      <AppRuntime />
      <DeferredTelemetry />
    </AppErrorBoundary>
  </StrictMode>,
)
