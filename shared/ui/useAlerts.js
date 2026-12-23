import { useEffect, useSyncExternalStore } from 'react';
import { alertState, restoreAlerts, ring, stopRing, subscribeAlerts } from '../alerts.js';

export function useAlertState() {
  useEffect(() => { restoreAlerts(); }, []);
  return useSyncExternalStore(subscribeAlerts, alertState, () => 'off');
}

// Rings while this is on screen, and stops as soon as it is answered or closed.
export function useRing(key, options) {
  const { seconds, title, body } = options;
  useEffect(() => {
    if (!key || seconds <= 0) return undefined;
    ring(key, { seconds, title, body });
    return () => stopRing(key);
    // The ring length is fixed when it starts, so later countdown changes must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
