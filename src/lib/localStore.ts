/**
 * Per-user local storage behind a small helper, namespaced `lifevika:`.
 * Used only for new features where no backend change is practical
 * (notes, bookmarks, streaks, recent searches, onboarding dismissal).
 * Swap for Firestore later by replacing these two functions — callers
 * never touch localStorage directly. Fails safely: if storage is
 * unavailable or data is missing, callers get null / false and hide
 * the feature instead of throwing.
 */
const PREFIX = 'lifevika:';

export function localRead<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(`${PREFIX}${key}`);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function localWrite(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(`${PREFIX}${key}`, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function localRemove(key: string): void {
  try {
    window.localStorage.removeItem(`${PREFIX}${key}`);
  } catch {
    // ignore
  }
}

/** Scoped key for one user, so two accounts on one browser don't share notes. */
export function userKey(userId: string | null | undefined, key: string): string {
  return userId ? `${key}:${userId}` : key;
}
