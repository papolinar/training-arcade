/**
 * Registers the service worker and offers "Update ready, tap to reload".
 * Never reloads on its own, so a round is never cut short.
 * Skipped on file:// (the built index.html still runs there without offline support).
 */
import { showToast } from './ui/toast.js';

export function registerServiceWorker({ url = './sw.js' } = {}) {
  const sw = globalThis.navigator?.serviceWorker;
  if (!sw || !/^https?:$/.test(location.protocol)) return;

  let userAskedToReload = false;
  sw.addEventListener('controllerchange', () => {
    if (userAskedToReload) location.reload();
  });

  const offerUpdate = (worker) => {
    showToast('Update ready, tap to reload', {
      testid: 'update-toast',
      onTap: () => {
        userAskedToReload = true;
        worker.postMessage({ type: 'skip-waiting' });
      },
    });
  };

  window.addEventListener('load', async () => {
    try {
      const reg = await sw.register(url);
      if (reg.waiting && sw.controller) offerUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        worker?.addEventListener('statechange', () => {
          // A controller means this is an update, not the first install.
          if (worker.state === 'installed' && sw.controller) offerUpdate(worker);
        });
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    } catch (err) {
      console.warn('Service worker registration failed', err);
    }
  });
}
