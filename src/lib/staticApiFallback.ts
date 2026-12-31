import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { getLessonQuiz, getLessonQuizMeta } from '../../server/lessonQuizzes';
import { SEED_ANNOUNCEMENTS, SEED_COURSES, SEED_QUIZZES } from '../../server/seedData';
import type { Course as ServerCourse, Quiz as ServerQuiz } from '../../server/types';
import {
  ALL_STAFF_PERMISSIONS,
  type Certificate,
  type Course,
  type Enrollment,
  type FlashcardQuality,
  type FlashcardReviewRecord,
  type ProgramTrack,
  type PublicQuiz,
  type PublicUser,
  type QuizAttempt,
  type QuizLockRecord,
  type QuizQuestionBreakdown,
  type StaffPermission,
  type UserRole,
} from '../types';
import { FLASHCARDS_BANK } from '../data/flashcards';
import { ApiError } from './apiError';
import { auth, db } from './firebase';
import {
  createMemberProfileInFirestore,
  deleteManualCertificateFromFirestore,
  emitAdminAlertToFirestore,
  fetchDashboardFromFirestore,
  fetchManualCertificatesFromFirestore,
  saveManualCertificateToFirestore,
  setManualCertificateStatusInFirestore,
  syncCertificateStatusToRegistry,
  syncDashboardToFirestore,
  syncFlashcardReviewToFirestore,
  syncMemberMutationToFirestore,
  syncUserProfileToFirestore,
  verifyCertificateInRegistry,
} from './firestoreSync';
import { computeNextFlashcardSchedule } from './spacedRepetition';

const VALID_TRACKS: ProgramTrack[] = ['healthcare', 'business', 'computer-science'];
const BOOTSTRAP_ADMIN_EMAIL = 'lifevikasupport@gmail.com';
const TOKEN_PREFIX = 'firebase-static-';

interface StaticQuizSessionQuestion {
  id: string;
  prompt: string;
  options: string[];
  shuffledCorrectIndex: number;
  explanation: string;
  source?: string;
}

interface StaticQuizSession {
  id: string;
  userId: string;
  quizId: string;
  courseId: string;
  scope: 'course' | 'lesson';
  lessonId?: string;
  lessonTitle?: string;
  questions: StaticQuizSessionQuestion[];
  createdAt: number;
}

const staticQuizSessions = new Map<string, StaticQuizSession>();

function secureRandomInt(max: number): number {
  if (max <= 1) return 0;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % max;
  }
  return Math.floor(Math.random() * max);
}

function shuffleCrypto<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = secureRandomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

function deriveMemberNumber(uid: string): string {
  let hash = 2166136261;
  for (let i = 0; i < uid.length; i += 1) {
    hash ^= uid.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const num = 1000000 + (Math.abs(hash) % 8999999);
  return `HR${num}`;
}

function generateRandomHrStudentId(): string {
  return `HR${1000000 + secureRandomInt(9000000)}`;
}

function randomSixDigits(): string {
  return String(100000 + secureRandomInt(900000));
}

function decodeSlugSafe(raw: string): string {
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

function parseUrl(pathWithQuery: string): { pathname: string; searchParams: URLSearchParams } {
  const url = new URL(pathWithQuery, 'https://lifevika.local');
  return {
    pathname: url.pathname.replace(/\/+$/, '') || '/',
    searchParams: url.searchParams,
  };
}

function stripCourseForVisitor(course: ServerCourse): Course {
  return {
    ...course,
    imageUrl: '',
    requiresAuth: true,
    lessons: course.lessons.map((l) => ({
      id: l.id,
      title: l.title,
      durationMinutes: l.durationMinutes,
      summary: l.summary,
      hasCodingLab: Boolean(l.codingExercise),
      ...getLessonQuizMeta(course, l),
      contentSections: [],
    })),
  };
}

function stripCourseForMember(course: ServerCourse): Course {
  return {
    ...course,
    imageUrl: '',
    requiresAuth: false,
    lessons: course.lessons.map((l) => ({
      ...l,
      hasCodingLab: Boolean(l.codingExercise),
      ...getLessonQuizMeta(course, l),
      codingExercise: l.codingExercise
        ? {
            ...l.codingExercise,
            sampleSolution: '',
          }
        : undefined,
    })),
  };
}

function resolveQuizById(
  quizId: string,
): { quiz: ServerQuiz; course?: ServerCourse; lesson?: ServerCourse['lessons'][number] } | null {
  const mastery = SEED_QUIZZES.find((q) => q.id === quizId && q.published !== false);
  if (mastery) {
    const course = SEED_COURSES.find((c) => c.id === mastery.courseId && c.published !== false);
    return { quiz: mastery, course };
  }
  if (quizId.startsWith('lquiz-')) {
    const remainder = quizId.slice('lquiz-'.length);
    const sepIdx = remainder.lastIndexOf('--');
    if (sepIdx > 0) {
      const courseId = remainder.slice(0, sepIdx);
      const lessonId = remainder.slice(sepIdx + 2);
      const course = SEED_COURSES.find((c) => c.id === courseId && c.published !== false);
      const lesson = course?.lessons.find((l) => l.id === lessonId);
      if (course && lesson) {
        return { quiz: getLessonQuiz(course, lesson), course, lesson };
      }
    }
  }
  return null;
}

function enrichStaticAttempt(attempt: QuizAttempt): QuizAttempt {
  if (attempt.quizTitle) return attempt;
  const resolved = resolveQuizById(attempt.quizId);
  if (resolved) {
    return { ...attempt, quizTitle: resolved.quiz.title };
  }
  if (attempt.lessonTitle) {
    return { ...attempt, quizTitle: `Lesson Quiz: ${attempt.lessonTitle}` };
  }
  return attempt;
}

function stripQuizAnswers(quiz: ServerQuiz, includeQuestions = true, session?: StaticQuizSession): PublicQuiz {
  if (session) {
    return {
      id: quiz.id,
      courseId: quiz.courseId,
      track: quiz.track,
      title: quiz.title,
      passingScore: quiz.passingScore,
      published: quiz.published,
      scope: quiz.scope || 'course',
      lessonId: quiz.lessonId,
      lessonTitle: quiz.lessonTitle,
      questionCount: session.questions.length,
      totalBankCount: quiz.questions.length,
      quizSessionId: session.id,
      questions: includeQuestions
        ? session.questions.map((q) => ({
            id: q.id,
            prompt: q.prompt,
            options: q.options,
          }))
        : [],
    };
  }
  return {
    id: quiz.id,
    courseId: quiz.courseId,
    track: quiz.track,
    title: quiz.title,
    passingScore: quiz.passingScore,
    published: quiz.published,
    scope: quiz.scope || 'course',
    lessonId: quiz.lessonId,
    lessonTitle: quiz.lessonTitle,
    questionCount: quiz.questions.length >= 20 ? 20 : quiz.questions.length,
    totalBankCount: quiz.questions.length,
    questions: includeQuestions
      ? quiz.questions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          options: q.options,
        }))
      : [],
  };
}

function buildRandomizedQuizSession(quiz: ServerQuiz, userId: string): StaticQuizSession {
  const shuffledBank = shuffleCrypto(quiz.questions);
  const targetCount = shuffledBank.length >= 20 ? 20 : shuffledBank.length;

  const selectedQuestions: StaticQuizSessionQuestion[] = shuffledBank.slice(0, targetCount).map((q) => {
    const indexedOptions = q.options.map((text, idx) => ({
      text,
      isCorrect: idx === q.correctIndex,
    }));
    const shuffledOptions = shuffleCrypto(indexedOptions);
    const shuffledCorrectIndex = Math.max(
      0,
      shuffledOptions.findIndex((o) => o.isCorrect),
    );
    return {
      id: q.id,
      prompt: q.prompt,
      options: shuffledOptions.map((o) => o.text),
      shuffledCorrectIndex,
      explanation: q.explanation,
      source: q.source,
    };
  });

  const sessionId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `static-qs-${crypto.randomUUID()}`
      : `static-qs-${Date.now()}-${randomSixDigits()}`;

  const session: StaticQuizSession = {
    id: sessionId,
    userId,
    quizId: quiz.id,
    courseId: quiz.courseId,
    scope: quiz.scope || 'course',
    lessonId: quiz.lessonId,
    lessonTitle: quiz.lessonTitle,
    questions: selectedQuestions,
    createdAt: Date.now(),
  };
  staticQuizSessions.set(sessionId, session);
  return session;
}

