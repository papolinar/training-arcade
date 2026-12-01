/**
 * Tap-latency calibration per device type, stored as `arc_calib` =
 * { ipad?: ms, iphone?: ms, other?: ms }. Positive ms = taps land late.
 */

const CALIB_KEY = 'calib';
export const MAX_CALIBRATION_MS = 250;

/**
 * iPadOS reports itself as a Mac, so a touch-capable "Macintosh" counts as an iPad.
 * @param {{userAgent?:string, maxTouchPoints?:number}} [nav]
 * @returns {'ipad'|'iphone'|'other'}
 */
export function deviceType(nav = globalThis.navigator ?? {}) {
  const ua = nav.userAgent ?? '';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1)) return 'ipad';
  if (/iPhone|iPod/.test(ua)) return 'iphone';
  return 'other';
}

/**
 * @param {ReturnType<import('./store.js').createStore>} store
 * @param {string} [type]
 */
export function createCalibration(store, type = deviceType()) {
  const all = () => {
    const saved = store.get(CALIB_KEY, null);
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  };
  return {
    deviceType: type,
    /** @returns {number|null} latency in ms for this device, or null when never calibrated */
    get() {
      const ms = all()[type];
      return Number.isFinite(ms) ? ms : null;
    },
    set(ms) {
      if (!Number.isFinite(ms)) throw new TypeError('Calibration must be a number of ms');
      const clamped = Math.round(Math.max(-MAX_CALIBRATION_MS, Math.min(MAX_CALIBRATION_MS, ms)));
      store.set(CALIB_KEY, { ...all(), [type]: clamped });
      return clamped;
    },
  };
}
