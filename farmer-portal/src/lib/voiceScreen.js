// Lets the screen on top tell the voice assistant what can be done on it, such as "take photo" or "next".
import { useEffect, useRef, useSyncExternalStore } from 'react';

let open = [];
const watchers = new Set();
const change = (next) => { open = next; watchers.forEach((w) => w()); };
const top = () => open.at(-1) || null;

// commands: { capture, again, next, close, heap, few, fill } or null when the screen is not shown.
export function useVoiceScreen(commands) {
  const latest = useRef(commands);
  useEffect(() => { latest.current = commands; });
  const shown = Boolean(commands);
  useEffect(() => {
    if (!shown) return undefined;
    const screen = { get: () => latest.current || {} };
    change([...open, screen]);
    return () => change(open.filter((s) => s !== screen));
  }, [shown]);
}

export const voiceScreen = () => top()?.get() || null;
export const useScreenOpen = () => useSyncExternalStore((w) => { watchers.add(w); return () => watchers.delete(w); }, () => open.length > 0);
