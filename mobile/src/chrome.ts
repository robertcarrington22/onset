// Whether the tab bar is showing. It isn't saved anywhere, so a closed app
// always comes back with the tab bar in place.
import { useSyncExternalStore } from "react";

let hidden = false;
const listeners = new Set<() => void>();

export function hideTabs(next: boolean) {
  if (hidden === next) return;
  hidden = next;
  listeners.forEach((l) => l());
}

export function useTabsHidden(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => hidden,
    () => false,
  );
}
