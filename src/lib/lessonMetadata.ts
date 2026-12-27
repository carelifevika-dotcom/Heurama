import type { Course, Lesson, ProgramTrack } from '../types';

export interface LessonEnrichment {
  topic: string;
  releaseStatus: 'new' | 'updated' | null;
  standardsTag: string;
  careerFocus: string;
}

const NEW_LESSON_IDS = new Set([
  // Healthcare
  'les-hc-6',
  'les-hc-8',
  'les-hc-10',
  'les-hc-12',
  'les-hc-15',
  'les-hc-17',
  'les-hca-10',
  'les-hca-18',
  // Business
  'les-biz-8',
  'les-biz-9',
  'les-biz-15',
  'les-biz-16',
  'les-bizm-9',
  'les-bizm-12',
  'les-bizm-17',
  'les-bizm-18',
  // Computer Science
  'les-csp-10',
  'les-csp-13',
  'les-csp-15',
  'les-csp-17',
  'les-csw-4',
  'les-csw-11',
  'les-csw-14',
  'les-csw-16',
]);

const UPDATED_LESSON_IDS = new Set([
  // Healthcare
  'les-hc-1',
  'les-hc-2',
  'les-hc-4',
  'les-hc-19',
  'les-hca-2',
  'les-hca-19',
  // Business
  'les-biz-1',
  'les-biz-7',
  'les-biz-19',
  'les-bizm-1',
  'les-bizm-10',
  'les-bizm-19',
  // Computer Science
  'les-csp-1',
  'les-csp-2',
  'les-csp-19',
  'les-csw-1',
  'les-csw-2',
  'les-csw-19',
]);

export function getLessonTopic(track: ProgramTrack, lesson: Lesson): string {
  const title = lesson.title.toLowerCase();

  if (track === 'healthcare') {
    if (title.includes('career') || title.includes('pathway') || title.includes('licensure') || title.includes('portfolio')) {
      return 'Healthcare Careers';
    }
    if (title.includes('triage') || title.includes('emergency') || title.includes('crisis') || title.includes('infection') || title.includes('osha')) {
      return 'Emergency & Safety';
    }
    if (title.includes('communication') || title.includes('sbar') || title.includes('ethics') || title.includes('privacy') || title.includes('behavioral')) {
      return 'Patient Communication';
    }
    if (title.includes('pharmacology') || title.includes('medication') || title.includes('laborator') || title.includes('vital') || title.includes('insurance')) {
      return 'Clinical Practice';
    }
    if (title.includes('terminology') || title.includes('prefix') || title.includes('suffix') || title.includes('abbreviation')) {
      return 'Medical Terminology';
    }
    if (
      title.includes('anatomy') ||
      title.includes('physiology') ||
      title.includes('cellular') ||
      title.includes('histology') ||
      title.includes('integumentary') ||
      title.includes('skeletal') ||
      title.includes('muscular') ||
      title.includes('nervous') ||
      title.includes('endocrine') ||
      title.includes('hematology') ||
      title.includes('digestive') ||
      title.includes('renal') ||
      title.includes('senses') ||
      title.includes('cardiovascular')
    ) {
      return 'Anatomy & Physiology';
    }
    if (title.includes('preventive') || title.includes('nutrition') || title.includes('epidemiology') || title.includes('global health')) {
      return 'Preventive Health';
    }
    return 'Healthcare Basics';
  }

  if (track === 'business') {
    if (title.includes('career') || title.includes('pitching') || title.includes('leadership') || title.includes('communication')) {
      return 'Career & Leadership';
    }
    if (title.includes('marketing') || title.includes('brand') || title.includes('gtm') || title.includes('customer') || title.includes('retention')) {
      return 'Marketing & Growth';
    }
    if (
      title.includes('financial') ||
      title.includes('margin') ||
      title.includes('budget') ||
      title.includes('balance sheet') ||
      title.includes('time value') ||
      title.includes('credit') ||
      title.includes('tax') ||
      title.includes('investing')
    ) {
      return 'Financial Literacy';
    }
    if (title.includes('legal') || title.includes('contract') || title.includes('ethics') || title.includes('internal control') || title.includes('privacy') || title.includes('fiduciary')) {
      return 'Governance & Ethics';
    }
    if (title.includes('operations') || title.includes('project') || title.includes('goal') || title.includes('culture') || title.includes('conflict')) {
      return 'Management & Ops';
    }
    return 'Entrepreneurship';
  }

  // Computer Science
  if (title.includes('career') || title.includes('interview') || title.includes('capstone') || title.includes('exam')) {
    return 'CS Careers & Capstone';
  }
  if (title.includes('security') || title.includes('hashing') || title.includes('xss') || title.includes('ethics')) {
    return 'Security & Ethics';
  }
  if (title.includes('html') || title.includes('css') || title.includes('accessibility') || title.includes('typography') || title.includes('seo')) {
    return 'HTML, CSS & UX';
  }
  if (title.includes('javascript') || title.includes('dom') || title.includes('react') || title.includes('typescript')) {
    return 'JavaScript & React';
  }
  if (title.includes('api') || title.includes('http') || title.includes('database') || title.includes('sql') || title.includes('server') || title.includes('deployment')) {
    return 'APIs & Backend';
  }
  if (title.includes('python') || title.includes('strings') || title.includes('dictionaries') || title.includes('loops') || title.includes('recursion') || title.includes('object-oriented')) {
    return 'Python Programming';
  }
  return 'CS Fundamentals';
}

export function getLessonEnrichment(course: Course, lesson: Lesson): LessonEnrichment {
  const topic = getLessonTopic(course.track, lesson);
  const releaseStatus: 'new' | 'updated' | null = NEW_LESSON_IDS.has(lesson.id)
    ? 'new'
    : UPDATED_LESSON_IDS.has(lesson.id)
      ? 'updated'
      : null;

  if (course.track === 'healthcare') {
    return {
      topic,
      releaseStatus,
      standardsTag: 'NCHSE Health Science · NGSS HS-LS1 · CTE Career-Ready',
      careerFocus:
        'Builds practical readiness for nursing, pre-med, EMT, pharmacy tech, and health science CTE pathways using clinical guidelines schools can adopt directly.',
    };
  }

  if (course.track === 'business') {
    return {
      topic,
      releaseStatus,
      standardsTag: 'NBEA Business Standards · Jump$tart · CTE Career-Ready',
      careerFocus:
        'Equips students with workplace-ready decision frameworks in budgeting, marketing analytics, contracts, and ethical leadership for DECA/FBLA and CTE classrooms.',
    };
  }

  return {
    topic,
    releaseStatus,
    standardsTag: 'CSTA K–12 (3A/3B) · ISTE · W3C WCAG 2.2 Career-Ready',
    careerFocus:
      'Develops portfolio-grade engineering, secure coding, and algorithmic thinking aligned with State Board of Education computer science graduation standards.',
  };
}
