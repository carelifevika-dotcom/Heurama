import { useAuth } from '../context/AuthContext';
import { HeuramaLogo } from './Navbar';

interface FooterProps {
  onNavigate: (path: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const { user } = useAuth();
  const isMemberLoggedIn = user?.role === 'student';

  return (
    <footer className="border-t border-[#E4E2DC] bg-[#111214] text-zinc-300 dark:border-white/[0.08] dark:bg-[#090A0B]">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-2 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              aria-label="Heurama Home"
              className="inline-flex items-center transition-opacity hover:opacity-80"
            >
              <HeuramaLogo surface="dark" className="h-6 w-auto" />
            </button>
            <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#D4B483]">
              Knowledge Beyond Boundaries
            </p>
            <p className="max-w-sm text-sm leading-relaxed text-zinc-400">
              Independent, self-paced learning across Healthcare, Business, and Computer Science—with structured lessons, interactive practice, and an individual Verified certificate for each completed lesson.
            </p>
            <p className="text-xs text-zinc-500">
              <a
                href="mailto:lifevikasupport@gmail.com"
                className="text-zinc-300 transition-colors hover:text-[#D4B483]"
              >
                lifevikasupport@gmail.com
              </a>
            </p>
          </div>

          <div className="lg:col-span-2">
            <h2 className="text-xs font-semibold text-[#F4F3EF]">Programs</h2>
            <ul className="mt-4 space-y-2.5 text-sm text-zinc-400">
              {[
                { label: 'Healthcare', path: '/programs/healthcare' },
                { label: 'Business', path: '/programs/business' },
                { label: 'Computer Science', path: '/programs/computer-science' },
                { label: 'All Courses', path: '/courses' },
                { label: 'Flashcards', path: '/flashcards' },
              ].map((link) => (
                <li key={link.path}>
                  <button
                    type="button"
                    onClick={() => onNavigate(link.path)}
                    className="transition-colors hover:text-[#F4F3EF]"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h2 className="text-xs font-semibold text-[#F4F3EF]">Academy</h2>
            <ul className="mt-4 space-y-2.5 text-sm text-zinc-400">
              {[
                { label: 'Student Dashboard', path: '/dashboard' },
                { label: 'Assessments', path: '/quizzes' },
                { label: 'Certificates', path: '/certificates' },
                { label: 'About Heurama', path: '/about' },
                { label: 'FAQ', path: '/faq' },
                { label: 'Contact', path: '/contact' },
              ].map((link) => (
                <li key={link.path}>
                  <button
                    type="button"
                    onClick={() => onNavigate(link.path)}
                    className="transition-colors hover:text-[#F4F3EF]"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h2 className="text-xs font-semibold text-[#F4F3EF]">Policies</h2>
            <ul className="mt-4 space-y-2.5 text-sm text-zinc-400">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/privacy')}
                  className="transition-colors hover:text-[#F4F3EF]"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/terms')}
                  className="transition-colors hover:text-[#F4F3EF]"
                >
                  Terms of Use
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/disclaimer')}
                  className="transition-colors hover:text-[#F4F3EF]"
                >
                  Educational Disclaimer
                </button>
              </li>
              {!isMemberLoggedIn && (
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/admin')}
                    className="transition-colors hover:text-[#D4B483]"
                  >
                    Admin / Staff Login
                  </button>
                </li>
              )}
            </ul>
            <p className="mt-6 text-[11px] leading-relaxed text-zinc-500">
              All content is provided &ldquo;as is&rdquo; for general educational use only. Heurama is not accredited or affiliated with any government agency, board of education, or university, and assumes no responsibility or liability for outcomes, errors, or reliance on its materials or certificates.
            </p>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-3 border-t border-white/[0.08] pt-6 text-xs text-zinc-500 sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} Heurama. All rights reserved.</p>
          <p className="tracking-wide text-zinc-400">Knowledge Beyond Boundaries</p>
        </div>
      </div>
    </footer>
  );
}
