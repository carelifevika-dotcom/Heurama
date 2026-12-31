import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  createInitialDatabaseState,
  DEFAULT_ADMIN_CREDENTIAL,
  ensureGraduatedMemberSeed,
  SEED_ANNOUNCEMENTS,
  SEED_COURSES,
  SEED_QUIZZES,
} from './seedData.ts';
import {
  ALL_STAFF_PERMISSIONS,
  type DatabaseState,
  type PublicStaffAccount,
  type PublicUser,
  type StaffAccountRecord,
  type UserRecord,
  type UserRole,
} from './types.ts';

function resolveDataDir(): string {
  const customDir = process.env.LIFEVIKA_DATA_DIR?.trim();
  if (customDir) {
    return customDir;
  }
  if (process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return '/tmp';
  }
  return path.join(process.cwd(), '.data');
}

const DATA_DIR = resolveDataDir();
const DB_FILE_PATH = path.join(DATA_DIR, 'lifevika-db.json');
const SESSION_SECRET_PATH = path.join(DATA_DIR, '.session-secret');
const QUIZ_SESSIONS_PATH = path.join(DATA_DIR, 'lifevika-quiz-sessions.json');

let cachedSessionSecret: string | null = null;

export function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) {
    return envSecret;
  }
  if (cachedSessionSecret) {
    return cachedSessionSecret;
  }
  try {
    if (fs.existsSync(SESSION_SECRET_PATH)) {
      const existing = fs.readFileSync(SESSION_SECRET_PATH, 'utf8').trim();
      if (existing.length >= 32) {
        cachedSessionSecret = existing;
        return existing;
      }
    }
    if (process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME) {
      const seed =
        process.env.ADMIN_PASSCODE?.trim() ||
        process.env.SITE_ID?.trim() ||
        process.env.URL?.trim() ||
        'lifevika-d9273';
      cachedSessionSecret = crypto
        .createHmac('sha256', 'lifevika-serverless-session-key')
        .update(seed)
        .digest('hex');
      return cachedSessionSecret;
    }
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_PATH, generated, { encoding: 'utf8', mode: 0o600 });
    cachedSessionSecret = generated;
    return generated;
  } catch {
    cachedSessionSecret = crypto
      .createHmac('sha256', 'lifevika-fallback-session-key')
      .update(process.env.ADMIN_PASSCODE?.trim() || 'lifevika-d9273')
      .digest('hex');
    return cachedSessionSecret;
  }
}

export function loadQuizSessions<T>(): Record<string, T> {
  try {
    if (!fs.existsSync(QUIZ_SESSIONS_PATH)) {
      return {};
    }
    const raw = fs.readFileSync(QUIZ_SESSIONS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, T>;
    }
  } catch {
    // Ignore corrupted quiz sessions file and recreate cleanly
  }
  return {};
}

export function saveQuizSessions<T>(sessions: Record<string, T>): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${QUIZ_SESSIONS_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(sessions), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, QUIZ_SESSIONS_PATH);
  } catch {
    // In read-only environments, keep in-memory map active
  }
}

let cachedState: DatabaseState | null = null;

export const RESERVED_SYSTEM_MEMBER_NUMBERS = new Set(['0000001', '0000002', 'HR0000001', 'HR0000002']);

