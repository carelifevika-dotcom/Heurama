export type ProgramTrack = 'healthcare' | 'business' | 'computer-science';
export type UserRole = 'student' | 'staff' | 'admin';
export type AccountStatus = 'active' | 'suspended' | 'deleted';

export type StaffPermission =
  | 'analytics'
  | 'members'
  | 'courses'
  | 'quizzes'
  | 'coding'
  | 'quiz-locks'
  | 'certificates'
  | 'announcements'
  | 'contacts'
  | 'audit';

export const STAFF_PERMISSION_LABELS: Record<StaffPermission, string> = {
  analytics: 'Overview & Analytics',
  members: 'Member Accounts & Certificates',
  courses: 'Courses & Lessons',
  quizzes: 'Quizzes & Grading',
  coding: 'Coding Exams & Admin Grading',
  'quiz-locks': 'Cheating Alerts & Quiz Unlocks',
  certificates: 'Issued Certificates',
  announcements: 'Public Announcements',
  contacts: 'Contact Form Inbox',
  audit: 'Audit Log',
};

export const ALL_STAFF_PERMISSIONS: StaffPermission[] = [
  'analytics',
  'members',
  'courses',
  'quizzes',
  'coding',
  'quiz-locks',
  'certificates',
  'announcements',
  'contacts',
  'audit',
];