async function resolveCurrentStaticUser(
  options?: {
    portal?: 'student' | 'admin';
    trackInterest?: ProgramTrack;
    schoolName?: string;
    districtName?: string;
    phoneNumber?: string;
    acceptedTermsAt?: string;
  },
): Promise<{ user: PublicUser; token: string }> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.email || !fbUser.emailVerified) {
    throw new ApiError('Please sign in with your verified Google account first.', 401);
  }

  const uid = sanitizeId(fbUser.uid);
  const nowIso = new Date().toISOString();
  const isBootstrapAdmin = fbUser.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
  const fallbackTrack =
    options?.trackInterest && VALID_TRACKS.includes(options.trackInterest)
      ? options.trackInterest
      : 'healthcare';

  let role: UserRole = isBootstrapAdmin && options?.portal === 'admin' ? 'admin' : 'student';
  let permissions: StaffPermission[] = role === 'admin' ? [...ALL_STAFF_PERMISSIONS] : [];
  let accountStatus: 'active' | 'suspended' | 'deleted' = 'active';
  let memberNumber = deriveMemberNumber(uid);
  let name = (fbUser.displayName || fbUser.email.split('@')[0] || 'Heurama Student').trim().slice(0, 100);
  if (name.length < 2) name = 'Heurama Student';
  let schoolName = options?.schoolName?.trim() || undefined;
  let districtName = options?.districtName?.trim() || undefined;
  let phoneNumber = options?.phoneNumber?.trim() || undefined;
  let acceptedTermsAt = options?.acceptedTermsAt?.trim() || undefined;
  let trackInterest: ProgramTrack = fallbackTrack;
  let selectedSections: ProgramTrack[] = [fallbackTrack];
  let dismissedAnnouncementIds: string[] = [];
  let bio = '';
  let createdAt = nowIso;
  let updatedAt = nowIso;

  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const data = userSnap.data();
      if (typeof data.memberNumber === 'string' && data.memberNumber.length >= 4) {
        memberNumber = data.memberNumber;
      }
      if (typeof data.name === 'string' && data.name.trim().length >= 2) {
        name = data.name.trim();
      }
      if (typeof data.schoolName === 'string' && data.schoolName.trim()) {
        schoolName = data.schoolName.trim();
      }
      if (typeof data.districtName === 'string' && data.districtName.trim()) {
        districtName = data.districtName.trim();
      }
      if (typeof data.phoneNumber === 'string' && data.phoneNumber.trim()) {
        phoneNumber = data.phoneNumber.trim();
      }
      if (typeof data.acceptedTermsAt === 'string' && data.acceptedTermsAt.trim()) {
        acceptedTermsAt = data.acceptedTermsAt.trim();
      }
      if (typeof data.trackInterest === 'string' && VALID_TRACKS.includes(data.trackInterest as ProgramTrack)) {
        trackInterest = data.trackInterest as ProgramTrack;
      }
      if (Array.isArray(data.selectedSections) && data.selectedSections.length > 0) {
        selectedSections = data.selectedSections.filter((s): s is ProgramTrack =>
          VALID_TRACKS.includes(s as ProgramTrack),
        );
      }
      if (Array.isArray(data.dismissedAnnouncementIds)) {
        dismissedAnnouncementIds = data.dismissedAnnouncementIds.filter((s): s is string => typeof s === 'string');
      }
      if (typeof data.bio === 'string') {
        bio = data.bio;
      }
      if (data.role === 'admin' || data.role === 'staff') {
        role = data.role;
      }
      if (data.accountStatus === 'suspended' || data.accountStatus === 'deleted') {
        accountStatus = data.accountStatus;
      }
      if (data.createdAt && typeof data.createdAt === 'object' && 'toDate' in data.createdAt) {
        createdAt = (data.createdAt as { toDate: () => Date }).toDate().toISOString();
      }
      if (data.updatedAt && typeof data.updatedAt === 'object' && 'toDate' in data.updatedAt) {
        updatedAt = (data.updatedAt as { toDate: () => Date }).toDate().toISOString();
      }
    }
  } catch {
    // Continue to profile sync below
  }

  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists()) {
      const adminData = adminSnap.data();
      if (adminData.role === 'admin' || adminData.role === 'staff') {
        role = adminData.role;
        permissions =
          adminData.role === 'admin'
            ? [...ALL_STAFF_PERMISSIONS]
            : Array.isArray(adminData.permissions)
              ? (adminData.permissions as StaffPermission[])
              : [];
      }
    }
  } catch {
    // Non-admin accounts won't have /admins/{uid}
  }

  if (isBootstrapAdmin && (options?.portal === 'admin' || role === 'admin')) {
    role = 'admin';
    permissions = [...ALL_STAFF_PERMISSIONS];
    selectedSections = ['healthcare', 'business', 'computer-science'];
  }

  if (accountStatus === 'suspended') {
    throw new ApiError(
      'This account has been suspended. Please contact lifevikasupport@gmail.com.',
      403,
    );
  }

  const publicUser: PublicUser = {
    id: uid,
    firebaseUid: fbUser.uid,
    memberNumber,
    name,
    email: fbUser.email.toLowerCase(),
    role,
    permissions,
    hasCustomPassword: false,
    accountStatus,
    schoolName,
    districtName,
    phoneNumber,
    acceptedTermsAt,
    trackInterest,
    selectedSections: selectedSections.length > 0 ? selectedSections : [trackInterest],
    dismissedAnnouncementIds,
    bio,
    createdAt,
    updatedAt,
  };

  const syncRes = await syncUserProfileToFirestore(fbUser, publicUser);
  publicUser.role = isBootstrapAdmin && options?.portal === 'admin' ? 'admin' : syncRes.role;
  if (publicUser.role === 'admin') {
    publicUser.permissions = [...ALL_STAFF_PERMISSIONS];
  }
  publicUser.accountStatus = syncRes.accountStatus;

  return {
    user: publicUser,
    token: `${TOKEN_PREFIX}${uid}`,
  };
}

async function generateUniqueClientCertId(existingCerts: Certificate[]): Promise<string> {
  const used = new Set(existingCerts.map((c) => c.id.trim().toUpperCase()));
  const year = new Date().getFullYear();
  for (let i = 0; i < 12; i += 1) {
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const candidate = `HR-${year}-${hex}`;
    if (used.has(candidate)) continue;
    try {
      const reg = await verifyCertificateInRegistry(candidate);
      if (reg.found) {
        used.add(candidate);
        continue;
      }
    } catch {
      // Fall back to cryptographic uniqueness if offline
    }
    return candidate;
  }
  return `HR-${year}-${Date.now().toString(36).toUpperCase()}`;
}

async function tryBuildAutoCertificate(
  user: PublicUser,
  course: ServerCourse,
  dash: {
    enrollments: Enrollment[];
    quizAttempts: QuizAttempt[];
    quizLocks: QuizLockRecord[];
    certificates: Certificate[];
  },
): Promise<Certificate | null> {
  const locked = dash.quizLocks.some(
    (l) => l.status === 'locked' && (l.courseId === course.id || l.quizId === course.quizId),
  );
  if (locked) return null;

  const existing = dash.certificates.find(
    (c) => c.courseId === course.id && c.certificateScope !== 'lesson' && c.status === 'active',
  );
  if (existing) return null;

  const enrollment = dash.enrollments.find((e) => e.courseId === course.id);
  if (!enrollment) return null;

  const reqLessons = course.lessons.map((l) => l.id);
  const reqCoding = course.lessons
    .map((l) => l.codingExercise?.id)
    .filter((id): id is string => Boolean(id));

  if (reqLessons.some((id) => !enrollment.completedLessonIds.includes(id))) return null;
  if (reqLessons.some((id) => !(enrollment.completedLessonQuizIds || []).includes(id))) return null;
  if (reqCoding.some((id) => !enrollment.completedCodingIds.includes(id))) return null;

  const passingAttempt = dash.quizAttempts
    .filter((a) => a.quizId === course.quizId && a.passed && !a.invalidated)
    .sort((a, b) => b.scorePercent - a.scorePercent)[0];
  if (!passingAttempt) return null;

  const certId = await generateUniqueClientCertId(dash.certificates);
  return {
    id: certId,
    userId: user.id,
    memberNumber: user.memberNumber,
    recipientName: user.name,
    recipientEmail: user.email,
    courseId: course.id,
    courseTitle: course.title,
    track: course.track,
    quizScorePercent: passingAttempt.scorePercent,
    issuedAt: new Date().toISOString(),
    status: 'active',
    certificateScope: 'course',
  };
}

