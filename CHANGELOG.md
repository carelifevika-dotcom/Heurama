# LifeVika — Redesign + New Features Changelog

Branch work against `sribuild/LifeVika-` @ `04b97dd` (2026-11-29). Presentation-only
redesign plus 10 additive features. No data fetching, auth, routing, Firestore sync,
quiz scoring, certificate generation, API contracts, props, or exported function
signatures were changed. No new dependencies were added.

Verified: `bun run lint` (tsc --noEmit) and `bun run build` pass. Rendered smoke test
(2026-11-29, headless Chromium against `bun run dev`): Home and Courses render in
light and dark mode, theme toggle works, Ctrl+K opens the command palette, and there
is zero horizontal overflow at 360px on Home and Courses. The only console errors in
that sandbox run were Google Fonts and Firestore being unreachable from the sandbox
network — the app falls back to system fonts and Firestore offline mode; both load
normally in a real browser.

## Course-complete certificate + public portfolio (2026-11-29)

- `src/components/CourseCompleteDialog.tsx` (new) — M3 dialog shown when a certificate is issued on course completion. Shows course title, certificate ID, track, mastery score and issued date, with **Download certificate (PDF)**, **View certificate** (`/certificates?verify=<id>`) and **Copy portfolio link** actions. Replaces the previous silent auto-download of the PDF on issue (browsers often block it); the PDF is generated the same way (`downloadCertificatePdf`), only now on an explicit click.
- `src/pages/CourseDetailPage.tsx` — opens the dialog on auto-issued certificate after the final lesson and after claiming a certificate; both silent `void downloadCertificatePdf(...)` calls removed, status messages kept.
- `src/pages/DashboardPage.tsx` — claim flow opens the same dialog instead of the silent download; new tonal **Share portfolio** button in the Certificates tab header (hidden when the student has no Student ID).
- `src/pages/CertificatesPage.tsx` — same **Share portfolio** button near the top.
- `src/lib/copyText.ts` (new) — shared clipboard helper (Clipboard API with hidden-textarea + `execCommand` fallback).
- `src/pages/PortfolioPage.tsx` (new) — public page at `/portfolio/:memberNumber`, no sign-in required. Shows student name, school, track, Student ID, counts (certificates earned, courses completed) and one M3 card per active certificate with **Download PDF** and **Verify**. States: loading skeletons, not-found ("doesn't exist or isn't shared"), error-with-retry, empty (no certificates yet). Privacy line: "Certificates are public verification records. Only completed courses with active certificates are shown."
- `server/app.ts` — new public read-only `GET /api/portfolio/:memberNumber` (rate-limited 25/min/IP, same as certificate verify). Returns only `{ found, memberNumber, name, schoolName, trackInterest, stats: { certificatesEarned, coursesCompleted }, certificates: [{ id, courseTitle, track, quizScorePercent, issuedAt }] }` for active accounts and active certificates, newest first. Never returns email, userId, firebaseUid or revoked certificates. Unknown member or inactive account → `404 { found: false }`. `coursesCompleted` is the count of distinct course IDs among active certificates — a certificate is only issued after the full completion rule passes, so it is the authoritative proof of completion (lesson counts alone would overcount).
- `src/lib/staticApiFallback.ts` — portfolio handler returns `{ found: false }`: the static fallback's certificate registry holds only `{ found, active }` per ID and the Firestore dashboard snapshot is the signed-in student's own private data, so no honest public lookup is possible there. On static hosting a portfolio URL shows the not-found state; real portfolios are served by the Express backend.
- `src/App.tsx` — public route `/portfolio/:memberNumber`.

Verified: `bun run lint` and `bun run build` pass. Rendered smoke test (2026-11-29, headless Chromium against `bun run dev`): `/portfolio/2026418` loads real seeded data (Maya Patel, 1 active certificate) and the **Download PDF** button downloads `LifeVika-Certificate-LVK-2026-418920.pdf` with zero page errors; `/portfolio/INVALID` shows the not-found state. The course-complete dialog itself was not render-tested end to end (needs a signed-in student completing a course; verified by `tsc` + build only). Console errors in the sandbox run were only the known Google Fonts / Firestore-unreachable ones.

