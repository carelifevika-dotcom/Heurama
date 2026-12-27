import { BookOpen, Clock, FileText, Search, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { localRead, localRemove, localWrite, userKey } from '../lib/localStore';
import {
  OPEN_COMMAND_PALETTE_EVENT,
  openShortcutsDialog,
  setOverlayOpen,
} from '../lib/shortcuts';
import { TRACK_LABELS, type Course, type ProgramTrack } from '../types';
import { Tag } from './ui';

const MAX_RECENT_SEARCHES = 5;

interface SearchResult {
  key: string;
  kind: 'course' | 'lesson';
  title: string;
  subtitle: string;
  track: ProgramTrack;
  path: string;
}

/** Courses are fetched once, the first time the palette opens, and cached. */
let cachedCourses: Course[] | null = null;
let cachedFetch: Promise<Course[]> | null = null;

async function loadCoursesOnce(): Promise<Course[]> {
  if (cachedCourses) return cachedCourses;
  if (!cachedFetch) {
    cachedFetch = apiFetch<{ courses: Course[] }>('/api/courses')
      .then((data) => {
        cachedCourses = Array.isArray(data.courses) ? data.courses : [];
        return cachedCourses;
      })
      .catch((err) => {
        cachedFetch = null;
        throw err;
      });
  }
  return cachedFetch;
}

function buildResults(courses: Course[], query: string): SearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const results: SearchResult[] = [];
  for (const course of courses) {
    const trackLabel = TRACK_LABELS[course.track].toLowerCase();
    if (course.title.toLowerCase().includes(q) || trackLabel.includes(q)) {
      results.push({
        key: `course:${course.id}`,
        kind: 'course',
        title: course.title,
        subtitle: `${course.level}, ${course.lessons.length} lessons`,
        track: course.track,
        path: `/courses/${course.slug}`,
      });
    }
    for (const [index, lesson] of course.lessons.entries()) {
      if (lesson.title.toLowerCase().includes(q)) {
        results.push({
          key: `lesson:${course.id}:${lesson.id}`,
          kind: 'lesson',
          title: lesson.title,
          subtitle: `${course.title}, lesson ${index + 1}`,
          track: course.track,
          path: `/courses/${course.slug}?lesson=${index + 1}`,
        });
      }
    }
  }
  return results;
}

