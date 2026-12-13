const RELOAD_GUARD_PREFIX = 'lhdd_version_reloaded_';
const PRELOAD_ERROR_GUARD_KEY = 'lhdd_vite_preload_reloaded';

/**
 * Purges all browser Cache Storage entries and unregisters active Service
 * Workers so a subsequent reload fetches the latest index.html and hashed assets.
 */
async function clearCachesAndServiceWorkers() {
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const cacheKeys = await caches.keys();
      await Promise.all(cacheKeys.map((key) => caches.delete(key)));
    }
  } catch (err) {
    console.warn('[VersionCheck] Failed to clear Cache Storage:', err);
  }

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map(async (registration) => {
          try {
            await registration.update();
          } catch {
            // Ignore update errors before unregistering stale worker
          }
          return registration.unregister();
        })
      );
    }
  } catch (err) {
    console.warn('[VersionCheck] Failed to unregister Service Workers:', err);
  }
}

/**
 * Fetches /version.json with cache-busting query and no-store headers,
 * triggering a guarded cache-clearing reload when a newer build is deployed.
 */
export async function checkForAppUpdate() {
  if (!import.meta.env.PROD) return;

  try {
    const response = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });

    if (!response.ok) return;

    const data = await response.json();
    const remoteVersion = data?.version ? String(data.version) : '';
    const currentVersion = typeof __APP_VERSION__ !== 'undefined' ? String(__APP_VERSION__) : '';

    if (!remoteVersion || !currentVersion || remoteVersion === currentVersion) {
      return;
    }

    // Prevent infinite reload loops if a proxy or CDN still serves an old HTML shell
    const guardKey = `${RELOAD_GUARD_PREFIX}${remoteVersion}`;
    if (sessionStorage.getItem(guardKey)) {
      return;
    }
    sessionStorage.setItem(guardKey, 'true');

    await clearCachesAndServiceWorkers();
    window.location.reload();
  } catch (err) {
    // Non-fatal: offline or transient network errors should not disrupt the app
    console.warn('[VersionCheck] Version check skipped:', err);
  }
}

/**
 * Initializes automatic production version checking on app mount, on tab
 * focus (visibilitychange), and on Vite dynamic-import preload failures.
 */
export function initVersionCheck() {
  if (!import.meta.env.PROD || typeof window === 'undefined') return;

  let isChecking = false;
  const runCheck = async () => {
    if (isChecking) return;
    isChecking = true;
    try {
      await checkForAppUpdate();
    } finally {
      isChecking = false;
    }
  };

  // Check immediately on initial mount
  runCheck();

  // Re-check whenever the user returns to this browser tab
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      runCheck();
    }
  });

  // Automatically recover when a lazy-loaded JS/CSS chunk is missing after a deploy
  window.addEventListener('vite:preloadError', async (event) => {
    if (sessionStorage.getItem(PRELOAD_ERROR_GUARD_KEY)) {
      return;
    }
    sessionStorage.setItem(PRELOAD_ERROR_GUARD_KEY, 'true');
    event.preventDefault();
    await clearCachesAndServiceWorkers();
    window.location.reload();
  });
}
