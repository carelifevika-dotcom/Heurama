import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  AccountStatus,
  AdminAlertRecord,
  AdminAlertType,
  Certificate,
  Enrollment,
  FlashcardQuality,
  FlashcardReviewRecord,
  ManualCertificateRecord,
  ProgramTrack,
  PublicUser,
  QuizAttempt,
  QuizLockRecord,
  QuizQuestionBreakdown,
  StaffPermission,
  UserRole,
} from '../types';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const VALID_TRACKS: ProgramTrack[] = ['healthcare', 'business', 'computer-science'];
const BOOTSTRAP_ADMIN_EMAIL = 'lifevikasupport@gmail.com';
const STALE_TEST_LOCK_IDS = new Set(['lock-718624', 'lock-966010', 'lock-865100']);
const PRE_LAUNCH_CLEANUP_CUTOFF_MS = Date.parse('2026-11-28T15:00:00.000Z');

function isStaleTestLockCandidate(
  lockId: string,
  unlockNote: unknown,
  lockedAtIso: string,
  isBootstrapMemberOwner: boolean,
): boolean {
  if (STALE_TEST_LOCK_IDS.has(lockId)) return true;
  if (typeof unlockNote === 'string' && unlockNote.trim().toLowerCase() === 'test') return true;
  if (isBootstrapMemberOwner) {
    const lockedMs = Date.parse(lockedAtIso);
    if (Number.isFinite(lockedMs) && lockedMs < PRE_LAUNCH_CLEANUP_CUTOFF_MS) {
      return true;
    }
  }
  return false;
}

function sanitizeId(raw: string, fallback = 'unknown'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned && VALID_ID_RE.test(cleaned) ? cleaned : fallback;
}

