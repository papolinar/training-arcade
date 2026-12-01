/**
 * Pencil-first palm rejection (from Trace Time). Once an Apple Pencil has
 * touched the screen, fingers and palms are ignored for the rest of the
 * app session; mouse input always draws.
 */
export function createPenRules() {
  let penSeen = false;
  return {
    /**
     * @param {string} pointerType 'pen' | 'touch' | 'mouse'
     * @param {boolean} fingersCanDraw the "Fingers can draw" setting
     */
    accepts(pointerType, fingersCanDraw) {
      if (pointerType === 'pen') {
        penSeen = true;
        return true;
      }
      if (pointerType === 'touch') return fingersCanDraw && !penSeen;
      return true;
    },
    /** A palm touch that began just before the pencil landed is dropped. */
    dropsActiveStroke(activeType, newType) {
      return newType === 'pen' && activeType === 'touch';
    },
    get penSeen() {
      return penSeen;
    },
  };
}
