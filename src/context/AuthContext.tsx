import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { apiFetch } from '../lib/api';
import { auth, googleProvider, testFirestoreConnection } from '../lib/firebase';
import {
  fetchDashboardFromFirestore,
  syncDashboardToFirestore,
  syncFlashcardReviewToFirestore,
  syncUserProfileToFirestore,
} from '../lib/firestoreSync';
import type {
  Certificate,
  CodingSubmission,
  Enrollment,
  FlashcardQuality,
  FlashcardReviewRecord,
  ProgramTrack,
  PublicUser,
  QuizAttempt,
  QuizLockRecord,
} from '../types';

interface DashboardData {
  enrollments: Enrollment[];
  codingSubmissions: CodingSubmission[];
  quizAttempts: QuizAttempt[];
  quizLocks: QuizLockRecord[];
  certificates: Certificate[];
  flashcardReviews: FlashcardReviewRecord[];
}

interface AuthContextValue {
  user: PublicUser | null;
  token: string | null;
  dashboard: DashboardData;
  loadingDashboard: boolean;
  loadingAuth: boolean;
  authError: string | null;
  clearAuthError: () => void;
  firestoreConnected: boolean | null;
  dismissedLocalAnnouncementIds: string[];
  login: (identifier: string, password: string) => Promise<PublicUser>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    trackInterest: ProgramTrack;
    districtName: string;
    schoolName: string;
    phoneNumber: string;
    acceptedTerms: boolean;
  }) => Promise<{ user: PublicUser; reactivated: boolean }>;
  signInWithGoogle: (portal?: 'student' | 'admin') => Promise<{ user: PublicUser; reactivated: boolean }>;
  requestPasswordReset: (identifier: string) => Promise<{
    requested: boolean;
    emailConfigured: boolean;
    message: string;
  }>;
  confirmPasswordReset: (resetToken: string, newPassword: string) => Promise<{
    user: PublicUser;
    reactivated: boolean;
  }>;
  resetPasswordWithGoogle: (newPassword: string) => Promise<{
    user: PublicUser;
    reactivated: boolean;
  }>;
  adminLogin: (identifier: string, passcode: string) => Promise<PublicUser>;
  adminClaim: (name: string, email: string, passcode: string) => Promise<PublicUser>;
  logout: (redirectPath?: string) => Promise<void>;
  setSessionUser: (user: PublicUser) => void;
  refreshDashboard: (overrideToken?: string, overrideUser?: PublicUser | null) => Promise<void>;
  updateSections: (sections: ProgramTrack[]) => Promise<PublicUser>;
  dismissAnnouncement: (announcementId: string) => Promise<void>;
  recordFlashcardReview: (
    cardId: string,
    courseId: string,
    quality: FlashcardQuality,
  ) => Promise<FlashcardReviewRecord>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const EMPTY_DASHBOARD: DashboardData = {
  enrollments: [],
  codingSubmissions: [],
  quizAttempts: [],
  quizLocks: [],
  certificates: [],
  flashcardReviews: [],
};

