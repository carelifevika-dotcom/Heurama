/**
 * LifeVika keyboard shortcuts (feature 10) and the module-level events that
 * open the global overlays (feature 2).
 *
 * CustomEvents — later wiring for the components that consume them:
 * - `lifevika:open-command-palette`  — open (or toggle) the CommandPalette.
 *   Dispatched by openCommandPalette(); Navbar's search button and Ctrl/Cmd+K use it.
 * - `lifevika:open-shortcuts`        — open the ShortcutsDialog.
 *   Dispatched by openShortcutsDialog(); "?" and the palette footer use it.
 * - `lifevika:lesson-nav`            — { direction: 'next' | 'prev' }.
 *   Dispatched by ArrowRight / ArrowLeft on a course-detail page
 *   (`/courses/<slug>`). CourseDetailPage listens and moves to the next /
 *   previous lesson.
 * - `lifevika:quiz-option`           — { index: number } (0-based, keys 1-4).
 *   Dispatched when 1-4 is pressed on a course-detail or quizzes page.
 *   LessonQuizPanel listens and answers the first unanswered question.
 * - `lifevika:flashcard-flip`        — no detail.
 *   Dispatched by Space on the flashcards page. FlashcardDeckView listens
 *   and flips the current card (its own Space branch was removed so the
 *   card is not flipped twice).
 *
 * All shortcuts are disabled while typing (input / textarea / select /
 * contenteditable / code editor / notes panel) and while a modal overlay
 * (palette or shortcuts dialog) is open — except Ctrl/Cmd+K, which still
 * toggles the palette, and Esc, which the dialogs handle themselves.
 * If storage or the API is unavailable, shortcuts simply do nothing;
 * nothing here throws.
 */

import { useEffect } from 'react';

export const OPEN_COMMAND_PALETTE_EVENT = 'lifevika:open-command-palette';
export const OPEN_SHORTCUTS_EVENT = 'lifevika:open-shortcuts';
export const LESSON_NAV_EVENT = 'lifevika:lesson-nav';
export const QUIZ_OPTION_EVENT = 'lifevika:quiz-option';
export const FLASHCARD_FLIP_EVENT = 'lifevika:flashcard-flip';

export type LessonNavDirection = 'next' | 'prev';

export interface LessonNavDetail {
  direction: LessonNavDirection;
}

export interface QuizOptionDetail {
  index: number;
}

export interface ShortcutItem {
  keys: string[];
  action: string;
}

export const SHORTCUTS: ShortcutItem[] = [
  { keys: ['Ctrl', 'K'], action: 'Open search' },
  { keys: ['?'], action: 'Show all keyboard shortcuts' },
  { keys: ['←', '→'], action: 'Previous / next lesson (on a course page)' },
  { keys: ['1', '2', '3', '4'], action: 'Pick a quiz answer (during a quiz)' },
  { keys: ['Space'], action: 'Flip flashcard (on the flashcards page)' },
  { keys: ['Esc'], action: 'Close a dialog' },
];

export function openCommandPalette(): void {
  window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT));
}

export function openShortcutsDialog(): void {
  window.dispatchEvent(new CustomEvent(OPEN_SHORTCUTS_EVENT));
}

export function dispatchLessonNav(direction: LessonNavDirection): void {
  window.dispatchEvent(new CustomEvent<LessonNavDetail>(LESSON_NAV_EVENT, { detail: { direction } }));
}

export function dispatchQuizOption(index: number): void {
  window.dispatchEvent(new CustomEvent<QuizOptionDetail>(QUIZ_OPTION_EVENT, { detail: { index } }));
}

export function dispatchFlashcardFlip(): void {
  window.dispatchEvent(new CustomEvent(FLASHCARD_FLIP_EVENT));
}

/** Set by the palette / shortcuts dialog while open, so global shortcuts yield to them. */
let overlayOpen = false;

export function setOverlayOpen(open: boolean): void {
  overlayOpen = open;
}

function isTypingTarget(element: Element | null): boolean {
  if (!element) return false;
  if (element instanceof HTMLElement && element.isContentEditable) return true;
  const tag = element.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  // Code editor and notes panel are contenteditable / textarea-like regions.
  if (element.closest('[data-code-editor], [data-notes-panel], [contenteditable="true"]')) return true;
  return false;
}

function isCourseDetailPath(pathname: string): boolean {
  return pathname.startsWith('/courses/') && pathname !== '/courses/';
}

function isQuizPath(pathname: string): boolean {
  return isCourseDetailPath(pathname) || pathname.startsWith('/quizzes');
}

/**
 * Register the global keydown listener once. Call inside AppRouter (already
 * inside AuthProvider / ThemeProvider). Safe to call in any component that
 * mounts once; the listener is removed on unmount.
 */
export function useGlobalShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().includes('MAC');
      const modKey = isMac ? event.metaKey : event.ctrlKey;

      // Ctrl/Cmd+K toggles search even while typing; it never inserts text.
      if (modKey && (event.key === 'k' || event.key === 'K')) {
        event.preventDefault();
        openCommandPalette();
        return;
      }

      if (overlayOpen) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (isTypingTarget(document.activeElement)) return;

      // "?" — Shift+/ on most layouts; key is '?' so no shift check needed.
      if (event.key === '?') {
        event.preventDefault();
        openShortcutsDialog();
        return;
      }

      const pathname = window.location.pathname;

      if (event.key === 'ArrowRight' && isCourseDetailPath(pathname)) {
        event.preventDefault();
        dispatchLessonNav('next');
        return;
      }
      if (event.key === 'ArrowLeft' && isCourseDetailPath(pathname)) {
        event.preventDefault();
        dispatchLessonNav('prev');
        return;
      }

      if ((event.key === '1' || event.key === '2' || event.key === '3' || event.key === '4') && isQuizPath(pathname)) {
        dispatchQuizOption(Number(event.key) - 1);
        return;
      }

      // Space flips a flashcard — but not when a button has focus, so Space
      // still activates buttons as users expect.
      if (event.key === ' ' && pathname === '/flashcards') {
        if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
        event.preventDefault();
        dispatchFlashcardFlip();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
