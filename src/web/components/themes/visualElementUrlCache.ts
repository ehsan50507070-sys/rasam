interface CachedObjectUrlEntry {
  url: string;
  refCount: number;
}

const urlCache = new Map<string, CachedObjectUrlEntry>();

export function buildVisualElementCacheKey(id: string, updatedAt: string): string {
  return `${id}:${updatedAt}`;
}

/**
 * Acquires a reference-counted Object URL for a visual element Blob.
 * Prevents duplicate `URL.createObjectURL` calls and guarantees clean `revokeObjectURL`.
 */
export function acquireVisualElementUrl(
  id: string,
  updatedAt: string,
  blob: Blob,
): string | null {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return null;
  }
  const key = buildVisualElementCacheKey(id, updatedAt);
  const existing = urlCache.get(key);
  if (existing) {
    existing.refCount += 1;
    return existing.url;
  }

  // Revoke any stale versions of the same element id before registering the fresh one
  for (const [entryKey, entry] of Array.from(urlCache.entries())) {
    if (entryKey.startsWith(`${id}:`) && entryKey !== key && entry.refCount <= 0) {
      URL.revokeObjectURL(entry.url);
      urlCache.delete(entryKey);
    }
  }

  const url = URL.createObjectURL(blob);
  urlCache.set(key, { url, refCount: 1 });
  return url;
}

export function releaseVisualElementUrl(id: string, updatedAt: string): void {
  const key = buildVisualElementCacheKey(id, updatedAt);
  const existing = urlCache.get(key);
  if (!existing) {
    return;
  }
  existing.refCount = Math.max(0, existing.refCount - 1);
  if (existing.refCount === 0) {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(existing.url);
    }
    urlCache.delete(key);
  }
}

export function invalidateVisualElementUrlsForId(id: string): void {
  const prefix = `${id}:`;
  for (const [key, entry] of Array.from(urlCache.entries())) {
    if (key.startsWith(prefix)) {
      if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(entry.url);
      }
      urlCache.delete(key);
    }
  }
}

export function getVisualElementUrlCacheSize(): number {
  return urlCache.size;
}

export function clearAllVisualElementUrls(): void {
  for (const [, entry] of Array.from(urlCache.entries())) {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(entry.url);
    }
  }
  urlCache.clear();
}