async function tryBuildAutoLessonCertificate(
  user: PublicUser,
  course: ServerCourse,
  lesson: ServerCourse['lessons'][number],
  dash: {
    enrollments: Enrollment[];
    quizAttempts: QuizAttempt[];
    quizLocks: QuizLockRecord[];
    certificates: Certificate[];
  },
): Promise<{ certificate: Certificate; isNew: boolean } | null> {
  const lessonQuizId = lesson.lessonQuizId || `lquiz-${course.id}--${lesson.id}`;
  const locked = dash.quizLocks.some(
    (l) =>
      l.status === 'locked' &&
      (l.quizId === lessonQuizId || (l.courseId === course.id && l.lessonId === lesson.id)),
  );
  if (locked) return null;

  const existing = dash.certificates.find(
    (c) =>
      c.courseId === course.id &&
      c.certificateScope === 'lesson' &&
      c.lessonId === lesson.id &&
      c.status === 'active',
  );
  if (existing) return { certificate: existing, isNew: false };

  const enrollment = dash.enrollments.find((e) => e.courseId === course.id);
  const completedQuizzes = enrollment?.completedLessonQuizIds || [];
  const passingAttempt = dash.quizAttempts
    .filter(
      (a) =>
        a.courseId === course.id &&
        (a.quizId === lessonQuizId || a.lessonId === lesson.id) &&
        a.passed &&
        !a.invalidated,
    )
    .sort((a, b) => b.scorePercent - a.scorePercent)[0];

  if (!completedQuizzes.includes(lesson.id) && !passingAttempt) return null;

  const certId = await generateUniqueClientCertId(dash.certificates);
  return {
    isNew: true,
    certificate: {
      id: certId,
      userId: user.id,
      memberNumber: user.memberNumber,
      recipientName: user.name,
      recipientEmail: user.email,
      courseId: course.id,
      courseTitle: course.title,
      track: course.track,
      quizScorePercent: passingAttempt?.scorePercent ?? 75,
      issuedAt: new Date().toISOString(),
      status: 'active',
      certificateScope: 'lesson',
      lessonId: lesson.id,
      lessonTitle: lesson.title,
    },
  };
}

