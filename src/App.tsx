import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Footer } from './components/Footer';
import { CommandPalette } from './components/CommandPalette';
import { LifeVikaLoader, LifeVikaPageTransitionLoader } from './components/LifeVikaLoader';
import { Navbar } from './components/Navbar';
import { ScrollToTopButton } from './components/ScrollToTopButton';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { ToastViewport } from './components/Toast';
import { useGlobalShortcuts } from './lib/shortcuts';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AboutPage } from './pages/AboutPage';
import { AdminPage } from './pages/AdminPage';
import { CertificatesPage } from './pages/CertificatesPage';
import { ContactPage } from './pages/ContactPage';
import { CourseDetailPage } from './pages/CourseDetailPage';
import { CoursesPage } from './pages/CoursesPage';
import { DashboardPage } from './pages/DashboardPage';
import { FaqPage } from './pages/FaqPage';
import { FlashcardsPage } from './pages/FlashcardsPage';
import { GeoReviewPage } from './pages/GeoReviewPage';
import { HomePage } from './pages/HomePage';
import { LegalPage } from './pages/LegalPage';
import { PortfolioPage } from './pages/PortfolioPage';
import { PracticePage } from './pages/PracticePage';
import { ProgramPage } from './pages/ProgramPage';
import { QuizzesPage } from './pages/QuizzesPage';
import { SectionsPage } from './pages/SectionsPage';
import { WrappedPage } from './pages/WrappedPage';

function extractNormalizedPathname(path: string): string {
  const [urlPart] = path.split('#');
  const [rawPath] = urlPart.split('?');
  const base = rawPath || '/';
  return base.length > 1 ? base.replace(/\/+$/, '') : base;
}

