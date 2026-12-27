import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Layers,
  Lock,
  LogOut,
  Megaphone,
  Moon,
  RotateCcw,
  Settings,
  ShieldAlert,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CertificateCard } from '../components/CertificateCard';
import { CourseProgressBanner, CourseProgressRing } from '../components/CourseProgressIndicator';
import { FlashcardDeckView } from '../components/FlashcardDeckView';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { LifeVikaSectionLoader } from '../components/LifeVikaLoader';
import { LifeVikaEmblem } from '../components/Navbar';
import { QuizBreakdownModal } from '../components/QuizBreakdownModal';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { FLASHCARDS_BANK } from '../data/flashcards';
import { ApiError, apiFetch } from '../lib/api';
import { downloadCertificatePdf } from '../lib/certificatePdf';
import { isCardDue } from '../lib/spacedRepetition';
import {
  getPersonalEmailError,
  hasRequiredSignupDetails,
  isValidPhoneNumber,
} from '../lib/registrationValidation';
import {
  TRACK_LABELS,
  type Announcement,
  type Certificate,
  type Course,
  type ProgramTrack,
  type PublicUser,
  type QuizAttempt,
} from '../types';

interface DashboardPageProps {
  initialMode?: 'login' | 'register' | 'forgot' | 'reset';
  initialResetToken?: string;
  onNavigate: (path: string) => void;
}