function mergeDashboards(apiData: DashboardData, fsData: {
  enrollments: Enrollment[];
  quizAttempts: QuizAttempt[];
  quizLocks: QuizLockRecord[];
  certificates: Certificate[];
  flashcardReviews?: FlashcardReviewRecord[];
}): DashboardData {
  const enrollmentMap = new Map<string, Enrollment>();
  for (const e of fsData.enrollments) {
    enrollmentMap.set(e.courseId, { ...e });
  }
  for (const e of apiData.enrollments) {
    const existing = enrollmentMap.get(e.courseId);
    if (!existing) {
      enrollmentMap.set(e.courseId, { ...e });
    } else {
      enrollmentMap.set(e.courseId, {
        ...e,
        completedLessonIds: Array.from(new Set([...existing.completedLessonIds, ...e.completedLessonIds])),
        completedLessonQuizIds: Array.from(
          new Set([...(existing.completedLessonQuizIds || []), ...(e.completedLessonQuizIds || [])]),
        ),
        completedCodingIds: Array.from(new Set([...existing.completedCodingIds, ...e.completedCodingIds])),
      });
    }
  }

  const attemptMap = new Map<string, QuizAttempt>();
  for (const a of fsData.quizAttempts) attemptMap.set(a.id, a);
  for (const a of apiData.quizAttempts) {
    const existing = attemptMap.get(a.id);
    if (!existing) {
      attemptMap.set(a.id, a);
    } else {
      const mergedBreakdown =
        a.breakdown && a.breakdown.length > 0
          ? a.breakdown
          : existing.breakdown && existing.breakdown.length > 0
            ? existing.breakdown
            : undefined;
      attemptMap.set(a.id, {
        ...existing,
        ...a,
        quizTitle: a.quizTitle || existing.quizTitle,
        breakdown: mergedBreakdown,
      });
    }
  }

  const lockMap = new Map<string, QuizLockRecord>();
  for (const l of fsData.quizLocks) lockMap.set(l.id, l);
  for (const l of apiData.quizLocks) {
    const existing = lockMap.get(l.id);
    if (!existing) {
      lockMap.set(l.id, l);
    } else if (existing.status === 'unlocked' && l.status === 'locked' && l.lockCount <= existing.lockCount) {
      lockMap.set(l.id, existing);
    } else {
      lockMap.set(l.id, l);
    }
  }

  const certMap = new Map<string, Certificate>();
  for (const c of fsData.certificates) certMap.set(c.id, c);
  for (const c of apiData.certificates) {
    certMap.set(c.id, c);
  }

  const flashcardMap = new Map<string, FlashcardReviewRecord>();
  for (const f of fsData.flashcardReviews || []) flashcardMap.set(f.cardId, f);
  for (const f of apiData.flashcardReviews || []) {
    const existing = flashcardMap.get(f.cardId);
    if (
      !existing ||
      f.totalReviews > existing.totalReviews ||
      (f.totalReviews === existing.totalReviews &&
        Date.parse(f.lastReviewedAt) > Date.parse(existing.lastReviewedAt))
    ) {
      flashcardMap.set(f.cardId, f);
    }
  }

  return {
    enrollments: Array.from(enrollmentMap.values()),
    codingSubmissions: apiData.codingSubmissions || [],
    quizAttempts: Array.from(attemptMap.values()).sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime(),
    ),
    quizLocks: Array.from(lockMap.values()).sort(
      (a, b) => new Date(b.lockedAt).getTime() - new Date(a.lockedAt).getTime(),
    ),
    certificates: Array.from(certMap.values()).sort(
      (a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime(),
    ),
    flashcardReviews: Array.from(flashcardMap.values()),
  };
}

function formatGoogleAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
  const msg = err instanceof Error ? err.message : '';
  const lowerMsg = msg.toLowerCase();

  if (code === 'auth/popup-closed-by-user' || lowerMsg.includes('popup-closed-by-user')) {
    return 'Google Sign-In popup was closed before completing sign-in.';
  }
  if (code === 'auth/cancelled-popup-request' || lowerMsg.includes('cancelled-popup-request')) {
    return 'Google Sign-In request was superseded by another prompt.';
  }
  if (code === 'auth/popup-blocked' || lowerMsg.includes('popup-blocked')) {
    return 'Popups are blocked by your browser. Please allow popups for this site and try again.';
  }
  if (code === 'auth/unauthorized-domain' || lowerMsg.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this preview domain';
    return `This domain (${host}) is not listed in Firebase Authentication Authorized Domains yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/network-request-failed' || lowerMsg.includes('network-request-failed')) {
    return 'Network error while connecting to Google Sign-In. Please check your internet connection, allow third-party cookies/popups for Firebase Auth (lifevika-d9273.firebaseapp.com), and disable any ad or tracker blocker blocking Google Sign-In.';
  }
  if (code === 'auth/web-storage-unsupported') {
    return 'Your browser has storage/cookies disabled for third-party sign-in frames. Enable site storage or try opening the app in a standard browser window.';
  }
  if (code === 'auth/internal-error') {
    return 'Google Sign-In encountered a temporary connection error. Please allow popups and try again.';
  }
  return msg || 'Google Sign-In failed.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // Session token is kept strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData>(EMPTY_DASHBOARD);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [firestoreConnected, setFirestoreConnected] = useState<boolean | null>(null);
  const [dismissedLocalAnnouncementIds, setDismissedLocalAnnouncementIds] = useState<string[]>([]);
  const signingInWithGoogleRef = useRef(false);
  const signingOutRef = useRef(false);
  const userRef = useRef<PublicUser | null>(null);
  const recoveringSessionRef = useRef(false);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    testFirestoreConnection()
      .then((res) => setFirestoreConnected(res.ok))
      .catch(() => setFirestoreConnected(false));
  }, []);

  const syncWithFirestore = useCallback(
    async (
      fbUser: FirebaseUser,
      activeUser: PublicUser,
      apiDashboard: DashboardData,
      sessionToken?: string,
    ): Promise<DashboardData> => {
      if (!fbUser.emailVerified || !fbUser.email) return apiDashboard;
      try {
        await syncDashboardToFirestore(fbUser, activeUser, apiDashboard);
        const fsSnap = await fetchDashboardFromFirestore(fbUser.uid, activeUser);

        const apiEnrollmentMap = new Map(apiDashboard.enrollments.map((e) => [e.courseId, e]));
        const hasExtraEnrollment = fsSnap.enrollments.some((fsEnr) => {
          const apiEnr = apiEnrollmentMap.get(fsEnr.courseId);
          if (!apiEnr) return true;
          const apiLessonSet = new Set(apiEnr.completedLessonIds);
          const apiQuizSet = new Set(apiEnr.completedLessonQuizIds || []);
          const apiCodingSet = new Set(apiEnr.completedCodingIds);
          return (
            fsEnr.completedLessonIds.some((id) => !apiLessonSet.has(id)) ||
            (fsEnr.completedLessonQuizIds || []).some((id) => !apiQuizSet.has(id)) ||
            fsEnr.completedCodingIds.some((id) => !apiCodingSet.has(id))
          );
        });
        const apiAttemptIds = new Set(apiDashboard.quizAttempts.map((a) => a.id));
        const hasExtraAttempt = fsSnap.quizAttempts.some((a) => !apiAttemptIds.has(a.id));
        const apiLockMap = new Map(apiDashboard.quizLocks.map((l) => [l.id, l]));
        const hasExtraLock = fsSnap.quizLocks.some((l) => {
          const apiLock = apiLockMap.get(l.id);
          if (!apiLock) return l.status === 'locked';
          return l.status === 'locked' && apiLock.status === 'unlocked' && l.lockCount > apiLock.lockCount;
        });
        const apiCertIds = new Set(apiDashboard.certificates.map((c) => c.id.toUpperCase()));
        const hasExtraCert = fsSnap.certificates.some((c) => !apiCertIds.has(c.id.toUpperCase()));
        const apiFlashcardMap = new Map((apiDashboard.flashcardReviews || []).map((f) => [f.cardId, f]));
        const hasExtraFlashcard = fsSnap.flashcardReviews.some((fsRec) => {
          const apiRec = apiFlashcardMap.get(fsRec.cardId);
          return !apiRec || fsRec.totalReviews > apiRec.totalReviews;
        });

        if (
          sessionToken &&
          (hasExtraEnrollment || hasExtraAttempt || hasExtraLock || hasExtraCert || hasExtraFlashcard)
        ) {
          try {
            const firebaseIdToken = await fbUser.getIdToken().catch(() => undefined);
            const syncedApi = await apiFetch<DashboardData>('/api/student/sync', {
              method: 'POST',
              token: sessionToken,
              body: {
                enrollments: fsSnap.enrollments,
                quizAttempts: fsSnap.quizAttempts,
                quizLocks: fsSnap.quizLocks,
                certificates: fsSnap.certificates,
                flashcardReviews: fsSnap.flashcardReviews,
                firebaseIdToken,
              },
            });
            return mergeDashboards(
              {
                enrollments: syncedApi.enrollments || [],
                codingSubmissions: syncedApi.codingSubmissions || apiDashboard.codingSubmissions || [],
                quizAttempts: syncedApi.quizAttempts || [],
                quizLocks: syncedApi.quizLocks || [],
                certificates: syncedApi.certificates || [],
                flashcardReviews: syncedApi.flashcardReviews || [],
              },
              fsSnap,
            );
          } catch (syncErr) {
            console.warn('Backend sync from Firestore warning:', syncErr);
          }
        }

        return mergeDashboards(apiDashboard, fsSnap);
      } catch (err) {
        console.error('Firestore dashboard sync failed:', err);
        return apiDashboard;
      }
    },
    [],
  );

  const refreshDashboard = useCallback(
    async (overrideToken?: string, overrideUser?: PublicUser | null) => {
      const activeToken = overrideToken ?? token;
      const activeUser = overrideUser !== undefined ? overrideUser : userRef.current;
      if (!activeToken) {
        setDashboard(EMPTY_DASHBOARD);
        return;
      }
      setLoadingDashboard(true);
      try {
        const data = await apiFetch<DashboardData>('/api/student/dashboard', { token: activeToken });
        const normalized: DashboardData = {
          enrollments: data.enrollments || [],
          codingSubmissions: data.codingSubmissions || [],
          quizAttempts: data.quizAttempts || [],
          quizLocks: data.quizLocks || [],
          certificates: data.certificates || [],
          flashcardReviews: data.flashcardReviews || [],
        };

        const fbUser = auth.currentUser;
        if (fbUser && fbUser.emailVerified && activeUser) {
          const merged = await syncWithFirestore(fbUser, activeUser, normalized, activeToken);
          setDashboard(merged);
        } else {
          setDashboard(normalized);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message.toLowerCase() : '';
        const isUnauthorized =
          message.includes('invalid or expired session') ||
          message.includes('authentication required') ||
          message.includes('no longer exists');
        if (isUnauthorized) {
          const fbUser = auth.currentUser;
          if (fbUser && fbUser.emailVerified && !recoveringSessionRef.current) {
            recoveringSessionRef.current = true;
            try {
              const portal =
                typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')
                  ? 'admin'
                  : 'student';
              const idToken = await fbUser.getIdToken(true);
              const refreshed = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/firebase', {
                method: 'POST',
                body: { idToken, portal },
              });
              setToken(refreshed.token);
              setUser(refreshed.user);
              const freshDash = await apiFetch<DashboardData>('/api/student/dashboard', {
                token: refreshed.token,
              });
              const normalized: DashboardData = {
                enrollments: freshDash.enrollments || [],
                codingSubmissions: freshDash.codingSubmissions || [],
                quizAttempts: freshDash.quizAttempts || [],
                quizLocks: freshDash.quizLocks || [],
                certificates: freshDash.certificates || [],
                flashcardReviews: freshDash.flashcardReviews || [],
              };
              const merged = await syncWithFirestore(fbUser, refreshed.user, normalized, refreshed.token);
              setDashboard(merged);
              return;
            } catch {
              setToken(null);
              setUser(null);
              setDashboard(EMPTY_DASHBOARD);
            } finally {
              recoveringSessionRef.current = false;
            }
          } else {
            setToken(null);
            setUser(null);
            setDashboard(EMPTY_DASHBOARD);
          }
        }
        throw err;
      } finally {
        setLoadingDashboard(false);
      }
    },
    [token, syncWithFirestore],
  );

  const exchangeFirebaseToken = useCallback(
    async (
      fbUser: FirebaseUser,
      portal: 'student' | 'admin' = 'student',
    ): Promise<{ user: PublicUser; reactivated: boolean }> => {
      const idToken = await fbUser.getIdToken();
      const res = await apiFetch<{ token: string; user: PublicUser; reactivated?: boolean }>(
        '/api/auth/firebase',
        {
          method: 'POST',
          body: { idToken, portal },
        },
      );

      const syncedUser = res.user;
      if (portal === 'admin' && syncedUser.role !== 'admin' && syncedUser.role !== 'staff') {
        await signOut(auth).catch(() => {});
        throw new Error(
          'This Google account currently has Member access only. An Administrator must grant Admin or Staff access in the Staff / Admin Console first.',
        );
      }

      if (fbUser.emailVerified) {
        try {
          const fsStatus = await syncUserProfileToFirestore(fbUser, syncedUser);
          if (fsStatus.accountStatus === 'suspended') {
            await signOut(auth).catch(() => {});
            throw new Error(
              'Your account is currently suspended. Please contact lifevikasupport@gmail.com for assistance.',
            );
          }
        } catch (err) {
          if (err instanceof Error && err.message.includes('suspended')) {
            throw err;
          }
          console.error('Firestore profile sync warning:', err);
        }
      }

      setToken(res.token);
      setUser(syncedUser);
      await refreshDashboard(res.token, syncedUser);
      return { user: syncedUser, reactivated: Boolean(res.reactivated) };
    },
    [refreshDashboard],
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (signingInWithGoogleRef.current || signingOutRef.current) {
        return;
      }
      if (!fbUser) {
        setLoadingAuth(false);
        return;
      }
      if (!fbUser.emailVerified) {
        setLoadingAuth(false);
        return;
      }
      // Restore Firebase Google session across page reloads if memory token is empty
      if (!userRef.current) {
        try {
          const portal =
            typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')
              ? 'admin'
              : 'student';
          await exchangeFirebaseToken(fbUser, portal);
          setAuthError(null);
        } catch (err) {
          setAuthError(
            err instanceof Error
              ? err.message
              : 'Unable to finish restoring your LifeVika session. Please sign in again.',
          );
        }
      }
      setLoadingAuth(false);
    });
    return () => unsubscribe();
  }, [exchangeFirebaseToken]);

  const signInWithGoogle = async (portal: 'student' | 'admin' = 'student') => {
    signingInWithGoogleRef.current = true;
    setAuthError(null);
    try {
      let credential;
      try {
        credential = await signInWithPopup(auth, googleProvider);
      } catch (popupErr) {
        throw new Error(formatGoogleAuthError(popupErr));
      }
      if (!credential.user.emailVerified) {
        await signOut(auth).catch(() => {});
        throw new Error('Your Google account email must be verified before signing in.');
      }
      return await exchangeFirebaseToken(credential.user, portal);
    } finally {
      signingInWithGoogleRef.current = false;
      setLoadingAuth(false);
    }
  };

  const login = async (identifier: string, password: string) => {
    setAuthError(null);
    const res = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: { identifier, password },
    });
    setToken(res.token);
    setUser(res.user);
    await refreshDashboard(res.token, res.user);
    return res.user;
  };

  const register = async (payload: {
    name: string;
    email: string;
    password: string;
    trackInterest: ProgramTrack;
    districtName: string;
    schoolName: string;
    phoneNumber: string;
    acceptedTerms: boolean;
  }) => {
    const res = await apiFetch<{ token: string; user: PublicUser; reactivated?: boolean }>('/api/auth/register', {
      method: 'POST',
      body: payload,
    });
    setToken(res.token);
    setUser(res.user);
    await refreshDashboard(res.token, res.user);
    return { user: res.user, reactivated: Boolean(res.reactivated) };
  };

  const requestPasswordReset = async (identifier: string) => {
    return apiFetch<{ requested: boolean; emailConfigured: boolean; message: string }>(
      '/api/auth/forgot-password',
      {
        method: 'POST',
        body: { identifier },
      },
    );
  };

  const confirmPasswordReset = async (resetToken: string, newPassword: string) => {
    const res = await apiFetch<{ token: string; user: PublicUser; reactivated?: boolean }>(
      '/api/auth/reset-password',
      {
        method: 'POST',
        body: { token: resetToken, newPassword },
      },
    );
    setToken(res.token);
    setUser(res.user);
    await refreshDashboard(res.token, res.user);
    return { user: res.user, reactivated: Boolean(res.reactivated) };
  };

  const resetPasswordWithGoogle = async (newPassword: string) => {
    signingInWithGoogleRef.current = true;
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      if (!credential.user.emailVerified) {
        await signOut(auth).catch(() => {});
        throw new Error('Your Google account email must be verified before resetting your password.');
      }
      const idToken = await credential.user.getIdToken();
      const res = await apiFetch<{ token: string; user: PublicUser; reactivated?: boolean }>(
        '/api/auth/reset-password-google',
        {
          method: 'POST',
          body: { idToken, newPassword },
        },
      );
      try {
        await syncUserProfileToFirestore(credential.user, res.user);
      } catch {
        // Non-fatal if Firestore offline
      }
      setToken(res.token);
      setUser(res.user);
      await refreshDashboard(res.token, res.user);
      return { user: res.user, reactivated: Boolean(res.reactivated) };
    } catch (err) {
      throw new Error(formatGoogleAuthError(err));
    } finally {
      signingInWithGoogleRef.current = false;
      setLoadingAuth(false);
    }
  };

  const adminLogin = async (identifier: string, passcode: string) => {
    const res = await apiFetch<{ token: string; user: PublicUser }>('/api/admin/login', {
      method: 'POST',
      body: { identifier, passcode },
    });
    setToken(res.token);
    setUser(res.user);
    await refreshDashboard(res.token, res.user);
    return res.user;
  };

  const adminClaim = async (name: string, email: string, passcode: string) => {
    const res = await apiFetch<{ token: string; user: PublicUser }>('/api/admin/claim', {
      method: 'POST',
      body: { name, email, passcode },
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const updateSections = async (sections: ProgramTrack[]) => {
    if (!token) throw new Error('Authentication required.');
    const res = await apiFetch<{ user: PublicUser }>('/api/student/sections', {
      method: 'PATCH',
      token,
      body: { sections },
    });
    setUser(res.user);
    if (auth.currentUser && auth.currentUser.emailVerified) {
      syncUserProfileToFirestore(auth.currentUser, res.user).catch(() => {});
    }
    return res.user;
  };

  const dismissAnnouncement = async (announcementId: string) => {
    setDismissedLocalAnnouncementIds((prev) =>
      prev.includes(announcementId) ? prev : [...prev, announcementId],
    );
    if (token && user && user.role === 'student') {
      try {
        const res = await apiFetch<{ user?: PublicUser }>(`/api/student/announcements/${announcementId}/dismiss`, {
          method: 'POST',
          token,
        });
        if (res.user) {
          setUser(res.user);
          if (auth.currentUser && auth.currentUser.emailVerified) {
            syncUserProfileToFirestore(auth.currentUser, res.user).catch(() => {});
          }
        }
      } catch {
        // Session dismissal remains active in UI
      }
    }
  };

  const logout = async (redirectPath?: string) => {
    const targetPath = typeof redirectPath === 'string' && redirectPath.startsWith('/') ? redirectPath : '/';
    signingOutRef.current = true;
    setToken(null);
    setUser(null);
    setDashboard(EMPTY_DASHBOARD);
    try {
      await signOut(auth);
    } catch {
      // Ignore Firebase sign-out network errors
    } finally {
      signingOutRef.current = false;
    }
    if (typeof window !== 'undefined') {
      if (window.location.pathname + window.location.search !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      window.dispatchEvent(new PopStateEvent('popstate'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const setSessionUser = useCallback((nextUser: PublicUser) => {
    setUser(nextUser);
    if (auth.currentUser && auth.currentUser.emailVerified) {
      syncUserProfileToFirestore(auth.currentUser, nextUser).catch(() => {});
    }
  }, []);

  const recordFlashcardReview = useCallback(
    async (cardId: string, courseId: string, quality: FlashcardQuality): Promise<FlashcardReviewRecord> => {
      if (!token) throw new Error('Please sign in to save your spaced repetition schedule.');
      const res = await apiFetch<{ review: FlashcardReviewRecord }>('/api/student/flashcards/review', {
        method: 'POST',
        token,
        body: { cardId, courseId, quality },
      });
      const savedReview = res.review;
      setDashboard((prev) => {
        const filtered = prev.flashcardReviews.filter((r) => r.cardId !== savedReview.cardId);
        return {
          ...prev,
          flashcardReviews: [...filtered, savedReview],
        };
      });
      if (
        !token.startsWith('firebase-static-') &&
        auth.currentUser &&
        auth.currentUser.emailVerified &&
        userRef.current
      ) {
        syncFlashcardReviewToFirestore(auth.currentUser, userRef.current, savedReview).catch(() => {});
      }
      return savedReview;
    },
    [token],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        dashboard,
        loadingDashboard,
        loadingAuth,
        authError,
        clearAuthError,
        firestoreConnected,
        dismissedLocalAnnouncementIds,
        login,
        register,
        signInWithGoogle,
        requestPasswordReset,
        confirmPasswordReset,
        resetPasswordWithGoogle,
        adminLogin,
        adminClaim,
        logout,
        setSessionUser,
        refreshDashboard,
        updateSections,
        dismissAnnouncement,
        recordFlashcardReview,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
