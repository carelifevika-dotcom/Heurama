import { BUSINESS_LESSON_QUESTIONS } from './lessonQuizzesBusiness.ts';
import { CS_LESSON_QUESTIONS } from './lessonQuizzesCS.ts';
import { HEALTHCARE_LESSON_QUESTIONS } from './lessonQuizzesHealthcare.ts';
import { SUPP_BIZ_ENTREPRENEURSHIP_QUESTIONS } from './lqSuppBizEntrepreneurship.ts';
import { SUPP_BIZ_FINANCE_QUESTIONS } from './lqSuppBizFinance.ts';
import { SUPP_CS_PYTHON_A_QUESTIONS } from './lqSuppCsPythonA.ts';
import { SUPP_CS_PYTHON_B_QUESTIONS } from './lqSuppCsPythonB.ts';
import { SUPP_CS_WEB_A_QUESTIONS } from './lqSuppCsWebA.ts';
import { SUPP_CS_WEB_B_QUESTIONS } from './lqSuppCsWebB.ts';
import { SUPP_HC_ANATOMY_QUESTIONS } from './lqSuppHcAnatomy.ts';
import { SUPP_HC_FUNDAMENTALS_QUESTIONS } from './lqSuppHcFundamentals.ts';
import type { Course, Lesson, Quiz, QuizQuestion } from './types.ts';

export const LESSON_QUIZ_PASSING_SCORE = 75;
export const TARGET_LESSON_QUIZ_COUNT = 20;

function mergeQuestionBanks(
  ...banks: Array<Record<string, QuizQuestion[]>>
): Record<string, QuizQuestion[]> {
  const merged: Record<string, QuizQuestion[]> = {};
  for (const bank of banks) {
    for (const [key, list] of Object.entries(bank)) {
      if (!merged[key]) {
        merged[key] = [...list];
      } else {
        const seenIds = new Set(merged[key].map((item) => item.id));
        for (const item of list) {
          if (!seenIds.has(item.id)) {
            seenIds.add(item.id);
            merged[key].push(item);
          }
        }
      }
    }
  }
  return merged;
}

const ALL_LESSON_QUESTIONS: Record<string, QuizQuestion[]> = mergeQuestionBanks(
  HEALTHCARE_LESSON_QUESTIONS,
  BUSINESS_LESSON_QUESTIONS,
  CS_LESSON_QUESTIONS,
  SUPP_HC_FUNDAMENTALS_QUESTIONS,
  SUPP_HC_ANATOMY_QUESTIONS,
  SUPP_BIZ_ENTREPRENEURSHIP_QUESTIONS,
  SUPP_BIZ_FINANCE_QUESTIONS,
  SUPP_CS_PYTHON_A_QUESTIONS,
  SUPP_CS_PYTHON_B_QUESTIONS,
  SUPP_CS_WEB_A_QUESTIONS,
  SUPP_CS_WEB_B_QUESTIONS,
);

export function makeLessonQuizId(courseId: string, lessonId: string): string {
  return `lquiz-${courseId}--${lessonId}`;
}