function sanitizeMemberNumber(raw?: string): string {
  const cleaned = (raw || '').trim().replace(/^#+/, '').replace(/\s+/g, '').toUpperCase();
  if (/^HR[A-Z0-9_-]{2,18}$/.test(cleaned)) return cleaned;
  const alnum = cleaned.replace(/^LVK?-?/i, '').replace(/[^A-Z0-9_-]/g, '');
  if (alnum.length >= 2) return `HR${alnum}`.slice(0, 20);
  return `HR${alnum.padStart(4, '0')}`.slice(0, 20);
}

function normalizeTrack(track?: ProgramTrack): ProgramTrack {
  return track && VALID_TRACKS.includes(track) ? track : 'healthcare';
}

function normalizeSections(sections?: ProgramTrack[], fallback?: ProgramTrack): ProgramTrack[] {
  const unique = Array.from(new Set((sections || []).filter((s) => VALID_TRACKS.includes(s)))).slice(0, 3);
  if (unique.length > 0) return unique;
  return [normalizeTrack(fallback)];
}

function clampString(value: unknown, maxLen: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

function sanitizeBreakdown(raw: unknown): QuizQuestionBreakdown[] {
  if (!Array.isArray(raw)) return [];
  const items: QuizQuestionBreakdown[] = [];
  for (const entry of raw.slice(0, 25)) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const prompt = clampString(rec.prompt, 600);
    const options = Array.isArray(rec.options)
      ? rec.options.slice(0, 8).map((opt) => clampString(opt, 300)).filter(Boolean)
      : [];
    if (!prompt || options.length === 0) continue;
    const selectedIndex =
      typeof rec.selectedIndex === 'number' && Number.isInteger(rec.selectedIndex)
        ? Math.max(-1, Math.min(options.length - 1, rec.selectedIndex))
        : -1;
    const correctIndex =
      typeof rec.correctIndex === 'number' && Number.isInteger(rec.correctIndex)
        ? Math.max(0, Math.min(options.length - 1, rec.correctIndex))
        : 0;
    const item: QuizQuestionBreakdown = {
      questionId: clampString(rec.questionId, 128) || `q-${items.length + 1}`,
      prompt,
      options,
      selectedIndex,
      correctIndex,
      isCorrect: Boolean(rec.isCorrect),
      explanation: clampString(rec.explanation, 1000),
    };
    const source = clampString(rec.source, 250);
    if (source) {
      item.source = source;
    }
    items.push(item);
  }
  return items;
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return new Date().toISOString();
}

export interface FirestoreDashboardSnapshot {
  enrollments: Enrollment[];
  quizAttempts: QuizAttempt[];
  quizLocks: QuizLockRecord[];
  certificates: Certificate[];
  flashcardReviews: FlashcardReviewRecord[];
}

export interface FirestoreProfileSyncResult {
  role: UserRole;
  accountStatus: AccountStatus;
}

/**
 * Ensures `/users/{uid}` exists for the verified Firebase Auth user without allowing
 * any client-side privilege escalation, and syncs owner-editable profile metadata.
 */
export async function syncUserProfileToFirestore(
  fbUser: FirebaseUser,
  appUser: PublicUser,
): Promise<FirestoreProfileSyncResult> {
  if (!fbUser.emailVerified || !fbUser.email) {
    throw new Error('Google email address must be verified before accessing Cloud Firestore.');
  }

  const uid = sanitizeId(fbUser.uid);
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const normalizedName = clampString(appUser.name || fbUser.displayName || 'Heurama Student', 100);
  const safeName = normalizedName.length >= 2 ? normalizedName : 'Heurama Student';
  const safeSchool = clampString(appUser.schoolName, 140);
  const safeDistrict = clampString(appUser.districtName, 140);
  const safePhone = clampString(appUser.phoneNumber, 30);
  const safeAcceptedTermsAt = clampString(appUser.acceptedTermsAt, 64);
  const safeBio = clampString(appUser.bio, 500);
  const safeTrack = normalizeTrack(appUser.trackInterest);
  const safeSections = normalizeSections(appUser.selectedSections, safeTrack);
  const safeDismissed = Array.from(
    new Set((appUser.dismissedAnnouncementIds || []).filter((id) => typeof id === 'string')),
  ).slice(0, 50);

  if (!existingSnap.exists()) {
    const isBootstrap = fbUser.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
    const initialRole: UserRole = isBootstrap && appUser.role === 'admin' ? 'admin' : 'student';

    const newProfile: Record<string, unknown> = {
      uid,
      memberNumber: sanitizeMemberNumber(appUser.memberNumber),
      name: safeName,
      email: fbUser.email,
      schoolName: safeSchool,
      districtName: safeDistrict,
      phoneNumber: safePhone,
      trackInterest: safeTrack,
      selectedSections: safeSections,
      role: initialRole,
      accountStatus: 'active' as const,
      bio: safeBio,
      dismissedAnnouncementIds: safeDismissed,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (safeAcceptedTermsAt) {
      newProfile.acceptedTermsAt = safeAcceptedTermsAt;
    }

    try {
      await setDoc(userRef, newProfile);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }

    return { role: initialRole, accountStatus: 'active' };
  }

  const existingData = existingSnap.data();
  const existingRole: UserRole =
    existingData.role === 'admin' || existingData.role === 'staff' ? existingData.role : 'student';
  const existingStatus: AccountStatus =
    existingData.accountStatus === 'suspended' || existingData.accountStatus === 'deleted'
      ? existingData.accountStatus
      : 'active';

  // Firestore rules block suspended owners from writing updates to /users/{uid}.
  if (existingStatus !== 'suspended') {
    const needsUpdate =
      existingData.name !== safeName ||
      (existingData.schoolName || '') !== safeSchool ||
      (safeDistrict !== '' && (existingData.districtName || '') !== safeDistrict) ||
      (safePhone !== '' && (existingData.phoneNumber || '') !== safePhone) ||
      (safeAcceptedTermsAt !== '' && (existingData.acceptedTermsAt || '') !== safeAcceptedTermsAt) ||
      existingData.trackInterest !== safeTrack ||
      JSON.stringify(existingData.selectedSections || []) !== JSON.stringify(safeSections) ||
      (existingData.bio || '') !== safeBio ||
      JSON.stringify(existingData.dismissedAnnouncementIds || []) !== JSON.stringify(safeDismissed);

    if (needsUpdate) {
      const updatePayload: Record<string, unknown> = {
        name: safeName,
        schoolName: safeSchool,
        districtName: safeDistrict || (existingData.districtName || ''),
        phoneNumber: safePhone || (existingData.phoneNumber || ''),
        trackInterest: safeTrack,
        selectedSections: safeSections,
        bio: safeBio,
        dismissedAnnouncementIds: safeDismissed,
        updatedAt: serverTimestamp(),
      };
      if (safeAcceptedTermsAt || existingData.acceptedTermsAt) {
        updatePayload.acceptedTermsAt = safeAcceptedTermsAt || existingData.acceptedTermsAt;
      }
      try {
        await updateDoc(userRef, updatePayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, userPath);
      }
    }
  }

  // Optionally check authoritative `/admins/{uid}` registry if present.
  let authoritativeRole: UserRole = existingRole;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists()) {
      const adminRole = adminSnap.data().role;
      if (adminRole === 'admin' || adminRole === 'staff') {
        authoritativeRole = adminRole;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `admins/${uid}`);
  }

  return { role: authoritativeRole, accountStatus: existingStatus };
}

/**
 * Fetches persisted enrollments, quiz attempts, proctoring locks, and certificates
 * from `/users/{uid}/*` using queries compliant with list security rules.
 */
export async function fetchDashboardFromFirestore(
  uid: string,
  appUser?: PublicUser,
): Promise<FirestoreDashboardSnapshot> {
  const cleanUid = sanitizeId(uid);

  const enrollmentsPath = `users/${cleanUid}/enrollments`;
  const attemptsPath = `users/${cleanUid}/quizAttempts`;
  const locksPath = `users/${cleanUid}/quizLocks`;
  const certsPath = `users/${cleanUid}/certificates`;
  const flashcardsPath = `users/${cleanUid}/flashcardReviews`;

  let enrollments: Enrollment[] = [];
  let quizAttempts: QuizAttempt[] = [];
  let quizLocks: QuizLockRecord[] = [];
  let certificates: Certificate[] = [];
  let flashcardReviews: FlashcardReviewRecord[] = [];

  try {
    const snap = await getDocs(query(collection(db, enrollmentsPath), where('userId', '==', cleanUid)));
    enrollments = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: `enr-${d.id}`,
        userId: appUser?.id || cleanUid,
        courseId: String(data.courseId || d.id),
        enrolledAt: timestampToIso(data.enrolledAt),
        completedLessonIds: Array.isArray(data.completedLessonIds) ? data.completedLessonIds : [],
        completedLessonQuizIds: Array.isArray(data.completedLessonQuizIds) ? data.completedLessonQuizIds : [],
        completedCodingIds: Array.isArray(data.completedCodingIds) ? data.completedCodingIds : [],
        lastAccessedAt: timestampToIso(data.lastAccessedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, enrollmentsPath);
  }

  const isBootstrapActor =
    Boolean(auth.currentUser?.emailVerified) &&
    auth.currentUser?.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
  const isBootstrapMemberOwner =
    (appUser?.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) ||
    (isBootstrapActor && auth.currentUser?.uid === cleanUid);

  const rawAttempts: Array<{ docId: string; attempt: QuizAttempt }> = [];
  try {
    const snap = await getDocs(query(collection(db, attemptsPath), where('userId', '==', cleanUid)));
    for (const d of snap.docs) {
      const data = d.data();
      const breakdown = sanitizeBreakdown(data.breakdown);
      rawAttempts.push({
        docId: d.id,
        attempt: {
          id: String(data.id || d.id),
          userId: appUser?.id || cleanUid,
          quizId: String(data.quizId || ''),
          quizTitle: typeof data.quizTitle === 'string' && data.quizTitle ? data.quizTitle : undefined,
          courseId: String(data.courseId || ''),
          scope: data.scope === 'lesson' ? 'lesson' : 'course',
          lessonId: typeof data.lessonId === 'string' && data.lessonId ? data.lessonId : undefined,
          lessonTitle: typeof data.lessonTitle === 'string' && data.lessonTitle ? data.lessonTitle : undefined,
          scorePercent: Number(data.scorePercent || 0),
          correctCount: Number(data.correctCount || 0),
          totalCount: Number(data.totalCount || 0),
          passed: Boolean(data.passed),
          invalidated: Boolean(data.invalidated),
          invalidationReason:
            typeof data.invalidationReason === 'string' && data.invalidationReason ? data.invalidationReason : undefined,
          answers: [],
          breakdown: breakdown.length > 0 ? breakdown : undefined,
          submittedAt: timestampToIso(data.submittedAt),
        },
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, attemptsPath);
  }

  const staleLockedQuizIds = new Set<string>();
  try {
    const snap = await getDocs(query(collection(db, locksPath), where('userId', '==', cleanUid)));
    const retainedLocks: QuizLockRecord[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      const lockId = String(data.id || d.id);
      const lockedAt = timestampToIso(data.lockedAt);
      const quizId = String(data.quizId || '');

      if (isStaleTestLockCandidate(lockId, data.unlockNote, lockedAt, isBootstrapMemberOwner)) {
        staleLockedQuizIds.add(quizId);
        if (isBootstrapActor) {
          await deleteDoc(doc(db, locksPath, d.id)).catch(() => {});
        }
        continue;
      }

      retainedLocks.push({
        id: lockId,
        userId: appUser?.id || cleanUid,
        memberNumber: appUser?.memberNumber || '0000',
        studentName: appUser?.name || 'Heurama Student',
        studentEmail: appUser?.email || '',
        schoolName: appUser?.schoolName,
        quizId,
        quizTitle: String(data.quizTitle || ''),
        courseId: String(data.courseId || ''),
        scope: data.scope === 'lesson' ? 'lesson' : 'course',
        lessonId: typeof data.lessonId === 'string' && data.lessonId ? data.lessonId : undefined,
        lessonTitle: typeof data.lessonTitle === 'string' && data.lessonTitle ? data.lessonTitle : undefined,
        reason: String(data.reason || ''),
        lockCount: Number(data.lockCount || 1),
        status: data.status === 'unlocked' ? 'unlocked' : 'locked',
        lockedAt,
        adminNotifiedByEmail: true,
        unlockedAt: data.unlockedAt ? timestampToIso(data.unlockedAt) : undefined,
        unlockedBy: typeof data.unlockedBy === 'string' && data.unlockedBy ? data.unlockedBy : undefined,
        unlockNote: typeof data.unlockNote === 'string' && data.unlockNote ? data.unlockNote : undefined,
        permanentlyRetained: true,
      });
    }
    quizLocks = retainedLocks;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, locksPath);
  }

  const cleanAttempts: QuizAttempt[] = [];
  for (const item of rawAttempts) {
    const attMs = Date.parse(item.attempt.submittedAt);
    const isStaleInvalidated =
      item.attempt.invalidated &&
      (staleLockedQuizIds.has(item.attempt.quizId) ||
        (isBootstrapMemberOwner && Number.isFinite(attMs) && attMs < PRE_LAUNCH_CLEANUP_CUTOFF_MS));
    if (isStaleInvalidated) {
      if (isBootstrapActor) {
        await deleteDoc(doc(db, attemptsPath, item.docId)).catch(() => {});
      }
      continue;
    }
    cleanAttempts.push(item.attempt);
  }
  quizAttempts = cleanAttempts;

  try {
    const snap = await getDocs(query(collection(db, certsPath), where('userId', '==', cleanUid)));
    certificates = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        userId: appUser?.id || cleanUid,
        memberNumber: String(data.memberNumber || appUser?.memberNumber || ''),
        recipientName: String(data.recipientName || appUser?.name || ''),
        recipientEmail: String(data.recipientEmail || appUser?.email || ''),
        courseId: String(data.courseId || ''),
        courseTitle: String(data.courseTitle || ''),
        track: normalizeTrack(data.track),
        quizScorePercent: Number(data.quizScorePercent || 0),
        issuedAt: timestampToIso(data.issuedAt),
        status: data.status === 'revoked' ? 'revoked' : 'active',
        certificateScope: data.certificateScope === 'lesson' ? 'lesson' : 'course',
        lessonId: typeof data.lessonId === 'string' && data.lessonId ? data.lessonId : undefined,
        lessonTitle: typeof data.lessonTitle === 'string' && data.lessonTitle ? data.lessonTitle : undefined,
        revokedReason: typeof data.revokedReason === 'string' && data.revokedReason ? data.revokedReason : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, certsPath);
  }

  try {
    const snap = await getDocs(query(collection(db, flashcardsPath), where('userId', '==', cleanUid)));
    flashcardReviews = snap.docs.map((d) => {
      const data = d.data();
      const rawQuality = data.lastQuality;
      const lastQuality: FlashcardQuality =
        rawQuality === 'again' || rawQuality === 'hard' || rawQuality === 'good' || rawQuality === 'easy'
          ? rawQuality
          : 'good';
      return {
        id: String(data.id || d.id),
        userId: appUser?.id || cleanUid,
        cardId: String(data.cardId || d.id),
        courseId: String(data.courseId || ''),
        repetitions: Math.max(0, Math.min(1000, Number(data.repetitions || 0))),
        intervalDays: Math.max(0, Math.min(365, Number(data.intervalDays || 0))),
        easeFactor: Math.max(1.3, Math.min(3.0, Number(data.easeFactor || 2.5))),
        lastQuality,
        lastReviewedAt: timestampToIso(data.lastReviewedAt),
        nextReviewAt: timestampToIso(data.nextReviewAt),
        totalReviews: Math.max(1, Math.min(10000, Number(data.totalReviews || 1))),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, flashcardsPath);
  }

  return { enrollments, quizAttempts, quizLocks, certificates, flashcardReviews };
}

/**
 * Persists a single SM-2 flashcard review record to `/users/{uid}/flashcardReviews/{cardId}`
 * using `serverTimestamp()` for `lastReviewedAt` to satisfy strict Firestore timestamp rules.
 */
export async function syncFlashcardReviewToFirestore(
  fbUser: FirebaseUser,
  appUser: PublicUser,
  review: FlashcardReviewRecord,
): Promise<void> {
  if (!fbUser.emailVerified || !fbUser.email) return;

  const uid = sanitizeId(fbUser.uid);
  const cardId = sanitizeId(review.cardId);
  const courseId = sanitizeId(review.courseId);
  const path = `users/${uid}/flashcardReviews/${cardId}`;
  const ref = doc(db, path);

  const profileStatus = await syncUserProfileToFirestore(fbUser, appUser);
  if (profileStatus.accountStatus === 'suspended') return;

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const clampedReps = Math.max(0, Math.min(1000, Math.round(Number(review.repetitions || 0))));
  const clampedInterval = Math.max(0, Math.min(365, Math.round(Number(review.intervalDays || 0))));
  const clampedEase = Math.max(1.3, Math.min(3.0, Number(Number(review.easeFactor || 2.5).toFixed(2))));
  const parsedNextMs = Date.parse(review.nextReviewAt);
  const nextReviewTs = Timestamp.fromDate(
    new Date(Number.isFinite(parsedNextMs) ? parsedNextMs : Date.now() + 24 * 60 * 60 * 1000),
  );
  const lastQuality: FlashcardQuality =
    review.lastQuality === 'again' ||
    review.lastQuality === 'hard' ||
    review.lastQuality === 'good' ||
    review.lastQuality === 'easy'
      ? review.lastQuality
      : 'good';

  if (!existingSnap.exists()) {
    const totalReviews = Math.max(1, Math.min(10000, Math.round(Number(review.totalReviews || 1))));
    try {
      await setDoc(ref, {
        id: cardId,
        userId: uid,
        cardId,
        courseId,
        repetitions: clampedReps,
        intervalDays: clampedInterval,
        easeFactor: clampedEase,
        lastQuality,
        lastReviewedAt: serverTimestamp(),
        nextReviewAt: nextReviewTs,
        totalReviews,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return;
  }

  const prevTotal = Number(existingSnap.data()?.totalReviews || 1);
  const nextTotal = Math.max(prevTotal, Math.min(10000, Math.round(Number(review.totalReviews || prevTotal + 1))));

  try {
    await updateDoc(ref, {
      repetitions: clampedReps,
      intervalDays: clampedInterval,
      easeFactor: clampedEase,
      lastQuality,
      lastReviewedAt: serverTimestamp(),
      nextReviewAt: nextReviewTs,
      totalReviews: nextTotal,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Persists student course progress, immutable quiz attempts, cheating lock records,
 * active certificate records, and spaced repetition flashcard schedules to Cloud Firestore
 * in strict alignment with `firestore.rules`.
 */
export async function syncDashboardToFirestore(
  fbUser: FirebaseUser,
  appUser: PublicUser,
  dashboard: {
    enrollments: Enrollment[];
    quizAttempts: QuizAttempt[];
    quizLocks: QuizLockRecord[];
    certificates: Certificate[];
    flashcardReviews?: FlashcardReviewRecord[];
  },
): Promise<void> {
  if (!fbUser.emailVerified || !fbUser.email) return;

  const uid = sanitizeId(fbUser.uid);

  // Master Gate: guarantee `/users/{uid}` exists before touching subcollections.
  const profileStatus = await syncUserProfileToFirestore(fbUser, appUser);
  if (profileStatus.accountStatus === 'suspended') return;

  const existingSnap = await fetchDashboardFromFirestore(uid, appUser);
  const existingEnrollmentMap = new Map(existingSnap.enrollments.map((e) => [sanitizeId(e.courseId), e]));
  const existingAttemptIds = new Set(existingSnap.quizAttempts.map((a) => sanitizeId(a.id)));
  const existingLockMap = new Map(existingSnap.quizLocks.map((l) => [sanitizeId(l.id), l]));
  const existingCertIds = new Set(existingSnap.certificates.map((c) => sanitizeId(c.id)));

  // 1. Course Enrollments & Lesson/Quiz Progress
  for (const enr of dashboard.enrollments) {
    const courseId = sanitizeId(enr.courseId);
    const path = `users/${uid}/enrollments/${courseId}`;
    const ref = doc(db, path);
    const completedLessons = Array.from(new Set(enr.completedLessonIds || [])).slice(0, 30);
    const completedQuizzes = Array.from(new Set(enr.completedLessonQuizIds || [])).slice(0, 30);
    const completedCoding = Array.from(new Set(enr.completedCodingIds || [])).slice(0, 30);

    const prior = existingEnrollmentMap.get(courseId);
    if (!prior) {
      try {
        await setDoc(ref, {
          userId: uid,
          courseId,
          completedLessonIds: completedLessons,
          completedLessonQuizIds: completedQuizzes,
          completedCodingIds: completedCoding,
          enrolledAt: serverTimestamp(),
          lastAccessedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    } else {
      const mergedLessons = Array.from(new Set([...prior.completedLessonIds, ...completedLessons])).slice(0, 30);
      const mergedQuizzes = Array.from(
        new Set([...(prior.completedLessonQuizIds || []), ...completedQuizzes]),
      ).slice(0, 30);
      const mergedCoding = Array.from(new Set([...prior.completedCodingIds, ...completedCoding])).slice(0, 30);

      const changed =
        JSON.stringify(mergedLessons) !== JSON.stringify(prior.completedLessonIds) ||
        JSON.stringify(mergedQuizzes) !== JSON.stringify(prior.completedLessonQuizIds || []) ||
        JSON.stringify(mergedCoding) !== JSON.stringify(prior.completedCodingIds);

      if (changed) {
        try {
          await updateDoc(ref, {
            completedLessonIds: mergedLessons,
            completedLessonQuizIds: mergedQuizzes,
            completedCodingIds: mergedCoding,
            lastAccessedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
    }
  }

  // 2. Immutable Quiz Attempt Records (create only)
  for (const att of dashboard.quizAttempts) {
    const attemptId = sanitizeId(att.id);
    if (existingAttemptIds.has(attemptId)) continue;

    const path = `users/${uid}/quizAttempts/${attemptId}`;
    const ref = doc(db, path);
    const payload: Record<string, unknown> = {
      id: attemptId,
      userId: uid,
      quizId: sanitizeId(att.quizId),
      courseId: sanitizeId(att.courseId),
      scope: att.scope === 'lesson' ? 'lesson' : 'course',
      scorePercent: Math.max(0, Math.min(100, Math.round(Number(att.scorePercent || 0)))),
      correctCount: Math.max(0, Math.min(100, Math.round(Number(att.correctCount || 0)))),
      totalCount: Math.max(0, Math.min(100, Math.round(Number(att.totalCount || 0)))),
      passed: Boolean(att.passed),
      invalidated: Boolean(att.invalidated),
      submittedAt: serverTimestamp(),
    };
    if (att.quizTitle) payload.quizTitle = clampString(att.quizTitle, 200);
    if (att.lessonId) payload.lessonId = clampString(att.lessonId, 128);
    if (att.lessonTitle) payload.lessonTitle = clampString(att.lessonTitle, 200);
    if (att.invalidationReason) payload.invalidationReason = clampString(att.invalidationReason, 400);
    const cleanBreakdown = sanitizeBreakdown(att.breakdown);
    if (cleanBreakdown.length > 0) {
      payload.breakdown = cleanBreakdown;
    }

    try {
      await setDoc(ref, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  // 3. Quiz Lock Records (students may only create/increment locked state; admin unlocks only)
  const isBootstrapOwnerSync = fbUser.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
  for (const lock of dashboard.quizLocks) {
    const lockId = sanitizeId(lock.id);
    if (isStaleTestLockCandidate(lockId, lock.unlockNote, lock.lockedAt, isBootstrapOwnerSync)) {
      continue;
    }
    const path = `users/${uid}/quizLocks/${lockId}`;
    const ref = doc(db, path);
    const prior = existingLockMap.get(lockId);

    if (!prior && lock.status === 'locked') {
      const payload: Record<string, unknown> = {
        id: lockId,
        userId: uid,
        quizId: sanitizeId(lock.quizId),
        quizTitle: clampString(lock.quizTitle || 'Heurama Assessment', 200) || 'Heurama Assessment',
        courseId: sanitizeId(lock.courseId),
        scope: lock.scope === 'lesson' ? 'lesson' : 'course',
        reason: clampString(lock.reason || 'Academic integrity rule triggered', 400),
        lockCount: 1,
        status: 'locked',
        lockedAt: serverTimestamp(),
        permanentlyRetained: true,
      };
      if (lock.lessonId) payload.lessonId = clampString(lock.lessonId, 128);
      if (lock.lessonTitle) payload.lessonTitle = clampString(lock.lessonTitle, 200);

      try {
        await setDoc(ref, payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    } else if (
      prior &&
      lock.status === 'locked' &&
      (prior.status !== 'locked' || lock.lockCount > prior.lockCount)
    ) {
      try {
        await updateDoc(ref, {
          status: 'locked',
          lockedAt: serverTimestamp(),
          lockCount: Math.max(prior.lockCount, Math.min(1000, Number(lock.lockCount || 1))),
          reason: clampString(lock.reason || prior.reason, 400),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    } else if (prior && prior.status === 'locked' && lock.status === 'unlocked' && lock.unlockedAt) {
      // Heal a stale locked copy: an admin unlocked this quiz on the server
      // (unlockedAt is the admin's stamp), so mirror the unlock here. Without
      // this the student's offline copy stays locked forever and the quiz
      // looks locked again after every admin unlock.
      try {
        await updateDoc(ref, {
          status: 'unlocked',
          unlockedAt: serverTimestamp(),
          unlockedBy: clampString(lock.unlockedBy || 'LifeVika Administrator', 160),
          unlockNote: clampString(lock.unlockNote || 'Unlocked by Administrator', 400),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    }
  }

  // 4. Certificates (owner creates active certificates only; admin revokes/restores)
  const existingCertStatusMap = new Map(existingSnap.certificates.map((c) => [sanitizeId(c.id), c.status]));
  const ensureRegistryEntry = async (cleanCertId: string) => {
    try {
      const regRef = doc(db, 'certificateRegistry', cleanCertId);
      const regSnap = await getDoc(regRef);
      if (!regSnap.exists()) {
        await setDoc(regRef, {
          id: cleanCertId,
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-fatal if certificate registry mirror write is offline or restricted
    }
  };

  for (const cert of dashboard.certificates) {
    const certId = sanitizeId(cert.id);
    if (existingCertIds.has(certId)) {
      if (existingCertStatusMap.get(certId) === 'active') {
        await ensureRegistryEntry(certId);
      }
      continue;
    }
    if (cert.status !== 'active') continue;

    const path = `users/${uid}/certificates/${certId}`;
    const ref = doc(db, path);
    const certPayload: Record<string, unknown> = {
      id: certId,
      userId: uid,
      memberNumber: sanitizeMemberNumber(cert.memberNumber || appUser.memberNumber),
      recipientName: clampString(cert.recipientName || appUser.name, 100) || 'Heurama Student',
      recipientEmail: fbUser.email,
      courseId: sanitizeId(cert.courseId),
      courseTitle: clampString(cert.courseTitle, 200) || 'Heurama Course',
      track: normalizeTrack(cert.track),
      quizScorePercent: Math.max(0, Math.min(100, Math.round(Number(cert.quizScorePercent || 0)))),
      issuedAt: serverTimestamp(),
      status: 'active',
      certificateScope: cert.certificateScope === 'lesson' ? 'lesson' : 'course',
    };
    if (cert.certificateScope === 'lesson') {
      if (cert.lessonId) certPayload.lessonId = clampString(cert.lessonId, 128);
      if (cert.lessonTitle) certPayload.lessonTitle = clampString(cert.lessonTitle, 200);
    }
    try {
      await setDoc(ref, certPayload);
      await ensureRegistryEntry(certId);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  // 5. Spaced Repetition Flashcard Review Schedules
  const existingFlashcardMap = new Map(existingSnap.flashcardReviews.map((f) => [sanitizeId(f.cardId), f]));
  for (const fc of dashboard.flashcardReviews || []) {
    const cardId = sanitizeId(fc.cardId);
    const courseId = sanitizeId(fc.courseId);
    const path = `users/${uid}/flashcardReviews/${cardId}`;
    const ref = doc(db, path);
    const prior = existingFlashcardMap.get(cardId);
    const clampedReps = Math.max(0, Math.min(1000, Math.round(Number(fc.repetitions || 0))));
    const clampedInterval = Math.max(0, Math.min(365, Math.round(Number(fc.intervalDays || 0))));
    const clampedEase = Math.max(1.3, Math.min(3.0, Number(Number(fc.easeFactor || 2.5).toFixed(2))));
    const parsedNextMs = Date.parse(fc.nextReviewAt);
    const nextReviewTs = Timestamp.fromDate(
      new Date(Number.isFinite(parsedNextMs) ? parsedNextMs : Date.now() + 24 * 60 * 60 * 1000),
    );
    const lastQuality: FlashcardQuality =
      fc.lastQuality === 'again' ||
      fc.lastQuality === 'hard' ||
      fc.lastQuality === 'good' ||
      fc.lastQuality === 'easy'
        ? fc.lastQuality
        : 'good';

    if (!prior) {
      const totalReviews = Math.max(1, Math.min(10000, Math.round(Number(fc.totalReviews || 1))));
      try {
        await setDoc(ref, {
          id: cardId,
          userId: uid,
          cardId,
          courseId,
          repetitions: clampedReps,
          intervalDays: clampedInterval,
          easeFactor: clampedEase,
          lastQuality,
          lastReviewedAt: serverTimestamp(),
          nextReviewAt: nextReviewTs,
          totalReviews,
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    } else if (fc.totalReviews > prior.totalReviews) {
      const nextTotal = Math.max(prior.totalReviews, Math.min(10000, Math.round(Number(fc.totalReviews))));
      try {
        await updateDoc(ref, {
          repetitions: clampedReps,
          intervalDays: clampedInterval,
          easeFactor: clampedEase,
          lastQuality,
          lastReviewedAt: serverTimestamp(),
          nextReviewAt: nextReviewTs,
          totalReviews: nextTotal,
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    }
  }
}

export async function syncCertificateStatusToRegistry(
  certId: string,
  status: 'active' | 'revoked',
): Promise<void> {
  const cleanId = sanitizeId(certId.trim().replace(/^#+/, '').toUpperCase(), '');
  if (!cleanId) return;
  const path = `certificateRegistry/${cleanId}`;
  try {
    await setDoc(doc(db, 'certificateRegistry', cleanId), {
      id: cleanId,
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function verifyCertificateInRegistry(
  certId: string,
): Promise<{ found: boolean; active: boolean }> {
  const cleanId = sanitizeId(certId.trim().replace(/^#+/, '').replace(/\s+/g, '').toUpperCase(), '');
  if (!cleanId) return { found: false, active: false };
  try {
    const snap = await getDoc(doc(db, 'certificateRegistry', cleanId));
    if (!snap.exists()) return { found: false, active: false };
    const data = snap.data();
    return { found: true, active: data.status === 'active' };
  } catch {
    return { found: false, active: false };
  }
}

export interface SaveManualCertificateInput {
  id: string;
  recipientName: string;
  recipientEmail?: string;
  recipientPhone?: string;
  dateIssuedLabel: string;
  note?: string;
  status: 'active' | 'revoked';
}

function normalizeManualCertId(raw: string): string {
  return raw.trim().replace(/^#+/, '').replace(/\s+/g, '').toUpperCase();
}

export async function fetchManualCertificatesFromFirestore(): Promise<ManualCertificateRecord[]> {
  if (!auth.currentUser?.emailVerified) return [];
  const path = 'manualCertificates';
  try {
    const snap = await getDocs(collection(db, path));
    const records: ManualCertificateRecord[] = [];
    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      const id = typeof data.id === 'string' && data.id ? data.id : d.id;
      const createdAt =
        data.createdAt instanceof Timestamp
          ? data.createdAt.toDate().toISOString()
          : typeof data.createdAt === 'string'
            ? data.createdAt
            : new Date().toISOString();
      const updatedAt =
        data.updatedAt instanceof Timestamp
          ? data.updatedAt.toDate().toISOString()
          : typeof data.updatedAt === 'string'
            ? data.updatedAt
            : createdAt;
      records.push({
        id,
        recipientName: typeof data.recipientName === 'string' ? data.recipientName : '',
        recipientEmail: typeof data.recipientEmail === 'string' && data.recipientEmail ? data.recipientEmail : undefined,
        recipientPhone: typeof data.recipientPhone === 'string' && data.recipientPhone ? data.recipientPhone : undefined,
        dateIssuedLabel: typeof data.dateIssuedLabel === 'string' ? data.dateIssuedLabel : '',
        note: typeof data.note === 'string' && data.note ? data.note : undefined,
        status: data.status === 'revoked' ? 'revoked' : 'active',
        createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
        createdAt,
        updatedAt,
      });
    }
    records.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    return records;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function saveManualCertificateToFirestore(
  input: SaveManualCertificateInput,
): Promise<ManualCertificateRecord> {
  const cleanId = normalizeManualCertId(input.id);
  if (!/^[A-Z0-9][A-Z0-9_-]{2,63}$/.test(cleanId)) {
    throw new Error('Certificate ID must be 3-64 characters using letters, numbers, hyphens, or underscores.');
  }
  const recipientName = input.recipientName.trim().slice(0, 100);
  const recipientEmail = (input.recipientEmail || '').trim().toLowerCase().slice(0, 160);
  const recipientPhone = (input.recipientPhone || '').trim().slice(0, 30);
  const dateIssuedLabel = input.dateIssuedLabel.trim().slice(0, 64);
  const note = (input.note || '').trim().slice(0, 200);
  const status: 'active' | 'revoked' = input.status === 'revoked' ? 'revoked' : 'active';
  const createdBy = (auth.currentUser?.email || 'admin').slice(0, 160);

  const path = `manualCertificates/${cleanId}`;
  const docRef = doc(db, 'manualCertificates', cleanId);
  const existing = await getDoc(docRef);
  const nowIso = new Date().toISOString();

  const payload: Record<string, unknown> = {
    id: cleanId,
    recipientName,
    dateIssuedLabel,
    status,
    createdBy,
    updatedAt: serverTimestamp(),
  };
  if (recipientEmail) payload.recipientEmail = recipientEmail;
  if (recipientPhone) payload.recipientPhone = recipientPhone;
  if (note) payload.note = note;

  try {
    if (existing.exists()) {
      const existingData = existing.data();
      payload.createdAt = existingData.createdAt || serverTimestamp();
      payload.createdBy = typeof existingData.createdBy === 'string' && existingData.createdBy ? existingData.createdBy : createdBy;
      await setDoc(docRef, payload);
    } else {
      payload.createdAt = serverTimestamp();
      await setDoc(docRef, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  await syncCertificateStatusToRegistry(cleanId, status);

  const createdAtIso =
    existing.exists() && existing.data().createdAt instanceof Timestamp
      ? (existing.data().createdAt as Timestamp).toDate().toISOString()
      : nowIso;

  return {
    id: cleanId,
    recipientName,
    ...(recipientEmail ? { recipientEmail } : {}),
    ...(recipientPhone ? { recipientPhone } : {}),
    dateIssuedLabel,
    ...(note ? { note } : {}),
    status,
    createdBy: String(payload.createdBy),
    createdAt: createdAtIso,
    updatedAt: nowIso,
  };
}

export async function setManualCertificateStatusInFirestore(
  certId: string,
  status: 'active' | 'revoked',
): Promise<void> {
  const cleanId = normalizeManualCertId(certId);
  if (!cleanId) return;
  const path = `manualCertificates/${cleanId}`;
  try {
    await updateDoc(doc(db, 'manualCertificates', cleanId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  await syncCertificateStatusToRegistry(cleanId, status);
}

export async function deleteManualCertificateFromFirestore(certId: string): Promise<void> {
  const cleanId = normalizeManualCertId(certId);
  if (!cleanId) return;
  const path = `manualCertificates/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'manualCertificates', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  // certificateRegistry forbids delete; mark revoked so public checker reports Not Valid.
  await syncCertificateStatusToRegistry(cleanId, 'revoked').catch(() => {});
}

export interface FirestoreAdminSnapshot {
  members: PublicUser[];
  enrollments: Enrollment[];
  quizAttempts: QuizAttempt[];
  quizLocks: QuizLockRecord[];
  certificates: Certificate[];
}

const ADMIN_SYNTHETIC_NAME_RE =
  /^(e2e tester|quiz tester|smoke test|verify student|e2e learner|testing student|test student|tester)$/i;
const ADMIN_SYNTHETIC_EMAIL_RE =
  /^(teststudent@lifevika\.org|(?:e2e|quiz|smoke|verify|demo|testing)[._-][a-z0-9._-]+@example\.(?:com|edu|org)|tester@.*)$/i;

/**
 * Reads all non-deleted member profiles, enrollments, quiz attempts, cheating locks,
 * and certificates from Cloud Firestore so the Admin / Staff Console always displays
 * members, cheating alerts, and certificates regardless of whether they used Google static
 * mode or the Express server.
 */
export async function fetchFirestoreAdminSnapshot(): Promise<FirestoreAdminSnapshot> {
  const empty: FirestoreAdminSnapshot = {
    members: [],
    enrollments: [],
    quizAttempts: [],
    quizLocks: [],
    certificates: [],
  };
  if (!auth.currentUser?.emailVerified) return empty;

  let usersSnap;
  try {
    usersSnap = await getDocs(collection(db, 'users'));
  } catch {
    return empty;
  }

  const members: PublicUser[] = [];
  const enrollments: Enrollment[] = [];
  const quizAttempts: QuizAttempt[] = [];
  const quizLocks: QuizLockRecord[] = [];
  const certificates: Certificate[] = [];

  for (const userDoc of usersSnap.docs) {
    const data = userDoc.data();
    const uid = userDoc.id;
    const accountStatus: AccountStatus =
      data.accountStatus === 'suspended' || data.accountStatus === 'deleted' ? data.accountStatus : 'active';
    const rawName = String(data.name || 'Heurama Student');
    const rawEmail = String(data.email || '');
    if (
      accountStatus === 'deleted' ||
      !rawEmail ||
      ADMIN_SYNTHETIC_NAME_RE.test(rawName.trim()) ||
      ADMIN_SYNTHETIC_EMAIL_RE.test(rawEmail.trim())
    ) {
      continue;
    }

    const memberUser: PublicUser = {
      id: uid,
      firebaseUid: uid,
      memberNumber: String(data.memberNumber || ''),
      name: rawName,
      email: rawEmail,
      schoolName: typeof data.schoolName === 'string' && data.schoolName ? data.schoolName : undefined,
      districtName: typeof data.districtName === 'string' && data.districtName ? data.districtName : undefined,
      phoneNumber: typeof data.phoneNumber === 'string' && data.phoneNumber ? data.phoneNumber : undefined,
      acceptedTermsAt:
        typeof data.acceptedTermsAt === 'string' && data.acceptedTermsAt ? data.acceptedTermsAt : undefined,
      role: data.role === 'admin' || data.role === 'staff' ? data.role : 'student',
      accountStatus,
      trackInterest: VALID_TRACKS.includes(data.trackInterest as ProgramTrack)
        ? (data.trackInterest as ProgramTrack)
        : 'healthcare',
      selectedSections: Array.isArray(data.selectedSections)
        ? data.selectedSections.filter((s): s is ProgramTrack => VALID_TRACKS.includes(s as ProgramTrack))
        : ['healthcare'],
      dismissedAnnouncementIds: Array.isArray(data.dismissedAnnouncementIds)
        ? data.dismissedAnnouncementIds.filter((x): x is string => typeof x === 'string')
        : [],
      bio: String(data.bio || ''),
      createdAt: timestampToIso(data.createdAt),
      updatedAt: timestampToIso(data.updatedAt),
    };

    members.push(memberUser);

    try {
      const dash = await fetchDashboardFromFirestore(uid, memberUser);
      enrollments.push(...dash.enrollments);
      quizAttempts.push(...dash.quizAttempts);
      quizLocks.push(...dash.quizLocks);
      certificates.push(...dash.certificates);
    } catch {
      // Skip subcollections if current staff user lacks list permission
    }
  }

  return { members, enrollments, quizAttempts, quizLocks, certificates };
}

export async function syncQuizLockActionToFirestore(
  userIdOrUid: string,
  lockId: string,
  action: 'unlock' | 'delete',
  options?: { unlockedBy?: string; unlockNote?: string; quizId?: string },
): Promise<void> {
  if (!auth.currentUser?.emailVerified || !userIdOrUid || !lockId) return;
  const cleanUid = sanitizeId(userIdOrUid, '');
  const cleanLockId = sanitizeId(lockId, '');
  if (!cleanUid || !cleanLockId) return;

  try {
    const lockRef = doc(db, `users/${cleanUid}/quizLocks`, cleanLockId);
    const lockSnap = await getDoc(lockRef);
    if (lockSnap.exists()) {
      if (action === 'unlock') {
        await updateDoc(lockRef, {
          status: 'unlocked',
          unlockedAt: serverTimestamp(),
          unlockedBy: clampString(options?.unlockedBy || BOOTSTRAP_ADMIN_EMAIL, 160),
          unlockNote: clampString(options?.unlockNote || 'Unlocked by Administrator', 400),
        });
      } else {
        await deleteDoc(lockRef);
      }
    }

    if (action === 'unlock' && options?.quizId) {
      // A student can hold duplicate locked records for the same quiz
      // (server + offline-synced copies). Clear every still-locked sibling
      // for this quiz so one admin unlock fully restores it.
      const siblingsSnap = await getDocs(
        query(
          collection(db, `users/${cleanUid}/quizLocks`),
          where('quizId', '==', options.quizId),
          where('status', '==', 'locked'),
        ),
      );
      for (const siblingDoc of siblingsSnap.docs) {
        await updateDoc(siblingDoc.ref, {
          status: 'unlocked',
          unlockedAt: serverTimestamp(),
          unlockedBy: clampString(options?.unlockedBy || BOOTSTRAP_ADMIN_EMAIL, 160),
          unlockNote: clampString(options?.unlockNote || 'Unlocked by Administrator', 400),
        }).catch(() => {});
      }
    }

    if (action === 'delete' && options?.quizId) {
      const attemptsSnap = await getDocs(
        query(collection(db, `users/${cleanUid}/quizAttempts`), where('userId', '==', cleanUid)),
      );
      for (const attDoc of attemptsSnap.docs) {
        const data = attDoc.data();
        if (data.invalidated === true && data.quizId === options.quizId) {
          await deleteDoc(doc(db, `users/${cleanUid}/quizAttempts`, attDoc.id)).catch(() => {});
        }
      }
    }
  } catch {
    // Non-fatal when target member is password-only without Firestore doc
  }
}

export async function syncUserCertificateStatusToFirestore(
  userIdOrUid: string,
  certId: string,
  status: 'active' | 'revoked',
  revokedReason?: string,
): Promise<void> {
  if (!auth.currentUser?.emailVerified || !certId) return;
  const cleanCertId = sanitizeId(certId.trim().replace(/^#+/, '').toUpperCase(), '');
  if (!cleanCertId) return;

  if (userIdOrUid) {
    const cleanUid = sanitizeId(userIdOrUid, '');
    if (cleanUid) {
      try {
        const certRef = doc(db, `users/${cleanUid}/certificates`, cleanCertId);
        const certSnap = await getDoc(certRef);
        if (certSnap.exists()) {
          await updateDoc(certRef, {
            status,
            revokedReason: status === 'revoked' ? clampString(revokedReason || 'Suspended by Administrator', 300) : '',
          });
        }
      } catch {
        // Non-fatal
      }
    }
  }

  await syncCertificateStatusToRegistry(cleanCertId, status).catch(() => {});
}

export async function createMemberProfileInFirestore(input: {
  id: string;
  memberNumber: string;
  name: string;
  email: string;
  phoneNumber?: string;
  schoolName?: string;
  districtName?: string;
  trackInterest?: ProgramTrack;
  selectedSections?: ProgramTrack[];
}): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  const cleanUid = sanitizeId(input.id, '');
  if (!cleanUid) return;
  const track = normalizeTrack(input.trackInterest);
  const sections = normalizeSections(input.selectedSections, track);
  const payload: Record<string, unknown> = {
    uid: cleanUid,
    memberNumber: sanitizeMemberNumber(input.memberNumber),
    name: clampString(input.name, 100),
    email: clampString(input.email.toLowerCase(), 160),
    trackInterest: track,
    selectedSections: sections,
    role: 'student',
    accountStatus: 'active',
    bio: '',
    dismissedAnnouncementIds: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.phoneNumber?.trim()) payload.phoneNumber = clampString(input.phoneNumber, 30);
  if (input.schoolName?.trim()) payload.schoolName = clampString(input.schoolName, 140);
  if (input.districtName?.trim()) payload.districtName = clampString(input.districtName, 140);
  const path = `users/${cleanUid}`;
  try {
    await setDoc(doc(db, 'users', cleanUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncMemberMutationToFirestore(
  userIdOrUid: string,
  patch: {
    role?: UserRole;
    permissions?: StaffPermission[];
    accountStatus?: AccountStatus;
    name?: string;
    memberNumber?: string;
    phoneNumber?: string;
    schoolName?: string;
    districtName?: string;
    trackInterest?: ProgramTrack;
    selectedSections?: ProgramTrack[];
    email?: string;
  },
): Promise<void> {
  if (!auth.currentUser?.emailVerified || !userIdOrUid) return;
  const cleanUid = sanitizeId(userIdOrUid, '');
  if (!cleanUid) return;

  try {
    const userRef = doc(db, 'users', cleanUid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;

    const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.role === 'student' || patch.role === 'staff' || patch.role === 'admin') {
      updates.role = patch.role;
    }
    if (patch.accountStatus === 'active' || patch.accountStatus === 'suspended') {
      updates.accountStatus = patch.accountStatus;
    }
    if (typeof patch.name === 'string' && patch.name.trim().length >= 2) {
      updates.name = clampString(patch.name, 100);
    }
    if (typeof patch.memberNumber === 'string' && patch.memberNumber.trim().length >= 4) {
      updates.memberNumber = sanitizeMemberNumber(patch.memberNumber);
    }
    if (typeof patch.phoneNumber === 'string') {
      updates.phoneNumber = clampString(patch.phoneNumber, 30);
    }
    if (typeof patch.schoolName === 'string') {
      updates.schoolName = clampString(patch.schoolName, 140);
    }
    if (typeof patch.districtName === 'string') {
      updates.districtName = clampString(patch.districtName, 140);
    }
    if (typeof patch.email === 'string' && patch.email.trim().length >= 3) {
      updates.email = clampString(patch.email.toLowerCase(), 160);
    }
    if (patch.trackInterest && VALID_TRACKS.includes(patch.trackInterest)) {
      updates.trackInterest = patch.trackInterest;
    }
    if (Array.isArray(patch.selectedSections) && patch.selectedSections.length > 0) {
      updates.selectedSections = normalizeSections(patch.selectedSections, patch.trackInterest);
    }

    await updateDoc(userRef, updates).catch(() => {});

    if (patch.role === 'admin' || patch.role === 'staff') {
      const adminRef = doc(db, 'admins', cleanUid);
      const adminSnap = await getDoc(adminRef);
      const targetEmail = clampString(patch.email || String(snap.data().email || ''), 160);
      const perms =
        patch.role === 'admin'
          ? [
              'analytics',
              'members',
              'quiz-locks',
              'coding',
              'courses',
              'quizzes',
              'certificates',
              'announcements',
              'contacts',
              'audit',
            ]
          : (patch.permissions || []).slice(0, 12);
      if (targetEmail) {
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid: cleanUid,
            email: targetEmail,
            role: patch.role,
            permissions: perms,
            grantedBy: clampString(auth.currentUser.email || auth.currentUser.uid, 128),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        } else {
          await updateDoc(adminRef, {
            role: patch.role,
            permissions: perms,
            email: targetEmail,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
    } else if (patch.role === 'student') {
      await deleteDoc(doc(db, 'admins', cleanUid)).catch(() => {});
    }
  } catch {
    // Non-fatal if target does not exist in Firestore
  }
}

const VALID_ALERT_TYPES: AdminAlertType[] = [
  'quiz-lock',
  'certificate-issued',
  'coding-submission',
  'contact-submission',
  'member-registered',
];

/**
 * Emits a real-time administrative alert into `/adminAlerts/{alertId}` so signed-in
 * admins and staff receive instant updates across browser tabs and devices.
 */
export async function emitAdminAlertToFirestore(
  fbUser: FirebaseUser | null | undefined,
  alert: {
    type: AdminAlertType;
    actorName: string;
    title: string;
    detail: string;
    severity?: 'info' | 'success' | 'warning' | 'critical';
  },
): Promise<void> {
  if (!fbUser || !fbUser.emailVerified || !fbUser.email) return;
  const uid = sanitizeId(fbUser.uid);
  const alertId = sanitizeId(`alr-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`);
  const safeType: AdminAlertType = VALID_ALERT_TYPES.includes(alert.type) ? alert.type : 'contact-submission';
  const safeSeverity =
    alert.severity === 'info' ||
    alert.severity === 'success' ||
    alert.severity === 'warning' ||
    alert.severity === 'critical'
      ? alert.severity
      : safeType === 'quiz-lock'
        ? 'critical'
        : safeType === 'certificate-issued'
          ? 'success'
          : 'info';

  const payload = {
    id: alertId,
    type: safeType,
    userId: uid,
    actorName: clampString(alert.actorName || fbUser.displayName || 'Heurama Member', 100) || 'Heurama Member',
    actorEmail: fbUser.email,
    title: clampString(alert.title, 160) || 'New activity recorded',
    detail: clampString(alert.detail, 400) || 'An event occurred on Heurama.',
    severity: safeSeverity,
    acknowledged: false,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'adminAlerts', alertId), payload);
  } catch {
    // Non-fatal alert emit failure
  }
}

/**
 * Subscribes to the latest 30 administrative alerts via Firestore `onSnapshot`
 * for instant real-time updates inside the Admin / Staff console.
 */
export function subscribeToAdminAlertsFromFirestore(
  onAlerts: (alerts: AdminAlertRecord[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  if (!auth.currentUser?.emailVerified) {
    return () => {};
  }
  const alertsQuery = query(
    collection(db, 'adminAlerts'),
    orderBy('createdAt', 'desc'),
    limit(30),
  );
  return onSnapshot(
    alertsQuery,
    (snap) => {
      const items: AdminAlertRecord[] = snap.docs.map((d) => {
        const data = d.data();
        const rawType = data.type as AdminAlertType;
        const type: AdminAlertType = VALID_ALERT_TYPES.includes(rawType) ? rawType : 'contact-submission';
        const severity =
          data.severity === 'info' ||
          data.severity === 'success' ||
          data.severity === 'warning' ||
          data.severity === 'critical'
            ? data.severity
            : 'info';
        return {
          id: String(data.id || d.id),
          type,
          userId: String(data.userId || ''),
          actorName: String(data.actorName || 'Heurama Member'),
          actorEmail: String(data.actorEmail || ''),
          title: String(data.title || 'New Alert'),
          detail: String(data.detail || ''),
          severity,
          acknowledged: Boolean(data.acknowledged),
          createdAt: timestampToIso(data.createdAt),
        };
      });
      onAlerts(items);
    },
    (err) => {
      onError?.(err);
    },
  );
}

/**
 * Marks a live administrative alert as acknowledged by staff/admin.
 */
export async function acknowledgeAdminAlertInFirestore(alertId: string): Promise<void> {
  if (!auth.currentUser?.emailVerified || !alertId) return;
  const cleanId = sanitizeId(alertId, '');
  if (!cleanId) return;
  try {
    await updateDoc(doc(db, 'adminAlerts', cleanId), {
      acknowledged: true,
    });
  } catch {
    // Non-fatal
  }
}