export function CommandPalette({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [courses, setCourses] = useState<Course[]>(cachedCourses ?? []);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [recents, setRecents] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const recentKey = userKey(user?.id, 'recent-searches');

  const close = useCallback(() => setOpen(false), []);

  // Open / toggle from Navbar, Ctrl/Cmd+K, or openCommandPalette().
  useEffect(() => {
    const onOpen = () => {
      setOpen((prev) => {
        if (!prev) returnFocusRef.current = document.activeElement as HTMLElement | null;
        return !prev;
      });
    };
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpen);
  }, []);

  // On open: focus the input, fetch courses once, load recent searches.
  useEffect(() => {
    setOverlayOpen(open);
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      returnFocusRef.current?.focus?.();
      returnFocusRef.current = null;
      return;
    }
    setRecents(localRead<string[]>(recentKey) ?? []);
    inputRef.current?.focus();
    if (cachedCourses) {
      setCourses(cachedCourses);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    loadCoursesOnce()
      .then((loaded) => {
        if (!cancelled) setCourses(loaded);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, recentKey]);

  // Esc closes while the palette is open.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, close]);

  const results = useMemo(() => buildResults(courses, query), [courses, query]);
  const courseResults = results.filter((r) => r.kind === 'course');
  const lessonResults = results.filter((r) => r.kind === 'lesson');

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const saveRecent = useCallback(
    (term: string) => {
      const trimmed = term.trim();
      if (!trimmed) return;
      const next = [trimmed, ...(localRead<string[]>(recentKey) ?? []).filter((r) => r !== trimmed)].slice(
        0,
        MAX_RECENT_SEARCHES,
      );
      localWrite(recentKey, next);
      setRecents(next);
    },
    [recentKey],
  );

  const goTo = useCallback(
    (result: SearchResult) => {
      saveRecent(query);
      close();
      onNavigate(result.path);
    },
    [close, onNavigate, query, saveRecent],
  );

  const clearRecents = () => {
    localRemove(recentKey);
    setRecents([]);
  };

  const onInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (results.length ? Math.min(i + 1, results.length - 1) : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const selected = results[activeIndex];
      if (selected) goTo(selected);
    }
  };

  // Keep Tab inside the dialog while it is open.
  const onDialogKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !dialogRef.current) return;
    const focusable = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(
        'input, button, [href], [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((el) => !el.hasAttribute('disabled'));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const renderResult = (result: SearchResult, index: number) => {
    const Icon = result.kind === 'course' ? BookOpen : FileText;
    const active = index === activeIndex;
    return (
      <li key={result.key} role="option" id={`palette-option-${index}`} aria-selected={active}>
        <button
          type="button"
          onMouseEnter={() => setActiveIndex(index)}
          onClick={() => goTo(result)}
          className={`flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left ${
            active ? 'bg-secondary-container' : 'hover:bg-on-surface/8'
          }`}
        >
          <Icon className="h-6 w-6 shrink-0 text-on-surface-variant" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="type-body-large block truncate font-medium text-on-surface">
              {result.title}
            </span>
            <span className="type-body-medium block truncate text-on-surface-variant">{result.subtitle}</span>
          </span>
          <Tag track={result.track}>{TRACK_LABELS[result.track]}</Tag>
        </button>
      </li>
    );
  };

  // AnimatePresence stays mounted so the dialog and scrim play their exit
  // animations when the palette closes.
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="palette-scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.15, ease: [0.2, 0, 0, 1] } }}
          exit={{ opacity: 0, transition: { duration: 0.15, ease: [0.2, 0, 0, 1] } }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[10vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Search LifeVika"
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <motion.div
            key="palette-panel"
            ref={dialogRef}
            onKeyDown={onDialogKeyDown}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{
              opacity: 1,
              scale: 1,
              transition: { duration: 0.3, ease: [0.05, 0.7, 0.1, 1.0] },
            }}
            exit={{
              opacity: 0,
              scale: 0.8,
              transition: { duration: 0.15, ease: [0.3, 0, 0.8, 0.15] },
            }}
            className="elevation-3 flex w-full max-w-xl flex-col overflow-hidden rounded-[28px] bg-surface-container-high"
          >
        <div className="flex items-center gap-3 border-b border-outline-variant px-4 py-2">
          <Search className="h-6 w-6 shrink-0 text-on-surface-variant" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Search courses, lessons, or tracks"
            aria-label="Search courses, lessons, or tracks"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="palette-results"
            aria-activedescendant={results.length > 0 ? `palette-option-${activeIndex}` : undefined}
            autoComplete="off"
            className="type-body-large min-h-14 flex-1 bg-transparent text-on-surface outline-none placeholder:text-on-surface-variant"
          />
          <button
            type="button"
            onClick={close}
            aria-label="Close search"
            className="icon-button"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[50vh] overflow-y-auto px-3 py-3">
          {loading ? (
            <div className="space-y-2" aria-label="Loading search results">
              {[0, 1, 2].map((i) => (
                <div key={i} aria-hidden="true" className="h-14 animate-pulse rounded bg-surface-container-highest" />
              ))}
            </div>
          ) : loadError ? (
            <div className="px-3 py-6 text-center">
              <p className="type-title-medium text-on-surface">Search isn&apos;t available right now</p>
              <p className="type-body-medium mt-1 text-on-surface-variant">
                Check your connection and try again, or browse the course catalog instead.
              </p>
              <button
                type="button"
                onClick={() => {
                  close();
                  onNavigate('/courses');
                }}
                className="btn-secondary mt-4"
              >
                Browse courses
              </button>
            </div>
          ) : query.trim() === '' ? (
            recents.length > 0 ? (
              <div>
                <div className="flex items-center justify-between px-3 pb-2">
                  <p className="type-label-medium text-on-surface-variant">Recent searches</p>
                  <button
                    type="button"
                    onClick={clearRecents}
                    className="btn-text"
                  >
                    <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
                    Clear recent searches
                  </button>
                </div>
                <ul className="space-y-1">
                  {recents.map((term) => (
                    <li key={term}>
                      <button
                        type="button"
                        onClick={() => {
                          setQuery(term);
                          inputRef.current?.focus();
                        }}
                        className="type-body-large flex min-h-14 w-full items-center gap-3 px-3 text-left text-on-surface hover:bg-on-surface/8"
                      >
                        <Clock className="h-5 w-5 shrink-0 text-on-surface-variant" aria-hidden="true" />
                        {term}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="type-body-medium px-3 py-6 text-center text-on-surface-variant">
                Try a course, lesson, or track — for example, &ldquo;Healthcare&rdquo; or &ldquo;Python&rdquo;.
              </p>
            )
          ) : results.length === 0 ? (
            <p className="type-body-medium px-3 py-6 text-center text-on-surface-variant">
              No results for &ldquo;{query.trim()}&rdquo; — try a different word.
            </p>
          ) : (
            <div id="palette-results" role="listbox" aria-label="Search results">
              {courseResults.length > 0 && (
                <section aria-label="Courses" className="mb-2">
                  <h2 className="type-label-medium px-3 pb-1 text-on-surface-variant">Courses</h2>
                  <ul className="space-y-1">{courseResults.map((r) => renderResult(r, results.indexOf(r)))}</ul>
                </section>
              )}
              {lessonResults.length > 0 && (
                <section aria-label="Lessons">
                  <h2 className="type-label-medium px-3 pb-1 text-on-surface-variant">Lessons</h2>
                  <ul className="space-y-1">{lessonResults.map((r) => renderResult(r, results.indexOf(r)))}</ul>
                </section>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-outline-variant px-4 py-2">
          <p className="type-label-medium text-on-surface-variant">Use arrow keys to move, Enter to open, Esc to close.</p>
          <button
            type="button"
            onClick={() => {
              close();
              openShortcutsDialog();
            }}
            className="btn-text shrink-0"
          >
            Press ? for all shortcuts
          </button>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
