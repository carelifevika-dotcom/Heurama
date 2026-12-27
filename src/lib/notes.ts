/**
 * Lesson notes and bookmarks (feature 5).
 *
 * Stored per user in localStorage behind `localStore` (`lifevika:` prefix),
 * never touched directly here — swap for Firestore later by replacing
 * localRead/localWrite. Fails safely: bad or missing data returns empty
 * collections, never throws. Notes/bookmarks are per-browser until a
 * backend field exists.
 */
import { localRead, localWrite, userKey } from './localStore';

export interface LessonMeta {
  courseSlug: string;
  courseTitle: string;
  lessonTitle: string;
  lessonNumber: number;
}

export interface NoteEntry extends LessonMeta {
  text: string;
  updatedAt: string;
}

export type NotesMap = Record<string, NoteEntry>;
export type BookmarksMap = Record<string, LessonMeta & { savedAt: string }>;

export interface SavedItem extends LessonMeta {
  lessonId: string;
  bookmarked: boolean;
  noteText?: string;
  noteUpdatedAt?: string;
}

const BOOKMARKS_KEY = 'bookmarks';
const NOTES_KEY = 'notes';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMeta(value: unknown): value is LessonMeta {
  if (!isRecord(value)) return false;
  return (
    typeof value.courseSlug === 'string' &&
    typeof value.courseTitle === 'string' &&
    typeof value.lessonTitle === 'string' &&
    typeof value.lessonNumber === 'number'
  );
}

function readBookmarks(userId: string | null | undefined): BookmarksMap {
  if (!userId) return {};
  const raw = localRead<unknown>(userKey(userId, BOOKMARKS_KEY));
  if (!isRecord(raw)) return {};
  const out: BookmarksMap = {};
  for (const [lessonId, entry] of Object.entries(raw)) {
    if (isMeta(entry)) {
      // isMeta narrows to LessonMeta; extra stored fields are read back
      // through the raw record so re-reading never throws.
      const extra = entry as unknown as Record<string, unknown>;
      out[lessonId] = { ...entry, savedAt: typeof extra.savedAt === 'string' ? extra.savedAt : '' };
    }
  }
  return out;
}

function readNotes(userId: string | null | undefined): NotesMap {
  if (!userId) return {};
  const raw = localRead<unknown>(userKey(userId, NOTES_KEY));
  if (!isRecord(raw)) return {};
  const out: NotesMap = {};
  for (const [lessonId, entry] of Object.entries(raw)) {
    if (!isMeta(entry)) continue;
    const extra = entry as unknown as Record<string, unknown>;
    if (typeof extra.text !== 'string') continue;
    out[lessonId] = {
      ...entry,
      text: extra.text,
      updatedAt: typeof extra.updatedAt === 'string' ? extra.updatedAt : '',
    };
  }
  return out;
}

/** Lesson ids the user bookmarked, in saved order. */
export function getBookmarks(userId: string | null | undefined): string[] {
  try {
    return Object.keys(readBookmarks(userId));
  } catch {
    return [];
  }
}

/**
 * Toggle a bookmark. Returns the new bookmarked state; if storage fails,
 * the previous state is returned so the UI never claims a save that
 * did not happen. Signed-out users (no userId) always get `false`.
 */
export function toggleBookmark(
  userId: string | null | undefined,
  lessonId: string,
  meta: LessonMeta,
): boolean {
  if (!userId || !lessonId) return false;
  try {
    const current = readBookmarks(userId);
    const wasBookmarked = Boolean(current[lessonId]);
    const next = { ...current };
    if (wasBookmarked) {
      delete next[lessonId];
    } else {
      next[lessonId] = { ...meta, savedAt: new Date().toISOString() };
    }
    if (!localWrite(userKey(userId, BOOKMARKS_KEY), next)) return wasBookmarked;
    return !wasBookmarked;
  } catch {
    return false;
  }
}

/** Remove one bookmark. No-op when signed out or not bookmarked. */
export function deleteBookmark(userId: string | null | undefined, lessonId: string): void {
  if (!userId || !lessonId) return;
  try {
    const current = readBookmarks(userId);
    if (!current[lessonId]) return;
    const next = { ...current };
    delete next[lessonId];
    localWrite(userKey(userId, BOOKMARKS_KEY), next);
  } catch {
    // Fail safe: the bookmark simply stays.
  }
}

/** All saved notes for the user, keyed by lesson id. */
export function getNotes(userId: string | null | undefined): NotesMap {
  try {
    return readNotes(userId);
  } catch {
    return {};
  }
}

/**
 * Save (or clear) a note. An empty/blank note deletes the stored entry so
 * empty notes never clutter the Saved tab. Returns false when signed out
 * or when storage is unavailable.
 */
export function saveNote(
  userId: string | null | undefined,
  lessonId: string,
  meta: LessonMeta,
  text: string,
): boolean {
  if (!userId || !lessonId) return false;
  try {
    const current = readNotes(userId);
    const next = { ...current };
    if (!text.trim()) {
      delete next[lessonId];
    } else {
      next[lessonId] = { ...meta, text, updatedAt: new Date().toISOString() };
    }
    return localWrite(userKey(userId, NOTES_KEY), next);
  } catch {
    return false;
  }
}

/** Delete one note. No-op when signed out or absent. */
export function deleteNote(userId: string | null | undefined, lessonId: string): void {
  if (!userId || !lessonId) return;
  try {
    const current = readNotes(userId);
    if (!current[lessonId]) return;
    const next = { ...current };
    delete next[lessonId];
    localWrite(userKey(userId, NOTES_KEY), next);
  } catch {
    // Fail safe: the note simply stays.
  }
}

/**
 * Merged saved items for the Dashboard "Saved and notes" tab (owned by
 * another agent): one entry per lesson, combining a bookmark and a note
 * when both exist for the same lesson. Sorted by course, then lesson.
 */
export function getSavedItems(userId: string | null | undefined): SavedItem[] {
  try {
    const bookmarks = readBookmarks(userId);
    const notes = readNotes(userId);
    const ids = new Set([...Object.keys(bookmarks), ...Object.keys(notes)]);
    const items: SavedItem[] = [];
    for (const lessonId of ids) {
      const meta = bookmarks[lessonId] ?? notes[lessonId];
      if (!meta) continue;
      const note = notes[lessonId];
      items.push({
        lessonId,
        courseSlug: meta.courseSlug,
        courseTitle: meta.courseTitle,
        lessonTitle: meta.lessonTitle,
        lessonNumber: meta.lessonNumber,
        bookmarked: Boolean(bookmarks[lessonId]),
        noteText: note?.text,
        noteUpdatedAt: note?.updatedAt,
      });
    }
    items.sort(
      (a, b) =>
        a.courseTitle.localeCompare(b.courseTitle) || a.lessonNumber - b.lessonNumber,
    );
    return items;
  } catch {
    return [];
  }
}
