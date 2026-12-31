import {
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Copy,
  Inbox,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  Unlock,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { LifeVikaSectionLoader } from '../components/LifeVikaLoader';
import { LifeVikaEmblem } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { auth } from '../lib/firebase';
import {
  acknowledgeAdminAlertInFirestore,
  createMemberProfileInFirestore,
  deleteManualCertificateFromFirestore,
  fetchFirestoreAdminSnapshot,
  fetchManualCertificatesFromFirestore,
  saveManualCertificateToFirestore,
  setManualCertificateStatusInFirestore,
  subscribeToAdminAlertsFromFirestore,
  syncMemberMutationToFirestore,
  syncQuizLockActionToFirestore,
  syncUserCertificateStatusToFirestore,
  verifyCertificateInRegistry,
} from '../lib/firestoreSync';
import {
  ALL_STAFF_PERMISSIONS,
  STAFF_PERMISSION_LABELS,
  TRACK_LABELS,
  type AdminAlertRecord,
  type AdminQuiz,
  type Announcement,
  type AuditLog,
  type Certificate,
  type CodingSubmission,
  type ContactSubmission,
  type Course,
  type ManualCertificateRecord,
  type ProgramTrack,
  type PublicStaffAccount,
  type PublicUser,
  type QuizLockRecord,
  type StaffPermission,
} from '../types';

interface AdminOverview {
  analytics: {
    totalMembers: number;
    totalCourses: number;
    totalQuizzes: number;
    totalEnrollments: number;
    totalQuizAttempts: number;
    invalidatedAttempts: number;
    lockedQuizzesCount: number;
    quizPassRate: number;
    avgQuizScore: number;
    activeCertificates: number;
    revokedCertificates: number;
    pendingCodingSubmissions?: number;
    openContacts: number;
    emailForwardingConfigured: boolean;
    trackEnrollments: Record<ProgramTrack, number>;
  };
}

interface InvalidatedAttemptRow {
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
}

interface MemberRow extends PublicUser {
  enrollmentsCount: number;
  certificatesCount: number;
  certificates: Certificate[];
}

interface ReviewModalState {
  title: string;
  description: string;
  confirmLabel: string;
  extraEmailDefault?: string;
  onConfirm: (reviewNote: string, extraEmail?: string) => Promise<void>;
}

type AdminTab =
  | 'analytics'
  | 'coding'
  | 'members'
  | 'quiz-locks'
  | 'courses'
  | 'quizzes'
  | 'certificates'
  | 'announcements'
  | 'contacts'
  | 'staff'
  | 'audit';

interface AdminPageProps {
  onNavigate?: (path: string) => void;
}

export function AdminPage({ onNavigate }: AdminPageProps) {
  const { user, token, loadingAuth, adminLogin, adminClaim, signInWithGoogle, logout } = useAuth();
  const [adminStatus, setAdminStatus] = useState<{ configured: boolean; mode: string } | null>(null);
  const [claimName, setClaimName] = useState('');
  const [claimEmail, setClaimEmail] = useState('lifevikasupport@gmail.com');
  const [claimPasscode, setClaimPasscode] = useState('');
  const [loginIdentifier, setLoginIdentifier] = useState('lifevikasupport@gmail.com');
  const [loginPasscode, setLoginPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<AdminTab>('analytics');

  const [overview, setOverview] = useState<AdminOverview['analytics'] | null>(null);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [quizLocks, setQuizLocks] = useState<QuizLockRecord[]>([]);
  const [invalidatedAttempts, setInvalidatedAttempts] = useState<InvalidatedAttemptRow[]>([]);
  const [cheatingAlerts, setCheatingAlerts] = useState<{
    activeLocks: QuizLockRecord[];
    recentInvalidated: InvalidatedAttemptRow[];
    totalLockedCount: number;
    totalInvalidatedCount: number;
    activeCertificatesCount?: number;
    revokedCertificatesCount?: number;
    totalMembersCount?: number;
    pendingCodingCount?: number;
  }>({
    activeLocks: [],
    recentInvalidated: [],
    totalLockedCount: 0,
    totalInvalidatedCount: 0,
  });
  const [certSearch, setCertSearch] = useState('');
  const [certStatusFilter, setCertStatusFilter] = useState<'all' | 'active' | 'revoked'>('all');
  const [alertsSyncing, setAlertsSyncing] = useState(false);
  const [liveAlerts, setLiveAlerts] = useState<AdminAlertRecord[]>([]);
  const [sseEvents, setSseEvents] = useState<AdminAlertRecord[]>([]);
  const seenAlertIdsRef = useRef<Set<string>>(new Set());
  const alertCountsRef = useRef({
    totalLockedCount: 0,
    totalInvalidatedCount: 0,
    activeCertificatesCount: undefined as number | undefined,
    revokedCertificatesCount: undefined as number | undefined,
    totalMembersCount: undefined as number | undefined,
    pendingCodingCount: undefined as number | undefined,
  });
  const [codingSubmissions, setCodingSubmissions] = useState<CodingSubmission[]>([]);
  const [codingDrafts, setCodingDrafts] = useState<Record<string, { scorePercent: number; adminFeedback: string }>>({});
  const [courses, setCourses] = useState<Course[]>([]);
  const [quizzes, setQuizzes] = useState<AdminQuiz[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [manualCertificates, setManualCertificates] = useState<ManualCertificateRecord[]>([]);
  const [manualCertId, setManualCertId] = useState('');
  const [manualCertName, setManualCertName] = useState('');
  const [manualCertEmail, setManualCertEmail] = useState('');
  const [manualCertPhone, setManualCertPhone] = useState('');
  const [manualCertDate, setManualCertDate] = useState('');
  const [manualCertNote, setManualCertNote] = useState('');
  const [manualCertStatus, setManualCertStatus] = useState<'active' | 'revoked'>('active');
  const [manualCertBusy, setManualCertBusy] = useState(false);
  const [manualCertErr, setManualCertErr] = useState<string | null>(null);
  const [manualCertMsg, setManualCertMsg] = useState<string | null>(null);
  const [manualCertSearch, setManualCertSearch] = useState('');
  const [copiedCertId, setCopiedCertId] = useState<string | null>(null);
  const [adminCheckId, setAdminCheckId] = useState('');
  const [adminCheckBusy, setAdminCheckBusy] = useState(false);
  const [adminCheckResult, setAdminCheckResult] = useState<{
    id: string;
    valid: boolean;
    message: string;
  } | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [contacts, setContacts] = useState<ContactSubmission[]>([]);
  const [staffAccounts, setStaffAccounts] = useState<PublicStaffAccount[]>([]);
  const [emailForwardingConfigured, setEmailForwardingConfigured] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [issuedResetInfo, setIssuedResetInfo] = useState<{
    memberName: string;
    memberEmail: string;
    resetUrl: string;
    resetToken: string;
    expiresAt: string;
    emailSent: boolean;
  } | null>(null);

  const [reviewModal, setReviewModal] = useState<ReviewModalState | null>(null);
  const [reviewNoteInput, setReviewNoteInput] = useState('');
  const [extraEmailInput, setExtraEmailInput] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [staffBusy, setStaffBusy] = useState(false);
  const [courseBusy, setCourseBusy] = useState(false);
  const [quizBusy, setQuizBusy] = useState(false);
  const [annBusy, setAnnBusy] = useState(false);

  // Create Course form
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseTrack, setNewCourseTrack] = useState<ProgramTrack>('healthcare');
  const [newCourseLevel, setNewCourseLevel] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Beginner');
  const [newCourseHours, setNewCourseHours] = useState(3);
  const [newCourseDesc, setNewCourseDesc] = useState('');
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newLessonBody, setNewLessonBody] = useState('');

  // Create Quiz form
  const [quizCourseId, setQuizCourseId] = useState('');
  const [quizTitle, setQuizTitle] = useState('');
  const [quizPrompt, setQuizPrompt] = useState('');
  const [quizOptA, setQuizOptA] = useState('');
  const [quizOptB, setQuizOptB] = useState('');
  const [quizOptC, setQuizOptC] = useState('');
  const [quizCorrectIdx, setQuizCorrectIdx] = useState(0);
  const [quizExplanation, setQuizExplanation] = useState('');

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annCategory, setAnnCategory] = useState<'Program' | 'Platform' | 'Event'>('Platform');
  const [annBody, setAnnBody] = useState('');

  // Staff / Admin creation form
  const [staffUsername, setStaffUsername] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState<'staff' | 'admin'>('staff');
  const [staffPermissions, setStaffPermissions] = useState<StaffPermission[]>([
    'quiz-locks',
    'contacts',
    'announcements',
  ]);
  const [editingStaffPerms, setEditingStaffPerms] = useState<Record<string, StaffPermission[]>>({});
  const [editingMemberPerms, setEditingMemberPerms] = useState<Record<string, StaffPermission[]>>({});

  // Member search/filter & modals
  const [memberSearch, setMemberSearch] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState<'all' | 'student' | 'staff' | 'admin' | 'suspended'>('all');
  const [roleModalMember, setRoleModalMember] = useState<MemberRow | null>(null);
  const [roleModalRole, setRoleModalRole] = useState<'student' | 'staff' | 'admin'>('student');
  const [roleModalPerms, setRoleModalPerms] = useState<StaffPermission[]>(['members', 'quiz-locks', 'contacts']);
  const [roleModalNote, setRoleModalNote] = useState('');
  const [roleModalBusy, setRoleModalBusy] = useState(false);
  const [roleModalError, setRoleModalError] = useState<string | null>(null);

  const [profileModalMember, setProfileModalMember] = useState<MemberRow | null>(null);
  const [profileModalName, setProfileModalName] = useState('');
  const [profileModalStudentId, setProfileModalStudentId] = useState('');
  const [profileModalEmail, setProfileModalEmail] = useState('');
  const [profileModalPhone, setProfileModalPhone] = useState('');
  const [profileModalSchool, setProfileModalSchool] = useState('');
  const [profileModalDistrict, setProfileModalDistrict] = useState('');
  const [profileModalSections, setProfileModalSections] = useState<ProgramTrack[]>(['healthcare']);
  const [profileModalNote, setProfileModalNote] = useState('');
  const [profileModalBusy, setProfileModalBusy] = useState(false);
  const [profileModalError, setProfileModalError] = useState<string | null>(null);

  const [createMemberOpen, setCreateMemberOpen] = useState(false);
  const [cmName, setCmName] = useState('');
  const [cmStudentId, setCmStudentId] = useState('');
  const [cmEmail, setCmEmail] = useState('');
  const [cmPhone, setCmPhone] = useState('');
  const [cmSchool, setCmSchool] = useState('');
  const [cmDistrict, setCmDistrict] = useState('');
  const [cmSections, setCmSections] = useState<ProgramTrack[]>(['healthcare']);
  const [cmBusy, setCmBusy] = useState(false);
  const [cmError, setCmError] = useState<string | null>(null);

  // Grant Admin/Staff access to an existing member (Staff & Permissions tab)
  const [grantMemberId, setGrantMemberId] = useState('');
  const [grantRole, setGrantRole] = useState<'staff' | 'admin' | 'student'>('staff');
  const [grantPermissions, setGrantPermissions] = useState<StaffPermission[]>([
    'quiz-locks',
    'contacts',
    'announcements',
  ]);
  const [grantNote, setGrantNote] = useState('Granted console access by Administrator');
  const [grantBusy, setGrantBusy] = useState(false);

  const isStaffOrAdmin = Boolean(user && (user.role === 'admin' || user.role === 'staff'));
  const isFullAdmin = user?.role === 'admin';

  const allowedPermissions = useMemo(() => {
    if (!user) return new Set<StaffPermission>();
    if (user.role === 'admin') return new Set<StaffPermission>(ALL_STAFF_PERMISSIONS);
    return new Set<StaffPermission>(user.permissions || []);
  }, [user]);

  const canSee = useCallback(
    (perm: StaffPermission) => isFullAdmin || allowedPermissions.has(perm),
    [isFullAdmin, allowedPermissions],
  );

  const availableTabs = useMemo(() => {
    const items: Array<{ id: AdminTab; label: string; icon: typeof BarChart3; badge?: number }> = [];
    if (canSee('analytics')) items.push({ id: 'analytics', label: 'Analytics', icon: BarChart3 });
    if (canSee('coding')) {
      const pendingCoding = codingSubmissions.filter((s) => s.status === 'pending').length;
      items.push({ id: 'coding', label: 'Coding Grading', icon: Code2, badge: pendingCoding || undefined });
    }
    if (canSee('quiz-locks')) {
      const lockedCount = Math.max(
        quizLocks.filter((l) => l.status === 'locked').length,
        cheatingAlerts.totalLockedCount,
      );
      items.push({ id: 'quiz-locks', label: 'Cheating & Locks', icon: Lock, badge: lockedCount || undefined });
    }
    if (canSee('members')) items.push({ id: 'members', label: 'Members', icon: Users });
    if (canSee('courses')) items.push({ id: 'courses', label: 'Courses', icon: BookOpen });
    if (canSee('quizzes')) items.push({ id: 'quizzes', label: 'Quizzes', icon: ClipboardCheck });
    if (canSee('certificates')) items.push({ id: 'certificates', label: 'Certificates', icon: Award });
    if (canSee('announcements')) items.push({ id: 'announcements', label: 'Announcements', icon: Megaphone });
    if (canSee('contacts')) items.push({ id: 'contacts', label: 'Form Inbox', icon: Inbox });
    if (isFullAdmin) items.push({ id: 'staff', label: 'Staff & Permissions', icon: UserCog });
    if (canSee('audit')) items.push({ id: 'audit', label: 'Audit Log', icon: Shield });
    return items;
  }, [canSee, isFullAdmin, quizLocks, cheatingAlerts.totalLockedCount, codingSubmissions]);

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.id === tab)) {
      setTab(availableTabs[0].id);
    }
  }, [availableTabs, tab]);

  useEffect(() => {
    apiFetch<{ configured: boolean; mode: string }>('/api/admin/status')
      .then((res) => setAdminStatus(res))
      .catch(() => setAdminStatus({ configured: true, mode: 'env-passcode' }));
  }, []);

  const fetchCheatingAlerts = useCallback(async () => {
    if (!token || !isStaffOrAdmin) return null;
    try {
      const res = await apiFetch<{
        activeLocks: QuizLockRecord[];
        recentInvalidated: InvalidatedAttemptRow[];
        totalLockedCount: number;
        totalInvalidatedCount: number;
        activeCertificatesCount?: number;
        revokedCertificatesCount?: number;
        totalMembersCount?: number;
        pendingCodingCount?: number;
      }>('/api/admin/cheating-alerts', { token });
      setCheatingAlerts(res);
      return res;
    } catch {
      return null;
    }
  }, [token, isStaffOrAdmin]);

  const syncExternalFromFirestore = useCallback(async () => {
    if (!token || !isStaffOrAdmin) return;
    if (adminStatus?.mode === 'firebase-static') return;
    if (!auth.currentUser?.emailVerified) return;
    try {
      const snap = await fetchFirestoreAdminSnapshot();
      if (
        snap.members.length > 0 ||
        snap.enrollments.length > 0 ||
        snap.quizAttempts.length > 0 ||
        snap.quizLocks.length > 0 ||
        snap.certificates.length > 0
      ) {
        await apiFetch('/api/admin/sync-external', {
          method: 'POST',
          token,
          body: snap,
        });
      }
    } catch {
      // Non-fatal if Firestore snapshot sync is unavailable
    }
  }, [token, isStaffOrAdmin, adminStatus?.mode]);

  const loadAdminData = useCallback(async () => {
    if (!token || !isStaffOrAdmin) return;
    setAlertsSyncing(true);
    try {
      await syncExternalFromFirestore();
      const tasks: Promise<unknown>[] = [fetchCheatingAlerts()];

      if (canSee('analytics')) {
        tasks.push(
          apiFetch<AdminOverview>('/api/admin/overview', { token }).then((ov) => setOverview(ov.analytics)),
        );
      }
      if (canSee('members')) {
        tasks.push(
          apiFetch<{ members: MemberRow[] }>('/api/admin/members', { token }).then((mem) => {
            setMembers(mem.members);
            const permsMap: Record<string, StaffPermission[]> = {};
            for (const m of mem.members) {
              permsMap[m.id] = Array.isArray(m.permissions) ? m.permissions : [];
            }
            setEditingMemberPerms(permsMap);
            setGrantMemberId((prev) => {
              if (prev && mem.members.some((m) => m.id === prev)) return prev;
              const firstMember = mem.members.find((m) => m.role === 'student') || mem.members[0];
              return firstMember ? firstMember.id : '';
            });
          }),
        );
      }
      if (canSee('quiz-locks')) {
        tasks.push(
          apiFetch<{
            quizLocks: QuizLockRecord[];
            invalidatedAttempts?: InvalidatedAttemptRow[];
            emailForwardingConfigured: boolean;
          }>('/api/admin/quiz-locks', {
            token,
          }).then((res) => {
            setQuizLocks(res.quizLocks);
            setInvalidatedAttempts(res.invalidatedAttempts || []);
            setEmailForwardingConfigured(Boolean(res.emailForwardingConfigured));
          }),
        );
      }
      if (canSee('coding')) {
        tasks.push(
          apiFetch<{ codingSubmissions: CodingSubmission[] }>('/api/admin/coding-submissions', { token }).then(
            (res) => {
              setCodingSubmissions(res.codingSubmissions || []);
              setCodingDrafts((prev) => {
                const next = { ...prev };
                for (const sub of res.codingSubmissions || []) {
                  if (!next[sub.id]) {
                    next[sub.id] = {
                      scorePercent: sub.scorePercent ?? 90,
                      adminFeedback: sub.adminFeedback || '',
                    };
                  }
                }
                return next;
              });
            },
          ),
        );
      }
      if (canSee('courses')) {
        tasks.push(
          apiFetch<{ courses: Course[] }>('/api/admin/courses', { token }).then((crs) => {
            setCourses(crs.courses);
            if (!quizCourseId && crs.courses[0]) {
              setQuizCourseId(crs.courses[0].id);
            }
          }),
        );
      }
      if (canSee('quizzes')) {
        tasks.push(
          apiFetch<{ quizzes: AdminQuiz[] }>('/api/admin/quizzes', { token }).then((qz) => setQuizzes(qz.quizzes)),
        );
      }
      if (canSee('certificates')) {
        tasks.push(
          apiFetch<{ certificates: Certificate[] }>('/api/admin/certificates', { token }).then((certs) =>
            setCertificates(certs.certificates),
          ),
        );
        tasks.push(
          (async () => {
            const merged = new Map<string, ManualCertificateRecord>();
            try {
              const apiRes = await apiFetch<{ manualCertificates: ManualCertificateRecord[] }>(
                '/api/admin/manual-certificates',
                { token },
              );
              for (const rec of apiRes.manualCertificates || []) {
                merged.set(rec.id.toUpperCase(), rec);
              }
            } catch {
              // Ignore API errors when Firestore holds records
            }
            if (auth.currentUser?.emailVerified) {
              try {
                const fsRecords = await fetchManualCertificatesFromFirestore();
                for (const rec of fsRecords) {
                  const key = rec.id.toUpperCase();
                  const prev = merged.get(key);
                  if (!prev || Date.parse(rec.updatedAt) >= Date.parse(prev.updatedAt)) {
                    merged.set(key, rec);
                  }
                }
              } catch {
                // Keep API results if Firestore is unavailable
              }
            }
            const nextList = Array.from(merged.values()).sort(
              (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
            );
            setManualCertificates(nextList);
          })(),
        );
      }
      if (canSee('announcements')) {
        tasks.push(
          apiFetch<{ announcements: Announcement[] }>('/api/announcements').then((anns) =>
            setAnnouncements(anns.announcements),
          ),
        );
      }
      if (canSee('contacts')) {
        tasks.push(
          apiFetch<{ submissions: ContactSubmission[]; emailForwardingConfigured: boolean }>(
            '/api/admin/contacts',
            { token },
          ).then((cnt) => {
            setContacts(cnt.submissions);
            setEmailForwardingConfigured(Boolean(cnt.emailForwardingConfigured));
          }),
        );
      }
      if (isFullAdmin) {
        tasks.push(
          apiFetch<{ staff: PublicStaffAccount[] }>('/api/admin/staff', { token }).then((st) => {
            setStaffAccounts(st.staff);
            const map: Record<string, StaffPermission[]> = {};
            for (const s of st.staff) {
              map[s.id] = s.permissions;
            }
            setEditingStaffPerms(map);
          }),
        );
      }
      if (canSee('audit')) {
        tasks.push(
          apiFetch<{ logs: AuditLog[] }>('/api/admin/audit-logs', { token }).then((logs) =>
            setAuditLogs(logs.logs),
          ),
        );
      }

      await Promise.all(tasks);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to load portal data.');
    } finally {
      setAlertsSyncing(false);
    }
  }, [token, isStaffOrAdmin, canSee, isFullAdmin, quizCourseId, fetchCheatingAlerts, syncExternalFromFirestore]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData, tab]);

  useEffect(() => {
    alertCountsRef.current = {
      totalLockedCount: cheatingAlerts.totalLockedCount,
      totalInvalidatedCount: cheatingAlerts.totalInvalidatedCount,
      activeCertificatesCount: cheatingAlerts.activeCertificatesCount,
      revokedCertificatesCount: cheatingAlerts.revokedCertificatesCount,
      totalMembersCount: cheatingAlerts.totalMembersCount,
      pendingCodingCount: cheatingAlerts.pendingCodingCount,
    };
  }, [cheatingAlerts]);

  // Instant real-time sync via Firestore onSnapshot (/adminAlerts)
  useEffect(() => {
    if (!isStaffOrAdmin || !auth.currentUser?.emailVerified) return;
    let initialLoad = true;
    const unsubscribe = subscribeToAdminAlertsFromFirestore((items) => {
      setLiveAlerts(items);
      let hasNewUnacked = false;
      for (const item of items) {
        if (!seenAlertIdsRef.current.has(item.id)) {
          seenAlertIdsRef.current.add(item.id);
          if (!initialLoad && !item.acknowledged) {
            hasNewUnacked = true;
          }
        }
      }
      if (hasNewUnacked) {
        void loadAdminData();
      }
      initialLoad = false;
    });
    return () => {
      unsubscribe();
    };
  }, [isStaffOrAdmin, loadAdminData]);

  // Instant real-time sync via authenticated SSE stream (/api/admin/events) when running on Express
  useEffect(() => {
    if (!token || !isStaffOrAdmin || token.startsWith('firebase-static-')) return;
    const rawBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '';
    const streamUrl = `${rawBase.replace(/\/+$/, '')}/api/admin/events`;
    let cancelled = false;
    let controller: AbortController | null = null;
    let retryTimer: number | undefined;

    const connectStream = async () => {
      if (cancelled) return;
      controller = new AbortController();
      try {
        const res = await fetch(streamUrl, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          throw new Error('SSE unavailable');
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';
          for (const frame of frames) {
            const line = frame.split('\n').find((l) => l.startsWith('data:'));
            if (!line) continue;
            try {
              const parsed = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;
              const rawType = typeof parsed.type === 'string' ? parsed.type : '';
              if (!rawType || rawType === 'connected') continue;
              const rawSev = parsed.severity;
              const severity: AdminAlertRecord['severity'] =
                rawSev === 'info' || rawSev === 'success' || rawSev === 'warning' || rawSev === 'critical'
                  ? rawSev
                  : 'info';
              const eventRecord: AdminAlertRecord = {
                id: typeof parsed.id === 'string' && parsed.id ? parsed.id : `evt-${Date.now()}`,
                type: rawType as AdminAlertRecord['type'],
                userId: typeof parsed.userId === 'string' ? parsed.userId : '',
                actorName: typeof parsed.actorName === 'string' && parsed.actorName ? parsed.actorName : 'Heurama Member',
                actorEmail: typeof parsed.actorEmail === 'string' ? parsed.actorEmail : '',
                title: typeof parsed.title === 'string' && parsed.title ? parsed.title : 'New Alert',
                detail: typeof parsed.detail === 'string' ? parsed.detail : '',
                severity,
                acknowledged: false,
                createdAt: typeof parsed.createdAt === 'string' && parsed.createdAt ? parsed.createdAt : new Date().toISOString(),
              };
              setSseEvents((prev) => [eventRecord, ...prev.filter((e) => e.id !== eventRecord.id)].slice(0, 12));
              void loadAdminData();
            } catch {
              // Ignore malformed SSE frame
            }
          }
        }
      } catch {
        // Reconnect gently if connection drops or backend is unavailable
      }
      if (!cancelled) {
        retryTimer = window.setTimeout(() => {
          void connectStream();
        }, 12000);
      }
    };

    void connectStream();

    return () => {
      cancelled = true;
      controller?.abort();
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [token, isStaffOrAdmin, loadAdminData]);

  // Lightweight fallback sync on focus and every 20s (uses ref so zero effect churn)
  useEffect(() => {
    if (!token || !isStaffOrAdmin) return;
    const syncAlerts = async () => {
      await syncExternalFromFirestore();
      const latest = await fetchCheatingAlerts();
      const prev = alertCountsRef.current;
      if (
        latest &&
        (latest.totalLockedCount !== prev.totalLockedCount ||
          latest.totalInvalidatedCount !== prev.totalInvalidatedCount ||
          latest.activeCertificatesCount !== prev.activeCertificatesCount ||
          latest.revokedCertificatesCount !== prev.revokedCertificatesCount ||
          latest.totalMembersCount !== prev.totalMembersCount ||
          latest.pendingCodingCount !== prev.pendingCodingCount)
      ) {
        void loadAdminData();
      }
    };

    const interval = window.setInterval(() => {
      void syncAlerts();
    }, 20000);
    const handleFocus = () => {
      void syncAlerts();
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [token, isStaffOrAdmin, fetchCheatingAlerts, syncExternalFromFirestore, loadAdminData]);

  const handleClaim = async (e: FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      await adminClaim(claimName, claimEmail, claimPasscode);
      setAdminStatus({ configured: true, mode: 'claimed-admin' });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to claim admin account.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      await adminLogin(loginIdentifier, loginPasscode);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid Admin / Staff credentials.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleAdminLogin = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle('admin');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Admin Sign-In failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const openHumanReview = (config: ReviewModalState) => {
    setReviewNoteInput('');
    setExtraEmailInput(config.extraEmailDefault || '');
    setReviewError(null);
    setReviewModal(config);
  };

  const executeReviewedAction = async (e: FormEvent) => {
    e.preventDefault();
    if (!reviewModal || reviewBusy) return;
    if (reviewNoteInput.trim().length < 4) {
      setReviewError('Please enter a brief review note (at least 4 characters).');
      return;
    }
    setReviewBusy(true);
    setReviewError(null);
    setActionError(null);
    try {
      await reviewModal.onConfirm(
        reviewNoteInput.trim(),
        reviewModal.extraEmailDefault !== undefined ? extraEmailInput.trim() : undefined,
      );
      setReviewModal(null);
      await loadAdminData();
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setReviewBusy(false);
    }
  };

  const handleCreateStaff = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || staffBusy) return;
    setStaffBusy(true);
    setActionError(null);
    setActionNotice(null);
    try {
      await apiFetch('/api/admin/staff', {
        method: 'POST',
        token,
        body: {
          username: staffUsername,
          name: staffName,
          email: staffEmail,
          password: staffPassword,
          role: staffRole,
          permissions: staffRole === 'admin' ? ALL_STAFF_PERMISSIONS : staffPermissions,
        },
      });
      setStaffUsername('');
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('');
      setActionNotice('New Admin / Staff account created.');
      await loadAdminData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create staff account.');
    } finally {
      setStaffBusy(false);
    }
  };

  const handleSaveStaffPermissions = async (staffId: string) => {
    if (!token || staffBusy) return;
    setStaffBusy(true);
    setActionError(null);
    setActionNotice(null);
    try {
      await apiFetch(`/api/admin/staff/${staffId}`, {
        method: 'PATCH',
        token,
        body: { permissions: editingStaffPerms[staffId] || [] },
      });
      setActionNotice('Updated staff visibility permissions.');
      await loadAdminData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update staff permissions.');
    } finally {
      setStaffBusy(false);
    }
  };

  const openRoleModal = (member: MemberRow) => {
    setRoleModalMember(member);
    setRoleModalRole(member.role);
    setRoleModalPerms(
      member.role === 'staff' && Array.isArray(member.permissions) && member.permissions.length > 0
        ? member.permissions
        : ['members', 'quiz-locks', 'contacts'],
    );
    setRoleModalNote('');
    setRoleModalError(null);
  };

  const handleRoleModalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !roleModalMember || roleModalBusy) return;
    if (roleModalNote.trim().length < 4) {
      setRoleModalError('Please enter a brief review note (at least 4 characters).');
      return;
    }
    if (roleModalRole === 'staff' && roleModalPerms.length === 0) {
      setRoleModalError('Select at least one Staff / Admin Console section for this staff member.');
      return;
    }
    setRoleModalBusy(true);
    setRoleModalError(null);
    setActionError(null);
    try {
      await apiFetch(`/api/admin/members/${roleModalMember.id}/role`, {
        method: 'PATCH',
        token,
        body: {
          role: roleModalRole,
          permissions: roleModalRole === 'staff' ? roleModalPerms : undefined,
          confirmAction: true,
          reviewNote: roleModalNote.trim(),
        },
      });
      await syncMemberMutationToFirestore(roleModalMember.firebaseUid || roleModalMember.id, {
        role: roleModalRole,
        permissions: roleModalRole === 'staff' ? roleModalPerms : undefined,
        email: roleModalMember.email,
      });
      setActionNotice(
        `Updated access for ${roleModalMember.name} (${roleModalMember.email}) to ${
          roleModalRole === 'student'
            ? 'Member Only (no admin access)'
            : roleModalRole === 'staff'
              ? `Staff (${roleModalPerms.length} sections)`
              : 'Full Administrator'
        }.`,
      );
      setRoleModalMember(null);
      await loadAdminData();
    } catch (err) {
      setRoleModalError(err instanceof Error ? err.message : 'Unable to update member role.');
    } finally {
      setRoleModalBusy(false);
    }
  };

  const generateHrStudentId = () => {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const digits = String(1000000 + (buf[0] % 9000000));
    return `HR${digits}`;
  };

  const isValidHrStudentId = (id: string) => /^HR[A-Z0-9_-]{2,18}$/.test(id.trim().toUpperCase());

  const normalizeTypedHrStudentId = (raw: string) => raw.replace(/[\s#]+/g, '').toUpperCase();

  const openCreateMemberModal = () => {
    setCmName('');
    setCmStudentId(generateHrStudentId());
    setCmEmail('');
    setCmPhone('');
    setCmSchool('');
    setCmDistrict('');
    setCmSections(['healthcare']);
    setCmError(null);
    setCreateMemberOpen(true);
  };

  const handleCreateMemberSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || cmBusy) return;
    const cleanName = cmName.trim();
    const cleanEmail = cmEmail.trim().toLowerCase();
    const cleanStudentId = normalizeTypedHrStudentId(cmStudentId);
    const cleanPhone = cmPhone.trim();
    const cleanSchool = cmSchool.trim();
    const cleanDistrict = cmDistrict.trim();

    if (cleanName.length < 2) {
      setCmError('Full name is required (at least 2 characters).');
      return;
    }
    if (!isValidHrStudentId(cleanStudentId)) {
      setCmError('Heurama Student ID must start with HR followed by 2-18 letters, numbers, hyphens, or underscores (e.g. HR2026418).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setCmError('Please enter a valid email address.');
      return;
    }
    if (cmSections.length === 0) {
      setCmError('Select at least one learning track.');
      return;
    }

    setCmBusy(true);
    setCmError(null);
    setActionError(null);
    try {
      const data = await apiFetch<{ member: PublicUser }>('/api/admin/members', {
        method: 'POST',
        token,
        body: {
          name: cleanName,
          memberNumber: cleanStudentId,
          email: cleanEmail,
          phoneNumber: cleanPhone || undefined,
          schoolName: cleanSchool || undefined,
          districtName: cleanDistrict || undefined,
          trackInterest: cmSections[0],
          selectedSections: cmSections,
        },
      });
      const created = data.member;
      if (!token.startsWith('firebase-static-') && created?.id && auth.currentUser?.emailVerified) {
        await createMemberProfileInFirestore({
          id: created.id,
          memberNumber: created.memberNumber || cleanStudentId,
          name: created.name || cleanName,
          email: created.email || cleanEmail,
          phoneNumber: cleanPhone || undefined,
          schoolName: cleanSchool || undefined,
          districtName: cleanDistrict || undefined,
          trackInterest: cmSections[0],
          selectedSections: cmSections,
        }).catch(() => {});
      }
      setActionNotice(
        `Created member account for ${created?.name || cleanName} with Heurama Student ID ${created?.memberNumber || cleanStudentId}.`,
      );
      setCreateMemberOpen(false);
      await loadAdminData();
    } catch (err) {
      setCmError(err instanceof Error ? err.message : 'Unable to create member account.');
    } finally {
      setCmBusy(false);
    }
  };

  const openProfileModal = (member: MemberRow) => {
    setProfileModalMember(member);
    setProfileModalName(member.name);
    setProfileModalStudentId(member.memberNumber || generateHrStudentId());
    setProfileModalEmail(member.email || '');
    setProfileModalPhone(member.phoneNumber || '');
    setProfileModalSchool(member.schoolName || '');
    setProfileModalDistrict(member.districtName || '');
    setProfileModalSections(
      member.selectedSections && member.selectedSections.length > 0
        ? member.selectedSections
        : [member.trackInterest || 'healthcare'],
    );
    setProfileModalNote('');
    setProfileModalError(null);
  };

  const handleProfileModalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !profileModalMember || profileModalBusy) return;
    const cleanName = profileModalName.trim();
    const cleanStudentId = normalizeTypedHrStudentId(profileModalStudentId);
    const cleanEmail = profileModalEmail.trim().toLowerCase();
    const cleanPhone = profileModalPhone.trim();
    const cleanSchool = profileModalSchool.trim();
    const cleanDistrict = profileModalDistrict.trim();

    if (cleanName.length < 2) {
      setProfileModalError('Member name must be at least 2 characters.');
      return;
    }
    if (!isValidHrStudentId(cleanStudentId)) {
      setProfileModalError('Heurama Student ID must start with HR followed by 2-18 letters, numbers, hyphens, or underscores (e.g. HR2026418).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setProfileModalError('Please enter a valid email address.');
      return;
    }
    if (profileModalSections.length === 0) {
      setProfileModalError('Select at least one learning section.');
      return;
    }
    if (profileModalNote.trim().length < 4) {
      setProfileModalError('Please enter a brief review note (at least 4 characters).');
      return;
    }
    setProfileModalBusy(true);
    setProfileModalError(null);
    setActionError(null);
    try {
      const updated = await apiFetch<{ member?: PublicUser }>(
        `/api/admin/members/${profileModalMember.id}/profile`,
        {
          method: 'PATCH',
          token,
          body: {
            name: cleanName,
            memberNumber: cleanStudentId,
            email: cleanEmail,
            phoneNumber: cleanPhone,
            schoolName: cleanSchool,
            districtName: cleanDistrict,
            trackInterest: profileModalSections[0],
            selectedSections: profileModalSections,
            confirmAction: true,
            reviewNote: profileModalNote.trim(),
          },
        },
      );
      const savedId = updated.member?.memberNumber || cleanStudentId;
      await syncMemberMutationToFirestore(profileModalMember.firebaseUid || profileModalMember.id, {
        name: cleanName,
        memberNumber: savedId,
        email: cleanEmail,
        phoneNumber: cleanPhone,
        schoolName: cleanSchool,
        districtName: cleanDistrict,
        trackInterest: profileModalSections[0],
        selectedSections: profileModalSections,
      });
      setActionNotice(`Updated details for ${cleanName} (Student ID: ${savedId}).`);
      setProfileModalMember(null);
      await loadAdminData();
    } catch (err) {
      setProfileModalError(err instanceof Error ? err.message : 'Unable to update member details.');
    } finally {
      setProfileModalBusy(false);
    }
  };

  const handleGrantMemberAccess = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !grantMemberId || grantBusy) return;
    if (grantRole === 'staff' && grantPermissions.length === 0) {
      setActionError('Select at least one console section for this staff member.');
      return;
    }
    if (grantNote.trim().length < 4) {
      setActionError('Please enter a brief justification note (at least 4 characters).');
      return;
    }
    setGrantBusy(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const target = members.find((m) => m.id === grantMemberId);
      await apiFetch(`/api/admin/members/${grantMemberId}/role`, {
        method: 'PATCH',
        token,
        body: {
          role: grantRole,
          permissions: grantRole === 'staff' ? grantPermissions : undefined,
          confirmAction: true,
          reviewNote: grantNote.trim(),
        },
      });
      if (target) {
        await syncMemberMutationToFirestore(target.firebaseUid || target.id, {
          role: grantRole,
          permissions: grantRole === 'staff' ? grantPermissions : undefined,
          email: target.email,
        });
      }
      setActionNotice(
        `Updated ${target?.name || 'member'} access to ${
          grantRole === 'admin'
            ? 'Full Administrator'
            : grantRole === 'staff'
              ? `Staff (${grantPermissions.length} sections)`
              : 'Member Only'
        }.`,
      );
      await loadAdminData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update member access.');
    } finally {
      setGrantBusy(false);
    }
  };

  const handleSaveElevatedMemberPerms = async (member: MemberRow) => {
    if (!token || staffBusy) return;
    const perms = editingMemberPerms[member.id] || [];
    if (perms.length === 0) {
      setActionError('Select at least one console section, or click Revoke to Member Only.');
      return;
    }
    setStaffBusy(true);
    setActionError(null);
    setActionNotice(null);
    try {
      await apiFetch(`/api/admin/members/${member.id}/role`, {
        method: 'PATCH',
        token,
        body: {
          role: 'staff',
          permissions: perms,
          confirmAction: true,
          reviewNote: 'Updated allowed console sections on Staff & Permissions console',
        },
      });
      await syncMemberMutationToFirestore(member.firebaseUid || member.id, {
        role: 'staff',
        permissions: perms,
        email: member.email,
      });
      setActionNotice(`Saved allowed sections for ${member.name}.`);
      await loadAdminData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save member permissions.');
    } finally {
      setStaffBusy(false);
    }
  };

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (memberRoleFilter === 'suspended' && m.accountStatus !== 'suspended') return false;
      if (memberRoleFilter === 'student' && m.role !== 'student') return false;
      if (memberRoleFilter === 'staff' && m.role !== 'staff') return false;
      if (memberRoleFilter === 'admin' && m.role !== 'admin') return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.memberNumber.toLowerCase().includes(q) ||
        (m.schoolName || '').toLowerCase().includes(q)
      );
    });
  }, [members, memberSearch, memberRoleFilter]);

  const elevatedMembers = useMemo(
    () => members.filter((m) => m.role === 'admin' || m.role === 'staff'),
    [members],
  );

  const handleCreateCourse = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || courseBusy) return;
    setCourseBusy(true);
    setActionError(null);
    setActionNotice(null);
    try {
      await apiFetch('/api/admin/courses', {
        method: 'POST',
        token,
        body: {
          title: newCourseTitle,
          track: newCourseTrack,
          level: newCourseLevel,
          estimatedHours: Number(newCourseHours) || 3,
          description: newCourseDesc,
          lessons: newLessonTitle
            ? [
                {
                  title: newLessonTitle,
                  durationMinutes: 45,
                  summary: newLessonBody.slice(0, 180),
                  contentSections: [{ heading: newLessonTitle, body: newLessonBody || newCourseDesc }],
                },
              ]
            : undefined,
        },
      });
      setNewCourseTitle('');
      setNewCourseDesc('');
      setNewLessonTitle('');
      setNewLessonBody('');
      setActionNotice('Course published to catalog.');
      await loadAdminData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create course.');
    } finally {
      setCourseBusy(false);
    }
  };

  const handleTogglePublishCourse = async (course: Course) => {
    if (!token) return;
    setActionError(null);
    try {
      await apiFetch(`/api/admin/courses/${course.id}`, {
        method: 'PUT',
        token,
        body: { published: !course.published },
      });
      setActionNotice(`Course "${course.title}" ${!course.published ? 'published' : 'unpublished'}.`);
      await loadAdminData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update course.');
    }
  };

  const handleCreateQuiz = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || quizBusy) return;
    setQuizBusy(true);
    setActionError(null);
    setActionNotice(null);
    try {
      await apiFetch('/api/admin/quizzes', {
        method: 'POST',
        token,
        body: {
          courseId: quizCourseId,
          title: quizTitle,
          passingScore: 70,
          questions: [
            {
              prompt: quizPrompt,
              options: [quizOptA, quizOptB, quizOptC].filter(Boolean),
              correctIndex: quizCorrectIdx,
              explanation: quizExplanation,
            },
          ],
        },
      });
      setQuizTitle('');
      setQuizPrompt('');
      setQuizOptA('');
      setQuizOptB('');
      setQuizOptC('');
      setQuizExplanation('');
      setActionNotice('New quiz created and linked to course.');
      await loadAdminData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create quiz.');
    } finally {
      setQuizBusy(false);
    }
  };

  const handleCreateAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || annBusy) return;
    setAnnBusy(true);
    setActionError(null);
    setActionNotice(null);
    try {
      await apiFetch('/api/admin/announcements', {
        method: 'POST',
        token,
        body: { title: annTitle, category: annCategory, body: annBody },
      });
      setAnnTitle('');
      setAnnBody('');
      setActionNotice('Public announcement posted.');
      await loadAdminData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to post announcement.');
    } finally {
      setAnnBusy(false);
    }
  };

  const handleContactStatus = async (id: string, status: 'new' | 'reviewed' | 'resolved') => {
    if (!token) return;
    try {
      await apiFetch(`/api/admin/contacts/${id}`, {
        method: 'PATCH',
        token,
        body: { status },
      });
      await loadAdminData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update submission.');
    }
  };

  if (loadingAuth && !user) {
    return (
      <div className="min-h-[75vh] bg-[#FAF9F7] py-16 dark:bg-[#0D0E10]">
        <div className="mx-auto max-w-md px-4">
          <LifeVikaSectionLoader label="Verifying Admin / Staff session..." />
        </div>
      </div>
    );
  }

  if (!isStaffOrAdmin) {
    if (user && user.role === 'student') {
      return (
        <div className="min-h-[75vh] bg-[#FAF9F7] py-14 dark:bg-[#0D0E10]">
          <div className="mx-auto max-w-md px-4">
            <div className="rounded-xl border border-[#E4E2DC] bg-white p-7 sm:p-8 shadow-sm dark:border-white/[0.08] dark:bg-[#15171B]">
              <div className="flex items-center gap-3">
                <LifeVikaEmblem className="h-11 w-11 shrink-0" />
                <div>
                  <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                    Member Session Active
                  </p>
                  <p className="font-display text-sm font-bold text-[#111214] dark:text-white">
                    Heurama Learning Portal
                  </p>
                </div>
              </div>
              <h1 className="mt-4 font-display text-2xl font-extrabold text-[#111214] dark:text-white">
                Restricted Area
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                You are currently signed in as a student member ({user.email}). Administrative tools are not available to member accounts.
              </p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/dashboard')}
                    className="h-10 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                  >
                    Return to Member Dashboard
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void logout('/')}
                  className="h-10 rounded-lg border border-[#D4D1C9] bg-white px-4 text-xs font-semibold text-[#111214] transition-colors hover:bg-[#FAF9F7] dark:border-white/15 dark:bg-[#15171B] dark:text-slate-200"
                >
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    const isUnclaimed = adminStatus && !adminStatus.configured;

    return (
      <div className="min-h-[75vh] bg-[#FAF9F7] py-14 dark:bg-[#0D0E10]">
        <div className="mx-auto max-w-md px-4">
          <div className="rounded-xl border border-[#E4E2DC] bg-white p-7 sm:p-8 shadow-sm dark:border-white/[0.08] dark:bg-[#15171B]">
            <div className="flex items-center gap-3">
              <LifeVikaEmblem className="h-11 w-11 shrink-0" />
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#8C6A36] dark:text-[#D4B483]">
                <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Heurama Administration</span>
              </div>
            </div>

            {isUnclaimed ? (
              <>
                <h1 className="mt-4 font-display text-2xl font-extrabold text-[#111214] dark:text-white">
                  Claim Primary Admin Account
                </h1>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  No environment passcode (<span className="font-mono">ADMIN_PASSCODE</span>) or claimed admin credential exists yet. Claim the primary Admin account below; this setup locks automatically once claimed.
                </p>
                <form onSubmit={handleClaim} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="claim-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Admin Name
                    </label>
                    <input
                      id="claim-name"
                      type="text"
                      required
                      minLength={2}
                      value={claimName}
                      onChange={(e) => setClaimName(e.target.value)}
                      placeholder="Heurama Director"
                      className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="claim-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Admin Email
                    </label>
                    <input
                      id="claim-email"
                      type="email"
                      required
                      value={claimEmail}
                      onChange={(e) => setClaimEmail(e.target.value)}
                      className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="claim-pass" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Admin Password (min 8 chars, letters &amp; numbers)
                    </label>
                    <input
                      id="claim-pass"
                      type="password"
                      required
                      minLength={8}
                      value={claimPasscode}
                      onChange={(e) => setClaimPasscode(e.target.value)}
                      className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                    />
                  </div>
                  {authError && (
                    <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
                      {authError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="h-11 w-full rounded-lg bg-[#111214] text-sm font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                  >
                    {authBusy ? 'Locking & Initializing...' : 'Claim Admin Access'}
                  </button>
                </form>
              </>
            ) : (
              <>
                <h1 className="mt-4 font-display text-2xl font-extrabold text-[#111214] dark:text-white">
                  Admin / Staff Login
                </h1>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Restricted to authorized Heurama administrators and staff. Server-side permission controls limit each staff account to the sections approved by the primary administrator.
                </p>
                <div className="mt-5">
                  <GoogleSignInButton
                    label={authBusy ? 'Verifying Google Account...' : 'Sign In with Google (Authorized Admin / Staff)'}
                    disabled={authBusy}
                    onClick={handleGoogleAdminLogin}
                  />
                  {adminStatus?.mode === 'firebase-static' ? (
                    authError ? (
                      <p role="alert" className="mt-3 text-xs font-medium text-rose-700 dark:text-rose-400">
                        {authError}
                      </p>
                    ) : null
                  ) : (
                    <div className="my-4 flex items-center gap-3">
                      <div className="h-px flex-1 bg-slate-200 dark:bg-white/[0.06]" />
                      <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        or admin / staff credentials
                      </span>
                      <div className="h-px flex-1 bg-slate-200 dark:bg-white/[0.06]" />
                    </div>
                  )}
                </div>
                {adminStatus?.mode !== 'firebase-static' && (
                  <form onSubmit={handleAdminLogin} className="space-y-4">
                    <div>
                      <label htmlFor="adm-id" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Username or Email
                      </label>
                      <input
                        id="adm-id"
                        type="text"
                        required
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="username or lifevikasupport@gmail.com"
                        className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-pass" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Password / Passcode
                      </label>
                      <input
                        id="adm-pass"
                        type="password"
                        required
                        value={loginPasscode}
                        onChange={(e) => setLoginPasscode(e.target.value)}
                        className="mt-1 h-11 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>
                    {authError && (
                      <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
                        {authError}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="h-11 w-full rounded-lg bg-[#111214] text-sm font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                    >
                      {authBusy ? 'Verifying...' : 'Sign In'}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[75vh] bg-[#FAF9F7] py-10 dark:bg-[#0D0E10]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E4E2DC] pb-6 sm:flex-row sm:items-center dark:border-white/[0.08]">
          <div>
            <p className="text-xs font-semibold text-[#8C6A36] dark:text-[#D4B483]">
              Heurama {user?.role === 'admin' ? 'Administrator' : 'Staff'} Console · {user?.username || user?.email}
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-[#111214] sm:text-3xl dark:text-white">
              Admin / Staff Portal
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAdminData()}
              disabled={alertsSyncing}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#D4D1C9] bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-[#FAF9F7] disabled:opacity-60 dark:border-white/15 dark:bg-[#15171B] dark:text-slate-200 dark:hover:bg-white/[0.06]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${alertsSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh Data
            </button>
            <button
              type="button"
              onClick={() => void logout('/')}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#D4D1C9] bg-white px-4 text-xs font-semibold text-slate-700 dark:border-white/15 dark:bg-[#15171B] dark:text-slate-200"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Permission-Scoped Navigation Tabs */}
        <div className="mt-6 flex flex-wrap gap-1.5 rounded-lg border border-[#E4E2DC] bg-white p-1 dark:border-white/[0.08] dark:bg-[#15171B]">
          {availableTabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                    : 'text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {item.label}
                {item.badge ? (
                  <span className="ml-0.5 rounded bg-rose-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Live Academic Integrity & Cheating Alerts Banner (Visible across Console) */}
        {(cheatingAlerts.totalLockedCount > 0 || cheatingAlerts.totalInvalidatedCount > 0) && (
          <div
            role="alert"
            className={`mt-5 rounded-xl border p-4 sm:p-5 ${
              cheatingAlerts.totalLockedCount > 0
                ? 'border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40'
                : 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/35'
            }`}
          >
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5">
                <ShieldAlert
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    cheatingAlerts.totalLockedCount > 0
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <h2
                    className={`font-display text-sm sm:text-base font-bold ${
                      cheatingAlerts.totalLockedCount > 0
                        ? 'text-rose-900 dark:text-rose-200'
                        : 'text-amber-950 dark:text-amber-200'
                    }`}
                  >
                    {cheatingAlerts.totalLockedCount > 0
                      ? `Live Cheating Alert: ${cheatingAlerts.totalLockedCount} Quiz Lock${
                          cheatingAlerts.totalLockedCount === 1 ? '' : 's'
                        } Pending Review`
                      : `Cheating Log Notice: ${cheatingAlerts.totalInvalidatedCount} Invalidated Attempt${
                          cheatingAlerts.totalInvalidatedCount === 1 ? '' : 's'
                        } On File`}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
                    Real-time academic integrity alerts automatically appear here when a student switches tabs, copies, prints, or triggers screenshot protection during a quiz.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void loadAdminData()}
                  disabled={alertsSyncing}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:bg-[#15171B] dark:text-white whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${alertsSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  Refresh Alerts
                </button>
                {canSee('quiz-locks') && tab !== 'quiz-locks' && (
                  <button
                    type="button"
                    onClick={() => setTab('quiz-locks')}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#111214] px-3.5 text-xs font-semibold text-white hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10] whitespace-nowrap"
                  >
                    Review &amp; Unlock in Cheating &amp; Locks →
                  </button>
                )}
              </div>
            </div>

            {cheatingAlerts.activeLocks.length > 0 ? (
              <div className="mt-3 space-y-2">
                {cheatingAlerts.activeLocks.slice(0, 4).map((lock) => (
                  <div
                    key={lock.id}
                    className="flex flex-col justify-between gap-2 rounded-lg border border-rose-200 bg-white/90 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center dark:border-rose-900/60 dark:bg-[#111215]"
                  >
                    <div>
                      <p className="font-semibold text-[#111214] dark:text-white">
                        <span className="mr-1.5 font-mono text-[11px] text-rose-700 dark:text-rose-400">
                          [{lock.scope === 'lesson' ? 'Lesson Quiz' : 'Mastery Quiz'}]
                        </span>
                        {lock.studentName} ({lock.studentEmail}) · ID:{' '}
                        <span className="font-mono">{lock.memberNumber}</span>
                        {lock.schoolName ? ` · School: ${lock.schoolName}` : ''}
                      </p>
                      <p className="mt-0.5 text-rose-700 dark:text-rose-300">
                        {lock.quizTitle}: {lock.reason}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {new Date(lock.lockedAt).toLocaleString('en-US')}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              cheatingAlerts.recentInvalidated.length > 0 && (
                <div className="mt-3 space-y-2">
                  {cheatingAlerts.recentInvalidated.slice(0, 3).map((att) => (
                    <div
                      key={att.id}
                      className="flex flex-col justify-between gap-2 rounded-lg border border-amber-200 bg-white/90 px-3.5 py-2 text-xs sm:flex-row sm:items-center dark:border-amber-900/60 dark:bg-[#111215]"
                    >
                      <p className="text-slate-800 dark:text-slate-200">
                        <strong>{att.studentName}</strong> ({att.studentEmail}) · {att.quizTitle} —{' '}
                        <span className="text-rose-700 dark:text-rose-400">{att.reason}</span>
                      </p>
                      <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        {new Date(att.submittedAt).toLocaleString('en-US')}
                      </span>
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        )}

        {(() => {
          const mergedUnread = [
            ...sseEvents.filter((e) => !e.acknowledged),
            ...liveAlerts.filter((a) => !a.acknowledged),
          ].slice(0, 5);
          if (mergedUnread.length === 0) return null;
          return (
            <div className="mt-4 rounded-xl border border-[#8C6A36]/45 bg-[#FAF7EF] p-4 dark:border-[#D4B483]/35 dark:bg-[#15171B]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                  Live Admin Alerts ({mergedUnread.length})
                </p>
                <button
                  type="button"
                  onClick={() => {
                    for (const item of liveAlerts.filter((a) => !a.acknowledged)) {
                      void acknowledgeAdminAlertInFirestore(item.id);
                    }
                    setSseEvents([]);
                  }}
                  className="text-xs font-semibold text-[#8C6A36] hover:underline dark:text-[#D4B483]"
                >
                  Dismiss All
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {mergedUnread.map((alert) => (
                  <div
                    key={alert.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E4E2DC] bg-white px-3.5 py-2.5 text-xs dark:border-white/[0.08] dark:bg-[#0D0E10]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#111214] dark:text-white">
                        {alert.title}
                      </p>
                      <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                        {alert.detail}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {new Date(alert.createdAt).toLocaleTimeString('en-US')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (alert.id.startsWith('evt-')) {
                            setSseEvents((prev) => prev.filter((e) => e.id !== alert.id));
                          } else {
                            void acknowledgeAdminAlertInFirestore(alert.id);
                          }
                        }}
                        aria-label="Acknowledge alert"
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-[#D4D1C9] px-2 text-[11px] font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:text-white"
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Ack
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {actionNotice && (
          <div
            role="status"
            className="mt-4 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            {actionNotice}
          </div>
        )}
        {actionError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
          >
            {actionError}
          </div>
        )}

        {/* Analytics Tab */}
        {tab === 'analytics' && overview && canSee('analytics') && (
          <div className="mt-8 space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-xl border border-[#E4E2DC] bg-white p-5 dark:border-white/[0.08] dark:bg-[#15171B]">
                <p className="text-xs text-slate-500 dark:text-slate-400">Student Members</p>
                <p className="mt-1 font-display text-2xl font-bold text-[#111214] tabular-nums dark:text-white">
                  {overview.totalMembers}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E2DC] bg-white p-5 dark:border-white/[0.08] dark:bg-[#15171B]">
                <p className="text-xs text-slate-500 dark:text-slate-400">Course Enrollments</p>
                <p className="mt-1 font-display text-2xl font-bold text-[#111214] tabular-nums dark:text-white">
                  {overview.totalEnrollments}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E2DC] bg-white p-5 dark:border-white/[0.08] dark:bg-[#15171B]">
                <p className="text-xs text-slate-500 dark:text-slate-400">Quiz Pass Rate</p>
                <p className="mt-1 font-display text-2xl font-bold text-[#111214] tabular-nums dark:text-white">
                  {overview.quizPassRate}%
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E2DC] bg-white p-5 dark:border-white/[0.08] dark:bg-[#15171B]">
                <p className="text-xs text-slate-500 dark:text-slate-400">Locked Quizzes Pending</p>
                <p className="mt-1 font-display text-2xl font-bold text-rose-700 tabular-nums dark:text-rose-400">
                  {Math.max(overview.lockedQuizzesCount, cheatingAlerts.totalLockedCount)}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
              <h2 className="font-display text-base font-bold text-[#111214] dark:text-white">
                Enrollments by Program Track
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                {(['healthcare', 'business', 'computer-science'] as ProgramTrack[]).map((t) => (
                  <div
                    key={t}
                    className="rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-4 dark:border-white/[0.08] dark:bg-[#0D0E10]"
                  >
                    <p className="text-xs text-slate-500 dark:text-slate-400">{TRACK_LABELS[t]}</p>
                    <p className="mt-1 font-display text-xl font-bold text-[#111214] tabular-nums dark:text-white">
                      {overview.trackEnrollments[t]}
                    </p>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                Active Certificates: {overview.activeCertificates} · Pending Coding Grading:{' '}
                {overview.pendingCodingSubmissions ?? 0} · Open Form Inquiries: {overview.openContacts} · Invalidated
                Cheating Attempts: {Math.max(overview.invalidatedAttempts, cheatingAlerts.totalInvalidatedCount)}
              </p>
            </div>

            {/* Live Cheating Activity Summary on Overview Tab */}
            <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                  <h2 className="font-display text-base font-bold text-[#111214] dark:text-white">
                    Recent Cheating Violations &amp; Active Locks ({cheatingAlerts.recentInvalidated.length})
                  </h2>
                </div>
                {canSee('quiz-locks') && (
                  <button
                    type="button"
                    onClick={() => setTab('quiz-locks')}
                    className="text-xs font-semibold text-[#8C6A36] hover:underline dark:text-[#D4B483]"
                  >
                    Manage All Locks &amp; Records →
                  </button>
                )}
              </div>
              {cheatingAlerts.recentInvalidated.length === 0 ? (
                <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
                  No cheating violations detected. Active proctoring monitors tab switching, closing, copying, printing, and screenshot shortcuts in real time.
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {cheatingAlerts.recentInvalidated.slice(0, 8).map((att) => (
                    <div
                      key={att.id}
                      className="rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] px-4 py-3 text-xs dark:border-white/[0.08] dark:bg-[#0D0E10]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-[#111214] dark:text-white">
                          <span className="mr-1.5 font-mono text-[11px] text-[#8C6A36] dark:text-[#D4B483]">
                            {att.scope === 'lesson' ? '[Lesson Quiz]' : '[Mastery Quiz]'}
                          </span>
                          {att.studentName} ({att.studentEmail}) · ID:{' '}
                          <span className="font-mono">{att.memberNumber}</span>
                          {att.schoolName ? ` · School: ${att.schoolName}` : ''}
                        </p>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          {new Date(att.submittedAt).toLocaleString('en-US')}
                        </span>
                      </div>
                      <p className="mt-1 font-medium text-slate-700 dark:text-slate-300">{att.quizTitle}</p>
                      <p className="mt-0.5 text-rose-700 dark:text-rose-400">0% Invalidated — {att.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Computer Science Coding Labs & Coding Exam Grading Tab */}
        {tab === 'coding' && canSee('coding') && (
          <div className="mt-8 rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
            <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
              Computer Science Coding Labs &amp; Coding Exam Grading
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Students must submit coding labs and the Lesson 20 Capstone Coding Exam for Administrator review. Approving a submission as Passed unlocks their Computer Science certificate eligibility.
            </p>

            {codingSubmissions.length === 0 ? (
              <p className="mt-5 text-sm text-slate-600 dark:text-slate-300">
                No coding lab or Coding Exam submissions awaiting review yet.
              </p>
            ) : (
              <div className="mt-5 space-y-5">
                {codingSubmissions.map((sub) => {
                  const draft = codingDrafts[sub.id] || {
                    scorePercent: sub.scorePercent ?? 90,
                    adminFeedback: sub.adminFeedback || '',
                  };
                  return (
                    <div
                      key={sub.id}
                      className="rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-5 dark:border-white/[0.08] dark:bg-[#0D0E10]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className={`rounded px-2 py-0.5 font-mono font-bold uppercase ${
                                sub.isExam
                                  ? 'bg-[#111214] text-[#8C6A36] dark:text-[#D4B483] dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                                  : 'bg-slate-200 text-slate-800 dark:bg-white/[0.06] dark:text-slate-200'
                              }`}
                            >
                              {sub.isExam ? 'Official Coding Exam' : 'Coding Lab'} · {sub.language}
                            </span>
                            <span
                              className={`font-semibold ${
                                sub.status === 'passed'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : sub.status === 'revision_requested'
                                    ? 'text-rose-700 dark:text-rose-400'
                                    : 'text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {sub.status === 'passed'
                                ? `Passed (${sub.scorePercent ?? 100}%)`
                                : sub.status === 'revision_requested'
                                  ? 'Revision Requested'
                                  : 'Pending Admin Grade'}
                            </span>
                          </div>
                          <h3 className="mt-1.5 font-display text-base font-bold text-[#111214] dark:text-white">
                            {sub.exerciseTitle} — {sub.courseTitle}
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                            {sub.studentName} ({sub.studentEmail}) · Student ID:{' '}
                            <span className="font-mono font-semibold">{sub.memberNumber}</span>
                            {sub.schoolName ? ` · School: ${sub.schoolName}` : ''} · Submitted{' '}
                            {new Date(sub.submittedAt).toLocaleString('en-US')}
                          </p>
                          {sub.studentNotes && (
                            <p className="mt-2 rounded border border-[#E4E2DC] bg-white px-3 py-2 text-xs text-slate-700 dark:border-white/[0.08] dark:bg-[#15171B] dark:text-slate-300">
                              <strong className="font-semibold">Student Notes:</strong> {sub.studentNotes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 rounded-lg border border-slate-800 bg-[#050C18] p-3.5 overflow-x-auto">
                        <pre className="font-mono text-xs leading-relaxed text-slate-100 whitespace-pre-wrap">
                          {sub.code}
                        </pre>
                      </div>

                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
                        <div className="sm:col-span-2">
                          <label
                            htmlFor={`grade-score-${sub.id}`}
                            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            Score (0–100)
                          </label>
                          <input
                            id={`grade-score-${sub.id}`}
                            type="number"
                            min={0}
                            max={100}
                            value={draft.scorePercent}
                            onChange={(e) =>
                              setCodingDrafts((prev) => ({
                                ...prev,
                                [sub.id]: { ...draft, scorePercent: Number(e.target.value) },
                              }))
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-[#D4D1C9] bg-white px-2.5 text-sm tabular-nums dark:border-white/15 dark:bg-[#15171B] dark:text-white"
                          />
                        </div>
                        <div className="sm:col-span-6">
                          <label
                            htmlFor={`grade-fb-${sub.id}`}
                            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            Feedback for Student
                          </label>
                          <input
                            id={`grade-fb-${sub.id}`}
                            type="text"
                            value={draft.adminFeedback}
                            onChange={(e) =>
                              setCodingDrafts((prev) => ({
                                ...prev,
                                [sub.id]: { ...draft, adminFeedback: e.target.value },
                              }))
                            }
                            placeholder="Optional grading notes on correctness and edge cases..."
                            className="mt-1 h-9 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs dark:border-white/15 dark:bg-[#15171B] dark:text-white"
                          />
                        </div>
                        <div className="flex flex-wrap gap-2 sm:col-span-4 sm:justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              openHumanReview({
                                title: `Approve & Pass "${sub.exerciseTitle}"`,
                                description: `Record score ${draft.scorePercent}% (Passed) for ${sub.studentName} (${sub.studentEmail}).`,
                                confirmLabel: 'Finalize Pass Grade',
                                onConfirm: async (reviewNote) => {
                                  await apiFetch(`/api/admin/coding-submissions/${sub.id}/grade`, {
                                    method: 'PATCH',
                                    token,
                                    body: {
                                      status: 'passed',
                                      scorePercent: draft.scorePercent,
                                      adminFeedback: draft.adminFeedback,
                                      confirmAction: true,
                                      reviewNote,
                                    },
                                  });
                                  setActionNotice(
                                    `Approved "${sub.exerciseTitle}" (${draft.scorePercent}%) for ${sub.studentName}.`,
                                  );
                                },
                              })
                            }
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Approve &amp; Pass
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openHumanReview({
                                title: `Request Revision on "${sub.exerciseTitle}"`,
                                description: `Return submission to ${sub.studentName} for revision before certificate eligibility unlocks.`,
                                confirmLabel: 'Request Revision',
                                onConfirm: async (reviewNote) => {
                                  await apiFetch(`/api/admin/coding-submissions/${sub.id}/grade`, {
                                    method: 'PATCH',
                                    token,
                                    body: {
                                      status: 'revision_requested',
                                      scorePercent: Math.min(65, draft.scorePercent),
                                      adminFeedback: draft.adminFeedback || reviewNote,
                                      confirmAction: true,
                                      reviewNote,
                                    },
                                  });
                                  setActionNotice(`Requested revision from ${sub.studentName}.`);
                                },
                              })
                            }
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 text-xs font-semibold text-rose-700 dark:border-rose-800 dark:bg-[#15171B] dark:text-rose-400"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            Request Revision
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Quiz Locks & Permanent Cheating Records Tab */}
        {tab === 'quiz-locks' && canSee('quiz-locks') && (
          <div className="mt-8 space-y-6">
            <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                Permanent Cheating Records &amp; Quiz Unlock Queue
              </h2>
              <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                Permanent Retention Policy: All cheating records (quiz locks and invalidated 0% attempts) remain permanently on file with Heurama Admin / Staff — even if a quiz is unlocked or an account is suspended, deactivated, or deleted.
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Violation alerts are directed to <span className="font-medium">lifevikasupport@gmail.com</span> (
                {emailForwardingConfigured ? 'email forwarding active' : 'set RESEND_API_KEY for live email delivery'}) and flagged for the student&apos;s School Administration Team.
              </p>

              {quizLocks.length === 0 ? (
                <p className="mt-5 text-sm text-slate-600 dark:text-slate-300">
                  No academic integrity quiz locks recorded.
                </p>
              ) : (
                <div className="mt-5 space-y-3">
                  {quizLocks.map((lock) => (
                    <div
                      key={lock.id}
                      className="flex flex-col justify-between gap-4 rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-4 sm:flex-row sm:items-center dark:border-white/[0.08] dark:bg-[#0D0E10]"
                    >
                      <div>
                        <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          Student ID:{' '}
                          <span className="font-mono font-semibold text-[#111214] dark:text-[#D4B483]">
                            {lock.memberNumber}
                          </span>{' '}
                          {lock.previousMemberNumbers && lock.previousMemberNumbers.length > 0
                            ? `(Prior IDs: ${lock.previousMemberNumbers.join(', ')}) `
                            : ''}
                          · Lock #{lock.lockCount} ·{' '}
                          <span
                            className={
                              lock.status === 'locked'
                                ? 'font-semibold text-rose-700 dark:text-rose-400'
                                : 'font-semibold text-emerald-700 dark:text-emerald-400'
                            }
                          >
                            {lock.status === 'locked' ? 'Locked' : 'Unlocked (Record On File)'}
                          </span>
                          {lock.adminNotifiedByEmail ? ' · Admin Emailed' : ''}
                          {lock.schoolTeamNotified ? ' · School Administration Team Notified' : ''}
                        </p>
                        <p className="mt-1 font-display text-base font-bold text-[#111214] dark:text-white">
                          <span className="mr-1.5 font-mono text-xs font-semibold text-[#8C6A36] dark:text-[#D4B483]">
                            {lock.scope === 'lesson' ? '[Lesson Quiz]' : '[Mastery Quiz]'}
                          </span>
                          {lock.studentName} ({lock.studentEmail}) — {lock.quizTitle}
                        </p>
                        {lock.schoolName && (
                          <p className="mt-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                            School: {lock.schoolName}
                          </p>
                        )}
                        {lock.accountStatusNote && (
                          <p className="mt-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                            Account Note: {lock.accountStatusNote}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-rose-700 dark:text-rose-400">{lock.reason}</p>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          Locked at {new Date(lock.lockedAt).toLocaleString('en-US')}
                          {lock.unlockedAt && lock.unlockedBy
                            ? ` · Unlocked by ${lock.unlockedBy} on ${new Date(lock.unlockedAt).toLocaleString('en-US')}`
                            : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {lock.status === 'locked' ? (
                          <button
                            type="button"
                            onClick={() =>
                              openHumanReview({
                                title: `Unlock Quiz for ${lock.studentName}`,
                                description: `Restore quiz access for "${lock.quizTitle}" (${lock.studentEmail}). The record remains on file unless removed by a Full Administrator.`,
                                confirmLabel: 'Unlock Quiz',
                                onConfirm: async (reviewNote) => {
                                  await apiFetch(`/api/admin/quiz-locks/${lock.id}/unlock`, {
                                    method: 'PATCH',
                                    token,
                                    body: { confirmAction: true, reviewNote },
                                  });
                                  const lockMemberUid =
                                    members.find((m) => m.id === lock.userId)?.firebaseUid || lock.userId;
                                  await syncQuizLockActionToFirestore(lockMemberUid, lock.id, 'unlock', {
                                    unlockedBy: user?.email,
                                    unlockNote: reviewNote,
                                  });
                                  setActionNotice(`Unlocked "${lock.quizTitle}" for ${lock.studentName}.`);
                                },
                              })
                            }
                            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                          >
                            <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                            Unlock Quiz
                          </button>
                        ) : (
                          <span className="shrink-0 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            Restored (On File)
                          </span>
                        )}
                        {isFullAdmin && (
                          <button
                            type="button"
                            onClick={() =>
                              openHumanReview({
                                title: `Remove Lock Record for ${lock.studentName}`,
                                description: `Permanently delete "${lock.quizTitle}" lock record (${lock.studentEmail}) if it was created by mistake or during testing.`,
                                confirmLabel: 'Remove Record',
                                onConfirm: async (reviewNote) => {
                                  await apiFetch(`/api/admin/quiz-locks/${lock.id}`, {
                                    method: 'DELETE',
                                    token,
                                    body: { confirmAction: true, reviewNote },
                                  });
                                  const lockMemberUid =
                                    members.find((m) => m.id === lock.userId)?.firebaseUid || lock.userId;
                                  await syncQuizLockActionToFirestore(lockMemberUid, lock.id, 'delete', {
                                    quizId: lock.quizId,
                                  });
                                  setActionNotice(`Removed lock record for "${lock.quizTitle}" (${lock.studentEmail}).`);
                                },
                              })
                            }
                            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-[#15171B] dark:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {invalidatedAttempts.length > 0 && (
              <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
                <h3 className="font-display text-base font-bold text-[#111214] dark:text-white">
                  All Invalidated Cheating Attempts on File ({invalidatedAttempts.length})
                </h3>
                <div className="mt-3 space-y-2">
                  {invalidatedAttempts.map((att) => (
                    <div
                      key={att.id}
                      className="rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] px-4 py-3 text-xs dark:border-white/[0.08] dark:bg-[#0D0E10]"
                    >
                      <p className="font-semibold text-[#111214] dark:text-white">
                        <span className="mr-1.5 font-mono text-xs text-[#8C6A36] dark:text-[#D4B483]">
                          {att.scope === 'lesson' ? '[Lesson Quiz]' : '[Mastery Quiz]'}
                        </span>
                        {att.studentName} ({att.studentEmail}) · Student ID:{' '}
                        <span className="font-mono">{att.memberNumber}</span> · {att.quizTitle}
                      </p>
                      <p className="mt-0.5 text-rose-700 dark:text-rose-400">0% Invalidated — {att.reason}</p>
                      <p className="mt-0.5 text-slate-500 tabular-nums dark:text-slate-400">
                        Recorded {new Date(att.submittedAt).toLocaleString('en-US')}
                        {att.schoolName ? ` · School: ${att.schoolName}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Members Tab */}
        {tab === 'members' && canSee('members') && (
          <div className="mt-8 rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
            <div className="flex flex-col justify-between gap-4 border-b border-[#E4E2DC] pb-4 sm:flex-row sm:items-end dark:border-white/[0.08]">
              <div>
                <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                  Member Directory &amp; Role Management
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Manage student profiles, learning sections, emails, password resets, suspensions, and certificates. Members have zero admin access unless a Full Administrator assigns them Staff or Admin access.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
                <span className="rounded-md bg-slate-100 px-2.5 py-1 text-slate-700 dark:bg-[#0D0E10] dark:text-slate-200">
                  Total: {members.length}
                </span>
                <span className="rounded-md bg-amber-50 px-2.5 py-1 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  Staff/Admin: {elevatedMembers.length}
                </span>
                <span className="rounded-md bg-rose-50 px-2.5 py-1 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                  Suspended: {members.filter((m) => m.accountStatus === 'suspended').length}
                </span>
                <button
                  type="button"
                  onClick={openCreateMemberModal}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#111214] px-3 text-xs font-semibold text-white transition hover:bg-[#23252A] dark:bg-[#F4F3EF] dark:text-[#0D0E10] dark:hover:bg-white"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Create Member
                </button>
              </div>
            </div>

            {/* Search & Filter Bar */}
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search by name, email, Student ID, or school..."
                  aria-label="Search members"
                  className="h-10 w-full rounded-lg border border-[#D4D1C9] bg-white pl-9 pr-3 text-xs text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', 'All'],
                    ['student', 'Member Only'],
                    ['staff', 'Staff'],
                    ['admin', 'Admin'],
                    ['suspended', 'Suspended'],
                  ] as const
                ).map(([filterKey, label]) => (
                  <button
                    key={filterKey}
                    type="button"
                    onClick={() => setMemberRoleFilter(filterKey)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      memberRoleFilter === filterKey
                        ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                        : 'border border-[#D4D1C9] bg-white text-slate-600 hover:bg-[#FAF9F7] dark:border-white/15 dark:bg-[#0D0E10] dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {issuedResetInfo && (
              <div className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-sm font-bold">
                      Single-Use Password Reset Issued for {issuedResetInfo.memberName} ({issuedResetInfo.memberEmail})
                    </p>
                    <p className="mt-1">
                      {issuedResetInfo.emailSent
                        ? 'Reset email dispatched. You can also share this 20-minute single-use link or code directly:'
                        : 'Share this 20-minute single-use reset link or code securely with the verified student:'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIssuedResetInfo(null)}
                    className="rounded border border-emerald-400 px-2 py-0.5 text-[11px] font-semibold hover:bg-emerald-100 dark:border-emerald-700 dark:hover:bg-emerald-900"
                  >
                    Dismiss
                  </button>
                </div>
                <div className="mt-2.5 space-y-1.5 font-mono text-[11px] break-all">
                  <p>
                    Link:{' '}
                    <span className="font-semibold select-all">{issuedResetInfo.resetUrl}</span>
                  </p>
                  <p>
                    Code:{' '}
                    <span className="font-semibold select-all">{issuedResetInfo.resetToken}</span>
                  </p>
                </div>
              </div>
            )}
            {members.length === 0 ? (
              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">No registered student accounts yet.</p>
            ) : filteredMembers.length === 0 ? (
              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">
                No members match the current search or filter.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {filteredMembers.map((m) => {
                  const isExpanded = expandedMemberId === m.id;
                  const roleLabel =
                    m.role === 'admin'
                      ? 'Full Admin'
                      : m.role === 'staff'
                        ? `Staff (${(m.permissions || []).length} sections)`
                        : 'Member Only';
                  return (
                    <div
                      key={m.id}
                      className="rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-4 dark:border-white/[0.08] dark:bg-[#0D0E10]"
                    >
                      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                            <span>
                              Student ID:{' '}
                              <span className="font-mono font-semibold text-[#111214] dark:text-[#D4B483]">
                                {m.memberNumber}
                              </span>
                            </span>
                            <span
                              className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                                m.role === 'admin'
                                  ? 'bg-[#111214] text-[#8C6A36] dark:text-[#D4B483] dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                                  : m.role === 'staff'
                                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                                    : 'bg-slate-200 text-slate-700 dark:bg-white/[0.06] dark:text-slate-300'
                              }`}
                            >
                              {roleLabel}
                            </span>
                            <span
                              className={
                                m.accountStatus === 'suspended'
                                  ? 'font-semibold text-rose-700 dark:text-rose-400'
                                  : 'font-semibold text-emerald-700 dark:text-emerald-400'
                              }
                            >
                              {m.accountStatus === 'suspended' ? 'Suspended' : 'Active'}
                            </span>
                          </div>
                          <p className="mt-1 font-display text-base font-bold text-[#111214] dark:text-white">
                            {m.name}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {m.email} · {m.enrollmentsCount} courses · {m.certificatesCount} active certificates
                            {m.phoneNumber ? ` · Phone: ${m.phoneNumber}` : ''}
                            {m.schoolName ? ` · School: ${m.schoolName}` : ''}
                            {m.districtName ? ` · District: ${m.districtName}` : ''}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            Tracks:{' '}
                            {(m.selectedSections && m.selectedSections.length > 0
                              ? m.selectedSections
                              : [m.trackInterest]
                            )
                              .map((s) => TRACK_LABELS[s])
                              .join(', ')}
                          </p>
                          {m.role === 'staff' && m.permissions && m.permissions.length > 0 && (
                            <p className="mt-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                              Staff Sections: {m.permissions.map((p) => STAFF_PERMISSION_LABELS[p] || p).join(', ')}
                            </p>
                          )}
                          {m.accountStatus === 'suspended' && m.suspendedReason && (
                            <p className="mt-0.5 text-xs font-medium text-rose-700 dark:text-rose-400">
                              Suspension Reason: {m.suspendedReason}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedMemberId(isExpanded ? null : m.id)}
                            className="rounded-lg border border-[#D4D1C9] bg-white px-3 py-1.5 text-xs font-semibold text-[#111214] dark:border-white/15 dark:bg-[#15171B] dark:text-white"
                          >
                            {isExpanded ? 'Hide Certificates' : `Certificates (${m.certificates.length})`}
                          </button>

                          <button
                            type="button"
                            onClick={() => openProfileModal(m)}
                            className="rounded-lg border border-[#D4D1C9] bg-white px-3 py-1.5 text-xs font-medium text-[#111214] dark:border-white/15 dark:bg-[#15171B] dark:text-slate-200"
                          >
                            Edit Details
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              openHumanReview({
                                title: `Change Email for ${m.name}`,
                                description: `Update login and certificate email for Student ID ${m.memberNumber}.`,
                                confirmLabel: 'Update Email',
                                extraEmailDefault: m.email,
                                onConfirm: async (reviewNote, extraEmail) => {
                                  await apiFetch(`/api/admin/members/${m.id}/email`, {
                                    method: 'PATCH',
                                    token,
                                    body: {
                                      newEmail: extraEmail,
                                      confirmAction: true,
                                      reviewNote,
                                    },
                                  });
                                  setActionNotice(`Updated email for ${m.name} to ${extraEmail}.`);
                                },
                              })
                            }
                            className="rounded-lg border border-[#D4D1C9] bg-white px-3 py-1.5 text-xs font-medium text-[#111214] dark:border-white/15 dark:bg-[#15171B] dark:text-slate-200"
                          >
                            Change Email
                          </button>

                          {m.accountStatus !== 'suspended' && (
                            <button
                              type="button"
                              onClick={() =>
                                openHumanReview({
                                  title: `Issue Password Reset for ${m.name}`,
                                  description: `Generate a 20-minute single-use password reset link for ${m.email} (Student ID ${m.memberNumber}).`,
                                  confirmLabel: 'Generate Reset Link',
                                  onConfirm: async (reviewNote) => {
                                    const res = await apiFetch<{
                                      resetToken: string;
                                      resetUrl: string;
                                      expiresAt: string;
                                      emailSent: boolean;
                                    }>(`/api/admin/members/${m.id}/reset-password`, {
                                      method: 'POST',
                                      token,
                                      body: {
                                        confirmAction: true,
                                        reviewNote,
                                      },
                                    });
                                    setIssuedResetInfo({
                                      memberName: m.name,
                                      memberEmail: m.email,
                                      resetUrl: res.resetUrl,
                                      resetToken: res.resetToken,
                                      expiresAt: res.expiresAt,
                                      emailSent: res.emailSent,
                                    });
                                    setActionNotice(`Issued 20-minute password reset link for ${m.email}.`);
                                  },
                                })
                              }
                              className="rounded-lg border border-[#D4D1C9] bg-white px-3 py-1.5 text-xs font-medium text-[#111214] dark:border-white/15 dark:bg-[#15171B] dark:text-slate-200"
                            >
                              Reset Password
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              openHumanReview({
                                title:
                                  m.accountStatus === 'suspended'
                                    ? `Reactivate ${m.name}`
                                    : `Suspend ${m.name}`,
                                description:
                                  m.accountStatus === 'suspended'
                                    ? `Restore login access for ${m.email}.`
                                    : `Block login and course access for ${m.email}.`,
                                confirmLabel:
                                  m.accountStatus === 'suspended' ? 'Reactivate Account' : 'Suspend Account',
                                onConfirm: async (reviewNote) => {
                                  const nextAccountStatus = m.accountStatus === 'suspended' ? 'active' : 'suspended';
                                  await apiFetch(`/api/admin/members/${m.id}/status`, {
                                    method: 'PATCH',
                                    token,
                                    body: {
                                      accountStatus: nextAccountStatus,
                                      confirmAction: true,
                                      reviewNote,
                                    },
                                  });
                                  await syncMemberMutationToFirestore(m.firebaseUid || m.id, {
                                    accountStatus: nextAccountStatus,
                                  });
                                  setActionNotice(
                                    `${m.accountStatus === 'suspended' ? 'Reactivated' : 'Suspended'} account ${m.email}.`,
                                  );
                                },
                              })
                            }
                            className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-[#15171B] dark:text-amber-300"
                          >
                            {m.accountStatus === 'suspended' ? 'Reactivate' : 'Suspend'}
                          </button>

                          {isFullAdmin && (
                            <button
                              type="button"
                              onClick={() => openRoleModal(m)}
                              className="rounded-lg border border-[#8C6A36] bg-white px-3 py-1.5 text-xs font-semibold text-[#111214] dark:bg-[#15171B] dark:text-[#D4B483]"
                            >
                              Manage Access Role
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              openHumanReview({
                                title: `Remove Member ${m.name}`,
                                description: `Permanently delete ${m.email} and their learning records.`,
                                confirmLabel: 'Delete Member',
                                onConfirm: async (reviewNote) => {
                                  await apiFetch(`/api/admin/members/${m.id}`, {
                                    method: 'DELETE',
                                    token,
                                    body: { confirmAction: true, reviewNote },
                                  });
                                  setActionNotice(`Removed member ${m.email}.`);
                                },
                              })
                            }
                            className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-[#15171B] dark:text-rose-400"
                          >
                            Delete
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mt-4 border-t border-[#E4E2DC] pt-4 dark:border-white/[0.08]">
                          <h3 className="font-display text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                            Member Certificates ({m.certificates.length})
                          </h3>
                          {m.certificates.length === 0 ? (
                            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                              This member has not earned any certificates yet.
                            </p>
                          ) : (
                            <div className="mt-2 space-y-2">
                              {m.certificates.map((cert) => (
                                <div
                                  key={cert.id}
                                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E4E2DC] bg-white px-3.5 py-2.5 text-xs dark:border-white/[0.08] dark:bg-[#15171B]"
                                >
                                    <div>
                                      <span className="font-mono font-semibold text-[#111214] dark:text-[#D4B483]">
                                        {cert.id}
                                      </span>{' '}
                                      · <span className="font-semibold">{cert.courseTitle}</span> ·{' '}
                                      <span className="tabular-nums">{cert.quizScorePercent}%</span> ·{' '}
                                      <span
                                        className={
                                          cert.status === 'active'
                                            ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                            : 'font-semibold text-rose-700 dark:text-rose-400'
                                        }
                                      >
                                        {cert.status === 'active' ? 'Active' : 'Suspended'}
                                      </span>
                                    </div>
                                    {canSee('certificates') && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openHumanReview({
                                            title:
                                              cert.status === 'active'
                                                ? `Suspend Certificate ${cert.id}`
                                                : `Restore Certificate ${cert.id}`,
                                            description: `Update certificate status for ${m.name} (${cert.courseTitle}).`,
                                            confirmLabel:
                                              cert.status === 'active' ? 'Suspend Certificate' : 'Restore Certificate',
                                            onConfirm: async (reviewNote) => {
                                              const nextStatus = cert.status === 'active' ? 'revoked' : 'active';
                                              await apiFetch(`/api/admin/certificates/${cert.id}/revoke`, {
                                                method: 'PATCH',
                                                token,
                                                body: {
                                                  status: nextStatus,
                                                  confirmAction: true,
                                                  reviewNote,
                                                },
                                              });
                                              await syncUserCertificateStatusToFirestore(
                                                m.firebaseUid || m.id,
                                                cert.id,
                                                nextStatus,
                                                reviewNote,
                                              );
                                              setActionNotice(`Updated certificate ${cert.id}.`);
                                            },
                                          })
                                        }
                                      className="rounded border border-[#D4D1C9] px-2.5 py-1 text-xs font-medium dark:border-white/15"
                                    >
                                      {cert.status === 'active' ? 'Suspend Certificate' : 'Restore Certificate'}
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Staff & Permissions Management Tab (Full Admin Only) */}
        {tab === 'staff' && isFullAdmin && (
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-5">
              {/* Grant Staff / Admin Access to an Existing Member */}
              <form
                onSubmit={handleGrantMemberAccess}
                className="space-y-4 rounded-xl border border-[#8C6A36]/40 bg-white p-6 dark:border-[#D4B483]/30 dark:bg-[#15171B]"
              >
                <div className="flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                  <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                    Grant Staff / Admin Access to Member
                  </h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Members only have student access by default. Choose any registered member below to add them as Staff (with selected console sections) or Full Admin, or revoke them back to Member Only.
                </p>

                {members.length === 0 ? (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    No registered members found yet.
                  </p>
                ) : (
                  <>
                    <div>
                      <label htmlFor="gm-member" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Select Member
                      </label>
                      <select
                        id="gm-member"
                        value={grantMemberId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setGrantMemberId(id);
                          const m = members.find((item) => item.id === id);
                          if (m && m.role === 'staff' && m.permissions && m.permissions.length > 0) {
                            setGrantPermissions(m.permissions);
                          }
                        }}
                        className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      >
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.email}) · ID {m.memberNumber} ·{' '}
                            {m.role === 'admin' ? 'Admin' : m.role === 'staff' ? 'Staff' : 'Member Only'}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="gm-role" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Assigned Access Level
                      </label>
                      <select
                        id="gm-role"
                        value={grantRole}
                        onChange={(e) => setGrantRole(e.target.value as 'staff' | 'admin' | 'student')}
                        className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      >
                        <option value="staff">Staff (Scoped Console Sections)</option>
                        <option value="admin">Full Administrator (All Access)</option>
                        <option value="student">Member Only (Revoke Admin/Staff Access)</option>
                      </select>
                    </div>

                    {grantRole === 'staff' && (
                      <div className="rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-3.5 dark:border-white/[0.08] dark:bg-[#0D0E10]">
                        <p className="text-xs font-semibold text-[#111214] dark:text-white">
                          Allowed Console Sections:
                        </p>
                        <div className="mt-2.5 grid grid-cols-1 gap-2">
                          {ALL_STAFF_PERMISSIONS.map((perm) => {
                            const checked = grantPermissions.includes(perm);
                            return (
                              <label key={perm} className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setGrantPermissions((prev) =>
                                      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
                                    )
                                  }
                                  className="h-4 w-4 accent-[#D4B483]"
                                />
                                <span>{STAFF_PERMISSION_LABELS[perm]}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div>
                      <label htmlFor="gm-note" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Audit Note
                      </label>
                      <input
                        id="gm-note"
                        type="text"
                        required
                        minLength={4}
                        value={grantNote}
                        onChange={(e) => setGrantNote(e.target.value)}
                        className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={grantBusy || !grantMemberId}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#111214] px-5 text-xs font-semibold text-white disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                    >
                      <UserCheck className="h-4 w-4" aria-hidden="true" />
                      {grantBusy ? 'Updating Access...' : 'Apply Member Access'}
                    </button>
                  </>
                )}
              </form>

              {/* Standalone Staff / Admin credential form */}
              <form
                onSubmit={handleCreateStaff}
                className="space-y-4 rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]"
              >
                <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                  Create Standalone Staff / Admin Account
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Set a dedicated username, password, role, and allowed portal sections for a staff member without a student account.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="st-user" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Username
                    </label>
                    <input
                      id="st-user"
                      type="text"
                      required
                      minLength={3}
                      value={staffUsername}
                      onChange={(e) => setStaffUsername(e.target.value)}
                      placeholder="e.g. j.lee"
                      className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="st-role" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Account Role
                    </label>
                    <select
                      id="st-role"
                      value={staffRole}
                      onChange={(e) => setStaffRole(e.target.value as 'staff' | 'admin')}
                      className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                    >
                      <option value="staff">Staff (Scoped Sections)</option>
                      <option value="admin">Admin (Full Access)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="st-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Full Name
                  </label>
                  <input
                    id="st-name"
                    type="text"
                    required
                    minLength={2}
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  />
                </div>

                <div>
                  <label htmlFor="st-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Email (optional)
                  </label>
                  <input
                    id="st-email"
                    type="email"
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    placeholder="staff.member@gmail.com"
                    className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  />
                </div>

                <div>
                  <label htmlFor="st-pw" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Password (min 8 chars, letters &amp; numbers)
                  </label>
                  <input
                    id="st-pw"
                    type="password"
                    required
                    minLength={8}
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  />
                </div>

                {staffRole === 'staff' && (
                  <div className="rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-3.5 dark:border-white/[0.08] dark:bg-[#0D0E10]">
                    <p className="text-xs font-semibold text-[#111214] dark:text-white">
                      Sections This Staff Member Can See:
                    </p>
                    <div className="mt-2.5 grid grid-cols-1 gap-2">
                      {ALL_STAFF_PERMISSIONS.map((perm) => {
                        const checked = staffPermissions.includes(perm);
                        return (
                          <label key={perm} className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setStaffPermissions((prev) =>
                                  prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
                                )
                              }
                              className="h-4 w-4 accent-[#D4B483]"
                            />
                            <span>{STAFF_PERMISSION_LABELS[perm]}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={staffBusy}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#111214] px-5 text-xs font-semibold text-white disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {staffBusy ? 'Creating...' : `Create ${staffRole === 'admin' ? 'Admin' : 'Staff'} Account`}
                </button>
              </form>
            </div>

            <div className="space-y-6 lg:col-span-7">
              {/* Elevated Member Accounts */}
              <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
                <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                  Members Granted Admin / Staff Access ({elevatedMembers.length})
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Registered members explicitly approved for Admin or Staff permissions. Revoking sets them back to Member Only immediately.
                </p>
                {elevatedMembers.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                    No members currently have Admin or Staff privileges. Everyone in the member directory has Member Only access until you add them.
                  </p>
                ) : (
                  <div className="mt-4 space-y-4">
                    {elevatedMembers.map((em) => {
                      const perms = editingMemberPerms[em.id] || em.permissions || [];
                      return (
                        <div
                          key={em.id}
                          className="rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-4 dark:border-white/[0.08] dark:bg-[#0D0E10]"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Student ID: <span className="font-mono font-semibold text-[#111214] dark:text-[#D4B483]">{em.memberNumber}</span> ·{' '}
                                <span className="font-semibold uppercase">{em.role}</span> ·{' '}
                                <span
                                  className={
                                    em.accountStatus === 'suspended'
                                      ? 'font-semibold text-rose-700 dark:text-rose-400'
                                      : 'font-semibold text-emerald-700 dark:text-emerald-400'
                                  }
                                >
                                  {em.accountStatus}
                                </span>
                              </p>
                              <p className="mt-0.5 font-display text-base font-bold text-[#111214] dark:text-white">
                                {em.name} ({em.email})
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => openRoleModal(em)}
                                className="rounded border border-[#D4D1C9] bg-white px-2.5 py-1 text-xs font-medium text-[#111214] dark:border-white/15 dark:bg-[#15171B] dark:text-slate-200"
                              >
                                Change Role
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openHumanReview({
                                    title: `Revoke Admin/Staff Access for ${em.name}`,
                                    description: `Return ${em.email} to Member Only access. All Admin and Staff permissions will be removed immediately.`,
                                    confirmLabel: 'Revoke to Member Only',
                                    onConfirm: async (reviewNote) => {
                                      await apiFetch(`/api/admin/members/${em.id}/role`, {
                                        method: 'PATCH',
                                        token,
                                        body: {
                                          role: 'student',
                                          confirmAction: true,
                                          reviewNote,
                                        },
                                      });
                                      setActionNotice(`Revoked elevated access for ${em.email}. Now Member Only.`);
                                    },
                                  })
                                }
                                className="rounded border border-rose-300 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-[#15171B] dark:text-rose-400"
                              >
                                Revoke to Member Only
                              </button>
                            </div>
                          </div>

                          {em.role === 'staff' && (
                            <div className="mt-3 border-t border-[#E4E2DC] pt-3 dark:border-white/[0.08]">
                              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                Allowed Console Sections:
                              </p>
                              <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                                {ALL_STAFF_PERMISSIONS.map((perm) => (
                                  <label
                                    key={perm}
                                    className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={perms.includes(perm)}
                                      onChange={() =>
                                        setEditingMemberPerms((prev) => {
                                          const current = prev[em.id] || em.permissions || [];
                                          const next = current.includes(perm)
                                            ? current.filter((p) => p !== perm)
                                            : [...current, perm];
                                          return { ...prev, [em.id]: next };
                                        })
                                      }
                                      className="h-3.5 w-3.5 accent-[#D4B483]"
                                    />
                                    <span>{STAFF_PERMISSION_LABELS[perm]}</span>
                                  </label>
                                ))}
                              </div>
                              <button
                                type="button"
                                disabled={staffBusy}
                                onClick={() => handleSaveElevatedMemberPerms(em)}
                                className="mt-3 rounded-lg bg-[#111214] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                              >
                                Save Member Sections
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Standalone Added Admin & Staff Accounts */}
              <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
                <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                  Added Admin &amp; Staff Accounts ({staffAccounts.length})
                </h2>
                {staffAccounts.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                    No secondary standalone admin or staff accounts created yet.
                  </p>
                ) : (
                  <div className="mt-4 space-y-4">
                    {staffAccounts.map((st) => {
                      const perms = editingStaffPerms[st.id] || st.permissions;
                      return (
                        <div
                          key={st.id}
                          className="rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-4 dark:border-white/[0.08] dark:bg-[#0D0E10]"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Username: <span className="font-mono font-semibold text-[#111214] dark:text-[#D4B483]">{st.username}</span> ·{' '}
                                <span className="uppercase font-semibold">{st.role}</span> ·{' '}
                                <span
                                  className={
                                    st.status === 'suspended'
                                      ? 'font-semibold text-rose-700 dark:text-rose-400'
                                      : 'font-semibold text-emerald-700 dark:text-emerald-400'
                                  }
                                >
                                  {st.status}
                                </span>
                              </p>
                              <p className="mt-0.5 font-display text-base font-bold text-[#111214] dark:text-white">
                                {st.name} ({st.email})
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={staffBusy}
                                onClick={async () => {
                                  if (!token || staffBusy) return;
                                  setStaffBusy(true);
                                  setActionError(null);
                                  try {
                                    await apiFetch(`/api/admin/staff/${st.id}`, {
                                      method: 'PATCH',
                                      token,
                                      body: { status: st.status === 'active' ? 'suspended' : 'active' },
                                    });
                                    setActionNotice(`Staff account ${st.username} updated.`);
                                    await loadAdminData();
                                  } catch (err) {
                                    setActionError(err instanceof Error ? err.message : 'Unable to update staff account.');
                                  } finally {
                                    setStaffBusy(false);
                                  }
                                }}
                                className="rounded border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-800 disabled:opacity-60 dark:border-amber-800 dark:bg-[#15171B] dark:text-amber-300"
                              >
                                {st.status === 'active' ? 'Suspend' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                disabled={staffBusy}
                                onClick={async () => {
                                  if (!token || staffBusy) return;
                                  setStaffBusy(true);
                                  setActionError(null);
                                  try {
                                    await apiFetch(`/api/admin/staff/${st.id}`, {
                                      method: 'DELETE',
                                      token,
                                    });
                                    setActionNotice(`Removed staff account ${st.username}.`);
                                    await loadAdminData();
                                  } catch (err) {
                                    setActionError(err instanceof Error ? err.message : 'Unable to remove staff account.');
                                  } finally {
                                    setStaffBusy(false);
                                  }
                                }}
                                className="rounded border border-rose-300 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 disabled:opacity-60 dark:border-rose-800 dark:bg-[#15171B] dark:text-rose-400"
                              >
                                Remove
                              </button>
                            </div>
                          </div>

                          {st.role === 'staff' && (
                            <div className="mt-3 border-t border-[#E4E2DC] pt-3 dark:border-white/[0.08]">
                              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                Allowed Portal Sections:
                              </p>
                              <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                                {ALL_STAFF_PERMISSIONS.map((perm) => (
                                  <label
                                    key={perm}
                                    className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={perms.includes(perm)}
                                      onChange={() =>
                                        setEditingStaffPerms((prev) => {
                                          const current = prev[st.id] || st.permissions;
                                          const next = current.includes(perm)
                                            ? current.filter((p) => p !== perm)
                                            : [...current, perm];
                                          return { ...prev, [st.id]: next };
                                        })
                                      }
                                      className="h-3.5 w-3.5 accent-[#D4B483]"
                                    />
                                    <span>{STAFF_PERMISSION_LABELS[perm]}</span>
                                  </label>
                                ))}
                              </div>
                              <button
                                type="button"
                                disabled={staffBusy}
                                onClick={() => handleSaveStaffPermissions(st.id)}
                                className="mt-3 rounded-lg bg-[#111214] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                              >
                                Save Visible Sections
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Courses Tab */}
        {tab === 'courses' && canSee('courses') && (
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <form
              onSubmit={handleCreateCourse}
              className="space-y-4 rounded-xl border border-[#E4E2DC] bg-white p-6 lg:col-span-5 dark:border-white/[0.08] dark:bg-[#15171B]"
            >
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">Create Course</h2>
              <div>
                <label htmlFor="nc-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Course Title
                </label>
                <input
                  id="nc-title"
                  type="text"
                  required
                  value={newCourseTitle}
                  onChange={(e) => setNewCourseTitle(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="nc-track" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Track
                  </label>
                  <select
                    id="nc-track"
                    value={newCourseTrack}
                    onChange={(e) => setNewCourseTrack(e.target.value as ProgramTrack)}
                    className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-2 text-xs dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  >
                    <option value="healthcare">Healthcare</option>
                    <option value="business">Business</option>
                    <option value="computer-science">CS</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="nc-level" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Level
                  </label>
                  <select
                    id="nc-level"
                    value={newCourseLevel}
                    onChange={(e) => setNewCourseLevel(e.target.value as 'Beginner' | 'Intermediate' | 'Advanced')}
                    className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-2 text-xs dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="nc-hrs" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Hours
                  </label>
                  <input
                    id="nc-hrs"
                    type="number"
                    min={1}
                    max={40}
                    value={newCourseHours}
                    onChange={(e) => setNewCourseHours(Number(e.target.value))}
                    className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-2 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="nc-desc" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Description
                </label>
                <textarea
                  id="nc-desc"
                  required
                  minLength={10}
                  rows={3}
                  value={newCourseDesc}
                  onChange={(e) => setNewCourseDesc(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D4D1C9] bg-white p-2.5 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="nc-lt" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  First Lesson Title
                </label>
                <input
                  id="nc-lt"
                  type="text"
                  value={newLessonTitle}
                  onChange={(e) => setNewLessonTitle(e.target.value)}
                  placeholder="Optional initial lesson title"
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="nc-lb" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  First Lesson Content
                </label>
                <textarea
                  id="nc-lb"
                  rows={3}
                  value={newLessonBody}
                  onChange={(e) => setNewLessonBody(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D4D1C9] bg-white p-2.5 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={courseBusy}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {courseBusy ? 'Publishing...' : 'Publish Course'}
              </button>
            </form>

            <div className="space-y-3 lg:col-span-7">
              {courses.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#E4E2DC] bg-white p-5 sm:flex-row sm:items-center dark:border-white/[0.08] dark:bg-[#15171B]"
                >
                  <div>
                    <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {TRACK_LABELS[c.track]} · {c.lessons.length} Lessons · {c.published ? 'Published' : 'Draft'}
                    </p>
                    <h3 className="font-display text-base font-bold text-[#111214] dark:text-white">{c.title}</h3>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTogglePublishCourse(c)}
                      className="rounded-lg border border-[#D4D1C9] px-3 py-1.5 text-xs font-medium text-[#111214] dark:border-white/15 dark:text-slate-200"
                    >
                      {c.published ? 'Unpublish' : 'Publish'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openHumanReview({
                          title: `Delete Course "${c.title}"`,
                          description: 'Deleting a course removes it and its linked quiz from the catalog.',
                          confirmLabel: 'Delete Course',
                          onConfirm: async (reviewNote) => {
                            await apiFetch(`/api/admin/courses/${c.id}`, {
                              method: 'DELETE',
                              token,
                              body: { confirmAction: true, reviewNote },
                            });
                            setActionNotice(`Deleted course "${c.title}".`);
                          },
                        })
                      }
                      className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-medium text-rose-700 dark:border-rose-800 dark:text-rose-400"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quizzes Tab */}
        {tab === 'quizzes' && canSee('quizzes') && (
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <form
              onSubmit={handleCreateQuiz}
              className="space-y-3 rounded-xl border border-[#E4E2DC] bg-white p-6 lg:col-span-5 dark:border-white/[0.08] dark:bg-[#15171B]"
            >
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">Create Quiz</h2>
              <div>
                <label htmlFor="nq-course" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Target Course
                </label>
                <select
                  id="nq-course"
                  value={quizCourseId}
                  onChange={(e) => setQuizCourseId(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="nq-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Quiz Title
                </label>
                <input
                  id="nq-title"
                  type="text"
                  required
                  value={quizTitle}
                  onChange={(e) => setQuizTitle(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="nq-prompt" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Question Prompt
                </label>
                <input
                  id="nq-prompt"
                  type="text"
                  required
                  value={quizPrompt}
                  onChange={(e) => setQuizPrompt(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <input
                  type="text"
                  required
                  placeholder="Option A"
                  value={quizOptA}
                  onChange={(e) => setQuizOptA(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
                <input
                  type="text"
                  required
                  placeholder="Option B"
                  value={quizOptB}
                  onChange={(e) => setQuizOptB(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
                <input
                  type="text"
                  placeholder="Option C"
                  value={quizOptC}
                  onChange={(e) => setQuizOptC(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="nq-correct" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Correct Answer
                </label>
                <select
                  id="nq-correct"
                  value={quizCorrectIdx}
                  onChange={(e) => setQuizCorrectIdx(Number(e.target.value))}
                  className="mt-1 h-9 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                >
                  <option value={0}>Option A</option>
                  <option value={1}>Option B</option>
                  <option value={2}>Option C</option>
                </select>
              </div>
              <div>
                <label htmlFor="nq-exp" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Answer Explanation
                </label>
                <textarea
                  id="nq-exp"
                  required
                  rows={2}
                  value={quizExplanation}
                  onChange={(e) => setQuizExplanation(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D4D1C9] bg-white p-2.5 text-xs dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={quizBusy}
                className="h-10 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
              >
                {quizBusy ? 'Creating...' : 'Create & Link Quiz'}
              </button>
            </form>

            <div className="space-y-3 lg:col-span-7">
              {quizzes.map((q) => (
                <div
                  key={q.id}
                  className="rounded-xl border border-[#E4E2DC] bg-white p-5 dark:border-white/[0.08] dark:bg-[#15171B]"
                >
                  <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {TRACK_LABELS[q.track]} · {q.questions.length} Questions · Pass {q.passingScore}%
                  </p>
                  <h3 className="mt-1 font-display text-base font-bold text-[#111214] dark:text-white">{q.title}</h3>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Certificates Tab */}
        {tab === 'certificates' && canSee('certificates') && (() => {
          const query = certSearch.trim().toLowerCase();
          const manualQuery = manualCertSearch.trim().toLowerCase();
          const filteredManualCertificates = manualCertificates.filter((rec) => {
            if (certStatusFilter !== 'all' && rec.status !== certStatusFilter) return false;
            if (!manualQuery) return true;
            return (
              rec.id.toLowerCase().includes(manualQuery) ||
              rec.recipientName.toLowerCase().includes(manualQuery) ||
              (rec.recipientEmail || '').toLowerCase().includes(manualQuery) ||
              (rec.recipientPhone || '').toLowerCase().includes(manualQuery) ||
              rec.dateIssuedLabel.toLowerCase().includes(manualQuery) ||
              (rec.note || '').toLowerCase().includes(manualQuery)
            );
          });
          const filteredCertificates = certificates.filter((cert) => {
            if (certStatusFilter !== 'all' && cert.status !== certStatusFilter) return false;
            if (!query) return true;
            return (
              cert.id.toLowerCase().includes(query) ||
              (cert.memberNumber || '').toLowerCase().includes(query) ||
              cert.recipientName.toLowerCase().includes(query) ||
              (cert.recipientEmail || '').toLowerCase().includes(query) ||
              cert.courseTitle.toLowerCase().includes(query) ||
              (cert.lessonTitle || '').toLowerCase().includes(query)
            );
          });

          const isStaticToken = Boolean(token && token.startsWith('firebase-static-'));

          const handleSaveManualCertificate = async (e: FormEvent) => {
            e.preventDefault();
            setManualCertErr(null);
            setManualCertMsg(null);
            const normalizedId = manualCertId.trim().replace(/^#+/, '').replace(/\s+/g, '').toUpperCase();
            if (!/^[A-Z0-9][A-Z0-9_-]{2,63}$/.test(normalizedId)) {
              setManualCertErr('Certificate ID must be 3-64 characters using letters, numbers, hyphens, or underscores.');
              return;
            }
            if (manualCertName.trim().length < 2) {
              setManualCertErr('Please enter the recipient name (at least 2 characters).');
              return;
            }
            const trimmedEmail = manualCertEmail.trim().toLowerCase();
            if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
              setManualCertErr('Please enter a valid email address or leave it blank.');
              return;
            }
            if (!manualCertDate.trim()) {
              setManualCertErr('Please enter the date issued.');
              return;
            }

            setManualCertBusy(true);
            try {
              const payload = {
                id: normalizedId,
                recipientName: manualCertName.trim(),
                ...(trimmedEmail ? { recipientEmail: trimmedEmail } : {}),
                ...(manualCertPhone.trim() ? { recipientPhone: manualCertPhone.trim() } : {}),
                dateIssuedLabel: manualCertDate.trim(),
                ...(manualCertNote.trim() ? { note: manualCertNote.trim() } : {}),
                status: manualCertStatus,
              };

              let savedRecord: ManualCertificateRecord | null = null;
              if (!isStaticToken) {
                const res = await apiFetch<{ manualCertificate: ManualCertificateRecord }>(
                  '/api/admin/manual-certificates',
                  { method: 'POST', token, body: payload },
                );
                savedRecord = res.manualCertificate;
              }
              if (auth.currentUser?.emailVerified) {
                const fsRecord = await saveManualCertificateToFirestore(payload);
                savedRecord = fsRecord;
              } else if (isStaticToken) {
                const res = await apiFetch<{ manualCertificate: ManualCertificateRecord }>(
                  '/api/admin/manual-certificates',
                  { method: 'POST', token, body: payload },
                );
                savedRecord = res.manualCertificate;
              }

              if (savedRecord) {
                setManualCertificates((prev) => {
                  const without = prev.filter((item) => item.id.toUpperCase() !== savedRecord!.id.toUpperCase());
                  return [savedRecord!, ...without];
                });
              }
              setManualCertId('');
              setManualCertName('');
              setManualCertEmail('');
              setManualCertPhone('');
              setManualCertDate('');
              setManualCertNote('');
              setManualCertStatus('active');
              setManualCertMsg(
                `Saved ${normalizedId} as ${manualCertStatus === 'active' ? 'Valid' : 'Invalid'} and synced with the public certificate checker.`,
              );
              setActionNotice(`Stored certificate ${normalizedId} synced to checker.`);
            } catch (err) {
              setManualCertErr(err instanceof Error ? err.message : 'Unable to save certificate ID.');
            } finally {
              setManualCertBusy(false);
            }
          };

          const handleToggleManualCertStatus = async (rec: ManualCertificateRecord) => {
            const nextStatus: 'active' | 'revoked' = rec.status === 'active' ? 'revoked' : 'active';
            setManualCertErr(null);
            setManualCertMsg(null);
            try {
              if (!isStaticToken) {
                await apiFetch(`/api/admin/manual-certificates/${encodeURIComponent(rec.id)}/status`, {
                  method: 'PATCH',
                  token,
                  body: { status: nextStatus },
                });
              }
              if (auth.currentUser?.emailVerified) {
                await setManualCertificateStatusInFirestore(rec.id, nextStatus);
              } else if (isStaticToken) {
                await apiFetch(`/api/admin/manual-certificates/${encodeURIComponent(rec.id)}/status`, {
                  method: 'PATCH',
                  token,
                  body: { status: nextStatus },
                });
              }
              setManualCertificates((prev) =>
                prev.map((item) =>
                  item.id === rec.id
                    ? { ...item, status: nextStatus, updatedAt: new Date().toISOString() }
                    : item,
                ),
              );
              setManualCertMsg(
                `Updated ${rec.id} to ${nextStatus === 'active' ? 'Valid' : 'Invalid'}. Public checker is synced.`,
              );
            } catch (err) {
              setManualCertErr(err instanceof Error ? err.message : 'Unable to update certificate status.');
            }
          };

          const handleDeleteManualCert = async (rec: ManualCertificateRecord) => {
            setManualCertErr(null);
            setManualCertMsg(null);
            try {
              if (!isStaticToken) {
                await apiFetch(`/api/admin/manual-certificates/${encodeURIComponent(rec.id)}`, {
                  method: 'DELETE',
                  token,
                });
              }
              if (auth.currentUser?.emailVerified) {
                await deleteManualCertificateFromFirestore(rec.id);
              } else if (isStaticToken) {
                await apiFetch(`/api/admin/manual-certificates/${encodeURIComponent(rec.id)}`, {
                  method: 'DELETE',
                  token,
                });
              }
              setManualCertificates((prev) => prev.filter((item) => item.id !== rec.id));
              setManualCertMsg(`Removed ${rec.id}. Public checker now shows Certificate Not Valid.`);
            } catch (err) {
              setManualCertErr(err instanceof Error ? err.message : 'Unable to delete certificate record.');
            }
          };

          const handleAdminQuickCheck = async (e: FormEvent) => {
            e.preventDefault();
            const cleaned = adminCheckId.trim().replace(/^#+/, '').replace(/\s+/g, '').toUpperCase();
            if (!cleaned) return;
            setAdminCheckBusy(true);
            setAdminCheckResult(null);
            try {
              const res = await apiFetch<{ valid: boolean; found?: boolean; message: string }>(
                `/api/certificates/verify/${encodeURIComponent(cleaned)}`,
              );
              if (!res.valid && !res.found) {
                const reg = await verifyCertificateInRegistry(cleaned);
                if (reg.found) {
                  setAdminCheckResult({
                    id: cleaned,
                    valid: reg.active,
                    message: reg.active ? 'Verified (Public sees: Valid)' : 'Certificate Not Valid (Public sees: Invalid)',
                  });
                  return;
                }
              }
              setAdminCheckResult({
                id: cleaned,
                valid: Boolean(res.valid),
                message: res.valid ? 'Verified (Public sees: Valid)' : 'Certificate Not Valid (Public sees: Invalid)',
              });
            } catch {
              const reg = await verifyCertificateInRegistry(cleaned);
              setAdminCheckResult({
                id: cleaned,
                valid: reg.found && reg.active,
                message:
                  reg.found && reg.active
                    ? 'Verified (Public sees: Valid)'
                    : 'Certificate Not Valid (Public sees: Invalid)',
              });
            } finally {
              setAdminCheckBusy(false);
            }
          };

          const handleEditManualCert = (rec: ManualCertificateRecord) => {
            setManualCertId(rec.id);
            setManualCertName(rec.recipientName);
            setManualCertEmail(rec.recipientEmail || '');
            setManualCertPhone(rec.recipientPhone || '');
            setManualCertDate(rec.dateIssuedLabel);
            setManualCertNote(rec.note || '');
            setManualCertStatus(rec.status);
            setManualCertErr(null);
            setManualCertMsg(null);
          };

          const handleCopyCertId = async (id: string) => {
            try {
              await navigator.clipboard.writeText(id);
              setCopiedCertId(id);
              window.setTimeout(() => setCopiedCertId(null), 1600);
            } catch {
              // ignore clipboard errors
            }
          };

          return (
            <div className="mt-8 space-y-6">
              {/* Store & Validate Certificate ID Form + Quick Checker */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <form
                  onSubmit={handleSaveManualCertificate}
                  className="rounded-xl border border-[#E4E2DC] bg-white p-6 lg:col-span-8 dark:border-white/[0.08] dark:bg-[#15171B]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                        Store &amp; Validate Certificate ID
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Store certificate IDs and private recipient records. On the public checker, visitors only see whether an ID is Valid or Invalid.
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded border border-[#D4B483]/40 bg-[#D4B483]/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                      Admin-Only Details
                    </span>
                  </div>

                  {manualCertErr && (
                    <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-300">
                      {manualCertErr}
                    </div>
                  )}
                  {manualCertMsg && (
                    <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-300">
                      {manualCertMsg}
                    </div>
                  )}

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="manual-cert-id" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Certificate ID <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="manual-cert-id"
                        type="text"
                        required
                        value={manualCertId}
                        onChange={(e) => setManualCertId(e.target.value.toUpperCase())}
                        placeholder="e.g. HR-2026-001042"
                        className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 font-mono text-xs uppercase text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="manual-cert-status" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Verification Status
                      </label>
                      <select
                        id="manual-cert-status"
                        value={manualCertStatus}
                        onChange={(e) => setManualCertStatus(e.target.value as 'active' | 'revoked')}
                        className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      >
                        <option value="active">Valid (Verified)</option>
                        <option value="revoked">Invalid (Revoked)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="manual-cert-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Issued To (Full Name) <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="manual-cert-name"
                        type="text"
                        required
                        value={manualCertName}
                        onChange={(e) => setManualCertName(e.target.value)}
                        placeholder="Recipient full name"
                        className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="manual-cert-date" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Date Issued <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="manual-cert-date"
                        type="text"
                        required
                        value={manualCertDate}
                        onChange={(e) => setManualCertDate(e.target.value)}
                        placeholder="e.g. December 28, 2026"
                        className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="manual-cert-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Email <span className="font-normal text-slate-400">(Optional)</span>
                      </label>
                      <input
                        id="manual-cert-email"
                        type="email"
                        value={manualCertEmail}
                        onChange={(e) => setManualCertEmail(e.target.value)}
                        placeholder="recipient@example.com"
                        className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="manual-cert-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Phone Number <span className="font-normal text-slate-400">(Optional)</span>
                      </label>
                      <input
                        id="manual-cert-phone"
                        type="tel"
                        value={manualCertPhone}
                        onChange={(e) => setManualCertPhone(e.target.value)}
                        placeholder="(555) 123-4567"
                        className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="manual-cert-note" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Lesson / Course / Internal Note <span className="font-normal text-slate-400">(Optional — Admin Only)</span>
                      </label>
                      <input
                        id="manual-cert-note"
                        type="text"
                        value={manualCertNote}
                        onChange={(e) => setManualCertNote(e.target.value)}
                        placeholder="Optional reference note"
                        className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Date Issued displays exactly as you type it. Saving an existing ID updates that record.
                    </p>
                    <button
                      type="submit"
                      disabled={manualCertBusy}
                      className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white transition hover:bg-[#26282D] disabled:opacity-60 dark:bg-[#D4B483] dark:text-[#0D0E10] dark:hover:bg-[#E2C89F]"
                    >
                      <Award className="h-3.5 w-3.5" aria-hidden="true" />
                      {manualCertBusy ? 'Saving...' : 'Save & Sync to Checker'}
                    </button>
                  </div>
                </form>

                {/* Admin Quick Public Checker Preview */}
                <form
                  onSubmit={handleAdminQuickCheck}
                  className="flex flex-col justify-between rounded-xl border border-[#E4E2DC] bg-white p-6 lg:col-span-4 dark:border-white/[0.08] dark:bg-[#15171B]"
                >
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                      Validate Certificate ID
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Test any Certificate ID to preview exactly what public visitors see on the checker page.
                    </p>
                    <div className="mt-4">
                      <label htmlFor="admin-quick-check-id" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Certificate ID
                      </label>
                      <input
                        id="admin-quick-check-id"
                        type="text"
                        required
                        value={adminCheckId}
                        onChange={(e) => setAdminCheckId(e.target.value.toUpperCase())}
                        placeholder="Enter ID to check"
                        className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 font-mono text-xs uppercase text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={adminCheckBusy}
                      className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#8C6A36]/40 bg-[#D4B483]/10 px-4 text-xs font-semibold text-[#8C6A36] transition hover:bg-[#D4B483]/20 disabled:opacity-60 dark:border-[#D4B483]/40 dark:text-[#D4B483]"
                    >
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                      {adminCheckBusy ? 'Checking...' : 'Check Public Status'}
                    </button>

                    {adminCheckResult && (
                      <div
                        className={`mt-4 rounded-lg border px-3 py-3 text-xs ${
                          adminCheckResult.valid
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-300'
                            : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-300'
                        }`}
                      >
                        <div className="font-mono text-[11px] font-semibold">{adminCheckResult.id}</div>
                        <div className="mt-1 font-semibold">{adminCheckResult.message}</div>
                      </div>
                    )}
                  </div>

                  <p className="mt-4 text-[11px] text-slate-500 dark:text-slate-400">
                    Public verification never exposes recipient name, email, phone number, or issue date.
                  </p>
                </form>
              </div>

              {/* Stored Certificate IDs Table */}
              <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                      Stored Certificate IDs ({filteredManualCertificates.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Private admin registry of manually entered certificate IDs synced with Verify a Certificate.
                    </p>
                  </div>
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={manualCertSearch}
                      onChange={(e) => setManualCertSearch(e.target.value)}
                      placeholder="Search ID, Name, Email, Date..."
                      aria-label="Search stored certificate IDs"
                      className="h-9 w-60 rounded-lg border border-[#D4D1C9] bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                    />
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E4E2DC] text-xs text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
                      <tr>
                        <th className="py-2.5 pr-4">Certificate ID</th>
                        <th className="py-2.5 pr-4">Issued To</th>
                        <th className="py-2.5 pr-4">Email / Phone (Admin Only)</th>
                        <th className="py-2.5 pr-4">Date Issued</th>
                        <th className="py-2.5 pr-4">Checker Status</th>
                        <th className="py-2.5">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E2DC]/70 dark:divide-white/[0.08]">
                      {filteredManualCertificates.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                            {manualCertificates.length === 0
                              ? 'No stored certificate IDs yet. Use the form above to add and validate your first ID.'
                              : 'No stored certificate IDs match your search or status filter.'}
                          </td>
                        </tr>
                      ) : (
                        filteredManualCertificates.map((rec) => (
                          <tr key={rec.id}>
                            <td className="py-3 pr-4">
                              <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-[#111214] dark:text-white">
                                <span>{rec.id}</span>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyCertId(rec.id)}
                                  title="Copy Certificate ID"
                                  className="rounded p-1 text-slate-400 hover:bg-[#FAF9F7] hover:text-[#111214] dark:hover:bg-white/10 dark:hover:text-white"
                                >
                                  {copiedCertId === rec.id ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                </button>
                              </div>
                            </td>
                            <td className="py-3 pr-4">
                              <div className="font-medium text-[#111214] dark:text-white">{rec.recipientName}</div>
                              {rec.note && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">{rec.note}</div>
                              )}
                            </td>
                            <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-300">
                              {rec.recipientEmail || rec.recipientPhone ? (
                                <div className="space-y-0.5">
                                  {rec.recipientEmail && <div>{rec.recipientEmail}</div>}
                                  {rec.recipientPhone && (
                                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                      {rec.recipientPhone}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="py-3 pr-4 text-xs text-slate-700 dark:text-slate-200">
                              {rec.dateIssuedLabel}
                            </td>
                            <td className="py-3 pr-4 text-xs font-semibold">
                              {rec.status === 'active' ? (
                                <span className="text-emerald-700 dark:text-emerald-400">Valid</span>
                              ) : (
                                <span className="text-rose-700 dark:text-rose-400">Invalid</span>
                              )}
                            </td>
                            <td className="py-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleManualCertStatus(rec)}
                                  className="rounded border border-[#D4D1C9] px-2.5 py-1 text-xs font-medium hover:bg-[#FAF9F7] dark:border-white/15 dark:hover:bg-white/5"
                                >
                                  {rec.status === 'active' ? 'Mark Invalid' : 'Mark Valid'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleEditManualCert(rec)}
                                  className="rounded border border-[#D4D1C9] px-2.5 py-1 text-xs font-medium hover:bg-[#FAF9F7] dark:border-white/15 dark:hover:bg-white/5"
                                >
                                  Edit
                                </button>
                                {isFullAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteManualCert(rec)}
                                    title="Delete record"
                                    aria-label={`Delete ${rec.id}`}
                                    className="rounded border border-rose-200 p-1 text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-950/30"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Existing Platform-Issued Certificates Table */}
              <div className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                    Issued Certificates ({filteredCertificates.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    All issued credentials sync automatically with Verify a Certificate and Student Dashboards.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={certSearch}
                      onChange={(e) => setCertSearch(e.target.value)}
                      placeholder="Search Cert ID, Student, Course..."
                      aria-label="Search issued certificates"
                      className="h-9 w-56 rounded-lg border border-[#D4D1C9] bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                    />
                  </div>
                  <select
                    value={certStatusFilter}
                    onChange={(e) => setCertStatusFilter(e.target.value as 'all' | 'active' | 'revoked')}
                    aria-label="Filter certificates by status"
                    className="h-9 rounded-lg border border-[#D4D1C9] bg-white px-2.5 text-xs text-slate-800 dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active Only</option>
                    <option value="revoked">Suspended Only</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void loadAdminData()}
                    disabled={alertsSyncing}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs font-semibold text-[#111214] hover:bg-[#FAF9F7] disabled:opacity-60 dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${alertsSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                    Sync Now
                  </button>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E4E2DC] text-xs text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
                    <tr>
                      <th className="py-2.5 pr-4">Certificate ID</th>
                      <th className="py-2.5 pr-4">Student ID</th>
                      <th className="py-2.5 pr-4">Recipient</th>
                      <th className="py-2.5 pr-4">Course</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5">Review Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E2DC]/70 dark:divide-white/[0.08]">
                    {filteredCertificates.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                          {certificates.length === 0
                            ? 'No certificates have been issued yet.'
                            : 'No certificates match your current search or filter.'}
                        </td>
                      </tr>
                    ) : (
                      filteredCertificates.map((cert) => (
                        <tr key={cert.id}>
                          <td className="py-3 pr-4 font-mono text-xs tabular-nums">{cert.id}</td>
                          <td className="py-3 pr-4 font-mono text-xs tabular-nums text-slate-500">
                            {cert.memberNumber || '—'}
                          </td>
                          <td className="py-3 pr-4 font-medium">{cert.recipientName}</td>
                          <td className="py-3 pr-4 text-xs">
                            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                              {cert.certificateScope === 'lesson' ? 'Lesson' : 'Course'}
                            </span>
                            <div className="font-medium text-[#111214] dark:text-white">
                              {cert.certificateScope === 'lesson' && cert.lessonTitle
                                ? cert.lessonTitle
                                : cert.courseTitle}
                            </div>
                            {cert.certificateScope === 'lesson' && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {cert.courseTitle}
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-xs font-semibold">
                            {cert.status === 'active' ? (
                              <span className="text-emerald-700 dark:text-emerald-400">Active</span>
                            ) : (
                              <span className="text-rose-700 dark:text-rose-400">Suspended</span>
                            )}
                          </td>
                          <td className="py-3">
                            <button
                              type="button"
                              onClick={() =>
                                openHumanReview({
                                  title:
                                    cert.status === 'active'
                                      ? `Suspend Certificate ${cert.id}`
                                      : `Restore Certificate ${cert.id}`,
                                  description: `Change verification status for ${cert.recipientName} (${cert.courseTitle}).`,
                                  confirmLabel:
                                    cert.status === 'active' ? 'Suspend Certificate' : 'Restore Certificate',
                                  onConfirm: async (reviewNote) => {
                                    const nextStatus = cert.status === 'active' ? 'revoked' : 'active';
                                    await apiFetch(`/api/admin/certificates/${cert.id}/revoke`, {
                                      method: 'PATCH',
                                      token,
                                      body: {
                                        status: nextStatus,
                                        confirmAction: true,
                                        reviewNote,
                                      },
                                    });
                                    const certMemberUid =
                                      members.find((m) => m.id === cert.userId)?.firebaseUid || cert.userId;
                                    await syncUserCertificateStatusToFirestore(
                                      certMemberUid,
                                      cert.id,
                                      nextStatus,
                                      reviewNote,
                                    );
                                    setActionNotice(`Updated status for certificate ${cert.id}.`);
                                  },
                                })
                              }
                              className="rounded border border-[#D4D1C9] px-2.5 py-1 text-xs font-medium dark:border-white/15"
                            >
                              {cert.status === 'active' ? 'Suspend' : 'Restore'}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            </div>
          );
        })()}

        {/* Announcements Tab */}
        {tab === 'announcements' && canSee('announcements') && (
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <form
              onSubmit={handleCreateAnnouncement}
              className="space-y-4 rounded-xl border border-[#E4E2DC] bg-white p-6 lg:col-span-5 dark:border-white/[0.08] dark:bg-[#15171B]"
            >
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                Post Public Announcement
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Announcements appear on the homepage and member dashboards, where students can dismiss them anytime.
              </p>
              <div>
                <label htmlFor="ann-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Title
                </label>
                <input
                  id="ann-title"
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="ann-cat" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Category
                </label>
                <select
                  id="ann-cat"
                  value={annCategory}
                  onChange={(e) => setAnnCategory(e.target.value as 'Program' | 'Platform' | 'Event')}
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                >
                  <option value="Platform">Platform</option>
                  <option value="Program">Program</option>
                  <option value="Event">Event</option>
                </select>
              </div>
              <div>
                <label htmlFor="ann-body" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Message
                </label>
                <textarea
                  id="ann-body"
                  required
                  minLength={10}
                  rows={4}
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D4D1C9] bg-white p-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={annBusy}
                className="h-10 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
              >
                {annBusy ? 'Publishing...' : 'Publish Public Announcement'}
              </button>
            </form>

            <div className="space-y-3 lg:col-span-7">
              {announcements.map((a) => (
                <div
                  key={a.id}
                  className="flex items-start justify-between gap-4 rounded-xl border border-[#E4E2DC] bg-white p-5 dark:border-white/[0.08] dark:bg-[#15171B]"
                >
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {a.category} · {new Date(a.createdAt).toLocaleDateString('en-US')}
                    </p>
                    <h3 className="mt-1 font-display text-base font-bold text-[#111214] dark:text-white">{a.title}</h3>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{a.body}</p>
                  </div>
                  <button
                    type="button"
                    disabled={annBusy}
                    aria-label={`Delete ${a.title}`}
                    onClick={async () => {
                      if (!token || annBusy) return;
                      setAnnBusy(true);
                      setActionError(null);
                      try {
                        await apiFetch(`/api/admin/announcements/${a.id}`, { method: 'DELETE', token });
                        setActionNotice(`Deleted announcement "${a.title}".`);
                        await loadAdminData();
                      } catch (err) {
                        setActionError(err instanceof Error ? err.message : 'Unable to delete announcement.');
                      } finally {
                        setAnnBusy(false);
                      }
                    }}
                    className="rounded p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-60 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Contacts Tab */}
        {tab === 'contacts' && canSee('contacts') && (
          <div className="mt-8 rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                  Admin / Staff Contact Form Inbox
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Every form submitted on the Contact page appears here for authorized staff.{' '}
                  {emailForwardingConfigured
                    ? 'Automatic email forwarding to lifevikasupport@gmail.com is active.'
                    : 'Set RESEND_API_KEY in environment secrets to also auto-forward each submission to lifevikasupport@gmail.com.'}
                </p>
              </div>
            </div>
            {contacts.length === 0 ? (
              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">No contact submissions yet.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {contacts.map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-4 dark:border-white/[0.08] dark:bg-[#0D0E10]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-display text-sm font-bold text-[#111214] dark:text-white">
                          {sub.name} ({sub.email}) · {sub.topic}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          Ref #{sub.id} · {new Date(sub.createdAt).toLocaleString('en-US')} ·{' '}
                          {sub.emailForwarded ? 'Emailed to lifevikasupport@gmail.com' : 'Saved in Inbox'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <a
                          href={`mailto:${sub.email}?subject=${encodeURIComponent(`Re: ${sub.topic} (Heurama #${sub.id})`)}`}
                          className="inline-flex h-8 items-center gap-1 rounded border border-[#D4D1C9] bg-white px-2.5 text-xs font-medium text-[#111214] dark:border-white/15 dark:bg-[#15171B] dark:text-slate-200"
                        >
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          Reply
                        </a>
                        <select
                          value={sub.status}
                          aria-label={`Status for ${sub.name}`}
                          onChange={(e) =>
                            handleContactStatus(sub.id, e.target.value as 'new' | 'reviewed' | 'resolved')
                          }
                          className="h-8 rounded border border-[#D4D1C9] bg-white px-2 text-xs dark:border-white/15 dark:bg-[#15171B]"
                        >
                          <option value="new">New</option>
                          <option value="reviewed">Reviewed</option>
                          <option value="resolved">Resolved</option>
                        </select>
                      </div>
                    </div>
                    <p className="mt-2.5 text-sm text-slate-700 dark:text-slate-300">{sub.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Audit Log Tab */}
        {tab === 'audit' && canSee('audit') && (
          <div className="mt-8 rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
            <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
              Administrative Audit Trail
            </h2>
            {auditLogs.length === 0 ? (
              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">No administrative actions recorded yet.</p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] px-4 py-3 text-xs dark:border-white/[0.08] dark:bg-[#0D0E10]"
                  >
                    <p className="font-mono font-semibold text-[#111214] dark:text-[#D4B483]">
                      {log.action} · {log.targetType}:{log.targetId}
                    </p>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">Note: {log.reviewNote}</p>
                    <p className="mt-0.5 text-slate-500 tabular-nums dark:text-slate-400">
                      By {log.actorEmail} · {new Date(log.createdAt).toLocaleString('en-US')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Human Review Confirmation Modal */}
      {reviewModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <form
            onSubmit={executeReviewedAction}
            className="w-full max-w-md rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]"
          >
            <h3 className="font-display text-lg font-bold text-[#111214] dark:text-white">{reviewModal.title}</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{reviewModal.description}</p>
            {reviewModal.extraEmailDefault !== undefined && (
              <div className="mt-4">
                <label htmlFor="rev-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  New Email Address
                </label>
                <input
                  id="rev-email"
                  type="email"
                  required
                  value={extraEmailInput}
                  onChange={(e) => setExtraEmailInput(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>
            )}
            <div className="mt-4">
              <label htmlFor="rev-note" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Human Review Justification (logged for audit)
              </label>
              <input
                id="rev-note"
                type="text"
                required
                minLength={4}
                value={reviewNoteInput}
                onChange={(e) => {
                  setReviewNoteInput(e.target.value);
                  if (reviewError) setReviewError(null);
                }}
                placeholder="Reason for this administrative action..."
                className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
              />
            </div>
            {reviewError && (
              <p role="alert" className="mt-3 text-xs font-medium text-rose-700 dark:text-rose-400">
                {reviewError}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => {
                  setReviewError(null);
                  setReviewModal(null);
                }}
                className="h-9 rounded-lg border border-[#D4D1C9] px-4 text-xs font-semibold text-slate-700 disabled:opacity-60 dark:border-white/15 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reviewBusy}
                className="h-9 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
              >
                {reviewBusy ? 'Applying...' : reviewModal.confirmLabel}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Manage Member Access Role Modal (Full Admin Only) */}
      {roleModalMember && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <form
            onSubmit={handleRoleModalSubmit}
            className="w-full max-w-lg rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]"
          >
            <h3 className="font-display text-lg font-bold text-[#111214] dark:text-white">
              Manage Access Role for {roleModalMember.name}
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {roleModalMember.email} · Student ID {roleModalMember.memberNumber}. Members only gain Staff or Admin permissions when explicitly assigned here.
            </p>

            <div className="mt-4">
              <label htmlFor="rm-role" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Access Level
              </label>
              <select
                id="rm-role"
                value={roleModalRole}
                onChange={(e) => setRoleModalRole(e.target.value as 'student' | 'staff' | 'admin')}
                className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
              >
                <option value="student">Member Only (No Admin/Staff Access)</option>
                <option value="staff">Staff (Allowed Console Sections Only)</option>
                <option value="admin">Full Administrator (All Console Sections)</option>
              </select>
            </div>

            {roleModalRole === 'staff' && (
              <div className="mt-4 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-3.5 dark:border-white/[0.08] dark:bg-[#0D0E10]">
                <p className="text-xs font-semibold text-[#111214] dark:text-white">
                  Allowed Staff Console Sections:
                </p>
                <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {ALL_STAFF_PERMISSIONS.map((perm) => (
                    <label
                      key={perm}
                      className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300"
                    >
                      <input
                        type="checkbox"
                        checked={roleModalPerms.includes(perm)}
                        onChange={() =>
                          setRoleModalPerms((prev) =>
                            prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
                          )
                        }
                        className="h-3.5 w-3.5 accent-[#D4B483]"
                      />
                      <span>{STAFF_PERMISSION_LABELS[perm]}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4">
              <label htmlFor="rm-note" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Human Review Justification (logged for audit)
              </label>
              <input
                id="rm-note"
                type="text"
                required
                minLength={4}
                value={roleModalNote}
                onChange={(e) => {
                  setRoleModalNote(e.target.value);
                  if (roleModalError) setRoleModalError(null);
                }}
                placeholder="Reason for granting or revoking Staff/Admin access..."
                className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
              />
            </div>

            {roleModalError && (
              <p role="alert" className="mt-3 text-xs font-medium text-rose-700 dark:text-rose-400">
                {roleModalError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={roleModalBusy}
                onClick={() => setRoleModalMember(null)}
                className="h-9 rounded-lg border border-[#D4D1C9] px-4 text-xs font-semibold text-slate-700 disabled:opacity-60 dark:border-white/15 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={roleModalBusy}
                className="h-9 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
              >
                {roleModalBusy ? 'Saving...' : 'Save Access Role'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Member Account Modal */}
      {createMemberOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <form
            onSubmit={handleCreateMemberSubmit}
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]"
          >
            <h3 className="font-display text-lg font-bold text-[#111214] dark:text-white">
              Create Member Account
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              All Heurama Student IDs must start with <span className="font-mono font-semibold">HR</span>. Type a custom ID or regenerate a new one.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="cm-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Full Name <span className="text-rose-600">*</span>
                </label>
                <input
                  id="cm-name"
                  type="text"
                  required
                  minLength={2}
                  value={cmName}
                  onChange={(e) => setCmName(e.target.value)}
                  placeholder="Student full name"
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="cm-student-id" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Heurama Student ID <span className="text-rose-600">*</span>
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="cm-student-id"
                    type="text"
                    required
                    value={cmStudentId}
                    onChange={(e) => setCmStudentId(normalizeTypedHrStudentId(e.target.value))}
                    placeholder="HR2026418"
                    className="h-10 flex-1 rounded-lg border border-[#D4D1C9] bg-white px-3 font-mono text-sm uppercase tracking-wide dark:border-white/15 dark:bg-[#0D0E10] dark:text-[#D4B483]"
                  />
                  <button
                    type="button"
                    onClick={() => setCmStudentId(generateHrStudentId())}
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#D4D1C9] bg-[#FAF9F7] px-3 text-xs font-semibold text-[#111214] hover:bg-slate-100 dark:border-white/15 dark:bg-[#0D0E10] dark:text-slate-200 dark:hover:bg-white/[0.06]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Regenerate
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Must start with <span className="font-mono font-semibold">HR</span> (2–18 letters, numbers, hyphens, or underscores after HR).
                </p>
              </div>

              <div>
                <label htmlFor="cm-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Email <span className="text-rose-600">*</span>
                </label>
                <input
                  id="cm-email"
                  type="email"
                  required
                  value={cmEmail}
                  onChange={(e) => setCmEmail(e.target.value)}
                  placeholder="student@example.com"
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="cm-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Phone Number <span className="text-slate-400">(optional)</span>
                </label>
                <input
                  id="cm-phone"
                  type="tel"
                  value={cmPhone}
                  onChange={(e) => setCmPhone(e.target.value)}
                  placeholder="(555) 123-4567"
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="cm-school" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    School <span className="text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="cm-school"
                    type="text"
                    value={cmSchool}
                    onChange={(e) => setCmSchool(e.target.value)}
                    placeholder="School or HVS"
                    className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="cm-district" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    District <span className="text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="cm-district"
                    type="text"
                    value={cmDistrict}
                    onChange={(e) => setCmDistrict(e.target.value)}
                    placeholder="District or HVS"
                    className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  />
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">Learning Tracks</p>
                <div className="mt-1.5 flex flex-wrap gap-3">
                  {(['healthcare', 'business', 'computer-science'] as ProgramTrack[]).map((tr) => (
                    <label key={tr} className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={cmSections.includes(tr)}
                        onChange={() =>
                          setCmSections((prev) =>
                            prev.includes(tr) ? prev.filter((item) => item !== tr) : [...prev, tr],
                          )
                        }
                        className="h-3.5 w-3.5 accent-[#D4B483]"
                      />
                      <span>{TRACK_LABELS[tr]}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {cmError && (
              <p role="alert" className="mt-3 text-xs font-medium text-rose-700 dark:text-rose-400">
                {cmError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={cmBusy}
                onClick={() => setCreateMemberOpen(false)}
                className="h-9 rounded-lg border border-[#D4D1C9] px-4 text-xs font-semibold text-slate-700 disabled:opacity-60 dark:border-white/15 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={cmBusy}
                className="h-9 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
              >
                {cmBusy ? 'Creating...' : 'Create Member'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Member Profile Details Modal */}
      {profileModalMember && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <form
            onSubmit={handleProfileModalSubmit}
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]"
          >
            <h3 className="font-display text-lg font-bold text-[#111214] dark:text-white">
              Edit Member Details
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {profileModalMember.email} · Current ID{' '}
              <span className="font-mono font-semibold">{profileModalMember.memberNumber}</span>
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="pm-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Full Name
                </label>
                <input
                  id="pm-name"
                  type="text"
                  required
                  minLength={2}
                  value={profileModalName}
                  onChange={(e) => setProfileModalName(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="pm-student-id" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Heurama Student ID
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="pm-student-id"
                    type="text"
                    required
                    value={profileModalStudentId}
                    onChange={(e) => setProfileModalStudentId(normalizeTypedHrStudentId(e.target.value))}
                    placeholder="HR2026418"
                    className="h-10 flex-1 rounded-lg border border-[#D4D1C9] bg-white px-3 font-mono text-sm uppercase tracking-wide dark:border-white/15 dark:bg-[#0D0E10] dark:text-[#D4B483]"
                  />
                  <button
                    type="button"
                    onClick={() => setProfileModalStudentId(generateHrStudentId())}
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#D4D1C9] bg-[#FAF9F7] px-3 text-xs font-semibold text-[#111214] hover:bg-slate-100 dark:border-white/15 dark:bg-[#0D0E10] dark:text-slate-200 dark:hover:bg-white/[0.06]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Regenerate
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Must start with <span className="font-mono font-semibold">HR</span>. Updating cascades to certificates and quiz locks.
                </p>
              </div>

              <div>
                <label htmlFor="pm-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Email
                </label>
                <input
                  id="pm-email"
                  type="email"
                  required
                  value={profileModalEmail}
                  onChange={(e) => setProfileModalEmail(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="pm-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Phone Number <span className="text-slate-400">(optional)</span>
                </label>
                <input
                  id="pm-phone"
                  type="tel"
                  value={profileModalPhone}
                  onChange={(e) => setProfileModalPhone(e.target.value)}
                  placeholder="Optional phone number"
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pm-school" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    School / Institution
                  </label>
                  <input
                    id="pm-school"
                    type="text"
                    value={profileModalSchool}
                    onChange={(e) => setProfileModalSchool(e.target.value)}
                    placeholder="Optional school name"
                    className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="pm-district" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    District <span className="text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="pm-district"
                    type="text"
                    value={profileModalDistrict}
                    onChange={(e) => setProfileModalDistrict(e.target.value)}
                    placeholder="Optional district"
                    className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  />
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">Learning Tracks</p>
                <div className="mt-1.5 flex flex-wrap gap-3">
                  {(['healthcare', 'business', 'computer-science'] as ProgramTrack[]).map((tr) => (
                    <label key={tr} className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={profileModalSections.includes(tr)}
                        onChange={() =>
                          setProfileModalSections((prev) =>
                            prev.includes(tr) ? prev.filter((item) => item !== tr) : [...prev, tr],
                          )
                        }
                        className="h-3.5 w-3.5 accent-[#D4B483]"
                      />
                      <span>{TRACK_LABELS[tr]}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="pm-note" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Review Note (logged for audit)
                </label>
                <input
                  id="pm-note"
                  type="text"
                  required
                  minLength={4}
                  value={profileModalNote}
                  onChange={(e) => setProfileModalNote(e.target.value)}
                  placeholder="Reason for updating member details..."
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                />
              </div>
            </div>

            {profileModalError && (
              <p role="alert" className="mt-3 text-xs font-medium text-rose-700 dark:text-rose-400">
                {profileModalError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={profileModalBusy}
                onClick={() => setProfileModalMember(null)}
                className="h-9 rounded-lg border border-[#D4D1C9] px-4 text-xs font-semibold text-slate-700 disabled:opacity-60 dark:border-white/15 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={profileModalBusy}
                className="h-9 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
              >
                {profileModalBusy ? 'Saving...' : 'Save Member Details'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