function buildFallbackQuestions(course: Course, lesson: Lesson): QuizQuestion[] {
  const firstSec = lesson.contentSections[0];
  const secondSec = lesson.contentSections[1] || firstSec;
  const refSource = firstSec?.source || `LifeVika ${course.title} Curriculum`;
  const takeaway = firstSec?.keyTakeaway || lesson.summary;

  const base: QuizQuestion[] = [
    {
      id: `lq-fb-${lesson.id}-1`,
      prompt: `Which statement captures the core focus of "${lesson.title}"?`,
      options: [
        lesson.summary.slice(0, 140),
        'Skipping structured foundational principles and documentation completely',
        'Memorizing unrelated acronyms without practical application',
        'Bypassing compliance and verification standards',
      ],
      correctIndex: 0,
      explanation: lesson.summary,
      source: refSource,
    },
    {
      id: `lq-fb-${lesson.id}-2`,
      prompt: `In "${lesson.title}", what is the primary operational takeaway?`,
      options: [
        takeaway.slice(0, 140),
        'Rely purely on unverified guesswork in high-stakes work',
        'Eliminate all review checks and peer accountability',
        'Avoid documenting measurements or decisions',
      ],
      correctIndex: 0,
      explanation: takeaway,
      source: refSource,
    },
    {
      id: `lq-fb-${lesson.id}-3`,
      prompt: `How does "${lesson.title}" connect to career and school readiness in ${course.title}?`,
      options: [
        `Builds applied fluency in ${firstSec?.heading || lesson.title} backed by verifiable reasoning`,
        'Focuses exclusively on ungraded entertainment trivia',
        'Replaces ethical integrity standards with shortcuts',
        'Discourages independent verification of sources',
      ],
      correctIndex: 0,
      explanation: `Mastering ${lesson.title} prepares learners for applied real-world decision making.`,
      source: refSource,
    },
    {
      id: `lq-fb-${lesson.id}-4`,
      prompt: 'When applying LifeVika module concepts in professional or academic settings, which standard applies?',
      options: [
        'Pair accurate domain terminology and quantitative checks with ethical accountability',
        'Share confidential student or patient records on public channels',
        'Submit unverified numbers without checking boundaries',
        'Ignore source documentation completely',
      ],
      correctIndex: 0,
      explanation: 'Every LifeVika track pairs rigorous technical accuracy with ethical stewardship.',
      source: refSource,
    },
    {
      id: `lq-fb-${lesson.id}-5`,
      prompt: `What role does empirical verification play inside "${lesson.title}"?`,
      options: [
        'Confirms calculations, observations, and boundaries against authoritative references before acting',
        'Substitutes rumors for evidence',
        'Delays documentation until after project failure',
        'Eliminates quality assurance steps',
      ],
      correctIndex: 0,
      explanation: 'Verification against primary evidence prevents avoidable mistakes.',
      source: refSource,
    },
    {
      id: `lq-fb-${lesson.id}-6`,
      prompt: `Why is structured terminology emphasized in "${firstSec?.heading || lesson.title}"?`,
      options: [
        'Precise shared terms eliminate ambiguity across teams, classrooms, and client records',
        'Ambiguous slang communicates critical constraints more safely',
        'Terminology only exists to lengthen textbook chapters',
        'Slang replaces written documentation completely',
      ],
      correctIndex: 0,
      explanation: 'Shared domain vocabulary prevents dangerous handoff misunderstandings.',
      source: refSource,
    },
    {
      id: `lq-fb-${lesson.id}-7`,
      prompt: `How should boundary or edge-case inputs be handled when applying "${lesson.title}"?`,
      options: [
        'Test extremes, zeros, missing fields, and invalid ranges explicitly before finalizing results',
        'Ignore unexpected values until systems fail in production',
        'Assume every input is clean and well-formed automatically',
        'Hide validation warnings silently',
      ],
      correctIndex: 0,
      explanation: 'Explicit boundary validation protects reliability across real-world scenarios.',
      source: refSource,
    },
    {
      id: `lq-fb-${lesson.id}-8`,
      prompt: `In ${course.title}, why does each module pair 45–60 minutes of reading with its own dedicated 20-question quiz?`,
      options: [
        'Immediate active recall checks confirm comprehension of each lesson before advancing',
        'Long delays between study and testing improve guesswork',
        'Quizzes replace reading entirely',
        'Scores do not matter for mastery',
      ],
      correctIndex: 0,
      explanation: 'Immediate retrieval practice strengthens durable mastery.',
      source: 'LifeVika Instructional Design Standard',
    },
    {
      id: `lq-fb-${lesson.id}-9`,
      prompt: `What ethical obligation governs confidential or sensitive information encountered in ${course.title}?`,
      options: [
        'Collect only what is necessary, restrict access strictly, and protect privacy without unauthorized sharing',
        'Post private learner or customer data publicly on social media',
        'Store sensitive credentials in plaintext unprotected sheets',
        'Disable access controls for convenience',
      ],
      correctIndex: 0,
      explanation: 'Stewardship of privacy and data integrity is mandatory across Healthcare, Business, and CS.',
      source: refSource,
    },
    {
      id: `lq-fb-${lesson.id}-10`,
      prompt: `When reviewing "${secondSec?.heading || lesson.title}", what distinguishes disciplined problem solving from guesswork?`,
      options: [
        'Breaking complex tasks into structured steps, documenting evidence, and reviewing anomalies promptly',
        'Skipping root-cause analysis when metrics deviate',
        'Deleting records whenever an error appears',
        'Ignoring stakeholder feedback systematically',
      ],
      correctIndex: 0,
      explanation: 'Systematic decomposition and documentation enable repeatable excellence.',
      source: refSource,
    },
    {
      id: `lq-fb-${lesson.id}-11`,
      prompt: 'How should practitioners respond when they notice a potential safety, financial, or security discrepancy?',
      options: [
        'Escalate transparently using verified documentation and follow established review controls',
        'Conceal discrepancies to keep metrics looking superficially green',
        'Bypass dual-approval workflows quietly',
        'Blame teammates without reviewing logs',
      ],
      correctIndex: 0,
      explanation: 'Psychological safety and transparent escalation catch minor defects before they become crises.',
      source: refSource,
    },
    {
      id: `lq-fb-${lesson.id}-12`,
      prompt: `Why do LifeVika curriculum sections cite external primary authorities (e.g., ${refSource.slice(0, 60)})?`,
      options: [
        'Learners deserve real-world standards grounded in credible primary research and institutional guidelines',
        'Citations replace critical thinking automatically',
        'Primary standards never require updates or review',
        'Sources are decorative filler only',
      ],
      correctIndex: 0,
      explanation: 'Authoritative citations connect classroom modules directly to career standards.',
      source: refSource,
    },
    {
      id: `lq-fb-${lesson.id}-13`,
      prompt: 'What standard governs collaborative teamwork across classrooms and modern organizations?',
      options: [
        'Clear role ownership, objective constructive feedback, and respectful inclusive communication',
        'Working silently in silos without documenting assumptions',
        'Punishing team members for asking clarifying questions',
        'Reassigning every task without written handoffs',
      ],
      correctIndex: 0,
      explanation: 'High-trust teams combine clear ownership with open constructive dialogue.',
      source: refSource,
    },
    {
      id: `lq-fb-${lesson.id}-14`,
      prompt: `Before marking "${lesson.title}" complete, what score must you earn on this separate 20-question Lesson Quiz?`,
      options: [
        'At least 75% (15 of 20 questions answered correctly) under the Academic Integrity Pledge',
        'At least 10% with open search engines allowed',
        'Only 1 question needs an answer',
        '50% with copy-paste notes allowed',
      ],
      correctIndex: 0,
      explanation: 'Passing each separate 20-question lesson quiz at 75%+ verifies module mastery.',
      source: 'LifeVika Assessment Standard',
    },
    {
      id: `lq-fb-${lesson.id}-15`,
      prompt: 'How does integrity during proctored LifeVika quizzes protect the value of your earned certificate?',
      options: [
        'Proves employers and educators that your verified ID reflects genuine, unaided mastery',
        'Locks every student out permanently on normal clicks',
        'Publishes private grades publicly on social feeds',
        'Eliminates the 20-lesson requirement',
      ],
      correctIndex: 0,
      explanation: 'Authentic proctored completion keeps LifeVika credentials meaningful and trusted.',
      source: 'LifeVika Academic Integrity Policy',
    },
    {
      id: `lq-fb-${lesson.id}-16`,
      prompt: `How does "${lesson.title}" align with U.S. State Board of Education and national career-readiness frameworks?`,
      options: [
        'Maps technical vocabulary, quantitative reasoning, and applied analysis directly to CCSS, NGSS, NCHSE, NBEA, or CSTA benchmarks',
        'Ignores measurable academic competencies in favor of unverified opinion',
        'Replaces evidence-based reasoning with rote guessing',
        'Omits safety, privacy, and quantitative literacy standards',
      ],
      correctIndex: 0,
      explanation: `LifeVika aligns ${course.title} modules with recognized Board of Education and national CTE standards.`,
      source: 'U.S. Board of Education & National CTE Standards Alignment (CCSS / NGSS / NCHSE / NBEA / CSTA)',
    },
    {
      id: `lq-fb-${lesson.id}-17`,
      prompt: `Under Common Core Technical Literacy standards applied in "${lesson.title}", how should learners evaluate primary claims?`,
      options: [
        'Cross-check quantitative figures, definitions, and cause-and-effect evidence against cited institutional sources',
        'Accept unverified social media claims without inspecting data',
        'Ignore unit conversions and confidence boundaries',
        'Treat preliminary hypotheses as settled clinical or financial proof',
      ],
      correctIndex: 0,
      explanation: 'Evaluating technical claims against primary quantitative evidence is central to Board-aligned instruction.',
      source: 'Common Core State Standards (CCSS) — Science & Technical Subjects Literacy',
    },
    {
      id: `lq-fb-${lesson.id}-18`,
      prompt: `When collaborating on a classroom or workplace scenario built on "${lesson.title}", what documentation habit demonstrates career readiness?`,
      options: [
        'Recording clear assumptions, timestamped measurements, and reproducible reasoning for peer or supervisor review',
        'Leaving verbal instructions undocumented across shift or team handoffs',
        'Deleting intermediate calculations so errors cannot be audited',
        'Sharing raw sensitive identifiers publicly to save formatting time',
      ],
      correctIndex: 0,
      explanation: 'Clear, auditable documentation enables safe collaboration in schools and workplaces.',
      source: 'National Career Clusters & Workplace Readiness Framework',
    },
    {
      id: `lq-fb-${lesson.id}-19`,
      prompt: `What distinguishes surface memorization from applied mastery in ${course.title}?`,
      options: [
        'Applying principles accurately to unfamiliar scenarios, diagnosing anomalies, and justifying trade-offs clearly',
        'Recognizing identical textbook phrasing without understanding why rules work',
        'Skipping practical checks whenever time feels tight',
        'Avoiding feedback on incorrect answers',
      ],
      correctIndex: 0,
      explanation: 'Transferring core concepts to novel problems demonstrates durable, career-ready competence.',
      source: 'Board of Education Career & College Readiness Rubrics',
    },
    {
      id: `lq-fb-${lesson.id}-20`,
      prompt: `What happens automatically once you pass all 20 separate 20-question lesson quizzes, complete all 20 lessons, pass the Course Mastery Exam${course.track === 'computer-science' ? ', and earn passing Admin Coding Exam grading' : ''}?`,
      options: [
        'You unlock an official, uniquely numbered LifeVika Certificate of Completion saved permanently in your account for PDF download and verification',
        'Your completed lesson history is wiped to zero automatically',
        'Public search engines index your private student grades and email address',
        'You must pay a separate fee per lesson before downloading a certificate',
      ],
      correctIndex: 0,
      explanation: 'Meeting every requirement unlocks your free, permanently saved LifeVika Certificate of Completion.',
      source: 'LifeVika Credential Verification Standard',
    },
  ];
  return base;
}

