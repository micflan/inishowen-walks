// Installable web app plumbing: service worker registration, the "new version" prompt,
// and an Install button where the browser supports one (Chrome, Edge, Android).
// On iPhone, install is Share → Add to Home Screen; there's no button for that.

const HOUR = 3600e3;

/**
 * Registers sw.js. When a new version has installed in the background, calls
 * onUpdate(apply); calling apply() switches to the new version and reloads the page.
 */
export function registerServiceWorker(onUpdate) {
  if (!('serviceWorker' in navigator)) return;

  // The page reloads only when the user asked for the update, not when a service
  // worker takes control for the first time.
  let updateRequested = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updateRequested) location.reload();
  });

  navigator.serviceWorker.register('sw.js').then(reg => {
    const offer = worker => onUpdate(() => {
      updateRequested = true;
      worker.postMessage('skipWaiting');
    });

    // A new version may already be waiting from an earlier visit.
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);

    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker.addEventListener('statechange', () => {
        // "installed" with an existing controller = an update, not the first install.
        if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker);
      });
    });

    // Check for a new version when the app comes back to the front, and hourly.
    const check = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
    });
    setInterval(check, HOUR);
  }).catch(err => console.warn('Service worker not registered:', err));
}

export function setupInstallButton(button) {
  let deferred = null;
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); // show our own button rather than the browser's banner
    deferred = e;
    button.hidden = false;
  });
  button.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    button.hidden = true;
  });
  addEventListener('appinstalled', () => { button.hidden = true; });
}
