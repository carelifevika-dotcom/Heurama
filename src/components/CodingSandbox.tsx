import {
  CheckCircle2,
  Clock,
  Code2,
  GitBranch,
  HelpCircle,
  History,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import {
  buildSandboxedHtmlSrcDoc,
  runJavaScriptCode,
  runPythonCode,
} from '../lib/codeRunner';
import type { CodingExercise, CodingSubmission, Enrollment } from '../types';

interface CodingSandboxProps {
  courseId: string;
  exercise: CodingExercise;
  isCompleted: boolean;
  isPracticePlayground?: boolean;
  submission?: CodingSubmission;
  onCompleted: (enrollment: Enrollment) => void;
  onRequireAuth: () => void;
}

interface SavedCodeVersion {
  id: string;
  label: string;
  code: string;
  savedAt: string;
  isBuiltIn?: boolean;
}

function getMinimalBlankTemplate(language: CodingExercise['language'], title: string): string {
  if (language === 'html') {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    body {
      font-family: system-ui, -apple-system, sans-serif;
      padding: 1.5rem;
      background: #f8fafc;
      color: #0b1f3a;
    }
    .card {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 1.25rem;
    }
  </style>
</head>
<body>
  <section class="card">
    <h1>${title}</h1>
    <p>Edit this HTML and CSS and click Run Code to refresh and inspect console output.</p>
  </section>
</body>
</html>`;
  }
  if (language === 'javascript') {
    return `// Blank JavaScript Canvas — ${title}
function solve(input) {
  // Write your JavaScript logic here
  return input;
}

console.log("Running JavaScript workspace:", solve("Ready"));`;
  }
  return `# Blank Python Canvas — ${title}
def main():
    # Write your Python logic here
    print("Python workspace ready")

main()`;
}

function readStoredVersions(storageKey: string): SavedCodeVersion[] {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedCodeVersion =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as SavedCodeVersion).id === 'string' &&
            typeof (item as SavedCodeVersion).label === 'string' &&
            typeof (item as SavedCodeVersion).code === 'string',
        ),
    );
  } catch {
    return [];
  }
}

function persistStoredVersions(storageKey: string, versions: SavedCodeVersion[]) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(versions));
  } catch {
    // Ignore quota errors
  }
}

export function CodingSandbox({
  courseId,
  exercise,
  isCompleted,
  isPracticePlayground = false,
  submission,
  onCompleted,
  onRequireAuth,
}: CodingSandboxProps) {
  const { token, user } = useAuth();
  const storageKey = `lifevika-code-versions:${user?.id || 'guest'}:${exercise.id}`;

  const [activeLanguage, setActiveLanguage] = useState<CodingExercise['language']>(exercise.language);
  const [savedVersions, setSavedVersions] = useState<SavedCodeVersion[]>(() =>
    typeof window !== 'undefined' ? readStoredVersions(storageKey) : [],
  );
  const [activeVersionId, setActiveVersionId] = useState<string>(
    submission?.code ? 'submitted' : 'starter',
  );
  const [code, setCode] = useState(submission?.code || exercise.starterCode);
  const [newVersionLabel, setNewVersionLabel] = useState('');
  const [showCompare, setShowCompare] = useState(false);
  const [studentNotes, setStudentNotes] = useState(submission?.studentNotes || '');
  const [output, setOutput] = useState<string>('');
  const [runMeta, setRunMeta] = useState<{
    count: number;
    ok: boolean;
    ranAt: string;
    durationMs: number;
  } | null>(null);
  const [htmlRunState, setHtmlRunState] = useState<{
    key: number;
    token: string;
    srcDoc: string;
    consoleLines: string[];
  }>(() => ({
    key: 1,
    token: `${exercise.id}-init`,
    srcDoc: exercise.language === 'html' ? buildSandboxedHtmlSrcDoc(submission?.code || exercise.starterCode, `${exercise.id}-init`) : '',
    consoleLines: [],
  }));
  const [feedback, setFeedback] = useState<{ passed: boolean; message: string } | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const lastSyncIdentityRef = useRef<string>(`${storageKey}::${submission?.submittedAt || ''}`);

  // Sync editor and saved versions whenever exercise or submission changes (never overwrite mid-edit)
  useEffect(() => {
    const identity = `${storageKey}::${submission?.submittedAt || ''}`;
    if (lastSyncIdentityRef.current === identity) return;
    lastSyncIdentityRef.current = identity;

    const loaded = typeof window !== 'undefined' ? readStoredVersions(storageKey) : [];
    setSavedVersions(loaded);
    setActiveLanguage(exercise.language);
    const initialCode = submission?.code || exercise.starterCode;
    setCode(initialCode);
    setActiveVersionId(submission?.code ? 'submitted' : 'starter');
    setStudentNotes(submission?.studentNotes || '');
    setOutput('');
    setRunMeta(null);
    setFeedback(null);
    setShowCompare(false);
    const freshToken = `${exercise.id}-${Date.now()}`;
    setHtmlRunState({
      key: 1,
      token: freshToken,
      srcDoc: exercise.language === 'html' ? buildSandboxedHtmlSrcDoc(initialCode, freshToken) : '',
      consoleLines: [],
    });
  }, [exercise.id, exercise.language, exercise.starterCode, storageKey, submission?.code, submission?.studentNotes, submission?.submittedAt]);

  // Listen to scoped console logs from the sandboxed HTML preview iframe
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as {
        source?: string;
        token?: string;
        level?: string;
        text?: string;
      } | null;
      if (!data || data.source !== 'lifevika-html-sandbox' || data.token !== htmlRunState.token) {
        return;
      }
      const prefix = data.level === 'error' ? '[error] ' : data.level === 'warn' ? '[warn] ' : '';
      const line = `${prefix}${data.text || ''}`;
      setHtmlRunState((prev) =>
        prev.token === data.token
          ? { ...prev, consoleLines: [...prev.consoleLines.slice(-24), line] }
          : prev,
      );
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [htmlRunState.token]);

  const builtInVersions = useMemo<SavedCodeVersion[]>(() => {
    const list: SavedCodeVersion[] = [
      {
        id: 'starter',
        label: 'Guided Starter (v1)',
        code: exercise.starterCode,
        savedAt: 'Built-in Template',
        isBuiltIn: true,
      },
      {
        id: 'blank',
        label: 'Blank Canvas',
        code: getMinimalBlankTemplate(activeLanguage, exercise.title),
        savedAt: 'Clean Start',
        isBuiltIn: true,
      },
    ];
    if (isPracticePlayground && exercise.sampleSolution && exercise.sampleSolution.trim() !== exercise.starterCode.trim()) {
      list.push({
        id: 'solution',
        label: 'Worked Reference',
        code: exercise.sampleSolution,
        savedAt: 'Reference Solution',
        isBuiltIn: true,
      });
    }
    if (submission?.code) {
      list.push({
        id: 'submitted',
        label: 'Last Submitted',
        code: submission.code,
        savedAt: new Date(submission.submittedAt).toLocaleDateString('en-US'),
        isBuiltIn: true,
      });
    }
    return list;
  }, [exercise.starterCode, exercise.title, exercise.sampleSolution, activeLanguage, isPracticePlayground, submission]);

  const allVersions = useMemo(
    () => [...builtInVersions, ...savedVersions],
    [builtInVersions, savedVersions],
  );

  const selectVersion = (version: SavedCodeVersion) => {
    setCode(version.code);
    setActiveVersionId(version.id);
    setFeedback(null);
    setOutput('');
    setRunMeta(null);
    if (activeLanguage === 'html') {
      const freshToken = `${exercise.id}-${Date.now()}`;
      setHtmlRunState((prev) => ({
        key: prev.key + 1,
        token: freshToken,
        srcDoc: buildSandboxedHtmlSrcDoc(version.code, freshToken),
        consoleLines: [],
      }));
    }
  };

  const handlePracticeLanguageSwitch = (nextLang: CodingExercise['language']) => {
    if (!isPracticePlayground || nextLang === activeLanguage) return;
    const isUnmodifiedBuiltIn = builtInVersions.some((v) => v.code === code);
    setActiveLanguage(nextLang);
    setFeedback(null);
    setOutput('');
    setRunMeta(null);
    let nextCode = code;
    if (isUnmodifiedBuiltIn) {
      nextCode =
        nextLang === exercise.language
          ? exercise.starterCode
          : getMinimalBlankTemplate(nextLang, exercise.title);
      setCode(nextCode);
      setActiveVersionId(nextLang === exercise.language ? 'starter' : 'blank');
    }
    if (nextLang === 'html') {
      const freshToken = `${exercise.id}-${Date.now()}`;
      setHtmlRunState((prev) => ({
        key: prev.key + 1,
        token: freshToken,
        srcDoc: buildSandboxedHtmlSrcDoc(nextCode, freshToken),
        consoleLines: [],
      }));
    }
  };

  const handleSaveNewVersion = () => {
    const nextNum = savedVersions.length + 1;
    const label = newVersionLabel.trim() || `Saved Draft v${nextNum}`;
    const created: SavedCodeVersion = {
      id: `draft-${Date.now()}`,
      label,
      code,
      savedAt: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
    };
    const nextList = [created, ...savedVersions].slice(0, 12);
    setSavedVersions(nextList);
    persistStoredVersions(storageKey, nextList);
    setActiveVersionId(created.id);
    setNewVersionLabel('');
    setOutput(`Saved "${created.label}" (${code.split(/\r?\n/).length} lines) to your Code Versions list.`);
  };

  const handleDeleteVersion = (versionId: string) => {
    const nextList = savedVersions.filter((v) => v.id !== versionId);
    setSavedVersions(nextList);
    persistStoredVersions(storageKey, nextList);
    if (activeVersionId === versionId) {
      setActiveVersionId('starter');
    }
  };

  const runLocalPreview = useCallback(() => {
    setFeedback(null);
    const nextRunCount = (runMeta?.count || 0) + 1;

    if (activeLanguage === 'html') {
      const trimmed = code.trim();
      const freshToken = `${exercise.id}-${Date.now()}-${nextRunCount}`;
      const hasHtmlTag = /<[a-z][\s\S]*>/i.test(trimmed);
      setHtmlRunState({
        key: nextRunCount,
        token: freshToken,
        srcDoc: buildSandboxedHtmlSrcDoc(code, freshToken),
        consoleLines: [],
      });
      setOutput(
        !trimmed
          ? 'Editor is empty. Add HTML tags (e.g., <h1>Hello</h1>) and click Run Code.'
          : hasHtmlTag
            ? 'HTML/CSS preview rendered on the right.'
            : 'Preview updated. Wrap content in HTML tags (e.g., <h1>, <p>, <section>) for structured styling.',
      );
      setRunMeta({
        count: nextRunCount,
        ok: Boolean(trimmed),
        ranAt: new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        durationMs: 1,
      });
      return;
    }

    const result =
      activeLanguage === 'javascript'
        ? runJavaScriptCode(code, exercise)
        : runPythonCode(code, exercise);

    setOutput(result.output);
    setRunMeta({
      count: nextRunCount,
      ok: result.ok,
      ranAt: result.ranAt,
      durationMs: result.durationMs,
    });
  }, [activeLanguage, code, exercise, runMeta?.count]);

  const handleEditorKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      runLocalPreview();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const updated = `${code.slice(0, start)}  ${code.slice(end)}`;
      setCode(updated);
      setActiveVersionId('unsaved');
      window.requestAnimationFrame(() => {
        el.selectionStart = start + 2;
        el.selectionEnd = start + 2;
      });
    }
  };

  const handleSubmit = async () => {
    if (!user || !token) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{
        passed: boolean;
        feedback: string;
        enrollment: Enrollment;
        submission?: CodingSubmission;
      }>(`/api/student/coding/${exercise.id}/submit`, {
        method: 'POST',
        token,
        body: { courseId, code, studentNotes },
      });
      setFeedback({ passed: res.passed, message: res.feedback });
      onCompleted(res.enrollment);
    } catch (err) {
      setFeedback({
        passed: false,
        message: err instanceof Error ? err.message : 'Unable to submit coding work.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const isAdminApproved = submission?.status === 'passed' || isCompleted;
  const codeLines = code.split(/\r?\n/);

  return (
    <section
      id="code-editor"
      data-exercise-id={exercise.id}
      className={`mt-8 scroll-mt-24 rounded-xl border p-5 sm:p-6 ${
        exercise.isExam
          ? 'border-[#8C6A36] bg-[#FAF7EF] dark:border-[#D4B483]/70 dark:bg-[#111215]'
          : 'border-[#E4E2DC] bg-[#FAF9F7] dark:border-white/[0.08] dark:bg-[#111215]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E2DC] pb-4 dark:border-white/[0.08]">
        <div className="flex items-center gap-2.5">
          <Code2 className="h-5 w-5 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-bold text-[#111214] dark:text-white">
                {exercise.title}
              </h3>
              {exercise.isExam ? (
                <span className="rounded bg-[#111214] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#8C6A36] dark:text-[#D4B483] dark:bg-[#F4F3EF] dark:text-[#0D0E10]">
                  Admin-Graded Exam
                </span>
              ) : isPracticePlayground ? (
                <span className="rounded border border-[#8C6A36]/50 bg-[#8C6A36]/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#8C6A36] dark:text-[#D4B483]">
                  Interactive Code Studio
                </span>
              ) : (
                <span className="rounded border border-[#D4D1C9] bg-white px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#111214] dark:border-white/15 dark:bg-[#0D0E10] dark:text-slate-200">
                  Admin-Reviewed Lab
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {exercise.isExam
                ? `Official Computer Science Coding Exam · ${exercise.language.toUpperCase()} · Admin Grading Required for Certificate`
                : isPracticePlayground
                  ? `Live Editable ${exercise.language.toUpperCase()} Studio · Switch between Starter, Blank, Worked Reference, and Your Saved Versions`
                  : `Hands-On Coding Activity · ${exercise.language.toUpperCase()} · Reviewed by Admin`}
            </p>
          </div>
        </div>

        {!isPracticePlayground && (
          isAdminApproved ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Admin Approved{typeof submission?.scorePercent === 'number' ? ` (${submission.scorePercent}%)` : ''}
            </span>
          ) : submission?.status === 'pending' ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
              <Clock className="h-4 w-4" aria-hidden="true" />
              Submitted · Pending Admin Grade
            </span>
          ) : submission?.status === 'revision_requested' ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              Revision Requested ({submission.scorePercent ?? 0}%)
            </span>
          ) : null
        )}
      </div>

      {!isPracticePlayground && submission?.adminFeedback && (
        <div
          className={`mt-4 rounded-lg border px-4 py-3 text-xs ${
            submission.status === 'passed'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
          }`}
        >
          <p className="font-semibold">
            Administrator Grading Feedback ({submission.status === 'passed' ? 'Passed' : 'Revision Requested'}):
          </p>
          <p className="mt-1">{submission.adminFeedback}</p>
        </div>
      )}

      <p className="mt-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">{exercise.prompt}</p>

      {exercise.steps && exercise.steps.length > 0 && (
        <div className="mt-4 rounded-lg border border-[#E4E2DC] bg-white p-3.5 text-xs dark:border-white/[0.08] dark:bg-[#0D0E10]">
          <p className="font-semibold text-[#111214] dark:text-[#D4B483]">Step-by-Step Instructions:</p>
          <ol className="mt-1.5 list-decimal space-y-1.5 pl-4 text-slate-700 dark:text-slate-300">
            {exercise.steps.map((step, idx) => (
              <li key={idx} className="leading-relaxed">
                {step}
              </li>
            ))}
          </ol>
        </div>
      )}

      {exercise.exampleInputOutput && (
        <div className="mt-3 rounded-lg border border-[#E4E2DC] bg-white p-3.5 text-xs dark:border-white/[0.08] dark:bg-[#0D0E10]">
          <p className="font-semibold text-[#111214] dark:text-[#D4B483]">Example Input &amp; Expected Output:</p>
          <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
            {exercise.exampleInputOutput}
          </pre>
        </div>
      )}

      {!isPracticePlayground && exercise.rubricCriteria && exercise.rubricCriteria.length > 0 && (
        <div className="mt-3 rounded-lg border border-[#E4E2DC] bg-white p-3.5 text-xs dark:border-white/[0.08] dark:bg-[#0D0E10]">
          <p className="font-semibold text-[#111214] dark:text-[#D4B483]">Administrator Grading Rubric:</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-600 dark:text-slate-300">
            {exercise.rubricCriteria.map((criterion) => (
              <li key={criterion}>{criterion}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Code Versions Bar */}
      <div className="mt-5 rounded-xl border border-[#E4E2DC] bg-white p-4 dark:border-white/[0.08] dark:bg-[#0D0E10]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#111214] dark:text-white">
            <GitBranch className="h-4 w-4 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
            <span>Code Versions ({allVersions.length})</span>
            <span className="font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">
              Switch starter templates or save your own drafts
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newVersionLabel}
              onChange={(e) => setNewVersionLabel(e.target.value)}
              placeholder={`Draft v${savedVersions.length + 1} label...`}
              aria-label="New code version label"
              className="h-8 w-40 rounded-md border border-[#D4D1C9] bg-[#FAF9F7] px-2.5 text-xs text-slate-900 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#15171B] dark:text-white"
            />
            <button
              type="button"
              onClick={handleSaveNewVersion}
              className="inline-flex h-8 items-center gap-1 rounded-md bg-[#111214] px-3 text-xs font-semibold text-white hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Save Version
            </button>
            <button
              type="button"
              onClick={() => setShowCompare((prev) => !prev)}
              className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                showCompare
                  ? 'border-[#8C6A36] bg-[#8C6A36]/15 text-[#8C6A36] dark:text-[#D4B483]'
                  : 'border-[#D4D1C9] text-slate-700 hover:bg-[#FAF9F7] dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/[0.06]'
              }`}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              {showCompare ? 'Hide Starter Compare' : 'Compare w/ Starter'}
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {allVersions.map((ver) => {
            const isSelected = activeVersionId === ver.id;
            const lineCount = ver.code.split(/\r?\n/).length;
            return (
              <div key={ver.id} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => selectVersion(ver)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'border-[#8C6A36] bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                      : 'border-[#E4E2DC] bg-[#FAF9F7] text-slate-700 hover:border-[#8C6A36] dark:border-white/15 dark:bg-[#15171B] dark:text-slate-200'
                  } ${!ver.isBuiltIn ? 'rounded-r-none border-r-0' : ''}`}
                >
                  <span>{ver.label}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      isSelected ? 'opacity-85' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {lineCount}L · {ver.savedAt}
                  </span>
                </button>
                {!ver.isBuiltIn && (
                  <button
                    type="button"
                    onClick={() => handleDeleteVersion(ver.id)}
                    aria-label={`Delete ${ver.label}`}
                    title={`Delete ${ver.label}`}
                    className="inline-flex h-[30px] items-center rounded-r-lg border border-[#E4E2DC] bg-slate-100 px-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:border-white/15 dark:bg-[#1C1E23] dark:text-slate-300 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
          {activeVersionId === 'unsaved' && (
            <span className="inline-flex items-center rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              Modified (unsaved draft)
            </span>
          )}
        </div>
      </div>

      {showCompare && (
        <div className="mt-3 rounded-xl border border-[#E4E2DC] bg-white p-4 dark:border-white/[0.08] dark:bg-[#0D0E10]">
          <p className="mb-2 text-xs font-semibold text-[#111214] dark:text-[#D4B483]">
            Guided Starter Template Reference ({exercise.starterCode.split(/\r?\n/).length} lines)
          </p>
          <pre className="max-h-48 overflow-auto rounded-lg border border-slate-800 bg-[#050C17] p-3 font-mono text-xs leading-relaxed text-slate-200">
            {exercise.starterCode}
          </pre>
        </div>
      )}

      {/* Editor + Live Preview Grid */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <label htmlFor={`code-${exercise.id}`} className="font-semibold text-[#111214] dark:text-slate-200">
                Code Editor ({activeLanguage.toUpperCase()})
              </label>
              {isPracticePlayground && (
                <div className="inline-flex rounded-md border border-[#D4D1C9] bg-white p-0.5 dark:border-white/15 dark:bg-[#0D0E10]">
                  {(['python', 'javascript', 'html'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => handlePracticeLanguageSwitch(lang)}
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase transition-colors ${
                        activeLanguage === lang
                          ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                          : 'text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {lang === 'html' ? 'HTML' : lang === 'javascript' ? 'JS' : 'Python'}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <span className="font-mono text-[11px] tabular-nums">
              {codeLines.length} lines · {code.length} chars · Ctrl+Enter to run
            </span>
          </div>
          <div className="flex overflow-hidden rounded-lg border border-[#D4D1C9] bg-[#0D0E10] focus-within:border-[#8C6A36] dark:border-white/15 dark:bg-[#050C17]">
            <div
              aria-hidden="true"
              className="select-none border-r border-slate-800 bg-[#050C17] px-2.5 py-3.5 text-right font-mono text-xs leading-relaxed text-slate-500 tabular-nums"
            >
              {codeLines.map((_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
            <textarea
              id={`code-${exercise.id}`}
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (activeVersionId !== 'unsaved') {
                  setActiveVersionId('unsaved');
                }
              }}
              onKeyDown={handleEditorKeyDown}
              rows={Math.max(12, Math.min(20, codeLines.length + 1))}
              spellCheck={false}
              className="w-full resize-y bg-transparent p-3.5 font-mono text-xs leading-relaxed text-slate-100 focus:outline-none"
            />
          </div>

          {!isPracticePlayground && (
            <div className="mt-3">
              <label htmlFor={`notes-${exercise.id}`} className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Notes / Design Rationale for Administrator Grader (optional)
              </label>
              <input
                id={`notes-${exercise.id}`}
                type="text"
                value={studentNotes}
                onChange={(e) => setStudentNotes(e.target.value)}
                placeholder="Briefly explain edge-case checks or design choices..."
                className="h-9 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs text-slate-900 dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
              />
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={runLocalPreview}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition-all hover:bg-emerald-700 active:scale-[0.98] dark:bg-emerald-500 dark:text-[#0D0E10] dark:hover:bg-emerald-400 whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              Run Code
            </button>
            {!isPracticePlayground && (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#27272A] disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10] dark:hover:bg-[#D4B483] whitespace-nowrap shrink-0"
              >
                {submitting
                  ? 'Submitting...'
                  : exercise.isExam
                    ? 'Submit Coding Exam for Admin Grading'
                    : 'Submit Lab for Admin Grading'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const resetCode =
                  activeLanguage === exercise.language
                    ? exercise.starterCode
                    : getMinimalBlankTemplate(activeLanguage, exercise.title);
                setCode(resetCode);
                setActiveVersionId(activeLanguage === exercise.language ? 'starter' : 'blank');
                setOutput('');
                setRunMeta(null);
                setFeedback(null);
                if (activeLanguage === 'html') {
                  const freshToken = `${exercise.id}-reset-${Date.now()}`;
                  setHtmlRunState((prev) => ({
                    key: prev.key + 1,
                    token: freshToken,
                    srcDoc: buildSandboxedHtmlSrcDoc(resetCode, freshToken),
                    consoleLines: [],
                  }));
                }
              }}
              className="inline-flex h-10 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset to Starter
            </button>
            <button
              type="button"
              onClick={() => setShowHint((prev) => !prev)}
              className="inline-flex h-10 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#8C6A36] hover:underline dark:text-[#D4B483]"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              {showHint ? 'Hide Hint' : 'Show Hint'}
            </button>
          </div>
        </div>

        <div className="flex flex-col">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111214] dark:text-slate-200">
              <Terminal className="h-3.5 w-3.5 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
              {activeLanguage === 'html' ? 'Live HTML / CSS Preview' : 'Code Execution Output'}
            </span>
            {runMeta && (
              <span
                className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                  runMeta.ok
                    ? 'bg-emerald-600/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : 'bg-rose-600/15 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                }`}
              >
                {runMeta.ok ? `Run #${runMeta.count} · ${runMeta.durationMs}ms` : `Error · Run #${runMeta.count}`} · {runMeta.ranAt}
              </span>
            )}
          </div>
          {activeLanguage === 'html' ? (
            <div className="flex flex-1 flex-col gap-2.5">
              <iframe
                key={htmlRunState.key}
                title={`${exercise.title} preview`}
                sandbox="allow-scripts"
                srcDoc={htmlRunState.srcDoc}
                className="min-h-[15rem] w-full flex-1 rounded-lg border border-[#D4D1C9] bg-white dark:border-white/15"
              />
              <pre
                className={`max-h-28 overflow-auto rounded-lg border p-2.5 font-mono text-[11px] leading-relaxed ${
                  runMeta && !runMeta.ok
                    ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                    : 'border-[#E4E2DC] bg-white text-slate-700 dark:border-white/[0.08] dark:bg-[#0D0E10] dark:text-slate-300'
                }`}
              >
                {htmlRunState.consoleLines.length > 0
                  ? htmlRunState.consoleLines.join('\n')
                  : output || 'Edit HTML/CSS/JS and click "Run Code" to refresh preview and inspect script console output.'}
              </pre>
            </div>
          ) : (
            <pre
              className={`min-h-[16rem] flex-1 overflow-auto whitespace-pre-wrap rounded-lg border p-3.5 font-mono text-xs leading-relaxed ${
                runMeta && !runMeta.ok
                  ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                  : 'border-[#E4E2DC] bg-white text-slate-800 dark:border-white/[0.08] dark:bg-[#0D0E10] dark:text-slate-200'
              }`}
            >
              {output || 'Click "Run Code" (or press Ctrl+Enter) to execute your current code.'}
            </pre>
          )}
        </div>
      </div>

      {showHint && (
        <p className="mt-4 rounded-lg border border-[#8C6A36]/40 bg-[#8C6A36]/10 px-4 py-2.5 text-xs text-slate-800 dark:text-slate-200">
          Hint: {exercise.hint}
        </p>
      )}

      {feedback && (
        <div
          role="status"
          className={`mt-4 rounded-lg border px-4 py-3 text-sm ${
            feedback.passed
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
          }`}
        >
          {feedback.message}
        </div>
      )}
    </section>
  );
}