export async function handleStaticApiFallback<T>(
  rawPath: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    token?: string | null;
  } = {},
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const body = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<string, unknown>;
  const { pathname, searchParams } = parseUrl(rawPath);

  // 1. Health & Status
  if (method === 'GET' && pathname === '/api/health') {
    return {
      status: 'ok',
      coursesCount: SEED_COURSES.filter((c) => c.published !== false).length,
      quizzesCount: SEED_QUIZZES.filter((q) => q.published !== false).length,
      emailForwardingConfigured: false,
      staticMode: true,
    } as T;
  }

  if (method === 'GET' && pathname === '/api/admin/status') {
    return {
      configured: true,
      mode: 'firebase-static',
    } as T;
  }

  // 2. Public Courses Catalog
  if (method === 'GET' && pathname === '/api/courses') {
    const track = (searchParams.get('track') || '').trim();
    const q = (searchParams.get('q') || '').trim().toLowerCase();
    const isSignedInMember = Boolean(auth.currentUser?.emailVerified);
    let list = SEED_COURSES.filter((c) => c.published !== false);
    if (track && VALID_TRACKS.includes(track as ProgramTrack)) {
      list = list.filter((c) => c.track === track);
    }
    if (q) {
      list = list.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.lessons.some((l) => l.title.toLowerCase().includes(q)),
      );
    }
    return {
      courses: list.map((c) => (isSignedInMember ? stripCourseForMember(c) : stripCourseForVisitor(c))),
    } as T;
  }

  if (method === 'GET' && pathname.startsWith('/api/courses/') && !pathname.includes('/lessons/')) {
    const slugParam = decodeSlugSafe(pathname.slice('/api/courses/'.length)).toLowerCase();
    const course = SEED_COURSES.find(
      (c) => c.published !== false && (c.slug.toLowerCase() === slugParam || c.id.toLowerCase() === slugParam),
    );
    if (!course) {
      throw new ApiError('Course not found.', 404);
    }
    const quiz = SEED_QUIZZES.find((q) => q.id === course.quizId && q.published !== false) || null;
    const isSignedInMember = Boolean(auth.currentUser?.emailVerified);
    return {
      course: isSignedInMember ? stripCourseForMember(course) : stripCourseForVisitor(course),
      quiz: quiz ? stripQuizAnswers(quiz, false) : null,
      requiresAuth: !isSignedInMember,
    } as T;
  }

  // 3. Public Quizzes Catalog & Announcements
  if (method === 'GET' && pathname === '/api/quizzes') {
    const track = (searchParams.get('track') || '').trim();
    let quizzesList = SEED_QUIZZES.filter((q) => q.published !== false);
    let coursesList = SEED_COURSES.filter((c) => c.published !== false);
    if (track && VALID_TRACKS.includes(track as ProgramTrack)) {
      quizzesList = quizzesList.filter((q) => q.track === track);
      coursesList = coursesList.filter((c) => c.track === track);
    }
    const lessonDirectories = coursesList.map((c) => ({
      courseId: c.id,
      courseSlug: c.slug,
      courseTitle: c.title,
      track: c.track,
      lessons: c.lessons.map((l, idx) => ({
        id: l.id,
        lessonNumber: idx + 1,
        title: l.title,
        durationMinutes: l.durationMinutes,
        ...getLessonQuizMeta(c, l),
      })),
    }));
    return {
      quizzes: quizzesList.map((q) => stripQuizAnswers(q, false)),
      lessonDirectories,
    } as T;
  }

  if (method === 'GET' && pathname === '/api/announcements') {
    return { announcements: SEED_ANNOUNCEMENTS } as T;
  }

  // 4. Certificate Verification (Cloud Firestore Certificate Registry)
  if (method === 'GET' && pathname.startsWith('/api/certificates/verify/')) {
    const rawId = decodeSlugSafe(pathname.slice('/api/certificates/verify/'.length))
      .replace(/^#+/, '')
      .replace(/\s+/g, '')
      .toUpperCase();
    if (!rawId) {
      return { valid: false, found: false, message: 'Heurama Certificate is Not Valid.' } as T;
    }
    const reg = await verifyCertificateInRegistry(rawId);
    return {
      valid: reg.found && reg.active,
      found: reg.found,
      message:
        reg.found && reg.active
          ? 'Verified Active Heurama Certificate'
          : 'Heurama Certificate is Not Valid.',
    } as T;
  }

  // 5. Firebase Google Sign-In Token Exchange (Direct Firestore Auth Bridge)
  if (method === 'POST' && pathname === '/api/auth/firebase') {
    const portal = body.portal === 'admin' ? 'admin' : 'student';
    const trackInterest =
      typeof body.trackInterest === 'string' && VALID_TRACKS.includes(body.trackInterest as ProgramTrack)
        ? (body.trackInterest as ProgramTrack)
        : undefined;
    const schoolName = typeof body.schoolName === 'string' ? body.schoolName : undefined;
    const districtName = typeof body.districtName === 'string' ? body.districtName : undefined;
    const phoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber : undefined;
    const acceptedTermsAt = body.acceptedTerms === true ? new Date().toISOString() : undefined;
    const { user, token } = await resolveCurrentStaticUser({
      portal,
      trackInterest,
      schoolName,
      districtName,
      phoneNumber,
      acceptedTermsAt,
    });

    if (portal === 'admin' && user.role !== 'admin' && user.role !== 'staff') {
      throw new ApiError(
        'This Google account currently has Member access only. An Administrator must grant Admin or Staff access first.',
        403,
      );
    }

    return {
      token,
      firebaseUid: user.firebaseUid,
      reactivated: false,
      user,
    } as T;
  }

  if (method === 'POST' && pathname === '/api/contact') {
    throw new ApiError(
      'Online contact form submission requires the Heurama backend server. Please email lifevikasupport@gmail.com directly.',
      501,
    );
  }

  // Email/password routes require the Express/Netlify backend server
  if (
    pathname === '/api/auth/login' ||
    pathname === '/api/auth/register' ||
    pathname === '/api/auth/forgot-password' ||
    pathname === '/api/auth/reset-password' ||
    pathname === '/api/auth/reset-password-google' ||
    pathname === '/api/admin/login' ||
    pathname === '/api/admin/claim'
  ) {
    throw new ApiError(
      'Please click "Continue with Google" to sign in to your Heurama account.',
      501,
    );
  }

  // 6. Authenticated Student Routes (Backed by Cloud Firestore)
  const { user } = await resolveCurrentStaticUser();
  const fbUser = auth.currentUser!;

  if (method === 'GET' && pathname === '/api/auth/me') {
    return { user } as T;
  }

  if (method === 'PATCH' && pathname === '/api/auth/profile') {
    const nextName = typeof body.name === 'string' && body.name.trim().length >= 2 ? body.name.trim().slice(0, 100) : user.name;
    const nextDistrict = typeof body.districtName === 'string' ? body.districtName.trim().slice(0, 140) : user.districtName;
    const nextSchool = typeof body.schoolName === 'string' ? body.schoolName.trim().slice(0, 140) : user.schoolName;
    const nextPhone = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim().slice(0, 30) : user.phoneNumber;
    const nextAcceptedTermsAt =
      body.acceptedTerms === true && !user.acceptedTermsAt ? new Date().toISOString() : user.acceptedTermsAt;
    const nextBio = typeof body.bio === 'string' ? body.bio.trim().slice(0, 500) : user.bio;
    const nextTrack =
      typeof body.trackInterest === 'string' && VALID_TRACKS.includes(body.trackInterest as ProgramTrack)
        ? (body.trackInterest as ProgramTrack)
        : user.trackInterest;
    const updatedUser: PublicUser = {
      ...user,
      name: nextName,
      districtName: nextDistrict || undefined,
      schoolName: nextSchool || undefined,
      phoneNumber: nextPhone || undefined,
      acceptedTermsAt: nextAcceptedTermsAt,
      bio: nextBio,
      trackInterest: nextTrack,
      updatedAt: new Date().toISOString(),
    };
    await syncUserProfileToFirestore(fbUser, updatedUser);
    return { user: updatedUser } as T;
  }

  if (method === 'GET' && pathname === '/api/student/dashboard') {
    const snap = await fetchDashboardFromFirestore(user.id, user);
    return {
      enrollments: snap.enrollments,
      codingSubmissions: [],
      quizAttempts: snap.quizAttempts.map(enrichStaticAttempt),
      quizLocks: snap.quizLocks,
      certificates: snap.certificates,
      flashcardReviews: snap.flashcardReviews,
    } as T;
  }

  if (method === 'GET' && pathname === '/api/auth/export') {
    const snap = await fetchDashboardFromFirestore(user.id, user);
    return {
      exportedAt: new Date().toISOString(),
      user,
      ...snap,
      quizAttempts: snap.quizAttempts.map(enrichStaticAttempt),
    } as T;
  }

  if (method === 'POST' && pathname === '/api/student/sync') {
    const incomingEnrollments = Array.isArray(body.enrollments) ? (body.enrollments as Enrollment[]) : [];
    const incomingAttempts = Array.isArray(body.quizAttempts) ? (body.quizAttempts as QuizAttempt[]) : [];
    const incomingLocks = Array.isArray(body.quizLocks) ? (body.quizLocks as QuizLockRecord[]) : [];
    const incomingCerts = Array.isArray(body.certificates) ? (body.certificates as Certificate[]) : [];
    const incomingFlashcards = Array.isArray(body.flashcardReviews)
      ? (body.flashcardReviews as FlashcardReviewRecord[])
      : [];
    await syncDashboardToFirestore(fbUser, user, {
      enrollments: incomingEnrollments,
      quizAttempts: incomingAttempts,
      quizLocks: incomingLocks,
      certificates: incomingCerts,
      flashcardReviews: incomingFlashcards,
    });
    const merged = await fetchDashboardFromFirestore(user.id, user);
    return {
      ...merged,
      quizAttempts: merged.quizAttempts.map(enrichStaticAttempt),
      codingSubmissions: [],
    } as T;
  }

  if (method === 'POST' && pathname === '/api/student/flashcards/review') {
    const cardId = typeof body.cardId === 'string' ? body.cardId.trim() : '';
    const quality = body.quality;
    if (
      quality !== 'again' &&
      quality !== 'hard' &&
      quality !== 'good' &&
      quality !== 'easy'
    ) {
      throw new ApiError('Invalid flashcard review rating.', 400);
    }
    const card = FLASHCARDS_BANK.find((c) => c.id === cardId);
    if (!card) {
      throw new ApiError('Flashcard not found.', 404);
    }
    const dash = await fetchDashboardFromFirestore(user.id, user);
    const existing = dash.flashcardReviews.find((r) => r.cardId === card.id);
    const review = computeNextFlashcardSchedule(
      existing,
      card.id,
      card.courseId,
      user.id,
      quality as FlashcardQuality,
    );
    await syncFlashcardReviewToFirestore(fbUser, user, review);
    return { review } as T;
  }

  if (method === 'PATCH' && pathname === '/api/student/sections') {
    const sectionsRaw = Array.isArray(body.sections) ? body.sections : [];
    const valid = Array.from(
      new Set(sectionsRaw.filter((s): s is ProgramTrack => typeof s === 'string' && VALID_TRACKS.includes(s as ProgramTrack))),
    ).slice(0, 3);
    if (valid.length === 0) {
      throw new ApiError('Select at least one learning section.', 400);
    }
    const updatedUser: PublicUser = {
      ...user,
      selectedSections: valid,
      updatedAt: new Date().toISOString(),
    };
    await syncUserProfileToFirestore(fbUser, updatedUser);
    return { user: updatedUser } as T;
  }

  if (method === 'POST' && pathname.startsWith('/api/student/announcements/') && pathname.endsWith('/dismiss')) {
    const annId = decodeSlugSafe(
      pathname.slice('/api/student/announcements/'.length, -'/dismiss'.length),
    );
    const updatedIds = Array.from(new Set([...(user.dismissedAnnouncementIds || []), annId])).slice(0, 50);
    const updatedUser: PublicUser = {
      ...user,
      dismissedAnnouncementIds: updatedIds,
      updatedAt: new Date().toISOString(),
    };
    await syncUserProfileToFirestore(fbUser, updatedUser);
    return { user: updatedUser } as T;
  }

  if (method === 'POST' && pathname === '/api/student/enroll') {
    const courseId = typeof body.courseId === 'string' ? body.courseId.trim() : '';
    const course = SEED_COURSES.find((c) => c.id === courseId && c.published !== false);
    if (!course) {
      throw new ApiError('Course not found.', 404);
    }
    const dash = await fetchDashboardFromFirestore(user.id, user);
    let enrollment = dash.enrollments.find((e) => e.courseId === course.id);
    const nowIso = new Date().toISOString();
    if (!enrollment) {
      enrollment = {
        id: `enr-${course.id}`,
        userId: user.id,
        courseId: course.id,
        enrolledAt: nowIso,
        completedLessonIds: [],
        completedLessonQuizIds: [],
        completedCodingIds: [],
        lastAccessedAt: nowIso,
      };
      dash.enrollments.push(enrollment);
      await syncDashboardToFirestore(fbUser, user, dash);
    }
    return { enrollment } as T;
  }

  if (method === 'POST' && pathname.startsWith('/api/student/lessons/') && pathname.endsWith('/complete')) {
    const lessonId = decodeSlugSafe(pathname.slice('/api/student/lessons/'.length, -'/complete'.length));
    const courseId = typeof body.courseId === 'string' ? body.courseId.trim() : '';
    const course = SEED_COURSES.find((c) => c.id === courseId && c.published !== false);
    const lesson = course?.lessons.find((l) => l.id === lessonId);
    if (!course || !lesson) {
      throw new ApiError('Course or lesson not found.', 404);
    }
    const dash = await fetchDashboardFromFirestore(user.id, user);
    const nowIso = new Date().toISOString();
    let enrollment = dash.enrollments.find((e) => e.courseId === course.id);
    if (!enrollment) {
      enrollment = {
        id: `enr-${course.id}`,
        userId: user.id,
        courseId: course.id,
        enrolledAt: nowIso,
        completedLessonIds: [],
        completedLessonQuizIds: [],
        completedCodingIds: [],
        lastAccessedAt: nowIso,
      };
      dash.enrollments.push(enrollment);
    }
    if (!enrollment.completedLessonIds.includes(lesson.id)) {
      enrollment.completedLessonIds.push(lesson.id);
    }
    enrollment.lastAccessedAt = nowIso;
    const autoCert = await tryBuildAutoCertificate(user, course, dash);
    if (autoCert) {
      dash.certificates.unshift(autoCert);
    }
    await syncDashboardToFirestore(fbUser, user, dash);
    return { enrollment, autoIssuedCertificate: autoCert } as T;
  }

  if (method === 'POST' && pathname.startsWith('/api/student/coding/') && pathname.endsWith('/submit')) {
    const exerciseId = decodeSlugSafe(pathname.slice('/api/student/coding/'.length, -'/submit'.length));
    const courseId = typeof body.courseId === 'string' ? body.courseId.trim() : '';
    const code = typeof body.code === 'string' ? body.code : '';
    const course = SEED_COURSES.find((c) => c.id === courseId && c.published !== false);
    const lesson = course?.lessons.find((l) => l.codingExercise?.id === exerciseId);
    if (!course || !lesson || !lesson.codingExercise) {
      throw new ApiError('Coding exercise not found.', 404);
    }
    const lowerCode = code.toLowerCase();
    const missing = lesson.codingExercise.validationKeywords.filter((kw) => !lowerCode.includes(kw.toLowerCase()));
    if (missing.length > 0) {
      return {
        passed: false,
        message: `Almost there! Make sure your solution includes: ${missing.join(', ')}`,
      } as T;
    }

    const dash = await fetchDashboardFromFirestore(user.id, user);
    const nowIso = new Date().toISOString();
    let enrollment = dash.enrollments.find((e) => e.courseId === course.id);
    if (!enrollment) {
      enrollment = {
        id: `enr-${course.id}`,
        userId: user.id,
        courseId: course.id,
        enrolledAt: nowIso,
        completedLessonIds: [],
        completedLessonQuizIds: [],
        completedCodingIds: [],
        lastAccessedAt: nowIso,
      };
      dash.enrollments.push(enrollment);
    }
    if (!enrollment.completedCodingIds.includes(exerciseId)) {
      enrollment.completedCodingIds.push(exerciseId);
    }
    enrollment.lastAccessedAt = nowIso;
    const autoCert = await tryBuildAutoCertificate(user, course, dash);
    if (autoCert) {
      dash.certificates.unshift(autoCert);
    }
    await syncDashboardToFirestore(fbUser, user, dash);

    return {
      passed: true,
      message: 'Coding checks passed and saved to your Cloud Firestore record!',
      enrollment,
      autoIssuedCertificate: autoCert,
    } as T;
  }

  // 7. Quiz Loading & Submission (Both Mastery Quizzes & Per-Lesson Quizzes)
  const lessonQuizMatch = pathname.match(/^\/api\/courses\/([^/]+)\/lessons\/([^/]+)\/quiz$/);
  if (method === 'GET' && lessonQuizMatch) {
    const courseId = decodeSlugSafe(lessonQuizMatch[1]);
    const lessonId = decodeSlugSafe(lessonQuizMatch[2]);
    const course = SEED_COURSES.find((c) => c.id === courseId && c.published !== false);
    const lesson = course?.lessons.find((l) => l.id === lessonId);
    if (!course || !lesson) {
      throw new ApiError('Lesson quiz not found.', 404);
    }
    const lessonQuiz = getLessonQuiz(course, lesson);
    const dash = await fetchDashboardFromFirestore(user.id, user);
    const activeLock = dash.quizLocks.find((l) => l.quizId === lessonQuiz.id && l.status === 'locked');
    if (activeLock) {
      return { quiz: stripQuizAnswers(lessonQuiz, false), quizLock: activeLock } as T;
    }
    const session = buildRandomizedQuizSession(lessonQuiz, user.id);
    return { quiz: stripQuizAnswers(lessonQuiz, true, session) } as T;
  }

  const lessonQuizSubmitMatch = pathname.match(/^\/api\/courses\/([^/]+)\/lessons\/([^/]+)\/quiz\/submit$/);
  if (method === 'POST' && lessonQuizSubmitMatch) {
    const courseId = decodeSlugSafe(lessonQuizSubmitMatch[1]);
    const lessonId = decodeSlugSafe(lessonQuizSubmitMatch[2]);
    const course = SEED_COURSES.find((c) => c.id === courseId && c.published !== false);
    const lesson = course?.lessons.find((l) => l.id === lessonId);
    if (!course || !lesson) {
      throw new ApiError('Lesson quiz not found.', 404);
    }
    const lessonQuiz = getLessonQuiz(course, lesson);
    return gradeStaticQuizSubmission<T>({
      quiz: lessonQuiz,
      course,
      lesson,
      user,
      body,
    });
  }

  if (method === 'GET' && pathname.startsWith('/api/quizzes/')) {
    const quizId = decodeSlugSafe(pathname.slice('/api/quizzes/'.length));
    const resolved = resolveQuizById(quizId);
    if (!resolved) {
      throw new ApiError('Quiz not found.', 404);
    }
    const dash = await fetchDashboardFromFirestore(user.id, user);
    const activeLock = dash.quizLocks.find((l) => l.quizId === resolved.quiz.id && l.status === 'locked');
    if (activeLock) {
      return { quiz: stripQuizAnswers(resolved.quiz, false), quizLock: activeLock } as T;
    }
    const session = buildRandomizedQuizSession(resolved.quiz, user.id);
    return { quiz: stripQuizAnswers(resolved.quiz, true, session) } as T;
  }

  if (method === 'POST' && pathname.startsWith('/api/quizzes/') && pathname.endsWith('/submit')) {
    const quizId = decodeSlugSafe(pathname.slice('/api/quizzes/'.length, -'/submit'.length));
    const resolved = resolveQuizById(quizId);
    if (!resolved) {
      throw new ApiError('Quiz not found.', 404);
    }
    return gradeStaticQuizSubmission<T>({
      quiz: resolved.quiz,
      course: resolved.course,
      lesson: resolved.lesson,
      user,
      body,
    });
  }

  if (method === 'POST' && pathname === '/api/certificates/issue') {
    const courseId = typeof body.courseId === 'string' ? body.courseId.trim() : '';
    const course = SEED_COURSES.find((c) => c.id === courseId && c.published !== false);
    if (!course) {
      throw new ApiError('Course not found.', 404);
    }
    const dash = await fetchDashboardFromFirestore(user.id, user);
    const activeLock = dash.quizLocks.find(
      (l) => l.status === 'locked' && (l.courseId === course.id || l.quizId === course.quizId),
    );
    if (activeLock) {
      throw new ApiError(
        `Certificate issuance is blocked while "${activeLock.quizTitle}" is locked.`,
        403,
      );
    }
    const existing = dash.certificates.find(
      (c) => c.courseId === course.id && c.certificateScope !== 'lesson' && c.status === 'active',
    );
    if (existing) {
      return { certificate: existing } as T;
    }
    const issued = await tryBuildAutoCertificate(user, course, dash);
    if (!issued) {
      throw new ApiError(
        'Complete all 20 lessons, pass all 20 separate lesson quizzes, pass the Course Mastery Exam (70%+), and finish any coding labs to claim your full-course certificate.',
        400,
      );
    }
    dash.certificates.unshift(issued);
    await syncDashboardToFirestore(fbUser, user, dash);
    void emitAdminAlertToFirestore(fbUser, {
      type: 'certificate-issued',
      actorName: user.name,
      title: `Course certificate issued: ${course.title}`,
      detail: `${user.name} earned ${issued.id} for completing ${course.title}.`,
      severity: 'success',
    });
    return { certificate: issued } as T;
  }

  if (method === 'POST' && pathname === '/api/certificates/issue-lesson') {
    const courseId = typeof body.courseId === 'string' ? body.courseId.trim() : '';
    const lessonId = typeof body.lessonId === 'string' ? body.lessonId.trim() : '';
    const course = SEED_COURSES.find((c) => c.id === courseId && c.published !== false);
    if (!course) {
      throw new ApiError('Course not found.', 404);
    }
    const lesson = course.lessons.find((l) => l.id === lessonId);
    if (!lesson) {
      throw new ApiError('Lesson not found.', 404);
    }
    const dash = await fetchDashboardFromFirestore(user.id, user);
    const lessonQuizId = lesson.lessonQuizId || `lquiz-${course.id}--${lesson.id}`;
    const activeLessonLock = dash.quizLocks.find(
      (l) =>
        l.status === 'locked' &&
        (l.quizId === lessonQuizId || (l.courseId === course.id && l.lessonId === lesson.id)),
    );
    if (activeLessonLock) {
      throw new ApiError(
        `This lesson certificate is paused while "${activeLessonLock.quizTitle}" is locked.`,
        403,
      );
    }
    const res = await tryBuildAutoLessonCertificate(user, course, lesson, dash);
    if (!res) {
      throw new ApiError(
        `Pass the Lesson Quiz for "${lesson.title}" (75%+) to claim its separate Verified certificate.`,
        400,
      );
    }
    if (res.isNew) {
      dash.certificates.unshift(res.certificate);
      await syncDashboardToFirestore(fbUser, user, dash);
      void emitAdminAlertToFirestore(fbUser, {
        type: 'certificate-issued',
        actorName: user.name,
        title: `Lesson certificate issued: ${lesson.title}`,
        detail: `${user.name} earned ${res.certificate.id} (${course.title}).`,
        severity: 'success',
      });
    }
    return { certificate: res.certificate } as T;
  }

  // 8. Admin / Staff Routes on Static Firebase Hosting (Bootstrap Admin or Firestore Admin)
  if (pathname.startsWith('/api/admin/')) {
    if (user.role !== 'admin' && user.role !== 'staff') {
      throw new ApiError('Admin or Staff permission required.', 403);
    }
    return handleStaticAdminRoutes<T>(method, pathname, body, user);
  }

  throw new ApiError(
    `This action (${pathname}) is only available when connected to the Heurama application server.`,
    501,
  );
}

