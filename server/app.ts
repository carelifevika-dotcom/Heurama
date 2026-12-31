import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { verifyFirebaseIdToken } from './firebaseJwt.ts';
import { getLessonQuiz, getLessonQuizMeta, makeLessonQuizId } from './lessonQuizzes.ts';
import {
  generateUniqueCertificateId,
  generateUniqueNumericMemberId,
  getSessionSecret,
  hashPassword,
  isValidHeuramaStudentId,
  loadDatabase,
  loadQuizSessions,
  normalizeHeuramaStudentId,
  sanitizeStaffAccount,
  sanitizeUser,
  saveDatabase,
  saveQuizSessions,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './store.ts';
import {
  ALL_STAFF_PERMISSIONS,
  type AdminAlertType,
  type Announcement,
  type AuditLog,
  type Certificate,
  type CodingSubmission,
  type ContactSubmission,
  type Course,
  type ManualCertificateRecord,
  type ProgramTrack,
  type Quiz,
  type QuizAttempt,
  type QuizLockRecord,
  type QuizQuestionBreakdown,
  type StaffAccountRecord,
  type StaffPermission,
  type UserRecord,
  type UserRole,
} from './types.ts';

interface AuthenticatedRequest extends Request {
  authUser?: {
    id: string;
    memberNumber: string;
    name: string;
    email: string;
    schoolName?: string;
    username?: string;
    role: UserRole;
    permissions: StaffPermission[];
  };
}

interface QuizSessionQuestion {
  id: string;
  prompt: string;
  options: string[];
  shuffledCorrectIndex: number;
  explanation: string;
  source?: string;
}

interface QuizSessionRecord {
  id: string;
  userId: string;
  quizId: string;
  courseId: string;
  scope: 'course' | 'lesson';
  lessonId?: string;
  lessonTitle?: string;
  questions: QuizSessionQuestion[];
  createdAt: number;
}

let quizSessionsCache: Map<string, QuizSessionRecord> | null = null;

function getQuizSessionsMap(): Map<string, QuizSessionRecord> {
  if (!quizSessionsCache) {
    const raw = loadQuizSessions<QuizSessionRecord>();
    quizSessionsCache = new Map<string, QuizSessionRecord>(Object.entries(raw));
  }
  return quizSessionsCache;
}

function persistQuizSessions(): void {
  const map = getQuizSessionsMap();
  saveQuizSessions(Object.fromEntries(map.entries()));
}

function getQuizSessionById(sessionId: string): QuizSessionRecord | undefined {
  return getQuizSessionsMap().get(sessionId);
}

function removeQuizSessionById(sessionId: string): void {
  const map = getQuizSessionsMap();
  if (map.delete(sessionId)) {
    persistQuizSessions();
  }
}

function shuffleArrayWithCrypto<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

const consumedQuizSessionNonces = new Set<string>();

function cleanupOldQuizSessions(): void {
  const map = getQuizSessionsMap();
  if (map.size < 150) return;
  const cutoff = Date.now() - 1000 * 60 * 60 * 24;
  let removed = false;
  for (const [key, session] of map.entries()) {
    if (session.createdAt < cutoff) {
      map.delete(key);
      removed = true;
    }
  }
  if (removed) {
    persistQuizSessions();
  }
}

interface SignedQuizSessionPayload {
  v: 1;
  n: string; // nonce
  u: string; // userId
  q: string; // quizId
  c: string; // courseId
  s: 'course' | 'lesson';
  l?: string; // lessonId
  t: number; // createdAt
  // compact list of [questionIndexInQuiz, optionOrder]
  qs: Array<[number, number[]]>;
}

function signQuizSessionPayload(payload: SignedQuizSessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(`qz:${encoded}`).digest('base64url');
  return `qs1.${encoded}.${sig}`;
}

function verifyAndReconstructQuizSession(
  token: string,
  expectedUserId: string,
  quiz: Quiz,
): QuizSessionRecord | null {
  if (!token.startsWith('qs1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  try {
    const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(`qz:${encoded}`).digest('base64url');
    const sigBuf = Buffer.from(sig, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedQuizSessionPayload;
    if (
      !payload ||
      payload.v !== 1 ||
      payload.u !== expectedUserId ||
      payload.q !== quiz.id ||
      !Array.isArray(payload.qs)
    ) {
      return null;
    }
    // Generous 24-hour window so students reading/working slowly never see session timeout errors
    if (Date.now() - payload.t > 1000 * 60 * 60 * 24) {
      return null;
    }
    if (consumedQuizSessionNonces.has(payload.n)) {
      return null;
    }

    const questions: QuizSessionQuestion[] = [];
    for (const entry of payload.qs) {
      if (!Array.isArray(entry) || entry.length !== 2) return null;
      const [qIdx, optOrder] = entry;
      const srcQ = quiz.questions[qIdx];
      if (!srcQ || !Array.isArray(optOrder) || optOrder.length !== srcQ.options.length) {
        return null;
      }
      const options = optOrder.map((origIdx) => srcQ.options[origIdx] ?? '');
      const shuffledCorrectIndex = Math.max(0, optOrder.indexOf(srcQ.correctIndex));
      questions.push({
        id: srcQ.id,
        prompt: srcQ.prompt,
        options,
        shuffledCorrectIndex,
        explanation: srcQ.explanation,
        source: srcQ.source,
      });
    }

    return {
      id: token,
      userId: payload.u,
      quizId: payload.q,
      courseId: payload.c,
      scope: payload.s,
      lessonId: payload.l,
      lessonTitle: quiz.lessonTitle,
      questions,
      createdAt: payload.t,
    };
  } catch {
    return null;
  }
}

function resolveQuizSession(
  quizSessionId: string,
  userId: string,
  quiz: Quiz,
): QuizSessionRecord | undefined {
  if (!quizSessionId) return undefined;
  const cached = getQuizSessionById(quizSessionId);
  if (cached && cached.userId === userId && cached.quizId === quiz.id) {
    return cached;
  }
  const reconstructed = verifyAndReconstructQuizSession(quizSessionId, userId, quiz);
  return reconstructed || undefined;
}

function markQuizSessionConsumed(quizSessionId: string): void {
  if (!quizSessionId) return;
  removeQuizSessionById(quizSessionId);
  if (quizSessionId.startsWith('qs1.')) {
    const parts = quizSessionId.split('.');
    if (parts.length === 3) {
      try {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Partial<SignedQuizSessionPayload>;
        if (payload?.n) {
          consumedQuizSessionNonces.add(payload.n);
          if (consumedQuizSessionNonces.size > 2000) {
            consumedQuizSessionNonces.clear();
          }
        }
      } catch {
        // Ignore parse failures
      }
    }
  }
}

function buildRandomizedQuizSession(quiz: Quiz, userId: string): QuizSessionRecord {
  cleanupOldQuizSessions();
  const indexedQuestions = quiz.questions.map((q, idx) => ({ q, idx }));
  const shuffledBank = shuffleArrayWithCrypto(indexedQuestions);
  let targetCount = shuffledBank.length;
  if (shuffledBank.length >= 20) {
    targetCount = 20;
  }

  const compactSpec: Array<[number, number[]]> = [];
  const selectedQuestions: QuizSessionQuestion[] = shuffledBank.slice(0, targetCount).map(({ q, idx }) => {
    const indexedOptions = q.options.map((text, optIdx) => ({
      text,
      origIdx: optIdx,
      isCorrect: optIdx === q.correctIndex,
    }));
    const shuffledOptions = shuffleArrayWithCrypto(indexedOptions);
    const shuffledCorrectIndex = Math.max(
      0,
      shuffledOptions.findIndex((o) => o.isCorrect),
    );
    compactSpec.push([idx, shuffledOptions.map((o) => o.origIdx)]);
    return {
      id: q.id,
      prompt: q.prompt,
      options: shuffledOptions.map((o) => o.text),
      shuffledCorrectIndex,
      explanation: q.explanation,
      source: q.source,
    };
  });

  const now = Date.now();
  const signedId = signQuizSessionPayload({
    v: 1,
    n: crypto.randomUUID(),
    u: userId,
    q: quiz.id,
    c: quiz.courseId,
    s: quiz.scope || 'course',
    l: quiz.lessonId,
    t: now,
    qs: compactSpec,
  });

  const session: QuizSessionRecord = {
    id: signedId,
    userId,
    quizId: quiz.id,
    courseId: quiz.courseId,
    scope: quiz.scope || 'course',
    lessonId: quiz.lessonId,
    lessonTitle: quiz.lessonTitle,
    questions: selectedQuestions,
    createdAt: now,
  };
  getQuizSessionsMap().set(session.id, session);
  persistQuizSessions();
  return session;
}

const VALID_TRACKS: ProgramTrack[] = ['healthcare', 'business', 'computer-science'];
const VALID_PERMISSIONS_SET = new Set<string>(ALL_STAFF_PERMISSIONS);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-z0-9._-]{3,40}$/;
const SUPPORT_EMAIL = 'lifevikasupport@gmail.com';

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function cleanString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isValidEmail(email: string): boolean {
  return email.length >= 5 && email.length <= 160 && EMAIL_REGEX.test(email);
}

const PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'ymail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'proton.me',
  'protonmail.com',
  'aol.com',
  'zoho.com',
  'gmx.com',
  'gmx.net',
  'fastmail.com',
  'mail.com',
  'comcast.net',
  'verizon.net',
  'att.net',
  'sbcglobal.net',
  'cox.net',
  'charter.net',
]);

const SCHOOL_DOMAIN_TOKENS = [
  'school',
  'schools',
  'student',
  'students',
  'district',
  'usd',
  'isd',
  'cusd',
  'pusd',
  'hsd',
  'lausd',
  'academy',
  'highschool',
  'middleschool',
  'elementary',
  'k12',
];

const SCHOOL_TLD_RE = /(?:^|\.)(?:edu|k12|ac|sch)(?:\.[a-z]{2,3})?$/i;

function isSchoolOrDistrictEmail(rawEmail: string): boolean {
  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL_REGEX.test(email)) return false;
  const domain = email.split('@')[1] || '';
  if (!domain || PERSONAL_EMAIL_DOMAINS.has(domain)) return false;
  if (
    SCHOOL_TLD_RE.test(domain) ||
    domain.includes('.edu.') ||
    domain.includes('.k12.') ||
    domain.includes('.ac.') ||
    domain.includes('.sch.')
  ) {
    return true;
  }
  const labels = domain.split('.');
  const bodyLabels = labels.slice(0, -1);
  return bodyLabels.some((label) => {
    const clean = label.toLowerCase();
    return SCHOOL_DOMAIN_TOKENS.some((tok) => {
      if (tok.length <= 3) {
        return clean === tok || clean.endsWith(tok) || clean.startsWith(`${tok}-`) || clean.endsWith(`-${tok}`);
      }
      return clean.includes(tok);
    });
  });
}

function isValidPhoneNumber(phone: string): boolean {
  const trimmed = phone.trim();
  if (!trimmed || trimmed.length > 30) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

const COMMON_WEAK_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password1',
  'password123',
  'student123',
  'lifevika123',
  'qwertyui',
  'qwerty123',
  'letmein1',
  'admin123',
  'welcome1',
  'aaaaaaaa',
]);

function isStrongPassword(password: string): boolean {
  if (password.length < 8 || password.length > 128) return false;
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) return false;
  return /[a-zA-Z]/.test(password) && /[0-9]/.test(password);
}

function isSafeImageUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/assets/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizePermissions(raw: unknown): StaffPermission[] {
  if (!Array.isArray(raw)) return [];
  const deduped = new Set<StaffPermission>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_PERMISSIONS_SET.has(item)) {
      deduped.add(item as StaffPermission);
    }
  }
  return Array.from(deduped);
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token || token === 'null' || token === 'undefined') return null;
  return token;
}

function decodeSlugSafe(raw: string): string {
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

function resolvePublishedQuizById(
  db: ReturnType<typeof loadDatabase>,
  quizId: string,
): { quiz: Quiz; course?: Course; lesson?: Course['lessons'][number] } | null {
  const masteryQuiz = db.quizzes.find((q) => q.id === quizId && q.published !== false);
  if (masteryQuiz) {
    const course = db.courses.find((c) => c.id === masteryQuiz.courseId && c.published !== false);
    return { quiz: masteryQuiz, course };
  }
  if (quizId.startsWith('lquiz-')) {
    const remainder = quizId.slice('lquiz-'.length);
    const sepIdx = remainder.lastIndexOf('--');
    if (sepIdx > 0) {
      const courseId = remainder.slice(0, sepIdx);
      const lessonId = remainder.slice(sepIdx + 2);
      const course = db.courses.find((c) => c.id === courseId && c.published !== false);
      const lesson = course?.lessons.find((l) => l.id === lessonId);
      if (course && lesson) {
        return { quiz: getLessonQuiz(course, lesson), course, lesson };
      }
    }
  }
  return null;
}

function sanitizeBreakdown(raw: unknown): QuizQuestionBreakdown[] {
  if (!Array.isArray(raw)) return [];
  const items: QuizQuestionBreakdown[] = [];
  for (const entry of raw.slice(0, 25)) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const prompt = cleanString(rec.prompt, 600);
    const options = Array.isArray(rec.options)
      ? rec.options.slice(0, 8).map((opt) => cleanString(opt, 300)).filter(Boolean)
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
    const source = cleanString(rec.source, 250);
    items.push({
      questionId: cleanString(rec.questionId, 128) || `q-${items.length + 1}`,
      prompt,
      options,
      selectedIndex,
      correctIndex,
      isCorrect: Boolean(rec.isCorrect),
      explanation: cleanString(rec.explanation, 1000),
      ...(source ? { source } : {}),
    });
  }
  return items;
}

function enrichQuizAttempt(
  db: ReturnType<typeof loadDatabase>,
  attempt: QuizAttempt,
): QuizAttempt {
  if (attempt.quizTitle) return attempt;
  const mastery = db.quizzes.find((q) => q.id === attempt.quizId);
  if (mastery) {
    return { ...attempt, quizTitle: mastery.title };
  }
  const course = db.courses.find((c) => c.id === attempt.courseId);
  const lesson = course?.lessons.find(
    (l) => l.id === attempt.lessonId || makeLessonQuizId(course.id, l.id) === attempt.quizId,
  );
  if (lesson) {
    return { ...attempt, quizTitle: `Lesson Quiz: ${lesson.title}` };
  }
  if (attempt.lessonTitle) {
    return { ...attempt, quizTitle: `Lesson Quiz: ${attempt.lessonTitle}` };
  }
  return attempt;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }
  const db = loadDatabase();
  if (payload.sub === 'env-admin' && payload.role === 'admin') {
    req.authUser = {
      id: payload.sub,
      memberNumber: '0000001',
      name: 'LifeVika Primary Administrator',
      email: payload.email,
      role: 'admin',
      permissions: [...ALL_STAFF_PERMISSIONS],
    };
    next();
    return;
  }
  if (payload.sub === 'claimed-admin' && payload.role === 'admin' && db.adminCredential) {
    req.authUser = {
      id: payload.sub,
      memberNumber: '0000001',
      name: db.adminCredential.name,
      email: db.adminCredential.email,
      role: 'admin',
      permissions: [...ALL_STAFF_PERMISSIONS],
    };
    next();
    return;
  }
  if (payload.sub.startsWith('staff-')) {
    const staff = db.staffAccounts.find((s) => s.id === payload.sub);
    if (!staff) {
      res.status(401).json({ error: 'Staff account no longer exists.' });
      return;
    }
    if (staff.status === 'suspended') {
      res.status(403).json({
        error: `This staff account has been suspended. Contact ${SUPPORT_EMAIL} for assistance.`,
      });
      return;
    }
    req.authUser = {
      id: staff.id,
      memberNumber: '0000002',
      name: staff.name,
      email: staff.email,
      username: staff.username,
      role: staff.role,
      permissions: staff.role === 'admin' ? [...ALL_STAFF_PERMISSIONS] : staff.permissions,
    };
    next();
    return;
  }

  const user = db.users.find((u) => u.id === payload.sub);
  if (!user) {
    res.status(401).json({ error: 'Account no longer exists.' });
    return;
  }
  if (user.accountStatus === 'deleted') {
    res.status(401).json({
      error: 'This account was deleted. Create an account again using the same email address to reactivate your progress.',
    });
    return;
  }
  if (user.accountStatus === 'suspended') {
    res.status(403).json({
      error: `Your account is currently suspended. Contact ${SUPPORT_EMAIL} for assistance.`,
    });
    return;
  }
  req.authUser = {
    id: user.id,
    memberNumber: user.memberNumber,
    name: user.name,
    email: user.email,
    schoolName: user.schoolName,
    role: user.role,
    permissions:
      user.role === 'admin'
        ? [...ALL_STAFF_PERMISSIONS]
        : user.role === 'staff'
          ? sanitizePermissions(user.permissions)
          : [],
  };
  next();
}

function resolveOptionalAuthUser(req: Request): AuthenticatedRequest['authUser'] | null {
  const token = getBearerToken(req);
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;
  const db = loadDatabase();
  if (payload.sub === 'env-admin' && payload.role === 'admin') {
    return {
      id: payload.sub,
      memberNumber: '0000001',
      name: 'LifeVika Primary Administrator',
      email: payload.email,
      role: 'admin',
      permissions: [...ALL_STAFF_PERMISSIONS],
    };
  }
  if (payload.sub === 'claimed-admin' && payload.role === 'admin' && db.adminCredential) {
    return {
      id: payload.sub,
      memberNumber: '0000001',
      name: db.adminCredential.name,
      email: db.adminCredential.email,
      role: 'admin',
      permissions: [...ALL_STAFF_PERMISSIONS],
    };
  }
  if (payload.sub.startsWith('staff-')) {
    const staff = db.staffAccounts.find((s) => s.id === payload.sub);
    if (!staff || staff.status === 'suspended') return null;
    return {
      id: staff.id,
      memberNumber: '0000002',
      name: staff.name,
      email: staff.email,
      username: staff.username,
      role: staff.role,
      permissions: staff.role === 'admin' ? [...ALL_STAFF_PERMISSIONS] : staff.permissions,
    };
  }
  const user = db.users.find((u) => u.id === payload.sub);
  if (!user || user.accountStatus === 'suspended' || user.accountStatus === 'deleted') return null;
  return {
    id: user.id,
    memberNumber: user.memberNumber,
    name: user.name,
    email: user.email,
    schoolName: user.schoolName,
    role: user.role,
    permissions:
      user.role === 'admin'
        ? [...ALL_STAFF_PERMISSIONS]
        : user.role === 'staff'
          ? sanitizePermissions(user.permissions)
          : [],
  };
}

function stripCourseForVisitor(course: Course) {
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

function stripCourseForMember(course: Course) {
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

function requireStaffPermission(permission?: StaffPermission) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const authUser = req.authUser;
    if (!authUser || (authUser.role !== 'admin' && authUser.role !== 'staff')) {
      res.status(403).json({ error: 'Admin or Staff permission required.' });
      return;
    }
    if (authUser.role === 'staff' && permission && !authUser.permissions.includes(permission)) {
      res.status(403).json({ error: `Your staff account does not have permission to view ${permission}.` });
      return;
    }
    next();
  };
}

function requireFullAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Full Administrator permission required to manage staff accounts.' });
    return;
  }
  next();
}

function recordAudit(
  actorId: string,
  actorEmail: string,
  action: string,
  targetType: string,
  targetId: string,
  reviewNote: string,
): void {
  const db = loadDatabase();
  const entry: AuditLog = {
    id: `audit-${crypto.randomUUID()}`,
    actorId,
    actorEmail,
    action,
    targetType,
    targetId,
    reviewNote: reviewNote.slice(0, 300),
    createdAt: new Date().toISOString(),
  };
  db.auditLogs.unshift(entry);
  if (db.auditLogs.length > 250) {
    db.auditLogs = db.auditLogs.slice(0, 250);
  }
  saveDatabase(db);
}

function stripQuizAnswers(quiz: Quiz, includeQuestions = true, session?: QuizSessionRecord) {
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

async function forwardContactEmail(submission: ContactSubmission): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return false;

  const fromEmail = process.env.CONTACT_FROM_EMAIL?.trim() || 'LifeVika Contact <onboarding@resend.dev>';
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [SUPPORT_EMAIL],
        reply_to: submission.email,
        subject: `[LifeVika Contact] ${submission.topic} — ${submission.name}`,
        text: `New contact form submission on LifeVika\n\nFrom: ${submission.name} (${submission.email})\nTopic: ${submission.topic}\nSubmitted: ${submission.createdAt}\n\nMessage:\n${submission.message}`,
      }),
      signal: AbortSignal.timeout(2500),
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function sendCheatingAlertEmail(lockRecord: QuizLockRecord): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return false;

  const fromEmail = process.env.CONTACT_FROM_EMAIL?.trim() || 'LifeVika Academic Integrity <onboarding@resend.dev>';
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [SUPPORT_EMAIL],
        reply_to: lockRecord.studentEmail,
        subject: `[LifeVika Academic Integrity Alert] Quiz Locked — ${lockRecord.studentName} (#${lockRecord.memberNumber})`,
        text: [
          'Academic Integrity Violation & Quiz Lock Alert',
          '',
          `Student Name: ${lockRecord.studentName}`,
          `Student ID: ${lockRecord.memberNumber}`,
          `Student Email: ${lockRecord.studentEmail}`,
          `School / Institution: ${lockRecord.schoolName || 'Not specified on profile'}`,
          `Quiz: ${lockRecord.quizTitle} (${lockRecord.quizId})`,
          `Lock Count for this Quiz: ${lockRecord.lockCount}`,
          `Violation Reason: ${lockRecord.reason}`,
          `Timestamp: ${lockRecord.lockedAt}`,
          '',
          'This quiz has been locked automatically and the attempt score was invalidated (0%).',
          "Notice: Per LifeVika policy, the member's School Administration Team will be notified of the student's cheating.",
          'Review and unlock this quiz from the Admin / Staff Portal under Cheating & Locks.',
        ].join('\n'),
      }),
      signal: AbortSignal.timeout(2500),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function verifyResetTokenHash(rawToken: string, storedHash: string): boolean {
  const candidate = Buffer.from(hashResetToken(rawToken), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function buildSafeAppOrigin(req: Request): string {
  const configured = process.env.APP_URL?.trim() || process.env.RENDER_EXTERNAL_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      // Fallback to validated host header
    }
  }
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0].trim();
  const safeHost = /^[a-zA-Z0-9.-]+(:[0-9]+)?$/.test(rawHost) ? rawHost : 'localhost:3000';
  const proto = safeHost.startsWith('localhost') || safeHost.startsWith('127.') ? 'http' : 'https';
  return `${proto}://${safeHost}`;
}

async function sendPasswordResetEmail(
  user: UserRecord,
  resetUrl: string,
  rawToken: string,
  expiresAtIso: string,
): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return false;

  const fromEmail = process.env.CONTACT_FROM_EMAIL?.trim() || 'LifeVika Security <onboarding@resend.dev>';
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [user.email],
        reply_to: SUPPORT_EMAIL,
        subject: '[LifeVika] Password Reset Instructions',
        text: [
          `Hello ${user.name},`,
          '',
          'We received a request to reset the password for your LifeVika member account.',
          `Student ID: ${user.memberNumber}`,
          '',
          `Open this single-use reset link (expires at ${new Date(expiresAtIso).toUTCString()}):`,
          resetUrl,
          '',
          `Or paste this one-time reset code on the Sign-In Reset Password screen:`,
          rawToken,
          '',
          'If you did not request this reset, you can safely ignore this message — your current password remains unchanged.',
        ].join('\n'),
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function reactivateMemberForPasswordReset(
  db: ReturnType<typeof loadDatabase>,
  user: UserRecord,
  note: string,
): boolean {
  if (user.accountStatus !== 'deleted') return false;
  const newMemberNumber = generateUniqueNumericMemberId(db.users, db.usedMemberNumbers);
  user.memberNumber = newMemberNumber;
  user.accountStatus = 'active';
  user.deletedAt = undefined;
  user.suspendedReason = undefined;
  for (const cert of db.certificates) {
    if (cert.userId === user.id) {
      cert.memberNumber = newMemberNumber;
    }
  }
  for (const lock of db.quizLocks) {
    if (lock.userId === user.id) {
      if (lock.memberNumber && lock.memberNumber !== newMemberNumber) {
        lock.previousMemberNumbers = Array.from(
          new Set([...(lock.previousMemberNumbers || []), lock.memberNumber]),
        );
      }
      lock.memberNumber = newMemberNumber;
      lock.accountStatusNote = note;
      lock.permanentlyRetained = true;
    }
  }
  for (const sub of db.codingSubmissions) {
    if (sub.userId === user.id) {
      sub.memberNumber = newMemberNumber;
    }
  }
  return true;
}