function AppRouter() {
  useGlobalShortcuts();
  const [fullPath, setFullPath] = useState<string>(
    () => window.location.pathname + window.location.search + window.location.hash,
  );
  const lastPathnameRef = useRef<string>(extractNormalizedPathname(window.location.pathname));
  const [transition, setTransition] = useState<{
    visible: boolean;
    key: number;
    targetPath: string;
  }>({
    visible: false,
    key: 0,
    targetPath: lastPathnameRef.current,
  });

  const handleTransitionComplete = useCallback(() => {
    setTransition((prev) => (prev.visible ? { ...prev, visible: false } : prev));
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const nextFull = window.location.pathname + window.location.search + window.location.hash;
      const nextPathname = extractNormalizedPathname(nextFull);
      if (nextPathname !== lastPathnameRef.current) {
        lastPathnameRef.current = nextPathname;
        setTransition((prev) => ({
          visible: true,
          key: prev.key + 1,
          targetPath: nextPathname,
        }));
      }
      setFullPath(nextFull);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    const current = window.location.pathname + window.location.search + window.location.hash;
    const nextPathname = extractNormalizedPathname(nextPath);
    if (nextPathname !== lastPathnameRef.current) {
      lastPathnameRef.current = nextPathname;
      setTransition((prev) => ({
        visible: true,
        key: prev.key + 1,
        targetPath: nextPathname,
      }));
    }
    if (nextPath !== current) {
      window.history.pushState({}, '', nextPath);
      setFullPath(nextPath);
    }
    if (!nextPath.includes('#')) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const [urlPart, hashPart = ''] = fullPath.split('#');
  const [rawPath, searchString = ''] = urlPart.split('?');
  const rawPathname = rawPath || '/';
  const pathname = rawPathname.length > 1 ? rawPathname.replace(/\/+$/, '') : rawPathname;
  lastPathnameRef.current = pathname;
  const searchParams = new URLSearchParams(searchString);

  const renderPage = () => {
    if (pathname === '/' || pathname === '') {
      return <HomePage accountDeleted={searchParams.get('deleted') === '1'} onNavigate={navigate} />;
    }
    if (pathname === '/join') {
      return <DashboardPage initialMode="register" onNavigate={navigate} />;
    }
    if (pathname === '/sections') {
      return (
        <SectionsPage
          welcome={searchParams.get('welcome') === '1'}
          reactivated={searchParams.get('reactivated') === '1'}
          onNavigate={navigate}
        />
      );
    }
    if (pathname === '/about') {
      return <AboutPage onNavigate={navigate} />;
    }
    if (pathname === '/programs/healthcare') {
      return <ProgramPage track="healthcare" onNavigate={navigate} />;
    }
    if (pathname === '/programs/business') {
      return <ProgramPage track="business" onNavigate={navigate} />;
    }
    if (pathname === '/programs/computer-science') {
      return <ProgramPage track="computer-science" onNavigate={navigate} />;
    }
    if (pathname === '/courses') {
      return <CoursesPage onNavigate={navigate} />;
    }
    if (pathname.startsWith('/courses/')) {
      const slug = pathname.slice('/courses/'.length);
      const rawLesson = Number.parseInt(searchParams.get('lesson') || '', 10);
      const initialLessonNumber = Number.isFinite(rawLesson) && rawLesson > 0 ? rawLesson : undefined;
      return (
        <CourseDetailPage
          slug={slug}
          initialLessonNumber={initialLessonNumber}
          scrollToLessonQuiz={hashPart === 'lesson-quiz'}
          onNavigate={navigate}
        />
      );
    }
    if (pathname === '/quizzes') {
      return <QuizzesPage onNavigate={navigate} />;
    }
    if (pathname.startsWith('/quizzes/')) {
      const quizId = pathname.slice('/quizzes/'.length);
      return <QuizzesPage selectedQuizId={quizId} onNavigate={navigate} />;
    }
    if (pathname === '/flashcards') {
      return <FlashcardsPage initialCourseId={searchParams.get('course') || 'all'} onNavigate={navigate} />;
    }
    if (pathname === '/practice') {
      return (
        <PracticePage
          initialTab={searchParams.get('tab') === 'cards' ? 'cards' : 'missed'}
          onNavigate={navigate}
        />
      );
    }
    if (pathname === '/georeview') {
      return <GeoReviewPage onNavigate={navigate} />;
    }
    if (pathname === '/wrapped') {
      return <WrappedPage onNavigate={navigate} />;
    }
    if (pathname === '/certificates') {
      return <CertificatesPage onNavigate={navigate} />;
    }
    if (pathname.startsWith('/portfolio/')) {
      const memberNumber = pathname.slice('/portfolio/'.length);
      return <PortfolioPage memberNumber={memberNumber} onNavigate={navigate} />;
    }
    if (pathname === '/dashboard') {
      const modeParam = searchParams.get('mode');
      const mode =
        modeParam === 'register'
          ? 'register'
          : modeParam === 'forgot'
            ? 'forgot'
            : modeParam === 'reset'
              ? 'reset'
              : 'login';
      const resetToken = searchParams.get('token') || '';
      return <DashboardPage initialMode={mode} initialResetToken={resetToken} onNavigate={navigate} />;
    }
    if (pathname === '/admin') {
      return <AdminPage onNavigate={navigate} />;
    }
    if (pathname === '/contact') {
      return <ContactPage onNavigate={navigate} />;
    }
    if (pathname === '/faq') {
      return <FaqPage />;
    }
    if (pathname === '/privacy') {
      return <LegalPage mode="privacy" onNavigate={navigate} />;
    }
    if (pathname === '/terms') {
      return <LegalPage mode="terms" onNavigate={navigate} />;
    }
    if (pathname === '/disclaimer') {
      return <LegalPage mode="disclaimer" onNavigate={navigate} />;
    }

    return <HomePage accountDeleted={searchParams.get('deleted') === '1'} onNavigate={navigate} />;
  };

  const routeGroupKey = pathname.startsWith('/courses/')
    ? pathname
    : pathname.startsWith('/programs/')
      ? '/programs'
      : pathname || '/';

  return (
    <div className="flex min-h-screen flex-col">
      <LifeVikaLoader />
      <LifeVikaPageTransitionLoader
        visible={transition.visible}
        transitionKey={transition.key}
        targetPath={transition.targetPath}
        onComplete={handleTransitionComplete}
      />
      <Navbar currentPath={pathname} onNavigate={navigate} />
      <div className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={routeGroupKey}
            initial={{ opacity: 0, y: 8 }}
            animate={{
              opacity: 1,
              y: 0,
              transition: { duration: 0.21, ease: [0, 0, 0, 1] },
            }}
            exit={{
              opacity: 0,
              transition: { duration: 0.09, ease: [0.3, 0, 0.8, 0.15] },
            }}
          >
            {renderPage()}
          </motion.div>
        </AnimatePresence>
      </div>
      <Footer onNavigate={navigate} />
      <ScrollToTopButton threshold={500} />
      <CommandPalette onNavigate={navigate} />
      <ShortcutsDialog />
      <ToastViewport />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