async function gradeStaticQuizSubmission<T>({
  quiz,
  course,
  lesson,
  user,
  body,
}: {
  quiz: ServerQuiz;
  course?: ServerCourse;
  lesson?: ServerCourse['lessons'][number];
  user: PublicUser;
  body: Record<string, unknown>;
}): Promise<T> {
  const fbUser = auth.currentUser!;
  const dash = await fetchDashboardFromFirestore(user.id, user);
  const quizSessionId = typeof body.quizSessionId === 'string' ? body.quizSessionId.trim() : '';
  const invalidated = body.invalidated === true;
  const invalidationReason =
    typeof body.invalidationReason === 'string' && body.invalidationReason.trim()
      ? body.invalidationReason.trim().slice(0, 250)
      : 'Academic integrity violation detected during active assessment.';
  const answers = Array.isArray(body.answers) ? body.answers : [];

  const activeLock = dash.quizLocks.find((l) => l.quizId === quiz.id && l.status === 'locked');
  if (activeLock && !invalidated) {
    throw new ApiError(`This quiz is locked due to an academic integrity violation.`, 403, {
      quizLock: activeLock,
    });
  }

  const session = quizSessionId ? staticQuizSessions.get(quizSessionId) : undefined;
  if (session) {
    staticQuizSessions.delete(quizSessionId);
  }

  if (invalidated) {
    const attempt: QuizAttempt = {
      id: `att-${randomSixDigits()}`,
      userId: user.id,
      quizId: quiz.id,
      quizTitle: quiz.title,
      courseId: quiz.courseId,
      scope: quiz.scope || 'course',
      lessonId: quiz.lessonId,
      lessonTitle: quiz.lessonTitle,
      scorePercent: 0,
      correctCount: 0,
      totalCount: session ? session.questions.length : quiz.questions.length,
      passed: false,
      invalidated: true,
      invalidationReason,
      answers: [],
      breakdown: [],
      submittedAt: new Date().toISOString(),
    };
    dash.quizAttempts.unshift(attempt);

    let lockRecord = activeLock;
    if (!lockRecord) {
      const priorLocks = dash.quizLocks.filter((l) => l.quizId === quiz.id).length;
      lockRecord = {
        id: `lock-${randomSixDigits()}`,
        userId: user.id,
        memberNumber: user.memberNumber,
        studentName: user.name,
        studentEmail: user.email,
        schoolName: user.schoolName,
        quizId: quiz.id,
        quizTitle: quiz.title,
        courseId: quiz.courseId,
        scope: quiz.scope || 'course',
        lessonId: quiz.lessonId,
        lessonTitle: quiz.lessonTitle,
        reason: invalidationReason,
        lockCount: priorLocks + 1,
        status: 'locked',
        lockedAt: new Date().toISOString(),
        adminNotifiedByEmail: false,
        schoolTeamNotified: true,
        permanentlyRetained: true,
      };
      dash.quizLocks.unshift(lockRecord);
    }

    await syncDashboardToFirestore(fbUser, user, dash);
    void emitAdminAlertToFirestore(fbUser, {
      type: 'quiz-lock',
      actorName: user.name,
      title: `Quiz locked: ${quiz.title}`,
      detail: `${user.name} triggered an integrity lock (${invalidationReason}).`,
      severity: 'critical',
    });
    return { attempt, quizLock: lockRecord, breakdown: [] } as T;
  }

  const activeQuestions: StaticQuizSessionQuestion[] = session
    ? session.questions
    : quiz.questions.slice(0, quiz.questions.length >= 20 ? 20 : quiz.questions.length).map((q) => ({
        id: q.id,
        prompt: q.prompt,
        options: q.options,
        shuffledCorrectIndex: q.correctIndex,
        explanation: q.explanation,
        source: q.source,
      }));

  if (answers.length !== activeQuestions.length) {
    throw new ApiError(
      `Please answer all ${activeQuestions.length} questions before submitting.`,
      400,
    );
  }

  const sanitizedAnswers = answers.map((a) => (typeof a === 'number' && Number.isInteger(a) ? a : -1));
  let correctCount = 0;
  const breakdown: QuizQuestionBreakdown[] = activeQuestions.map((q, index) => {
    const selectedIndex = sanitizedAnswers[index];
    const isCorrect = selectedIndex === q.shuffledCorrectIndex;
    if (isCorrect) correctCount += 1;
    return {
      questionId: q.id,
      prompt: q.prompt,
      options: q.options,
      selectedIndex,
      correctIndex: q.shuffledCorrectIndex,
      isCorrect,
      explanation: q.explanation,
      source: q.source,
    };
  });

  const totalCount = activeQuestions.length;
  const scorePercent = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
  const passed = scorePercent >= quiz.passingScore;
  const nowIso = new Date().toISOString();

  const attempt: QuizAttempt = {
    id: `att-${randomSixDigits()}`,
    userId: user.id,
    quizId: quiz.id,
    quizTitle: quiz.title,
    courseId: quiz.courseId,
    scope: quiz.scope || 'course',
    lessonId: quiz.lessonId,
    lessonTitle: quiz.lessonTitle,
    scorePercent,
    correctCount,
    totalCount,
    passed,
    invalidated: false,
    answers: sanitizedAnswers,
    breakdown,
    submittedAt: nowIso,
  };
  dash.quizAttempts.unshift(attempt);

  let enrollment: Enrollment | undefined;
  if (quiz.scope === 'lesson' && course && lesson) {
    enrollment = dash.enrollments.find((e) => e.courseId === course.id);
    if (!enrollment) {
      enrollment = {
        id: `enr-${course.id}`,
        userId: user.id,
        courseId: course.id,
        enrolledAt: nowIso,
        completedLessonIds: [],
        completedLessonQuizIds: [],
        completedCodingIds: [],
        lastAccessedAt: nowIso,
      };
      dash.enrollments.push(enrollment);
    }
    if (!enrollment.completedLessonQuizIds) enrollment.completedLessonQuizIds = [];
    if (passed) {
      if (!enrollment.completedLessonQuizIds.includes(lesson.id)) {
        enrollment.completedLessonQuizIds.push(lesson.id);
      }
      if (!enrollment.completedLessonIds.includes(lesson.id)) {
        enrollment.completedLessonIds.push(lesson.id);
      }
    }
    enrollment.lastAccessedAt = nowIso;
  }

  const targetCourse = course || SEED_COURSES.find((c) => c.id === quiz.courseId);
  const lessonCertRes =
    passed && quiz.scope === 'lesson' && targetCourse && lesson
      ? await tryBuildAutoLessonCertificate(user, targetCourse, lesson, dash)
      : null;
  if (lessonCertRes?.isNew) {
    dash.certificates.unshift(lessonCertRes.certificate);
    void emitAdminAlertToFirestore(fbUser, {
      type: 'certificate-issued',
      actorName: user.name,
      title: `Lesson certificate issued: ${lesson!.title}`,
      detail: `${user.name} earned ${lessonCertRes.certificate.id} (${targetCourse!.title}).`,
      severity: 'success',
    });
  }
  const autoIssuedCourseCertificate =
    passed && targetCourse ? await tryBuildAutoCertificate(user, targetCourse, dash) : null;
  if (autoIssuedCourseCertificate) {
    dash.certificates.unshift(autoIssuedCourseCertificate);
    void emitAdminAlertToFirestore(fbUser, {
      type: 'certificate-issued',
      actorName: user.name,
      title: `Course certificate issued: ${targetCourse!.title}`,
      detail: `${user.name} earned ${autoIssuedCourseCertificate.id} for completing ${targetCourse!.title}.`,
      severity: 'success',
    });
  }
  const autoIssuedCertificate = lessonCertRes?.certificate || autoIssuedCourseCertificate;

  await syncDashboardToFirestore(fbUser, user, dash);
  return {
    attempt,
    breakdown,
    enrollment,
    autoIssuedCertificate,
    autoIssuedLessonCertificate: lessonCertRes?.certificate || null,
    autoIssuedCourseCertificate,
  } as T;
}