function normalizeCertificateId(raw: string): string {
  return raw.trim().replace(/^#+/, '').replace(/\s+/g, '').toUpperCase();
}

function isValidCertificateIdFormat(certId: string): boolean {
  return /^[A-Z0-9][A-Z0-9_-]{2,63}$/.test(certId);
}

function tryAutoIssueCertificate(
  db: ReturnType<typeof loadDatabase>,
  userId: string,
  courseId: string,
  fallbackIdentity?: { name: string; email: string; memberNumber: string },
): Certificate | null {
  const course = db.courses.find((c) => c.id === courseId && c.published);
  if (!course) return null;

  const activeQuizLock = db.quizLocks.find(
    (l) =>
      l.userId === userId &&
      l.status === 'locked' &&
      (l.courseId === course.id || l.quizId === course.quizId),
  );
  if (activeQuizLock) return null;

  const existingCert = db.certificates.find(
    (c) =>
      c.courseId === courseId &&
      c.certificateScope !== 'lesson' &&
      c.status === 'active' &&
      (c.userId === userId ||
        (fallbackIdentity?.email &&
          c.recipientEmail &&
          c.recipientEmail.toLowerCase() === fallbackIdentity.email.toLowerCase())),
  );
  if (existingCert) return null;

  const enrollment = db.enrollments.find((e) => e.userId === userId && e.courseId === courseId);
  if (!enrollment) return null;

  const requiredLessonIds = course.lessons.map((l) => l.id);
  const requiredCodingIds = course.lessons
    .map((l) => l.codingExercise?.id)
    .filter((id): id is string => Boolean(id));

  const completedLessons = enrollment.completedLessonIds || [];
  const completedLessonQuizzes = enrollment.completedLessonQuizIds || [];
  if (requiredLessonIds.some((id) => !completedLessons.includes(id))) return null;
  if (requiredLessonIds.some((id) => !completedLessonQuizzes.includes(id))) return null;

  const missingAdminCoding = requiredCodingIds.some((exId) => {
    const sub = db.codingSubmissions.find(
      (s) => s.userId === userId && s.courseId === courseId && s.exerciseId === exId,
    );
    return !sub || sub.status !== 'passed';
  });
  if (missingAdminCoding) return null;

  const passingAttempt = db.quizAttempts
    .filter((a) => a.userId === userId && a.quizId === course.quizId && a.passed && !a.invalidated)
    .sort((a, b) => b.scorePercent - a.scorePercent)[0];
  if (!passingAttempt) return null;

  const student = db.users.find((u) => u.id === userId);
  const recipientName = student?.name || fallbackIdentity?.name || 'LifeVika Student';
  const recipientEmail = student?.email || fallbackIdentity?.email || '';
  const memberNumber = student?.memberNumber || fallbackIdentity?.memberNumber || '';

  const certificate: Certificate = {
    id: generateUniqueCertificateId(db),
    userId,
    memberNumber,
    recipientName,
    recipientEmail,
    courseId: course.id,
    courseTitle: course.title,
    track: course.track,
    quizScorePercent: passingAttempt.scorePercent,
    issuedAt: new Date().toISOString(),
    status: 'active',
  };

  certificate.certificateScope = 'course';
  db.certificates.unshift(certificate);
  broadcastAdminEvent('certificate-issued', {
    title: `Course certificate issued: ${course.title}`,
    detail: `${recipientName} earned ${certificate.id} for completing ${course.title}.`,
    actorName: recipientName,
    actorEmail: recipientEmail,
    severity: 'success',
  });
  return certificate;
}

const adminEventClients = new Set<Response>();

function broadcastAdminEvent(
  type: AdminAlertType,
  payload: {
    title: string;
    detail: string;
    actorName?: string;
    actorEmail?: string;
    severity?: 'info' | 'success' | 'warning' | 'critical';
  },
): void {
  if (adminEventClients.size === 0) return;
  const event = {
    id: `evt-${Date.now()}-${crypto.randomInt(1000, 9999)}`,
    type,
    actorName: payload.actorName || 'Heurama Member',
    actorEmail: payload.actorEmail || '',
    title: payload.title,
    detail: payload.detail,
    severity:
      payload.severity ||
      (type === 'quiz-lock' ? 'critical' : type === 'certificate-issued' ? 'success' : 'info'),
    createdAt: new Date().toISOString(),
  };
  const frame = `data: ${JSON.stringify(event)}\n\n`;
  for (const client of Array.from(adminEventClients)) {
    try {
      client.write(frame);
    } catch {
      adminEventClients.delete(client);
    }
  }
}

function tryAutoIssueLessonCertificate(
  db: ReturnType<typeof loadDatabase>,
  userId: string,
  courseId: string,
  lessonId: string,
  fallbackIdentity?: { name: string; email: string; memberNumber: string },
): Certificate | null {
  const course = db.courses.find((c) => c.id === courseId && c.published);
  if (!course) return null;
  const lesson = course.lessons.find((l) => l.id === lessonId);
  if (!lesson) return null;

  const lessonQuizId = makeLessonQuizId(course.id, lesson.id);
  // Only block this lesson's certificate if THIS lesson's quiz is locked (unrelated lessons stay independent)
  const lessonLocked = db.quizLocks.find(
    (l) =>
      l.userId === userId &&
      l.status === 'locked' &&
      (l.quizId === lessonQuizId || (l.courseId === course.id && l.lessonId === lesson.id)),
  );
  if (lessonLocked) return null;

  const existingLessonCert = db.certificates.find(
    (c) =>
      c.courseId === course.id &&
      c.certificateScope === 'lesson' &&
      c.lessonId === lesson.id &&
      c.status === 'active' &&
      (c.userId === userId ||
        (fallbackIdentity?.email &&
          c.recipientEmail &&
          c.recipientEmail.toLowerCase() === fallbackIdentity.email.toLowerCase())),
  );
  if (existingLessonCert) return existingLessonCert;

  const enrollment = db.enrollments.find((e) => e.userId === userId && e.courseId === course.id);
  const completedLessonQuizzes = enrollment?.completedLessonQuizIds || [];
  const passingAttempt = db.quizAttempts
    .filter(
      (a) =>
        a.userId === userId &&
        a.courseId === course.id &&
        (a.quizId === lessonQuizId || a.lessonId === lesson.id) &&
        a.passed &&
        !a.invalidated,
    )
    .sort((a, b) => b.scorePercent - a.scorePercent)[0];

  if (!completedLessonQuizzes.includes(lesson.id) && !passingAttempt) {
    return null;
  }

  const student = db.users.find((u) => u.id === userId);
  const recipientName = student?.name || fallbackIdentity?.name || 'Heurama Student';
  const recipientEmail = student?.email || fallbackIdentity?.email || '';
  const memberNumber = student?.memberNumber || fallbackIdentity?.memberNumber || '';

  const certificate: Certificate = {
    id: generateUniqueCertificateId(db),
    userId,
    memberNumber,
    recipientName,
    recipientEmail,
    courseId: course.id,
    courseTitle: course.title,
    track: course.track,
    quizScorePercent: passingAttempt?.scorePercent ?? 75,
    issuedAt: new Date().toISOString(),
    status: 'active',
    certificateScope: 'lesson',
    lessonId: lesson.id,
    lessonTitle: lesson.title,
  };

  db.certificates.unshift(certificate);
  broadcastAdminEvent('certificate-issued', {
    title: `Lesson certificate issued: ${lesson.title}`,
    detail: `${recipientName} earned ${certificate.id} (${course.title}).`,
    actorName: recipientName,
    actorEmail: recipientEmail,
    severity: 'success',
  });
  return certificate;
}

const STATIC_ALLOWED_HOSTS = new Set<string>([
  'lifevika-d9273.web.app',
  'lifevika-d9273.firebaseapp.com',
]);

function extractCloudRunSuffix(host: string): string | null {
  const match = host.toLowerCase().match(/^ais-(?:dev|pre)-([a-z0-9-]+\.[a-z0-9-]+\.run\.app)(?::\d+)?$/);
  return match ? match[1] : null;
}

function isAllowedApiOrigin(origin: string, req: Request): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const originHost = parsed.host.toLowerCase();
    if (STATIC_ALLOWED_HOSTS.has(originHost)) return true;

    const extraAllowedOrigins = (process.env.ALLOWED_ORIGINS || process.env.ALLOWED_ORIGIN || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const configuredUrls = [
      process.env.APP_URL,
      process.env.RENDER_EXTERNAL_URL,
      process.env.URL,
      process.env.DEPLOY_URL,
      process.env.DEPLOY_PRIME_URL,
      process.env.SITE_URL,
      ...extraAllowedOrigins,
    ];
    const originSuffix = extractCloudRunSuffix(originHost);
    for (const candidateUrl of configuredUrls) {
      const trimmed = candidateUrl?.trim();
      if (!trimmed) continue;
      try {
        const candidateHost = new URL(trimmed).host.toLowerCase();
        if (candidateHost === originHost) return true;
        const candidateSuffix = extractCloudRunSuffix(candidateHost);
        if (originSuffix && candidateSuffix && originSuffix === candidateSuffix) {
          return true;
        }
      } catch {
        // Ignore malformed URL env var
      }
    }

    if (
      (process.env.NETLIFY || process.env.URL || process.env.DEPLOY_PRIME_URL) &&
      parsed.protocol === 'https:' &&
      originHost.endsWith('.netlify.app')
    ) {
      return true;
    }

    if (
      (process.env.RENDER || process.env.RENDER_EXTERNAL_URL) &&
      parsed.protocol === 'https:' &&
      originHost.endsWith('.onrender.com')
    ) {
      return true;
    }

    const expectedHost = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
    const allowedHosts = expectedHost
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);
    if (allowedHosts.includes(originHost)) return true;
    for (const allowedHost of allowedHosts) {
      const expectedSuffix = extractCloudRunSuffix(allowedHost);
      if (originSuffix && expectedSuffix && originSuffix === expectedSuffix) {
        return true;
      }
    }

    if (
      process.env.NODE_ENV !== 'production' &&
      (originHost.startsWith('localhost:') || originHost === 'localhost' || originHost.startsWith('127.0.0.1:'))
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function createLifeVikaApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');

      const origin = req.headers.origin;
      if (origin && isAllowedApiOrigin(origin, req)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      }

      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }

      // Enforce strict allowlisted origin validation when browsers send an Origin header on mutations
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && origin) {
        if (!isAllowedApiOrigin(origin, req)) {
          res.status(403).json({ error: 'Cross-origin mutation rejected.' });
          return;
        }
      }
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    const db = loadDatabase();
    res.json({
      status: 'ok',
      coursesCount: db.courses.filter((c) => c.published).length,
      quizzesCount: db.quizzes.filter((q) => q.published).length,
      emailForwardingConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
    });
  });

  // ---------------- PUBLIC CATALOG & AUTH-GATED CURRICULUM ----------------

  app.get('/api/courses', (req, res) => {
    const db = loadDatabase();
    const authUser = resolveOptionalAuthUser(req);
    const track = cleanString(req.query.track, 40);
    const search = cleanString(req.query.q, 80).toLowerCase();
    let list = db.courses.filter((c) => c.published);
    if (track && VALID_TRACKS.includes(track as ProgramTrack)) {
      list = list.filter((c) => c.track === track);
    }
    if (search) {
      list = list.filter(
        (c) =>
          c.title.toLowerCase().includes(search) ||
          c.description.toLowerCase().includes(search) ||
          c.lessons.some((l) => l.title.toLowerCase().includes(search)),
      );
    }
    res.json({
      courses: list.map((c) => (authUser ? stripCourseForMember(c) : stripCourseForVisitor(c))),
    });
  });

  app.get('/api/courses/:slug', (req, res) => {
    const db = loadDatabase();
    const authUser = resolveOptionalAuthUser(req);
    const slug = decodeSlugSafe(cleanString(req.params.slug, 120)).toLowerCase();
    const course = db.courses.find(
      (c) =>
        c.published !== false &&
        (c.slug.toLowerCase() === slug || c.id.toLowerCase() === slug),
    );
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const quiz = db.quizzes.find((q) => q.id === course.quizId && q.published !== false);
    res.json({
      course: authUser ? stripCourseForMember(course) : stripCourseForVisitor(course),
      quiz: quiz ? stripQuizAnswers(quiz, false) : null,
      requiresAuth: !authUser,
    });
  });

  app.get('/api/quizzes', (req, res) => {
    const db = loadDatabase();
    const track = cleanString(req.query.track, 40);
    let list = db.quizzes.filter((q) => q.published !== false);
    let coursesList = db.courses.filter((c) => c.published !== false);
    if (track && VALID_TRACKS.includes(track as ProgramTrack)) {
      list = list.filter((q) => q.track === track);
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
    res.json({
      quizzes: list.map((q) => stripQuizAnswers(q, false)),
      lessonDirectories,
    });
  });

  app.get('/api/quizzes/:quizId', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const quizId = decodeSlugSafe(cleanString(req.params.quizId, 140));
    const resolved = resolvePublishedQuizById(db, quizId);
    if (!resolved) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }
    const { quiz } = resolved;
    const activeLock = db.quizLocks.find(
      (l) => l.userId === req.authUser!.id && l.quizId === quiz.id && l.status === 'locked',
    );
    if (activeLock) {
      res.json({ quiz: stripQuizAnswers(quiz, false), quizLock: activeLock });
      return;
    }
    const session = buildRandomizedQuizSession(quiz, req.authUser!.id);
    res.json({ quiz: stripQuizAnswers(quiz, true, session) });
  });

  app.get('/api/announcements', (_req, res) => {
    const db = loadDatabase();
    res.json({ announcements: db.announcements });
  });

  // Public non-PII student portfolio lookup by numeric memberNumber
  app.get('/api/portfolio/:memberNumber', (req, res) => {
    const memberNumber = cleanString(req.params.memberNumber, 32).replace(/[^0-9A-Za-z_-]/g, '');
    if (!memberNumber) {
      res.status(404).json({ found: false, error: 'Portfolio not found.' });
      return;
    }
    const db = loadDatabase();
    const member = db.users.find(
      (u) => u.memberNumber.toUpperCase() === memberNumber.toUpperCase() && u.accountStatus === 'active',
    );
    if (!member) {
      res.status(404).json({ found: false, error: 'Portfolio not found.' });
      return;
    }
    const activeCerts = db.certificates
      .filter((c) => c.userId === member.id && c.status === 'active')
      .map((c) => ({
        id: c.id,
        courseTitle: c.courseTitle,
        track: c.track,
        issuedAt: c.issuedAt,
        scope: c.certificateScope || c.scope || 'course',
        lessonId: c.lessonId || null,
        lessonTitle: c.lessonTitle || null,
      }));
    const coursesCompleted = activeCerts.filter((c) => c.scope !== 'lesson').length;
    res.json({
      found: true,
      memberNumber: member.memberNumber,
      name: member.name,
      schoolName: member.schoolName || null,
      trackInterest: member.trackInterest,
      stats: {
        certificatesEarned: activeCerts.length,
        coursesCompleted,
      },
      certificates: activeCerts,
    });
  });

  // Admin Question Item Analysis (pure math over graded attempts)
  app.get('/api/admin/item-analysis', requireAuth, requireStaffPermission('quizzes'), (_req, res) => {
    const db = loadDatabase();
    const totalAttempts = db.quizAttempts.length;
    let attemptsWithBreakdown = 0;
    let totalAnswers = 0;

    interface QAgg {
      questionId: string;
      prompt: string;
      options: string[];
      correctIndex: number;
      answered: number;
      correct: number;
      optionCounts: number[];
    }
    interface QuizAgg {
      quizId: string;
      quizTitle: string;
      scope: 'course' | 'lesson';
      lessonTitle?: string;
      attempts: number;
      scoreSum: number;
      qMap: Map<string, QAgg>;
    }

    const quizMap = new Map<string, QuizAgg>();
    for (const att of db.quizAttempts) {
      if (!Array.isArray(att.breakdown) || att.breakdown.length === 0) continue;
      attemptsWithBreakdown += 1;
      const key = att.quizId;
      let agg = quizMap.get(key);
      if (!agg) {
        const created: QuizAgg = {
          quizId: att.quizId,
          quizTitle: att.quizTitle || att.quizId,
          scope: att.scope === 'lesson' ? 'lesson' : 'course',
          lessonTitle: att.lessonTitle,
          attempts: 0,
          scoreSum: 0,
          qMap: new Map(),
        };
        quizMap.set(key, created);
        agg = created;
      }
      agg.attempts += 1;
      agg.scoreSum += att.scorePercent;

      for (const b of att.breakdown) {
        totalAnswers += 1;
        let qAgg = agg.qMap.get(b.questionId);
        if (!qAgg) {
          const opts = Array.isArray(b.options) ? b.options : [];
          const createdQ: QAgg = {
            questionId: b.questionId,
            prompt: b.prompt,
            options: opts,
            correctIndex: b.correctIndex,
            answered: 0,
            correct: 0,
            optionCounts: new Array(opts.length).fill(0),
          };
          agg.qMap.set(b.questionId, createdQ);
          qAgg = createdQ;
        }
        qAgg.answered += 1;
        if (b.isCorrect) qAgg.correct += 1;
        if (
          typeof b.selectedIndex === 'number' &&
          b.selectedIndex >= 0 &&
          b.selectedIndex < qAgg.optionCounts.length
        ) {
          qAgg.optionCounts[b.selectedIndex] += 1;
        }
      }
    }

    const quizzes = Array.from(quizMap.values()).map((agg) => ({
      quizId: agg.quizId,
      quizTitle: agg.quizTitle,
      scope: agg.scope,
      lessonTitle: agg.lessonTitle,
      attempts: agg.attempts,
      avgScore: agg.attempts > 0 ? Math.round(agg.scoreSum / agg.attempts) : 0,
      questions: Array.from(agg.qMap.values()).map((q) => ({
        questionId: q.questionId,
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        answered: q.answered,
        correct: q.correct,
        percentCorrect: q.answered > 0 ? Math.round((q.correct / q.answered) * 100) : 0,
        optionCounts: q.optionCounts,
      })),
    }));

    const mostMissed = quizzes
      .flatMap((q) =>
        q.questions.map((item) => ({
          quizTitle: q.lessonTitle ? `Lesson: ${q.lessonTitle}` : q.quizTitle,
          prompt: item.prompt,
          percentCorrect: item.percentCorrect,
          answered: item.answered,
        })),
      )
      .filter((item) => item.answered > 0)
      .sort((a, b) => a.percentCorrect - b.percentCorrect || b.answered - a.answered)
      .slice(0, 10);

    res.json({
      totalAttempts,
      attemptsWithBreakdown,
      totalAnswers,
      quizzes,
      mostMissed,
    });
  });

  // Strict privacy-preserving Certificate ID verification: only states Valid or Not Valid, zero personal/course details
  app.get('/api/certificates/verify/:certId', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`cert-verify:${clientIp}`, 25, 60_000)) {
      res.status(429).json({ valid: false, message: 'Too many verification checks. Please wait a minute.' });
      return;
    }
    const db = loadDatabase();
    const certId = normalizeCertificateId(cleanString(req.params.certId, 64));
    const cert =
      certId && isValidCertificateIdFormat(certId)
        ? db.certificates.find((c) => c.id.toUpperCase() === certId)
        : undefined;
    const owner = cert
      ? db.users.find(
          (u) =>
            u.id === cert.userId ||
            (cert.recipientEmail && u.email.toLowerCase() === cert.recipientEmail.toLowerCase()),
        )
      : undefined;
    if (cert && cert.status === 'active' && (!owner || owner.accountStatus === 'active')) {
      res.json({
        valid: true,
        found: true,
        message: 'Verified Active Heurama Certificate',
      });
      return;
    }
    const manualCert =
      certId && isValidCertificateIdFormat(certId)
        ? (db.manualCertificates || []).find((m) => m.id.toUpperCase() === certId)
        : undefined;
    if (manualCert && manualCert.status === 'active') {
      res.json({
        valid: true,
        found: true,
        message: 'Verified Active Heurama Certificate',
      });
      return;
    }
    res.json({
      valid: false,
      found: Boolean(cert || manualCert),
      message: 'Heurama Certificate is Not Valid.',
    });
  });

  app.post('/api/contact', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`contact:${clientIp}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many submissions. Please wait a minute and try again.' });
      return;
    }
    const name = cleanString(req.body?.name, 100);
    const email = cleanString(req.body?.email, 160).toLowerCase();
    const topic = cleanString(req.body?.topic, 120);
    const message = cleanString(req.body?.message, 2000);

    if (name.length < 2 || !isValidEmail(email) || topic.length < 2 || message.length < 10) {
      res.status(400).json({ error: 'Please complete all fields with a valid email, topic, and message (minimum 10 characters).' });
      return;
    }

    const db = loadDatabase();
    const submission: ContactSubmission = {
      id: String(crypto.randomInt(100000, 999999)),
      name,
      email,
      topic,
      message,
      status: 'new',
      emailForwarded: false,
      createdAt: new Date().toISOString(),
    };

    const forwarded = await forwardContactEmail(submission);
    submission.emailForwarded = forwarded;

    db.contactSubmissions.unshift(submission);
    saveDatabase(db);
    broadcastAdminEvent('contact-submission', {
      title: `New message: ${submission.topic}`,
      detail: `${submission.name} submitted a contact inquiry.`,
      actorName: submission.name,
      actorEmail: submission.email,
      severity: 'info',
    });
    res.status(201).json({ success: true, id: submission.id, emailForwarded: forwarded });
  });

  // ---------------- STUDENT AUTHENTICATION ----------------

  app.post('/api/auth/register', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`auth:${clientIp}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
      return;
    }
    const name = cleanString(req.body?.name, 100);
    const email = cleanString(req.body?.email, 160).toLowerCase();
    const districtName = cleanString(req.body?.districtName, 140);
    const schoolName = cleanString(req.body?.schoolName, 140);
    const phoneNumber = cleanString(req.body?.phoneNumber, 30);
    const acceptedTerms = req.body?.acceptedTerms === true;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const trackRaw = cleanString(req.body?.trackInterest, 40) as ProgramTrack;
    const trackInterest: ProgramTrack = VALID_TRACKS.includes(trackRaw) ? trackRaw : 'healthcare';

    if (name.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (districtName.length < 2) {
      res.status(400).json({ error: 'Please enter your school district name.' });
      return;
    }
    if (schoolName.length < 2) {
      res.status(400).json({ error: 'Please enter your school name.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please provide a valid personal email address.' });
      return;
    }
    if (isSchoolOrDistrictEmail(email)) {
      res.status(400).json({
        error: 'Please use a personal email address (not a school, district, or .edu/.k12 email).',
      });
      return;
    }
    if (!isValidPhoneNumber(phoneNumber)) {
      res.status(400).json({ error: 'Please enter a valid phone number (10–15 digits).' });
      return;
    }
    if (!acceptedTerms) {
      res.status(400).json({
        error: 'You must agree to the Terms of Use and Privacy Policy to create an account.',
      });
      return;
    }
    if (!isStrongPassword(password)) {
      res.status(400).json({ error: 'Password must be 8–128 characters and include at least one letter and one number.' });
      return;
    }

    const db = loadDatabase();
    const existing = db.users.find((u) => u.email.toLowerCase() === email);
    const now = new Date().toISOString();

    if (existing) {
      if (existing.accountStatus !== 'deleted') {
        res.status(409).json({
          code: 'ACCOUNT_EXISTS',
          accountStatus: existing.accountStatus,
          error:
            existing.accountStatus === 'suspended'
              ? `An account with this email already exists and is currently suspended. Redirecting you to Sign In in 5 seconds (contact ${SUPPORT_EMAIL} for assistance).`
              : 'An active account with this email already exists. Duplicate member accounts are not allowed — please sign in instead. Redirecting to Sign In in 5 seconds...',
        });
        return;
      }

      // Reactivate deleted account with a brand-new unique numeric Student ID while preserving all prior data
      const { hash, salt } = hashPassword(password);
      const newMemberNumber = generateUniqueNumericMemberId(db.users, db.usedMemberNumbers);
      existing.memberNumber = newMemberNumber;
      existing.name = name;
      existing.districtName = districtName;
      existing.schoolName = schoolName;
      existing.phoneNumber = phoneNumber;
      existing.acceptedTermsAt = now;
      existing.passwordHash = hash;
      existing.salt = salt;
      existing.accountStatus = 'active';
      existing.deletedAt = undefined;
      existing.suspendedReason = undefined;
      existing.trackInterest = trackInterest;
      existing.selectedSections = Array.from(new Set([...(existing.selectedSections || []), trackInterest]));
      existing.updatedAt = now;

      for (const cert of db.certificates) {
        if (cert.userId === existing.id) {
          cert.memberNumber = newMemberNumber;
          cert.recipientName = existing.name;
        }
      }
      for (const lock of db.quizLocks) {
        if (lock.userId === existing.id) {
          if (lock.memberNumber && lock.memberNumber !== newMemberNumber) {
            lock.previousMemberNumbers = Array.from(
              new Set([...(lock.previousMemberNumbers || []), lock.memberNumber]),
            );
          }
          lock.memberNumber = newMemberNumber;
          lock.studentName = existing.name;
          lock.accountStatusNote = 'Account reactivated with new Student ID (record retained on file)';
          lock.permanentlyRetained = true;
          if (existing.schoolName) {
            lock.schoolName = existing.schoolName;
          }
        }
      }
      for (const sub of db.codingSubmissions) {
        if (sub.userId === existing.id) {
          sub.memberNumber = existing.memberNumber;
          sub.studentName = existing.name;
          if (existing.schoolName) {
            sub.schoolName = existing.schoolName;
          }
        }
      }

      saveDatabase(db);
      const token = signSessionToken({ sub: existing.id, email: existing.email, role: existing.role });
      res.status(201).json({ token, user: sanitizeUser(existing), reactivated: true });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const memberNumber = generateUniqueNumericMemberId(db.users, db.usedMemberNumbers);
    const newUser: UserRecord = {
      id: `u-${crypto.randomUUID()}`,
      memberNumber,
      name,
      email,
      districtName,
      schoolName,
      phoneNumber,
      acceptedTermsAt: now,
      passwordHash: hash,
      salt,
      hasCustomPassword: true,
      role: 'student',
      accountStatus: 'active',
      trackInterest,
      selectedSections: [trackInterest],
      dismissedAnnouncementIds: [],
      bio: '',
      createdAt: now,
      updatedAt: now,
    };

    db.users.push(newUser);
    saveDatabase(db);
    broadcastAdminEvent('member-registered', {
      title: `New member registered`,
      detail: `${newUser.name} joined (${newUser.trackInterest.replace('-', ' ')}).`,
      actorName: newUser.name,
      actorEmail: newUser.email,
      severity: 'info',
    });

    const token = signSessionToken({ sub: newUser.id, email: newUser.email, role: newUser.role });
    res.status(201).json({ token, user: sanitizeUser(newUser), reactivated: false });
  });

  app.post('/api/auth/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`auth:${clientIp}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
      return;
    }
    const identifier = cleanString(req.body?.identifier || req.body?.email, 160);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (identifier.length < 3 || !password) {
      res.status(400).json({ error: 'Email or Student ID and password are required.' });
      return;
    }

    const db = loadDatabase();
    const lowerIdentifier = identifier.toLowerCase();
    const upperIdentifier = identifier.toUpperCase();
    const user = db.users.find(
      (u) => u.email.toLowerCase() === lowerIdentifier || u.memberNumber.toUpperCase() === upperIdentifier,
    );
    if (!user || !verifyPassword(password, user.passwordHash, user.salt)) {
      res.status(401).json({ error: 'Invalid Email / Student ID or password.' });
      return;
    }

    if (user.accountStatus === 'deleted') {
      const now = new Date().toISOString();
      const newMemberNumber = generateUniqueNumericMemberId(db.users, db.usedMemberNumbers);
      user.memberNumber = newMemberNumber;
      user.accountStatus = 'active';
      user.deletedAt = undefined;
      user.suspendedReason = undefined;
      user.updatedAt = now;

      for (const cert of db.certificates) {
        if (cert.userId === user.id) {
          cert.memberNumber = newMemberNumber;
        }
      }
      for (const lock of db.quizLocks) {
        if (lock.userId === user.id) {
          if (lock.memberNumber && lock.memberNumber !== newMemberNumber) {
            lock.previousMemberNumbers = Array.from(
              new Set([...(lock.previousMemberNumbers || []), lock.memberNumber]),
            );
          }
          lock.memberNumber = newMemberNumber;
          lock.accountStatusNote = 'Account reactivated on Sign In with new Student ID (record retained on file)';
          lock.permanentlyRetained = true;
        }
      }
      for (const sub of db.codingSubmissions) {
        if (sub.userId === user.id) {
          sub.memberNumber = newMemberNumber;
        }
      }

      saveDatabase(db);
      const token = signSessionToken({ sub: user.id, email: user.email, role: user.role });
      res.json({ token, user: sanitizeUser(user), reactivated: true });
      return;
    }

    if (user.accountStatus === 'suspended') {
      res.status(403).json({
        error: `This account has been suspended. Please contact ${SUPPORT_EMAIL}.`,
      });
      return;
    }

    const token = signSessionToken({ sub: user.id, email: user.email, role: user.role });
    res.json({ token, user: sanitizeUser(user), reactivated: false });
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`auth-reset:${clientIp}`, 10, 10 * 60_000)) {
      res.status(429).json({ error: 'Too many password reset requests. Please wait a few minutes.' });
      return;
    }

    const identifier = cleanString(req.body?.identifier || req.body?.email, 160);
    if (identifier.length < 3) {
      res.status(400).json({ error: 'Please enter your Email Address or Heurama Student ID.' });
      return;
    }

    const db = loadDatabase();
    const nowMs = Date.now();
    // Prune expired reset records
    db.passwordResets = db.passwordResets.filter((r) => new Date(r.expiresAt).getTime() > nowMs);

    const lowerIdentifier = identifier.toLowerCase();
    const upperIdentifier = identifier.toUpperCase();
    const matchedUser = db.users.find(
      (u) =>
        u.accountStatus !== 'suspended' &&
        (u.email.toLowerCase() === lowerIdentifier || u.memberNumber.toUpperCase() === upperIdentifier),
    );

    const emailConfigured = Boolean(process.env.RESEND_API_KEY?.trim());
    if (matchedUser) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const nowIso = new Date(nowMs).toISOString();
      const expiresAtIso = new Date(nowMs + 20 * 60_000).toISOString();

      // Invalidate any prior tokens for this user
      db.passwordResets = db.passwordResets.filter((r) => r.userId !== matchedUser.id);
      db.passwordResets.push({
        id: `pwr-${crypto.randomUUID()}`,
        userId: matchedUser.id,
        tokenHash: hashResetToken(rawToken),
        expiresAt: expiresAtIso,
        createdAt: nowIso,
      });
      saveDatabase(db);

      const resetUrl = `${buildSafeAppOrigin(req)}/dashboard?mode=reset&token=${rawToken}`;
      await sendPasswordResetEmail(matchedUser, resetUrl, rawToken, expiresAtIso);
      recordAudit(
        matchedUser.id,
        matchedUser.email,
        'REQUEST_PASSWORD_RESET',
        'user',
        matchedUser.id,
        emailConfigured ? 'Dispatched password reset link by email' : 'Generated password reset token (email forwarding unconfigured)',
      );
    } else {
      saveDatabase(db);
    }

    res.json({
      requested: true,
      emailConfigured,
      message: emailConfigured
        ? 'If an active account matches that Email Address or Student ID, we sent password reset instructions to the email on file.'
        : 'Password reset verification was logged. Email delivery is not configured on this server — use "Verify with Google & Reset Password" below, or request a single-use reset link from an Admin.',
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`auth-reset-confirm:${clientIp}`, 15, 10 * 60_000)) {
      res.status(429).json({ error: 'Too many password reset attempts. Please wait a few minutes.' });
      return;
    }

    const rawToken = cleanString(req.body?.token, 128);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!/^[a-f0-9]{48}$/i.test(rawToken)) {
      res.status(400).json({ error: 'Invalid or malformed password reset token.' });
      return;
    }
    if (!isStrongPassword(newPassword)) {
      res.status(400).json({
        error: 'New password must be 8–128 characters, include at least one letter and one number, and avoid common passwords.',
      });
      return;
    }

    const db = loadDatabase();
    const nowMs = Date.now();
    db.passwordResets = db.passwordResets.filter((r) => new Date(r.expiresAt).getTime() > nowMs);

    const normalizedToken = rawToken.toLowerCase();
    const match = db.passwordResets.find((r) => verifyResetTokenHash(normalizedToken, r.tokenHash));
    if (!match) {
      saveDatabase(db);
      res.status(400).json({ error: 'This password reset link or token is invalid or has expired.' });
      return;
    }

    const user = db.users.find((u) => u.id === match.userId);
    if (!user) {
      db.passwordResets = db.passwordResets.filter((r) => r.userId !== match.userId);
      saveDatabase(db);
      res.status(404).json({ error: 'Member account no longer exists.' });
      return;
    }

    if (user.accountStatus === 'suspended') {
      res.status(403).json({
        error: `This account is currently suspended. Contact ${SUPPORT_EMAIL} for assistance.`,
      });
      return;
    }

    const reactivated = reactivateMemberForPasswordReset(
      db,
      user,
      'Account reactivated during password reset with new Student ID (record retained on file)',
    );
    const { hash, salt } = hashPassword(newPassword);
    user.passwordHash = hash;
    user.salt = salt;
    user.hasCustomPassword = true;
    user.updatedAt = new Date().toISOString();
    db.passwordResets = db.passwordResets.filter((r) => r.userId !== user.id);
    saveDatabase(db);

    recordAudit(user.id, user.email, 'RESET_PASSWORD_TOKEN', 'user', user.id, 'Completed password reset using single-use token');
    const token = signSessionToken({ sub: user.id, email: user.email, role: user.role });
    res.json({ token, user: sanitizeUser(user), reactivated });
  });

  app.post('/api/auth/reset-password-google', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`auth-reset-google:${clientIp}`, 15, 10 * 60_000)) {
      res.status(429).json({ error: 'Too many password reset attempts. Please wait a few minutes.' });
      return;
    }

    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!isStrongPassword(newPassword)) {
      res.status(400).json({
        error: 'New password must be 8–128 characters, include at least one letter and one number, and avoid common passwords.',
      });
      return;
    }

    let verified;
    try {
      verified = await verifyFirebaseIdToken(idToken);
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Unable to verify Google Sign-In credential.',
      });
      return;
    }

    const db = loadDatabase();
    const user = db.users.find(
      (u) => u.firebaseUid === verified.uid || u.email.toLowerCase() === verified.email,
    );
    if (!user) {
      res.status(404).json({
        error: `No existing member account found for ${verified.email}. Use "Continue with Google" to sign in or create your free account.`,
      });
      return;
    }

    if (user.accountStatus === 'suspended') {
      res.status(403).json({
        error: `This account is currently suspended. Contact ${SUPPORT_EMAIL} for assistance.`,
      });
      return;
    }

    const reactivated = reactivateMemberForPasswordReset(
      db,
      user,
      'Account reactivated via Google-verified password reset with new Student ID (record retained on file)',
    );
    const { hash, salt } = hashPassword(newPassword);
    user.firebaseUid = verified.uid;
    user.passwordHash = hash;
    user.salt = salt;
    user.hasCustomPassword = true;
    user.updatedAt = new Date().toISOString();
    db.passwordResets = db.passwordResets.filter((r) => r.userId !== user.id);
    saveDatabase(db);

    recordAudit(user.id, user.email, 'RESET_PASSWORD_GOOGLE', 'user', user.id, 'Reset password using verified Google identity');
    const token = signSessionToken({ sub: user.id, email: user.email, role: user.role });
    res.json({ token, user: sanitizeUser(user), reactivated });
  });

  app.post('/api/auth/firebase', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`auth-fb:${clientIp}`, 30, 60_000)) {
      res.status(429).json({ error: 'Too many authentication attempts. Please wait a minute.' });
      return;
    }

    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken : '';
    const schoolName = cleanString(req.body?.schoolName, 140);
    const districtName = cleanString(req.body?.districtName, 140);
    const phoneNumber = cleanString(req.body?.phoneNumber, 30);
    const acceptedTerms = req.body?.acceptedTerms === true;
    const trackRaw = cleanString(req.body?.trackInterest, 40) as ProgramTrack;
    const trackInterest: ProgramTrack = VALID_TRACKS.includes(trackRaw) ? trackRaw : 'healthcare';

    let verified;
    try {
      verified = await verifyFirebaseIdToken(idToken);
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Unable to verify Google Sign-In credential.',
      });
      return;
    }

    const db = loadDatabase();
    const now = new Date().toISOString();

    // Check whether verified email matches an active Staff/Admin credential (never user-supplied role!)
    const staffMatch = db.staffAccounts.find((s) => s.email.toLowerCase() === verified.email);
    if (staffMatch) {
      if (staffMatch.status === 'suspended') {
        res.status(403).json({ error: `This staff account is suspended. Contact ${SUPPORT_EMAIL}.` });
        return;
      }
      const perms = staffMatch.role === 'admin' ? [...ALL_STAFF_PERMISSIONS] : staffMatch.permissions;
      const token = signSessionToken({ sub: staffMatch.id, email: staffMatch.email, role: staffMatch.role }, 1000 * 60 * 60 * 2);
      res.json({
        token,
        firebaseUid: verified.uid,
        reactivated: false,
        user: {
          id: staffMatch.id,
          firebaseUid: verified.uid,
          memberNumber: '0000002',
          name: staffMatch.name,
          email: staffMatch.email,
          username: staffMatch.username,
          role: staffMatch.role,
          permissions: perms,
          accountStatus: staffMatch.status,
          trackInterest: 'computer-science',
          selectedSections: ['healthcare', 'business', 'computer-science'],
          dismissedAnnouncementIds: [],
          bio: `LifeVika ${staffMatch.role === 'admin' ? 'Administrator' : 'Staff'}`,
          createdAt: staffMatch.createdAt,
          updatedAt: staffMatch.updatedAt,
        },
      });
      return;
    }

    if (verified.email === SUPPORT_EMAIL.toLowerCase() && req.body?.portal === 'admin') {
      const token = signSessionToken({ sub: 'env-admin', email: verified.email, role: 'admin' }, 1000 * 60 * 60 * 2);
      res.json({
        token,
        firebaseUid: verified.uid,
        reactivated: false,
        user: {
          id: 'env-admin',
          firebaseUid: verified.uid,
          memberNumber: '0000001',
          name: verified.name || 'LifeVika Primary Administrator',
          email: verified.email,
          role: 'admin',
          permissions: [...ALL_STAFF_PERMISSIONS],
          accountStatus: 'active',
          trackInterest: 'computer-science',
          selectedSections: ['healthcare', 'business', 'computer-science'],
          dismissedAnnouncementIds: [],
          bio: 'LifeVika Primary Administrator',
          createdAt: now,
          updatedAt: now,
        },
      });
      return;
    }

    const isAdminPortal = req.body?.portal === 'admin';
    let user = db.users.find(
      (u) => u.firebaseUid === verified.uid || u.email.toLowerCase() === verified.email,
    );
    let reactivated = false;

    if (isAdminPortal) {
      if (!user) {
        res.status(403).json({
          error:
            'This Google account currently has no Admin or Staff access. Create a member account first, then ask an Administrator to add you on the Staff / Admin Console.',
        });
        return;
      }
      if (user.accountStatus === 'suspended') {
        res.status(403).json({
          error: `This account has been suspended. Please contact ${SUPPORT_EMAIL}.`,
        });
        return;
      }
      if (user.accountStatus === 'deleted') {
        res.status(403).json({
          error: 'This account was deactivated. Reactivate your member account on the Student Sign-In page first.',
        });
        return;
      }
      if (user.role !== 'admin' && user.role !== 'staff') {
        res.status(403).json({
          error:
            'This account currently has Member access only. An Administrator must grant Admin or Staff access in the Staff / Admin Console first.',
        });
        return;
      }
      user.firebaseUid = verified.uid;
      user.updatedAt = now;
      saveDatabase(db);
      const token = signSessionToken(
        { sub: user.id, email: user.email, role: user.role },
        1000 * 60 * 60 * 2,
      );
      res.json({
        token,
        firebaseUid: verified.uid,
        reactivated: false,
        user: sanitizeUser(user),
      });
      return;
    }

    if (user) {
      if (user.accountStatus === 'suspended') {
        res.status(403).json({
          error: `This account has been suspended. Please contact ${SUPPORT_EMAIL}.`,
        });
        return;
      }
      if (user.accountStatus === 'deleted') {
        const newMemberNumber = generateUniqueNumericMemberId(db.users, db.usedMemberNumbers);
        user.memberNumber = newMemberNumber;
        user.accountStatus = 'active';
        user.deletedAt = undefined;
        user.suspendedReason = undefined;
        reactivated = true;

        for (const cert of db.certificates) {
          if (cert.userId === user.id) {
            cert.memberNumber = newMemberNumber;
          }
        }
        for (const lock of db.quizLocks) {
          if (lock.userId === user.id) {
            if (lock.memberNumber && lock.memberNumber !== newMemberNumber) {
              lock.previousMemberNumbers = Array.from(
                new Set([...(lock.previousMemberNumbers || []), lock.memberNumber]),
              );
            }
            lock.memberNumber = newMemberNumber;
            lock.accountStatusNote = 'Account reactivated via Google Sign-In with new Student ID (record retained on file)';
            lock.permanentlyRetained = true;
          }
        }
        for (const sub of db.codingSubmissions) {
          if (sub.userId === user.id) {
            sub.memberNumber = newMemberNumber;
          }
        }
      }

      user.firebaseUid = verified.uid;
      if (verified.name && (!user.name || user.name === 'Student')) {
        user.name = verified.name;
      }
      user.updatedAt = now;
      saveDatabase(db);
    } else {
      const randomSecret = crypto.randomBytes(32).toString('hex');
      const { hash, salt } = hashPassword(randomSecret);
      const memberNumber = generateUniqueNumericMemberId(db.users, db.usedMemberNumbers);
      const displayName = cleanString(verified.name || verified.email.split('@')[0], 100) || 'LifeVika Student';
      user = {
        id: `u-${crypto.randomUUID()}`,
        firebaseUid: verified.uid,
        memberNumber,
        name: displayName.length >= 2 ? displayName : `${displayName} Member`,
        email: verified.email,
        schoolName: schoolName || undefined,
        districtName: districtName || undefined,
        phoneNumber: phoneNumber && isValidPhoneNumber(phoneNumber) ? phoneNumber : undefined,
        acceptedTermsAt: acceptedTerms ? now : undefined,
        passwordHash: hash,
        salt,
        hasCustomPassword: false,
        role: 'student',
        permissions: [],
        accountStatus: 'active',
        trackInterest,
        selectedSections: [trackInterest],
        dismissedAnnouncementIds: [],
        bio: '',
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(user);
      saveDatabase(db);
      broadcastAdminEvent('member-registered', {
        title: `New Google member registered`,
        detail: `${user.name} signed up with Google.`,
        actorName: user.name,
        actorEmail: user.email,
        severity: 'info',
      });
    }

    const token = signSessionToken({ sub: user.id, email: user.email, role: user.role });
    res.json({
      token,
      firebaseUid: verified.uid,
      reactivated,
      user: sanitizeUser(user),
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const authUser = req.authUser!;
    if (authUser.id === 'env-admin' || authUser.id === 'claimed-admin') {
      res.json({
        user: {
          id: authUser.id,
          memberNumber: '0000001',
          name: authUser.name,
          email: authUser.email,
          role: 'admin',
          permissions: [...ALL_STAFF_PERMISSIONS],
          accountStatus: 'active',
          trackInterest: 'computer-science',
          selectedSections: ['healthcare', 'business', 'computer-science'],
          dismissedAnnouncementIds: [],
          bio: 'LifeVika Primary Administrator',
          createdAt: db.adminCredential?.claimedAt || new Date().toISOString(),
          updatedAt: db.adminCredential?.claimedAt || new Date().toISOString(),
        },
      });
      return;
    }
    if (authUser.id.startsWith('staff-')) {
      const staff = db.staffAccounts.find((s) => s.id === authUser.id);
      if (!staff) {
        res.status(404).json({ error: 'Staff account not found.' });
        return;
      }
      res.json({
        user: {
          id: staff.id,
          memberNumber: '0000002',
          name: staff.name,
          email: staff.email,
          username: staff.username,
          role: staff.role,
          permissions: staff.role === 'admin' ? [...ALL_STAFF_PERMISSIONS] : staff.permissions,
          accountStatus: staff.status,
          trackInterest: 'computer-science',
          selectedSections: ['healthcare', 'business', 'computer-science'],
          dismissedAnnouncementIds: [],
          bio: `LifeVika ${staff.role === 'admin' ? 'Administrator' : 'Staff Member'}`,
          createdAt: staff.createdAt,
          updatedAt: staff.updatedAt,
        },
      });
      return;
    }

    const user = db.users.find((u) => u.id === authUser.id);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user: sanitizeUser(user) });
  });

  app.patch('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (authUser.id === 'env-admin' || authUser.id === 'claimed-admin' || authUser.id.startsWith('staff-')) {
      res.status(400).json({ error: 'Staff accounts cannot edit student profile fields here.' });
      return;
    }
    const db = loadDatabase();
    const user = db.users.find((u) => u.id === authUser.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const name = cleanString(req.body?.name, 100);
    const bio = cleanString(req.body?.bio, 400);
    const districtName = cleanString(req.body?.districtName, 140);
    const schoolName = cleanString(req.body?.schoolName, 140);
    const phoneNumber = cleanString(req.body?.phoneNumber, 30);
    const acceptedTerms = req.body?.acceptedTerms === true;
    const trackRaw = cleanString(req.body?.trackInterest, 40) as ProgramTrack;
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (typeof req.body?.phoneNumber === 'string' && phoneNumber && !isValidPhoneNumber(phoneNumber)) {
      res.status(400).json({ error: 'Please enter a valid phone number (10–15 digits).' });
      return;
    }

    if (name && name.length >= 2) user.name = name;
    if (typeof req.body?.bio === 'string') user.bio = bio;
    if (typeof req.body?.districtName === 'string') user.districtName = districtName || undefined;
    if (typeof req.body?.schoolName === 'string') user.schoolName = schoolName || undefined;
    if (typeof req.body?.phoneNumber === 'string') user.phoneNumber = phoneNumber || undefined;
    if (acceptedTerms && !user.acceptedTermsAt) user.acceptedTermsAt = new Date().toISOString();
    if (VALID_TRACKS.includes(trackRaw)) user.trackInterest = trackRaw;

    if (newPassword) {
      if (!isStrongPassword(newPassword)) {
        res.status(400).json({ error: 'New password must be 8–128 characters and include at least one letter and one number.' });
        return;
      }
      if (user.hasCustomPassword !== false) {
        const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
        if (!verifyPassword(currentPassword, user.passwordHash, user.salt)) {
          res.status(401).json({ error: 'Current password is incorrect.' });
          return;
        }
      }
      const updated = hashPassword(newPassword);
      user.passwordHash = updated.hash;
      user.salt = updated.salt;
      user.hasCustomPassword = true;
      db.passwordResets = db.passwordResets.filter((r) => r.userId !== user.id);
    }

    user.updatedAt = new Date().toISOString();
    saveDatabase(db);
    res.json({ user: sanitizeUser(user) });
  });

  app.get('/api/auth/export', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const db = loadDatabase();
    const user = db.users.find((u) => u.id === authUser.id);
    if (!user) {
      res.status(404).json({ error: 'Student account not found.' });
      return;
    }
    const enrollments = db.enrollments.filter((e) => e.userId === user.id);
    const quizAttempts = db.quizAttempts
      .filter((a) => a.userId === user.id)
      .map((a) => enrichQuizAttempt(db, a));
    const quizLocks = db.quizLocks.filter((l) => l.userId === user.id);
    const certificates = db.certificates.filter((c) => c.userId === user.id);
    const flashcardReviews = (db.flashcardReviews || []).filter((r) => r.userId === user.id);

    res.json({
      exportedAt: new Date().toISOString(),
      account: sanitizeUser(user),
      enrollments,
      quizAttempts,
      quizLocks,
      certificates,
      flashcardReviews,
    });
  });

  app.delete('/api/auth/account', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (authUser.id === 'env-admin' || authUser.id === 'claimed-admin' || authUser.id.startsWith('staff-')) {
      res.status(400).json({ error: 'Staff accounts cannot be self-deleted via student endpoint.' });
      return;
    }
    const confirmationText = cleanString(req.body?.confirmationText, 40).toUpperCase();
    if (confirmationText !== 'DELETE') {
      res.status(400).json({ error: 'Please type DELETE to confirm account deactivation.' });
      return;
    }
    const db = loadDatabase();
    const user = db.users.find((u) => u.id === authUser.id);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    // Soft-delete while keeping enrollments, quiz attempts, cheating records, and certificates intact
    user.accountStatus = 'deleted';
    user.deletedAt = new Date().toISOString();
    user.updatedAt = new Date().toISOString();
    if (!db.usedMemberNumbers.includes(user.memberNumber)) {
      db.usedMemberNumbers.push(user.memberNumber);
    }
    for (const lock of db.quizLocks) {
      if (lock.userId === user.id) {
        lock.accountStatusNote = 'Student deleted account (cheating record permanently retained on file)';
        lock.permanentlyRetained = true;
      }
    }
    saveDatabase(db);
    res.json({ deleted: true });
  });

  // ---------------- STUDENT LEARNING & PROGRESS ----------------

  app.get('/api/student/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const userId = req.authUser!.id;
    const lowerEmail = req.authUser!.email.toLowerCase();
    const enrollments = db.enrollments.filter((e) => e.userId === userId);
    let issuedAny = false;
    for (const enr of enrollments) {
      if (tryAutoIssueCertificate(db, userId, enr.courseId, req.authUser)) {
        issuedAny = true;
      }
    }
    if (issuedAny) {
      saveDatabase(db);
    }
    const codingSubmissions = db.codingSubmissions.filter((s) => s.userId === userId);
    const quizAttempts = db.quizAttempts
      .filter((a) => a.userId === userId)
      .map((a) => enrichQuizAttempt(db, a));
    const quizLocks = db.quizLocks.filter((l) => l.userId === userId);
    const seenCertIds = new Set<string>();
    const certificates = db.certificates.filter((c) => {
      const matches =
        c.userId === userId || (c.recipientEmail && c.recipientEmail.toLowerCase() === lowerEmail);
      if (!matches || seenCertIds.has(c.id)) return false;
      seenCertIds.add(c.id);
      return true;
    });
    const flashcardReviews = (db.flashcardReviews || []).filter((r) => r.userId === userId);
    res.json({ enrollments, codingSubmissions, quizAttempts, quizLocks, certificates, flashcardReviews });
  });

  app.post('/api/student/sync', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const authUser = req.authUser!;
    const userId = authUser.id;
    const lowerEmail = authUser.email.toLowerCase();
    let modified = false;

    let firebaseVerified = false;
    const firebaseIdToken = typeof req.body?.firebaseIdToken === 'string' ? req.body.firebaseIdToken : '';
    if (firebaseIdToken) {
      try {
        const verified = await verifyFirebaseIdToken(firebaseIdToken);
        if (verified.email.toLowerCase() === lowerEmail) {
          firebaseVerified = true;
        }
      } catch {
        // Proceed with server-side validation checks only
      }
    }

    const incomingEnrollments = Array.isArray(req.body?.enrollments) ? req.body.enrollments.slice(0, 20) : [];
    for (const rawEnr of incomingEnrollments) {
      if (!rawEnr || typeof rawEnr !== 'object') continue;
      const courseId = cleanString((rawEnr as Record<string, unknown>).courseId, 100);
      const course = db.courses.find((c) => c.id === courseId && c.published);
      if (!course) continue;

      const validLessonIds = new Set(course.lessons.map((l) => l.id));
      const validCodingIds = new Set(
        course.lessons.map((l) => l.codingExercise?.id).filter((id): id is string => Boolean(id)),
      );
      const lessonsCompleted = Array.isArray((rawEnr as Record<string, unknown>).completedLessonIds)
        ? ((rawEnr as Record<string, unknown>).completedLessonIds as unknown[]).filter(
            (id): id is string => typeof id === 'string' && validLessonIds.has(id),
          )
        : [];
      const quizzesCompleted = Array.isArray((rawEnr as Record<string, unknown>).completedLessonQuizIds)
        ? ((rawEnr as Record<string, unknown>).completedLessonQuizIds as unknown[]).filter(
            (id): id is string => typeof id === 'string' && validLessonIds.has(id),
          )
        : [];
      const codingCompleted = Array.isArray((rawEnr as Record<string, unknown>).completedCodingIds)
        ? ((rawEnr as Record<string, unknown>).completedCodingIds as unknown[]).filter(
            (id): id is string => typeof id === 'string' && validCodingIds.has(id),
          )
        : [];

      let existing = db.enrollments.find((e) => e.userId === userId && e.courseId === courseId);
      const now = new Date().toISOString();
      if (!existing) {
        existing = {
          id: `enr-${crypto.randomInt(100000, 999999)}`,
          userId,
          courseId,
          enrolledAt:
            cleanString((rawEnr as Record<string, unknown>).enrolledAt, 60) || now,
          completedLessonIds: Array.from(new Set(lessonsCompleted)),
          completedLessonQuizIds: Array.from(new Set(quizzesCompleted)),
          completedCodingIds: firebaseVerified ? Array.from(new Set(codingCompleted)) : [],
          lastAccessedAt: now,
        };
        db.enrollments.push(existing);
        modified = true;
      } else {
        const mergedLessons = Array.from(new Set([...existing.completedLessonIds, ...lessonsCompleted]));
        const mergedQuizzes = Array.from(
          new Set([...(existing.completedLessonQuizIds || []), ...quizzesCompleted]),
        );
        const mergedCoding = firebaseVerified
          ? Array.from(new Set([...(existing.completedCodingIds || []), ...codingCompleted]))
          : existing.completedCodingIds || [];
        if (
          mergedLessons.length !== existing.completedLessonIds.length ||
          mergedQuizzes.length !== (existing.completedLessonQuizIds || []).length ||
          mergedCoding.length !== (existing.completedCodingIds || []).length
        ) {
          existing.completedLessonIds = mergedLessons;
          existing.completedLessonQuizIds = mergedQuizzes;
          existing.completedCodingIds = mergedCoding;
          existing.lastAccessedAt = now;
          modified = true;
        }
      }
    }

    const incomingAttempts = Array.isArray(req.body?.quizAttempts) ? req.body.quizAttempts.slice(0, 200) : [];
    for (const rawAtt of incomingAttempts) {
      if (!rawAtt || typeof rawAtt !== 'object') continue;
      const rec = rawAtt as Record<string, unknown>;
      const id = cleanString(rec.id, 100);
      const quizId = cleanString(rec.quizId, 100);
      const courseId = cleanString(rec.courseId, 100);
      if (!id || !quizId || !courseId) continue;
      if (db.quizAttempts.some((a) => a.id === id)) continue;
      if (!db.courses.some((c) => c.id === courseId)) continue;

      const scorePercent = Math.max(0, Math.min(100, Math.round(Number(rec.scorePercent || 0))));
      const totalCount = Math.max(0, Math.min(100, Math.round(Number(rec.totalCount || 0))));
      const correctCount = Math.max(0, Math.min(totalCount || 100, Math.round(Number(rec.correctCount || 0))));
      const invalidated = Boolean(rec.invalidated);
      const breakdown = sanitizeBreakdown(rec.breakdown);
      db.quizAttempts.unshift({
        id,
        userId,
        quizId,
        quizTitle: cleanString(rec.quizTitle, 200) || undefined,
        courseId,
        scope: rec.scope === 'lesson' ? 'lesson' : 'course',
        lessonId: cleanString(rec.lessonId, 100) || undefined,
        lessonTitle: cleanString(rec.lessonTitle, 200) || undefined,
        scorePercent,
        correctCount,
        totalCount,
        passed: !invalidated && Boolean(rec.passed),
        invalidated,
        invalidationReason: cleanString(rec.invalidationReason, 300) || undefined,
        answers: [],
        breakdown: breakdown.length > 0 ? breakdown : undefined,
        submittedAt: cleanString(rec.submittedAt, 60) || new Date().toISOString(),
      });
      modified = true;
    }

    const incomingLocks = Array.isArray(req.body?.quizLocks) ? req.body.quizLocks.slice(0, 100) : [];
    for (const rawLock of incomingLocks) {
      if (!rawLock || typeof rawLock !== 'object') continue;
      const rec = rawLock as Record<string, unknown>;
      const id = cleanString(rec.id, 100);
      const quizId = cleanString(rec.quizId, 100);
      const courseId = cleanString(rec.courseId, 100);
      if (!id || !quizId || !courseId) continue;
      const existingLock = db.quizLocks.find((l) => l.id === id);
      const lockCount = Math.max(1, Math.min(1000, Math.round(Number(rec.lockCount || 1))));
      if (!existingLock && rec.status === 'locked') {
        db.quizLocks.unshift({
          id,
          userId,
          memberNumber: authUser.memberNumber,
          studentName: authUser.name,
          studentEmail: authUser.email,
          schoolName: authUser.schoolName,
          quizId,
          quizTitle: cleanString(rec.quizTitle, 200) || 'LifeVika Assessment',
          courseId,
          scope: rec.scope === 'lesson' ? 'lesson' : 'course',
          lessonId: cleanString(rec.lessonId, 100) || undefined,
          lessonTitle: cleanString(rec.lessonTitle, 200) || undefined,
          reason: cleanString(rec.reason, 400) || 'Academic integrity violation recorded.',
          lockCount,
          status: 'locked',
          lockedAt: cleanString(rec.lockedAt, 60) || new Date().toISOString(),
          adminNotifiedByEmail: true,
          schoolTeamNotified: true,
          permanentlyRetained: true,
        });
        modified = true;
      } else if (existingLock && rec.status === 'locked' && existingLock.status === 'unlocked' && lockCount > existingLock.lockCount) {
        existingLock.status = 'locked';
        existingLock.lockCount = lockCount;
        existingLock.reason = cleanString(rec.reason, 400) || existingLock.reason;
        existingLock.lockedAt = cleanString(rec.lockedAt, 60) || existingLock.lockedAt;
        modified = true;
      }
    }

    const incomingCerts = Array.isArray(req.body?.certificates) ? req.body.certificates.slice(0, 30) : [];
    for (const rawCert of incomingCerts) {
      if (!rawCert || typeof rawCert !== 'object') continue;
      const rec = rawCert as Record<string, unknown>;
      const certId = cleanString(rec.id, 64).replace(/^#+/, '').toUpperCase();
      const courseId = cleanString(rec.courseId, 100);
      const course = db.courses.find((c) => c.id === courseId && c.published);
      if (!certId || !isValidCertificateIdFormat(certId) || !course) continue;

      const existing = db.certificates.find((c) => c.id.toUpperCase() === certId);
      if (existing) {
        // Never let client sync override an admin revocation or claim someone else's cert
        continue;
      }

      const activeCourseLock = db.quizLocks.some(
        (l) =>
          l.userId === userId &&
          l.status === 'locked' &&
          (l.courseId === course.id || l.quizId === course.quizId),
      );
      if (activeCourseLock) continue;

      const enrollment = db.enrollments.find((e) => e.userId === userId && e.courseId === course.id);
      const requiredLessonIds = course.lessons.map((l) => l.id);
      const hasCompletion =
        Boolean(enrollment) &&
        requiredLessonIds.every((id) => enrollment!.completedLessonIds.includes(id)) &&
        requiredLessonIds.every((id) => (enrollment!.completedLessonQuizIds || []).includes(id)) &&
        db.quizAttempts.some((a) => a.userId === userId && a.quizId === course.quizId && a.passed && !a.invalidated);

      if (!firebaseVerified && !hasCompletion) continue;

      const status = rec.status === 'revoked' ? 'revoked' : 'active';
      db.certificates.unshift({
        id: certId,
        userId,
        memberNumber: authUser.memberNumber,
        recipientName: authUser.name,
        recipientEmail: authUser.email,
        courseId: course.id,
        courseTitle: course.title,
        track: course.track,
        quizScorePercent: Math.max(0, Math.min(100, Math.round(Number(rec.quizScorePercent || 100)))),
        issuedAt: cleanString(rec.issuedAt, 60) || new Date().toISOString(),
        status,
        revokedReason: status === 'revoked' ? cleanString(rec.revokedReason, 300) || undefined : undefined,
      });
      modified = true;
    }

    const incomingReviews = Array.isArray(req.body?.flashcardReviews) ? req.body.flashcardReviews.slice(0, 200) : [];
    for (const rawRev of incomingReviews) {
      if (!rawRev || typeof rawRev !== 'object') continue;
      const rec = rawRev as Record<string, unknown>;
      const cardId = cleanString(rec.cardId || rec.id, 100);
      const courseId = cleanString(rec.courseId, 100);
      if (!cardId || !/^[a-zA-Z0-9_-]+$/.test(cardId) || !courseId || !/^[a-zA-Z0-9_-]+$/.test(courseId)) continue;
      if (!db.courses.some((c) => c.id === courseId)) continue;
      const quality =
        rec.lastQuality === 'again' || rec.lastQuality === 'hard' || rec.lastQuality === 'good' || rec.lastQuality === 'easy'
          ? rec.lastQuality
          : 'good';
      const totalReviews = Math.max(1, Math.min(10000, Math.round(Number(rec.totalReviews || 1))));
      const repetitions = Math.max(0, Math.min(1000, Math.round(Number(rec.repetitions || 0))));
      const intervalDays = Math.max(0, Math.min(365, Math.round(Number(rec.intervalDays || 0))));
      const easeFactor = Math.max(1.3, Math.min(3.0, Number(Number(rec.easeFactor || 2.5).toFixed(2))));
      const lastReviewedAt = cleanString(rec.lastReviewedAt, 60) || new Date().toISOString();
      const nextReviewAt = cleanString(rec.nextReviewAt, 60) || new Date().toISOString();

      const existing = db.flashcardReviews.find((r) => r.userId === userId && r.cardId === cardId);
      if (!existing) {
        db.flashcardReviews.push({
          id: cardId,
          userId,
          cardId,
          courseId,
          repetitions,
          intervalDays,
          easeFactor,
          lastQuality: quality,
          lastReviewedAt,
          nextReviewAt,
          totalReviews,
        });
        modified = true;
      } else if (totalReviews > existing.totalReviews || Date.parse(lastReviewedAt) > Date.parse(existing.lastReviewedAt)) {
        existing.repetitions = repetitions;
        existing.intervalDays = intervalDays;
        existing.easeFactor = easeFactor;
        existing.lastQuality = quality;
        existing.lastReviewedAt = lastReviewedAt;
        existing.nextReviewAt = nextReviewAt;
        existing.totalReviews = Math.max(existing.totalReviews, totalReviews);
        modified = true;
      }
    }

    const enrollments = db.enrollments.filter((e) => e.userId === userId);
    for (const enr of enrollments) {
      if (tryAutoIssueCertificate(db, userId, enr.courseId, authUser)) {
        modified = true;
      }
    }

    if (modified) {
      saveDatabase(db);
    }

    const codingSubmissions = db.codingSubmissions.filter((s) => s.userId === userId);
    const quizAttempts = db.quizAttempts
      .filter((a) => a.userId === userId)
      .map((a) => enrichQuizAttempt(db, a));
    const quizLocks = db.quizLocks.filter((l) => l.userId === userId);
    const seenCertIds = new Set<string>();
    const certificates = db.certificates.filter((c) => {
      const matches =
        c.userId === userId || (c.recipientEmail && c.recipientEmail.toLowerCase() === lowerEmail);
      if (!matches || seenCertIds.has(c.id)) return false;
      seenCertIds.add(c.id);
      return true;
    });
    const flashcardReviews = (db.flashcardReviews || []).filter((r) => r.userId === userId);
    res.json({ enrollments, codingSubmissions, quizAttempts, quizLocks, certificates, flashcardReviews });
  });

  app.post('/api/student/flashcards/review', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const cardId = cleanString(req.body?.cardId, 100);
    const courseId = cleanString(req.body?.courseId, 100);
    const qualityRaw = cleanString(req.body?.quality, 20);
    if (!cardId || !/^[a-zA-Z0-9_-]+$/.test(cardId) || !courseId || !/^[a-zA-Z0-9_-]+$/.test(courseId)) {
      res.status(400).json({ error: 'Valid cardId and courseId are required.' });
      return;
    }
    if (!['again', 'hard', 'good', 'easy'].includes(qualityRaw)) {
      res.status(400).json({ error: 'Quality must be again, hard, good, or easy.' });
      return;
    }
    const quality = qualityRaw as 'again' | 'hard' | 'good' | 'easy';
    const db = loadDatabase();
    if (!db.courses.some((c) => c.id === courseId && c.published)) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }

    const existing = db.flashcardReviews.find((r) => r.userId === userId && r.cardId === cardId);
    const prevReps = existing?.repetitions ?? 0;
    const prevInterval = existing?.intervalDays ?? 0;
    const prevEase = existing?.easeFactor ?? 2.5;
    const prevTotal = existing?.totalReviews ?? 0;

    let repetitions = prevReps;
    let intervalDays = prevInterval;
    let easeFactor = prevEase;

    if (quality === 'again') {
      repetitions = 0;
      intervalDays = 0;
      easeFactor = Math.max(1.3, Number((prevEase - 0.2).toFixed(2)));
    } else if (quality === 'hard') {
      repetitions = Math.max(1, prevReps);
      intervalDays = prevReps === 0 ? 1 : Math.max(1, Math.round(prevInterval * 1.2));
      easeFactor = Math.max(1.3, Number((prevEase - 0.15).toFixed(2)));
    } else if (quality === 'good') {
      repetitions = prevReps + 1;
      intervalDays = repetitions === 1 ? 1 : repetitions === 2 ? 6 : Math.max(2, Math.round(prevInterval * prevEase));
      easeFactor = Math.min(3.0, Math.max(1.3, Number(prevEase.toFixed(2))));
    } else {
      repetitions = prevReps + 1;
      intervalDays = repetitions === 1 ? 4 : repetitions === 2 ? 8 : Math.max(4, Math.round(prevInterval * prevEase * 1.3));
      easeFactor = Math.min(3.0, Number((prevEase + 0.15).toFixed(2)));
    }
    intervalDays = Math.min(365, Math.max(0, intervalDays));

    const nowMs = Date.now();
    const nextReviewMs =
      intervalDays === 0 ? nowMs + 10 * 60 * 1000 : nowMs + intervalDays * 24 * 60 * 60 * 1000;
    const updated = {
      id: cardId,
      userId,
      cardId,
      courseId,
      repetitions,
      intervalDays,
      easeFactor,
      lastQuality: quality,
      lastReviewedAt: new Date(nowMs).toISOString(),
      nextReviewAt: new Date(nextReviewMs).toISOString(),
      totalReviews: prevTotal + 1,
    };

    if (existing) {
      Object.assign(existing, updated);
    } else {
      db.flashcardReviews.push(updated);
    }
    saveDatabase(db);
    res.json({ review: updated });
  });

  app.patch('/api/student/sections', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const rawSections: unknown[] = Array.isArray(req.body?.sections) ? req.body.sections : [];
    const selectedSections: ProgramTrack[] = Array.from(
      new Set<ProgramTrack>(
        rawSections.filter(
          (s): s is ProgramTrack => typeof s === 'string' && VALID_TRACKS.includes(s as ProgramTrack),
        ),
      ),
    );
    if (selectedSections.length === 0) {
      res.status(400).json({ error: 'Please select at least one learning section.' });
      return;
    }

    const db = loadDatabase();
    const user = db.users.find((u) => u.id === authUser.id);
    if (!user) {
      res.status(404).json({ error: 'Student account not found.' });
      return;
    }
    user.selectedSections = selectedSections;
    if (!selectedSections.includes(user.trackInterest)) {
      user.trackInterest = selectedSections[0];
    }
    user.updatedAt = new Date().toISOString();
    saveDatabase(db);
    res.json({ user: sanitizeUser(user) });
  });

  app.post('/api/student/announcements/:id/dismiss', requireAuth, (req: AuthenticatedRequest, res) => {
    const annId = cleanString(req.params.id, 100);
    const db = loadDatabase();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.json({ dismissedAnnouncementIds: [annId] });
      return;
    }
    if (!Array.isArray(user.dismissedAnnouncementIds)) {
      user.dismissedAnnouncementIds = [];
    }
    if (annId && !user.dismissedAnnouncementIds.includes(annId)) {
      user.dismissedAnnouncementIds.push(annId);
      user.updatedAt = new Date().toISOString();
      saveDatabase(db);
    }
    res.json({ user: sanitizeUser(user), dismissedAnnouncementIds: user.dismissedAnnouncementIds });
  });

  app.post('/api/student/enroll', requireAuth, (req: AuthenticatedRequest, res) => {
    const courseId = cleanString(req.body?.courseId, 100);
    const db = loadDatabase();
    const course = db.courses.find((c) => c.id === courseId && c.published);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const existing = db.enrollments.find((e) => e.userId === req.authUser!.id && e.courseId === courseId);
    if (existing) {
      existing.lastAccessedAt = new Date().toISOString();
      saveDatabase(db);
      res.json({ enrollment: existing });
      return;
    }
    const now = new Date().toISOString();
    const enrollment = {
      id: `enr-${crypto.randomInt(100000, 999999)}`,
      userId: req.authUser!.id,
      courseId,
      enrolledAt: now,
      completedLessonIds: [],
      completedLessonQuizIds: [],
      completedCodingIds: [],
      lastAccessedAt: now,
    };
    db.enrollments.push(enrollment);
    saveDatabase(db);
    res.status(201).json({ enrollment });
  });

  app.post('/api/student/lessons/:lessonId/complete', requireAuth, (req: AuthenticatedRequest, res) => {
    const lessonId = cleanString(req.params.lessonId, 100);
    const courseId = cleanString(req.body?.courseId, 100);
    const db = loadDatabase();
    const course = db.courses.find((c) => c.id === courseId && c.published);
    if (!course || !course.lessons.some((l) => l.id === lessonId)) {
      res.status(404).json({ error: 'Lesson or course not found.' });
      return;
    }
    const lessonQuizId = makeLessonQuizId(courseId, lessonId);
    const lessonLock = db.quizLocks.find(
      (l) => l.userId === req.authUser!.id && l.quizId === lessonQuizId && l.status === 'locked',
    );
    if (lessonLock) {
      res.status(403).json({
        error: `This lesson is locked due to an academic integrity violation on its Lesson Quiz. Contact ${SUPPORT_EMAIL} or await administrator review.`,
        quizLock: lessonLock,
      });
      return;
    }
    let enrollment = db.enrollments.find((e) => e.userId === req.authUser!.id && e.courseId === courseId);
    const now = new Date().toISOString();
    if (!enrollment) {
      enrollment = {
        id: `enr-${crypto.randomInt(100000, 999999)}`,
        userId: req.authUser!.id,
        courseId,
        enrolledAt: now,
        completedLessonIds: [],
        completedLessonQuizIds: [],
        completedCodingIds: [],
        lastAccessedAt: now,
      };
      db.enrollments.push(enrollment);
    }
    if (!Array.isArray(enrollment.completedLessonQuizIds)) {
      enrollment.completedLessonQuizIds = [];
    }
    if (!enrollment.completedLessonIds.includes(lessonId)) {
      enrollment.completedLessonIds.push(lessonId);
    }
    enrollment.lastAccessedAt = now;
    const autoIssuedCertificate = tryAutoIssueCertificate(db, req.authUser!.id, courseId, req.authUser);
    saveDatabase(db);
    res.json({ enrollment, autoIssuedCertificate });
  });

  app.post('/api/student/coding/:exerciseId/submit', requireAuth, (req: AuthenticatedRequest, res) => {
    const exerciseId = cleanString(req.params.exerciseId, 100);
    const courseId = cleanString(req.body?.courseId, 100);
    const code = typeof req.body?.code === 'string' ? req.body.code.slice(0, 16000) : '';
    const studentNotes = cleanString(req.body?.studentNotes, 1000);

    const db = loadDatabase();
    const course = db.courses.find((c) => c.id === courseId && c.published);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const lesson = course.lessons.find((l) => l.codingExercise?.id === exerciseId);
    if (!lesson || !lesson.codingExercise) {
      res.status(404).json({ error: 'Coding exercise not found.' });
      return;
    }

    const exercise = lesson.codingExercise;
    const missingKeywords = exercise.validationKeywords.filter((kw) => !code.includes(kw));
    const structuralPassed = missingKeywords.length === 0 && code.trim().length >= 25;

    let enrollment = db.enrollments.find((e) => e.userId === req.authUser!.id && e.courseId === courseId);
    const now = new Date().toISOString();
    if (!enrollment) {
      enrollment = {
        id: `enr-${crypto.randomInt(100000, 999999)}`,
        userId: req.authUser!.id,
        courseId,
        enrolledAt: now,
        completedLessonIds: [],
        completedLessonQuizIds: [],
        completedCodingIds: [],
        lastAccessedAt: now,
      };
      db.enrollments.push(enrollment);
    }

    if (!structuralPassed) {
      res.json({
        passed: false,
        feedback: `Before submitting for Admin grading, ensure your code includes all required elements: ${missingKeywords.join(', ') || 'a complete working implementation'}.`,
        enrollment,
      });
      return;
    }

    let submission = db.codingSubmissions.find(
      (s) => s.userId === req.authUser!.id && s.courseId === courseId && s.exerciseId === exerciseId,
    );
    if (submission) {
      submission.code = code;
      submission.studentNotes = studentNotes || undefined;
      submission.status = 'pending';
      submission.scorePercent = undefined;
      submission.adminFeedback = undefined;
      submission.gradedBy = undefined;
      submission.gradedAt = undefined;
      submission.submittedAt = now;
      submission.memberNumber = req.authUser!.memberNumber;
      submission.studentName = req.authUser!.name;
      submission.schoolName = req.authUser!.schoolName;
    } else {
      submission = {
        id: `csub-${crypto.randomInt(100000, 999999)}`,
        userId: req.authUser!.id,
        memberNumber: req.authUser!.memberNumber,
        studentName: req.authUser!.name,
        studentEmail: req.authUser!.email,
        schoolName: req.authUser!.schoolName,
        courseId: course.id,
        courseTitle: course.title,
        exerciseId: exercise.id,
        exerciseTitle: exercise.title,
        isExam: Boolean(exercise.isExam),
        language: exercise.language,
        code,
        studentNotes: studentNotes || undefined,
        status: 'pending',
        submittedAt: now,
      };
      db.codingSubmissions.unshift(submission);
    }

    // Clear prior completed flag if student resubmitted so admin re-approves
    enrollment.completedCodingIds = enrollment.completedCodingIds.filter((id) => id !== exerciseId);
    enrollment.lastAccessedAt = now;
    saveDatabase(db);
    broadcastAdminEvent('coding-submission', {
      title: `Coding ${exercise.isExam ? 'Exam' : 'Lab'} submitted`,
      detail: `${req.authUser!.name} submitted "${exercise.title}" in ${course.title}.`,
      actorName: req.authUser!.name,
      actorEmail: req.authUser!.email,
      severity: 'info',
    });

    res.json({
      passed: true,
      submission,
      feedback: exercise.isExam
        ? 'Coding Exam submitted for LifeVika Administrator grading. Once graded as Passed, your certificate eligibility will unlock.'
        : 'Coding Lab checks passed and submitted for LifeVika Administrator grading to count toward your certificate.',
      enrollment,
    });
  });

  app.post('/api/quizzes/:quizId/submit', requireAuth, async (req: AuthenticatedRequest, res) => {
    const quizId = decodeSlugSafe(cleanString(req.params.quizId, 140));
    const quizSessionId = cleanString(req.body?.quizSessionId, 4000);
    const invalidated = req.body?.invalidated === true;
    const invalidationReason = cleanString(req.body?.invalidationReason, 250);
    const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
    const db = loadDatabase();
    const resolved = resolvePublishedQuizById(db, quizId);
    if (!resolved) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }
    const { quiz, lesson: resolvedLesson } = resolved;

    const userId = req.authUser!.id;
    const activeLock = db.quizLocks.find(
      (l) => l.userId === userId && l.quizId === quiz.id && l.status === 'locked',
    );

    if (activeLock && !invalidated) {
      res.status(403).json({
        error: `This quiz is locked due to an academic integrity violation. Your School Administration Team may be notified. Contact ${SUPPORT_EMAIL} or await administrator review to restore access.`,
        quizLock: activeLock,
      });
      return;
    }

    const session = resolveQuizSession(quizSessionId, userId, quiz);
    const sessionMatches = Boolean(session);

    // Anti-cheat proctoring lock & invalidation: record 0% invalidated attempt, lock quiz, alert admin + flag School Administration notification
    if (invalidated) {
      if (quizSessionId && sessionMatches) {
        markQuizSessionConsumed(quizSessionId);
      }
      const reason =
        invalidationReason ||
        'Academic integrity violation: tab switch, app focus change, copy, print, or screenshot detected.';
      const attempt: QuizAttempt = {
        id: `att-${crypto.randomInt(100000, 999999)}`,
        userId,
        quizId: quiz.id,
        quizTitle: quiz.title,
        courseId: quiz.courseId,
        scope: quiz.scope === 'lesson' ? 'lesson' : 'course',
        lessonId: quiz.lessonId,
        lessonTitle: quiz.lessonTitle,
        scorePercent: 0,
        correctCount: 0,
        totalCount: sessionMatches && session ? session.questions.length : quiz.questions.length,
        passed: false,
        invalidated: true,
        invalidationReason: reason,
        answers: [],
        breakdown: [],
        submittedAt: new Date().toISOString(),
      };
      db.quizAttempts.unshift(attempt);

      let lockRecord = activeLock;
      if (!lockRecord) {
        const priorLocksCount = db.quizLocks.filter((l) => l.userId === userId && l.quizId === quiz.id).length;
        lockRecord = {
          id: `lock-${crypto.randomInt(100000, 999999)}`,
          userId,
          memberNumber: req.authUser!.memberNumber,
          studentName: req.authUser!.name,
          studentEmail: req.authUser!.email,
          schoolName: req.authUser!.schoolName,
          quizId: quiz.id,
          quizTitle: quiz.title,
          courseId: quiz.courseId,
          reason,
          lockCount: priorLocksCount + 1,
          status: 'locked',
          lockedAt: new Date().toISOString(),
          adminNotifiedByEmail: false,
          schoolTeamNotified: true,
          permanentlyRetained: true,
        };
        const emailed = await sendCheatingAlertEmail(lockRecord);
        lockRecord.adminNotifiedByEmail = emailed;
        db.quizLocks.unshift(lockRecord);
      }

      saveDatabase(db);
      broadcastAdminEvent('quiz-lock', {
        title: `Quiz locked: ${quiz.title}`,
        detail: `${req.authUser!.name} triggered an integrity lock (${reason}).`,
        actorName: req.authUser!.name,
        actorEmail: req.authUser!.email,
        severity: 'critical',
      });
      recordAudit(
        userId,
        req.authUser!.email,
        'CHEATING_DETECTED',
        'quizLock',
        lockRecord.id,
        `${quiz.title}: ${reason}`,
      );
      res.json({ attempt, quizLock: lockRecord, breakdown: [] });
      return;
    }

    if (quizSessionId && !sessionMatches) {
      res.status(400).json({
        error: 'This quiz attempt was already submitted. Click Start / Retake Quiz to load a fresh set of questions.',
      });
      return;
    }

    const activeQuestions: QuizSessionQuestion[] =
      sessionMatches && session
        ? session.questions
        : quiz.questions.map((q) => ({
            id: q.id,
            prompt: q.prompt,
            options: q.options,
            shuffledCorrectIndex: q.correctIndex,
            explanation: q.explanation,
            source: q.source,
          }));

    if (answers.length !== activeQuestions.length) {
      res.status(400).json({ error: `Please answer all ${activeQuestions.length} questions before submitting.` });
      return;
    }

    if (quizSessionId && sessionMatches) {
      markQuizSessionConsumed(quizSessionId);
    }

    const sanitizedAnswers: number[] = (answers as unknown[]).map((a: unknown) =>
      typeof a === 'number' && Number.isInteger(a) ? a : -1,
    );
    let correctCount = 0;
    const breakdown = activeQuestions.map((q, index) => {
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
      id: `att-${crypto.randomInt(100000, 999999)}`,
      userId,
      quizId: quiz.id,
      quizTitle: quiz.title,
      courseId: quiz.courseId,
      scope: quiz.scope === 'lesson' ? 'lesson' : 'course',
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

    db.quizAttempts.unshift(attempt);
    if (quiz.scope === 'lesson' && resolvedLesson && passed) {
      let enrollment = db.enrollments.find((e) => e.userId === userId && e.courseId === quiz.courseId);
      if (!enrollment) {
        enrollment = {
          id: `enr-${crypto.randomInt(100000, 999999)}`,
          userId,
          courseId: quiz.courseId,
          enrolledAt: nowIso,
          completedLessonIds: [],
          completedLessonQuizIds: [],
          completedCodingIds: [],
          lastAccessedAt: nowIso,
        };
        db.enrollments.push(enrollment);
      }
      if (!Array.isArray(enrollment.completedLessonQuizIds)) {
        enrollment.completedLessonQuizIds = [];
      }
      if (!enrollment.completedLessonQuizIds.includes(resolvedLesson.id)) {
        enrollment.completedLessonQuizIds.push(resolvedLesson.id);
      }
      if (!enrollment.completedLessonIds.includes(resolvedLesson.id)) {
        enrollment.completedLessonIds.push(resolvedLesson.id);
      }
      enrollment.lastAccessedAt = nowIso;
    }
    const autoIssuedLessonCertificate =
      quiz.scope === 'lesson' && resolvedLesson && passed
        ? tryAutoIssueLessonCertificate(db, userId, quiz.courseId, resolvedLesson.id, req.authUser)
        : null;
    const autoIssuedCourseCertificate = passed
      ? tryAutoIssueCertificate(db, userId, quiz.courseId, req.authUser)
      : null;
    const autoIssuedCertificate = autoIssuedLessonCertificate || autoIssuedCourseCertificate;
    saveDatabase(db);

    res.json({ attempt, breakdown, autoIssuedCertificate, autoIssuedLessonCertificate, autoIssuedCourseCertificate });
  });

  app.get('/api/courses/:courseId/lessons/:lessonId/quiz', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const courseId = cleanString(req.params.courseId, 100);
    const lessonId = cleanString(req.params.lessonId, 100);
    const course = db.courses.find((c) => c.id === courseId && c.published);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const lesson = course.lessons.find((l) => l.id === lessonId);
    if (!lesson) {
      res.status(404).json({ error: 'Lesson not found.' });
      return;
    }
    const lessonQuiz = getLessonQuiz(course, lesson);
    const activeLock = db.quizLocks.find(
      (l) => l.userId === req.authUser!.id && l.quizId === lessonQuiz.id && l.status === 'locked',
    );
    if (activeLock) {
      res.json({ quiz: stripQuizAnswers(lessonQuiz, false), quizLock: activeLock });
      return;
    }
    const session = buildRandomizedQuizSession(lessonQuiz, req.authUser!.id);
    res.json({ quiz: stripQuizAnswers(lessonQuiz, true, session) });
  });

  app.post('/api/courses/:courseId/lessons/:lessonId/quiz/submit', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const courseId = cleanString(req.params.courseId, 100);
    const lessonId = cleanString(req.params.lessonId, 100);
    const quizSessionId = cleanString(req.body?.quizSessionId, 4000);
    const invalidated = req.body?.invalidated === true;
    const invalidationReason = cleanString(req.body?.invalidationReason, 250);
    const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];

    const course = db.courses.find((c) => c.id === courseId && c.published);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const lesson = course.lessons.find((l) => l.id === lessonId);
    if (!lesson) {
      res.status(404).json({ error: 'Lesson not found.' });
      return;
    }

    const lessonQuiz = getLessonQuiz(course, lesson);
    const userId = req.authUser!.id;
    const activeLock = db.quizLocks.find(
      (l) => l.userId === userId && l.quizId === lessonQuiz.id && l.status === 'locked',
    );

    if (activeLock && !invalidated) {
      res.status(403).json({
        error: `This lesson and its quiz are locked due to an academic integrity violation. Contact ${SUPPORT_EMAIL} or await administrator review.`,
        quizLock: activeLock,
      });
      return;
    }

    const session = resolveQuizSession(quizSessionId, userId, lessonQuiz);
    const sessionMatches = Boolean(session);

    if (invalidated) {
      if (quizSessionId && sessionMatches) {
        markQuizSessionConsumed(quizSessionId);
      }
      const reason =
        invalidationReason ||
        'Academic integrity violation: tab switch, app focus change, copy, print, or screenshot detected during Lesson Quiz.';
      const attempt: QuizAttempt = {
        id: `att-${crypto.randomInt(100000, 999999)}`,
        userId,
        quizId: lessonQuiz.id,
        quizTitle: lessonQuiz.title,
        courseId: course.id,
        scope: 'lesson',
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        scorePercent: 0,
        correctCount: 0,
        totalCount: sessionMatches && session ? session.questions.length : lessonQuiz.questions.length,
        passed: false,
        invalidated: true,
        invalidationReason: reason,
        answers: [],
        breakdown: [],
        submittedAt: new Date().toISOString(),
      };
      db.quizAttempts.unshift(attempt);

      let lockRecord = activeLock;
      if (!lockRecord) {
        const priorLocksCount = db.quizLocks.filter((l) => l.userId === userId && l.quizId === lessonQuiz.id).length;
        lockRecord = {
          id: `lock-${crypto.randomInt(100000, 999999)}`,
          userId,
          memberNumber: req.authUser!.memberNumber,
          studentName: req.authUser!.name,
          studentEmail: req.authUser!.email,
          schoolName: req.authUser!.schoolName,
          quizId: lessonQuiz.id,
          quizTitle: lessonQuiz.title,
          courseId: course.id,
          scope: 'lesson',
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          reason,
          lockCount: priorLocksCount + 1,
          status: 'locked',
          lockedAt: new Date().toISOString(),
          adminNotifiedByEmail: false,
          schoolTeamNotified: true,
          permanentlyRetained: true,
        };
        const emailed = await sendCheatingAlertEmail(lockRecord);
        lockRecord.adminNotifiedByEmail = emailed;
        db.quizLocks.unshift(lockRecord);
      }

      saveDatabase(db);
      broadcastAdminEvent('quiz-lock', {
        title: `Lesson quiz locked: ${lessonQuiz.title}`,
        detail: `${req.authUser!.name} triggered an integrity lock (${reason}).`,
        actorName: req.authUser!.name,
        actorEmail: req.authUser!.email,
        severity: 'critical',
      });
      recordAudit(
        userId,
        req.authUser!.email,
        'CHEATING_DETECTED',
        'quizLock',
        lockRecord.id,
        `${lessonQuiz.title}: ${reason}`,
      );
      res.json({ attempt, quizLock: lockRecord, breakdown: [] });
      return;
    }

    if (quizSessionId && !sessionMatches) {
      res.status(400).json({
        error: 'This lesson quiz attempt was already submitted. Click Start / Retake Lesson Quiz to begin a fresh set.',
      });
      return;
    }

    const activeQuestions: QuizSessionQuestion[] =
      sessionMatches && session
        ? session.questions
        : lessonQuiz.questions.map((q) => ({
            id: q.id,
            prompt: q.prompt,
            options: q.options,
            shuffledCorrectIndex: q.correctIndex,
            explanation: q.explanation,
            source: q.source,
          }));

    if (answers.length !== activeQuestions.length) {
      res.status(400).json({ error: `Please answer all ${activeQuestions.length} questions before submitting.` });
      return;
    }

    if (quizSessionId && sessionMatches) {
      markQuizSessionConsumed(quizSessionId);
    }

    const sanitizedAnswers: number[] = (answers as unknown[]).map((a: unknown) =>
      typeof a === 'number' && Number.isInteger(a) ? a : -1,
    );
    let correctCount = 0;
    const breakdown = activeQuestions.map((q, index) => {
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
    const passed = scorePercent >= lessonQuiz.passingScore;
    const now = new Date().toISOString();

    const attempt: QuizAttempt = {
      id: `att-${crypto.randomInt(100000, 999999)}`,
      userId,
      quizId: lessonQuiz.id,
      quizTitle: lessonQuiz.title,
      courseId: course.id,
      scope: 'lesson',
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      scorePercent,
      correctCount,
      totalCount,
      passed,
      invalidated: false,
      answers: sanitizedAnswers,
      breakdown,
      submittedAt: now,
    };

    db.quizAttempts.unshift(attempt);

    let enrollment = db.enrollments.find((e) => e.userId === userId && e.courseId === course.id);
    if (!enrollment) {
      enrollment = {
        id: `enr-${crypto.randomInt(100000, 999999)}`,
        userId,
        courseId: course.id,
        enrolledAt: now,
        completedLessonIds: [],
        completedLessonQuizIds: [],
        completedCodingIds: [],
        lastAccessedAt: now,
      };
      db.enrollments.push(enrollment);
    }
    if (!Array.isArray(enrollment.completedLessonQuizIds)) {
      enrollment.completedLessonQuizIds = [];
    }
    if (passed) {
      if (!enrollment.completedLessonQuizIds.includes(lesson.id)) {
        enrollment.completedLessonQuizIds.push(lesson.id);
      }
      if (!enrollment.completedLessonIds.includes(lesson.id)) {
        enrollment.completedLessonIds.push(lesson.id);
      }
    }
    enrollment.lastAccessedAt = now;

    const autoIssuedLessonCertificate = passed
      ? tryAutoIssueLessonCertificate(db, userId, course.id, lesson.id, req.authUser)
      : null;
    const autoIssuedCourseCertificate = passed
      ? tryAutoIssueCertificate(db, userId, course.id, req.authUser)
      : null;
    const autoIssuedCertificate = autoIssuedLessonCertificate || autoIssuedCourseCertificate;
    saveDatabase(db);
    res.json({ attempt, breakdown, enrollment, autoIssuedCertificate, autoIssuedLessonCertificate, autoIssuedCourseCertificate });
  });

  app.post('/api/certificates/issue', requireAuth, (req: AuthenticatedRequest, res) => {
    const courseId = cleanString(req.body?.courseId, 100);
    const db = loadDatabase();
    const course = db.courses.find((c) => c.id === courseId && c.published);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }

    const userId = req.authUser!.id;
    const activeQuizLock = db.quizLocks.find(
      (l) =>
        l.userId === userId &&
        l.status === 'locked' &&
        (l.courseId === course.id || l.quizId === course.quizId),
    );
    if (activeQuizLock) {
      res.status(403).json({
        error: `Certificate issuance is blocked while "${activeQuizLock.quizTitle}" is locked. Contact ${SUPPORT_EMAIL} or await administrator review.`,
      });
      return;
    }

    const lowerEmail = req.authUser!.email.toLowerCase();
    const existingCert = db.certificates.find(
      (c) =>
        c.courseId === courseId &&
        c.certificateScope !== 'lesson' &&
        c.status === 'active' &&
        (c.userId === userId || (c.recipientEmail && c.recipientEmail.toLowerCase() === lowerEmail)),
    );
    if (existingCert) {
      res.json({ certificate: existingCert });
      return;
    }

    const enrollment = db.enrollments.find((e) => e.userId === userId && e.courseId === courseId);
    const requiredLessonIds = course.lessons.map((l) => l.id);
    const requiredCodingIds = course.lessons
      .map((l) => l.codingExercise?.id)
      .filter((id): id is string => Boolean(id));

    const completedLessons = enrollment?.completedLessonIds || [];
    const completedLessonQuizzes = enrollment?.completedLessonQuizIds || [];
    const missingLessons = requiredLessonIds.filter((id) => !completedLessons.includes(id));
    const missingLessonQuizzes = requiredLessonIds.filter((id) => !completedLessonQuizzes.includes(id));

    // For courses containing coding labs or Coding Exams, require Admin-approved ('passed') CodingSubmission
    const missingAdminCoding = requiredCodingIds.filter((exId) => {
      const sub = db.codingSubmissions.find(
        (s) => s.userId === userId && s.courseId === courseId && s.exerciseId === exId,
      );
      return !sub || sub.status !== 'passed';
    });

    const passingAttempt = db.quizAttempts
      .filter((a) => a.userId === userId && a.quizId === course.quizId && a.passed && !a.invalidated)
      .sort((a, b) => b.scorePercent - a.scorePercent)[0];

    if (
      missingLessons.length > 0 ||
      missingLessonQuizzes.length > 0 ||
      missingAdminCoding.length > 0 ||
      !passingAttempt
    ) {
      const pendingCodingCount = requiredCodingIds.filter((exId) => {
        const sub = db.codingSubmissions.find(
          (s) => s.userId === userId && s.courseId === courseId && s.exerciseId === exId,
        );
        return sub && sub.status === 'pending';
      }).length;
      const errorMsg =
        missingLessons.length === 0 && missingLessonQuizzes.length > 0
          ? `Pass all ${requiredLessonIds.length} separate lesson quizzes (${missingLessonQuizzes.length} remaining) before claiming your certificate.`
          : missingLessons.length === 0 && missingLessonQuizzes.length === 0 && passingAttempt && pendingCodingCount > 0
            ? 'Your coding submission / Coding Exam is pending Administrator grading before your certificate can be issued.'
            : missingLessons.length === 0 && missingLessonQuizzes.length === 0 && passingAttempt && missingAdminCoding.length > 0
              ? 'All coding labs and the Computer Science Coding Exam must be submitted and graded as Passed by an Administrator before certificate issuance.'
              : 'Verified completion requirements not yet met.';
      res.status(400).json({
        error: errorMsg,
        requirements: {
          remainingLessons: missingLessons.length,
          remainingLessonQuizzes: missingLessonQuizzes.length,
          remainingCodingExercises: missingAdminCoding.length,
          pendingAdminCoding: pendingCodingCount,
          quizPassed: Boolean(passingAttempt),
        },
      });
      return;
    }

    const student = db.users.find((u) => u.id === userId);
    const recipientName = student?.name || req.authUser!.name;
    const recipientEmail = student?.email || req.authUser!.email;
    const memberNumber = student?.memberNumber || req.authUser!.memberNumber;

    const certId = generateUniqueCertificateId(db);

    const certificate: Certificate = {
      id: certId,
      userId,
      memberNumber,
      recipientName,
      recipientEmail,
      courseId: course.id,
      courseTitle: course.title,
      track: course.track,
      quizScorePercent: passingAttempt.scorePercent,
      issuedAt: new Date().toISOString(),
      status: 'active',
      certificateScope: 'course',
    };

    db.certificates.unshift(certificate);
    saveDatabase(db);
    broadcastAdminEvent('certificate-issued', {
      title: `Course certificate issued: ${course.title}`,
      detail: `${recipientName} claimed ${certificate.id} for completing ${course.title}.`,
      actorName: recipientName,
      actorEmail: recipientEmail,
      severity: 'success',
    });
    res.status(201).json({ certificate });
  });

  app.post('/api/certificates/issue-lesson', requireAuth, (req: AuthenticatedRequest, res) => {
    const courseId = cleanString(req.body?.courseId, 100);
    const lessonId = cleanString(req.body?.lessonId, 100);
    const db = loadDatabase();
    const course = db.courses.find((c) => c.id === courseId && c.published);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const lesson = course.lessons.find((l) => l.id === lessonId);
    if (!lesson) {
      res.status(404).json({ error: 'Lesson not found.' });
      return;
    }

    const userId = req.authUser!.id;
    const lessonQuizId = makeLessonQuizId(course.id, lesson.id);
    const activeLessonLock = db.quizLocks.find(
      (l) =>
        l.userId === userId &&
        l.status === 'locked' &&
        (l.quizId === lessonQuizId || (l.courseId === course.id && l.lessonId === lesson.id)),
    );
    if (activeLessonLock) {
      res.status(403).json({
        error: `This lesson certificate is paused while "${activeLessonLock.quizTitle}" is locked. Contact ${SUPPORT_EMAIL} or await administrator review.`,
      });
      return;
    }

    const beforeCount = db.certificates.length;
    const certificate = tryAutoIssueLessonCertificate(db, userId, course.id, lesson.id, req.authUser);
    if (!certificate) {
      res.status(400).json({
        error: `Pass the Lesson Quiz for "${lesson.title}" (75%+) to earn its separate Verified certificate.`,
      });
      return;
    }
    if (db.certificates.length !== beforeCount) {
      saveDatabase(db);
    }
    res.status(db.certificates.length !== beforeCount ? 201 : 200).json({ certificate });
  });

  // ---------------- ADMIN / STAFF SETUP & LOGIN ----------------

  app.get('/api/admin/status', (_req, res) => {
    const db = loadDatabase();
    const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const hasClaimedAdmin = Boolean(db.adminCredential);
    res.json({
      configured: hasEnvPasscode || hasClaimedAdmin,
      mode: hasEnvPasscode ? 'env-passcode' : hasClaimedAdmin ? 'claimed-admin' : 'unclaimed',
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    const db = loadDatabase();
    const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    if (hasEnvPasscode || db.adminCredential) {
      res.status(403).json({ error: 'Administrator setup is already locked.' });
      return;
    }

    const name = cleanString(req.body?.name, 100);
    const email = cleanString(req.body?.email, 160).toLowerCase();
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';

    if (name.length < 2 || !isValidEmail(email) || !isStrongPassword(passcode)) {
      res.status(400).json({ error: 'Provide staff name, valid email, and a password of at least 8 characters with letters and numbers.' });
      return;
    }

    const { hash, salt } = hashPassword(passcode);
    db.adminCredential = {
      name,
      email,
      passwordHash: hash,
      salt,
      claimedAt: new Date().toISOString(),
    };
    saveDatabase(db);
    recordAudit('claimed-admin', email, 'CLAIM_ADMIN', 'adminCredential', 'primary', 'Initial admin account claimed.');

    const token = signSessionToken({ sub: 'claimed-admin', email, role: 'admin' }, 1000 * 60 * 60 * 2);
    res.status(201).json({
      token,
      user: {
        id: 'claimed-admin',
        memberNumber: '0000001',
        name,
        email,
        role: 'admin',
        permissions: [...ALL_STAFF_PERMISSIONS],
        accountStatus: 'active',
        trackInterest: 'computer-science',
        selectedSections: ['healthcare', 'business', 'computer-science'],
        dismissedAnnouncementIds: [],
        bio: 'LifeVika Primary Administrator',
        createdAt: db.adminCredential.claimedAt,
        updatedAt: db.adminCredential.claimedAt,
      },
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`admin-login:${clientIp}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
      return;
    }
    const identifier = cleanString(req.body?.identifier || req.body?.email, 160).toLowerCase();
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const db = loadDatabase();

    // 1. Check staff/admin accounts added by the primary administrator (login via username OR email)
    if (identifier && passcode) {
      const staff = db.staffAccounts.find(
        (s) => s.username.toLowerCase() === identifier || s.email.toLowerCase() === identifier,
      );
      if (staff && verifyPassword(passcode, staff.passwordHash, staff.salt)) {
        if (staff.status === 'suspended') {
          res.status(403).json({ error: `This staff account is suspended. Contact ${SUPPORT_EMAIL}.` });
          return;
        }
        const perms = staff.role === 'admin' ? [...ALL_STAFF_PERMISSIONS] : staff.permissions;
        const token = signSessionToken({ sub: staff.id, email: staff.email, role: staff.role }, 1000 * 60 * 60 * 2);
        res.json({
          token,
          user: {
            id: staff.id,
            memberNumber: '0000002',
            name: staff.name,
            email: staff.email,
            username: staff.username,
            role: staff.role,
            permissions: perms,
            accountStatus: staff.status,
            trackInterest: 'computer-science',
            selectedSections: ['healthcare', 'business', 'computer-science'],
            dismissedAnnouncementIds: [],
            bio: `LifeVika ${staff.role === 'admin' ? 'Administrator' : 'Staff Member'}`,
            createdAt: staff.createdAt,
            updatedAt: staff.updatedAt,
          },
        });
        return;
      }
    }

    // 2. Check environment ADMIN_PASSCODE
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode && envPasscode.length > 0) {
      const a = Buffer.from(passcode, 'utf8');
      const b = Buffer.from(envPasscode, 'utf8');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        const staffEmail = isValidEmail(identifier) ? identifier : SUPPORT_EMAIL;
        const token = signSessionToken({ sub: 'env-admin', email: staffEmail, role: 'admin' }, 1000 * 60 * 60 * 2);
        res.json({
          token,
          user: {
            id: 'env-admin',
            memberNumber: '0000001',
            name: 'Heurama Primary Administrator',
            email: staffEmail,
            role: 'admin',
            permissions: [...ALL_STAFF_PERMISSIONS],
            accountStatus: 'active',
            trackInterest: 'computer-science',
            selectedSections: ['healthcare', 'business', 'computer-science'],
            dismissedAnnouncementIds: [],
            bio: 'Environment-configured Heurama administrator',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        });
        return;
      }
    }

    // 3. Check claimed primary admin credential
    if (db.adminCredential && verifyPassword(passcode, db.adminCredential.passwordHash, db.adminCredential.salt)) {
      if (!identifier || identifier === db.adminCredential.email.toLowerCase()) {
        const token = signSessionToken({
          sub: 'claimed-admin',
          email: db.adminCredential.email,
          role: 'admin',
        }, 1000 * 60 * 60 * 2);
        res.json({
          token,
          user: {
            id: 'claimed-admin',
            memberNumber: '0000001',
            name: db.adminCredential.name,
            email: db.adminCredential.email,
            role: 'admin',
            permissions: [...ALL_STAFF_PERMISSIONS],
            accountStatus: 'active',
            trackInterest: 'computer-science',
            selectedSections: ['healthcare', 'business', 'computer-science'],
            dismissedAnnouncementIds: [],
            bio: 'Heurama Primary Administrator',
            createdAt: db.adminCredential.claimedAt,
            updatedAt: db.adminCredential.claimedAt,
          },
        });
        return;
      }
    }

    // 4. Check promoted member accounts with role === 'admin' or 'staff' (reject student-only members)
    if (identifier && passcode) {
      const upperIdentifier = identifier.toUpperCase();
      const matchedUser = db.users.find(
        (u) => u.email.toLowerCase() === identifier || u.memberNumber.toUpperCase() === upperIdentifier,
      );
      if (matchedUser && verifyPassword(passcode, matchedUser.passwordHash, matchedUser.salt)) {
        if (matchedUser.accountStatus === 'deleted') {
          res.status(403).json({
            error: 'This account is deactivated. Reactivate your member account on the Student Sign-In page first.',
          });
          return;
        }
        if (matchedUser.accountStatus === 'suspended') {
          res.status(403).json({ error: `Account is suspended. Contact ${SUPPORT_EMAIL}.` });
          return;
        }
        if (matchedUser.role !== 'admin' && matchedUser.role !== 'staff') {
          res.status(403).json({
            error:
              'This account currently has Member access only. An Administrator must grant Admin or Staff access in the Staff / Admin Console first.',
          });
          return;
        }
        const token = signSessionToken(
          { sub: matchedUser.id, email: matchedUser.email, role: matchedUser.role },
          1000 * 60 * 60 * 2,
        );
        res.json({
          token,
          user: sanitizeUser(matchedUser),
        });
        return;
      }
    }

    res.status(401).json({ error: 'Invalid Admin / Staff username, email, or password.' });
  });

  // ---------------- STAFF & ADMIN MANAGEMENT (FULL ADMIN ONLY) ----------------

  app.get('/api/admin/staff', requireAuth, requireFullAdmin, (_req, res) => {
    const db = loadDatabase();
    res.json({ staff: db.staffAccounts.map(sanitizeStaffAccount) });
  });

  app.post('/api/admin/staff', requireAuth, requireFullAdmin, (req: AuthenticatedRequest, res) => {
    const username = cleanString(req.body?.username, 40).toLowerCase();
    const name = cleanString(req.body?.name, 100);
    const rawEmail = cleanString(req.body?.email, 160).toLowerCase();
    const email = rawEmail || `${username}@staff.lifevika.org`;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role: 'admin' | 'staff' = req.body?.role === 'admin' ? 'admin' : 'staff';
    const permissions = role === 'admin' ? [...ALL_STAFF_PERMISSIONS] : sanitizePermissions(req.body?.permissions);

    if (!USERNAME_REGEX.test(username)) {
      res.status(400).json({
        error: 'Username must be 3–40 characters using lowercase letters, numbers, dots, dashes, or underscores.',
      });
      return;
    }
    if (name.length < 2) {
      res.status(400).json({ error: 'Display name must be at least 2 characters.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please provide a valid email address or leave blank for staff address.' });
      return;
    }
    if (!isStrongPassword(password)) {
      res.status(400).json({ error: 'Password must be 8–128 characters and include at least one letter and one number.' });
      return;
    }
    if (role === 'staff' && permissions.length === 0) {
      res.status(400).json({ error: 'Select at least one section that this staff account is allowed to see.' });
      return;
    }

    const db = loadDatabase();
    if (db.staffAccounts.some((s) => s.username.toLowerCase() === username || s.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'A staff or admin account with that username or email already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();
    const newStaff: StaffAccountRecord = {
      id: `staff-${crypto.randomInt(100000, 999999)}`,
      username,
      name,
      email,
      passwordHash: hash,
      salt,
      role,
      permissions,
      status: 'active',
      createdAt: now,
      updatedAt: now,
      createdBy: req.authUser!.email,
    };

    db.staffAccounts.unshift(newStaff);
    saveDatabase(db);
    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      `CREATE_${role.toUpperCase()}_ACCOUNT`,
      'staff',
      newStaff.id,
      `Username: ${username} (${role})`,
    );

    res.status(201).json({ staff: sanitizeStaffAccount(newStaff) });
  });

  app.patch('/api/admin/staff/:id', requireAuth, requireFullAdmin, (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const db = loadDatabase();
    const staff = db.staffAccounts.find((s) => s.id === id);
    if (!staff) {
      res.status(404).json({ error: 'Staff account not found.' });
      return;
    }
    if (req.body?.role === 'admin' || req.body?.role === 'staff') {
      staff.role = req.body.role;
    }
    if (Array.isArray(req.body?.permissions)) {
      const perms = sanitizePermissions(req.body.permissions);
      staff.permissions = staff.role === 'admin' ? [...ALL_STAFF_PERMISSIONS] : perms;
    }
    if (req.body?.status === 'active' || req.body?.status === 'suspended') {
      staff.status = req.body.status;
    }
    if (typeof req.body?.password === 'string' && req.body.password.length > 0) {
      if (req.body.password.length < 8 || req.body.password.length > 128) {
        res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
        return;
      }
      const updated = hashPassword(req.body.password);
      staff.passwordHash = updated.hash;
      staff.salt = updated.salt;
    }
    staff.updatedAt = new Date().toISOString();
    saveDatabase(db);
    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      'UPDATE_STAFF_ACCOUNT',
      'staff',
      id,
      `Updated ${staff.username} (${staff.role}, ${staff.status})`,
    );
    res.json({ staff: sanitizeStaffAccount(staff) });
  });

  app.delete('/api/admin/staff/:id', requireAuth, requireFullAdmin, (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const db = loadDatabase();
    const target = db.staffAccounts.find((s) => s.id === id);
    if (!target) {
      res.status(404).json({ error: 'Staff account not found.' });
      return;
    }
    if (target.id === req.authUser!.id) {
      res.status(400).json({ error: 'You cannot delete the account you are currently signed in with.' });
      return;
    }
    db.staffAccounts = db.staffAccounts.filter((s) => s.id !== id);
    saveDatabase(db);
    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      'DELETE_STAFF_ACCOUNT',
      'staff',
      id,
      `Removed staff account ${target.username}`,
    );
    res.json({ deleted: true });
  });

  // ---------------- ADMIN / STAFF PORTAL (PERMISSION-ENFORCED) ----------------

  app.get('/api/admin/overview', requireAuth, requireStaffPermission('analytics'), (_req, res) => {
    const db = loadDatabase();
    const validAttempts = db.quizAttempts.filter((a) => !a.invalidated);
    const totalAttempts = validAttempts.length;
    const passedAttempts = validAttempts.filter((a) => a.passed).length;
    const avgQuizScore =
      totalAttempts > 0
        ? Math.round(validAttempts.reduce((sum, a) => sum + a.scorePercent, 0) / totalAttempts)
        : 0;

    const trackEnrollments = {
      healthcare: 0,
      business: 0,
      'computer-science': 0,
    };
    for (const enr of db.enrollments) {
      const course = db.courses.find((c) => c.id === enr.courseId);
      if (course) {
        trackEnrollments[course.track] += 1;
      }
    }

    const visibleUsers = db.users.filter((u) => u.accountStatus !== 'deleted');
    res.json({
      analytics: {
        totalMembers: visibleUsers.length,
        totalCourses: db.courses.length,
        totalQuizzes: db.quizzes.length,
        totalEnrollments: db.enrollments.length,
        totalQuizAttempts: db.quizAttempts.length,
        invalidatedAttempts: db.quizAttempts.filter((a) => a.invalidated).length,
        lockedQuizzesCount: db.quizLocks.filter((l) => l.status === 'locked').length,
        quizPassRate: totalAttempts > 0 ? Math.round((passedAttempts / totalAttempts) * 100) : 0,
        avgQuizScore,
        activeCertificates: db.certificates.filter((c) => c.status === 'active').length,
        revokedCertificates: db.certificates.filter((c) => c.status === 'revoked').length,
        pendingCodingSubmissions: db.codingSubmissions.filter((s) => s.status === 'pending').length,
        openContacts: db.contactSubmissions.filter((m) => m.status !== 'resolved').length,
        emailForwardingConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
        trackEnrollments,
      },
    });
  });

  app.get('/api/admin/members', requireAuth, requireStaffPermission('members'), (_req, res) => {
    const db = loadDatabase();
    const members = db.users
      .filter((u) => u.accountStatus !== 'deleted')
      .map((u) => {
        const lowerEmail = u.email.toLowerCase();
        const seen = new Set<string>();
        const userCerts = db.certificates.filter((c) => {
          const matches =
            c.userId === u.id || (c.recipientEmail && c.recipientEmail.toLowerCase() === lowerEmail);
          if (!matches || seen.has(c.id)) return false;
          seen.add(c.id);
          return true;
        });
        return {
          ...sanitizeUser(u),
          enrollmentsCount: db.enrollments.filter((e) => e.userId === u.id).length,
          certificatesCount: userCerts.filter((c) => c.status === 'active').length,
          certificates: userCerts,
        };
      });
    res.json({ members });
  });

  app.post('/api/admin/members', requireAuth, requireStaffPermission('members'), (req: AuthenticatedRequest, res) => {
    const name = cleanString(req.body?.name, 100);
    const email = cleanString(req.body?.email, 160).toLowerCase();
    const rawStudentId = typeof req.body?.memberNumber === 'string' ? req.body.memberNumber : '';
    const phoneNumber = cleanString(req.body?.phoneNumber, 30);
    const schoolName = cleanString(req.body?.schoolName, 140);
    const districtName = cleanString(req.body?.districtName, 140);
    const rawSections = Array.isArray(req.body?.selectedSections) ? req.body.selectedSections : null;
    const trackRaw = cleanString(req.body?.trackInterest, 40) as ProgramTrack;
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2) {
      res.status(400).json({ error: 'Full name is required (at least 2 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'A valid email address is required.' });
      return;
    }

    const db = loadDatabase();
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'A member account with that email already exists.' });
      return;
    }

    let memberNumber = '';
    if (rawStudentId.trim()) {
      memberNumber = normalizeHeuramaStudentId(rawStudentId);
      if (!isValidHeuramaStudentId(memberNumber)) {
        res.status(400).json({
          error: 'Heurama Student ID must start with HR followed by 2-18 letters, numbers, hyphens, or underscores (e.g. HR2026418).',
        });
        return;
      }
      if (db.users.some((u) => u.memberNumber.toUpperCase() === memberNumber)) {
        res.status(409).json({ error: `Student ID ${memberNumber} is already assigned to another member.` });
        return;
      }
      if (!db.usedMemberNumbers.some((n) => n.toUpperCase() === memberNumber)) {
        db.usedMemberNumbers.push(memberNumber);
      }
    } else {
      memberNumber = generateUniqueNumericMemberId(db.users, db.usedMemberNumbers);
    }

    const filteredSections: ProgramTrack[] = rawSections
      ? (rawSections as unknown[]).filter(
          (s): s is ProgramTrack => typeof s === 'string' && VALID_TRACKS.includes(s as ProgramTrack),
        )
      : [];
    const selectedSections: ProgramTrack[] =
      filteredSections.length > 0
        ? Array.from(new Set(filteredSections))
        : [VALID_TRACKS.includes(trackRaw) ? trackRaw : 'healthcare'];
    const trackInterest: ProgramTrack = selectedSections[0];

    const hasCustomPassword = rawPassword.trim().length >= 8;
    const passwordToHash = hasCustomPassword ? rawPassword.trim() : crypto.randomBytes(24).toString('hex');
    const { hash, salt } = hashPassword(passwordToHash);
    const now = new Date().toISOString();

    const newUser: UserRecord = {
      id: `u-${crypto.randomUUID().slice(0, 12)}`,
      memberNumber,
      name,
      email,
      ...(phoneNumber ? { phoneNumber } : {}),
      ...(schoolName ? { schoolName } : {}),
      ...(districtName ? { districtName } : {}),
      passwordHash: hash,
      salt,
      hasCustomPassword,
      role: 'student',
      permissions: [],
      accountStatus: 'active',
      trackInterest,
      selectedSections,
      dismissedAnnouncementIds: [],
      bio: '',
      createdAt: now,
      updatedAt: now,
    };

    db.users.unshift(newUser);
    saveDatabase(db);
    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      'CREATE_MEMBER',
      'user',
      newUser.id,
      `Created member ${name} (${memberNumber})`,
    );
    broadcastAdminEvent('member-registered', {
      title: 'New member created by admin',
      detail: `${newUser.name} (${newUser.memberNumber}) was added by ${req.authUser!.email}.`,
      actorName: newUser.name,
      actorEmail: newUser.email,
      severity: 'info',
    });
    res.status(201).json({ member: sanitizeUser(newUser) });
  });

  app.patch('/api/admin/members/:id/role', requireAuth, requireFullAdmin, (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const role = cleanString(req.body?.role, 20);
    const reviewNote = cleanString(req.body?.reviewNote, 300);
    const confirmAction = req.body?.confirmAction === true;

    if (!confirmAction || reviewNote.length < 4) {
      res.status(400).json({ error: 'Human review confirmation and a brief review note are required for role changes.' });
      return;
    }
    if (role !== 'student' && role !== 'staff' && role !== 'admin') {
      res.status(400).json({ error: 'Invalid role value. Choose student, staff, or admin.' });
      return;
    }
    const db = loadDatabase();
    const user = db.users.find((u) => u.id === id);
    if (!user) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    if (user.id === req.authUser!.id && role !== 'admin') {
      res.status(400).json({ error: 'You cannot revoke your own Administrator access while signed in with this account.' });
      return;
    }

    let nextPermissions: StaffPermission[] = [];
    if (role === 'admin') {
      nextPermissions = [...ALL_STAFF_PERMISSIONS];
    } else if (role === 'staff') {
      nextPermissions = sanitizePermissions(req.body?.permissions);
      if (nextPermissions.length === 0) {
        res.status(400).json({ error: 'Select at least one Staff / Admin Console section for this staff member.' });
        return;
      }
    } else {
      // Revoking back to Member Only: also remove any secondary staff credential sharing this email
      const lowerEmail = user.email.toLowerCase();
      db.staffAccounts = db.staffAccounts.filter((s) => s.email.toLowerCase() !== lowerEmail);
    }

    user.role = role;
    user.permissions = nextPermissions;
    user.updatedAt = new Date().toISOString();
    saveDatabase(db);
    const permsSummary = role === 'staff' ? ` [${nextPermissions.join(', ')}]` : '';
    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      `SET_ROLE_${role.toUpperCase()}`,
      'user',
      id,
      `${reviewNote}${permsSummary}`,
    );
    res.json({ member: sanitizeUser(user) });
  });

  app.patch('/api/admin/members/:id/status', requireAuth, requireStaffPermission('members'), (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const accountStatus = req.body?.accountStatus === 'suspended' ? 'suspended' : 'active';
    const reviewNote = cleanString(req.body?.reviewNote, 300);
    const confirmAction = req.body?.confirmAction === true;

    if (!confirmAction || reviewNote.length < 4) {
      res.status(400).json({ error: 'Confirmation and review note are required to suspend or reactivate an account.' });
      return;
    }
    const db = loadDatabase();
    const user = db.users.find((u) => u.id === id);
    if (!user) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    user.accountStatus = accountStatus;
    user.suspendedReason = accountStatus === 'suspended' ? reviewNote : undefined;
    user.updatedAt = new Date().toISOString();
    saveDatabase(db);
    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      accountStatus === 'suspended' ? 'SUSPEND_MEMBER' : 'ACTIVATE_MEMBER',
      'user',
      id,
      reviewNote,
    );
    res.json({ member: sanitizeUser(user) });
  });

  app.patch('/api/admin/members/:id/email', requireAuth, requireStaffPermission('members'), (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const newEmail = cleanString(req.body?.newEmail, 160).toLowerCase();
    const reviewNote = cleanString(req.body?.reviewNote, 300);
    const confirmAction = req.body?.confirmAction === true;

    if (!confirmAction || reviewNote.length < 4) {
      res.status(400).json({ error: 'Confirmation and review note are required to change a member email.' });
      return;
    }
    if (!isValidEmail(newEmail)) {
      res.status(400).json({ error: 'Provide a valid email address.' });
      return;
    }
    const db = loadDatabase();
    const user = db.users.find((u) => u.id === id);
    if (!user) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    if (db.users.some((u) => u.id !== id && u.email.toLowerCase() === newEmail)) {
      res.status(409).json({ error: 'Another member is already using that email address.' });
      return;
    }
    const oldEmail = user.email;
    user.email = newEmail;
    user.updatedAt = new Date().toISOString();
    for (const cert of db.certificates) {
      if (cert.userId === id) {
        cert.recipientEmail = newEmail;
      }
    }
    saveDatabase(db);
    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      'CHANGE_MEMBER_EMAIL',
      'user',
      id,
      `${oldEmail} -> ${newEmail} (${reviewNote})`,
    );
    res.json({ member: sanitizeUser(user) });
  });

  app.patch('/api/admin/members/:id/profile', requireAuth, requireStaffPermission('members'), (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const name = cleanString(req.body?.name, 100);
    const schoolName = cleanString(req.body?.schoolName, 140);
    const districtName = cleanString(req.body?.districtName, 140);
    const phoneNumber = cleanString(req.body?.phoneNumber, 30);
    const emailRaw = typeof req.body?.email === 'string' ? cleanString(req.body.email, 160).toLowerCase() : '';
    const regenerateMemberId = req.body?.regenerateMemberId === true;
    const rawMemberNumber = typeof req.body?.memberNumber === 'string' ? req.body.memberNumber : '';
    const trackRaw = cleanString(req.body?.trackInterest, 40) as ProgramTrack;
    const rawSections = Array.isArray(req.body?.selectedSections) ? req.body.selectedSections : null;
    const reviewNote = cleanString(req.body?.reviewNote, 300);
    const confirmAction = req.body?.confirmAction === true;

    if (!confirmAction || reviewNote.length < 4) {
      res.status(400).json({ error: 'Confirmation and review note are required to update member details.' });
      return;
    }
    const db = loadDatabase();
    const user = db.users.find((u) => u.id === id);
    if (!user) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    if (emailRaw && emailRaw !== user.email.toLowerCase()) {
      if (!isValidEmail(emailRaw)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }
      if (db.users.some((u) => u.id !== id && u.email.toLowerCase() === emailRaw)) {
        res.status(409).json({ error: 'Another member account already uses that email address.' });
        return;
      }
      user.email = emailRaw;
      for (const cert of db.certificates) {
        if (cert.userId === id) cert.recipientEmail = emailRaw;
      }
    }

    let nextMemberNumber: string | null = null;
    if (regenerateMemberId) {
      nextMemberNumber = generateUniqueNumericMemberId(db.users, db.usedMemberNumbers);
    } else if (rawMemberNumber.trim()) {
      const normalized = normalizeHeuramaStudentId(rawMemberNumber);
      if (normalized !== user.memberNumber.toUpperCase()) {
        if (!isValidHeuramaStudentId(normalized)) {
          res.status(400).json({
            error: 'Heurama Student ID must start with HR followed by 2-18 letters, numbers, hyphens, or underscores.',
          });
          return;
        }
        if (db.users.some((u) => u.id !== id && u.memberNumber.toUpperCase() === normalized)) {
          res.status(409).json({ error: `Student ID ${normalized} is already assigned to another member.` });
          return;
        }
        nextMemberNumber = normalized;
        if (!db.usedMemberNumbers.some((n) => n.toUpperCase() === normalized)) {
          db.usedMemberNumbers.push(normalized);
        }
      }
    }

    if (nextMemberNumber) {
      const oldMemberNumber = user.memberNumber;
      user.memberNumber = nextMemberNumber;
      for (const cert of db.certificates) {
        if (cert.userId === id) {
          cert.memberNumber = nextMemberNumber;
        }
      }
      for (const lock of db.quizLocks) {
        if (lock.userId === id) {
          if (lock.memberNumber && lock.memberNumber !== nextMemberNumber) {
            lock.previousMemberNumbers = Array.from(
              new Set([...(lock.previousMemberNumbers || []), lock.memberNumber]),
            );
          }
          lock.memberNumber = nextMemberNumber;
        }
      }
      for (const sub of db.codingSubmissions) {
        if (sub.userId === id) {
          sub.memberNumber = nextMemberNumber;
        }
      }
      void oldMemberNumber;
    }

    if (name && name.length >= 2) {
      user.name = name;
      for (const cert of db.certificates) {
        if (cert.userId === id) {
          cert.recipientName = name;
        }
      }
      for (const sub of db.codingSubmissions) {
        if (sub.userId === id) {
          sub.studentName = name;
        }
      }
    }
    if (typeof req.body?.schoolName === 'string') {
      user.schoolName = schoolName || undefined;
    }
    if (typeof req.body?.districtName === 'string') {
      user.districtName = districtName || undefined;
    }
    if (typeof req.body?.phoneNumber === 'string') {
      user.phoneNumber = phoneNumber || undefined;
    }
    if (VALID_TRACKS.includes(trackRaw)) {
      user.trackInterest = trackRaw;
    }
    if (rawSections) {
      const filteredSections: ProgramTrack[] = (rawSections as unknown[]).filter(
        (s): s is ProgramTrack => typeof s === 'string' && VALID_TRACKS.includes(s as ProgramTrack),
      );
      const nextSections: ProgramTrack[] = Array.from(new Set(filteredSections));
      if (nextSections.length > 0) {
        user.selectedSections = nextSections;
        if (!nextSections.includes(user.trackInterest)) {
          user.trackInterest = nextSections[0];
        }
      }
    }
    user.updatedAt = new Date().toISOString();
    saveDatabase(db);
    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      nextMemberNumber ? 'UPDATE_MEMBER_ID_AND_PROFILE' : 'UPDATE_MEMBER_PROFILE',
      'user',
      id,
      nextMemberNumber ? `${reviewNote} (ID: ${nextMemberNumber})` : reviewNote,
    );
    res.json({ member: sanitizeUser(user) });
  });

  app.post('/api/admin/members/:id/reset-password', requireAuth, requireStaffPermission('members'), async (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const reviewNote = cleanString(req.body?.reviewNote, 300);
    const confirmAction = req.body?.confirmAction === true;

    if (!confirmAction || reviewNote.length < 4) {
      res.status(400).json({ error: 'Human review confirmation and a brief review note are required to issue a password reset link.' });
      return;
    }

    const db = loadDatabase();
    const user = db.users.find((u) => u.id === id);
    if (!user) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    if (user.accountStatus === 'suspended') {
      res.status(400).json({ error: 'Reactivate this suspended member before issuing a password reset link.' });
      return;
    }

    const nowMs = Date.now();
    const rawToken = crypto.randomBytes(24).toString('hex');
    const expiresAtIso = new Date(nowMs + 20 * 60_000).toISOString();

    db.passwordResets = db.passwordResets
      .filter((r) => new Date(r.expiresAt).getTime() > nowMs && r.userId !== user.id);
    db.passwordResets.push({
      id: `pwr-${crypto.randomUUID()}`,
      userId: user.id,
      tokenHash: hashResetToken(rawToken),
      expiresAt: expiresAtIso,
      createdAt: new Date(nowMs).toISOString(),
      issuedBy: req.authUser!.email,
    });
    saveDatabase(db);

    const resetPath = `/dashboard?mode=reset&token=${rawToken}`;
    const resetUrl = `${buildSafeAppOrigin(req)}${resetPath}`;
    const emailSent = await sendPasswordResetEmail(user, resetUrl, rawToken, expiresAtIso);

    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      'ADMIN_ISSUE_PASSWORD_RESET',
      'user',
      id,
      `Issued 20-minute single-use password reset token (${reviewNote})`,
    );

    res.json({
      resetToken: rawToken,
      resetPath,
      resetUrl,
      expiresAt: expiresAtIso,
      emailSent,
    });
  });

  app.delete('/api/admin/members/:id', requireAuth, requireStaffPermission('members'), (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const reviewNote = cleanString(req.body?.reviewNote, 300);
    const confirmAction = req.body?.confirmAction === true;
    if (!confirmAction || reviewNote.length < 4) {
      res.status(400).json({ error: 'Human review confirmation and reason are required before removing a member.' });
      return;
    }
    const db = loadDatabase();
    const exists = db.users.some((u) => u.id === id);
    if (!exists) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    db.users = db.users.filter((u) => u.id !== id);
    db.enrollments = db.enrollments.filter((e) => e.userId !== id);
    // All cheating records (invalidated quiz attempts & quizLocks) stay permanently on file with Admin / Staff
    db.quizAttempts = db.quizAttempts.filter((a) => a.userId !== id || Boolean(a.invalidated));
    for (const lock of db.quizLocks) {
      if (lock.userId === id) {
        lock.accountStatusNote = 'Member account removed by Admin (cheating record permanently retained on file)';
        lock.permanentlyRetained = true;
      }
    }
    db.certificates = db.certificates.filter((c) => c.userId !== id);
    saveDatabase(db);
    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      'DELETE_MEMBER',
      'user',
      id,
      `${reviewNote} (Any academic integrity / cheating records kept on file)`,
    );
    res.json({ deleted: true });
  });

  // ---------------- QUIZ LOCKS & PERMANENT CHEATING RECORDS ----------------

  const isSyntheticTestEntry = (name?: string, email?: string) => {
    const cleanName = (name || '').trim();
    const cleanEmail = (email || '').trim();
    return (
      /^(e2e tester|quiz tester|smoke test|verify student|e2e learner|testing student|test student|tester)$/i.test(
        cleanName,
      ) ||
      /^(teststudent@lifevika\.org|(?:e2e|quiz|smoke|verify|demo|testing)[._-][a-z0-9._-]+@example\.(?:com|edu|org)|tester@.*)$/i.test(
        cleanEmail,
      )
    );
  };

  app.get('/api/admin/events', requireAuth, requireStaffPermission(), (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    adminEventClients.add(res);
    res.write(`data: ${JSON.stringify({ type: 'connected', createdAt: new Date().toISOString() })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
        adminEventClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      adminEventClients.delete(res);
    });
  });

  app.get('/api/admin/cheating-alerts', requireAuth, requireStaffPermission(), (_req, res) => {
    const db = loadDatabase();
    const activeLocks = db.quizLocks.filter(
      (l) => l.status === 'locked' && !isSyntheticTestEntry(l.studentName, l.studentEmail),
    );
    const allInvalidated = db.quizAttempts
      .filter((a) => Boolean(a.invalidated))
      .map((a) => {
        const user = db.users.find((u) => u.id === a.userId);
        const lock = db.quizLocks.find((l) => l.userId === a.userId && l.quizId === a.quizId);
        const quiz = db.quizzes.find((q) => q.id === a.quizId);
        const course = db.courses.find((c) => c.id === a.courseId);
        const lesson = course?.lessons.find((l) => l.id === a.lessonId || makeLessonQuizId(course.id, l.id) === a.quizId);
        return {
          id: a.id,
          userId: a.userId,
          memberNumber: user?.memberNumber || lock?.memberNumber || 'Archived',
          studentName: user?.name || lock?.studentName || 'LifeVika Member',
          studentEmail: user?.email || lock?.studentEmail || 'Archived on file',
          schoolName: user?.schoolName || lock?.schoolName,
          quizId: a.quizId,
          quizTitle: quiz?.title || lock?.quizTitle || (lesson ? `Lesson Quiz: ${lesson.title}` : a.quizId),
          scope: a.scope || lock?.scope || (a.quizId.startsWith('lquiz-') ? 'lesson' : 'course'),
          lessonId: a.lessonId || lock?.lessonId || lesson?.id,
          lessonTitle: a.lessonTitle || lock?.lessonTitle || lesson?.title,
          reason: a.invalidationReason || 'Academic integrity violation detected.',
          submittedAt: a.submittedAt,
        };
      })
      .filter((item) => !isSyntheticTestEntry(item.studentName, item.studentEmail));

    const recentInvalidated = allInvalidated.slice(0, 15);

    res.json({
      activeLocks,
      recentInvalidated,
      totalLockedCount: activeLocks.length,
      totalInvalidatedCount: allInvalidated.length,
      activeCertificatesCount: db.certificates.filter((c) => c.status === 'active').length,
      revokedCertificatesCount: db.certificates.filter((c) => c.status === 'revoked').length,
      totalMembersCount: db.users.filter((u) => u.accountStatus !== 'deleted').length,
      pendingCodingCount: db.codingSubmissions.filter((s) => s.status === 'pending').length,
    });
  });

  app.post('/api/admin/sync-external', requireAuth, requireStaffPermission(), (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    let modified = false;
    let addedMembers = 0;
    let addedEnrollments = 0;
    let addedAttempts = 0;
    let addedLocks = 0;
    let addedCerts = 0;

    const externalUidToLocalId = new Map<string, string>();
    const incomingMembers = Array.isArray(req.body?.members) ? req.body.members.slice(0, 500) : [];
    for (const rawMem of incomingMembers) {
      if (!rawMem || typeof rawMem !== 'object') continue;
      const rec = rawMem as Record<string, unknown>;
      const extUid = cleanString(rec.firebaseUid || rec.id, 128);
      const email = cleanString(rec.email, 160).toLowerCase();
      const name = cleanString(rec.name, 100) || 'LifeVika Student';
      if (!email || !isValidEmail(email) || isSyntheticTestEntry(name, email)) continue;

      let existing = db.users.find(
        (u) => (extUid && u.firebaseUid === extUid) || u.email.toLowerCase() === email,
      );
      if (existing) {
        if (extUid && !existing.firebaseUid) {
          existing.firebaseUid = extUid;
          modified = true;
        }
        externalUidToLocalId.set(extUid || existing.id, existing.id);
        if (typeof rec.id === 'string' && rec.id) {
          externalUidToLocalId.set(cleanString(rec.id, 128), existing.id);
        }
        continue;
      }

      if (rec.accountStatus === 'deleted') continue;

      const requestedNum = cleanString(rec.memberNumber, 16).replace(/[^0-9]/g, '');
      const numTaken =
        !requestedNum ||
        requestedNum.length < 4 ||
        db.users.some((u) => u.memberNumber === requestedNum) ||
        db.usedMemberNumbers.includes(requestedNum);
      const memberNumber = numTaken
        ? generateUniqueNumericMemberId(db.users, db.usedMemberNumbers)
        : requestedNum;
      const trackRaw = cleanString(rec.trackInterest, 40) as ProgramTrack;
      const trackInterest: ProgramTrack = VALID_TRACKS.includes(trackRaw) ? trackRaw : 'healthcare';
      const selectedSections = Array.isArray(rec.selectedSections)
        ? (rec.selectedSections as unknown[]).filter(
            (s): s is ProgramTrack => typeof s === 'string' && VALID_TRACKS.includes(s as ProgramTrack),
          )
        : [trackInterest];
      const randomSecret = crypto.randomBytes(24).toString('hex');
      const { hash, salt } = hashPassword(randomSecret);
      const nowIso = new Date().toISOString();
      const safeRole =
        email === SUPPORT_EMAIL.toLowerCase() && rec.role === 'admin'
          ? 'admin'
          : rec.role === 'staff' || rec.role === 'admin'
            ? rec.role
            : 'student';

      const newUser: UserRecord = {
        id: `u-${crypto.randomUUID()}`,
        firebaseUid: extUid || undefined,
        memberNumber,
        name: name.length >= 2 ? name : `${name} Member`,
        email,
        schoolName: cleanString(rec.schoolName, 140) || undefined,
        passwordHash: hash,
        salt,
        hasCustomPassword: false,
        role: safeRole,
        permissions: safeRole === 'admin' ? [...ALL_STAFF_PERMISSIONS] : [],
        accountStatus: rec.accountStatus === 'suspended' ? 'suspended' : 'active',
        trackInterest,
        selectedSections: selectedSections.length > 0 ? selectedSections : [trackInterest],
        dismissedAnnouncementIds: [],
        bio: cleanString(rec.bio, 400),
        createdAt: cleanString(rec.createdAt, 60) || nowIso,
        updatedAt: cleanString(rec.updatedAt, 60) || nowIso,
      };
      db.users.push(newUser);
      externalUidToLocalId.set(extUid || newUser.id, newUser.id);
      if (typeof rec.id === 'string' && rec.id) {
        externalUidToLocalId.set(cleanString(rec.id, 128), newUser.id);
      }
      addedMembers += 1;
      modified = true;
    }

    const resolveLocalUser = (rawUid: unknown): UserRecord | undefined => {
      const extId = cleanString(rawUid, 128);
      if (!extId) return undefined;
      const mappedId = externalUidToLocalId.get(extId);
      if (mappedId) {
        return db.users.find((u) => u.id === mappedId);
      }
      return db.users.find((u) => u.id === extId || u.firebaseUid === extId);
    };

    const incomingEnrollments = Array.isArray(req.body?.enrollments) ? req.body.enrollments.slice(0, 1500) : [];
    for (const rawEnr of incomingEnrollments) {
      if (!rawEnr || typeof rawEnr !== 'object') continue;
      const rec = rawEnr as Record<string, unknown>;
      const targetUser = resolveLocalUser(rec.userId);
      const courseId = cleanString(rec.courseId, 100);
      const course = db.courses.find((c) => c.id === courseId);
      if (!targetUser || !course) continue;

      const validLessonIds = new Set(course.lessons.map((l) => l.id));
      const validCodingIds = new Set(
        course.lessons.map((l) => l.codingExercise?.id).filter((id): id is string => Boolean(id)),
      );
      const lessonsCompleted = Array.isArray(rec.completedLessonIds)
        ? (rec.completedLessonIds as unknown[]).filter(
            (id): id is string => typeof id === 'string' && validLessonIds.has(id),
          )
        : [];
      const quizzesCompleted = Array.isArray(rec.completedLessonQuizIds)
        ? (rec.completedLessonQuizIds as unknown[]).filter(
            (id): id is string => typeof id === 'string' && validLessonIds.has(id),
          )
        : [];
      const codingCompleted = Array.isArray(rec.completedCodingIds)
        ? (rec.completedCodingIds as unknown[]).filter(
            (id): id is string => typeof id === 'string' && validCodingIds.has(id),
          )
        : [];

      let existing = db.enrollments.find((e) => e.userId === targetUser.id && e.courseId === courseId);
      const nowIso = new Date().toISOString();
      if (!existing) {
        db.enrollments.push({
          id: `enr-${crypto.randomInt(100000, 999999)}`,
          userId: targetUser.id,
          courseId,
          enrolledAt: cleanString(rec.enrolledAt, 60) || nowIso,
          completedLessonIds: Array.from(new Set(lessonsCompleted)),
          completedLessonQuizIds: Array.from(new Set(quizzesCompleted)),
          completedCodingIds: Array.from(new Set(codingCompleted)),
          lastAccessedAt: cleanString(rec.lastAccessedAt, 60) || nowIso,
        });
        addedEnrollments += 1;
        modified = true;
      } else {
        const mergedLessons = Array.from(new Set([...existing.completedLessonIds, ...lessonsCompleted]));
        const mergedQuizzes = Array.from(new Set([...(existing.completedLessonQuizIds || []), ...quizzesCompleted]));
        const mergedCoding = Array.from(new Set([...(existing.completedCodingIds || []), ...codingCompleted]));
        if (
          mergedLessons.length !== existing.completedLessonIds.length ||
          mergedQuizzes.length !== (existing.completedLessonQuizIds || []).length ||
          mergedCoding.length !== (existing.completedCodingIds || []).length
        ) {
          existing.completedLessonIds = mergedLessons;
          existing.completedLessonQuizIds = mergedQuizzes;
          existing.completedCodingIds = mergedCoding;
          existing.lastAccessedAt = nowIso;
          modified = true;
        }
      }
    }

    const incomingAttempts = Array.isArray(req.body?.quizAttempts) ? req.body.quizAttempts.slice(0, 2000) : [];
    for (const rawAtt of incomingAttempts) {
      if (!rawAtt || typeof rawAtt !== 'object') continue;
      const rec = rawAtt as Record<string, unknown>;
      const targetUser = resolveLocalUser(rec.userId);
      const id = cleanString(rec.id, 100);
      const quizId = cleanString(rec.quizId, 100);
      const courseId = cleanString(rec.courseId, 100);
      if (!targetUser || !id || !quizId || !courseId) continue;
      if (isSyntheticTestEntry(targetUser.name, targetUser.email)) continue;
      if (db.quizAttempts.some((a) => a.id === id)) continue;
      if (!db.courses.some((c) => c.id === courseId)) continue;

      const scorePercent = Math.max(0, Math.min(100, Math.round(Number(rec.scorePercent || 0))));
      const totalCount = Math.max(0, Math.min(100, Math.round(Number(rec.totalCount || 0))));
      const correctCount = Math.max(0, Math.min(totalCount || 100, Math.round(Number(rec.correctCount || 0))));
      const invalidated = Boolean(rec.invalidated);
      const breakdown = sanitizeBreakdown(rec.breakdown);

      db.quizAttempts.unshift({
        id,
        userId: targetUser.id,
        quizId,
        quizTitle: cleanString(rec.quizTitle, 200) || undefined,
        courseId,
        scope: rec.scope === 'lesson' ? 'lesson' : 'course',
        lessonId: cleanString(rec.lessonId, 100) || undefined,
        lessonTitle: cleanString(rec.lessonTitle, 200) || undefined,
        scorePercent,
        correctCount,
        totalCount,
        passed: !invalidated && Boolean(rec.passed),
        invalidated,
        invalidationReason: cleanString(rec.invalidationReason, 300) || undefined,
        answers: [],
        breakdown: breakdown.length > 0 ? breakdown : undefined,
        submittedAt: cleanString(rec.submittedAt, 60) || new Date().toISOString(),
      });
      addedAttempts += 1;
      modified = true;
    }

    const incomingLocks = Array.isArray(req.body?.quizLocks) ? req.body.quizLocks.slice(0, 1000) : [];
    for (const rawLock of incomingLocks) {
      if (!rawLock || typeof rawLock !== 'object') continue;
      const rec = rawLock as Record<string, unknown>;
      const targetUser = resolveLocalUser(rec.userId);
      const id = cleanString(rec.id, 100);
      const quizId = cleanString(rec.quizId, 100);
      const courseId = cleanString(rec.courseId, 100);
      if (!targetUser || !id || !quizId || !courseId) continue;
      if (isSyntheticTestEntry(targetUser.name, targetUser.email)) continue;
      if (cleanString(rec.unlockNote, 100).toLowerCase() === 'test') continue;

      const lockCount = Math.max(1, Math.min(1000, Math.round(Number(rec.lockCount || 1))));
      const existingLock = db.quizLocks.find(
        (l) => l.id === id || (l.userId === targetUser.id && l.quizId === quizId),
      );
      const incomingStatus = rec.status === 'unlocked' ? 'unlocked' : 'locked';

      if (!existingLock) {
        db.quizLocks.unshift({
          id,
          userId: targetUser.id,
          memberNumber: targetUser.memberNumber,
          studentName: targetUser.name,
          studentEmail: targetUser.email,
          schoolName: targetUser.schoolName,
          quizId,
          quizTitle: cleanString(rec.quizTitle, 200) || 'LifeVika Assessment',
          courseId,
          scope: rec.scope === 'lesson' ? 'lesson' : 'course',
          lessonId: cleanString(rec.lessonId, 100) || undefined,
          lessonTitle: cleanString(rec.lessonTitle, 200) || undefined,
          reason: cleanString(rec.reason, 400) || 'Academic integrity violation recorded.',
          lockCount,
          status: incomingStatus,
          lockedAt: cleanString(rec.lockedAt, 60) || new Date().toISOString(),
          adminNotifiedByEmail: true,
          schoolTeamNotified: true,
          unlockedAt: incomingStatus === 'unlocked' ? cleanString(rec.unlockedAt, 60) || undefined : undefined,
          unlockedBy: incomingStatus === 'unlocked' ? cleanString(rec.unlockedBy, 160) || undefined : undefined,
          unlockNote: incomingStatus === 'unlocked' ? cleanString(rec.unlockNote, 400) || undefined : undefined,
          permanentlyRetained: true,
        });
        addedLocks += 1;
        modified = true;
      } else if (existingLock.status === 'unlocked' && incomingStatus === 'locked' && lockCount > existingLock.lockCount) {
        existingLock.status = 'locked';
        existingLock.lockCount = lockCount;
        existingLock.reason = cleanString(rec.reason, 400) || existingLock.reason;
        existingLock.lockedAt = cleanString(rec.lockedAt, 60) || existingLock.lockedAt;
        modified = true;
      } else if (existingLock.status === 'locked' && incomingStatus === 'unlocked' && rec.unlockedAt) {
        existingLock.status = 'unlocked';
        existingLock.unlockedAt = cleanString(rec.unlockedAt, 60);
        existingLock.unlockedBy = cleanString(rec.unlockedBy, 160) || existingLock.unlockedBy;
        existingLock.unlockNote = cleanString(rec.unlockNote, 400) || existingLock.unlockNote;
        modified = true;
      }
    }

    const incomingCerts = Array.isArray(req.body?.certificates) ? req.body.certificates.slice(0, 1000) : [];
    for (const rawCert of incomingCerts) {
      if (!rawCert || typeof rawCert !== 'object') continue;
      const rec = rawCert as Record<string, unknown>;
      const targetUser = resolveLocalUser(rec.userId);
      const certId = cleanString(rec.id, 64).replace(/^#+/, '').toUpperCase();
      const courseId = cleanString(rec.courseId, 100);
      const course = db.courses.find((c) => c.id === courseId);
      if (!targetUser || !certId || !isValidCertificateIdFormat(certId) || !course) continue;
      if (isSyntheticTestEntry(targetUser.name, targetUser.email)) continue;

      const existing = db.certificates.find((c) => c.id.toUpperCase() === certId);
      if (existing) continue;

      const status = rec.status === 'revoked' ? 'revoked' : 'active';
      db.certificates.unshift({
        id: certId,
        userId: targetUser.id,
        memberNumber: targetUser.memberNumber,
        recipientName: targetUser.name,
        recipientEmail: targetUser.email,
        courseId: course.id,
        courseTitle: course.title,
        track: course.track,
        quizScorePercent: Math.max(0, Math.min(100, Math.round(Number(rec.quizScorePercent || 100)))),
        issuedAt: cleanString(rec.issuedAt, 60) || new Date().toISOString(),
        status,
        revokedReason: status === 'revoked' ? cleanString(rec.revokedReason, 300) || undefined : undefined,
      });
      addedCerts += 1;
      modified = true;
    }

    for (const enr of db.enrollments) {
      const targetUser = db.users.find((u) => u.id === enr.userId);
      if (targetUser && !isSyntheticTestEntry(targetUser.name, targetUser.email)) {
        if (tryAutoIssueCertificate(db, targetUser.id, enr.courseId, targetUser)) {
          addedCerts += 1;
          modified = true;
        }
      }
    }

    if (modified) {
      saveDatabase(db);
    }

    res.json({
      synced: true,
      addedMembers,
      addedEnrollments,
      addedAttempts,
      addedLocks,
      addedCerts,
    });
  });

  app.get('/api/admin/quiz-locks', requireAuth, requireStaffPermission('quiz-locks'), (_req, res) => {
    const db = loadDatabase();
    const visibleLocks = db.quizLocks.filter((l) => !isSyntheticTestEntry(l.studentName, l.studentEmail));
    const invalidatedAttempts = db.quizAttempts
      .filter((a) => Boolean(a.invalidated))
      .map((a) => {
        const user = db.users.find((u) => u.id === a.userId);
        const lock = db.quizLocks.find((l) => l.userId === a.userId && l.quizId === a.quizId);
        const quiz = db.quizzes.find((q) => q.id === a.quizId);
        const course = db.courses.find((c) => c.id === a.courseId);
        const lesson = course?.lessons.find((l) => l.id === a.lessonId || makeLessonQuizId(course.id, l.id) === a.quizId);
        const resolvedTitle =
          quiz?.title ||
          lock?.quizTitle ||
          (lesson ? `Lesson Quiz: ${lesson.title}` : a.quizId);
        return {
          id: a.id,
          userId: a.userId,
          memberNumber: user?.memberNumber || lock?.memberNumber || 'Archived',
          studentName: user?.name || lock?.studentName || 'LifeVika Member',
          studentEmail: user?.email || lock?.studentEmail || 'Archived on file',
          schoolName: user?.schoolName || lock?.schoolName,
          quizId: a.quizId,
          quizTitle: resolvedTitle,
          scope: a.scope || lock?.scope || (a.quizId.startsWith('lquiz-') ? 'lesson' : 'course'),
          lessonId: a.lessonId || lock?.lessonId || lesson?.id,
          lessonTitle: a.lessonTitle || lock?.lessonTitle || lesson?.title,
          reason: a.invalidationReason || 'Academic integrity violation detected.',
          submittedAt: a.submittedAt,
        };
      })
      .filter((item) => !isSyntheticTestEntry(item.studentName, item.studentEmail));

    res.json({
      quizLocks: visibleLocks,
      invalidatedAttempts,
      permanentRetentionPolicy: true,
      emailForwardingConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
      supportEmail: SUPPORT_EMAIL,
    });
  });

  app.patch('/api/admin/quiz-locks/:id/unlock', requireAuth, requireStaffPermission('quiz-locks'), (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const confirmAction = req.body?.confirmAction === true;
    const reviewNote = cleanString(req.body?.reviewNote, 300);

    if (!confirmAction || reviewNote.length < 4) {
      res.status(400).json({ error: 'Human review confirmation and note are required to unlock a quiz.' });
      return;
    }

    const db = loadDatabase();
    const lock = db.quizLocks.find((l) => l.id === id);
    if (!lock) {
      res.status(404).json({ error: 'Quiz lock record not found.' });
      return;
    }

    lock.status = 'unlocked';
    lock.unlockedAt = new Date().toISOString();
    lock.unlockedBy = req.authUser!.email;
    lock.unlockNote = reviewNote;
    saveDatabase(db);

    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      'UNLOCK_QUIZ',
      'quizLock',
      id,
      `Unlocked ${lock.quizTitle} for ${lock.studentEmail} (${reviewNote})`,
    );
    res.json({ quizLock: lock });
  });

  app.delete('/api/admin/quiz-locks/:id', requireAuth, requireFullAdmin, (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const confirmAction = req.body?.confirmAction === true;
    const reviewNote = cleanString(req.body?.reviewNote, 300);

    if (!confirmAction || reviewNote.length < 4) {
      res.status(400).json({ error: 'Human review confirmation and note are required to remove a quiz lock record.' });
      return;
    }

    const db = loadDatabase();
    const lock = db.quizLocks.find((l) => l.id === id);
    if (!lock) {
      res.status(404).json({ error: 'Quiz lock record not found.' });
      return;
    }

    db.quizLocks = db.quizLocks.filter((l) => l.id !== id);
    db.quizAttempts = db.quizAttempts.filter(
      (a) => !(a.invalidated && a.userId === lock.userId && a.quizId === lock.quizId),
    );
    saveDatabase(db);

    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      'REMOVE_TEST_OR_ERRONEOUS_LOCK',
      'quizLock',
      id,
      `Removed quiz lock for ${lock.quizTitle} (${lock.studentEmail}) — ${reviewNote}`,
    );
    res.json({ deleted: true, id });
  });

  // ---------------- COURSES & QUIZZES ADMIN ----------------

  app.get('/api/admin/coding-submissions', requireAuth, requireStaffPermission('coding'), (_req, res) => {
    const db = loadDatabase();
    res.json({ codingSubmissions: db.codingSubmissions });
  });

  app.patch('/api/admin/coding-submissions/:id/grade', requireAuth, requireStaffPermission('coding'), (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const status = req.body?.status;
    const scorePercent = Number(req.body?.scorePercent);
    const adminFeedback = cleanString(req.body?.adminFeedback, 1000);
    const reviewNote = cleanString(req.body?.reviewNote, 500);

    if (status !== 'passed' && status !== 'revision_requested') {
      res.status(400).json({ error: 'Grade status must be "passed" or "revision_requested".' });
      return;
    }
    if (!Number.isFinite(scorePercent) || scorePercent < 0 || scorePercent > 100) {
      res.status(400).json({ error: 'Score percentage must be between 0 and 100.' });
      return;
    }
    if (req.body?.confirmAction !== true) {
      res.status(400).json({ error: 'Explicit human review confirmation is required to finalize a coding grade.' });
      return;
    }

    const db = loadDatabase();
    const sub = db.codingSubmissions.find((s) => s.id === id);
    if (!sub) {
      res.status(404).json({ error: 'Coding submission not found.' });
      return;
    }

    const now = new Date().toISOString();
    sub.status = status;
    sub.scorePercent = Math.round(scorePercent);
    sub.adminFeedback =
      adminFeedback ||
      (status === 'passed'
        ? 'Approved by LifeVika Administrator. Coding standards and edge-case checks satisfied.'
        : 'Revision requested by Administrator. Review rubric feedback and resubmit.');
    sub.gradedBy = req.authUser!.email;
    sub.gradedAt = now;

    const enrollment = db.enrollments.find((e) => e.userId === sub.userId && e.courseId === sub.courseId);
    if (enrollment) {
      if (status === 'passed') {
        if (!enrollment.completedCodingIds.includes(sub.exerciseId)) {
          enrollment.completedCodingIds.push(sub.exerciseId);
        }
      } else {
        enrollment.completedCodingIds = enrollment.completedCodingIds.filter((eid) => eid !== sub.exerciseId);
      }
      enrollment.lastAccessedAt = now;
    }

    let autoIssuedCertificate: Certificate | null = null;
    if (status === 'passed') {
      const targetUser = db.users.find((u) => u.id === sub.userId);
      autoIssuedCertificate = tryAutoIssueCertificate(db, sub.userId, sub.courseId, {
        name: targetUser?.name || sub.studentName,
        email: targetUser?.email || sub.studentEmail,
        memberNumber: targetUser?.memberNumber || sub.memberNumber,
      });
    }

    saveDatabase(db);
    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      status === 'passed' ? 'APPROVE_CODING_SUBMISSION' : 'REQUEST_CODING_REVISION',
      'coding_submission',
      sub.id,
      reviewNote || `Graded ${sub.exerciseTitle} for ${sub.studentEmail}: ${status} (${sub.scorePercent}%)`,
    );
    res.json({ submission: sub, autoIssuedCertificate });
  });

  app.get('/api/admin/courses', requireAuth, requireStaffPermission('courses'), (_req, res) => {
    const db = loadDatabase();
    res.json({ courses: db.courses });
  });

  app.post('/api/admin/courses', requireAuth, requireStaffPermission('courses'), (req: AuthenticatedRequest, res) => {
    const title = cleanString(req.body?.title, 140);
    const track = cleanString(req.body?.track, 40) as ProgramTrack;
    const level = cleanString(req.body?.level, 30);
    const description = cleanString(req.body?.description, 800);
    const estimatedHours = Number(req.body?.estimatedHours) || 3;
    const imageUrl = cleanString(req.body?.imageUrl, 300);

    if (title.length < 3 || !VALID_TRACKS.includes(track) || description.length < 10) {
      res.status(400).json({ error: 'Course title, valid track, and description are required.' });
      return;
    }
    if (!isSafeImageUrl(imageUrl)) {
      res.status(400).json({ error: 'Invalid course image URL.' });
      return;
    }

    const db = loadDatabase();
    const courseId = `course-${crypto.randomInt(100000, 999999)}`;
    const quizId = `quiz-${crypto.randomInt(100000, 999999)}`;
    const slugBase = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 70);
    const slug = `${slugBase}-${crypto.randomInt(100, 999)}`;

    const lessonsInput = Array.isArray(req.body?.lessons) ? req.body.lessons.slice(0, 30) : [];
    const lessons =
      lessonsInput.length > 0
        ? lessonsInput.map((l: Record<string, unknown>, idx: number) => ({
            id: cleanString(l.id, 60) || `les-${crypto.randomInt(100000, 999999)}`,
            title: cleanString(l.title, 120) || `Lesson ${idx + 1}`,
            durationMinutes: Math.max(45, Math.min(60, Number(l.durationMinutes) || 50)),
            summary: cleanString(l.summary, 300) || 'Structured LifeVika lesson module.',
            contentSections:
              Array.isArray(l.contentSections) && l.contentSections.length > 0
                ? (l.contentSections as Array<Record<string, unknown>>).slice(0, 8).map((s) => ({
                    heading: cleanString(s.heading, 120) || 'Core Concept',
                    body: cleanString(s.body, 3000) || '',
                    keyTakeaway: cleanString(s.keyTakeaway, 300) || undefined,
                  }))
                : [
                    {
                      heading: cleanString(l.title, 120) || 'Lesson Overview',
                      body: cleanString(l.summary, 2000) || 'Core educational content.',
                    },
                  ],
          }))
        : [
            {
              id: `les-${crypto.randomInt(100000, 999999)}`,
              title: 'Introduction & Core Concepts',
              durationMinutes: 45,
              summary: 'Foundational concepts and applied practice.',
              contentSections: [
                {
                  heading: 'Overview',
                  body: description,
                },
              ],
            },
          ];

    const newCourse: Course = {
      id: courseId,
      slug,
      title,
      track,
      level: level === 'Intermediate' || level === 'Advanced' ? level : 'Beginner',
      estimatedHours: Math.max(1, Math.min(80, estimatedHours)),
      description,
      outcomes: Array.isArray(req.body?.outcomes)
        ? (req.body.outcomes as unknown[]).map((o) => cleanString(o, 200)).filter(Boolean).slice(0, 8)
        : ['Apply core principles in guided exercises'],
      imageUrl,
      quizId,
      lessons,
      published: req.body?.published !== false,
      createdAt: new Date().toISOString(),
    };

    const defaultQuiz: Quiz = {
      id: quizId,
      courseId,
      track,
      title: `${title} Assessment`,
      passingScore: 70,
      published: true,
      questions: [
        {
          id: `q-${crypto.randomInt(100000, 999999)}`,
          prompt: `Which statement best summarizes the focus of ${title}?`,
          options: [
            description.slice(0, 120),
            'Unrelated general trivia',
            'Bypassing structured practice',
            'None of the above',
          ],
          correctIndex: 0,
          explanation: `This course focuses on: ${description.slice(0, 180)}`,
        },
      ],
    };

    db.courses.push(newCourse);
    db.quizzes.push(defaultQuiz);
    saveDatabase(db);
    recordAudit(req.authUser!.id, req.authUser!.email, 'CREATE_COURSE', 'course', courseId, `Created course: ${title}`);
    res.status(201).json({ course: newCourse, quiz: defaultQuiz });
  });

  app.put('/api/admin/courses/:id', requireAuth, requireStaffPermission('courses'), (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const db = loadDatabase();
    const course = db.courses.find((c) => c.id === id);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const title = cleanString(req.body?.title, 140);
    const description = cleanString(req.body?.description, 800);
    const track = cleanString(req.body?.track, 40) as ProgramTrack;
    const level = cleanString(req.body?.level, 30);

    if (title) course.title = title;
    if (description) course.description = description;
    if (VALID_TRACKS.includes(track)) course.track = track;
    if (level === 'Beginner' || level === 'Intermediate' || level === 'Advanced') course.level = level;
    if (typeof req.body?.published === 'boolean') course.published = req.body.published;
    if (typeof req.body?.estimatedHours === 'number') {
      course.estimatedHours = Math.max(1, Math.min(80, req.body.estimatedHours));
    }
    if (Array.isArray(req.body?.lessons) && req.body.lessons.length > 0) {
      course.lessons = (req.body.lessons as Array<Record<string, unknown>>).slice(0, 30).map((l, idx) => ({
        id: cleanString(l.id, 60) || `les-${crypto.randomInt(100000, 999999)}`,
        title: cleanString(l.title, 120) || `Lesson ${idx + 1}`,
        durationMinutes: Math.max(45, Math.min(60, Number(l.durationMinutes) || 50)),
        summary: cleanString(l.summary, 300) || '',
        contentSections: Array.isArray(l.contentSections)
          ? (l.contentSections as Array<Record<string, unknown>>).slice(0, 8).map((s) => ({
              heading: cleanString(s.heading, 120) || 'Section',
              body: cleanString(s.body, 3000) || '',
              keyTakeaway: cleanString(s.keyTakeaway, 300) || undefined,
            }))
          : [],
      }));
    }

    saveDatabase(db);
    recordAudit(req.authUser!.id, req.authUser!.email, 'UPDATE_COURSE', 'course', id, `Updated course: ${course.title}`);
    res.json({ course });
  });

  app.delete('/api/admin/courses/:id', requireAuth, requireStaffPermission('courses'), (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const confirmAction = req.body?.confirmAction === true;
    const reviewNote = cleanString(req.body?.reviewNote, 300);
    if (!confirmAction || reviewNote.length < 4) {
      res.status(400).json({ error: 'Human review confirmation and reason are required to delete a course.' });
      return;
    }
    const db = loadDatabase();
    const course = db.courses.find((c) => c.id === id);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    db.courses = db.courses.filter((c) => c.id !== id);
    db.quizzes = db.quizzes.filter((q) => q.courseId !== id);
    saveDatabase(db);
    recordAudit(req.authUser!.id, req.authUser!.email, 'DELETE_COURSE', 'course', id, reviewNote);
    res.json({ deleted: true });
  });

  app.get('/api/admin/quizzes', requireAuth, requireStaffPermission('quizzes'), (_req, res) => {
    const db = loadDatabase();
    res.json({ quizzes: db.quizzes });
  });

  app.post('/api/admin/quizzes', requireAuth, requireStaffPermission('quizzes'), (req: AuthenticatedRequest, res) => {
    const courseId = cleanString(req.body?.courseId, 100);
    const title = cleanString(req.body?.title, 140);
    const passingScore = Math.max(50, Math.min(100, Number(req.body?.passingScore) || 70));
    const questionsRaw = Array.isArray(req.body?.questions) ? req.body.questions.slice(0, 30) : [];

    const db = loadDatabase();
    const course = db.courses.find((c) => c.id === courseId);
    if (!course || title.length < 3 || questionsRaw.length === 0) {
      res.status(400).json({ error: 'Valid course, title, and at least one question are required.' });
      return;
    }

    const questions = (questionsRaw as Array<Record<string, unknown>>).map((q, idx) => {
      const options = Array.isArray(q.options)
        ? (q.options as unknown[]).map((o) => cleanString(o, 250)).filter(Boolean).slice(0, 6)
        : ['Option A', 'Option B'];
      const correctIndex = Math.max(0, Math.min(options.length - 1, Number(q.correctIndex) || 0));
      return {
        id: cleanString(q.id, 60) || `q-${crypto.randomInt(100000, 999999)}`,
        prompt: cleanString(q.prompt, 400) || `Question ${idx + 1}`,
        options,
        correctIndex,
        explanation: cleanString(q.explanation, 500) || 'Reviewed by LifeVika curriculum staff.',
        source: cleanString(q.source, 200) || undefined,
      };
    });

    const newQuiz: Quiz = {
      id: `quiz-${crypto.randomInt(100000, 999999)}`,
      courseId,
      track: course.track,
      title,
      passingScore,
      questions,
      published: true,
    };

    db.quizzes.push(newQuiz);
    course.quizId = newQuiz.id;
    saveDatabase(db);
    recordAudit(req.authUser!.id, req.authUser!.email, 'CREATE_QUIZ', 'quiz', newQuiz.id, `Created quiz: ${title}`);
    res.status(201).json({ quiz: newQuiz });
  });

  app.put('/api/admin/quizzes/:id', requireAuth, requireStaffPermission('quizzes'), (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const db = loadDatabase();
    const quiz = db.quizzes.find((q) => q.id === id);
    if (!quiz) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }
    const title = cleanString(req.body?.title, 140);
    if (title) quiz.title = title;
    if (typeof req.body?.passingScore === 'number') {
      quiz.passingScore = Math.max(50, Math.min(100, req.body.passingScore));
    }
    if (typeof req.body?.published === 'boolean') {
      quiz.published = req.body.published;
    }
    if (Array.isArray(req.body?.questions) && req.body.questions.length > 0) {
      quiz.questions = (req.body.questions as Array<Record<string, unknown>>).slice(0, 30).map((q, idx) => {
        const options = Array.isArray(q.options)
          ? (q.options as unknown[]).map((o) => cleanString(o, 250)).filter(Boolean).slice(0, 6)
          : ['Option A', 'Option B'];
        const correctIndex = Math.max(0, Math.min(options.length - 1, Number(q.correctIndex) || 0));
        return {
          id: cleanString(q.id, 60) || `q-${crypto.randomInt(100000, 999999)}`,
          prompt: cleanString(q.prompt, 400) || `Question ${idx + 1}`,
          options,
          correctIndex,
          explanation: cleanString(q.explanation, 500) || '',
          source: cleanString(q.source, 200) || undefined,
        };
      });
    }
    saveDatabase(db);
    recordAudit(req.authUser!.id, req.authUser!.email, 'UPDATE_QUIZ', 'quiz', id, `Updated quiz: ${quiz.title}`);
    res.json({ quiz });
  });

  app.get('/api/admin/certificates', requireAuth, requireStaffPermission('certificates'), (_req, res) => {
    const db = loadDatabase();
    res.json({ certificates: db.certificates });
  });

  app.patch('/api/admin/certificates/:id/revoke', requireAuth, requireStaffPermission('certificates'), (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 80);
    const confirmAction = req.body?.confirmAction === true;
    const reviewNote = cleanString(req.body?.reviewNote, 300);
    const nextStatus = req.body?.status === 'active' ? 'active' : 'revoked';

    if (!confirmAction || reviewNote.length < 4) {
      res.status(400).json({ error: 'Human review confirmation and reason are required for certificate status changes.' });
      return;
    }

    const db = loadDatabase();
    const cert = db.certificates.find((c) => c.id === id);
    if (!cert) {
      res.status(404).json({ error: 'Certificate not found.' });
      return;
    }
    cert.status = nextStatus;
    cert.revokedReason = nextStatus === 'revoked' ? reviewNote : undefined;
    saveDatabase(db);
    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      nextStatus === 'revoked' ? 'SUSPEND_CERTIFICATE' : 'RESTORE_CERTIFICATE',
      'certificate',
      id,
      reviewNote,
    );
    res.json({ certificate: cert });
  });

  app.get('/api/admin/manual-certificates', requireAuth, requireStaffPermission('certificates'), (_req, res) => {
    const db = loadDatabase();
    res.json({ manualCertificates: db.manualCertificates || [] });
  });

  app.post('/api/admin/manual-certificates', requireAuth, requireStaffPermission('certificates'), (req: AuthenticatedRequest, res) => {
    const rawId = cleanString(req.body?.id, 64);
    const id = normalizeCertificateId(rawId);
    const recipientName = cleanString(req.body?.recipientName, 100);
    const recipientEmailRaw = cleanString(req.body?.recipientEmail, 160).toLowerCase();
    const recipientPhone = cleanString(req.body?.recipientPhone, 30);
    const dateIssuedLabel = cleanString(req.body?.dateIssuedLabel, 64);
    const note = cleanString(req.body?.note, 200);
    const status: 'active' | 'revoked' = req.body?.status === 'revoked' ? 'revoked' : 'active';

    if (!isValidCertificateIdFormat(id)) {
      res.status(400).json({ error: 'Certificate ID must be 3-64 characters using letters, numbers, hyphens, or underscores.' });
      return;
    }
    if (recipientName.length < 2) {
      res.status(400).json({ error: 'Recipient name is required (at least 2 characters).' });
      return;
    }
    if (recipientEmailRaw && !isValidEmail(recipientEmailRaw)) {
      res.status(400).json({ error: 'Please enter a valid email address or leave email blank.' });
      return;
    }
    if (dateIssuedLabel.length < 1) {
      res.status(400).json({ error: 'Date issued is required.' });
      return;
    }

    const db = loadDatabase();
    if (!Array.isArray(db.manualCertificates)) {
      db.manualCertificates = [];
    }
    if (!Array.isArray(db.usedCertificateIds)) {
      db.usedCertificateIds = [];
    }
    if (db.certificates.some((c) => c.id.toUpperCase() === id)) {
      res.status(409).json({
        error: `Certificate ID ${id} is already assigned to an issued student certificate. Use a unique ID.`,
      });
      return;
    }
    const now = new Date().toISOString();
    const existingIdx = db.manualCertificates.findIndex((m) => m.id.toUpperCase() === id);
    const record: ManualCertificateRecord = {
      id,
      recipientName,
      ...(recipientEmailRaw ? { recipientEmail: recipientEmailRaw } : {}),
      ...(recipientPhone ? { recipientPhone } : {}),
      dateIssuedLabel,
      ...(note ? { note } : {}),
      status,
      createdBy: req.authUser!.email,
      createdAt: existingIdx >= 0 ? db.manualCertificates[existingIdx].createdAt : now,
      updatedAt: now,
    };

    if (existingIdx >= 0) {
      db.manualCertificates[existingIdx] = record;
    } else {
      db.manualCertificates.unshift(record);
    }
    if (!db.usedCertificateIds.some((used) => used.toUpperCase() === id)) {
      db.usedCertificateIds.push(id);
    }
    saveDatabase(db);
    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      existingIdx >= 0 ? 'UPDATE_MANUAL_CERTIFICATE' : 'STORE_MANUAL_CERTIFICATE',
      'manual_certificate',
      id,
      `${recipientName} (${status})`,
    );
    res.status(existingIdx >= 0 ? 200 : 201).json({ manualCertificate: record });
  });

  app.patch('/api/admin/manual-certificates/:id/status', requireAuth, requireStaffPermission('certificates'), (req: AuthenticatedRequest, res) => {
    const id = normalizeCertificateId(cleanString(req.params.id, 64));
    const status: 'active' | 'revoked' = req.body?.status === 'revoked' ? 'revoked' : 'active';
    const db = loadDatabase();
    if (!Array.isArray(db.manualCertificates)) {
      db.manualCertificates = [];
    }
    const record = db.manualCertificates.find((m) => m.id.toUpperCase() === id);
    if (!record) {
      res.status(404).json({ error: 'Stored certificate record not found.' });
      return;
    }
    record.status = status;
    record.updatedAt = new Date().toISOString();
    saveDatabase(db);
    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      status === 'revoked' ? 'INVALIDATE_MANUAL_CERTIFICATE' : 'VALIDATE_MANUAL_CERTIFICATE',
      'manual_certificate',
      id,
      `Set stored certificate ${id} to ${status}`,
    );
    res.json({ manualCertificate: record });
  });

  app.delete('/api/admin/manual-certificates/:id', requireAuth, requireFullAdmin, (req: AuthenticatedRequest, res) => {
    const id = normalizeCertificateId(cleanString(req.params.id, 64));
    const db = loadDatabase();
    if (!Array.isArray(db.manualCertificates)) {
      db.manualCertificates = [];
    }
    const before = db.manualCertificates.length;
    db.manualCertificates = db.manualCertificates.filter((m) => m.id.toUpperCase() !== id);
    if (db.manualCertificates.length === before) {
      res.status(404).json({ error: 'Stored certificate record not found.' });
      return;
    }
    saveDatabase(db);
    recordAudit(
      req.authUser!.id,
      req.authUser!.email,
      'DELETE_MANUAL_CERTIFICATE',
      'manual_certificate',
      id,
      `Deleted stored certificate ${id}`,
    );
    res.json({ deleted: true, id });
  });

  app.post('/api/admin/announcements', requireAuth, requireStaffPermission('announcements'), (req: AuthenticatedRequest, res) => {
    const title = cleanString(req.body?.title, 140);
    const body = cleanString(req.body?.body, 1000);
    const categoryRaw = cleanString(req.body?.category, 30);
    const category: Announcement['category'] =
      categoryRaw === 'Program' || categoryRaw === 'Event' ? categoryRaw : 'Platform';

    if (title.length < 3 || body.length < 10) {
      res.status(400).json({ error: 'Announcement title and body are required.' });
      return;
    }

    const db = loadDatabase();
    const announcement: Announcement = {
      id: `ann-${crypto.randomInt(100000, 999999)}`,
      title,
      body,
      category,
      createdAt: new Date().toISOString(),
      authorName: req.authUser!.name || req.authUser!.email,
    };
    db.announcements.unshift(announcement);
    saveDatabase(db);
    recordAudit(req.authUser!.id, req.authUser!.email, 'CREATE_ANNOUNCEMENT', 'announcement', announcement.id, title);
    res.status(201).json({ announcement });
  });

  app.delete('/api/admin/announcements/:id', requireAuth, requireStaffPermission('announcements'), (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const db = loadDatabase();
    db.announcements = db.announcements.filter((a) => a.id !== id);
    saveDatabase(db);
    recordAudit(req.authUser!.id, req.authUser!.email, 'DELETE_ANNOUNCEMENT', 'announcement', id, 'Removed announcement');
    res.json({ deleted: true });
  });

  app.get('/api/admin/contacts', requireAuth, requireStaffPermission('contacts'), (_req, res) => {
    const db = loadDatabase();
    res.json({
      submissions: db.contactSubmissions,
      emailForwardingConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
      supportEmail: SUPPORT_EMAIL,
    });
  });

  app.patch('/api/admin/contacts/:id', requireAuth, requireStaffPermission('contacts'), (req: AuthenticatedRequest, res) => {
    const id = cleanString(req.params.id, 100);
    const statusRaw = cleanString(req.body?.status, 30);
    const adminNote = cleanString(req.body?.adminNote, 400);
    const db = loadDatabase();
    const sub = db.contactSubmissions.find((c) => c.id === id);
    if (!sub) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }
    if (statusRaw === 'new' || statusRaw === 'reviewed' || statusRaw === 'resolved') {
      sub.status = statusRaw;
    }
    if (typeof req.body?.adminNote === 'string') {
      sub.adminNote = adminNote;
    }
    saveDatabase(db);
    recordAudit(req.authUser!.id, req.authUser!.email, 'UPDATE_CONTACT', 'contact', id, `Status -> ${sub.status}`);
    res.json({ submission: sub });
  });

  app.get('/api/admin/audit-logs', requireAuth, requireStaffPermission('audit'), (_req, res) => {
    const db = loadDatabase();
    res.json({ logs: db.auditLogs });
  });

  app.all('/api/*', (req, res) => {
    res.status(404).json({
      error: `API endpoint not found: ${req.method} ${req.path}`,
    });
  });

  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (req.path.startsWith('/api/')) {
      res.status(500).json({ error: 'Internal server error. Please try again.' });
      return;
    }
    res.status(500).send('Internal server error.');
  });

  return app;
}