export function normalizeHeuramaStudentId(raw: string): string {
  return raw.trim().replace(/^#+/, '').replace(/\s+/g, '').toUpperCase();
}

export function isValidHeuramaStudentId(id: string): boolean {
  return /^HR[A-Z0-9_-]{2,18}$/.test(id);
}

export function generateUniqueNumericMemberId(
  existingUsers: UserRecord[],
  usedMemberNumbers: string[] = [],
): string {
  const used = new Set<string>([
    ...usedMemberNumbers.map((n) => n.toUpperCase()),
    ...existingUsers.map((u) => (u.memberNumber || '').toUpperCase()),
    ...RESERVED_SYSTEM_MEMBER_NUMBERS,
  ]);
  for (let i = 0; i < 100; i += 1) {
    const candidate = `HR${crypto.randomInt(1000000, 9999999)}`;
    if (!used.has(candidate)) {
      usedMemberNumbers.push(candidate);
      return candidate;
    }
  }
  const fallback = `HR${String(Date.now()).slice(-7)}`;
  usedMemberNumbers.push(fallback);
  return fallback;
}

export function collectUsedCertificateIds(db: DatabaseState): Set<string> {
  const used = new Set<string>();
  for (const id of db.usedCertificateIds || []) {
    if (typeof id === 'string' && id.trim()) used.add(id.trim().toUpperCase());
  }
  for (const cert of db.certificates || []) {
    if (cert?.id) used.add(cert.id.trim().toUpperCase());
  }
  for (const m of db.manualCertificates || []) {
    if (m?.id) used.add(m.id.trim().toUpperCase());
  }
  return used;
}

export function generateUniqueCertificateId(db: DatabaseState): string {
  if (!Array.isArray(db.usedCertificateIds)) {
    db.usedCertificateIds = [];
  }
  const used = collectUsedCertificateIds(db);
  const year = new Date().getFullYear();
  for (let i = 0; i < 100; i += 1) {
    const token = crypto.randomBytes(4).toString('hex').toUpperCase();
    const candidate = `HR-${year}-${token}`;
    if (!used.has(candidate)) {
      db.usedCertificateIds.push(candidate);
      return candidate;
    }
  }
  const fallback = `HR-${year}-${Date.now().toString(36).toUpperCase()}`;
  db.usedCertificateIds.push(fallback);
  return fallback;
}

export function loadDatabase(): DatabaseState {
  if (cachedState) {
    return cachedState;
  }
  try {
    if (fs.existsSync(DB_FILE_PATH)) {
      const raw = fs.readFileSync(DB_FILE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseState;
      if (parsed && Array.isArray(parsed.courses) && Array.isArray(parsed.quizzes)) {
        let modified = false;
        if (!Array.isArray(parsed.staffAccounts)) {
          parsed.staffAccounts = [];
          modified = true;
        }
        if (!Array.isArray(parsed.passwordResets)) {
          parsed.passwordResets = [];
          modified = true;
        }
        if (!Array.isArray(parsed.quizLocks)) {
          parsed.quizLocks = [];
          modified = true;
        }
        if (!Array.isArray(parsed.codingSubmissions)) {
          parsed.codingSubmissions = [];
          modified = true;
        }
        if (!Array.isArray(parsed.usedMemberNumbers)) {
          parsed.usedMemberNumbers = [];
          modified = true;
        }
        if (!Array.isArray(parsed.usedCertificateIds)) {
          parsed.usedCertificateIds = [];
          modified = true;
        }
        const knownCertIds = new Set(parsed.usedCertificateIds.map((c) => c.toUpperCase()));
        for (const cert of parsed.certificates || []) {
          if (cert?.id) {
            const upper = cert.id.trim().toUpperCase();
            if (!knownCertIds.has(upper)) {
              knownCertIds.add(upper);
              parsed.usedCertificateIds.push(upper);
              modified = true;
            }
          }
        }
        for (const m of parsed.manualCertificates || []) {
          if (m?.id) {
            const upper = m.id.trim().toUpperCase();
            if (!knownCertIds.has(upper)) {
              knownCertIds.add(upper);
              parsed.usedCertificateIds.push(upper);
              modified = true;
            }
          }
        }
        if (!parsed.adminCredential) {
          parsed.adminCredential = structuredClone(DEFAULT_ADMIN_CREDENTIAL);
          modified = true;
        } else if (
          parsed.adminCredential.email?.toLowerCase() === 'lifevikasupport@gmail.com' &&
          parsed.adminCredential.salt === '87456f4bcadb746fe7f4743511723b5e' &&
          parsed.adminCredential.passwordHash ===
            'aa63fd6abd3dc1a975bdd0372bd774aa0d2aca8575c381d43e7506fe74af7be44c491d692dc5416e41c1fd2b0d289472ffc82372720960931f2a439f800486c2'
        ) {
          parsed.adminCredential = structuredClone(DEFAULT_ADMIN_CREDENTIAL);
          modified = true;
        }
        for (const u of parsed.users) {
          if (!u.memberNumber) {
            u.memberNumber = generateUniqueNumericMemberId(parsed.users, parsed.usedMemberNumbers);
            modified = true;
          } else if (
            !RESERVED_SYSTEM_MEMBER_NUMBERS.has(u.memberNumber) &&
            !u.memberNumber.toUpperCase().startsWith('HR')
          ) {
            const oldNum = u.memberNumber;
            const stripped = oldNum.replace(/^LVK?-?/i, '').replace(/[^A-Z0-9_-]/gi, '').toUpperCase();
            let candidate = stripped.length >= 2 ? `HR${stripped}`.slice(0, 20) : generateUniqueNumericMemberId(parsed.users, parsed.usedMemberNumbers);
            if (!isValidHeuramaStudentId(candidate)) {
              candidate = generateUniqueNumericMemberId(parsed.users, parsed.usedMemberNumbers);
            }
            u.memberNumber = candidate;
            if (!parsed.usedMemberNumbers.includes(candidate)) {
              parsed.usedMemberNumbers.push(candidate);
            }
            for (const cert of parsed.certificates || []) {
              if (cert.userId === u.id || cert.memberNumber === oldNum) {
                cert.memberNumber = candidate;
              }
            }
            for (const lock of parsed.quizLocks || []) {
              if (lock.userId === u.id || lock.memberNumber === oldNum) {
                if (lock.memberNumber && lock.memberNumber !== candidate) {
                  lock.previousMemberNumbers = Array.from(
                    new Set([...(lock.previousMemberNumbers || []), lock.memberNumber]),
                  );
                }
                lock.memberNumber = candidate;
              }
            }
            for (const sub of parsed.codingSubmissions || []) {
              if (sub.userId === u.id || sub.memberNumber === oldNum) {
                sub.memberNumber = candidate;
              }
            }
            modified = true;
          } else if (!parsed.usedMemberNumbers.includes(u.memberNumber)) {
            parsed.usedMemberNumbers.push(u.memberNumber);
            modified = true;
          }
          if (!u.accountStatus) {
            u.accountStatus = 'active';
            modified = true;
          }
          if (!Array.isArray(u.selectedSections)) {
            u.selectedSections = [u.trackInterest || 'healthcare'];
            modified = true;
          }
          if (!Array.isArray(u.dismissedAnnouncementIds)) {
            u.dismissedAnnouncementIds = [];
            modified = true;
          }
          if (u.role === 'staff' && !Array.isArray(u.permissions)) {
            u.permissions = [];
            modified = true;
          }
        }
        for (const seedCourse of SEED_COURSES) {
          const existingIdx = parsed.courses.findIndex((c) => c.id === seedCourse.id);
          if (existingIdx < 0) {
            parsed.courses.push(structuredClone(seedCourse));
            modified = true;
          } else {
            const existing = parsed.courses[existingIdx];
            if (
              existing.lessons.length < 20 ||
              existing.lessons.some((l) => l.durationMinutes < 45) ||
              existing.lessons.some((l) => l.codingExercise && !Array.isArray(l.codingExercise.steps)) ||
              !existing.standardsAlignment
            ) {
              parsed.courses[existingIdx] = structuredClone(seedCourse);
              modified = true;
            }
          }
        }
        for (const c of parsed.courses) {
          if (typeof c.published !== 'boolean') {
            c.published = true;
            modified = true;
          }
          if (c.imageUrl && c.imageUrl.startsWith('/src/assets/images/')) {
            c.imageUrl = '';
            modified = true;
          }
        }
        for (const seedQuiz of SEED_QUIZZES) {
          const existingIdx = parsed.quizzes.findIndex((q) => q.id === seedQuiz.id);
          if (existingIdx < 0) {
            parsed.quizzes.push(structuredClone(seedQuiz));
            modified = true;
          } else if (parsed.quizzes[existingIdx].questions.length < 20) {
            parsed.quizzes[existingIdx] = structuredClone(seedQuiz);
            modified = true;
          }
        }
        for (const q of parsed.quizzes) {
          if (typeof q.published !== 'boolean') {
            q.published = true;
            modified = true;
          }
        }
        for (const seedAnn of SEED_ANNOUNCEMENTS) {
          const annIdx = parsed.announcements.findIndex((a) => a.id === seedAnn.id);
          if (
            annIdx >= 0 &&
            (parsed.announcements[annIdx].body.includes('15–22') ||
              /LifeVika/i.test(parsed.announcements[annIdx].title) ||
              /LifeVika/i.test(parsed.announcements[annIdx].authorName))
          ) {
            parsed.announcements[annIdx] = structuredClone(seedAnn);
            modified = true;
          }
        }
        if (!Array.isArray(parsed.enrollments)) {
          parsed.enrollments = [];
          modified = true;
        }
        for (const enr of parsed.enrollments) {
          if (!Array.isArray(enr.completedLessonIds)) {
            enr.completedLessonIds = [];
            modified = true;
          }
          if (!Array.isArray(enr.completedLessonQuizIds)) {
            enr.completedLessonQuizIds = [];
            modified = true;
          }
          if (!Array.isArray(enr.completedCodingIds)) {
            enr.completedCodingIds = [];
            modified = true;
          }
        }
        if (!Array.isArray(parsed.certificates)) {
          parsed.certificates = [];
          modified = true;
        }
        if (!Array.isArray(parsed.manualCertificates)) {
          parsed.manualCertificates = [];
          modified = true;
        }
        if (!Array.isArray(parsed.flashcardReviews)) {
          parsed.flashcardReviews = [];
          modified = true;
        }
        const hadLegacySample = parsed.certificates.some(
          (c) => c.id === 'LVK-2026-SAMPLE' || c.userId === 'sample-alumni-001',
        );
        if (hadLegacySample) {
          parsed.certificates = parsed.certificates.filter(
            (c) => c.id !== 'LVK-2026-SAMPLE' && c.userId !== 'sample-alumni-001',
          );
          modified = true;
        }
        const legacyTestIds = new Set(['u-demo-student-2026']);
        const syntheticTestEmailRe = /^(teststudent@lifevika\.org|(?:e2e|quiz|smoke|verify|demo|testing)[._-][a-z0-9._-]+@example\.(?:com|edu|org)|tester@.*)$/i;
        const syntheticTestNameRe = /^(e2e tester|quiz tester|smoke test|verify student|e2e learner|testing student|test student|tester)$/i;
        const isSyntheticTestUser = (u: UserRecord) =>
          legacyTestIds.has(u.id) ||
          syntheticTestEmailRe.test(u.email.trim()) ||
          syntheticTestNameRe.test(u.name.trim());

        const matchedTestUsers = parsed.users.filter(isSyntheticTestUser);
        if (matchedTestUsers.length > 0) {
          const matchedTestIds = new Set(matchedTestUsers.map((u) => u.id));
          const matchedMemberNumbers = new Set(matchedTestUsers.map((u) => u.memberNumber));
          matchedMemberNumbers.add('1002026');
          parsed.users = parsed.users.filter((u) => !matchedTestIds.has(u.id));
          parsed.enrollments = parsed.enrollments.filter((e) => !matchedTestIds.has(e.userId));
          parsed.quizAttempts = parsed.quizAttempts.filter((a) => !matchedTestIds.has(a.userId));
          parsed.quizLocks = parsed.quizLocks.filter((l) => !matchedTestIds.has(l.userId));
          parsed.codingSubmissions = parsed.codingSubmissions.filter((s) => !matchedTestIds.has(s.userId));
          parsed.certificates = parsed.certificates.filter(
            (c) => !matchedTestIds.has(c.userId) && c.id !== 'LVK-2026-884210',
          );
          parsed.usedMemberNumbers = parsed.usedMemberNumbers.filter((num) => !matchedMemberNumbers.has(num));
          modified = true;
        }
        const staleTestLockIds = new Set(['lock-718624', 'lock-966010', 'lock-865100']);
        const staleLocks = parsed.quizLocks.filter(
          (l) =>
            staleTestLockIds.has(l.id) ||
            (l.unlockNote && l.unlockNote.trim().toLowerCase() === 'test') ||
            syntheticTestNameRe.test((l.studentName || '').trim()) ||
            syntheticTestEmailRe.test((l.studentEmail || '').trim()),
        );
        if (staleLocks.length > 0) {
          const staleLockIds = new Set(staleLocks.map((l) => l.id));
          const staleLockQuizPairs = new Set(staleLocks.map((l) => `${l.userId}:${l.quizId}`));
          parsed.quizLocks = parsed.quizLocks.filter((l) => !staleLockIds.has(l.id));
          parsed.quizAttempts = parsed.quizAttempts.filter(
            (a) => !(a.invalidated && staleLockQuizPairs.has(`${a.userId}:${a.quizId}`)),
          );
          modified = true;
        }
        const hadLegacyTestCert = parsed.certificates.some((c) => c.id === 'LVK-2026-884210');
        if (hadLegacyTestCert) {
          parsed.certificates = parsed.certificates.filter((c) => c.id !== 'LVK-2026-884210');
          modified = true;
        }
        if (ensureGraduatedMemberSeed(parsed)) {
          modified = true;
        }
        cachedState = parsed;
        if (modified) saveDatabase(cachedState);
        return cachedState;
      }
    }
  } catch {
    // Fall back to fresh seeded database
  }
  cachedState = createInitialDatabaseState();
  saveDatabase(cachedState);
  return cachedState;
}

export function saveDatabase(state: DatabaseState): void {
  cachedState = state;
  try {
    const dir = path.dirname(DB_FILE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${DB_FILE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, DB_FILE_PATH);
  } catch {
    // In read-only environments, keep in-memory state active
  }
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, expectedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export interface SessionTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionTokenPayload, 'exp'>, ttlMs = 1000 * 60 * 60 * 24): string {
  const fullPayload: SessionTokenPayload = {
    ...payload,
    exp: Date.now() + ttlMs,
  };
  const data = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [data, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(data).digest('base64url');
    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionTokenPayload;
    if (!decoded || typeof decoded.sub !== 'string' || typeof decoded.exp !== 'number') {
      return null;
    }
    if (Date.now() > decoded.exp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function sanitizeUser(user: UserRecord): PublicUser {
  const permissions =
    user.role === 'admin'
      ? [...ALL_STAFF_PERMISSIONS]
      : user.role === 'staff'
        ? Array.isArray(user.permissions)
          ? [...user.permissions]
          : []
        : [];
  return {
    id: user.id,
    memberNumber: user.memberNumber,
    name: user.name,
    email: user.email,
    role: user.role,
    permissions,
    hasCustomPassword: user.hasCustomPassword !== false,
    accountStatus: user.accountStatus || 'active',
    suspendedReason: user.suspendedReason,
    schoolName: user.schoolName,
    districtName: user.districtName,
    phoneNumber: user.phoneNumber,
    acceptedTermsAt: user.acceptedTermsAt,
    trackInterest: user.trackInterest,
    selectedSections: Array.isArray(user.selectedSections)
      ? user.selectedSections
      : [user.trackInterest || 'healthcare'],
    dismissedAnnouncementIds: Array.isArray(user.dismissedAnnouncementIds)
      ? user.dismissedAnnouncementIds
      : [],
    bio: user.bio,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function sanitizeStaffAccount(staff: StaffAccountRecord): PublicStaffAccount {
  return {
    id: staff.id,
    username: staff.username,
    name: staff.name,
    email: staff.email,
    role: staff.role,
    permissions: staff.permissions,
    status: staff.status,
    createdAt: staff.createdAt,
    updatedAt: staff.updatedAt,
    createdBy: staff.createdBy,
  };
}