export interface PublicUser {
  id: string;
  firebaseUid?: string;
  memberNumber: string;
  name: string;
  email: string;
  username?: string;
  role: UserRole;
  permissions?: StaffPermission[];
  hasCustomPassword?: boolean;
  accountStatus: AccountStatus;
  suspendedReason?: string;
  schoolName?: string;
  districtName?: string;
  phoneNumber?: string;
  acceptedTermsAt?: string;
  trackInterest: ProgramTrack;
  selectedSections: ProgramTrack[];
  dismissedAnnouncementIds: string[];
  bio: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicStaffAccount {
  id: string;
  username: string;
  name: string;
  email: string;
  role: 'admin' | 'staff';
  permissions: StaffPermission[];
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface CodingExercise {
  id: string;
  title: string;
  language: 'html' | 'javascript' | 'python';
  prompt: string;
  steps?: string[];
  exampleInputOutput?: string;
  starterCode: string;
  validationKeywords: string[];
  sampleSolution: string;
  hint: string;
  isExam?: boolean;
  rubricCriteria?: string[];
}

export interface LessonSection {
  heading: string;
  body: string;
  keyTakeaway?: string;
  source?: string;
}

export interface Lesson {
  id: string;
  title: string;
  durationMinutes: number;
  summary: string;
  contentSections: LessonSection[];
  codingExercise?: CodingExercise;
  hasCodingLab?: boolean;
  lessonQuizId?: string;
  lessonQuizTitle?: string;
  lessonQuizCount?: number;
}

export interface Course {
  id: string;
  slug: string;
  title: string;
  track: ProgramTrack;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  estimatedHours: number;
  description: string;
  outcomes: string[];
  standardsAlignment?: {
    frameworks: string[];
    gradeBand: string;
    summary: string;
  };
  imageUrl: string;
  quizId: string;
  lessons: Lesson[];
  published: boolean;
  createdAt: string;
  requiresAuth?: boolean;
}

export interface PublicQuizQuestion {
  id: string;
  prompt: string;
  options: string[];
}

export interface PublicQuiz {
  id: string;
  courseId: string;
  track: ProgramTrack;
  title: string;
  passingScore: number;
  published: boolean;
  scope?: 'course' | 'lesson';
  lessonId?: string;
  lessonTitle?: string;
  questions: PublicQuizQuestion[];
  questionCount?: number;
  totalBankCount?: number;
  quizSessionId?: string;
}

export interface AdminQuizQuestion extends PublicQuizQuestion {
  correctIndex: number;
  explanation: string;
  source?: string;
}

export interface AdminQuiz extends Omit<PublicQuiz, 'questions'> {
  questions: AdminQuizQuestion[];
}

export interface Enrollment {
  id: string;
  userId: string;
  courseId: string;
  enrolledAt: string;
  completedLessonIds: string[];
  completedLessonQuizIds?: string[];
  completedCodingIds: string[];
  lastAccessedAt: string;
}

export interface CodingSubmission {
  id: string;
  userId: string;
  memberNumber: string;
  studentName: string;
  studentEmail: string;
  schoolName?: string;
  courseId: string;
  courseTitle: string;
  exerciseId: string;
  exerciseTitle: string;
  isExam: boolean;
  language: 'html' | 'javascript' | 'python';
  code: string;
  studentNotes?: string;
  status: 'pending' | 'passed' | 'revision_requested';
  scorePercent?: number;
  adminFeedback?: string;
  gradedBy?: string;
  gradedAt?: string;
  submittedAt: string;
}

export interface QuizAttempt {
  id: string;
  userId: string;
  quizId: string;
  quizTitle?: string;
  courseId: string;
  scope?: 'course' | 'lesson';
  lessonId?: string;
  lessonTitle?: string;
  scorePercent: number;
  correctCount: number;
  totalCount: number;
  passed: boolean;
  invalidated?: boolean;
  invalidationReason?: string;
  answers: number[];
  breakdown?: QuizQuestionBreakdown[];
  submittedAt: string;
}

export interface QuizLockRecord {
  id: string;
  userId: string;
  memberNumber: string;
  previousMemberNumbers?: string[];
  studentName: string;
  studentEmail: string;
  schoolName?: string;
  quizId: string;
  quizTitle: string;
  courseId: string;
  scope?: 'course' | 'lesson';
  lessonId?: string;
  lessonTitle?: string;
  reason: string;
  lockCount: number;
  status: 'locked' | 'unlocked';
  lockedAt: string;
  adminNotifiedByEmail: boolean;
  schoolTeamNotified?: boolean;
  unlockedAt?: string;
  unlockedBy?: string;
  unlockNote?: string;
  accountStatusNote?: string;
  permanentlyRetained?: boolean;
}

export interface QuizQuestionBreakdown {
  questionId: string;
  prompt: string;
  options: string[];
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
  source?: string;
}

export interface Certificate {
  id: string;
  userId: string;
  memberNumber?: string;
  recipientName: string;
  recipientEmail: string;
  courseId: string;
  courseTitle: string;
  track: ProgramTrack;
  certificateScope?: 'lesson' | 'course';
  lessonId?: string;
  lessonTitle?: string;
  quizScorePercent: number;
  issuedAt: string;
  status: 'active' | 'revoked';
  revokedReason?: string;
  // Per-lesson (module) certificates: scope 'lesson' means this certifies
  // one lesson inside the course, not the whole course. Older course
  // certificates have no scope and are treated as 'course'.
  scope?: 'course' | 'lesson';
}

export interface ManualCertificateRecord {
  id: string;
  recipientName: string;
  recipientEmail?: string;
  recipientPhone?: string;
  dateIssuedLabel: string;
  note?: string;
  status: 'active' | 'revoked';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type AdminAlertType =
  | 'quiz-lock'
  | 'certificate-issued'
  | 'coding-submission'
  | 'contact-submission'
  | 'member-registered';

export interface AdminAlertRecord {
  id: string;
  type: AdminAlertType;
  userId: string;
  actorName?: string;
  actorEmail?: string;
  severity?: 'info' | 'success' | 'warning' | 'critical';
  title: string;
  detail: string;
  courseId?: string;
  lessonId?: string;
  targetId?: string;
  acknowledged: boolean;
  createdAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: 'Program' | 'Platform' | 'Event';
  createdAt: string;
  authorName: string;
}

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  topic: string;
  message: string;
  status: 'new' | 'reviewed' | 'resolved';
  emailForwarded?: boolean;
  createdAt: string;
  adminNote?: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  reviewNote: string;
  createdAt: string;
}

export type FlashcardCategory = 'Vocabulary' | 'Formula' | 'Key Fact';
export type FlashcardQuality = 'again' | 'hard' | 'good' | 'easy';

export interface FlashcardItem {
  id: string;
  courseId: string;
  courseTitle: string;
  track: ProgramTrack;
  category: FlashcardCategory;
  front: string;
  pronunciationGuide?: string;
  spokenFront: string;
  back: string;
  spokenBack: string;
  formula?: string;
  example: string;
  source: string;
}

export interface FlashcardReviewRecord {
  id: string;
  userId: string;
  cardId: string;
  courseId: string;
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  lastQuality: FlashcardQuality;
  lastReviewedAt: string;
  nextReviewAt: string;
  totalReviews: number;
}

export const TRACK_LABELS: Record<ProgramTrack, string> = {
  healthcare: 'Healthcare',
  business: 'Business',
  'computer-science': 'Computer Science',
};