export function getLessonQuiz(course: Course, lesson: Lesson): Quiz {
  const key = `${course.id}::${lesson.id}`;
  const bankQuestions = ALL_LESSON_QUESTIONS[key];
  let questions =
    bankQuestions && bankQuestions.length > 0 ? [...bankQuestions] : buildFallbackQuestions(course, lesson);

  if (questions.length < TARGET_LESSON_QUIZ_COUNT) {
    const existingIds = new Set(questions.map((item) => item.id));
    for (const fb of buildFallbackQuestions(course, lesson)) {
      if (questions.length >= TARGET_LESSON_QUIZ_COUNT) break;
      if (!existingIds.has(fb.id)) {
        questions.push(fb);
      }
    }
  }

  return {
    id: makeLessonQuizId(course.id, lesson.id),
    courseId: course.id,
    track: course.track,
    title: `Lesson Quiz: ${lesson.title}`,
    passingScore: LESSON_QUIZ_PASSING_SCORE,
    questions,
    published: true,
    scope: 'lesson',
    lessonId: lesson.id,
    lessonTitle: lesson.title,
  };
}

export function getLessonQuizMeta(course: Course, lesson: Lesson) {
  const key = `${course.id}::${lesson.id}`;
  const bankLen = ALL_LESSON_QUESTIONS[key]?.length ?? 0;
  const count = Math.max(TARGET_LESSON_QUIZ_COUNT, bankLen);
  return {
    lessonQuizId: makeLessonQuizId(course.id, lesson.id),
    lessonQuizTitle: `Lesson Quiz: ${lesson.title}`,
    lessonQuizCount: count,
  };
}