## Audit — the 10 biggest generated-feel issues (before)

1. Navy/gold palette (#0B1F3A / #C9972C) with hex values scattered per file.
2. ALL-CAPS mono eyebrows and "01 · HEALTHCARE" markers everywhere.
3. Fade-up-on-scroll on every section, hover-lift on every card.
4. Jargon headlines ("Measurable Mastery", "Curriculum Architecture", "Platform Integrity").
5. 679-line loader with spinning rings and shimmer, shown on every navigation.
6. Navbar with 9 crammed links, gold underline, text theme toggle.
7. Identical rounded cards with the same gold hover border.
8. Home hero with competing CTAs, metrics, and a standards strip.
9. Dashboard/Admin dense tables, mono IDs, middle-dot metadata strings.
10. No shared UI primitives — every page re-invented buttons, cards, and tags.

## Redesign changelog (grouped by file)

- `src/index.css` — Tailwind v4 `@theme` tokens per the brief (blue-600 #2563EB
  primary, slate neutrals, Plus Jakarta Sans headings / DM Sans body), shared
  classes `.btn-primary/.btn-secondary/.btn-text/.card/.input/.select/.label/.tag-*`,
  global `:focus-visible`, simple `.lv-spinner`. Note: Tailwind v4 `@apply` cannot
  reference custom component classes, so shared classes duplicate full utilities.
- `src/components/ui.tsx` (new) — Button, Tag, TrackTag, ProgressBar, EmptyState,
  Skeleton, SectionHeading.
- `src/components/Navbar.tsx` — sticky 64px, blue pill active link, icon-only theme
  toggle, search button now opens the command palette, mobile drawer. Jotform Join
  behaviour and `LifeVikaEmblem` export unchanged.
- `src/components/Footer.tsx` — dark slate, 4 columns (brand + lifevikasupport@gmail.com,
  Programs, Learn, Legal and help), thin copyright bar.
- `src/pages/HomePage.tsx` — headline "Free courses that prepare you for real work",
  one primary + one secondary CTA, hero photo + small preview card, track cards,
  popular courses with progress, real 3-step How it works, standards strip with the
  disclaimer that certificates do not replace an accredited diploma.
- `src/pages/CoursesPage.tsx` / `src/pages/ProgramPage.tsx` — catalog with search,
  track + level filters, sort (Recommended / Shortest / Newest), result count, Clear
  filters. Filters sync to the URL query string (`?track=&level=&sort=&q=`).
- `src/pages/CourseDetailPage.tsx` — two-column layout, sticky enrollment card
  (progress, Enroll/Continue, certificate checklist), lesson accordion with status
  tags, reading view max-w 68ch with progress bar, mobile sticky bottom bar,
  bookmark + notes panel, arrow-key lesson navigation.
- `src/components/LessonQuizPanel.tsx`, `QuizOptionButton.tsx`,
  `QuizBreakdownModal.tsx` — restyled; selected option is blue + check icon (not
  colour alone); quiz progress bar added. Scoring, 75% pass, and proctoring
  untouched. Fixed: certificate-download button had blue text on a blue background.
- `src/components/FlashcardDeckView.tsx` — plain copy; SM-2 grades kept as
  Again/Hard/Good/Easy with a plain-language explanation underneath (see "Not changed").
- `src/pages/DashboardPage.tsx` — Continue learning at the top of Overview, stats,
  quiz-history table, certificates restyled; lower per-enrollment block re-headed
  "Your courses"; "Saved and notes" tab lists saved lessons/notes.
- `src/pages/CertificatesPage.tsx`, `src/components/CertificateCard.tsx` — solid
  blue-700 credential band; verify form/flow unchanged; sharing added (below).
- `src/pages/AdminPage.tsx` — token/style sweep only, no structural changes.
- `src/components/LifeVikaLoader.tsx` — heavy animation replaced with a simple
  spinner/skeletons; exported names/props unchanged. Behaviour-adjacent change per
  the brief: intro auto-hide 5000ms → 1500ms, page transition 3400ms → 600ms.
- `src/components/CodingSandbox.tsx` — restyled; mono only for editor/console/code;
  `codeRunner` logic untouched.
- `src/pages/LegalPage.tsx` — sticky desktop table of contents. `src/pages/FaqPage.tsx`
  — accordion gained aria-controls/ids. `src/pages/SectionsPage.tsx` — real
  welcome/reactivated banner.
- `src/lib/courseMedia.tsx` — image fallbacks are solid tinted tiles, not navy
  gradients (the `fallbackGradient` field name was kept for compatibility).
- `src/components/CourseProgressIndicator.tsx`, `ErrorBoundary.tsx`,
  `GoogleSignInButton.tsx`, `ScrollToTopButton.tsx`, `src/pages/AboutPage.tsx`,
  `ContactPage.tsx`, `FlashcardsPage.tsx`, `JoinPage.tsx`, `QuizzesPage.tsx` —
  token/style sweep only.

## New features

### 1. Resume learning
- Files: `src/lib/resume.ts` (new), `src/components/ContinueLearningCard.tsx` (new),
  `src/pages/DashboardPage.tsx`, `src/pages/HomePage.tsx`.
- Storage: none — computed live from enrollments (`lastAccessedAt`, first lesson not
  in `completedLessonIds`).
- Test: (1) Enroll in a course and finish lesson 1. (2) Go to Home or Dashboard —
  the card points at lesson 2. (3) Finish all lessons — the card shows the
  all-caught-up state.
- Limits: "next lesson" is the first incomplete lesson; it does not remember where
  you stopped mid-lesson.

### 2. Command palette
- Files: `src/components/CommandPalette.tsx` (new), `src/lib/shortcuts.ts` (new),
  `src/components/Navbar.tsx`, `src/App.tsx`.
- Storage: recent searches (last 5) in localStorage `lifevika:recent-searches:<userId>`.
- Test: (1) Press Ctrl/Cmd+K (or the Navbar search icon) — palette opens.
  (2) Type "Python" — grouped Courses/Lessons results appear. (3) Arrow keys +
  Enter opens a result; Esc closes.
- Limits: fetches `/api/courses` once per session and caches it; no fuzzy matching.

### 3. Catalog filters (with URL sync)
- Files: `src/pages/CoursesPage.tsx`.
- Storage: none — state lives in the URL query string (`?track=&level=&sort=&q=`),
  initialised from it on load, updated with `replaceState` (no reload/scroll).
- Test: (1) On /courses, pick Business + Beginner and type a search. (2) Copy the
  URL, open it in a new tab — the same filters apply. (3) Clear filters resets
  the URL to `/courses`.
- Limits: track and search are sent to the API; level and sort filter client-side.

### 4. Streak + daily goal
- Files: `src/lib/streak.ts` (new), `src/components/StreakStrip.tsx` (new),
  `src/pages/DashboardPage.tsx`, `src/pages/CourseDetailPage.tsx`.
- Storage: quiz days derived live from `quizAttempts.submittedAt` (invalidated
  attempts excluded); lesson days in localStorage
  `lifevika:activity-days:<userId>`; goal in `lifevika:daily-goal:<userId>`.
- Test: (1) Pass a quiz — Dashboard shows today as an active day. (2) Mark a
  lesson complete — same. (3) Change the daily goal — a toast confirms it.
- Limits: lesson days are per-browser until a backend field exists; streak counts
  days ending today or yesterday.

### 5. Notes + bookmarks
- Files: `src/lib/notes.ts` (new), `src/pages/CourseDetailPage.tsx`,
  `src/pages/DashboardPage.tsx`.
- Storage: localStorage `lifevika:bookmarks:<userId>` and `lifevika:notes:<userId>`.
- Test: (1) In a lesson, bookmark it and write a note — "Saved" appears.
  (2) Dashboard → Saved and notes shows the lesson with its note. (3) Open lesson
  from the tab, then Remove it — it disappears.
- Limits: per-browser until a backend field exists; signed-out users are sent to
  sign-in for bookmarks.

### 6. Smarter quiz review
- Files: `src/components/LessonQuizPanel.tsx`, `src/components/QuizBreakdownModal.tsx`.
- Storage: none — reuses the recorded `result.breakdown`, local state only.
- Test: (1) Submit a lesson quiz with at least one wrong answer. (2) "Review missed
  questions" shows only the misses with the correct answer and explanation.
  (3) "Retry missed questions" starts a practice round labelled "Practice — this
  does not change your score or attempts".
- Limits: hidden when there are no misses or no breakdown data; practice never
  calls the submit/record APIs.

### 7. Certificate sharing
- Files: `src/components/CertificateCard.tsx`, `src/pages/CertificatesPage.tsx`.
- Storage: none — links are built from the certificate id.
- Test: (1) On a certificate, "Copy verification link" — paste it, it opens
  `/certificates?verify=<id>` and auto-verifies. (2) "Add to LinkedIn" opens
  LinkedIn's certification form prefilled with LifeVika, year/month, and cert id.
  (3) Download PDF still works as before.
- Limits: LinkedIn prefill depends on LinkedIn accepting the parameters.

### 8. Toasts
- Files: `src/components/Toast.tsx` (new), `src/App.tsx`.
- Storage: none. `showToast()` + `<ToastViewport/>` mounted app-wide, aria-live,
  auto-dismiss after 4s.
- Test: (1) Copy a certificate link — toast appears. (2) Change the daily goal —
  toast appears. (3) Save a note — toast appears on first save only.

### 9. Onboarding checklist
- Files: `src/components/OnboardingChecklist.tsx` (new), `src/pages/DashboardPage.tsx`.
- Storage: dismissal in localStorage `lifevika:onboarding-dismissed:<userId>`.
- Test: (1) New account — Dashboard shows Create account / Enroll / Finish first
  lesson / Pass first quiz. (2) Complete a step — it checks itself off.
  (3) Dismiss it — it stays hidden; completing all steps hides it too.
- Limits: steps are derived from existing dashboard data, not a separate record.

### 10. Keyboard shortcuts
- Files: `src/lib/shortcuts.ts` (new), `src/components/ShortcutsDialog.tsx` (new),
  `src/App.tsx`, `src/pages/CourseDetailPage.tsx`,
  `src/components/LessonQuizPanel.tsx`, `src/components/FlashcardDeckView.tsx`.
- Storage: none.
- Test: (1) Press `?` — the shortcuts dialog opens. (2) On a course page, ← / →
  move between lessons. (3) During a quiz, 1–4 answers the first unanswered
  question; on Flashcards, Space flips the card.
- Limits: all shortcuts are disabled while typing or while a dialog is open
  (except Ctrl/Cmd+K, which still toggles the palette). Space is not dispatched
  when a button has focus, so buttons still activate normally. FlashcardDeckView's
  own Space handler was removed in favour of the shared event so a card is not
  flipped twice.

## Things deliberately not changed (would need logic changes)

- Flashcard SM-2 grade labels (Again / Hard / Good / Easy) — renaming them would
  change what `recordFlashcardReview` receives.
- Admin data-line formatting and mono IDs / certificate IDs / code — they are data
  identifiers, not decoration.
- Quiz scoring, 75% pass mark, proctoring/lock behaviour, certificate generation
  and verification flow, Firestore sync, auth, routing, API contracts, props, and
  exported function signatures.
- Loader timing was the one behaviour-adjacent change, made per the brief
  (intro 5000ms → 1500ms, transition 3400ms → 600ms).

## Material Design 3 pass (2026-11-29)

The first redesign still read as generic, so the whole app was converted to
Material Design 3, then given M3 motion. This supersedes the brief's custom
blue/slate tokens and Plus Jakarta Sans / DM Sans. No logic changed anywhere
in this pass — same data, same features, same routes.

- **Tokens (`src/index.css`, `index.html`)** — full M3 color roles, light and
  dark (primary #0B57D0 / #A8C7FA, secondary/tertiary containers, surface
  container scale, outline, inverse surface, error), exposed as Tailwind v4
  `@theme` utilities (`bg-primary`, `text-on-surface`,
  `bg-surface-container-high`, …). Roboto 400/500/700 for all text; JetBrains
  Mono kept for code only. M3 type scale (display-large down to label-small)
  as `.type-*` classes. Elevation levels e1/e2/e3; state layers (hover 8%,
  pressed 12%); shapes — buttons full radius, chips 8px, cards 12px, dialogs
  28px, text fields 4px.
- **Shared UI (`src/components/ui.tsx`)** — Button variants are now M3
  (primary = filled, secondary = tonal, text = text, plus outlined); cards
  are elevated / filled / outlined; ProgressBar is the M3 4px linear
  indicator; EmptyState / SectionHeading / Skeleton use the type scale.
- **App bar + navigation (`src/components/Navbar.tsx`, `Footer.tsx`)** — M3
  small top app bar (surface, surface-container + e2 when scrolled), text
  buttons for desktop nav, icon buttons for search/theme/menu, modal
  navigation drawer on mobile (surface-container-low, secondary-container
  active pill, scrim). Footer on surface-container.
- **Dialogs, palette, snackbar** — CommandPalette and ShortcutsDialog are M3
  dialogs (28px, surface-container-high, e3, list-item results, chip kbd
  hints); Toast is an M3 snackbar (inverse-surface, 4px, action in
  inverse-primary); loader is an M3 circular indicator (linear rotation).
- **Pages** — every page converted: M3 search bars, filter chips with check
  icons, segmented sort controls, primary tabs with sliding indicators,
  list-item rows (56px), M3 text fields (56px, 4px radius), M3 data tables in
  Admin, flashcard as an elevated card, quiz options as selectable outlined
  cards with radio indicators, certificate cards with primary-container
  bands, scroll-to-top as an M3 FAB. Track tints stay small tags/icons only.
- **Motion** — M3 easing/duration tokens (`--md-ease-*`, `--duration-*`) and
  the real M3 patterns: fade-through page transitions (90ms out accelerated,
  210ms in decelerated + 8px rise), dialogs scale 0.8→1 emphasized-decelerate
  300ms in / accelerated 150ms out, drawer slide 300ms, snackbar slide-up,
  tab indicators slide, accordions expand with height + fade, flashcard flip
  on emphasized 300ms, quiz stage changes fade through. Buttons/cards animate
  via state layer + elevation only, never scale-on-press. `prefers-reduced-motion`
  is honoured globally (CSS rule + `MotionConfig reducedMotion="user"` +
  `useReducedMotion` in animated components).
- **Fixes found in the render check** — the indeterminate spinner rotation was
  eased (M3 rotates linearly; reverted to linear) and the mobile drawer showed
  two close buttons at once (the header menu button also turned into an X;
  it now stays a menu icon while the drawer is open).
- **Verified** — `bun run lint` and `bun run build` pass; rendered smoke test
  in headless Chromium: Home light + dark, Courses (search bar, filter chips,
  segmented sort, active nav pill), command palette with grouped results,
  mobile navigation drawer, zero horizontal overflow at 360px, zero page
  errors. Signed-in flows still verified by `tsc` + build only (no test
  account in the sandbox).
- **Known limitations** — M3 has no warning role, so amber is still used for
  "Needs review" / pending states in Admin and the cheating-alert banner.
  The 8 binary image files are still missing from the pushed
  `redesign-lifevika` branch (connector push is text-only; see above).

## Known limitations

- Dark mode, 360px, and keyboard were verified by a real rendered smoke test
  (Home, Courses, palette, theme toggle); signed-in flows (lesson completion,
  quiz submission, Dashboard tabs) were verified by `tsc` + build only, because
  the sandbox has no test account and no network access to Firebase/Google Fonts.
- New per-user data (notes, bookmarks, lesson activity days, daily goal, recent
  searches, onboarding dismissal) lives in localStorage under the `lifevika:`
  prefix, per browser, until backend fields exist. Quiz days and certificates
  already come from the server.
- `bun run build` still shows the pre-existing >500 kB chunk-size warning.
- `npm install` fails on a pre-existing peer conflict (Vite 8 wants esbuild
  ^0.27/0.28, package.json pins ^0.25); the repo uses Bun — use `bun install`,
  `bun run lint`, `bun run build`, `bun run dev`.
