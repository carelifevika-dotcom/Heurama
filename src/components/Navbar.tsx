import { ChevronDown, Menu, Moon, Sun, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

interface NavbarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export const HEURAMA_LOGO_LIGHT_PATH = '/assets/aistudio/heurama_logo_light.png';
export const HEURAMA_LOGO_DARK_PATH = '/assets/aistudio/heurama_logo_dark.png';
export const HEURAMA_LOGO_GOLD_PATH = '/assets/aistudio/heurama_logo_gold.png';

// Keep backwards-compatible exports for any unrefactored imports
export const LIFEVIKA_LOGO_LIGHT_PATH = HEURAMA_LOGO_LIGHT_PATH;
export const LIFEVIKA_LOGO_DARK_PATH = HEURAMA_LOGO_DARK_PATH;

export function HeuramaLogo({
  className = 'h-6 w-auto',
  surface = 'auto',
  forceDark = false,
  forceLight = false,
}: {
  className?: string;
  surface?: 'auto' | 'light' | 'dark' | 'gold';
  forceDark?: boolean;
  forceLight?: boolean;
  variant?: 'badge' | 'plain';
}) {
  const resolvedSurface = forceDark ? 'dark' : forceLight ? 'light' : surface;

  if (resolvedSurface === 'gold') {
    return (
      <img
        src={HEURAMA_LOGO_GOLD_PATH}
        alt="Heurama"
        className={`object-contain select-none ${className}`}
      />
    );
  }

  if (resolvedSurface === 'dark') {
    return (
      <img
        src={HEURAMA_LOGO_DARK_PATH}
        alt="Heurama"
        className={`object-contain select-none ${className}`}
      />
    );
  }

  if (resolvedSurface === 'light') {
    return (
      <img
        src={HEURAMA_LOGO_LIGHT_PATH}
        alt="Heurama"
        className={`object-contain select-none ${className}`}
      />
    );
  }

  return (
    <span className={`relative inline-flex items-center ${className}`}>
      <img
        src={HEURAMA_LOGO_LIGHT_PATH}
        alt="Heurama"
        className="h-full w-auto object-contain select-none dark:hidden"
      />
      <img
        src={HEURAMA_LOGO_DARK_PATH}
        alt="Heurama"
        className="hidden h-full w-auto object-contain select-none dark:block"
      />
    </span>
  );
}

export const LifeVikaEmblem = HeuramaLogo;

const PROGRAM_SECTIONS = [
  { label: 'Healthcare', path: '/programs/healthcare', desc: 'Anatomy, clinical workflows & medical terms' },
  { label: 'Business', path: '/programs/business', desc: 'Strategy, finance, GAAP & leadership' },
  { label: 'Computer Science', path: '/programs/computer-science', desc: 'Python, web engineering & live code studio' },
];

export function Navbar({ currentPath, onNavigate }: NavbarProps) {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [programsOpen, setProgramsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setProgramsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleNav = (path: string) => {
    setMobileOpen(false);
    setProgramsOpen(false);
    onNavigate(path);
  };

  const isActive = (path: string) => {
    return currentPath === path || currentPath.startsWith(`${path}/`);
  };

  const isProgramsActive = currentPath.startsWith('/programs/');

  return (
    <header className="sticky top-0 z-40 border-b border-[#E4E2DC]/80 bg-[#FAF9F7]/85 backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#0D0E10]/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-5 sm:px-6 lg:px-8">
        {/* Zone 1: Seamless Blended Heurama Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('/')}
          aria-label="Heurama Home"
          className="flex shrink-0 items-center py-1 transition-opacity duration-150 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D4B483]"
        >
          <HeuramaLogo className="h-[18px] sm:h-5 w-auto" />
        </button>

        {/* Zone 2: Clean 5-Link Navigation */}
        <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-7">
          <div ref={dropdownRef} className="relative">
            <button
              type="button"
              onClick={() => setProgramsOpen((p) => !p)}
              aria-expanded={programsOpen}
              className={`relative inline-flex items-center gap-1 py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D4B483] ${
                isProgramsActive
                  ? 'text-[#111214] dark:text-[#F4F3EF]'
                  : 'text-[#4A4D55] hover:text-[#111214] dark:text-zinc-400 dark:hover:text-[#F4F3EF]'
              }`}
            >
              <span>Programs</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${programsOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
              {isProgramsActive && (
                <motion.span
                  layoutId="nav-active-underline"
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-x-0 -bottom-[19px] h-[1.5px] bg-[#111214] dark:bg-[#D4B483]"
                />
              )}
            </button>

            <AnimatePresence>
              {programsOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute left-0 top-full mt-3 w-72 overflow-hidden rounded-xl border border-[#E4E2DC] bg-white p-1.5 shadow-xl shadow-black/10 dark:border-white/[0.1] dark:bg-[#15171B] dark:shadow-black/50"
                >
                  {PROGRAM_SECTIONS.map((sec) => (
                    <button
                      key={sec.path}
                      type="button"
                      onClick={() => handleNav(sec.path)}
                      className="block w-full rounded-lg px-3.5 py-2.5 text-left transition-colors hover:bg-[#F2F1EE] dark:hover:bg-white/[0.06]"
                    >
                      <p className="font-display text-sm font-medium text-[#111214] dark:text-[#F4F3EF]">
                        {sec.label}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{sec.desc}</p>
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {[
            { label: 'Courses', path: '/courses' },
            { label: 'Flashcards', path: '/flashcards' },
            { label: 'Quizzes', path: '/quizzes' },
            { label: 'Certificates', path: '/certificates' },
          ].map((item) => {
            const active = isActive(item.path);
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => handleNav(item.path)}
                className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D4B483] ${
                  active
                    ? 'text-[#111214] dark:text-[#F4F3EF]'
                    : 'text-[#4A4D55] hover:text-[#111214] dark:text-zinc-400 dark:hover:text-[#F4F3EF]'
                }`}
              >
                {item.label}
                {active && (
                  <motion.span
                    layoutId="nav-active-underline"
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute inset-x-0 -bottom-[19px] h-[1.5px] bg-[#111214] dark:bg-[#D4B483]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme Switch & Primary Action */}
        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4E2DC] text-[#4A4D55] transition-colors hover:bg-[#F2F1EE] hover:text-[#111214] dark:border-white/[0.1] dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-[#F4F3EF] shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4B483]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {user ? (
            <button
              type="button"
              onClick={() =>
                handleNav(user.role === 'admin' || user.role === 'staff' ? '/admin' : '/dashboard')
              }
              className="hidden sm:inline-flex h-9 items-center justify-center rounded-lg bg-[#111214] px-4 text-xs font-medium text-[#F4F3EF] transition-colors hover:bg-[#272A30] dark:bg-[#F4F3EF] dark:text-[#111214] dark:hover:bg-[#E4E2DC] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4B483]"
            >
              {user.role === 'admin' || user.role === 'staff' ? 'Admin' : 'Dashboard'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('/dashboard?mode=login')}
              className="hidden sm:inline-flex h-9 items-center justify-center rounded-lg bg-[#111214] px-4 text-xs font-medium text-[#F4F3EF] transition-colors hover:bg-[#272A30] dark:bg-[#F4F3EF] dark:text-[#111214] dark:hover:bg-[#E4E2DC] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4B483]"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4E2DC] text-[#111214] lg:hidden dark:border-white/[0.1] dark:text-[#F4F3EF]"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="border-t border-[#E4E2DC] bg-[#FAF9F7] px-5 py-4 lg:hidden dark:border-white/[0.08] dark:bg-[#111214]"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col gap-0.5">
              <p className="px-2 pb-1 pt-1 text-[11px] font-medium text-zinc-500">Programs</p>
              {PROGRAM_SECTIONS.map((sec) => (
                <button
                  key={sec.path}
                  type="button"
                  onClick={() => handleNav(sec.path)}
                  className={`flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium transition-colors ${
                    isActive(sec.path)
                      ? 'bg-[#111214] text-[#F4F3EF] dark:bg-[#F4F3EF] dark:text-[#111214]'
                      : 'text-[#111214] hover:bg-[#F2F1EE] dark:text-zinc-200 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
              <p className="px-2 pb-1 pt-3 text-[11px] font-medium text-zinc-500">Academy</p>
              {[
                { label: 'Courses', path: '/courses' },
                { label: 'Flashcards', path: '/flashcards' },
                { label: 'Quizzes', path: '/quizzes' },
                { label: 'Certificates', path: '/certificates' },
                { label: 'About', path: '/about' },
                { label: 'Contact', path: '/contact' },
                { label: 'FAQ', path: '/faq' },
              ].map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleNav(item.path)}
                  className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[#111214] transition-colors hover:bg-[#F2F1EE] dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                >
                  {item.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() =>
                  handleNav(
                    user
                      ? user.role === 'admin' || user.role === 'staff'
                        ? '/admin'
                        : '/dashboard'
                      : '/dashboard?mode=login',
                  )
                }
                className="mt-3 flex min-h-[44px] items-center justify-center rounded-lg bg-[#111214] px-4 text-sm font-medium text-[#F4F3EF] dark:bg-[#F4F3EF] dark:text-[#111214]"
              >
                {user
                  ? user.role === 'admin' || user.role === 'staff'
                    ? 'Admin Portal'
                    : 'Dashboard'
                  : 'Sign In'}
              </button>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