export function DashboardPage({
  initialMode = 'login',
  initialResetToken = '',
  onNavigate,
}: DashboardPageProps) {
  const {
    user,
    token,
    loadingAuth,
    loadingDashboard,
    authError: authRestoreError,
    clearAuthError,
    dashboard,
    login,
    register,
    signInWithGoogle,
    requestPasswordReset,
    confirmPasswordReset,
    resetPasswordWithGoogle,
    logout,
    refreshDashboard,
    setSessionUser,
    dismissedLocalAnnouncementIds,
    dismissAnnouncement,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot' | 'reset'>(initialMode);
  const [tab, setTab] = useState<'overview' | 'courses' | 'flashcards' | 'quizzes' | 'certificates' | 'settings'>('overview');
  const [courses, setCourses] = useState<Course[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  // Auth form state
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [districtName, setDistrictName] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [legalPreviewDoc, setLegalPreviewDoc] = useState<'terms' | 'privacy' | null>(null);
  const [password, setPassword] = useState('');
  const [resetTokenInput, setResetTokenInput] = useState(initialResetToken);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [trackInterest, setTrackInterest] = useState<ProgramTrack>('healthcare');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [redirectCountdown, setRedirectCountdown] = useState<number | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [staticMode, setStaticMode] = useState(false);

  // Settings & profile completion state
  const [profileName, setProfileName] = useState('');
  const [profileDistrict, setProfileDistrict] = useState('');
  const [profileSchool, setProfileSchool] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileBio, setProfileBio] = useState('');
  const [profileTrack, setProfileTrack] = useState<ProgramTrack>('healthcare');
  const [completeTerms, setCompleteTerms] = useState(false);
  const [completeBusy, setCompleteBusy] = useState(false);
  const [completeErr, setCompleteErr] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [settingsErr, setSettingsErr] = useState<string | null>(null);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleteErr, setDeleteErr] = useState<string | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const deleteInputRef = useRef<HTMLInputElement | null>(null);
  const [printingCertId, setPrintingCertId] = useState<string | null>(null);
  const [claimingCourseId, setClaimingCourseId] = useState<string | null>(null);
  const [claimErr, setClaimErr] = useState<string | null>(null);
  const [reviewAttempt, setReviewAttempt] = useState<QuizAttempt | null>(null);
  const [quizStatusFilter, setQuizStatusFilter] = useState<'all' | 'passed' | 'review' | 'invalidated'>('all');
  const [quizScopeFilter, setQuizScopeFilter] = useState<'all' | 'course' | 'lesson'>('all');
  const [quizCourseFilter, setQuizCourseFilter] = useState<string>('all');

  const handleClaimFromDashboard = async (courseId: string) => {
    if (!token || claimingCourseId) return;
    setClaimingCourseId(courseId);
    setClaimErr(null);
    try {
      const res = await apiFetch<{ certificate: Certificate }>('/api/certificates/issue', {
        method: 'POST',
        token,
        body: { courseId },
      });
      await refreshDashboard();
      await downloadCertificatePdf(res.certificate);
    } catch (err) {
      setClaimErr(err instanceof Error ? err.message : 'Unable to issue certificate yet.');
    } finally {
      setClaimingCourseId(null);
    }
  };

  const handlePrintCert = (certId: string) => {
    setPrintingCertId(certId);
    document.body.classList.add('printing-certificate');
    const cleanup = () => {
      document.body.classList.remove('printing-certificate');
      setPrintingCertId(null);
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(cleanup, 1200);
    }, 80);
  };

  useEffect(() => {
    setAuthMode(initialMode);
    if (initialResetToken) {
      setResetTokenInput(initialResetToken);
    }
    setAuthError(null);
    setRedirectCountdown(null);
    if (typeof window !== 'undefined') {
      const requestedTab = new URLSearchParams(window.location.search).get('tab');
      if (
        requestedTab === 'overview' ||
        requestedTab === 'courses' ||
        requestedTab === 'flashcards' ||
        requestedTab === 'quizzes' ||
        requestedTab === 'certificates' ||
        requestedTab === 'settings'
      ) {
        setTab(requestedTab);
      }
    }
  }, [initialMode, initialResetToken]);

  useEffect(() => {
    if (redirectCountdown === null) return;
    if (redirectCountdown <= 0) {
      setRedirectCountdown(null);
      setAuthMode('login');
      setAuthError(null);
      setPassword('');
      setAuthNotice('An account with that email already exists. Please sign in below.');
      onNavigate('/dashboard?mode=login');
      return;
    }
    const timer = window.setTimeout(() => {
      setRedirectCountdown((c) => (c !== null ? c - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [redirectCountdown, onNavigate]);

  useEffect(() => {
    if (user) {
      setProfileName(user.name);
      setProfileDistrict(user.districtName || '');
      setProfileSchool(user.schoolName || '');
      setProfilePhone(user.phoneNumber || '');
      setProfileBio(user.bio || '');
      setProfileTrack(user.trackInterest);
      setCompleteTerms(Boolean(user.acceptedTermsAt));
    }
  }, [user]);

  useEffect(() => {
    Promise.all([
      apiFetch<{ staticMode?: boolean }>('/api/health').catch(() => ({ staticMode: false })),
      apiFetch<{ courses: Course[] }>('/api/courses'),
      apiFetch<{ announcements: Announcement[] }>('/api/announcements'),
    ])
      .then(([healthRes, courseRes, annRes]) => {
        setStaticMode(Boolean(healthRes?.staticMode));
        setCourses(courseRes.courses);
        setAnnouncements(annRes.announcements);
      })
      .catch(() => {});
  }, []);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setRedirectCountdown(null);

    if (authMode === 'register') {
      if (name.trim().length < 2) {
        setAuthError('Please enter your full name (at least 2 characters).');
        return;
      }
      if (districtName.trim().length < 2) {
        setAuthError('Please enter your school district name.');
        return;
      }
      if (schoolName.trim().length < 2) {
        setAuthError('Please enter your school name.');
        return;
      }
      const emailErr = getPersonalEmailError(identifier);
      if (emailErr) {
        setAuthError(emailErr);
        return;
      }
      if (!isValidPhoneNumber(phoneNumber)) {
        setAuthError('Please enter a valid phone number (10–15 digits).');
        return;
      }
      if (!acceptedTerms) {
        setAuthError('Please check the box agreeing to the Terms of Use and Privacy Policy.');
        return;
      }
    }

    setAuthBusy(true);
    try {
      if (authMode === 'register') {
        const res = await register({
          name: name.trim(),
          email: identifier.trim(),
          password,
          trackInterest,
          districtName: districtName.trim(),
          schoolName: schoolName.trim(),
          phoneNumber: phoneNumber.trim(),
          acceptedTerms,
        });
        onNavigate(res.reactivated ? '/sections?reactivated=1' : '/sections?welcome=1');
      } else {
        await login(identifier.trim(), password);
      }
    } catch (err) {
      if (
        authMode === 'register' &&
        err instanceof ApiError &&
        err.status === 409 &&
        err.data?.code === 'ACCOUNT_EXISTS'
      ) {
        setAuthError(err.message);
        setRedirectCountdown(5);
      } else {
        setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleAuth = async () => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthNotice(null);
    setRedirectCountdown(null);
    try {
      const res = await signInWithGoogle('student');
      if (res.reactivated) {
        onNavigate('/sections?reactivated=1');
      } else if (authMode === 'register') {
        onNavigate('/sections?welcome=1');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const res = await requestPasswordReset(identifier.trim());
      setAuthNotice(res.message);
      if (res.emailConfigured) {
        setAuthMode('reset');
        onNavigate('/dashboard?mode=reset');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to start password reset.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetConfirmSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    if (resetNewPassword !== resetConfirmPassword) {
      setAuthError('New password and confirmation do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await confirmPasswordReset(resetTokenInput.trim(), resetNewPassword);
      setResetTokenInput('');
      setResetNewPassword('');
      setResetConfirmPassword('');
      if (res.reactivated) {
        onNavigate('/sections?reactivated=1');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGooglePasswordReset = async () => {
    setAuthError(null);
    setAuthNotice(null);
    if (!resetNewPassword || resetNewPassword.length < 8) {
      setAuthError('Enter your desired new password (min 8 chars, letters & numbers) first, then click Verify with Google.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setAuthError('New password and confirmation do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await resetPasswordWithGoogle(resetNewPassword);
      setResetNewPassword('');
      setResetConfirmPassword('');
      if (res.reactivated) {
        onNavigate('/sections?reactivated=1');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google-verified password reset failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || settingsBusy) return;
    if (profilePhone.trim() && !isValidPhoneNumber(profilePhone)) {
      setSettingsErr('Please enter a valid phone number (10–15 digits).');
      return;
    }
    setSettingsBusy(true);
    setSettingsMsg(null);
    setSettingsErr(null);
    try {
      const res = await apiFetch<{ user: PublicUser }>('/api/auth/profile', {
        method: 'PATCH',
        token,
        body: {
          name: profileName.trim(),
          districtName: profileDistrict.trim(),
          schoolName: profileSchool.trim(),
          phoneNumber: profilePhone.trim(),
          bio: profileBio,
          trackInterest: profileTrack,
          ...(newPassword
            ? user?.hasCustomPassword === false
              ? { newPassword }
              : { currentPassword, newPassword }
            : {}),
        },
      });
      setSessionUser(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setSettingsMsg('Account settings saved.');
    } catch (err) {
      setSettingsErr(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSettingsBusy(false);
    }
  };

  const handleCompleteSignupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || completeBusy) return;
    setCompleteErr(null);
    if (profileName.trim().length < 2) {
      setCompleteErr('Please enter your full name.');
      return;
    }
    if (profileDistrict.trim().length < 2) {
      setCompleteErr('Please enter your school district name.');
      return;
    }
    if (profileSchool.trim().length < 2) {
      setCompleteErr('Please enter your school name.');
      return;
    }
    if (!isValidPhoneNumber(profilePhone)) {
      setCompleteErr('Please enter a valid phone number (10–15 digits).');
      return;
    }
    if (!completeTerms) {
      setCompleteErr('You must agree to the Terms of Use and Privacy Policy to continue.');
      return;
    }
    setCompleteBusy(true);
    try {
      const res = await apiFetch<{ user: PublicUser }>('/api/auth/profile', {
        method: 'PATCH',
        token,
        body: {
          name: profileName.trim(),
          districtName: profileDistrict.trim(),
          schoolName: profileSchool.trim(),
          phoneNumber: profilePhone.trim(),
          trackInterest: profileTrack,
          acceptedTerms: true,
        },
      });
      setSessionUser(res.user);
      onNavigate('/sections?welcome=1');
    } catch (err) {
      setCompleteErr(err instanceof Error ? err.message : 'Unable to save your details.');
    } finally {
      setCompleteBusy(false);
    }
  };

  const handleExportData = async () => {
    if (!token || exportBusy) return;
    setExportBusy(true);
    setDeleteErr(null);
    try {
      const data = await apiFetch<Record<string, unknown>>('/api/auth/export', { token });
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lifevika-account-data.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setSettingsErr(err instanceof Error ? err.message : 'Unable to export data.');
    } finally {
      setExportBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!token || deletingAccount) return;
    if (user && (user.role === 'admin' || user.role === 'staff')) {
      setDeleteErr('Staff and administrator accounts cannot be self-deleted here.');
      return;
    }
    const normalizedConfirm = deleteConfirm.trim().toUpperCase();
    if (normalizedConfirm !== 'DELETE') {
      setDeleteErr('Please type DELETE in the box above first, then click Delete My Account.');
      deleteInputRef.current?.focus();
      return;
    }
    setDeletingAccount(true);
    setDeleteErr(null);
    setSettingsErr(null);
    try {
      await apiFetch('/api/auth/account', {
        method: 'DELETE',
        token,
        body: { confirmationText: normalizedConfirm },
      });
      await logout('/?deleted=1');
    } catch (err) {
      setDeleteErr(err instanceof Error ? err.message : 'Unable to delete account right now.');
    } finally {
      setDeletingAccount(false);
    }
  };

  if (loadingAuth && !user) {
    return (
      <div className="min-h-[75vh] bg-[#FAF9F7] py-16 dark:bg-[#0D0E10]">
        <div className="mx-auto max-w-md px-4">
          <LifeVikaSectionLoader label="Restoring your Heurama account..." />
        </div>
      </div>
    );
  }

  if (!user) {
    const emailLiveError =
      authMode === 'register' && identifier.includes('@') ? getPersonalEmailError(identifier) : null;

    return (
      <div className="min-h-[75vh] bg-[#FAF9F7] py-12 dark:bg-[#0D0E10]">
        <div className={`mx-auto px-4 ${authMode === 'register' ? 'max-w-lg' : 'max-w-md'}`}>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition-colors hover:text-[#111214] dark:text-slate-300 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Homepage
          </button>

          <div className="rounded-2xl border border-[#E4E2DC] bg-white p-7 sm:p-8 shadow-sm dark:border-white/[0.08] dark:bg-[#15171B]">
            <div className="flex items-center gap-3">
              <LifeVikaEmblem className="h-10 w-auto shrink-0" />
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8C6A36] dark:text-[#D4B483]">
                  {!staticMode && (authMode === 'forgot' || authMode === 'reset')
                    ? 'Account Recovery'
                    : 'Free Student Account'}
                </p>
                <p className="font-display text-sm font-bold text-[#111214] dark:text-white">
                  Heurama · Knowledge Beyond Boundaries
                </p>
              </div>
            </div>

            {authMode !== 'forgot' && authMode !== 'reset' && (
              <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-1 dark:border-white/[0.08] dark:bg-[#0D0E10]">
                <button
                  type="button"
                  onClick={() => {
                    setRedirectCountdown(null);
                    setAuthMode('login');
                    setAuthError(null);
                    setAuthNotice(null);
                    onNavigate('/dashboard?mode=login');
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                    authMode === 'login'
                      ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                      : 'text-slate-600 hover:text-[#111214] dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRedirectCountdown(null);
                    setAuthMode('register');
                    setAuthError(null);
                    setAuthNotice(null);
                    onNavigate('/dashboard?mode=register');
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                    authMode === 'register'
                      ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                      : 'text-slate-600 hover:text-[#111214] dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  Sign Up
                </button>
              </div>
            )}

            <h1 className="mt-5 font-display text-2xl font-extrabold text-[#111214] dark:text-white">
              {authMode === 'register'
                ? 'Create Your Free Account'
                : !staticMode && (authMode === 'forgot' || authMode === 'reset')
                  ? 'Reset Your Password'
                  : 'Sign In to Heurama'}
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {authMode === 'register'
                ? 'Sign up directly inside Heurama — no external forms. Use a personal email address (not a school or district email) to unlock all courses and earn separate Verified certificates for each lesson.'
                : authMode === 'forgot' || authMode === 'reset'
                  ? 'Reset your member password either using a single-use reset code or immediately by verifying your Google email.'
                  : staticMode
                    ? 'Sign in with Google to access Healthcare, Business, and Computer Science courses, track your quiz history, and save earned certificates.'
                    : 'Sign in with your Email Address or numeric Student ID and password.'}
            </p>

            {!staticMode && (authMode === 'forgot' || authMode === 'reset') ? (
              <div className="mt-5 space-y-5">
                <div className="flex gap-1.5 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-1 dark:border-white/[0.08] dark:bg-[#0D0E10]">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('forgot');
                      setAuthError(null);
                      onNavigate('/dashboard?mode=forgot');
                    }}
                    className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      authMode === 'forgot'
                        ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                        : 'text-slate-600 hover:text-[#111214] dark:text-slate-300'
                    }`}
                  >
                    Request Reset Link
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('reset');
                      setAuthError(null);
                      onNavigate('/dashboard?mode=reset');
                    }}
                    className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      authMode === 'reset'
                        ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                        : 'text-slate-600 hover:text-[#111214] dark:text-slate-300'
                    }`}
                  >
                    Enter Reset Code / Google
                  </button>
                </div>

                {authNotice && (
                  <div
                    role="status"
                    className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                  >
                    {authNotice}
                  </div>
                )}
                {authError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                  >
                    {authError}
                  </div>
                )}

                {authMode === 'forgot' ? (
                  <form onSubmit={handleForgotSubmit} className="space-y-4">
                    <div>
                      <label htmlFor="forgot-identifier" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Email Address or Student ID
                      </label>
                      <input
                        id="forgot-identifier"
                        type="text"
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="student@example.edu or 4829103"
                        className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="h-11 w-full rounded-lg bg-[#111214] text-sm font-semibold text-white hover:bg-[#27272A] disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                    >
                      {authBusy ? 'Sending...' : 'Send Password Reset Instructions'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleResetConfirmSubmit} className="space-y-4">
                    <div>
                      <label htmlFor="reset-new-pw" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        New Password (min 8 chars, letters &amp; numbers)
                      </label>
                      <input
                        id="reset-new-pw"
                        type="password"
                        required
                        minLength={8}
                        value={resetNewPassword}
                        onChange={(e) => setResetNewPassword(e.target.value)}
                        className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>

                    <div>
                      <label htmlFor="reset-confirm-pw" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Confirm New Password
                      </label>
                      <input
                        id="reset-confirm-pw"
                        type="password"
                        required
                        minLength={8}
                        value={resetConfirmPassword}
                        onChange={(e) => setResetConfirmPassword(e.target.value)}
                        className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>

                    <div>
                      <label htmlFor="reset-token" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        One-Time Reset Code (from email or Admin support)
                      </label>
                      <input
                        id="reset-token"
                        type="text"
                        required
                        value={resetTokenInput}
                        onChange={(e) => setResetTokenInput(e.target.value)}
                        placeholder="Paste 48-character reset code"
                        className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={authBusy}
                      className="h-11 w-full rounded-lg bg-[#111214] text-sm font-semibold text-white hover:bg-[#27272A] disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                    >
                      {authBusy ? 'Updating Password...' : 'Reset Password with Code'}
                    </button>

                    <div className="flex items-center gap-3 pt-1">
                      <div className="h-px flex-1 bg-slate-200 dark:bg-white/[0.06]" />
                      <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        or reset instantly via Google
                      </span>
                      <div className="h-px flex-1 bg-slate-200 dark:bg-white/[0.06]" />
                    </div>

                    <GoogleSignInButton
                      label={authBusy ? 'Verifying Google...' : 'Verify with Google & Set New Password'}
                      disabled={authBusy}
                      onClick={handleGooglePasswordReset}
                    />
                  </form>
                )}

                {authMode === 'forgot' && (
                  <div className="space-y-3 border-t border-[#E4E2DC] pt-4 dark:border-white/[0.08]">
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Signed up with a Google email? Set a new password right away by switching to{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('reset');
                          setAuthError(null);
                          onNavigate('/dashboard?mode=reset');
                        }}
                        className="font-semibold text-[#111214] underline dark:text-[#D4B483]"
                      >
                        Enter Reset Code / Google
                      </button>
                      .
                    </p>
                  </div>
                )}

                <p className="pt-1 text-center text-xs text-slate-500 dark:text-slate-400">
                  Remembered your password?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setAuthError(null);
                      setAuthNotice(null);
                      onNavigate('/dashboard?mode=login');
                    }}
                    className="font-semibold text-[#111214] underline dark:text-[#D4B483]"
                  >
                    Back to Sign In
                  </button>
                </p>
              </div>
            ) : (
              <>
                {(authError || authRestoreError) && (
                  <div
                    role="alert"
                    className="mt-4 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                  >
                    <p>{authError || authRestoreError}</p>
                    {authRestoreError && !authError && (
                      <button
                        type="button"
                        onClick={clearAuthError}
                        className="mt-1 font-semibold underline"
                      >
                        Dismiss
                      </button>
                    )}
                  </div>
                )}

                <div className="mt-5">
                  <GoogleSignInButton
                    label={authBusy ? 'Connecting to Google...' : 'Continue with Google'}
                    disabled={authBusy}
                    onClick={handleGoogleAuth}
                  />
                  {staticMode ? (
                    <div className="mt-4 rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] px-4 py-3 text-xs leading-relaxed text-slate-600 dark:border-white/[0.08] dark:bg-[#0D0E10] dark:text-slate-300">
                      {authMode === 'register'
                        ? 'Continue with a personal Google account, then complete your required district, school, phone number, and Terms acceptance right here on the next step.'
                        : 'Google Sign-In automatically restores your saved courses, quiz history, and earned certificates.'}
                    </div>
                  ) : (
                    <div className="my-4 flex items-center gap-3">
                      <div className="h-px flex-1 bg-slate-200 dark:bg-white/[0.06]" />
                      <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        or {authMode === 'register' ? 'sign up with personal email' : 'sign in with Email / Student ID'}
                      </span>
                      <div className="h-px flex-1 bg-slate-200 dark:bg-white/[0.06]" />
                    </div>
                  )}
                </div>

                {!staticMode && (
                <form onSubmit={handleAuthSubmit} className="space-y-4">
                  {authMode === 'register' && (
                    <div>
                      <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Full Name <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={100}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Alex Rivera"
                        className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>
                  )}

                  {authMode === 'register' && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label htmlFor="auth-district" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            School District <span className="text-rose-600">*</span>
                          </label>
                          <input
                            id="auth-district"
                            type="text"
                            required
                            minLength={2}
                            maxLength={140}
                            value={districtName}
                            onChange={(e) => setDistrictName(e.target.value)}
                            placeholder="District name or HVS"
                            className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                          />
                        </div>
                        <div>
                          <label htmlFor="auth-school" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            School Attending <span className="text-rose-600">*</span>
                          </label>
                          <input
                            id="auth-school"
                            type="text"
                            required
                            minLength={2}
                            maxLength={140}
                            value={schoolName}
                            onChange={(e) => setSchoolName(e.target.value)}
                            placeholder="School name or HVS"
                            className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Type <span className="font-mono font-semibold text-[#111214] dark:text-[#D4B483]">&ldquo;HVS&rdquo;</span> if homeschooled or attending a virtual school.
                      </p>
                    </div>
                  )}

                  <div>
                    <label htmlFor="auth-identifier" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      {authMode === 'register' ? (
                        <>
                          Personal Email Address <span className="text-rose-600">*</span>
                        </>
                      ) : (
                        'Email Address or Student ID'
                      )}
                    </label>
                    <input
                      id="auth-identifier"
                      type={authMode === 'register' ? 'email' : 'text'}
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={authMode === 'register' ? 'you@gmail.com' : 'you@gmail.com or 4829103'}
                      className={`mt-1 h-11 w-full rounded-lg border bg-white px-3 text-sm text-slate-900 focus:outline-none dark:bg-[#0D0E10] dark:text-white ${
                        emailLiveError
                          ? 'border-rose-400 focus:border-rose-500 dark:border-rose-600'
                          : 'border-[#D4D1C9] focus:border-[#8C6A36] dark:border-white/15'
                      }`}
                    />
                    {authMode === 'register' && (
                      <p
                        className={`mt-1 text-[11px] ${
                          emailLiveError
                            ? 'font-medium text-rose-700 dark:text-rose-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {emailLiveError || 'Personal email only (Gmail, Yahoo, Outlook, iCloud, etc.) — school or district emails are not allowed.'}
                      </p>
                    )}
                  </div>

                  {authMode === 'register' && (
                    <div>
                      <label htmlFor="auth-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Phone Number <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="auth-phone"
                        type="tel"
                        required
                        maxLength={30}
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="(555) 123-4567"
                        className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Password (min 8 chars, letters &amp; numbers) {authMode === 'register' && <span className="text-rose-600">*</span>}
                      </label>
                      {authMode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('forgot');
                            setAuthError(null);
                            setAuthNotice(null);
                            onNavigate('/dashboard?mode=forgot');
                          }}
                          className="text-xs font-semibold text-[#8C6A36] hover:underline dark:text-[#D4B483]"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                    />
                  </div>

                  {authMode === 'register' && (
                    <div>
                      <label htmlFor="auth-track" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Starting Section <span className="text-rose-600">*</span>
                      </label>
                      <select
                        id="auth-track"
                        value={trackInterest}
                        onChange={(e) => setTrackInterest(e.target.value as ProgramTrack)}
                        className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      >
                        <option value="healthcare">Healthcare</option>
                        <option value="business">Business</option>
                        <option value="computer-science">Computer Science</option>
                      </select>
                    </div>
                  )}

                  {authMode === 'register' && (
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] px-3.5 py-3 text-xs leading-relaxed text-slate-700 dark:border-white/[0.08] dark:bg-[#0D0E10] dark:text-slate-300">
                      <input
                        id="auth-terms"
                        type="checkbox"
                        required
                        checked={acceptedTerms}
                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#D4D1C9] accent-[#8C6A36]"
                      />
                      <span>
                        I have read and agree to the{' '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            setLegalPreviewDoc('terms');
                          }}
                          className="font-semibold text-[#111214] underline dark:text-[#D4B483]"
                        >
                          Terms of Use
                        </button>{' '}
                        and{' '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            setLegalPreviewDoc('privacy');
                          }}
                          className="font-semibold text-[#111214] underline dark:text-[#D4B483]"
                        >
                          Privacy Policy
                        </button>
                        , and I confirm I am registering with a personal email address.
                      </span>
                    </label>
                  )}

                  {authNotice && (
                    <div
                      role="status"
                      className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                    >
                      {authNotice}
                    </div>
                  )}

                  {authError && (
                    <div
                      role="alert"
                      className="space-y-2 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                    >
                      <p>{authError}</p>
                      {redirectCountdown !== null && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rose-200 pt-2 dark:border-rose-800">
                          <span className="font-mono font-semibold tabular-nums">
                            Redirecting to Sign In in {redirectCountdown}s...
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setRedirectCountdown(null);
                              setAuthMode('login');
                              setAuthError(null);
                              setPassword('');
                              setAuthNotice('An account with that email already exists. Please sign in below.');
                              onNavigate('/dashboard?mode=login');
                            }}
                            className="font-semibold underline text-[#111214] dark:text-[#D4B483]"
                          >
                            Go to Sign In Now
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="h-11 w-full rounded-lg bg-[#111214] text-sm font-semibold text-white hover:bg-[#27272A] disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                  >
                    {authBusy
                      ? 'Please wait...'
                      : authMode === 'register'
                        ? 'Create Account'
                        : 'Sign In'}
                  </button>

                  {authMode === 'register' ? (
                    <p className="pt-1 text-center text-xs text-slate-500 dark:text-slate-400">
                      Already have an active account?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setRedirectCountdown(null);
                          setAuthMode('login');
                          setAuthError(null);
                          onNavigate('/dashboard?mode=login');
                        }}
                        className="font-semibold text-[#111214] underline dark:text-[#D4B483]"
                      >
                        Sign In
                      </button>
                    </p>
                  ) : (
                    <p className="pt-1 text-center text-xs text-slate-500 dark:text-slate-400">
                      New to Heurama?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setRedirectCountdown(null);
                          setAuthMode('register');
                          setAuthError(null);
                          onNavigate('/dashboard?mode=register');
                        }}
                        className="font-semibold text-[#111214] underline dark:text-[#D4B483]"
                      >
                        Create a free account
                      </button>
                    </p>
                  )}
                </form>
                )}
              </>
            )}
          </div>
        </div>

        {legalPreviewDoc && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="legal-preview-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => setLegalPreviewDoc(null)}
          >
            <div
              className="max-h-[82vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E4E2DC] bg-white p-6 shadow-2xl dark:border-white/[0.1] dark:bg-[#15171B]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4 border-b border-[#E4E2DC] pb-3 dark:border-white/[0.08]">
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8C6A36] dark:text-[#D4B483]">
                    Heurama Policies
                  </p>
                  <h2 id="legal-preview-title" className="mt-1 font-display text-lg font-bold text-[#111214] dark:text-white">
                    {legalPreviewDoc === 'terms' ? 'Terms of Use' : 'Privacy Policy'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setLegalPreviewDoc(null)}
                  aria-label="Close policy preview"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-[#F2F1EE] hover:text-[#111214] dark:hover:bg-white/[0.06] dark:hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {legalPreviewDoc === 'terms' ? (
                <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  <p>Heurama provides free, self-paced, non-accredited educational materials for independent learning. Content is not endorsed by or affiliated with any Board of Education, school district, or licensing agency.</p>
                  <p>All courses, quizzes, coding tools, and certificates are provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without warranties of any kind. Heurama does not take responsibility or assume liability for educational outcomes, grades, admissions, employment decisions, or third-party reliance on certificates.</p>
                  <p>Learners agree to use a personal email address (not a school or district email), provide accurate registration details, and follow academic integrity rules during assessments.</p>
                </div>
              ) : (
                <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  <p>Heurama collects your full name, school district, school name, personal email address, and phone number to maintain your account, support certificate issuance, and prevent duplicate or restricted school-email accounts.</p>
                  <p>We do not sell personal data to third parties. Course progress, quiz attempts, and certificates are stored securely for your account and visible only to you and authorized Heurama administrators.</p>
                  <p>You can export your account data or deactivate your account anytime from Account Settings.</p>
                </div>
              )}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E2DC] pt-4 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => {
                    const target = legalPreviewDoc === 'terms' ? '/terms' : '/privacy';
                    setLegalPreviewDoc(null);
                    onNavigate(target);
                  }}
                  className="text-xs font-semibold text-[#8C6A36] underline dark:text-[#D4B483]"
                >
                  Open full page
                </button>
                <button
                  type="button"
                  onClick={() => setLegalPreviewDoc(null)}
                  className="h-9 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                >
                  Done Reading
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (user.role === 'student' && !hasRequiredSignupDetails(user)) {
    const emailNotice = getPersonalEmailError(user.email);
    return (
      <div className="min-h-[75vh] bg-[#FAF9F7] py-12 dark:bg-[#0D0E10]">
        <div className="mx-auto max-w-lg px-4">
          <div className="rounded-2xl border border-[#E4E2DC] bg-white p-7 sm:p-8 shadow-sm dark:border-white/[0.08] dark:bg-[#15171B]">
            <div className="flex items-center gap-3">
              <LifeVikaEmblem className="h-10 w-auto shrink-0" />
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8C6A36] dark:text-[#D4B483]">
                  Required Registration Step
                </p>
                <p className="font-display text-sm font-bold text-[#111214] dark:text-white">
                  Heurama · Knowledge Beyond Boundaries
                </p>
              </div>
            </div>
            <h1 className="mt-4 font-display text-2xl font-extrabold text-[#111214] dark:text-white">
              Complete Your Account Details
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Before entering courses, please provide your school district, school name, phone number, and accept the Terms of Use and Privacy Policy.
            </p>

            {emailNotice && (
              <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                <p className="font-semibold">Personal email required</p>
                <p className="mt-1">
                  You signed in with <span className="font-mono">{user.email}</span>, which appears to be a school or district email. Please sign out and register using a personal email address (e.g., Gmail, Yahoo, Outlook, iCloud).
                </p>
                <button
                  type="button"
                  onClick={() => void logout('/dashboard?mode=register')}
                  className="mt-2 inline-flex h-8 items-center rounded-md bg-amber-900 px-3 text-[11px] font-semibold text-white dark:bg-amber-300 dark:text-[#0D0E10]"
                >
                  Sign Out &amp; Use Personal Email
                </button>
              </div>
            )}

            <form onSubmit={handleCompleteSignupSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="comp-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Full Name <span className="text-rose-600">*</span>
                </label>
                <input
                  id="comp-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="comp-district" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      School District <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="comp-district"
                      type="text"
                      required
                      minLength={2}
                      maxLength={140}
                      value={profileDistrict}
                      onChange={(e) => setProfileDistrict(e.target.value)}
                      placeholder="District name or HVS"
                      className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="comp-school" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      School Attending <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="comp-school"
                      type="text"
                      required
                      minLength={2}
                      maxLength={140}
                      value={profileSchool}
                      onChange={(e) => setProfileSchool(e.target.value)}
                      placeholder="School name or HVS"
                      className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Type <span className="font-mono font-semibold text-[#111214] dark:text-[#D4B483]">&ldquo;HVS&rdquo;</span> if homeschooled or attending a virtual school.
                </p>
              </div>

              <div>
                <label htmlFor="comp-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Phone Number <span className="text-rose-600">*</span>
                </label>
                <input
                  id="comp-phone"
                  type="tel"
                  required
                  maxLength={30}
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="(555) 123-4567"
                  className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="comp-track" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Starting Section
                </label>
                <select
                  id="comp-track"
                  value={profileTrack}
                  onChange={(e) => setProfileTrack(e.target.value as ProgramTrack)}
                  className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                >
                  <option value="healthcare">Healthcare</option>
                  <option value="business">Business</option>
                  <option value="computer-science">Computer Science</option>
                </select>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] px-3.5 py-3 text-xs leading-relaxed text-slate-700 dark:border-white/[0.08] dark:bg-[#0D0E10] dark:text-slate-300">
                <input
                  id="comp-terms"
                  type="checkbox"
                  required
                  checked={completeTerms}
                  onChange={(e) => setCompleteTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#D4D1C9] accent-[#8C6A36]"
                />
                <span>
                  I have read and agree to the{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setLegalPreviewDoc('terms');
                    }}
                    className="font-semibold text-[#111214] underline dark:text-[#D4B483]"
                  >
                    Terms of Use
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setLegalPreviewDoc('privacy');
                    }}
                    className="font-semibold text-[#111214] underline dark:text-[#D4B483]"
                  >
                    Privacy Policy
                  </button>
                  .
                </span>
              </label>

              {completeErr && (
                <p role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                  {completeErr}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={completeBusy || Boolean(emailNotice)}
                  className="h-11 flex-1 rounded-lg bg-[#111214] text-sm font-semibold text-white hover:bg-[#27272A] disabled:opacity-50 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                >
                  {completeBusy ? 'Saving...' : 'Save & Continue to Heurama'}
                </button>
                <button
                  type="button"
                  onClick={() => void logout('/')}
                  className="h-11 rounded-lg border border-[#D4D1C9] px-4 text-xs font-semibold text-slate-700 hover:bg-[#FAF9F7] dark:border-white/15 dark:text-slate-300"
                >
                  Sign Out
                </button>
              </div>
            </form>
          </div>
        </div>

        {legalPreviewDoc && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="comp-legal-preview-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => setLegalPreviewDoc(null)}
          >
            <div
              className="max-h-[82vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E4E2DC] bg-white p-6 shadow-2xl dark:border-white/[0.1] dark:bg-[#15171B]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4 border-b border-[#E4E2DC] pb-3 dark:border-white/[0.08]">
                <h2 id="comp-legal-preview-title" className="font-display text-lg font-bold text-[#111214] dark:text-white">
                  {legalPreviewDoc === 'terms' ? 'Terms of Use' : 'Privacy Policy'}
                </h2>
                <button
                  type="button"
                  onClick={() => setLegalPreviewDoc(null)}
                  aria-label="Close policy preview"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-[#F2F1EE] dark:hover:bg-white/[0.06]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {legalPreviewDoc === 'terms' ? (
                <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  <p>Heurama provides free, self-paced, non-accredited educational materials for independent learning. Content is not endorsed by or affiliated with any Board of Education, school district, or licensing agency.</p>
                  <p>All courses, quizzes, coding tools, and certificates are provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without warranties of any kind. Heurama does not take responsibility or assume liability for educational outcomes, grades, admissions, employment decisions, or third-party reliance on certificates.</p>
                </div>
              ) : (
                <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  <p>Heurama collects your full name, school district, school name, personal email address, and phone number to maintain your account and support certificate records.</p>
                  <p>We do not sell personal data to third parties. You can export your data or deactivate your account anytime from Account Settings.</p>
                </div>
              )}
              <div className="mt-5 flex justify-end border-t border-[#E4E2DC] pt-4 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setLegalPreviewDoc(null)}
                  className="h-9 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const totalCompletedLessons = dashboard.enrollments.reduce((sum, e) => sum + e.completedLessonIds.length, 0);
  const avgQuizScore =
    dashboard.quizAttempts.length > 0
      ? Math.round(
          dashboard.quizAttempts.reduce((sum, a) => sum + a.scorePercent, 0) / dashboard.quizAttempts.length,
        )
      : 0;

  const activeLocks = dashboard.quizLocks.filter((l) => l.status === 'locked');
  const dismissedSet = new Set([
    ...dismissedLocalAnnouncementIds,
    ...(user.dismissedAnnouncementIds || []),
  ]);
  const activeAnnouncements = announcements.filter((a) => !dismissedSet.has(a.id));

  const formatAttemptDateTime = (iso: string) => {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return 'Date unavailable';
    return dt.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const resolveQuizAttemptMeta = (att: QuizAttempt) => {
    const course = courses.find((c) => c.id === att.courseId);
    const isLesson = att.scope === 'lesson' || att.quizId.startsWith('lquiz-');
    const lessonIdx = course
      ? course.lessons.findIndex((l) => l.id === att.lessonId || l.lessonQuizId === att.quizId)
      : -1;
    const lesson = lessonIdx >= 0 && course ? course.lessons[lessonIdx] : undefined;
    const fallbackTitle = isLesson
      ? att.lessonTitle
        ? `Lesson Quiz: ${att.lessonTitle}`
        : lesson
          ? `Lesson Quiz: ${lesson.title}`
          : att.quizId
      : course
        ? `${course.title} Mastery Exam`
        : att.quizId;
    const title = att.quizTitle || fallbackTitle;
    const targetUrl =
      isLesson && course && lessonIdx >= 0
        ? `/courses/${course.slug}?lesson=${lessonIdx + 1}#lesson-quiz`
        : `/quizzes/${att.quizId}`;
    const isLocked = dashboard.quizLocks.some(
      (l) =>
        l.status === 'locked' &&
        (l.quizId === att.quizId || (att.lessonId && l.courseId === att.courseId && l.lessonId === att.lessonId)),
    );
    return {
      title,
      course,
      courseTitle: course?.title || 'Heurama Curriculum',
      scopeLabel: isLesson ? 'Lesson Quiz' : 'Course Mastery',
      targetUrl,
      isLocked,
    };
  };

  const sortedAttempts = [...dashboard.quizAttempts].sort(
    (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime(),
  );
  const passedAttemptsCount = sortedAttempts.filter((a) => a.passed && !a.invalidated).length;
  const bestQuizScore =
    sortedAttempts.length > 0 ? Math.max(...sortedAttempts.map((a) => a.scorePercent)) : 0;
  const attemptCourseIds = Array.from(new Set(sortedAttempts.map((a) => a.courseId))).filter(Boolean);
  const filteredQuizAttempts = sortedAttempts.filter((att) => {
    if (quizStatusFilter === 'passed' && (!att.passed || att.invalidated)) return false;
    if (quizStatusFilter === 'review' && (att.passed || att.invalidated)) return false;
    if (quizStatusFilter === 'invalidated' && !att.invalidated) return false;
    const isLesson = att.scope === 'lesson' || att.quizId.startsWith('lquiz-');
    if (quizScopeFilter === 'lesson' && !isLesson) return false;
    if (quizScopeFilter === 'course' && isLesson) return false;
    if (quizCourseFilter !== 'all' && att.courseId !== quizCourseFilter) return false;
    return true;
  });
  const activeReviewMeta = reviewAttempt ? resolveQuizAttemptMeta(reviewAttempt) : null;

  return (
    <div className="min-h-[75vh] bg-[#FAF9F7] py-10 dark:bg-[#0D0E10]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E4E2DC] pb-6 sm:flex-row sm:items-center dark:border-white/[0.08]">
          <div>
            <p className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
              Student ID:{' '}
              <span className="font-mono font-semibold text-[#111214] dark:text-[#D4B483]">
                {user.memberNumber}
              </span>{' '}
              · Sections:{' '}
              {(user.selectedSections && user.selectedSections.length > 0
                ? user.selectedSections
                : [user.trackInterest]
              )
                .map((s) => TRACK_LABELS[s])
                .join(', ')}
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-[#111214] sm:text-3xl dark:text-white">
              Welcome back, {user.name}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/sections')}
              className="inline-flex h-10 items-center rounded-lg border border-[#D4D1C9] bg-white px-4 text-xs font-semibold text-[#111214] hover:bg-slate-100 dark:border-white/15 dark:bg-[#15171B] dark:text-slate-200"
            >
              My Sections
            </button>
            {(user.role === 'admin' || user.role === 'staff') && (
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className="inline-flex h-10 items-center rounded-lg border border-[#8C6A36] px-4 text-xs font-semibold text-[#111214] dark:text-[#D4B483]"
              >
                Admin / Staff Portal
              </button>
            )}
            <button
              type="button"
              onClick={() => void logout('/')}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#D4D1C9] bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-[#15171B] dark:text-slate-200"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Locked Quizzes Alert Banner */}
        {activeLocks.length > 0 && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-rose-300 bg-rose-50 p-5 dark:border-rose-800 dark:bg-rose-950/50"
          >
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-400" aria-hidden="true" />
              <div>
                <h2 className="font-display text-sm font-bold text-rose-900 dark:text-rose-200">
                  Quiz Access Locked ({activeLocks.length})
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-rose-800 dark:text-rose-300">
                  The following quiz(zes) are currently locked due to an academic integrity violation:{' '}
                  <strong>{activeLocks.map((l) => l.quizTitle).join(', ')}</strong>. An administrator must review and unlock access before you can retry or earn a certificate. Contact{' '}
                  <a href="mailto:lifevikasupport@gmail.com" className="font-semibold underline">
                    lifevikasupport@gmail.com
                  </a>{' '}
                  to request review.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Dismissible Public Announcements for Members */}
        {activeAnnouncements.length > 0 && (
          <div className="mt-6 space-y-2.5">
            {activeAnnouncements.slice(0, 2).map((ann) => (
              <div
                key={ann.id}
                className="flex items-start justify-between gap-4 rounded-xl border border-[#8C6A36]/40 bg-white p-4 dark:border-[#D4B483]/30 dark:bg-[#15171B]"
              >
                <div className="flex items-start gap-3">
                  <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold text-[#8C6A36] dark:text-[#D4B483]">
                      {ann.category} Announcement · {ann.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{ann.body}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissAnnouncement(ann.id)}
                  aria-label={`Dismiss ${ann.title}`}
                  title="Dismiss announcement"
                  className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Dismiss
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Navigation Tabs */}
        {(() => {
          const flashcardReviews = dashboard.flashcardReviews || [];
          const dueScheduledCount = flashcardReviews.filter((r) => isCardDue(r)).length;
          return (
            <div className="mt-6 flex flex-wrap gap-1.5 rounded-lg border border-[#E4E2DC] bg-white p-1 w-fit dark:border-white/[0.08] dark:bg-[#15171B]">
              {(
                [
                  ['overview', 'Overview'],
                  ['courses', 'Enrolled Courses'],
                  ['flashcards', dueScheduledCount > 0 ? `Flashcards (${dueScheduledCount} due)` : 'Flashcards'],
                  ['quizzes', 'Quiz History'],
                  ['certificates', 'Certificates'],
                  ['settings', 'Account Settings'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    tab === id
                      ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                      : 'text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          );
        })()}

        {loadingDashboard && dashboard.enrollments.length === 0 && dashboard.quizAttempts.length === 0 && (
          <div className="mt-6">
            <LifeVikaSectionLoader label="Syncing your courses, quiz history & certificates..." showSkeletonCards={false} />
          </div>
        )}

        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
        {tab === 'overview' && (
          <div className="mt-8 space-y-8">
            <div className="grid grid-cols-2 divide-y divide-[#E4E2DC] overflow-hidden rounded-xl border border-[#E4E2DC] bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0 dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#15171B]">
              <div className="p-5">
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Enrolled Courses
                </p>
                <p className="mt-1.5 font-display text-2xl font-extrabold text-[#111214] tabular-nums dark:text-white">
                  {dashboard.enrollments.length}
                </p>
              </div>
              <div className="p-5">
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Lessons Completed
                </p>
                <p className="mt-1.5 font-display text-2xl font-extrabold text-[#111214] tabular-nums dark:text-white">
                  {totalCompletedLessons}
                </p>
              </div>
              <div className="p-5">
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Average Quiz Score
                </p>
                <p className="mt-1.5 font-display text-2xl font-extrabold text-[#111214] tabular-nums dark:text-white">
                  {avgQuizScore}%
                </p>
              </div>
              <div className="p-5">
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Earned Certificates
                </p>
                <p className="mt-1.5 font-display text-2xl font-extrabold text-[#111214] tabular-nums dark:text-white">
                  {dashboard.certificates.filter((c) => c.status === 'active').length}
                </p>
              </div>
            </div>

            {claimErr && (
              <div
                role="alert"
                className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
              >
                {claimErr}
              </div>
            )}

            {/* Earned Certificate Ready Spotlight */}
            {dashboard.certificates.filter((c) => c.status === 'active').length > 0 && (
              <div className="rounded-xl border border-[#8C6A36]/55 bg-[#FAF7EF] p-6 dark:border-[#D4B483]/40 dark:bg-[#15171B]">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <Award className="mt-0.5 h-6 w-6 shrink-0 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                    <div>
                      <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                        Verified Credentials Ready
                      </p>
                      <h2 className="mt-0.5 font-display text-lg font-bold text-[#111214] dark:text-white">
                        Your Earned Heurama Certificates
                      </h2>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        Download official PDF copies or print your verified certificates anytime.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('certificates')}
                    className="inline-flex h-10 items-center rounded-lg border border-[#D4D1C9] bg-white px-4 text-xs font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  >
                    View All Certificates
                  </button>
                </div>

                <div className="mt-4 space-y-2.5">
                  {dashboard.certificates
                    .filter((c) => c.status === 'active')
                    .map((cert) => (
                      <div
                        key={cert.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E4E2DC] bg-white p-4 dark:border-white/[0.08] dark:bg-[#0D0E10]"
                      >
                        <div>
                          <p className="font-mono text-xs font-semibold text-[#8C6A36] dark:text-[#D4B483]">
                            {cert.certificateScope === 'lesson' ? 'Lesson Certificate' : 'Course Certificate'} · {TRACK_LABELS[cert.track]} · Verified
                          </p>
                          <p className="mt-0.5 font-display text-sm font-bold text-[#111214] dark:text-white">
                            {cert.certificateScope === 'lesson' && cert.lessonTitle
                              ? cert.lessonTitle
                              : cert.courseTitle}
                          </p>
                          {cert.certificateScope === 'lesson' && (
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {cert.courseTitle}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void downloadCertificatePdf(cert)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#111214] px-3.5 text-xs font-semibold text-white hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            Download PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigate('/certificates')}
                            className="inline-flex h-9 items-center rounded-lg border border-[#D4D1C9] bg-white px-3.5 text-xs font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:bg-[#15171B] dark:text-white"
                          >
                            View &amp; Print
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Selected Sections Quick Jump */}
            {dashboard.codingSubmissions.length > 0 && (
              <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
                <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                  Admin-Graded Coding Labs &amp; Coding Exams
                </h2>
                <div className="mt-3 space-y-2.5">
                  {dashboard.codingSubmissions.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-4 text-xs dark:border-white/[0.08] dark:bg-[#0D0E10]"
                    >
                      <div>
                        <p className="font-display text-sm font-bold text-[#111214] dark:text-white">
                          {sub.exerciseTitle} ({sub.courseTitle})
                        </p>
                        <p className="mt-0.5 text-slate-500 tabular-nums dark:text-slate-400">
                          Submitted {new Date(sub.submittedAt).toLocaleString('en-US')}
                          {typeof sub.scorePercent === 'number' ? ` · Admin Grade: ${sub.scorePercent}%` : ''}
                        </p>
                        {sub.adminFeedback && (
                          <p className="mt-1 text-slate-700 dark:text-slate-300">Admin Feedback: {sub.adminFeedback}</p>
                        )}
                      </div>
                      <span
                        className={`font-semibold ${
                          sub.status === 'passed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : sub.status === 'revision_requested'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {sub.status === 'passed'
                          ? 'Passed (Approved)'
                          : sub.status === 'revision_requested'
                            ? 'Revision Requested'
                            : 'Pending Admin Grading'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Spaced Repetition Flashcards Quick Card */}
            {(() => {
              const reviews = dashboard.flashcardReviews || [];
              const dueCount = reviews.filter((r) => isCardDue(r)).length;
              const masteredCount = reviews.filter((r) => r.intervalDays >= 6).length;
              return (
                <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <Layers className="mt-0.5 h-5 w-5 shrink-0 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                      <div>
                        <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                          Digital Flashcards &amp; Spaced Repetition
                        </h2>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          {reviews.length} of {FLASHCARDS_BANK.length} cards practiced · {dueCount} due for scheduled review · {masteredCount} mastered
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('flashcards')}
                        className="inline-flex h-10 items-center rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                      >
                        Practice Flashcards
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('/flashcards')}
                        className="inline-flex h-10 items-center rounded-lg border border-[#D4D1C9] bg-white px-4 text-xs font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      >
                        Open Study Page
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                  Your Selected Sections
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('/sections')}
                  className="text-xs font-semibold text-[#8C6A36] hover:underline dark:text-[#D4B483]"
                >
                  Change Sections
                </button>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                {(user.selectedSections && user.selectedSections.length > 0
                  ? user.selectedSections
                  : [user.trackInterest]
                ).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onNavigate(`/programs/${sec}`)}
                    className="inline-flex h-10 items-center rounded-lg border border-[#D4D1C9] bg-[#FAF9F7] px-4 text-xs font-semibold text-[#111214] hover:border-[#8C6A36] dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  >
                    Open {TRACK_LABELS[sec]} Section
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">Continue Learning</h2>
              {dashboard.enrollments.length === 0 ? (
                <div className="mt-4">
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    You haven&apos;t enrolled in a course yet. Browse Healthcare, Business, or Computer Science to start tracking progress.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('/courses')}
                    className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                  >
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                    Browse Courses
                  </button>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {dashboard.enrollments.map((enr) => {
                    const course = courses.find((c) => c.id === enr.courseId);
                    if (!course) return null;
                    const lessonQuizzesPassedCount = (enr.completedLessonQuizIds || []).length;
                    const pct = Math.round((enr.completedLessonIds.length / course.lessons.length) * 100);
                    const cert = dashboard.certificates.find(
                      (c) => c.courseId === course.id && c.status === 'active',
                    );
                    const masteryPassed = dashboard.quizAttempts.some(
                      (a) => a.quizId === course.quizId && a.passed && !a.invalidated,
                    );
                    const allLessonsAndQuizzesDone =
                      enr.completedLessonIds.length >= course.lessons.length &&
                      lessonQuizzesPassedCount >= course.lessons.length;

                    return (
                      <div
                        key={enr.id}
                        className="flex flex-col justify-between gap-4 rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-4 sm:flex-row sm:items-center dark:border-white/[0.08] dark:bg-[#0D0E10]"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3.5">
                          <CourseProgressRing
                            percent={pct}
                            certified={Boolean(cert)}
                            size={50}
                            strokeWidth={4.5}
                            label={`${course.title} completion: ${pct}%`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                              {TRACK_LABELS[course.track]} · {enr.completedLessonIds.length}/{course.lessons.length} lessons · {lessonQuizzesPassedCount}/{course.lessons.length} lesson quizzes
                              {masteryPassed ? ' · Mastery Passed' : ''}
                            </p>
                            <p className="truncate font-display text-base font-bold text-[#111214] dark:text-white">
                              {course.title}
                            </p>
                            <div className="mt-2 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.06]">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  cert || (pct >= 100 && lessonQuizzesPassedCount >= course.lessons.length)
                                    ? 'bg-emerald-600 dark:bg-emerald-400'
                                    : 'bg-[#8C6A36]'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {cert ? (
                            <button
                              type="button"
                              onClick={() => void downloadCertificatePdf(cert)}
                              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#8C6A36] px-3.5 text-xs font-semibold text-[#0D0E10] hover:bg-[#A47E44]"
                            >
                              <Award className="h-3.5 w-3.5" aria-hidden="true" />
                              Download Certificate
                            </button>
                          ) : allLessonsAndQuizzesDone && masteryPassed ? (
                            <button
                              type="button"
                              disabled={claimingCourseId === course.id}
                              onClick={() => void handleClaimFromDashboard(course.id)}
                              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#8C6A36] px-3.5 text-xs font-semibold text-[#0D0E10]"
                            >
                              <Award className="h-3.5 w-3.5" aria-hidden="true" />
                              {claimingCourseId === course.id ? 'Issuing...' : 'Claim Certificate'}
                            </button>
                          ) : allLessonsAndQuizzesDone && !masteryPassed ? (
                            <button
                              type="button"
                              onClick={() => onNavigate(`/quizzes/${course.quizId}`)}
                              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#8C6A36] bg-white px-3.5 text-xs font-semibold text-[#111214] dark:bg-[#15171B] dark:text-[#D4B483]"
                            >
                              Take 20-Q Mastery Exam
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => onNavigate(`/courses/${course.slug}`)}
                            className="inline-flex h-9 shrink-0 items-center rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                          >
                            {cert ? 'Review Course' : 'Resume Course'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Quiz History Overview Section */}
            <section
              aria-labelledby="overview-quiz-history-heading"
              className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    id="overview-quiz-history-heading"
                    className="font-display text-lg font-bold text-[#111214] dark:text-white"
                  >
                    Quiz History
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    Your most recent quiz submissions, scores, completion dates, and answer breakdowns.
                  </p>
                </div>
                {sortedAttempts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTab('quizzes')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D4D1C9] bg-white px-3.5 text-xs font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:bg-[#0D0E10] dark:text-[#D4B483] dark:hover:bg-white/[0.06] whitespace-nowrap shrink-0"
                  >
                    View Full Quiz History ({sortedAttempts.length})
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {sortedAttempts.length === 0 ? (
                <div className="mt-4 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-5 dark:border-white/[0.08] dark:bg-[#0D0E10]">
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    You haven&apos;t completed any quizzes yet. Finish a lesson check or course mastery exam to see your score history and question breakdown here.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('/quizzes')}
                    className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10] whitespace-nowrap shrink-0"
                  >
                    <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                    Browse Quizzes
                  </button>
                </div>
              ) : (
                <div className="mt-4 divide-y divide-[#E4E2DC] rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#0D0E10]">
                  {sortedAttempts.slice(0, 5).map((att) => {
                    const meta = resolveQuizAttemptMeta(att);
                    const hasBreakdown = Boolean(att.breakdown && att.breakdown.length > 0);
                    return (
                      <div
                        key={att.id}
                        className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] font-medium text-[#8C6A36] tabular-nums dark:text-[#D4B483]">
                            {meta.scopeLabel} · {meta.courseTitle} · Completed {formatAttemptDateTime(att.submittedAt)}
                          </p>
                          <p className="mt-0.5 truncate font-display text-sm font-bold text-[#111214] dark:text-white">
                            {meta.title}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-4">
                          <div className="text-left sm:text-right">
                            <p className="font-mono text-sm font-bold text-[#111214] tabular-nums dark:text-white">
                              {att.scorePercent}% ({att.correctCount}/{att.totalCount})
                            </p>
                            <p
                              className={`inline-flex items-center gap-1 text-xs font-semibold ${
                                att.invalidated && meta.isLocked
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : att.passed && !att.invalidated
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {att.invalidated && meta.isLocked ? (
                                <>
                                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                                  Locked (Review Required)
                                </>
                              ) : att.passed && !att.invalidated ? (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Passed
                                </>
                              ) : (
                                <>
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                  Needs Review
                                </>
                              )}
                            </p>
                          </div>

                          {hasBreakdown ? (
                            <button
                              type="button"
                              onClick={() => setReviewAttempt(att)}
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D4D1C9] bg-white px-3.5 text-xs font-semibold text-[#111214] transition-colors hover:border-[#8C6A36] hover:text-[#8C6A36] dark:border-white/15 dark:bg-[#15171B] dark:text-[#D4B483] dark:hover:border-[#8C6A36] whitespace-nowrap shrink-0"
                            >
                              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                              Review Breakdown
                            </button>
                          ) : (
                            <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                              Breakdown unavailable
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'courses' && (
          <div className="mt-8 rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
            <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">Enrolled Courses</h2>
            {dashboard.enrollments.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">No enrolled courses yet.</p>
            ) : (
              <div className="mt-4 space-y-4">
                {dashboard.enrollments.map((enr) => {
                  const course = courses.find((c) => c.id === enr.courseId);
                  if (!course) return null;
                  const lessonQuizzesPassedCount = (enr.completedLessonQuizIds || []).length;
                  const cert = dashboard.certificates.find(
                    (c) => c.courseId === course.id && c.status === 'active',
                  );
                  const masteryPassed = dashboard.quizAttempts.some(
                    (a) => a.quizId === course.quizId && a.passed && !a.invalidated,
                  );
                  return (
                    <div
                      key={enr.id}
                      className="space-y-3 rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-5 dark:border-white/[0.08] dark:bg-[#0D0E10]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{TRACK_LABELS[course.track]}</p>
                          <h3 className="font-display text-base font-bold text-[#111214] dark:text-white">
                            {course.title}
                          </h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {cert && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Certified ({cert.id})
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => onNavigate(`/courses/${course.slug}`)}
                            className="inline-flex h-9 items-center rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                          >
                            Open Player
                          </button>
                        </div>
                      </div>
                      <CourseProgressBanner
                        completedLessons={enr.completedLessonIds.length}
                        completedQuizzes={lessonQuizzesPassedCount}
                        totalLessons={course.lessons.length}
                        masteryPassed={masteryPassed}
                        certificateId={cert?.id}
                        enrolled
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'flashcards' && (
          <div className="mt-8">
            <FlashcardDeckView onNavigate={onNavigate} />
          </div>
        )}

        {tab === 'quizzes' && (
          <div className="mt-8 space-y-6">
            {/* Quiz History Summary Metrics */}
            <div className="grid grid-cols-2 divide-y divide-[#E4E2DC] overflow-hidden rounded-xl border border-[#E4E2DC] bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0 dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#15171B]">
              <div className="p-5">
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Attempts
                </p>
                <p className="mt-1.5 font-display text-2xl font-extrabold text-[#111214] tabular-nums dark:text-white">
                  {sortedAttempts.length}
                </p>
              </div>
              <div className="p-5">
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Passed Quizzes
                </p>
                <p className="mt-1.5 font-display text-2xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">
                  {passedAttemptsCount}
                </p>
              </div>
              <div className="p-5">
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Average Score
                </p>
                <p className="mt-1.5 font-display text-2xl font-extrabold text-[#111214] tabular-nums dark:text-white">
                  {avgQuizScore}%
                </p>
              </div>
              <div className="p-5">
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Best Score
                </p>
                <p className="mt-1.5 font-display text-2xl font-extrabold text-[#111214] tabular-nums dark:text-white">
                  {bestQuizScore}%
                </p>
              </div>
            </div>

            {activeLocks.length > 0 && (
              <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
                <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                  Active Quiz Lock Notices
                </h2>
                <div className="mt-3 space-y-2.5">
                  {activeLocks.map((lock) => (
                    <div
                      key={lock.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-4 text-xs dark:border-white/[0.08] dark:bg-[#0D0E10]"
                    >
                      <div>
                        <p className="font-display text-sm font-bold text-[#111214] dark:text-white">
                          {lock.quizTitle}
                        </p>
                        <p className="mt-0.5 text-slate-600 dark:text-slate-300">{lock.reason}</p>
                        <p className="mt-0.5 text-slate-500 tabular-nums dark:text-slate-400">
                          Locked {new Date(lock.lockedAt).toLocaleString('en-US')} · Lock #{lock.lockCount}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        Locked (Admin Review Required)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <section
              aria-labelledby="full-quiz-history-heading"
              className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2
                    id="full-quiz-history-heading"
                    className="font-display text-lg font-bold text-[#111214] dark:text-white"
                  >
                    Quiz History
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    Review scores, completion timestamps, and question-by-question answer breakdowns for your completed assessments.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/quizzes')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10] whitespace-nowrap shrink-0"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Browse All Quizzes
                </button>
              </div>

              {sortedAttempts.length > 0 && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E2DC] pb-4 dark:border-white/[0.08]">
                  <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-1 dark:border-white/[0.08] dark:bg-[#0D0E10]">
                    {(
                      [
                        { id: 'all', label: 'All Results' },
                        { id: 'passed', label: 'Passed' },
                        { id: 'review', label: 'Needs Review' },
                        { id: 'invalidated', label: 'Invalidated' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setQuizStatusFilter(item.id)}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          quizStatusFilter === item.id
                            ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                            : 'text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-1 dark:border-white/[0.08] dark:bg-[#0D0E10]">
                      {(
                        [
                          { id: 'all', label: 'All Types' },
                          { id: 'course', label: 'Mastery Exams' },
                          { id: 'lesson', label: 'Lesson Quizzes' },
                        ] as const
                      ).map((sc) => (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => setQuizScopeFilter(sc.id)}
                          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            quizScopeFilter === sc.id
                              ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                              : 'text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white'
                          }`}
                        >
                          {sc.label}
                        </button>
                      ))}
                    </div>

                    {attemptCourseIds.length > 1 && (
                      <select
                        aria-label="Filter quiz history by course"
                        value={quizCourseFilter}
                        onChange={(e) => setQuizCourseFilter(e.target.value)}
                        className="h-9 rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs font-medium text-[#111214] focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      >
                        <option value="all">All Courses ({attemptCourseIds.length})</option>
                        {attemptCourseIds.map((cId) => {
                          const courseObj = courses.find((c) => c.id === cId);
                          return (
                            <option key={cId} value={cId}>
                              {courseObj?.title || cId}
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>
                </div>
              )}

              {sortedAttempts.length === 0 ? (
                <div className="mt-4 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-6 text-center dark:border-white/[0.08] dark:bg-[#0D0E10]">
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    You haven&apos;t completed any quizzes yet. Start a lesson quiz or course mastery exam to track your scores and review explanations.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('/quizzes')}
                    className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10] whitespace-nowrap shrink-0"
                  >
                    <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                    Browse Quizzes
                  </button>
                </div>
              ) : filteredQuizAttempts.length === 0 ? (
                <div className="mt-4 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-6 text-center dark:border-white/[0.08] dark:bg-[#0D0E10]">
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    No quiz attempts match the selected filters.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuizStatusFilter('all');
                      setQuizScopeFilter('all');
                      setQuizCourseFilter('all');
                    }}
                    className="mt-3 inline-flex h-9 items-center rounded-lg border border-[#D4D1C9] bg-white px-4 text-xs font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:bg-[#15171B] dark:text-white"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E4E2DC] text-xs text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
                      <tr>
                        <th className="py-2.5 pr-4">Assessment</th>
                        <th className="py-2.5 pr-4">Result</th>
                        <th className="py-2.5 pr-4">Score</th>
                        <th className="py-2.5 pr-4">Completed</th>
                        <th className="py-2.5 text-right">Breakdown</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E2DC]/70 dark:divide-white/[0.08]">
                      {filteredQuizAttempts.map((att) => {
                        const meta = resolveQuizAttemptMeta(att);
                        const hasBreakdown = Boolean(att.breakdown && att.breakdown.length > 0);
                        return (
                          <tr key={att.id} className="align-middle">
                            <td className="py-3.5 pr-4">
                              <p className="font-mono text-[11px] font-medium text-[#8C6A36] dark:text-[#D4B483]">
                                {meta.scopeLabel} · {meta.courseTitle}
                              </p>
                              <p className="mt-0.5 font-display text-sm font-bold text-[#111214] dark:text-white">
                                {meta.title}
                              </p>
                            </td>
                            <td className="py-3.5 pr-4 text-xs font-semibold whitespace-nowrap">
                              {att.invalidated && meta.isLocked ? (
                                <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400">
                                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                                  Locked (Review Required)
                                </span>
                              ) : att.invalidated ? (
                                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                  Needs Review
                                </span>
                              ) : att.passed ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Passed
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                  Needs Review
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 pr-4 font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap dark:text-white">
                              {att.scorePercent}% ({att.correctCount}/{att.totalCount})
                            </td>
                            <td className="py-3.5 pr-4 text-xs text-slate-500 tabular-nums whitespace-nowrap dark:text-slate-400">
                              {formatAttemptDateTime(att.submittedAt)}
                            </td>
                            <td className="py-3.5 text-right whitespace-nowrap">
                              {hasBreakdown ? (
                                <button
                                  type="button"
                                  onClick={() => setReviewAttempt(att)}
                                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111214] underline-offset-4 hover:text-[#8C6A36] hover:underline dark:text-[#D4B483]"
                                >
                                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                                  Review Breakdown
                                </button>
                              ) : att.invalidated ? (
                                <span className="text-xs text-slate-400 dark:text-slate-500">
                                  Unavailable (Invalidated)
                                </span>
                              ) : (
                                <div className="inline-flex items-center gap-3">
                                  <span className="text-xs text-slate-400 dark:text-slate-500">
                                    Breakdown unavailable
                                  </span>
                                  {!meta.isLocked && (
                                    <button
                                      type="button"
                                      onClick={() => onNavigate(meta.targetUrl)}
                                      className="text-xs font-semibold text-[#111214] underline hover:text-[#8C6A36] dark:text-[#D4B483]"
                                    >
                                      Retake
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'certificates' && (
          <div className="mt-8 rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
            <div className="no-print">
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                Earned Certificates (Saved in Your Account)
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Print or download PDF copies anytime. Earned certificates remain permanently saved in your account.
              </p>
            </div>
            {dashboard.certificates.length === 0 ? (
              <div className="no-print mt-4">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Pass any single lesson quiz (75%+) to immediately earn its own separate Verified certificate — no need to finish all 20 lessons first. Completing all lessons, quizzes, and any coding tasks also unlocks an optional full-course certificate.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-6">
                {dashboard.certificates.map((cert) => (
                  <CertificateCard
                    key={cert.id}
                    cert={cert}
                    isPrintingThis={printingCertId === cert.id}
                    onStartPrint={handlePrintCert}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'settings' && (
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <form
              onSubmit={handleProfileSave}
              className="space-y-4 rounded-xl border border-[#E4E2DC] bg-white p-6 lg:col-span-7 dark:border-white/[0.08] dark:bg-[#15171B]"
            >
              <div className="flex items-center gap-2">
                <Settings className="h-5 w-5 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">Account Settings</h2>
              </div>

              <div>
                <label htmlFor="set-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Full Name (appears on issued certificates)
                </label>
                <input
                  id="set-name"
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="set-district" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      School District
                    </label>
                    <input
                      id="set-district"
                      type="text"
                      value={profileDistrict}
                      onChange={(e) => setProfileDistrict(e.target.value)}
                      placeholder="District name or HVS"
                      className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                    />
                  </div>

                  <div>
                    <label htmlFor="set-school" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      School Attending
                    </label>
                    <input
                      id="set-school"
                      type="text"
                      value={profileSchool}
                      onChange={(e) => setProfileSchool(e.target.value)}
                      placeholder="School name or HVS"
                      className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Type <span className="font-mono font-semibold text-[#111214] dark:text-[#D4B483]">&ldquo;HVS&rdquo;</span> if homeschooled or attending a virtual school.
                </p>
              </div>

              <div>
                <label htmlFor="set-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Phone Number
                </label>
                <input
                  id="set-phone"
                  type="tel"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="(555) 123-4567"
                  className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="set-track" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Primary Track
                </label>
                <select
                  id="set-track"
                  value={profileTrack}
                  onChange={(e) => setProfileTrack(e.target.value as ProgramTrack)}
                  className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                >
                  <option value="healthcare">Healthcare</option>
                  <option value="business">Business</option>
                  <option value="computer-science">Computer Science</option>
                </select>
              </div>

              <div>
                <label htmlFor="set-bio" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Learning Goals / Bio
                </label>
                <textarea
                  id="set-bio"
                  rows={3}
                  value={profileBio}
                  onChange={(e) => setProfileBio(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D4D1C9] bg-white p-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 border-t border-[#E4E2DC] pt-4 sm:grid-cols-2 dark:border-white/[0.08]">
                {user.hasCustomPassword !== false && (
                  <div>
                    <label htmlFor="set-curpw" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Current Password (only to change)
                    </label>
                    <input
                      id="set-curpw"
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                    />
                  </div>
                )}
                <div className={user.hasCustomPassword === false ? 'sm:col-span-2' : ''}>
                  <label htmlFor="set-newpw" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {user.hasCustomPassword === false
                      ? 'Set Email / Student ID Password (optional, min 8 chars)'
                      : 'New Password (min 8 chars)'}
                  </label>
                  <input
                    id="set-newpw"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  />
                </div>
              </div>

              {settingsMsg && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{settingsMsg}</p>}
              {settingsErr && <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{settingsErr}</p>}

              <button
                type="submit"
                disabled={settingsBusy}
                className="h-10 rounded-lg bg-[#111214] px-5 text-xs font-semibold text-white hover:bg-[#27272A] disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
              >
                {settingsBusy ? 'Saving...' : 'Save Changes'}
              </button>
            </form>

            <div className="space-y-6 lg:col-span-5">
              <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
                <h3 className="font-display text-base font-bold text-[#111214] dark:text-white">
                  Theme Preference
                </h3>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                  Switch between Light and Dark mode anytime.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (theme !== 'light') toggleTheme();
                    }}
                    className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                      theme === 'light'
                        ? 'border-[#8C6A36] bg-[#111214] text-white'
                        : 'border-[#D4D1C9] text-slate-700 dark:border-white/15 dark:text-slate-300'
                    }`}
                  >
                    <Sun className="h-4 w-4" aria-hidden="true" />
                    Light Mode
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (theme !== 'dark') toggleTheme();
                    }}
                    className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                      theme === 'dark'
                        ? 'border-[#8C6A36] bg-[#8C6A36] text-[#0D0E10]'
                        : 'border-[#D4D1C9] text-slate-700 dark:border-white/15 dark:text-slate-300'
                    }`}
                  >
                    <Moon className="h-4 w-4" aria-hidden="true" />
                    Dark Mode
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
                <h3 className="font-display text-base font-bold text-[#111214] dark:text-white">
                  Privacy &amp; Data Controls
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Export a copy of your account profile, course enrollments, quiz history, and certificates at any time.
                </p>
                <button
                  type="button"
                  disabled={exportBusy}
                  onClick={handleExportData}
                  className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg border border-[#D4D1C9] px-4 text-xs font-semibold text-[#111214] hover:bg-[#FAF9F7] disabled:opacity-60 dark:border-white/15 dark:text-white dark:hover:bg-white/[0.06]/60"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {exportBusy ? 'Exporting...' : 'Export My Data (JSON)'}
                </button>
              </div>

              <div className="rounded-xl border border-rose-200 bg-white p-6 dark:border-rose-900/60 dark:bg-[#15171B]">
                <h3 className="font-display text-base font-bold text-rose-800 dark:text-rose-400">
                  Delete Account Anytime
                </h3>
                {user.role === 'admin' || user.role === 'staff' ? (
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Administrator and Staff accounts are managed through the Admin Portal and cannot be self-deleted from the student dashboard.
                  </p>
                ) : (
                  <>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      Deactivates your login immediately. Your quiz scores, progress, and certificates stay safely archived in case you reactivate later using the same email (a new unique Student ID will be assigned). Type{' '}
                      <span className="font-mono font-bold">DELETE</span> to confirm.
                    </p>
                    <input
                      ref={deleteInputRef}
                      type="text"
                      value={deleteConfirm}
                      disabled={deletingAccount}
                      onChange={(e) => {
                        setDeleteConfirm(e.target.value);
                        if (deleteErr) setDeleteErr(null);
                      }}
                      placeholder="Type DELETE"
                      aria-label="Confirm account deletion"
                      className="mt-3 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm focus:border-rose-500 focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                    />
                    {deleteErr && (
                      <p role="alert" className="mt-2 text-xs font-medium text-rose-700 dark:text-rose-400">
                        {deleteErr}
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={handleDeleteAccount}
                      className="mt-3 inline-flex h-10 items-center gap-2 rounded-lg bg-rose-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-rose-800 disabled:opacity-60"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {deletingAccount ? 'Deleting Account...' : 'Delete My Account'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
        </motion.div>
      </div>

      <QuizBreakdownModal
        attempt={reviewAttempt}
        quizTitle={activeReviewMeta?.title || reviewAttempt?.quizTitle || reviewAttempt?.quizId || 'Quiz Review'}
        course={activeReviewMeta?.course}
        isLocked={activeReviewMeta?.isLocked}
        retakePath={activeReviewMeta?.targetUrl}
        onClose={() => setReviewAttempt(null)}
        onNavigate={onNavigate}
      />
    </div>
  );
}