async function handleStaticAdminRoutes<T>(
  method: string,
  pathname: string,
  body: Record<string, unknown>,
  user: PublicUser,
): Promise<T> {
  if (method === 'GET' && pathname === '/api/admin/courses') {
    return { courses: SEED_COURSES } as T;
  }
  if (method === 'GET' && pathname === '/api/admin/quizzes') {
    return { quizzes: SEED_QUIZZES } as T;
  }
  if (method === 'GET' && pathname === '/api/admin/coding-submissions') {
    return { codingSubmissions: [] } as T;
  }
  if (method === 'GET' && pathname === '/api/admin/contacts') {
    return { submissions: [], emailForwardingConfigured: false } as T;
  }
  if (method === 'GET' && pathname === '/api/admin/staff') {
    return { staff: [] } as T;
  }
  if (method === 'GET' && pathname === '/api/admin/audit-logs') {
    return { logs: [] } as T;
  }
  if (method === 'POST' && pathname === '/api/admin/sync-external') {
    return { synced: true } as T;
  }

  const syntheticTestNameRe = /^(e2e tester|quiz tester|smoke test|verify student|e2e learner|testing student|test student|tester)$/i;
  const syntheticTestEmailRe = /^(teststudent@lifevika\.org|(?:e2e|quiz|smoke|verify|demo|testing)[._-][a-z0-9._-]+@example\.(?:com|edu|org)|tester@.*)$/i;

  // Fetch all users from Firestore when running as bootstrap admin
  const usersSnap = await getDocs(collection(db, 'users'));
  const allUsers: Array<PublicUser & { enrollmentsCount: number; certificatesCount: number; certificates: Certificate[] }> = [];
  const allCerts: Certificate[] = [];
  const allLocks: QuizLockRecord[] = [];
  const invalidatedAttemptRows: Array<{
    id: string;
    userId: string;
    memberNumber: string;
    studentName: string;
    studentEmail: string;
    schoolName?: string;
    quizId: string;
    quizTitle: string;
    scope?: 'course' | 'lesson';
    lessonId?: string;
    lessonTitle?: string;
    reason: string;
    submittedAt: string;
  }> = [];
  let totalEnrollments = 0;
  let totalAttempts = 0;
  let invalidatedAttempts = 0;
  let passedAttempts = 0;
  let scoreSum = 0;
  const trackEnrollments: Record<ProgramTrack, number> = {
    healthcare: 0,
    business: 0,
    'computer-science': 0,
  };

  for (const userDoc of usersSnap.docs) {
    const data = userDoc.data();
    const uid = userDoc.id;
    const accountStatus =
      data.accountStatus === 'suspended' || data.accountStatus === 'deleted' ? data.accountStatus : 'active';
    const rawName = String(data.name || 'Heurama Student');
    const rawEmail = String(data.email || '');
    if (
      accountStatus === 'deleted' ||
      syntheticTestNameRe.test(rawName.trim()) ||
      syntheticTestEmailRe.test(rawEmail.trim())
    ) {
      continue;
    }

    const memberUser: PublicUser = {
      id: uid,
      firebaseUid: uid,
      memberNumber: String(data.memberNumber || ''),
      name: rawName,
      email: rawEmail,
      schoolName: typeof data.schoolName === 'string' ? data.schoolName : undefined,
      role: data.role === 'admin' || data.role === 'staff' ? data.role : 'student',
      accountStatus,
      trackInterest: VALID_TRACKS.includes(data.trackInterest as ProgramTrack)
        ? (data.trackInterest as ProgramTrack)
        : 'healthcare',
      selectedSections: Array.isArray(data.selectedSections)
        ? data.selectedSections.filter((s): s is ProgramTrack => VALID_TRACKS.includes(s as ProgramTrack))
        : ['healthcare'],
      dismissedAnnouncementIds: [],
      bio: String(data.bio || ''),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const dash = await fetchDashboardFromFirestore(uid, memberUser);
    totalEnrollments += dash.enrollments.length;
    for (const enr of dash.enrollments) {
      const course = SEED_COURSES.find((c) => c.id === enr.courseId);
      if (course) trackEnrollments[course.track] += 1;
    }
    for (const att of dash.quizAttempts) {
      totalAttempts += 1;
      if (att.invalidated) {
        invalidatedAttempts += 1;
        invalidatedAttemptRows.push({
          id: att.id,
          userId: uid,
          memberNumber: memberUser.memberNumber || 'Archived',
          studentName: memberUser.name,
          studentEmail: memberUser.email,
          schoolName: memberUser.schoolName,
          quizId: att.quizId,
          quizTitle: att.quizTitle || att.quizId,
          scope: att.scope,
          lessonId: att.lessonId,
          lessonTitle: att.lessonTitle,
          reason: att.invalidationReason || 'Academic integrity violation detected.',
          submittedAt: att.submittedAt,
        });
      }
      if (att.passed && !att.invalidated) passedAttempts += 1;
      scoreSum += att.scorePercent;
    }
    allCerts.push(...dash.certificates);
    allLocks.push(...dash.quizLocks);
    allUsers.push({
      ...memberUser,
      enrollmentsCount: dash.enrollments.length,
      certificatesCount: dash.certificates.filter((c) => c.status === 'active').length,
      certificates: dash.certificates,
    });
  }

  if (method === 'GET' && pathname === '/api/admin/overview') {
    const activeCertificates = allCerts.filter((c) => c.status === 'active').length;
    const revokedCertificates = allCerts.filter((c) => c.status === 'revoked').length;
    return {
      analytics: {
        totalMembers: allUsers.length,
        totalCourses: SEED_COURSES.filter((c) => c.published !== false).length,
        totalQuizzes: SEED_QUIZZES.filter((q) => q.published !== false).length,
        totalEnrollments,
        totalQuizAttempts: totalAttempts,
        invalidatedAttempts,
        lockedQuizzesCount: allLocks.filter((l) => l.status === 'locked').length,
        quizPassRate: totalAttempts > 0 ? Math.round((passedAttempts / totalAttempts) * 100) : 0,
        avgQuizScore: totalAttempts > 0 ? Math.round(scoreSum / totalAttempts) : 0,
        activeCertificates,
        revokedCertificates,
        pendingCodingSubmissions: 0,
        openContacts: 0,
        emailForwardingConfigured: false,
        trackEnrollments,
      },
    } as T;
  }

  if (method === 'GET' && pathname === '/api/admin/members') {
    return { members: allUsers } as T;
  }

  if (method === 'GET' && pathname === '/api/admin/certificates') {
    return { certificates: allCerts } as T;
  }

  if (method === 'GET' && pathname === '/api/admin/manual-certificates') {
    const manualCertificates = await fetchManualCertificatesFromFirestore();
    return { manualCertificates } as T;
  }

  if (method === 'POST' && pathname === '/api/admin/manual-certificates') {
    const manualCertificate = await saveManualCertificateToFirestore({
      id: typeof body.id === 'string' ? body.id : '',
      recipientName: typeof body.recipientName === 'string' ? body.recipientName : '',
      recipientEmail: typeof body.recipientEmail === 'string' ? body.recipientEmail : undefined,
      recipientPhone: typeof body.recipientPhone === 'string' ? body.recipientPhone : undefined,
      dateIssuedLabel: typeof body.dateIssuedLabel === 'string' ? body.dateIssuedLabel : '',
      note: typeof body.note === 'string' ? body.note : undefined,
      status: body.status === 'revoked' ? 'revoked' : 'active',
    });
    return { manualCertificate } as T;
  }

  if (method === 'PATCH' && pathname.startsWith('/api/admin/manual-certificates/') && pathname.endsWith('/status')) {
    const certId = decodeSlugSafe(pathname.slice('/api/admin/manual-certificates/'.length, -'/status'.length));
    const status = body.status === 'revoked' ? 'revoked' : 'active';
    await setManualCertificateStatusInFirestore(certId, status);
    return { manualCertificate: { id: certId.toUpperCase(), status } } as T;
  }

  if (method === 'DELETE' && pathname.startsWith('/api/admin/manual-certificates/')) {
    if (user.role !== 'admin') {
      throw new ApiError('Only primary administrators can delete stored certificate records.', 403);
    }
    const certId = decodeSlugSafe(pathname.slice('/api/admin/manual-certificates/'.length));
    await deleteManualCertificateFromFirestore(certId);
    return { deleted: true, id: certId.toUpperCase() } as T;
  }

  if (method === 'GET' && pathname === '/api/admin/quiz-locks') {
    return {
      quizLocks: allLocks,
      invalidatedAttempts: invalidatedAttemptRows,
      permanentRetentionPolicy: true,
      emailForwardingConfigured: false,
      supportEmail: BOOTSTRAP_ADMIN_EMAIL,
    } as T;
  }

  if (method === 'GET' && pathname === '/api/admin/cheating-alerts') {
    const activeLocks = allLocks.filter((l) => l.status === 'locked');
    return {
      activeLocks,
      recentInvalidated: invalidatedAttemptRows.slice(0, 15),
      totalLockedCount: activeLocks.length,
      totalInvalidatedCount: invalidatedAttempts,
      activeCertificatesCount: allCerts.filter((c) => c.status === 'active').length,
      revokedCertificatesCount: allCerts.filter((c) => c.status === 'revoked').length,
      totalMembersCount: allUsers.length,
      pendingCodingCount: 0,
    } as T;
  }

  if (method === 'PATCH' && pathname.startsWith('/api/admin/quiz-locks/') && pathname.endsWith('/unlock')) {
    const lockId = decodeSlugSafe(pathname.slice('/api/admin/quiz-locks/'.length, -'/unlock'.length));
    const targetLock = allLocks.find((l) => l.id === lockId);
    if (!targetLock) throw new ApiError('Quiz lock not found.', 404);
    const unlockNote = typeof body.reviewNote === 'string' ? body.reviewNote.trim().slice(0, 400) : 'Unlocked by Administrator';
    await updateDoc(doc(db, `users/${targetLock.userId}/quizLocks`, lockId), {
      status: 'unlocked',
      unlockedAt: serverTimestamp(),
      unlockedBy: user.email,
      unlockNote,
    });
    return { quizLock: { ...targetLock, status: 'unlocked', unlockedBy: user.email, unlockNote } } as T;
  }

  if (method === 'DELETE' && pathname.startsWith('/api/admin/quiz-locks/')) {
    const lockId = decodeSlugSafe(pathname.slice('/api/admin/quiz-locks/'.length));
    const targetLock = allLocks.find((l) => l.id === lockId);
    if (!targetLock) throw new ApiError('Quiz lock not found.', 404);
    await deleteDoc(doc(db, `users/${targetLock.userId}/quizLocks`, lockId));
    for (const att of invalidatedAttemptRows) {
      if (att.userId === targetLock.userId && att.quizId === targetLock.quizId) {
        await deleteDoc(doc(db, `users/${targetLock.userId}/quizAttempts`, att.id)).catch(() => {});
      }
    }
    return { deleted: true, id: lockId } as T;
  }

  if (method === 'PATCH' && pathname.startsWith('/api/admin/certificates/') && pathname.endsWith('/revoke')) {
    const certId = decodeSlugSafe(pathname.slice('/api/admin/certificates/'.length, -'/revoke'.length));
    const targetCert = allCerts.find((c) => c.id === certId);
    if (!targetCert) throw new ApiError('Certificate not found.', 404);
    const nextStatus = body.status === 'active' ? 'active' : 'revoked';
    const revokedReason = typeof body.revokedReason === 'string' ? body.revokedReason.trim().slice(0, 300) : undefined;
    await updateDoc(doc(db, `users/${targetCert.userId}/certificates`, certId), {
      status: nextStatus,
      revokedReason: nextStatus === 'revoked' ? revokedReason || 'Revoked by Administrator' : '',
    });
    await syncCertificateStatusToRegistry(certId, nextStatus);
    return { certificate: { ...targetCert, status: nextStatus, revokedReason } } as T;
  }

  if (method === 'PATCH' && pathname.startsWith('/api/admin/members/') && pathname.endsWith('/status')) {
    const uid = decodeSlugSafe(pathname.slice('/api/admin/members/'.length, -'/status'.length));
    const targetMember = allUsers.find((m) => m.id === uid);
    if (!targetMember) throw new ApiError('Member not found.', 404);
    const nextStatus = body.accountStatus === 'suspended' ? 'suspended' : 'active';
    await syncMemberMutationToFirestore(uid, { accountStatus: nextStatus });
    return { member: { ...targetMember, accountStatus: nextStatus } } as T;
  }

  if (method === 'POST' && pathname === '/api/admin/members') {
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
    const phoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim().slice(0, 30) : '';
    const schoolName = typeof body.schoolName === 'string' ? body.schoolName.trim().slice(0, 140) : '';
    const districtName = typeof body.districtName === 'string' ? body.districtName.trim().slice(0, 140) : '';
    if (name.length < 2) throw new ApiError('Full name is required (at least 2 characters).', 400);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError('A valid email address is required.', 400);
    if (allUsers.some((m) => m.email.toLowerCase() === email)) {
      throw new ApiError('A member account with that email already exists.', 409);
    }
    const rawId = typeof body.memberNumber === 'string' ? body.memberNumber.trim().replace(/^#+/, '').replace(/\s+/g, '').toUpperCase() : '';
    const memberNumber = rawId || generateRandomHrStudentId();
    if (!/^HR[A-Z0-9_-]{2,18}$/.test(memberNumber)) {
      throw new ApiError('Heurama Student ID must start with HR followed by 2-18 letters, numbers, hyphens, or underscores.', 400);
    }
    if (allUsers.some((m) => (m.memberNumber || '').toUpperCase() === memberNumber)) {
      throw new ApiError(`Student ID ${memberNumber} is already assigned to another member.`, 409);
    }
    const selectedSections = Array.isArray(body.selectedSections)
      ? body.selectedSections.filter((s): s is ProgramTrack => VALID_TRACKS.includes(s as ProgramTrack))
      : ['healthcare' as ProgramTrack];
    const trackInterest =
      typeof body.trackInterest === 'string' && VALID_TRACKS.includes(body.trackInterest as ProgramTrack)
        ? (body.trackInterest as ProgramTrack)
        : selectedSections[0] || 'healthcare';
    const newId = `u-${Date.now()}-${secureRandomInt(9999)}`;
    const nowIso = new Date().toISOString();
    await createMemberProfileInFirestore({
      id: newId,
      memberNumber,
      name,
      email,
      ...(phoneNumber ? { phoneNumber } : {}),
      ...(schoolName ? { schoolName } : {}),
      ...(districtName ? { districtName } : {}),
      trackInterest,
      selectedSections: selectedSections.length > 0 ? selectedSections : [trackInterest],
    });
    const createdMember: PublicUser = {
      id: newId,
      memberNumber,
      name,
      email,
      ...(phoneNumber ? { phoneNumber } : {}),
      ...(schoolName ? { schoolName } : {}),
      ...(districtName ? { districtName } : {}),
      role: 'student',
      permissions: [],
      accountStatus: 'active',
      trackInterest,
      selectedSections: selectedSections.length > 0 ? selectedSections : [trackInterest],
      dismissedAnnouncementIds: [],
      bio: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    return { member: createdMember } as T;
  }

  if (method === 'PATCH' && pathname.startsWith('/api/admin/members/') && pathname.endsWith('/profile')) {
    const uid = decodeSlugSafe(pathname.slice('/api/admin/members/'.length, -'/profile'.length));
    const targetMember = allUsers.find((m) => m.id === uid);
    if (!targetMember) throw new ApiError('Member not found.', 404);
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : targetMember.name;
    const schoolName = typeof body.schoolName === 'string' ? body.schoolName.trim().slice(0, 140) : targetMember.schoolName;
    const districtName = typeof body.districtName === 'string' ? body.districtName.trim().slice(0, 140) : targetMember.districtName;
    const phoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim().slice(0, 30) : targetMember.phoneNumber;
    let memberNumber = targetMember.memberNumber;
    if (body.regenerateMemberId === true) {
      memberNumber = generateRandomHrStudentId();
    } else if (typeof body.memberNumber === 'string' && body.memberNumber.trim()) {
      const normalized = body.memberNumber.trim().replace(/^#+/, '').replace(/\s+/g, '').toUpperCase();
      if (!/^HR[A-Z0-9_-]{2,18}$/.test(normalized)) {
        throw new ApiError('Heurama Student ID must start with HR followed by 2-18 letters, numbers, hyphens, or underscores.', 400);
      }
      if (allUsers.some((m) => m.id !== uid && (m.memberNumber || '').toUpperCase() === normalized)) {
        throw new ApiError(`Student ID ${normalized} is already assigned to another member.`, 409);
      }
      memberNumber = normalized;
    }
    const selectedSections = Array.isArray(body.selectedSections)
      ? body.selectedSections.filter((s): s is ProgramTrack => VALID_TRACKS.includes(s as ProgramTrack))
      : targetMember.selectedSections;
    const trackInterest =
      typeof body.trackInterest === 'string' && VALID_TRACKS.includes(body.trackInterest as ProgramTrack)
        ? (body.trackInterest as ProgramTrack)
        : selectedSections[0] || targetMember.trackInterest;
    await syncMemberMutationToFirestore(uid, {
      name,
      memberNumber,
      phoneNumber,
      schoolName,
      districtName,
      trackInterest,
      selectedSections,
    });
    return {
      member: { ...targetMember, name, memberNumber, phoneNumber, schoolName, districtName, trackInterest, selectedSections },
    } as T;
  }

  if (method === 'PATCH' && pathname.startsWith('/api/admin/members/') && pathname.endsWith('/role')) {
    const uid = decodeSlugSafe(pathname.slice('/api/admin/members/'.length, -'/role'.length));
    const targetMember = allUsers.find((m) => m.id === uid);
    if (!targetMember) throw new ApiError('Member not found.', 404);
    const role = body.role === 'admin' || body.role === 'staff' ? body.role : 'student';
    const permissions = Array.isArray(body.permissions) ? body.permissions : [];
    await syncMemberMutationToFirestore(uid, {
      role,
      permissions: permissions as import('../types').StaffPermission[],
      email: targetMember.email,
    });
    return { member: { ...targetMember, role, permissions } } as T;
  }

  throw new ApiError(
    `Administrative action (${pathname}) is only available when connected to the Heurama application server.`,
    501,
  );
}
