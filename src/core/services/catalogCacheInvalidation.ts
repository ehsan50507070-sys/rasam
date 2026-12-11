/**
 * Lightweight, memory-safe repository-scoped invalidation bus.
 * Uses WeakMap keyed by repository object identity so isolated test harnesses
 * and app containers automatically invalidate catalog caches on content or
 * taxonomy writes without global leaks or constructor changes.
 */
const listenersByTarget = new WeakMap<object, Set<() => void>>();

export function subscribeCatalogInvalidation(
  target: object,
  listener: () => void,
): () => void {
  let listeners = listenersByTarget.get(target);
  if (!listeners) {
    listeners = new Set<() => void>();
    listenersByTarget.set(target, listeners);
  }
  listeners.add(listener);
  return () => {
    listeners?.delete(listener);
  };
}

export function notifyCatalogDataMutated(target: object): void {
  const listeners = listenersByTarget.get(target);
  if (!listeners || listeners.size === 0) {
    return;
  }
  for (const listener of listeners) {
    listener();
  }
}
