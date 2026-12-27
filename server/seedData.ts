import crypto from 'node:crypto';
import { SUPPLEMENTAL_LESSONS_BY_COURSE } from './curriculumLessons.ts';
import { getLessonQuiz } from './lessonQuizzes.ts';
import type {
  AdminCredential,
  Announcement,
  Certificate,
  Course,
  DatabaseState,
  Enrollment,
  Quiz,
  QuizAttempt,
  QuizQuestionBreakdown,
  UserRecord,
} from './types.ts';

export const DEFAULT_ADMIN_CREDENTIAL: AdminCredential = {
  email: 'lifevikasupport@gmail.com',
  name: 'LifeVika Primary Administrator',
  salt: '87456f4bcadb746fe7f4743511723b5e',
  passwordHash:
    'aa63fd6abd3dc1a975bdd0372bd774aa0d2aca8575c381d43e7506fe74af7be44c491d692dc5416e41c1fd2b0d289472ffc82372720960931f2a439f800486c2',
  claimedAt: '2026-09-01T00:00:00.000Z',
};

const BASE_SEED_COURSES: Course[] = [
  {
    id: 'course-hc-fundamentals',
    slug: 'healthcare-fundamentals-clinical-systems',
    title: 'Healthcare Fundamentals & Clinical Systems',
    track: 'healthcare',
    level: 'Beginner',
    estimatedHours: 3,
    description:
      'Build a strong foundation in modern healthcare delivery, vital sign interpretation, infection control, patient communication, and clinical bioethics.',
    outcomes: [
      'Understand primary, secondary, tertiary, and preventive care workflows (NCHSE Standard 3 & 6)',
      'Interpret core adult vital sign baselines using AHA, NIH, and NGSS HS-LS1 clinical ranges',
      'Apply bioethical principles, informed consent, and HIPAA confidentiality standards (NCHSE Standard 5)',
    ],
    standardsAlignment: {
      frameworks: [
        'NCHSE National Health Science Standards',
        'NGSS High School Life Sciences (HS-LS1)',
        'CCSS Literacy in Science & Technical Subjects',
      ],
      gradeBand: 'Grades 9–12 & Career-Technical Education (CTE) Aligned',
      summary:
        'Aligned with U.S. State Board of Education Health Science CTE benchmarks, Next Generation Science Standards (HS-LS1 homeostasis & physiology), and Common Core technical reading expectations.',
    },
    imageUrl: '',
    quizId: 'quiz-hc-fundamentals',
    published: true,
    createdAt: '2026-09-01T10:00:00.000Z',
    lessons: [
      {
        id: 'les-hc-1',
        title: 'Foundations of Patient-Centered Care & Care Delivery Levels',
        durationMinutes: 50,
        summary:
          'How interdisciplinary clinical teams coordinate primary, secondary, tertiary, and preventive care around safety and communication.',
        contentSections: [
          {
            heading: 'What Patient-Centered Care Means in Practice',
            body: 'Modern healthcare systems organize delivery around patient safety, cultural humility, shared decision-making, and interdisciplinary coordination. As defined by the Institute of Medicine (now the National Academy of Medicine), patient-centered care means providing care that is respectful of and responsive to individual patient preferences, needs, and values, ensuring that patient values guide all clinical decisions. Physicians, registered nurses, pharmacists, physical therapists, medical assistants, and social workers coordinate through structured Electronic Health Records (EHR) and standardized clinical handoffs such as SBAR (Situation, Background, Assessment, Recommendation).',
            keyTakeaway:
              'Structured handoff tools like SBAR reduce miscommunication errors across interdisciplinary clinical teams.',
            source: 'National Academy of Medicine (Crossing the Quality Chasm) & Agency for Healthcare Research and Quality (AHRQ)',
          },
          {
            heading: 'The Four Levels of Healthcare Delivery',
            body: 'Healthcare operates along a structured continuum. Primary care serves as the first point of contact (family medicine, pediatrics, preventive screenings, immunizations). Secondary care involves specialized outpatient or community hospital consultation (cardiology, orthopedics) typically accessed by referral. Tertiary care delivers highly specialized inpatient interventions such as trauma surgery, oncology centers, or organ transplantation. Preventive public health spans all three levels by addressing clean water, vaccination, nutrition, and early screening before acute disease develops.',
            keyTakeaway:
              'Primary care resolves most routine health needs while coordinating timely referrals to secondary and tertiary specialists.',
            source: 'World Health Organization (WHO) — Primary Health Care Framework',
          },
          {
            heading: 'Standard Precautions & Infection Prevention',
            body: 'Hand hygiene (alcohol-based hand rub or soap and water) remains the single most effective measure to prevent healthcare-associated infections (HAIs). CDC Standard Precautions treat all blood and certain body fluids as potentially infectious, pairing hand hygiene with appropriate personal protective equipment (gloves, masks, eye protection) and safe sharps disposal.',
            source: 'Centers for Disease Control and Prevention (CDC) — Guideline for Isolation Precautions',
          },
        ],
      },
      {
        id: 'les-hc-2',
        title: 'Vital Signs & Physiological Baselines',
        durationMinutes: 55,
        summary:
          'Measuring and interpreting adult resting heart rate, blood pressure stages, respiratory rate, body temperature, and SpO2.',
        contentSections: [
          {
            heading: 'The Five Core Vital Signs & Normal Adult Ranges',
            body: 'Clinicians monitor physiological stability through five core vital signs: (1) Resting heart rate: 60–100 beats per minute (bpm) in healthy adults, though endurance athletes may rest below 60 bpm; (2) Blood pressure: under 120 mmHg systolic AND under 80 mmHg diastolic per American Heart Association (AHA) normal guidelines; (3) Respiratory rate: 12–20 breaths per minute at rest; (4) Core body temperature: approximately 36.5–37.5 °C (97.7–99.5 °F), with fever typically recognized at or above 38.0 °C (100.4 °F); and (5) Oxygen saturation (SpO2): 95–100% via pulse oximetry in healthy adults without chronic lung disease.',
            keyTakeaway:
              'Normal adult blood pressure is strictly defined by the AHA as <120 systolic AND <80 mmHg diastolic.',
            source: 'American Heart Association (AHA) Blood Pressure Guidelines & NIH MedlinePlus Vital Signs',
          },
          {
            heading: 'Understanding Blood Pressure Mechanics & Categories',
            body: 'Systolic pressure (top number) measures arterial wall force when the left ventricle contracts; diastolic pressure (bottom number) reflects residual arterial pressure while the ventricles relax and refill. Under current AHA/ACC guidelines: Elevated is 120–129 systolic and <80 diastolic; Stage 1 Hypertension is 130–139 systolic OR 80–89 diastolic; Stage 2 Hypertension is ≥140 systolic OR ≥90 diastolic; and readings above 180/120 mmHg require immediate evaluation for hypertensive crisis.',
            source: 'AHA/ACC High Blood Pressure Clinical Practice Guidelines',
          },
          {
            heading: 'Recognizing Clinical Deviations & Trends',
            body: 'Tachycardia (>100 bpm at rest), bradycardia (<60 bpm), tachypnea (>20 breaths/min), fever (≥38.0 °C), and hypoxemia (SpO2 <90–94%) provide early warning clues. For instance, rising heart rate paired with falling blood pressure can indicate hypovolemia, dehydration, or early sepsis. Clinicians evaluate vital sign trends longitudinally alongside patient history rather than relying on an isolated value.',
            keyTakeaway:
              'Serial trend monitoring reveals physiological deterioration earlier than a single snapshot reading.',
            source: 'NIH National Library of Medicine / MedlinePlus',
          },
        ],
      },
      {
        id: 'les-hc-3',
        title: 'Medical Ethics, Informed Consent & Patient Privacy',
        durationMinutes: 45,
        summary:
          'Applying Beauchamp and Childress bioethical principles, informed consent standards, and HIPAA privacy rules.',
        contentSections: [
          {
            heading: 'The Four Pillars of Biomedical Ethics',
            body: 'Beauchamp and Childress formalized four foundational bioethical principles used worldwide in clinical ethics committees: (1) Autonomy — respecting the capable patient’s right to make informed decisions about their own body and care; (2) Beneficence — actively promoting the patient’s welfare and medical benefit; (3) Non-maleficence — "first, do no harm," avoiding disproportionate risk or negligence; and (4) Justice — fair, equitable distribution of healthcare resources and treatment.',
            keyTakeaway:
              'Autonomy protects a decisionally capable adult’s right to accept or refuse recommended treatment after full disclosure.',
            source: 'Beauchamp & Childress, Principles of Biomedical Ethics',
          },
          {
            heading: 'Informed Consent Elements',
            body: 'Valid informed consent is an ongoing conversation—not merely a signature on paper. It requires disclosing the diagnosis, nature of the proposed procedure, material risks, expected benefits, and reasonable alternatives (including no treatment) in clear language, while confirming the patient has decision-making capacity and chooses voluntarily without coercion.',
            source: 'American Medical Association (AMA) Code of Medical Ethics',
          },
          {
            heading: 'HIPAA & Confidentiality Stewardship',
            body: 'In the United States, the Health Insurance Portability and Accountability Act (HIPAA) Privacy Rule protects individually identifiable Protected Health Information (PHI) across electronic, paper, and spoken formats. Care teams, trainees, and students must limit access to the minimum necessary information, never discuss patients in public hallways or on social media, and verify identity before sharing health records.',
            keyTakeaway:
              'PHI protection applies equally to digital EHR records, printed charts, and casual conversations.',
            source: 'U.S. Department of Health and Human Services (HHS) — HIPAA Privacy Rule',
          },
        ],
      },
    ],
  },
  {
    id: 'course-hc-anatomy',
    slug: 'anatomy-physiology-medical-terminology',
    title: 'Anatomy, Physiology & Medical Terminology',
    track: 'healthcare',
    level: 'Intermediate',
    estimatedHours: 3,
    description:
      'Master anatomical planes, directional vocabulary, cardiovascular and respiratory mechanics, Greek/Latin medical word roots, and allied health career paths.',
    outcomes: [
      'Identify anatomical planes and directional terms from standard anatomical position (NCHSE Standard 1)',
      'Trace deoxygenated and oxygenated blood flow across heart chambers, valves, and alveoli (NGSS HS-LS1-2)',
      'Decode clinical terms reliably using Greek/Latin prefixes, combining roots, and suffixes (CCSS RST.11-12.4)',
    ],
    standardsAlignment: {
      frameworks: [
        'NCHSE Human Structure & Function',
        'NGSS HS-LS1-2 / HS-LS1-3',
        'CCSS Scientific Vocabulary & Technical Reading',
      ],
      gradeBand: 'Grades 10–12 & Pre-Health CTE Aligned',
      summary:
        'Aligned with State Board of Education Anatomy & Physiology standards, Next Generation Science Standards systems modeling, and National Health Science clinical vocabulary.',
    },
    imageUrl: '',
    quizId: 'quiz-hc-anatomy',
    published: true,
    createdAt: '2026-09-05T10:00:00.000Z',
    lessons: [
      {
        id: 'les-hc-4',
        title: 'Anatomical Planes, Cavities & Directional Language',
        durationMinutes: 45,
        summary:
          'Standardizing anatomical spatial orientation using sagittal, frontal (coronal), and transverse planes plus major body cavities.',
        contentSections: [
          {
            heading: 'Standard Anatomical Position & Directional Pairs',
            body: 'Every anatomical location is referenced from standard anatomical position: standing upright, facing the observer, arms at the sides, palms turned forward (anteriorly), and feet flat. Key directional pairs include: Superior (cranial, toward the head) vs. Inferior (caudal, toward the feet); Anterior (ventral, front) vs. Posterior (dorsal, back); Medial (closer to the midline) vs. Lateral (farther from the midline); Proximal (closer to limb attachment) vs. Distal (farther from limb attachment); and Superficial vs. Deep.',
            keyTakeaway:
              'Proximal and distal describe positions along limbs relative to the trunk attachment point.',
            source: 'OpenStax Anatomy and Physiology 2e (Rice University)',
          },
          {
            heading: 'The Three Major Anatomical Planes',
            body: 'Diagnostic imaging such as CT and MRI relies on three orthogonal section planes: (1) Sagittal plane divides the body into left and right portions (midsagittal splits into equal halves); (2) Frontal (coronal) plane divides the body into anterior (front) and posterior (back) parts; and (3) Transverse (horizontal/axial) plane divides the body into superior (upper) and inferior (lower) segments.',
            source: 'OpenStax Anatomy and Physiology 2e — Anatomical Terminology',
          },
          {
            heading: 'Dorsal & Ventral Body Cavities',
            body: 'Internal organs sit inside protective fluid-lined cavities. The dorsal cavity houses the cranial cavity (brain) and vertebral canal (spinal cord). The ventral cavity includes the thoracic cavity (heart inside the pericardial sac and lungs inside pleural sacs, separated from below by the diaphragm) and the abdominopelvic cavity (digestive, urinary, and reproductive organs).',
            source: 'NIH SEER Training Modules — Anatomical Terminology',
          },
        ],
      },
      {
        id: 'les-hc-5',
        title: 'Cardiovascular & Respiratory Physiology',
        durationMinutes: 60,
        summary:
          'Tracing dual-circuit blood flow, heart valves, electrical conduction, and alveolar capillary gas exchange.',
        contentSections: [
          {
            heading: 'Dual-Circuit Circulation & Heart Chambers',
            body: 'The human heart functions as two synchronized pumps. Oxygen-poor venous blood enters the right atrium via the superior and inferior vena cavae, passes the tricuspid valve into the right ventricle, and exits through the pulmonary valve and pulmonary arteries to the lungs. Freshly oxygenated blood returns via pulmonary veins to the left atrium, crosses the mitral (bicuspid) valve into the thick-walled left ventricle, and exits through the aortic valve into the aorta to nourish systemic tissues.',
            keyTakeaway:
              'Arteries always carry blood away from the heart; veins always return blood toward the heart—even in the pulmonary circuit where pulmonary arteries carry deoxygenated blood.',
            source: 'NIH National Heart, Lung, and Blood Institute (NHLBI) — How the Heart Works',
          },
          {
            heading: 'Cardiac Conduction System',
            body: 'Heart muscle contracts in coordinated rhythm driven by intrinsic electrical impulses. The sinoatrial (SA) node in the upper right atrium acts as the natural pacemaker (firing 60–100 times/min), spreading excitation across both atria to the atrioventricular (AV) node, which pauses briefly so ventricles finish filling before conducting down the Bundle of His, bundle branches, and Purkinje fibers.',
            source: 'NHLBI & OpenStax Anatomy and Physiology 2e',
          },
          {
            heading: 'Alveolar Gas Exchange & Hemoglobin',
            body: 'During inhalation, diaphragm contraction expands thoracic volume, lowering intrathoracic pressure so air flows down the trachea, bronchi, and bronchioles into millions of thin-walled alveoli. Oxygen diffuses across the single-cell alveolar-capillary membrane down its partial-pressure gradient and binds reversibly to iron-containing hemoglobin inside red blood cells, while carbon dioxide diffuses out into alveolar air to be exhaled.',
            source: 'NIH MedlinePlus & OpenStax Anatomy and Physiology 2e',
          },
        ],
      },
      {
        id: 'les-hc-6',
        title: 'Decoding Medical Terminology & Pre-Health Career Pathways',
        durationMinutes: 50,
        summary:
          'Analyzing Greek and Latin word parts (prefixes, combining forms, suffixes) alongside real training tracks across health professions.',
        contentSections: [
          {
            heading: 'Systematic Medical Word-Building',
            body: 'Most clinical vocabulary combines up to three parts: a prefix modifying condition/rate/position (brady- slow, tachy- fast, hyper- excessive, hypo- deficient, peri- surrounding), a root/combining form naming a structure (cardi/o heart, hepat/o liver, nephr/o kidney, neur/o nerve, pneumon/o lung, gastr/o stomach), and a suffix specifying pathology or procedure (-itis inflammation, -ectomy surgical excision, -otomy incision, -megaly enlargement, -pathy disease, -scopy visual examination).',
            keyTakeaway:
              'Read medical compound words starting from the suffix backward: "pericarditis" = inflammation (-itis) around (peri-) the heart (cardi).',
            source: 'NIH U.S. National Library of Medicine — Medical Terminology Basics',
          },
          {
            heading: 'Exploring Clinical & Allied Health Careers',
            body: 'Healthcare encompasses diverse educational timelines: Registered Nurses (BSN/ADN + NCLEX-RN), Physicians (bachelor’s + MCAT + MD/DO + residency), Physician Assistants (master’s PA program + PANCE), Pharmacists (PharmD), Physical Therapists (DPT), Medical Laboratory Scientists, Epidemiologists (MPH), and Health Informatics Specialists. Understanding terminology early accelerates entry across every clinical and public-health track.',
            source: 'U.S. Bureau of Labor Statistics (BLS) — Healthcare Occupations Handbook',
          },
        ],
      },
    ],
  },
  {
    id: 'course-biz-entrepreneurship',
    slug: 'entrepreneurship-marketing-venture-design',
    title: 'Entrepreneurship, Marketing & Venture Design',
    track: 'business',
    level: 'Beginner',
    estimatedHours: 3,
    description:
      'Learn how student and emerging founders validate real customer problems, size markets accurately, design positioning, and measure ethical growth.',
    outcomes: [
      'Conduct unbiased customer discovery interviews focused on past behavior (NBEA Entrepreneurship Standard)',
      'Calculate and distinguish TAM, SAM, and SOM market sizing models (CCSS Quantitative Modeling)',
      'Design FTC-compliant positioning statements and activation/retention funnels (NBEA Marketing)',
    ],
    standardsAlignment: {
      frameworks: [
        'NBEA National Standards for Business Education',
        'CCSS High School Mathematical Modeling (HSN-Q)',
        'U.S. Career Clusters — Marketing & Entrepreneurship',
      ],
      gradeBand: 'Grades 9–12, DECA / FBLA & CTE Aligned',
      summary:
        'Aligned with Board of Education Business & Marketing frameworks, NBEA Entrepreneurship benchmarks, and Common Core quantitative modeling for market analysis.',
    },
    imageUrl: '',
    quizId: 'quiz-biz-entrepreneurship',
    published: true,
    createdAt: '2026-09-10T10:00:00.000Z',
    lessons: [
      {
        id: 'les-biz-1',
        title: 'Problem Validation & Structured Customer Discovery',
        durationMinutes: 50,
        summary:
          'Separating verifiable customer pain points and switching behavior from biased hypothetical feedback before building.',
        contentSections: [
          {
            heading: 'Why Early Ventures Fail & Customer Discovery Discipline',
            body: 'Research compiled by CB Insights shows that "no market need" is consistently one of the leading reasons startups fail. Structured Customer Discovery—pioneered in Steve Blank’s Lean LaunchPad methodology and taught across NSF I-Corps programs—treats a venture’s initial concept as testable hypotheses rather than proven facts. Founders interview potential users about concrete past events ("Tell me about the last time you struggled with X; what did you try, and what did that cost you in time or money?") instead of pitching an idea and asking polite hypothetical questions.',
            keyTakeaway:
              'Evidence of past behavior and existing workarounds validates demand far better than "Would you buy this?"',
            source: 'NSF I-Corps / Steve Blank Customer Development Framework & CB Insights Venture Analysis',
          },
          {
            heading: 'Value Proposition Canvas & MVP Testing',
            body: 'A Minimum Viable Product (MVP) is the smallest experiment that tests whether users actually adopt a solution to solve their priority job-to-be-done. Whether using a concierge manual workflow, interactive prototype, or focused single-feature launch, disciplined teams measure real behavioral commitment (sign-ups, repeat usage, pilot agreements) before investing heavily.',
            source: 'Harvard Business Review / Lean Startup Methodology (Eric Ries)',
          },
        ],
      },
      {
        id: 'les-biz-2',
        title: 'Market Sizing, Segmentation & Brand Positioning',
        durationMinutes: 50,
        summary:
          'Building credible bottom-up TAM/SAM/SOM estimates and crafting sharp audience-benefit positioning statements.',
        contentSections: [
          {
            heading: 'TAM, SAM & SOM Explained',
            body: 'Credible founders segment market opportunity into three tiers: Total Addressable Market (TAM — total universal demand if 100% of every relevant buyer existed at once), Serviceable Available Market (SAM — the subset matched to your geography, language, channel, and product scope), and Serviceable Obtainable Market (SOM — the realistic near-term slice your organization can capture given team capacity and competition). Bottom-up sizing (number of target customers × realistic annual price) is far stronger than vague top-down percentages.',
            keyTakeaway:
              'Bottom-up SOM calculations grounded in real buyer counts build far more credibility than quoting a massive 1% global market headline.',
            source: 'U.S. Small Business Administration (SBA) — Market Research and Competitive Analysis',
          },
          {
            heading: 'The Core Positioning Formula',
            body: 'Effective positioning defines four pillars: (1) Specific target segment, (2) Market category, (3) Measurable differentiated benefit, and (4) Verifiable proof or mechanism. Under U.S. Federal Trade Commission (FTC) truth-in-advertising standards, all promotional claims must be truthful, non-deceptive, and backed by evidence.',
            source: 'Federal Trade Commission (FTC) Advertising Standards & April Dunford Positioning Framework',
          },
        ],
      },
      {
        id: 'les-biz-3',
        title: 'Go-To-Market Funnels, CAC, LTV & Retention',
        durationMinutes: 45,
        summary:
          'Measuring Pirate Metrics (AARRR), Customer Acquisition Cost, Lifetime Value, and sustainable retention loops.',
        contentSections: [
          {
            heading: 'Acquisition, Activation & Retention Mechanics',
            body: 'Growth teams model user journeys through five stages (AARRR): Acquisition (how people discover you), Activation (reaching the first genuine aha-moment of value), Retention (returning consistently over weeks/months), Referral (organic word-of-mouth sharing), and Revenue. Scaling paid acquisition into a leaky funnel with poor retention wastes capital rapidly.',
            keyTakeaway:
              'Fix activation and retention before ramping up acquisition spend.',
            source: 'Dave McClure AARRR Framework & Reforge Growth Loops',
          },
          {
            heading: 'Unit Economics Basics: CAC vs. LTV',
            body: 'Customer Acquisition Cost (CAC) divides total sales and marketing expenses over a period by the number of new paying customers acquired in that period. Customer Lifetime Value (LTV) estimates gross profit earned across a customer’s average tenure (Gross Margin per Period ÷ Churn Rate). Healthy ventures verify that LTV meaningfully exceeds CAC and recovers CAC within a manageable payback window.',
            source: 'Corporate Finance Institute (CFI) — SaaS & Venture Unit Economics',
          },
        ],
      },
    ],
  },
  {
    id: 'course-biz-finance',
    slug: 'financial-literacy-management-leadership',
    title: 'Financial Literacy, Management & Leadership',
    track: 'business',
    level: 'Intermediate',
    estimatedHours: 3,
    description:
      'Master income statements, gross margin, cash flow management, compound interest, operational workflows, and ethical leadership.',
    outcomes: [
      'Calculate gross margin, break-even volume, and compound interest accurately (Jump$tart & CCSS Algebra)',
      'Distinguish accrual accounting profit from operating cash flow (NBEA Accounting Standards)',
      'Apply clear delegation, SMART milestones, and accountable leadership practices (NBEA Management)',
    ],
    standardsAlignment: {
      frameworks: [
        'Jump$tart National K–12 Personal Finance Standards',
        'NBEA Accounting & Management Standards',
        'CCSS Quantitative Reasoning & Literacy',
      ],
      gradeBand: 'Grades 9–12 & State Financial Literacy Mandate Aligned',
      summary:
        'Meets U.S. State Board of Education High School Financial Literacy graduation principles alongside NBEA Accounting, Cash Flow, and Organizational Management standards.',
    },
    imageUrl: '',
    quizId: 'quiz-biz-finance',
    published: true,
    createdAt: '2026-09-14T10:00:00.000Z',
    lessons: [
      {
        id: 'les-biz-4',
        title: 'Financial Statements, Cash Flow & Compounding',
        durationMinutes: 55,
        summary:
          'Reading income statements vs. cash flow statements, unit break-even math, and compound growth.',
        contentSections: [
          {
            heading: 'Income Statement vs. Cash Flow Statement',
            body: 'Under Generally Accepted Accounting Principles (GAAP), the Income Statement records earned revenue and matched expenses over a period—even before cash changes hands. Consequently, a business showing accounting profit can still run out of cash if customers take 60 days to pay invoices while rent and payroll are due immediately. The Cash Flow Statement tracks real cash inflows and outflows across Operating, Investing, and Financing activities.',
            keyTakeaway:
              'Cash flow timing determines short-term survival; profit determines long-term viability.',
            source: 'Financial Accounting Standards Board (FASB) / U.S. SEC Financial Statement Guide',
          },
          {
            heading: 'Margins, Fixed vs. Variable Costs & Break-Even',
            body: 'Variable costs (raw materials, shipping, payment processing fees) scale directly with every unit sold, whereas fixed costs (salaried staff, software subscriptions, rent) remain constant across a given capacity range. Gross Margin = (Revenue − Cost of Goods Sold) ÷ Revenue. Break-Even Unit Volume = Fixed Costs ÷ (Unit Price − Variable Cost per Unit).',
            keyTakeaway:
              'Every additional unit sold contributes its contribution margin (Price − Variable Cost) toward covering fixed overhead.',
            source: 'U.S. Small Business Administration (SBA) — Financial Projections & Break-Even Analysis',
          },
          {
            heading: 'Compound Interest & Personal Financial Literacy',
            body: 'Compound interest earns returns on both initial principal and previously accumulated interest: A = P(1 + r/n)^(nt). Starting emergency savings and diversified investing early dramatically magnifies long-term wealth compared to simple interest, while high-APR revolving credit card debt compounds negatively against borrowers.',
            source: 'Investor.gov (U.S. Securities and Exchange Commission)',
          },
        ],
      },
      {
        id: 'les-biz-5',
        title: 'Business Management, Operations & Risk Control',
        durationMinutes: 50,
        summary:
          'Designing SOPs, OKRs, and clear project ownership to keep organizations reliable at scale.',
        contentSections: [
          {
            heading: 'Standard Operating Procedures & Accountability',
            body: 'Operational excellence relies on clear Standard Operating Procedures (SOPs) and single-owner accountability (DRI — Directly Responsible Individual). When recurring tasks are documented transparently, onboarding speeds up, quality stays consistent, and leaders avoid becoming bottlenecks for every routine decision.',
            keyTakeaway:
              'Every critical milestone needs one clearly identified owner and a measurable completion definition.',
            source: 'Harvard Business Review — Operational Management Principles',
          },
          {
            heading: 'Risk Management & Ethical Compliance',
            body: 'Sound management proactively checks financial controls (segregation of duties, audit trails), legal compliance, data privacy, and contingency planning before disruptions strike.',
            source: 'COSO Internal Control Integrated Framework',
          },
        ],
      },
      {
        id: 'les-biz-6',
        title: 'Principled Leadership & Professional Communication',
        durationMinutes: 45,
        summary:
          'Practicing servant leadership, structured SBI feedback, psychological safety, and conflict resolution.',
        contentSections: [
          {
            heading: 'Servant Leadership & Psychological Safety',
            body: 'Studies including Google’s Project Aristotle identified psychological safety—the shared belief that teammates can raise questions, surface mistakes, and propose ideas without humiliation—as a top driver of high-performing teams. Effective leaders remove blockers, listen actively, model integrity under pressure, and hold consistent standards for themselves first.',
            keyTakeaway:
              'Credible leadership combines high clarity of standards with supportive coaching.',
            source: 'Harvard Business School / Amy Edmondson (Psychological Safety Research)',
          },
          {
            heading: 'Delivering Actionable Feedback (SBI Model)',
            body: 'The Situation-Behavior-Impact (SBI) model keeps feedback fair and objective: describe the concrete Situation, the observable Behavior (not assumed motives), and its measurable Impact on the project or team, then invite collaborative next steps.',
            source: 'Center for Creative Leadership (CCL) — SBI Feedback Model',
          },
        ],
      },
    ],
  },
  {
    id: 'course-cs-python',
    slug: 'computer-science-fundamentals-python-lab',
    title: 'Computer Science Fundamentals & Python Lab',
    track: 'computer-science',
    level: 'Beginner',
    estimatedHours: 3,
    description:
      'Master computational thinking, algorithms, Big-O intuition, Python functions, core data structures, and computing careers with interactive coding exercises.',
    outcomes: [
      'Apply problem decomposition, abstraction, and edge-case testing to algorithms (CSTA 3A-AP)',
      'Write clean Python functions using conditionals, loops, lists, and dictionaries (CSTA 3B-AP)',
      'Compare O(1), O(log n), O(n), and O(n²) complexity across fundamental data structures (CSTA Algorithms)',
    ],
    standardsAlignment: {
      frameworks: [
        'CSTA K–12 Computer Science Standards (Level 3A/3B)',
        'AP Computer Science Principles Alignment',
        'CCSS Mathematical Practice (MP1–MP4)',
      ],
      gradeBand: 'Grades 9–12 & Board-Approved CS CTE Aligned',
      summary:
        'Mapped to CSTA Level 3A/3B Computer Science Standards and State Board of Education Computing & Data Science curricula, emphasizing problem decomposition and algorithmic verification.',
    },
    imageUrl: '',
    quizId: 'quiz-cs-python',
    published: true,
    createdAt: '2026-09-18T10:00:00.000Z',
    lessons: [
      {
        id: 'les-cs-1',
        title: 'Computational Thinking, Binary Representation & Algorithms',
        durationMinutes: 50,
        summary:
          'Decomposition, pattern recognition, abstraction, binary logic, and step-by-step algorithm verification.',
        contentSections: [
          {
            heading: 'The Four Pillars of Computational Thinking',
            body: 'Software engineering begins long before typing syntax. Computational thinking breaks problems down using four practices: (1) Decomposition — dividing large challenges into small, testable units; (2) Pattern Recognition — identifying shared logic that can be reused; (3) Abstraction — hiding unnecessary implementation detail behind clean interfaces; and (4) Algorithmic Design — specifying deterministic steps plus boundary edge cases (such as empty lists, zero values, or invalid inputs).',
            keyTakeaway:
              'Always test boundary cases—empty inputs, single items, and zeros—before assuming an algorithm works.',
            source: 'Jeannette Wing / Carnegie Mellon & ACM K-12 Computer Science Framework',
          },
          {
            heading: 'How Data Is Encoded & Executed',
            body: 'At the hardware level, modern processors store numbers, text (via UTF-8/Unicode), and machine instructions using binary digits (bits: 0 and 1, grouped into 8-bit bytes). High-level languages like Python abstract low-level memory addresses so developers can focus cleanly on logic and correctness.',
            source: 'CS50 / IEEE Computer Society Curriculum Guidelines',
          },
        ],
      },
      {
        id: 'les-cs-2',
        title: 'Python Programming: Variables, Control Flow & Functions',
        durationMinutes: 60,
        summary:
          'Building modular Python functions with PEP 8 style, conditionals, loops, and defensive input guards.',
        contentSections: [
          {
            heading: 'Functions, Scoping & Defensive Guards in Python',
            body: 'In Python 3, `def` defines a named function with explicit parameters and a `return` statement. Conditional chains (`if / elif / else`) evaluate boolean expressions strictly from top to bottom. Iterating with `for item in collection:` avoids off-by-one indexing bugs, while early-return guards (`if not scores: return "Review"`) prevent `ZeroDivisionError` when computing `sum(scores) / len(scores)`.',
            keyTakeaway:
              'Guard against empty sequences before dividing by `len(...)` to avoid ZeroDivisionError crashes.',
            source: 'Python Software Foundation — Official Python 3 Documentation & PEP 8',
          },
        ],
        codingExercise: {
          id: 'code-py-1',
          title: 'Grade Average & Pass Checker (Python)',
          language: 'python',
          prompt:
            'Write a Python function named `evaluate_score` that takes a list `scores`, guards against an empty list, computes the average, and returns `"Pass"` if the average is 70 or higher, otherwise `"Review"`.',
          steps: [
            'Keep the exact function signature `def evaluate_score(scores):`.',
            'Guard empty input immediately at the top with `if not scores: return "Review"` to avoid `ZeroDivisionError`.',
            'Compute `average = sum(scores) / len(scores)`.',
            'Return `"Pass"` if `average >= 70`, otherwise return `"Review"`.',
            'Click "Run Code" to verify the simulation, then click "Submit Lab for Admin Grading".',
          ],
          exampleInputOutput: 'evaluate_score([85, 90, 78]) -> "Pass" | evaluate_score([]) -> "Review"',
          starterCode: `def evaluate_score(scores):
    # Step 1: Guard empty list (if not scores: return "Review")
    # Step 2: Compute average = sum(scores) / len(scores)
    # Step 3: Return "Pass" if average >= 70, else "Review"
    return "Review"`,
          validationKeywords: ['def evaluate_score', 'if', '>= 70', 'return'],
          sampleSolution: `def evaluate_score(scores):
    if not scores:
        return "Review"
    average = sum(scores) / len(scores)
    if average >= 70:
        return "Pass"
    return "Review"`,
          hint: 'Guard `if not scores:` first, then check `if average >= 70:` to return `"Pass"`.',
        },
      },
      {
        id: 'les-cs-3',
        title: 'Data Structures, Complexity & Technology Careers',
        durationMinutes: 50,
        summary:
          'Comparing arrays/lists, hash tables (dicts), binary search, Big-O scaling, and computing career tracks.',
        contentSections: [
          {
            heading: 'Choosing Data Structures & Big-O Intuition',
            body: 'Different structures optimize different operations. Python lists (dynamic arrays) allow O(1) index access (`items[i]`) and amortized O(1) `.append()`, whereas scanning unsorted items takes O(n) linear time. Sorted arrays support Binary Search in O(log n) steps—halving the search space each comparison. Dictionaries (`dict`, backed by hash tables) map keys to values in O(1) average time, while nested loops over all pairs (`for x in a: for y in a:`) exhibit O(n²) quadratic scaling.',
            keyTakeaway:
              'Hash maps (`dict` / `Set`) provide O(1) average lookup, whereas Binary Search requires sorted data for O(log n) lookup.',
            source: 'Python Software Foundation — TimeComplexity Wiki & MIT OpenCourseWare 6.006',
          },
          {
            heading: 'Technology & Software Engineering Careers',
            body: 'Foundational CS opens pathways across Backend & Distributed Systems Engineering, Frontend & Accessibility Engineering, Cybersecurity (Application Security & Cryptography), Data Engineering, Embedded Medical Systems, and Site Reliability Engineering.',
            source: 'U.S. Bureau of Labor Statistics (BLS) — Computer and Information Technology Occupations',
          },
        ],
      },
    ],
  },
  {
    id: 'course-cs-web',
    slug: 'web-development-html-css-javascript',
    title: 'Web Development: HTML, CSS & JavaScript',
    track: 'computer-science',
    level: 'Intermediate',
    estimatedHours: 3,
    description:
      'Build accessible, responsive, secure web applications using semantic HTML5, modern CSS layout, DOM events, JavaScript array methods, and security hygiene.',
    outcomes: [
      'Author WCAG-compliant, semantic HTML5 landmarks and keyboard-accessible controls (CSTA 3A-IC)',
      'Create responsive layouts using CSS Flexbox, Grid, and relative typography (ISTE Digital Design)',
      'Write clean JavaScript functions, event handlers, and XSS-safe DOM updates (CSTA Cybersecurity & Web)',
    ],
    standardsAlignment: {
      frameworks: [
        'CSTA K–12 CS Standards (Networks, Security & Design)',
        'ISTE Computational Thinker & W3C WCAG 2.2',
        'CCSS Technical Documentation Literacy',
      ],
      gradeBand: 'Grades 9–12 & Web Engineering CTE Aligned',
      summary:
        'Aligned with Board of Education Software & Web Engineering standards, CSTA cybersecurity/accessibility competencies, and W3C WCAG 2.2 engineering guidelines.',
    },
    imageUrl: '',
    quizId: 'quiz-cs-web',
    published: true,
    createdAt: '2026-09-22T10:00:00.000Z',
    lessons: [
      {
        id: 'les-cs-4',
        title: 'Semantic HTML5, Accessibility (WCAG) & CSS Layout',
        durationMinutes: 55,
        summary:
          'Using landmark elements (`header`, `main`, `article`, `button`), ARIA contrast rules, Flexbox, and CSS Grid.',
        contentSections: [
          {
            heading: 'Semantic Landmarks & Keyboard Accessibility',
            body: 'Semantic HTML communicates document structure directly to browsers and assistive screen readers. Landmarks such as `<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, and `<footer>` let keyboard and screen-reader users jump directly between page zones. Interactive controls must use native `<button>` (for in-page actions) or `<a href="...">` (for navigation) rather than clickable `<div>` tags, which lack focusability and Enter/Space activation by default. W3C WCAG 2.2 Level AA recommends a minimum 4.5:1 color contrast ratio for normal body text.',
            keyTakeaway:
              'Native `<button>` elements provide built-in keyboard focus, role semantics, and Space/Enter activation.',
            source: 'MDN Web Docs (HTML Semantics) & W3C Web Content Accessibility Guidelines (WCAG 2.2)',
          },
          {
            heading: 'CSS Box Model, Flexbox & Grid',
            body: 'Every HTML box contains content, padding, border, and margin (`box-sizing: border-box` ensures width includes padding and border). CSS Flexbox arranges items along a single axis (`display: flex`), while CSS Grid coordinates two-dimensional rows and columns (`display: grid; grid-template-columns`), adapting cleanly across phone, tablet, and desktop breakpoints.',
            source: 'MDN Web Docs — CSS Layout Cookbook',
          },
        ],
        codingExercise: {
          id: 'code-html-1',
          title: 'Build an Accessible Program Card (HTML & CSS)',
          language: 'html',
          prompt:
            'Create an accessible `<article>` card containing an `<h2>` heading, a short `<p>` description, and an interactive `<button>` labeled "Start Lesson".',
          steps: [
            'Use the semantic `<article>` landmark as the outer card container.',
            'Keep the `<h2>` heading and `<p>` summary cleanly structured inside `<article>`.',
            'Add a native `<button type="button">Start Lesson</button>` (not a `<div>`) with clear high-contrast text.',
            'Click "Run Code" to inspect the sandboxed live preview, then submit for Admin grading.',
          ],
          exampleInputOutput: '<article><h2>Web Foundations</h2><p>...</p><button>Start Lesson</button></article>',
          starterCode: `<article style="padding: 20px; border: 1px solid #cbd5e1; border-radius: 10px; font-family: sans-serif;">
  <h2>Web Foundations</h2>
  <p>Learn semantic markup and responsive layout.</p>
  <!-- Step 3: Add a high-contrast <button>Start Lesson</button> below -->
</article>`,
          validationKeywords: ['<article', '<h2', '<p', '<button'],
          sampleSolution: `<article style="padding: 20px; border: 1px solid #cbd5e1; border-radius: 10px; font-family: sans-serif; background: #ffffff; color: #0b1f3a;">
  <h2 style="margin: 0 0 8px;">Web Foundations</h2>
  <p style="margin: 0 0 14px; color: #475569;">Learn semantic markup and responsive layout.</p>
  <button style="background: #0b1f3a; color: #ffffff; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer;">Start Lesson</button>
</article>`,
          hint: 'Include `<button>Start Lesson</button>` inside the `<article>` element.',
        },
      },
      {
        id: 'les-cs-5',
        title: 'JavaScript Interactivity, Async Fetch & Web Security',
        durationMinutes: 60,
        summary:
          'Immutable array transforms (`.map`, `.filter`, `.reduce`), DOM event handling, HTTP/JSON `fetch`, and XSS prevention.',
        contentSections: [
          {
            heading: 'Declarative Array Transforms & Pure Functions',
            body: 'Modern ECMAScript (ES6+) favors pure functions and non-mutating array transforms: `.filter()` returns elements passing a test, `.map()` transforms each item 1-to-1 into a new array, and `.reduce()` folds elements into a single summary value. Strict equality (`===`) avoids unexpected type coercion bugs compared to loose `==`.',
            keyTakeaway:
              'Use `.filter()`, `.map()`, and strict `===` comparisons to keep application state predictable.',
            source: 'MDN Web Docs & ECMA-262 ECMAScript Specification',
          },
          {
            heading: 'DOM Updates & Cross-Site Scripting (XSS) Defense',
            body: 'When inserting user-entered strings into the browser DOM, always use `element.textContent` (or React JSX interpolation) rather than `.innerHTML`, because `.innerHTML` executes injected `<script>` or event-handler attributes—causing Cross-Site Scripting (XSS) vulnerabilities.',
            keyTakeaway:
              'Use `textContent` instead of `innerHTML` for untrusted strings to prevent XSS attacks.',
            source: 'OWASP Cross-Site Scripting Prevention Cheat Sheet & MDN Web Docs',
          },
        ],
        codingExercise: {
          id: 'code-js-1',
          title: 'Calculate Completed Lesson Percentage (JavaScript)',
          language: 'javascript',
          prompt:
            'Implement `calcProgress(completed, total)` in JavaScript so it returns an integer percentage (0–100) and safely returns `0` when `total <= 0`.',
          steps: [
            'Keep the exact function signature `function calcProgress(completed, total)`.',
            'Guard `if (total <= 0) return 0;` at the top so zero or negative denominators never divide by zero.',
            'Clamp `completed` safely between `0` and `total` (e.g., `Math.max(0, Math.min(total, completed))`).',
            'Compute `Math.round((safeCompleted / total) * 100)` and return the integer.',
            'Click "Run Code" to verify all 4 test cases pass, then submit for Admin review.',
          ],
          exampleInputOutput: 'calcProgress(3, 4) => 75 | calcProgress(0, 0) => 0 | calcProgress(15, 10) => 100',
          starterCode: `function calcProgress(completed, total) {
  // Step 1: Return 0 if total <= 0
  // Step 2: Clamp completed between 0 and total
  // Step 3: Return Math.round((safeCompleted / total) * 100)
  return 0;
}`,
          validationKeywords: ['function calcProgress', 'if', 'Math.round', 'return'],
          sampleSolution: `function calcProgress(completed, total) {
  if (total <= 0) return 0;
  const safeCompleted = Math.max(0, Math.min(total, completed));
  return Math.round((safeCompleted / total) * 100);
}`,
          hint: 'Check `if (total <= 0) return 0;` and use `Math.round((completed / total) * 100)`.',
        },
      },
      {
        id: 'les-cs-6',
        title: 'HTTP Architecture, Client-Server APIs & State Persistence',
        durationMinutes: 45,
        summary:
          'How browsers exchange JSON over HTTPS REST endpoints using status codes, Bearer auth headers, and server validation.',
        contentSections: [
          {
            heading: 'HTTP Methods & Meaningful Status Codes',
            body: 'Web applications communicate with backend APIs over HTTPS using semantic methods: `GET` retrieves resources without modifying state, `POST` creates resources or submits actions, `PATCH`/`PUT` updates records, and `DELETE` removes resources. Standard HTTP status codes indicate outcomes clearly: `200` OK, `201` Created, `400` Bad Request, `401` Unauthorized (authentication required), `403` Forbidden (insufficient permissions), `404` Not Found, and `429` Too Many Requests.',
            keyTakeaway:
              'Never trust client-only checks alone—authorization, grading, and input validation must always run on the server.',
            source: 'MDN Web Docs — HTTP Status Codes & OWASP API Security Top 10',
          },
        ],
      },
    ],
  },
];

export const SEED_COURSES: Course[] = BASE_SEED_COURSES.map((course) => {
  const combinedLessons = [...course.lessons, ...(SUPPLEMENTAL_LESSONS_BY_COURSE[course.id] || [])];
  const totalMinutes = combinedLessons.reduce((sum, l) => sum + l.durationMinutes, 0);
  return {
    ...course,
    estimatedHours: Math.max(1, Math.round(totalMinutes / 60)),
    lessons: combinedLessons,
  };
});

export const SEED_QUIZZES: Quiz[] = [
  {
    id: 'quiz-hc-fundamentals',
    courseId: 'course-hc-fundamentals',
    track: 'healthcare',
    title: 'Healthcare Fundamentals Assessment',
    passingScore: 70,
    published: true,
    questions: [
      {
        id: 'q-hc-1',
        prompt: 'What is the normal resting heart rate range for most healthy adults?',
        options: ['30–50 beats per minute', '60–100 beats per minute', '110–140 beats per minute', '150–180 beats per minute'],
        correctIndex: 1,
        explanation: 'Per the American Heart Association (AHA) and NIH, a normal resting adult heart rate ranges from 60 to 100 bpm.',
        source: 'American Heart Association (AHA)',
      },
      {
        id: 'q-hc-2',
        prompt: 'Under current AHA/ACC guidelines, what blood pressure reading is classified as Normal?',
        options: ['<120 systolic AND <80 mmHg diastolic', '125–129 systolic AND <80 mmHg diastolic', '130–139 systolic OR 80–89 mmHg diastolic', '140/90 mmHg'],
        correctIndex: 0,
        explanation: 'AHA/ACC classifies normal adult blood pressure strictly as below 120 mmHg systolic and below 80 mmHg diastolic.',
        source: 'AHA/ACC High Blood Pressure Guidelines',
      },
      {
        id: 'q-hc-3',
        prompt: 'Which resting respiratory rate range is normal for an adult?',
        options: ['4–8 breaths per minute', '12–20 breaths per minute', '28–36 breaths per minute', '40–50 breaths per minute'],
        correctIndex: 1,
        explanation: 'Healthy adults typically breathe 12 to 20 times per minute at rest.',
        source: 'NIH MedlinePlus — Vital Signs',
      },
      {
        id: 'q-hc-4',
        prompt: 'Which pulse oximetry (SpO2) percentage range indicates normal oxygen saturation in a healthy adult?',
        options: ['78–84%', '85–89%', '95–100%', '60–70%'],
        correctIndex: 2,
        explanation: 'Normal healthy SpO2 values fall between 95% and 100%. Readings below 90% typically indicate hypoxemia.',
        source: 'NIH / American Lung Association',
      },
      {
        id: 'q-hc-5',
        prompt: 'What oral/core temperature threshold is generally recognized clinically as a fever in adults?',
        options: ['36.0 °C (96.8 °F)', '37.0 °C (98.6 °F)', '38.0 °C (100.4 °F) or higher', '35.0 °C (95.0 °F)'],
        correctIndex: 2,
        explanation: 'Normal body temperature averages ~36.5–37.5 °C, while 38.0 °C (100.4 °F) or higher defines fever.',
        source: 'CDC & NIH MedlinePlus',
      },
      {
        id: 'q-hc-6',
        prompt: 'What does the medical term "tachycardia" describe?',
        options: ['A resting heart rate above 100 bpm', 'A resting heart rate below 60 bpm', 'High blood glucose', 'Slow shallow breathing'],
        correctIndex: 0,
        explanation: 'Tachy- means fast; tachycardia refers to an elevated resting heart rate exceeding 100 bpm in adults.',
        source: 'NIH National Library of Medicine',
      },
      {
        id: 'q-hc-7',
        prompt: 'In AHA/ACC classifications, a blood pressure of 134/84 mmHg falls into which category?',
        options: ['Normal', 'Elevated', 'Stage 1 Hypertension', 'Hypotension'],
        correctIndex: 2,
        explanation: 'Stage 1 Hypertension is defined as 130–139 mmHg systolic OR 80–89 mmHg diastolic.',
        source: 'AHA/ACC Blood Pressure Guidelines',
      },
      {
        id: 'q-hc-8',
        prompt: 'What do the letters in the SBAR clinical handoff communication framework stand for?',
        options: [
          'Symptoms, Billing, Allergy, Radiology',
          'Situation, Background, Assessment, Recommendation',
          'Surgery, Blood, Anesthesia, Recovery',
          'Safety, Balance, Activity, Rest',
        ],
        correctIndex: 1,
        explanation: 'SBAR (Situation, Background, Assessment, Recommendation) structures concise clinical team communication.',
        source: 'Agency for Healthcare Research and Quality (AHRQ)',
      },
      {
        id: 'q-hc-9',
        prompt: 'Which level of healthcare serves as a patient’s routine first point of contact for preventive screenings and chronic care?',
        options: ['Primary care', 'Tertiary trauma care', 'Quaternary experimental surgery', 'Inpatient ICU care'],
        correctIndex: 0,
        explanation: 'WHO defines primary care as first-contact, continuous, comprehensive care covering prevention and common conditions.',
        source: 'World Health Organization (WHO)',
      },
      {
        id: 'q-hc-10',
        prompt: 'According to CDC guidelines, what is the single most effective measure to prevent healthcare-associated infections (HAIs)?',
        options: ['Double-gloving only once per shift', 'Proper hand hygiene before and after every patient encounter', 'Turning off room ventilation', 'Using antibiotics prophylactically for all visitors'],
        correctIndex: 1,
        explanation: 'CDC identifies proper hand hygiene with soap and water or alcohol-based rub as the cornerstone of HAI prevention.',
        source: 'Centers for Disease Control and Prevention (CDC)',
      },
      {
        id: 'q-hc-11',
        prompt: 'Which bioethical principle affirms a decisionally capable adult’s right to accept or refuse medical treatment?',
        options: ['Non-maleficence', 'Autonomy', 'Justice', 'Paternalism'],
        correctIndex: 1,
        explanation: 'Autonomy respects each person’s self-determination and right to make informed healthcare choices.',
        source: 'Beauchamp & Childress, Principles of Biomedical Ethics',
      },
      {
        id: 'q-hc-12',
        prompt: 'What does the bioethical principle of "non-maleficence" require?',
        options: ['Maximizing hospital revenue', 'Avoiding unnecessary harm or injury to the patient', 'Guaranteeing experimental treatments for everyone', 'Sharing charts with classmates'],
        correctIndex: 1,
        explanation: 'Non-maleficence ("first, do no harm") obligates clinicians not to inflict intentional or negligent harm.',
        source: 'Beauchamp & Childress, Principles of Biomedical Ethics',
      },
      {
        id: 'q-hc-13',
        prompt: 'Which bioethical principle focuses on acting positively to promote a patient’s well-being and medical benefit?',
        options: ['Beneficence', 'Autonomy', 'Confidentiality', 'Triage'],
        correctIndex: 0,
        explanation: 'Beneficence directs healthcare professionals to take active steps that serve the patient’s best clinical interest.',
        source: 'Beauchamp & Childress, Principles of Biomedical Ethics',
      },
      {
        id: 'q-hc-14',
        prompt: 'Which principle addresses the fair and equitable allocation of clinical resources and care?',
        options: ['Beneficence', 'Justice', 'Informed refusal', 'Homeostasis'],
        correctIndex: 1,
        explanation: 'Justice concerns fairness in distributing healthcare access, treatments, and burdens.',
        source: 'Beauchamp & Childress, Principles of Biomedical Ethics',
      },
      {
        id: 'q-hc-15',
        prompt: 'Under the U.S. HIPAA Privacy Rule, what does "PHI" stand for?',
        options: [
          'Public Hospital Inventory',
          'Protected Health Information',
          'Personal Hydration Index',
          'Preventive Health Insurance',
        ],
        correctIndex: 1,
        explanation: 'HIPAA protects individually identifiable health data known as Protected Health Information (PHI).',
        source: 'U.S. Department of Health and Human Services (HHS)',
      },
      {
        id: 'q-hc-16',
        prompt: 'Which action violates HIPAA patient confidentiality?',
        options: [
          'Discussing an identifiable patient’s diagnosis in a crowded public elevator',
          'Checking only charts needed for your assigned clinical shift',
          'Locking an EHR workstation before stepping away',
          'Verifying two patient identifiers before care',
        ],
        correctIndex: 0,
        explanation: 'Speaking about identifiable patients in public spaces exposes PHI to unauthorized listeners.',
        source: 'HHS HIPAA Privacy Rule',
      },
      {
        id: 'q-hc-17',
        prompt: 'What must valid informed consent include before an elective procedure?',
        options: [
          'Only a signature without explanation',
          'Disclosure of procedure purpose, risks, benefits, and alternatives in plain language',
          'Verbal pressure from staff to sign immediately',
          'Withholding rare but serious risks',
        ],
        correctIndex: 1,
        explanation: 'Ethical informed consent requires transparent disclosure of purpose, material risks, benefits, and alternatives to a capable patient.',
        source: 'AMA Code of Medical Ethics',
      },
      {
        id: 'q-hc-18',
        prompt: 'Why do clinicians monitor vital sign trends across multiple readings rather than one number in isolation?',
        options: [
          'Trends reveal physiological progression or early deterioration over time',
          'Vital signs never vary during illness',
          'Single measurements are always unreadable',
          'Trends eliminate the need for physical exams',
        ],
        correctIndex: 0,
        explanation: 'Tracking trends shows whether a patient is stabilizing or compensating before severe deterioration occurs.',
        source: 'NIH MedlinePlus',
      },
      {
        id: 'q-hc-19',
        prompt: 'A combination of elevated resting heart rate (tachycardia) and low blood pressure (hypotension) should raise suspicion for:',
        options: ['Fluid depletion, hemorrhage, or systemic infection/shock', 'Normal deep sleep recovery', 'Mild seasonal allergies only', 'Routine athletic conditioning'],
        correctIndex: 0,
        explanation: 'Rising heart rate paired with dropping blood pressure is a classic compensatory pattern in hypovolemia or shock.',
        source: 'NIH / StatPearls Clinical Vital Signs',
      },
      {
        id: 'q-hc-20',
        prompt: 'What does systolic blood pressure specifically measure?',
        options: [
          'Arterial pressure during ventricular contraction',
          'Venous pressure during deep sleep',
          'Lung volume during maximal exhalation',
          'Heart rate variability over 24 hours',
        ],
        correctIndex: 0,
        explanation: 'Systolic pressure reflects peak force exerted against arterial walls when the left ventricle contracts.',
        source: 'American Heart Association (AHA)',
      },
      {
        id: 'q-hc-21',
        prompt: 'Which example best illustrates tertiary healthcare?',
        options: [
          'A specialized inpatient burn unit or organ transplant center',
          'An annual school sports physical',
          'A routine childhood immunization clinic',
          'A neighborhood blood pressure screening booth',
        ],
        correctIndex: 0,
        explanation: 'Tertiary care encompasses highly specialized inpatient procedures and complex referral centers.',
        source: 'World Health Organization (WHO)',
      },
      {
        id: 'q-hc-22',
        prompt: 'Under Standard Precautions, when should clinicians wear gloves?',
        options: [
          'Only in surgical operating rooms',
          'Whenever contact with blood, body fluids, mucous membranes, or non-intact skin is anticipated',
          'Instead of washing hands afterward',
          'Only when a patient requests them',
        ],
        correctIndex: 1,
        explanation: 'CDC Standard Precautions mandate gloves for anticipated exposure to blood or body fluids, followed by hand hygiene after removal.',
        source: 'CDC Guideline for Isolation Precautions',
      },
      {
        id: 'q-hc-23',
        prompt: 'What does the National Academy of Medicine definition of patient-centered care emphasize?',
        options: [
          'Replacing clinical guidelines with internet polls',
          'Guiding clinical decisions with respect for patient preferences, needs, and values',
          'Limiting communication to written discharge papers only',
          'Treating every patient with identical routines regardless of goals',
        ],
        correctIndex: 1,
        explanation: 'Patient-centered care integrates clinical evidence with each patient’s informed values and preferences.',
        source: 'National Academy of Medicine',
      },
      {
        id: 'q-hc-24',
        prompt: 'Which blood pressure reading meets the AHA threshold requiring immediate emergency evaluation for hypertensive crisis?',
        options: ['118/76 mmHg', '128/78 mmHg', '136/86 mmHg', 'Higher than 180/120 mmHg'],
        correctIndex: 3,
        explanation: 'AHA defines hypertensive crisis as blood pressure exceeding 180 mmHg systolic and/or 120 mmHg diastolic.',
        source: 'American Heart Association (AHA)',
      },
    ],
  },
  {
    id: 'quiz-hc-anatomy',
    courseId: 'course-hc-anatomy',
    track: 'healthcare',
    title: 'Anatomy & Medical Terminology Assessment',
    passingScore: 70,
    published: true,
    questions: [
      {
        id: 'q-ha-1',
        prompt: 'Which chamber of the heart pumps oxygenated blood into the aorta for systemic circulation?',
        options: ['Right atrium', 'Right ventricle', 'Left atrium', 'Left ventricle'],
        correctIndex: 3,
        explanation: 'The muscular left ventricle pumps oxygen-rich blood through the aortic valve into the aorta.',
        source: 'NIH NHLBI — How the Heart Works',
      },
      {
        id: 'q-ha-2',
        prompt: 'In standard anatomical position, how are the palms oriented?',
        options: ['Facing posteriorly (backward)', 'Facing anteriorly (forward)', 'Resting on the hips', 'Crossed over the chest'],
        correctIndex: 1,
        explanation: 'Standard anatomical position specifies standing upright with arms at sides and palms facing forward.',
        source: 'OpenStax Anatomy and Physiology 2e',
      },
      {
        id: 'q-ha-3',
        prompt: 'Which directional term means closer to the body’s central midline?',
        options: ['Lateral', 'Distal', 'Medial', 'Superficial'],
        correctIndex: 2,
        explanation: 'Medial structures lie closer to the midline; lateral structures lie farther out to the sides.',
        source: 'OpenStax Anatomy and Physiology 2e',
      },
      {
        id: 'q-ha-4',
        prompt: 'Which directional pair compares positions along a limb relative to where the limb attaches to the trunk?',
        options: ['Proximal vs. Distal', 'Anterior vs. Dorsal', 'Cranial vs. Sagittal', 'Ventral vs. Parietal'],
        correctIndex: 0,
        explanation: 'Proximal means closer to the trunk attachment (e.g., elbow is proximal to wrist); distal means farther away.',
        source: 'OpenStax Anatomy and Physiology 2e',
      },
      {
        id: 'q-ha-5',
        prompt: 'Which anatomical plane divides the body into anterior (front) and posterior (back) portions?',
        options: ['Transverse plane', 'Sagittal plane', 'Frontal (coronal) plane', 'Oblique plane'],
        correctIndex: 2,
        explanation: 'The frontal or coronal plane separates anterior from posterior sections.',
        source: 'NIH SEER Training Modules',
      },
      {
        id: 'q-ha-6',
        prompt: 'A CT slice dividing the torso into superior (upper) and inferior (lower) segments follows which plane?',
        options: ['Transverse (axial) plane', 'Midsagittal plane', 'Coronal plane', 'Vertical plane'],
        correctIndex: 0,
        explanation: 'The transverse (horizontal/axial) plane runs horizontally to divide upper and lower parts.',
        source: 'NIH SEER Training Modules',
      },
      {
        id: 'q-ha-7',
        prompt: 'Which muscle separates the thoracic cavity from the abdominopelvic cavity?',
        options: ['Rectus abdominis', 'Diaphragm', 'Deltoid', 'Pectoralis minor'],
        correctIndex: 1,
        explanation: 'The dome-shaped diaphragm forms the floor of the thoracic cavity and drives inspiration when it contracts.',
        source: 'OpenStax Anatomy and Physiology 2e',
      },
      {
        id: 'q-ha-8',
        prompt: 'Which blood vessels carry deoxygenated blood from the right ventricle to the lungs?',
        options: ['Pulmonary veins', 'Pulmonary arteries', 'Coronary sinus', 'Carotid arteries'],
        correctIndex: 1,
        explanation: 'Pulmonary arteries carry blood away from the right ventricle to the pulmonary capillary bed for oxygenation.',
        source: 'NIH NHLBI',
      },
      {
        id: 'q-ha-9',
        prompt: 'Which valve separates the left atrium from the left ventricle?',
        options: ['Tricuspid valve', 'Pulmonary valve', 'Mitral (bicuspid) valve', 'Aortic valve'],
        correctIndex: 2,
        explanation: 'Oxygenated blood flows from the left atrium through the mitral (bicuspid) valve into the left ventricle.',
        source: 'NIH NHLBI',
      },
      {
        id: 'q-ha-10',
        prompt: 'Which structure serves as the heart’s primary natural electrical pacemaker?',
        options: ['Purkinje fibers', 'Sinoatrial (SA) node', 'Mitral valve', 'Aortic arch'],
        correctIndex: 1,
        explanation: 'The sinoatrial (SA) node in the right atrium initiates each normal cardiac electrical impulse.',
        source: 'NIH NHLBI',
      },
      {
        id: 'q-ha-11',
        prompt: 'Where in the lungs does gas exchange of oxygen and carbon dioxide occur?',
        options: ['Trachea rings', 'Alveoli and surrounding capillaries', 'Larynx cartilage', 'Epiglottis'],
        correctIndex: 1,
        explanation: 'Gas exchange happens via passive diffusion across thin alveolar walls and adjacent pulmonary capillaries.',
        source: 'OpenStax Anatomy and Physiology 2e',
      },
      {
        id: 'q-ha-12',
        prompt: 'Which protein inside red blood cells binds and transports oxygen to systemic tissues?',
        options: ['Insulin', 'Hemoglobin', 'Collagen', 'Amylase'],
        correctIndex: 1,
        explanation: 'Iron-containing hemoglobin binds oxygen in pulmonary capillaries and releases it in peripheral tissues.',
        source: 'NIH MedlinePlus',
      },
      {
        id: 'q-ha-13',
        prompt: 'In medical terminology, what does the prefix "brady-" signify?',
        options: ['Fast', 'Slow', 'Elevated', 'Absent'],
        correctIndex: 1,
        explanation: '"Brady-" means slow (e.g., bradycardia is slow heart rate).',
        source: 'NIH U.S. National Library of Medicine',
      },
      {
        id: 'q-ha-14',
        prompt: 'What does the suffix "-itis" indicate in terms like pericarditis or hepatitis?',
        options: ['Surgical removal', 'Inflammation', 'Enlargement', 'Visual scoping'],
        correctIndex: 1,
        explanation: '"-itis" always denotes inflammation of the named organ or tissue.',
        source: 'NIH U.S. National Library of Medicine',
      },
      {
        id: 'q-ha-15',
        prompt: 'Which combining root refers to the kidney?',
        options: ['Hepat/o', 'Nephr/o', 'Pneumon/o', 'Neur/o'],
        correctIndex: 1,
        explanation: 'Nephr/o (Greek nephros) and ren/o (Latin) denote the kidney, as in nephrology or nephritis.',
        source: 'NIH U.S. National Library of Medicine',
      },
      {
        id: 'q-ha-16',
        prompt: 'What does the surgical suffix "-ectomy" mean (for example, appendectomy)?',
        options: ['Creation of an opening', 'Surgical removal / excision', 'Inflammation', 'X-ray imaging'],
        correctIndex: 1,
        explanation: '"-ectomy" indicates surgical removal or excision of an anatomical structure.',
        source: 'NIH U.S. National Library of Medicine',
      },
      {
        id: 'q-ha-17',
        prompt: 'Decoding "hepatomegaly" gives which exact clinical meaning?',
        options: ['Inflammation of the stomach', 'Abnormal enlargement of the liver', 'Slow nerve conduction', 'Fluid around the lungs'],
        correctIndex: 1,
        explanation: 'Hepat/o means liver and -megaly means enlargement.',
        source: 'NIH U.S. National Library of Medicine',
      },
      {
        id: 'q-ha-18',
        prompt: 'What does the prefix "peri-" signify in "pericardium"?',
        options: ['Inside', 'Beneath', 'Surrounding / around', 'Above'],
        correctIndex: 2,
        explanation: '"Peri-" means surrounding or enclosing (the pericardium surrounds the heart).',
        source: 'OpenStax Anatomy and Physiology 2e',
      },
      {
        id: 'q-ha-19',
        prompt: 'Which body cavity houses the brain and spinal cord?',
        options: ['Dorsal cavity (cranial and vertebral cavities)', 'Thoracic cavity', 'Pelvic cavity', 'Peritoneal cavity'],
        correctIndex: 0,
        explanation: 'The dorsal body cavity protects the central nervous system (brain inside cranium, spinal cord in vertebral canal).',
        source: 'NIH SEER Training Modules',
      },
      {
        id: 'q-ha-20',
        prompt: 'Why is the left ventricular myocardium noticeably thicker than the right ventricular myocardium?',
        options: [
          'It must generate higher pressure to pump blood throughout the entire systemic body',
          'It holds twice as much volume as the lungs',
          'It stores bile salts for digestion',
          'It receives blood directly from the vena cava',
        ],
        correctIndex: 0,
        explanation: 'Systemic vascular resistance far exceeds pulmonary resistance, requiring a thicker muscular left ventricle.',
        source: 'OpenStax Anatomy and Physiology 2e',
      },
      {
        id: 'q-ha-21',
        prompt: 'Which health profession focuses primarily on studying disease patterns and distributions across populations?',
        options: ['Epidemiologist', 'Orthotist', 'Phlebotomist', 'Anesthesiologist'],
        correctIndex: 0,
        explanation: 'Epidemiologists analyze causes, transmission, and distribution of disease across communities.',
        source: 'U.S. Bureau of Labor Statistics (BLS)',
      },
      {
        id: 'q-ha-22',
        prompt: 'During the AV node pause in cardiac conduction, what beneficial event occurs?',
        options: [
          'Atria finish contracting to fill the ventricles before ventricular ejection',
          'Lungs exhale all residual volume',
          'Aortic valve reverses flow',
          'Heart stops for 3 seconds',
        ],
        correctIndex: 0,
        explanation: 'The brief AV nodal delay ensures ventricles fill completely before contracting.',
        source: 'NIH NHLBI',
      },
      {
        id: 'q-ha-23',
        prompt: 'What does the combining form "gastr/o" denote?',
        options: ['Brain', 'Stomach', 'Skin', 'Bone marrow'],
        correctIndex: 1,
        explanation: 'Gastr/o denotes the stomach (e.g., gastroenterology, gastritis).',
        source: 'NIH U.S. National Library of Medicine',
      },
      {
        id: 'q-ha-24',
        prompt: 'Which vessel returns freshly oxygenated blood from the lungs directly into the left atrium?',
        options: ['Pulmonary veins', 'Inferior vena cava', 'Pulmonary trunk', 'Coronary artery'],
        correctIndex: 0,
        explanation: 'Pulmonary veins carry oxygenated blood from the alveolar capillaries back to the left atrium.',
        source: 'NIH NHLBI',
      },
    ],
  },
  {
    id: 'quiz-biz-entrepreneurship',
    courseId: 'course-biz-entrepreneurship',
    track: 'business',
    title: 'Entrepreneurship & Marketing Assessment',
    passingScore: 70,
    published: true,
    questions: [
      {
        id: 'q-be-1',
        prompt: 'Which customer discovery question yields the most reliable evidence of demand?',
        options: [
          'Would you pay $15 a month for our idea?',
          'Tell me about the last time you faced this problem and what you tried to solve it.',
          'Do you like our brand colors?',
          'Should we add AI chat to the homepage?',
        ],
        correctIndex: 1,
        explanation: 'Exploring concrete past behavior and current workarounds uncovers genuine demand rather than polite hypothetical answers.',
        source: 'NSF I-Corps / Steve Blank Customer Development',
      },
      {
        id: 'q-be-2',
        prompt: 'According to CB Insights venture post-mortems, what is consistently among the top causes of startup failure?',
        options: ['No genuine market need for the product', 'Too many customer interviews', 'Using plain fonts', 'Writing concise budgets'],
        correctIndex: 0,
        explanation: 'Building something without validating real market need causes more startup failures than technical glitches.',
        source: 'CB Insights Venture Post-Mortems',
      },
      {
        id: 'q-be-3',
        prompt: 'In market sizing, what does TAM stand for?',
        options: [
          'Technical Acquisition Model',
          'Total Addressable Market',
          'Targeted Advertising Metric',
          'Team Allocation Matrix',
        ],
        correctIndex: 1,
        explanation: 'TAM represents the entire total potential demand for a product category across all geographies/segments.',
        source: 'U.S. Small Business Administration (SBA)',
      },
      {
        id: 'q-be-4',
        prompt: 'Which market sizing tier represents the realistic near-term share a new venture can capture?',
        options: ['TAM', 'SAM', 'SOM (Serviceable Obtainable Market)', 'CPI'],
        correctIndex: 2,
        explanation: 'SOM models the practical initial portion of SAM achievable with current resources and competition.',
        source: 'U.S. Small Business Administration (SBA)',
      },
      {
        id: 'q-be-5',
        prompt: 'Why is bottom-up market sizing preferred over saying "we just need 1% of a $100B market"?',
        options: [
          'It multiplies realistic target customer counts by actual expected unit pricing',
          'It produces bigger imaginary numbers',
          'It skips identifying who buys',
          'Top-down percentages require paid software',
        ],
        correctIndex: 0,
        explanation: 'Bottom-up modeling demonstrates specific knowledge of customer counts, price, and distribution reach.',
        source: 'U.S. Small Business Administration (SBA)',
      },
      {
        id: 'q-be-6',
        prompt: 'What is the primary goal of a Minimum Viable Product (MVP)?',
        options: [
          'To test core value assumptions with minimal effort and real user behavior',
          'To launch unfinished buggy software with zero measurement',
          'To avoid talking to customers entirely',
          'To spend the full multi-year budget before testing',
        ],
        correctIndex: 0,
        explanation: 'An MVP validates core behavioral hypotheses quickly while conserving capital and time.',
        source: 'Lean Startup Framework (Eric Ries)',
      },
      {
        id: 'q-be-7',
        prompt: 'What are the four core components of a strong positioning statement?',
        options: [
          'Logo size, font family, dark mode, footer links',
          'Target audience, market category, differentiated benefit, and supporting proof',
          'Stock ticker, patent number, tax bracket, zip code',
          'Tagline rhyme, celebrity endorsement, discount code, popups',
        ],
        correctIndex: 1,
        explanation: 'Effective positioning specifies who it serves, what category it competes in, why it differs, and why it is credible.',
        source: 'April Dunford Positioning Framework',
      },
      {
        id: 'q-be-8',
        prompt: 'Under U.S. Federal Trade Commission (FTC) standards, promotional claims in marketing must be:',
        options: [
          'Truthful, non-deceptive, and substantiated by evidence',
          'Exaggerated as long as fine print disclaims them',
          'Copied verbatim from competitors',
          'Written only in technical jargon',
        ],
        correctIndex: 0,
        explanation: 'FTC requires advertising claims to be honest, non-misleading, and backed by competent substantiation.',
        source: 'Federal Trade Commission (FTC)',
      },
      {
        id: 'q-be-9',
        prompt: 'In Dave McClure’s AARRR framework, what does "Activation" measure?',
        options: [
          'When a user experiences their first meaningful value milestone in the product',
          'Total number of social media impressions',
          'Annual office lease cost',
          'Server uptime percentage',
        ],
        correctIndex: 0,
        explanation: 'Activation tracks how well new visitors reach their initial meaningful value experience.',
        source: 'AARRR Growth Framework',
      },
      {
        id: 'q-be-10',
        prompt: 'Why should founders stabilize retention before scaling paid advertising?',
        options: [
          'Scaling ads with high churn leaks acquired users faster than sustainable growth can retain them',
          'Retention removes the need for customer service',
          'Paid ads are illegal in the first year',
          'High churn increases LTV automatically',
        ],
        correctIndex: 0,
        explanation: 'Without solid retention, rising acquisition spend simply cycles customers out of a leaky bucket.',
        source: 'Reforge Growth Loops',
      },
      {
        id: 'q-be-11',
        prompt: 'How is Customer Acquisition Cost (CAC) typically calculated?',
        options: [
          'Total sales and marketing spend ÷ number of new customers acquired in that period',
          'Gross revenue × churn rate',
          'Total fixed rent ÷ employee headcount',
          'Net income + depreciation',
        ],
        correctIndex: 0,
        explanation: 'CAC divides direct acquisition spend (marketing + sales) by the count of newly acquired paying customers.',
        source: 'Corporate Finance Institute (CFI)',
      },
      {
        id: 'q-be-12',
        prompt: 'In healthy subscription unit economics, how should Lifetime Value (LTV) compare to CAC?',
        options: [
          'LTV should meaningfully exceed CAC',
          'CAC should be double LTV',
          'LTV and CAC should always equal zero',
          'Only total pageviews matter',
        ],
        correctIndex: 0,
        explanation: 'Sustainable businesses generate significantly higher lifetime gross profit per customer than it costs to acquire them.',
        source: 'Corporate Finance Institute (CFI)',
      },
      {
        id: 'q-be-13',
        prompt: 'What does SAM (Serviceable Available Market) represent?',
        options: [
          'The segment of TAM aligned with your product’s geography, language, and channel scope',
          'Total global GDP',
          'Internal employee salaries',
          'Unpaid volunteer hours',
        ],
        correctIndex: 0,
        explanation: 'SAM narrows TAM down to the real segment your current business model can serve.',
        source: 'U.S. Small Business Administration (SBA)',
      },
      {
        id: 'q-be-14',
        prompt: 'Which mistake commonly ruins early customer discovery interviews?',
        options: [
          'Pitching your solution first and asking leading "wouldn’t this be great?" questions',
          'Taking notes on actual workflows',
          'Asking how much they currently spend solving the issue',
          'Listening silently for specifics',
        ],
        correctIndex: 0,
        explanation: 'Leading questions flatter the interviewer and produce false positives instead of truth.',
        source: 'NSF I-Corps Methodology',
      },
      {
        id: 'q-be-15',
        prompt: 'Which AARRR funnel stage captures users inviting peers organically?',
        options: ['Acquisition', 'Referral', 'Overhead', 'Compliance'],
        correctIndex: 1,
        explanation: 'Referral tracks word-of-mouth sharing and peer recommendations driven by satisfied users.',
        source: 'AARRR Framework',
      },
      {
        id: 'q-be-16',
        prompt: 'If a monthly product earns $20 gross profit per user/month and has 5% monthly churn, what is simple LTV?',
        options: ['$100', '$200', '$400', '$1,000'],
        correctIndex: 2,
        explanation: 'LTV = Gross Profit per Period ÷ Churn Rate = $20 ÷ 0.05 = $400.',
        source: 'Corporate Finance Institute (CFI)',
      },
      {
        id: 'q-be-17',
        prompt: 'What differentiates a value proposition from a list of product features?',
        options: [
          'A value proposition communicates the tangible outcome and pain relieved for the user',
          'Features always include legal copyrights',
          'Value propositions never mention who the customer is',
          'Features are longer paragraphs',
        ],
        correctIndex: 0,
        explanation: 'Customers care about the outcome achieved or frustration removed rather than raw feature checklists.',
        source: 'Harvard Business Review',
      },
      {
        id: 'q-be-18',
        prompt: 'What is "customer churn rate"?',
        options: [
          'The percentage of customers who stop using or cancel within a given period',
          'The speed of website page loading',
          'Total shipping cartons sold',
          'The ratio of debt to assets',
        ],
        correctIndex: 0,
        explanation: 'Churn measures customer attrition over time; lower churn directly extends LTV.',
        source: 'Corporate Finance Institute (CFI)',
      },
      {
        id: 'q-be-19',
        prompt: 'Which evidence shows strong product-market validation during a pilot?',
        options: [
          'Participants continue using the workflow independently or pay/commit after the intro trial',
          'Friends click "Like" on an announcement post',
          'Printing 500 flyers',
          'Changing the company logo twice',
        ],
        correctIndex: 0,
        explanation: 'Sustained unprompted usage and concrete commitment signal real value delivery.',
        source: 'Lean Startup Framework',
      },
      {
        id: 'q-be-20',
        prompt: 'Why is competitive analysis helpful when launching a student venture?',
        options: [
          'It shows existing alternatives customers rely on today and clarifies real differentiation',
          'It allows copying another company’s trademarked name',
          'It proves there are zero alternatives in the world',
          'It removes the need to validate with real users',
        ],
        correctIndex: 0,
        explanation: 'Understanding existing alternatives (including spreadsheets or manual workarounds) reveals how users switch.',
        source: 'U.S. Small Business Administration (SBA)',
      },
      {
        id: 'q-be-21',
        prompt: 'What does CAC Payback Period measure?',
        options: [
          'How many months of gross margin it takes to recover a customer’s acquisition cost',
          'How long tax filing takes',
          'Inventory warehouse shelf life',
          'Employee vacation accrual',
        ],
        correctIndex: 0,
        explanation: 'Shorter CAC payback improves cash efficiency and lowers financing risk.',
        source: 'Corporate Finance Institute (CFI)',
      },
      {
        id: 'q-be-22',
        prompt: 'Which research method combines direct observation of user behavior with structured follow-up questions?',
        options: ['Contextual inquiry', 'Random guessing', 'Blind mass emailing', 'Tax auditing'],
        correctIndex: 0,
        explanation: 'Contextual inquiry observes people performing real tasks in their environment so hidden friction surfaces.',
        source: 'Nielsen Norman Group / UX & Product Research',
      },
      {
        id: 'q-be-23',
        prompt: 'In B2B or school partnerships, why is identifying the decision-maker distinct from the end user important?',
        options: [
          'Administrators/budget holders may approve purchases while students/teachers evaluate usability',
          'End users never matter in adoption',
          'Decision-makers ignore budget constraints',
          'Only one person exists in every organization',
        ],
        correctIndex: 0,
        explanation: 'Go-to-market strategy must serve both the end user’s daily experience and the institutional buyer’s requirements.',
        source: 'Steve Blank Customer Development',
      },
      {
        id: 'q-be-24',
        prompt: 'What is the most reliable way to test willingness to pay ethically?',
        options: [
          'Presenting real transparent pricing tiers or paid pilot terms to target buyers',
          'Adding hidden surprise fees at checkout',
          'Asking relatives what they think a stranger might pay',
          'Copying random luxury prices',
        ],
        correctIndex: 0,
        explanation: 'Observing real buyer decisions against clear pricing tests willingness to pay accurately and ethically.',
        source: 'FTC & Lean Validation Best Practices',
      },
    ],
  },
  {
    id: 'quiz-biz-finance',
    courseId: 'course-biz-finance',
    track: 'business',
    title: 'Financial Literacy & Leadership Assessment',
    passingScore: 70,
    published: true,
    questions: [
      {
        id: 'q-bf-1',
        prompt: 'How is Gross Margin calculated?',
        options: [
          'Total Assets ÷ Total Liabilities',
          '(Revenue − Cost of Goods Sold) ÷ Revenue',
          'Fixed Costs × Unit Price',
          'Cash Flow + Depreciation',
        ],
        correctIndex: 1,
        explanation: 'Gross Margin shows the proportion of revenue remaining after subtracting direct production/delivery costs (COGS).',
        source: 'U.S. SEC / FASB Guide',
      },
      {
        id: 'q-bf-2',
        prompt: 'Why can a business that is profitable on its Income Statement still run out of cash?',
        options: [
          'Timing gaps between paying immediate expenses and collecting customer receivables later',
          'High profit automatically erases bank accounts',
          'Profitable businesses have zero expenses',
          'Cash flow applies only to nonprofits',
        ],
        correctIndex: 0,
        explanation: 'Accrual profit tracks earned sales, while cash flow tracks actual money entering and leaving bank accounts.',
        source: 'FASB / Corporate Finance Institute',
      },
      {
        id: 'q-bf-3',
        prompt: 'Which three sections comprise a standard Cash Flow Statement?',
        options: [
          'Marketing, Engineering, Legal',
          'Operating, Investing, and Financing activities',
          'Assets, Equity, Payroll',
          'Credits, Refunds, Taxes',
        ],
        correctIndex: 1,
        explanation: 'GAAP Cash Flow Statements categorize cash movements into Operating, Investing, and Financing activities.',
        source: 'U.S. Securities and Exchange Commission (SEC)',
      },
      {
        id: 'q-bf-4',
        prompt: 'What distinguishes a variable cost from a fixed cost?',
        options: [
          'Variable costs scale directly with production or sales volume',
          'Fixed costs change with every single unit sold',
          'Variable costs include annual building leases',
          'Fixed costs are always zero for startups',
        ],
        correctIndex: 0,
        explanation: 'Variable costs (materials, shipping, transaction fees) rise with output volume; fixed costs stay level over a range.',
        source: 'U.S. Small Business Administration (SBA)',
      },
      {
        id: 'q-bf-5',
        prompt: 'If Fixed Costs are $6,000/month, Unit Price is $50, and Variable Cost is $20/unit, what is the monthly Break-Even Volume?',
        options: ['100 units', '120 units', '200 units', '300 units'],
        correctIndex: 2,
        explanation: 'Contribution margin = $50 − $20 = $30/unit. Break-Even = $6,000 ÷ $30 = 200 units.',
        source: 'SBA Break-Even Analysis',
      },
      {
        id: 'q-bf-6',
        prompt: 'What does the Balance Sheet snapshot equation state?',
        options: [
          'Assets = Liabilities + Equity',
          'Revenue = Expenses + Taxes',
          'Cash = Debt × Interest',
          'Margin = Revenue − Rent',
        ],
        correctIndex: 0,
        explanation: 'The fundamental accounting identity states Assets equal Liabilities plus Owner’s/Stockholders’ Equity at a point in time.',
        source: 'U.S. SEC Beginners’ Guide to Financial Statements',
      },
      {
        id: 'q-bf-7',
        prompt: 'Why does compound interest outperform simple interest over long time horizons?',
        options: [
          'Interest earns returns on both the original principal and previously accrued interest',
          'Compound interest ignores the principal amount',
          'Simple interest subtracts fees monthly',
          'Compound rates double every week legally',
        ],
        correctIndex: 0,
        explanation: 'Compounding creates exponential growth because reinvested interest generates additional earnings in subsequent periods.',
        source: 'U.S. SEC Investor.gov',
      },
      {
        id: 'q-bf-8',
        prompt: 'Why is carrying high-APR credit card balances financially costly?',
        options: [
          'High interest compounds against the borrower rapidly on unpaid balances',
          'Credit cards charge 0% forever',
          'APR means annual profit reward',
          'High balances lower inflation',
        ],
        correctIndex: 0,
        explanation: 'High Annual Percentage Rates (APR) compound interest quickly, diverting income to debt service.',
        source: 'Consumer Financial Protection Bureau (CFPB)',
      },
      {
        id: 'q-bf-9',
        prompt: 'In operational management, what is an SOP (Standard Operating Procedure)?',
        options: [
          'A documented step-by-step workflow ensuring consistent quality and onboarding',
          'A seasonal office party plan',
          'A tax penalty',
          'An emergency stock split',
        ],
        correctIndex: 0,
        explanation: 'SOPs standardize recurring processes so teams deliver reliable results without reinventing workflows.',
        source: 'Harvard Business Review',
      },
      {
        id: 'q-bf-10',
        prompt: 'What does assigning a DRI (Directly Responsible Individual) to a deliverable achieve?',
        options: [
          'Clear single-owner accountability for tracking progress and completion',
          'Eliminates teamwork completely',
          'Hides project delays from teammates',
          'Prevents using calendars',
        ],
        correctIndex: 0,
        explanation: 'Clear single ownership prevents critical tasks from slipping through gaps between shared responsibilities.',
        source: 'Operational Management Best Practices',
      },
      {
        id: 'q-bf-11',
        prompt: 'What did organizational research like Google’s Project Aristotle identify as a leading trait of effective teams?',
        options: [
          'Psychological safety — teammates feel safe speaking up, asking questions, and flagging risks',
          'Never holding retrospectives',
          'Strict silence during meetings',
          'Working 20 hours daily without breaks',
        ],
        correctIndex: 0,
        explanation: 'Amy Edmondson’s research and Project Aristotle showed psychological safety enables candor, learning, and high performance.',
        source: 'Harvard Business School (Amy Edmondson)',
      },
      {
        id: 'q-bf-12',
        prompt: 'What do the three letters in the SBI feedback model stand for?',
        options: [
          'Salary, Bonus, Incentive',
          'Situation, Behavior, Impact',
          'Strategy, Budget, Income',
          'Scope, Baseline, Index',
        ],
        correctIndex: 1,
        explanation: 'SBI grounds feedback in the specific Situation, observable Behavior, and concrete Impact rather than personal judgment.',
        source: 'Center for Creative Leadership (CCL)',
      },
      {
        id: 'q-bf-13',
        prompt: 'Which internal control practice helps prevent unauthorized financial transactions?',
        options: [
          'Segregation of duties and dual review on payouts/changes',
          'Sharing one admin password publicly',
          'Deleting audit trails weekly',
          'Skipping bank reconciliations',
        ],
        correctIndex: 0,
        explanation: 'Separating initiation, approval, and reconciliation duties prevents errors and fraud.',
        source: 'COSO Internal Control Framework',
      },
      {
        id: 'q-bf-14',
        prompt: 'If a course product brings $100 revenue with $25 direct cost (COGS), what is its Gross Margin percentage?',
        options: ['25%', '50%', '75%', '125%'],
        correctIndex: 2,
        explanation: '($100 − $25) ÷ $100 = $75 ÷ $100 = 75%.',
        source: 'FASB / Corporate Finance Institute',
      },
      {
        id: 'q-bf-15',
        prompt: 'What is "working capital"?',
        options: [
          'Current Assets minus Current Liabilities, measuring short-term liquidity',
          'Long-term brand value',
          'Only office furniture',
          'Total lifetime revenue',
        ],
        correctIndex: 0,
        explanation: 'Positive working capital indicates an organization can comfortably cover upcoming short-term obligations.',
        source: 'Corporate Finance Institute (CFI)',
      },
      {
        id: 'q-bf-16',
        prompt: 'What distinguishes servant leadership from authoritarian management?',
        options: [
          'Prioritizing unblocking teammates, ethical stewardship, and shared growth',
          'Refusing all accountability',
          'Making every decision in secret',
          'Blaming junior members for leadership errors',
        ],
        correctIndex: 0,
        explanation: 'Servant leadership focuses on enabling team capability, clarity, and trust while modeling accountability.',
        source: 'Center for Creative Leadership (CCL)',
      },
      {
        id: 'q-bf-17',
        prompt: 'What does an Operating Budget primarily plan?',
        options: [
          'Projected revenues and operating expenses over a specific upcoming period',
          'Stock market speculation only',
          'Employee personal hobbies',
          'Completed historical filings from 10 years ago',
        ],
        correctIndex: 0,
        explanation: 'Operating budgets guide spending discipline and revenue targets across quarters or fiscal years.',
        source: 'U.S. SBA Financial Management',
      },
      {
        id: 'q-bf-18',
        prompt: 'Why is maintaining an emergency cash reserve vital for small businesses and households?',
        options: [
          'It absorbs unexpected revenue dips or emergencies without forcing costly high-interest borrowing',
          'Cash reserves earn less than 0% legally',
          'Reserves prevent paying taxes',
          'It replaces insurance coverage',
        ],
        correctIndex: 0,
        explanation: 'Liquidity buffers protect operations and families from short-term shocks.',
        source: 'CFPB / U.S. SBA',
      },
      {
        id: 'q-bf-19',
        prompt: 'In GAAP accounting, what is an "Account Receivable"?',
        options: [
          'Money owed to your business by customers for goods/services already delivered',
          'A supplier bill you owe next month',
          'Cash withdrawn by owners',
          'Deprecated equipment',
        ],
        correctIndex: 0,
        explanation: 'Accounts Receivable represents verified unpaid customer invoices expected in cash soon.',
        source: 'FASB / U.S. SEC',
      },
      {
        id: 'q-bf-20',
        prompt: 'Which approach strengthens delegation when assigning a task to a student teammate?',
        options: [
          'Clarifying the goal, constraints, deadline, decision authority, and check-in timing',
          'Giving vague instructions and hovering every 10 minutes',
          'Keeping success criteria hidden until review',
          'Re-doing their entire task without feedback',
        ],
        correctIndex: 0,
        explanation: 'Explicit clarity up front empowers ownership while keeping expectations aligned.',
        source: 'Harvard Business Review',
      },
      {
        id: 'q-bf-21',
        prompt: 'Which example represents a Fixed Cost for an educational organization?',
        options: [
          'Monthly base cloud platform subscription fee',
          'Per-certificate physical printing and postage fee',
          'Per-transaction payment processing percentage',
          'Hourly exam proctoring contractor pay per student test',
        ],
        correctIndex: 0,
        explanation: 'Base monthly subscriptions stay fixed regardless of minor enrollment shifts, unlike per-unit fees.',
        source: 'U.S. Small Business Administration (SBA)',
      },
      {
        id: 'q-bf-22',
        prompt: 'What does "Net Income" (bottom line) reflect on an Income Statement?',
        options: [
          'Total revenue minus COGS, operating expenses, interest, and taxes',
          'Gross sales before any deductions',
          'Total bank deposits including loans',
          'Total equipment value',
        ],
        correctIndex: 0,
        explanation: 'Net Income measures remaining earnings after all operating and non-operating expenses and taxes.',
        source: 'U.S. SEC Financial Statements Guide',
      },
      {
        id: 'q-bf-23',
        prompt: 'When evaluating a vendor contract or partnership risk, what should managers verify?',
        options: [
          'Service levels, data privacy terms, termination clauses, and total cost obligations',
          'Only the font used in the PDF',
          'Whether competitors use a similar logo',
          'Nothing beyond verbal assurances',
        ],
        correctIndex: 0,
        explanation: 'Reviewing SLAs, privacy safeguards, costs, and exit terms protects organizational continuity.',
        source: 'COSO Risk Framework',
      },
      {
        id: 'q-bf-24',
        prompt: 'Why does the Rule of 72 help estimate compound growth?',
        options: [
          'Dividing 72 by an annual percentage rate approximates how many years it takes an amount to double',
          'It calculates quarterly sales tax',
          'It measures payroll overtime',
          'It caps credit card fees',
        ],
        correctIndex: 0,
        explanation: 'For example, at 8% annual compound return, money roughly doubles in 72 ÷ 8 = 9 years.',
        source: 'U.S. SEC Investor.gov',
      },
    ],
  },
  {
    id: 'quiz-cs-python',
    courseId: 'course-cs-python',
    track: 'computer-science',
    title: 'Computer Science & Python Assessment',
    passingScore: 70,
    published: true,
    questions: [
      {
        id: 'q-cp-1',
        prompt: 'What is the average-case lookup time complexity of retrieving a key in a Python `dict` (hash table)?',
        options: ['O(n²)', 'O(n)', 'O(1)', 'O(log n)'],
        correctIndex: 2,
        explanation: 'Python dictionaries hash keys to memory buckets, achieving O(1) average lookup complexity.',
        source: 'Python Software Foundation — TimeComplexity Wiki',
      },
      {
        id: 'q-cp-2',
        prompt: 'Which Python keyword declares a named reusable function?',
        options: ['func', 'def', 'function', 'proc'],
        correctIndex: 1,
        explanation: 'Python functions are declared using `def name(parameters):`.',
        source: 'Python 3 Official Documentation',
      },
      {
        id: 'q-cp-3',
        prompt: 'Why should `evaluate_score(scores)` check `if not scores:` before dividing by `len(scores)`?',
        options: [
          'Dividing by zero raises a `ZeroDivisionError` crash on empty lists',
          'Python forbids lists with fewer than 5 items',
          'It converts floats into booleans',
          'It doubles CPU speed',
        ],
        correctIndex: 0,
        explanation: 'Calling `sum([]) / len([])` attempts `0 / 0`, raising a `ZeroDivisionError` exception.',
        source: 'Python 3 Official Documentation',
      },
      {
        id: 'q-cp-4',
        prompt: 'What does "problem decomposition" mean in computational thinking?',
        options: [
          'Breaking a large problem into smaller, focused, solvable sub-problems',
          'Removing all comments from code',
          'Compressing images into JPEGs',
          'Writing everything in a single 1,000-line loop',
        ],
        correctIndex: 0,
        explanation: 'Decomposition splits complexity into smaller modular functions that are easier to verify and maintain.',
        source: 'ACM K-12 Computer Science Framework',
      },
      {
        id: 'q-cp-5',
        prompt: 'How many bits make up one standard byte?',
        options: ['4 bits', '8 bits', '16 bits', '64 bits'],
        correctIndex: 1,
        explanation: 'A standard byte consists of 8 binary bits, representing 2^8 = 256 possible values (0–255).',
        source: 'IEEE Computer Society',
      },
      {
        id: 'q-cp-6',
        prompt: 'Which time complexity describes Binary Search on a sorted list of `n` elements?',
        options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
        correctIndex: 1,
        explanation: 'Binary Search halves the candidate range at each step, finishing in at most log2(n) comparisons.',
        source: 'MIT OpenCourseWare 6.006',
      },
      {
        id: 'q-cp-7',
        prompt: 'What prerequisite must hold true before running Binary Search on a collection?',
        options: [
          'The collection must be sorted',
          'Every element must be negative',
          'The list length must be a prime number',
          'Items must be stored in an unsorted set',
        ],
        correctIndex: 0,
        explanation: 'Binary Search relies on sorted ordering to eliminate half of the remaining range on each comparison.',
        source: 'MIT OpenCourseWare 6.006',
      },
      {
        id: 'q-cp-8',
        prompt: 'In Python, what is the output of `len([10, 20, 30, 40])`?',
        options: ['3', '4', '40', '100'],
        correctIndex: 1,
        explanation: '`len()` returns the count of elements in the sequence, which is 4.',
        source: 'Python 3 Official Documentation',
      },
      {
        id: 'q-cp-9',
        prompt: 'What is the index of the first element in a Python `list`?',
        options: ['-1', '0', '1', '2'],
        correctIndex: 1,
        explanation: 'Python uses zero-based indexing, so `items[0]` retrieves the first element.',
        source: 'Python 3 Official Documentation',
      },
      {
        id: 'q-cp-10',
        prompt: 'Which Python data structure automatically enforces uniqueness of elements and supports O(1) average membership checks (`x in s`)?',
        options: ['list', 'set', 'tuple', 'str'],
        correctIndex: 1,
        explanation: 'A Python `set` is a hash-table collection of unique hashable values with O(1) average `in` checks.',
        source: 'Python Software Foundation — Data Structures',
      },
      {
        id: 'q-cp-11',
        prompt: 'What is the difference between `=` and `==` in Python?',
        options: [
          '`=` assigns a value to a variable; `==` checks equality between two values',
          'Both assign variables identically',
          '`==` imports a module',
          '`=` divides numbers',
        ],
        correctIndex: 0,
        explanation: 'Single `=` is assignment, whereas `==` is the equality comparison operator returning `True` or `False`.',
        source: 'Python 3 Official Documentation',
      },
      {
        id: 'q-cp-12',
        prompt: 'What does `range(5)` yield in a Python `for i in range(5):` loop?',
        options: ['1, 2, 3, 4, 5', '0, 1, 2, 3, 4', '0, 1, 2, 3, 4, 5', '5 only'],
        correctIndex: 1,
        explanation: '`range(5)` generates integers starting at 0 up to—but excluding—5.',
        source: 'Python 3 Official Documentation',
      },
      {
        id: 'q-cp-13',
        prompt: 'What does PEP 8 standardize in the Python ecosystem?',
        options: [
          'Official code style and readability conventions for Python',
          'TCP network packet encryption',
          'HTML tag colors',
          'SQL database licensing',
        ],
        correctIndex: 0,
        explanation: 'PEP 8 is Python’s official Style Guide covering indentation, naming (`snake_case`), and clean formatting.',
        source: 'Python PEP 8 Style Guide',
      },
      {
        id: 'q-cp-14',
        prompt: 'Why is `O(n²)` quadratic complexity risky for large datasets (say n = 1,000,000)?',
        options: [
          'Operations grow proportionally to n squared (10^12 steps), causing severe slowdowns',
          'It uses 0 bytes of RAM',
          'Python forbids nested loops above 10 lines',
          'It runs faster than O(1)',
        ],
        correctIndex: 0,
        explanation: 'Quadratic growth explodes rapidly as `n` grows; replacing nested linear scans with a dict/set often lowers O(n²) to O(n).',
        source: 'MIT OpenCourseWare 6.006',
      },
      {
        id: 'q-cp-15',
        prompt: 'What does "abstraction" help software engineers accomplish?',
        options: [
          'Hide low-level implementation details behind clean, understandable interfaces',
          'Delete error handling',
          'Mix HTML inside machine assembly',
          'Hardcode passwords in UI files',
        ],
        correctIndex: 0,
        explanation: 'Abstraction isolates complexity so callers interact with clean function/module contracts.',
        source: 'ACM K-12 CS Framework',
      },
      {
        id: 'q-cp-16',
        prompt: 'Which Python exception occurs when accessing a dictionary key that does not exist via `my_dict["missing"]`?',
        options: ['ZeroDivisionError', 'KeyError', 'SyntaxError', 'IndentationError'],
        correctIndex: 1,
        explanation: 'Bracket lookup raises `KeyError` if absent; `.get("missing", default)` safely returns a fallback.',
        source: 'Python 3 Official Documentation',
      },
      {
        id: 'q-cp-17',
        prompt: 'What is the main difference between a Python `list` and a `tuple`?',
        options: [
          'Lists are mutable (modifiable); tuples are immutable after creation',
          'Tuples can only hold booleans',
          'Lists cannot contain numbers',
          'Tuples run 100x slower than networks',
        ],
        correctIndex: 0,
        explanation: 'Lists allow `.append()` and in-place mutation, while tuples are fixed-length immutable sequences.',
        source: 'Python 3 Official Documentation',
      },
      {
        id: 'q-cp-18',
        prompt: 'In an `if / elif / else` chain, how many branches execute for a single evaluation?',
        options: [
          'At most one branch — the first condition that evaluates to True (or `else`)',
          'All matching branches simultaneously',
          'Zero branches always',
          'Two random branches',
        ],
        correctIndex: 0,
        explanation: 'Python skips remaining `elif` and `else` blocks once a prior condition matches.',
        source: 'Python 3 Official Documentation',
      },
      {
        id: 'q-cp-19',
        prompt: 'What does a Stack data structure follow?',
        options: ['LIFO (Last-In, First-Out)', 'FIFO (First-In, First-Out)', 'Random-access hashing', 'Alphabetical sorting'],
        correctIndex: 0,
        explanation: 'A stack pushes and pops from the same top end (LIFO), used in function call stacks and undo histories.',
        source: 'MIT OpenCourseWare 6.006',
      },
      {
        id: 'q-cp-20',
        prompt: 'What does a Queue data structure follow?',
        options: ['LIFO (Last-In, First-Out)', 'FIFO (First-In, First-Out)', 'Binary tree rotation', 'Constant division'],
        correctIndex: 1,
        explanation: 'A queue processes items in order of arrival (FIFO), used in task scheduling and breadth-first search.',
        source: 'MIT OpenCourseWare 6.006',
      },
      {
        id: 'q-cp-21',
        prompt: 'Which character encoding standard is universally used on the modern web to represent all languages and symbols?',
        options: ['UTF-8 (Unicode)', 'Morse code', 'EBCDIC-only', 'Hex-4'],
        correctIndex: 0,
        explanation: 'UTF-8 encodes all Unicode code points compatibly with ASCII and dominates web standards.',
        source: 'Unicode Consortium / W3C',
      },
      {
        id: 'q-cp-22',
        prompt: 'What happens if a Python function reaches its end without executing a `return` statement?',
        options: ['It implicitly returns `None`', 'It throws a RuntimeError', 'It returns `0`', 'It deletes local files'],
        correctIndex: 0,
        explanation: 'Functions without an explicit `return value` return `None`.',
        source: 'Python 3 Official Documentation',
      },
      {
        id: 'q-cp-23',
        prompt: 'Why is writing unit tests for edge cases valuable in software careers?',
        options: [
          'Automated tests catch regressions and boundary bugs early before code reaches users',
          'Unit tests replace the compiler',
          'Testing removes the need to read requirements',
          'Tests only run once per decade',
        ],
        correctIndex: 0,
        explanation: 'Unit tests verify function contracts across normal and edge-case inputs automatically.',
        source: 'ACM Software Engineering Body of Knowledge',
      },
      {
        id: 'q-cp-24',
        prompt: 'Which computing role specializes in protecting applications, networks, and data from unauthorized access?',
        options: ['Cybersecurity Engineer / Analyst', 'Typography Illustrator', 'Audio Mastering Tech', 'Print Press Operator'],
        correctIndex: 0,
        explanation: 'Cybersecurity engineers audit authentication, cryptography, access control, and threat defense.',
        source: 'U.S. Bureau of Labor Statistics (BLS)',
      },
    ],
  },
  {
    id: 'quiz-cs-web',
    courseId: 'course-cs-web',
    track: 'computer-science',
    title: 'Web Development (HTML, CSS & JS) Assessment',
    passingScore: 70,
    published: true,
    questions: [
      {
        id: 'q-cw-1',
        prompt: 'Why should interactive UI actions use `<button>` rather than a clickable `<div>`?',
        options: [
          '`<button>` provides built-in keyboard focus, Enter/Space activation, and assistive role semantics',
          '`<div>` cannot hold text',
          '`<button>` automatically writes SQL queries',
          'CSS ignores `<div>` margins',
        ],
        correctIndex: 0,
        explanation: 'Native `<button>` elements guarantee keyboard accessibility and screen-reader semantics out of the box.',
        source: 'MDN Web Docs & W3C WCAG 2.2',
      },
      {
        id: 'q-cw-2',
        prompt: 'Which JavaScript array method returns a new array keeping only items that satisfy a condition?',
        options: ['.sort()', '.filter()', '.push()', '.join()'],
        correctIndex: 1,
        explanation: '`.filter(fn)` constructs a fresh array of elements where `fn(item)` returns truthy.',
        source: 'MDN Web Docs — Array.prototype.filter',
      },
      {
        id: 'q-cw-3',
        prompt: 'Which JavaScript array method transforms every item 1-to-1 into a new array of equal length?',
        options: ['.map()', '.pop()', '.slice()', '.includes()'],
        correctIndex: 0,
        explanation: '`.map(fn)` applies `fn` to each element and returns a new transformed array without mutating the original.',
        source: 'MDN Web Docs — Array.prototype.map',
      },
      {
        id: 'q-cw-4',
        prompt: 'What is the primary purpose of semantic HTML landmarks like `<header>`, `<main>`, `<nav>`, and `<footer>`?',
        options: [
          'They map document regions clearly for screen readers, keyboard users, and search engines',
          'They encrypt HTTPS certificates',
          'They eliminate CSS stylesheets',
          'They disable mobile scaling',
        ],
        correctIndex: 0,
        explanation: 'Landmarks allow assistive technology users to navigate straight to main content or navigation.',
        source: 'MDN Web Docs / WAI-ARIA Landmarks',
      },
      {
        id: 'q-cw-5',
        prompt: 'What does `Math.round((completed / total) * 100)` return when `completed = 3` and `total = 4`?',
        options: ['50', '75', '80', '100'],
        correctIndex: 1,
        explanation: '(3 / 4) * 100 = 75, and Math.round(75) = 75.',
        source: 'ECMA-262 Specification',
      },
      {
        id: 'q-cw-6',
        prompt: 'Under W3C WCAG 2.2 Level AA, what is the minimum contrast ratio required for normal body text?',
        options: ['1.5:1', '2.0:1', '4.5:1', '12.0:1'],
        correctIndex: 2,
        explanation: 'WCAG 2.2 AA mandates at least 4.5:1 contrast for normal-size text (and 3:1 for large text).',
        source: 'W3C Web Content Accessibility Guidelines (WCAG 2.2)',
      },
      {
        id: 'q-cw-7',
        prompt: 'Why is setting `box-sizing: border-box;` widely recommended in CSS?',
        options: [
          'Width and height include padding and border, preventing unexpected overflow',
          'It deletes element borders automatically',
          'It centers every page vertically',
          'It turns Flexbox into Grid',
        ],
        correctIndex: 0,
        explanation: 'With `border-box`, declared dimensions include content, padding, and borders predictably.',
        source: 'MDN Web Docs — CSS Box Model',
      },
      {
        id: 'q-cw-8',
        prompt: 'What is the main layout distinction between CSS Flexbox and CSS Grid?',
        options: [
          'Flexbox aligns items primarily along one dimension (row or column); Grid manages two dimensions (rows and columns simultaneously)',
          'Flexbox works only in Safari',
          'Grid cannot wrap items',
          'Flexbox replaces HTML tags',
        ],
        correctIndex: 0,
        explanation: 'Flexbox excels at 1D distribution along an axis, while Grid orchestrates 2D row/column tracks.',
        source: 'MDN Web Docs — CSS Grid & Flexbox',
      },
      {
        id: 'q-cw-9',
        prompt: 'Why should untrusted user text be rendered using `element.textContent` instead of `element.innerHTML`?',
        options: [
          '`textContent` treats input as plain text and prevents Cross-Site Scripting (XSS) execution',
          '`innerHTML` cannot render English letters',
          '`textContent` compiles TypeScript faster',
          '`innerHTML` only works on `<button>` tags',
        ],
        correctIndex: 0,
        explanation: 'OWASP warns that `innerHTML` parses HTML/scripts from untrusted strings, creating XSS flaws.',
        source: 'OWASP XSS Prevention Cheat Sheet',
      },
      {
        id: 'q-cw-10',
        prompt: 'In JavaScript, what is the difference between `===` and `==`?',
        options: [
          '`===` checks both value and type without implicit type coercion; `==` coerces types',
          '`==` checks types strictly; `===` ignores types',
          'Both behave identically in every case',
          '`===` only compares strings',
        ],
        correctIndex: 0,
        explanation: 'Strict equality (`===`) prevents subtle coercion bugs like `0 == ""` evaluating to true.',
        source: 'MDN Web Docs — Equality Comparisons',
      },
      {
        id: 'q-cw-11',
        prompt: 'Which HTML attribute ensures screen readers can announce the purpose of an icon-only button?',
        options: ['aria-label', 'data-color', 'tabindex="-5"', 'class="icon"'],
        correctIndex: 0,
        explanation: '`aria-label` supplies an accessible text name when visible button text is absent.',
        source: 'W3C WAI-ARIA Specification',
      },
      {
        id: 'q-cw-12',
        prompt: 'When an `<a href="..." target="_blank">` link opens an external website in a new tab, why include `rel="noopener noreferrer"`?',
        options: [
          'To prevent the new page from accessing `window.opener` and avoid leaking referrer headers',
          'To block CSS styling on the new tab',
          'To force downloads instead of opening tabs',
          'To make text bold',
        ],
        correctIndex: 0,
        explanation: '`noopener noreferrer` closes reverse-tabnabbing security risks and protects user referrer privacy.',
        source: 'OWASP HTML5 Security & MDN Web Docs',
      },
      {
        id: 'q-cw-13',
        prompt: 'Which HTTP status code indicates the client is not authenticated (missing/invalid credentials)?',
        options: ['200', '201', '401', '404'],
        correctIndex: 2,
        explanation: 'HTTP 401 Unauthorized signals missing or invalid authentication credentials.',
        source: 'MDN Web Docs — HTTP Status Codes',
      },
      {
        id: 'q-cw-14',
        prompt: 'Which HTTP status code means the client is authenticated, but lacks permission for that action?',
        options: ['403 Forbidden', '200 OK', '302 Found', '502 Bad Gateway'],
        correctIndex: 0,
        explanation: 'HTTP 403 Forbidden signifies authenticated access denied due to insufficient authorization/role.',
        source: 'MDN Web Docs — HTTP Status Codes',
      },
      {
        id: 'q-cw-15',
        prompt: 'What does `HTTP 429 Too Many Requests` communicate?',
        options: [
          'Rate limiting has been triggered because too many requests arrived in a short window',
          'The page was created successfully',
          'A CSS file is empty',
          'Browser dark mode is active',
        ],
        correctIndex: 0,
        explanation: '429 enforces API rate limits against brute-force or automated flooding.',
        source: 'MDN Web Docs — HTTP 429',
      },
      {
        id: 'q-cw-16',
        prompt: 'Why should `<label htmlFor="email">` always be paired with `<input id="email">` in HTML forms?',
        options: [
          'Screen readers announce the field label and clicking the label focuses the input reliably',
          'Browsers refuse to render inputs without labels',
          'It encrypts the form field automatically',
          'It disables autocomplete',
        ],
        correctIndex: 0,
        explanation: 'Explicit `for`/`id` association boosts both accessibility and clickable target usability.',
        source: 'MDN Web Docs — HTML label',
      },
      {
        id: 'q-cw-17',
        prompt: 'In JavaScript, why should `const` be preferred over `var` for bindings that are not reassigned?',
        options: [
          '`const` is block-scoped and prevents accidental reassignment, unlike function-scoped hoisted `var`',
          '`const` stores values permanently on disk',
          '`var` cannot hold numbers',
          '`const` skips browser memory allocation',
        ],
        correctIndex: 0,
        explanation: 'Block-scoped `const` and `let` avoid hoisting surprises and accidental mutation bugs.',
        source: 'ECMA-262 / MDN Web Docs',
      },
      {
        id: 'q-cw-18',
        prompt: 'Which HTML element is most semantically accurate for a self-contained course card or news post?',
        options: ['<article>', '<span>', '<br>', '<hr>'],
        correctIndex: 0,
        explanation: '`<article>` denotes an independent, self-contained composition such as a card or post.',
        source: 'MDN Web Docs — HTML article',
      },
      {
        id: 'q-cw-19',
        prompt: 'Why must quiz grading and permission checks always execute on the server rather than only in frontend JavaScript?',
        options: [
          'Browser code and requests can be inspected or modified by anyone using DevTools',
          'Browsers cannot compute percentages',
          'JavaScript runs only on printers',
          'CSS hides server errors',
        ],
        correctIndex: 0,
        explanation: 'OWASP stresses server-side enforcement because client UI controls can always be bypassed directly over HTTP.',
        source: 'OWASP API Security Top 10',
      },
      {
        id: 'q-cw-20',
        prompt: 'What does `alt` text on an informative `<img>` element provide?',
        options: [
          'A concise text equivalent read aloud by screen readers and shown if the image fails to load',
          'Automatic JPEG compression',
          'Higher monitor brightness',
          'JavaScript event binding',
        ],
        correctIndex: 0,
        explanation: 'Meaningful `alt` descriptions ensure visual content remains accessible to blind and low-vision users.',
        source: 'W3C WCAG 2.2 — Non-text Content',
      },
      {
        id: 'q-cw-21',
        prompt: 'Which CSS property adds space *inside* an element’s border around its content?',
        options: ['padding', 'margin', 'z-index', 'opacity'],
        correctIndex: 0,
        explanation: 'Padding spaces content inside the border; margin creates outer space outside the border.',
        source: 'MDN Web Docs — CSS Box Model',
      },
      {
        id: 'q-cw-22',
        prompt: 'When calling `fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })`, what does `JSON.stringify` do?',
        options: [
          'Serializes a JavaScript object into a JSON text payload for HTTP transmission',
          'Parses HTML into CSS',
          'Signs an OAuth certificate',
          'Clears browser cookies',
        ],
        correctIndex: 0,
        explanation: 'HTTP request bodies send serialized strings/bytes; `JSON.stringify` converts objects to standard JSON.',
        source: 'MDN Web Docs — JSON.stringify',
      },
      {
        id: 'q-cw-23',
        prompt: 'What is the role of the `<meta name="viewport" content="width=device-width, initial-scale=1.0">` tag?',
        options: [
          'Instructs mobile browsers to match layout width to the device screen rather than zooming out a tiny desktop page',
          'Disables dark mode',
          'Enables WebSockets',
          'Blocks search engine indexing',
        ],
        correctIndex: 0,
        explanation: 'Proper viewport metadata is essential for responsive mobile layouts.',
        source: 'MDN Web Docs — Viewport Meta Tag',
      },
      {
        id: 'q-cw-24',
        prompt: 'Which JavaScript array method reduces an array of numbers into a single total sum?',
        options: ['.reduce()', '.reverse()', '.includes()', '.concat()'],
        correctIndex: 0,
        explanation: '`.reduce((acc, n) => acc + n, 0)` accumulates elements into one combined output value.',
        source: 'MDN Web Docs — Array.prototype.reduce',
      },
    ],
  },
];

export const SEED_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'ann-1',
    title: 'Welcome to the Official LifeVika Platform',
    body: 'Complete one free enrollment form to access Board-of-Education-aligned courses across Healthcare, Business, and Computer Science—featuring 20 career-ready lessons (45–60 min each) per course and cited 20-question quizzes.',
    category: 'Platform',
    createdAt: '2026-11-01T14:00:00.000Z',
    authorName: 'LifeVika Curriculum Team',
  },
  {
    id: 'ann-2',
    title: 'Sign In Using Your Email or Numeric Student ID',
    body: 'Members can now sign in with either their registered email address or unique numeric Student ID using the same password.',
    category: 'Program',
    createdAt: '2026-11-10T16:30:00.000Z',
    authorName: 'Platform Engineering',
  },
  {
    id: 'ann-3',
    title: '20-Lesson Mastery, Coding Exams & Printable Certificates',
    body: 'Complete all 20 lessons in a course, pass all 20 separate 20-question lesson quizzes (75%+), pass the 20-question Mastery Exam (70%+), and—in coding courses—pass Admin Coding Exam grading to unlock printable PDF certificates.',
    category: 'Event',
    createdAt: '2026-11-18T12:00:00.000Z',
    authorName: 'LifeVika Admissions',
  },
];

export const SEED_CERTIFICATES: Certificate[] = [];

const ALUMNI_USER_ID = 'u-alumni-2026418';
const ALUMNI_MEMBER_NUMBER = '2026418';
const ALUMNI_CERT_ID = 'LVK-2026-418920';
const ALUMNI_DEFAULT_SALT = '956cf974d5fa11f6d0abe610a7a83dd8';
const ALUMNI_DEFAULT_HASH =
  '85637c138965a8c998e3a6cebca3cf9fec1e1c8351077cb9237f2c830ed5b6025de9b3d6d765f95b98354f863cb15974914a2aecc531f49335320d85f1d8dab4';

function buildSeededAttempt(params: {
  id: string;
  userId: string;
  quiz: Quiz;
  courseId: string;
  missIndex: number | null;
  submittedAt: string;
}): QuizAttempt {
  const { id, userId, quiz, courseId, missIndex, submittedAt } = params;
  const subset = quiz.questions.slice(0, 20);
  const answers: number[] = [];
  let correctCount = 0;
  const breakdown: QuizQuestionBreakdown[] = subset.map((q, idx) => {
    const isMissed = missIndex !== null && idx === missIndex && q.options.length > 1;
    const selectedIndex = isMissed ? (q.correctIndex + 1) % q.options.length : q.correctIndex;
    const isCorrect = selectedIndex === q.correctIndex;
    if (isCorrect) correctCount += 1;
    answers.push(selectedIndex);
    return {
      questionId: q.id,
      prompt: q.prompt,
      options: q.options,
      selectedIndex,
      correctIndex: q.correctIndex,
      isCorrect,
      explanation: q.explanation,
      source: q.source,
    };
  });
  const totalCount = subset.length;
  const scorePercent = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
  return {
    id,
    userId,
    quizId: quiz.id,
    quizTitle: quiz.title,
    courseId,
    scope: quiz.scope || 'course',
    lessonId: quiz.lessonId,
    lessonTitle: quiz.lessonTitle,
    scorePercent,
    correctCount,
    totalCount,
    passed: scorePercent >= quiz.passingScore,
    invalidated: false,
    answers,
    breakdown,
    submittedAt,
  };
}

export function ensureGraduatedMemberSeed(state: DatabaseState): boolean {
  if (state.users.some((u) => u.id === ALUMNI_USER_ID)) {
    return false;
  }

  const envEmail = process.env.PREVIEW_MEMBER_EMAIL?.trim().toLowerCase();
  const email = envEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(envEmail) ? envEmail : 'maya.patel@lifevika.org';
  if (state.users.some((u) => u.email.toLowerCase() === email)) {
    return false;
  }

  const envPassword = process.env.PREVIEW_MEMBER_PASSWORD?.trim() || '';
  let salt = ALUMNI_DEFAULT_SALT;
  let passwordHash = ALUMNI_DEFAULT_HASH;
  if (envPassword.length >= 8) {
    salt = crypto.randomBytes(16).toString('hex');
    passwordHash = crypto.scryptSync(envPassword, salt, 64).toString('hex');
  }

  const hcCourse = state.courses.find((c) => c.id === 'course-hc-fundamentals');
  const hcQuiz = state.quizzes.find((q) => q.id === 'quiz-hc-fundamentals');
  if (!hcCourse || !hcQuiz) {
    return false;
  }

  const recipientName = 'Maya Patel';
  const userRecord: UserRecord = {
    id: ALUMNI_USER_ID,
    memberNumber: ALUMNI_MEMBER_NUMBER,
    name: recipientName,
    email,
    passwordHash,
    salt,
    hasCustomPassword: true,
    role: 'student',
    permissions: [],
    accountStatus: 'active',
    schoolName: 'Oakridge Health Sciences Academy',
    trackInterest: 'healthcare',
    selectedSections: ['healthcare'],
    dismissedAnnouncementIds: [],
    bio: 'Healthcare Fundamentals & Clinical Systems graduate.',
    createdAt: '2026-10-12T15:00:00.000Z',
    updatedAt: '2026-11-24T16:30:00.000Z',
  };
  state.users.push(userRecord);
  if (!state.usedMemberNumbers.includes(ALUMNI_MEMBER_NUMBER)) {
    state.usedMemberNumbers.push(ALUMNI_MEMBER_NUMBER);
  }

  const allLessonIds = hcCourse.lessons.map((l) => l.id);
  const existingEnrollment = state.enrollments.find(
    (e) => e.userId === ALUMNI_USER_ID && e.courseId === hcCourse.id,
  );
  if (!existingEnrollment) {
    const enrollment: Enrollment = {
      id: 'enr-hc-2026418',
      userId: ALUMNI_USER_ID,
      courseId: hcCourse.id,
      enrolledAt: '2026-10-12T15:15:00.000Z',
      completedLessonIds: allLessonIds,
      completedLessonQuizIds: allLessonIds,
      completedCodingIds: [],
      lastAccessedAt: '2026-11-24T16:28:00.000Z',
    };
    state.enrollments.push(enrollment);
  }

  const seededAttempts: QuizAttempt[] = [
    buildSeededAttempt({
      id: 'qa-hc-mastery-2026418',
      userId: ALUMNI_USER_ID,
      quiz: hcQuiz,
      courseId: hcCourse.id,
      missIndex: 11,
      submittedAt: '2026-11-24T16:29:00.000Z',
    }),
  ];

  const sampleLessonIndices = [
    { index: 19, missIndex: null, submittedAt: '2026-11-23T18:10:00.000Z' },
    { index: 9, missIndex: 4, submittedAt: '2026-11-16T17:45:00.000Z' },
    { index: 0, missIndex: 7, submittedAt: '2026-10-14T19:20:00.000Z' },
  ];
  for (const spec of sampleLessonIndices) {
    const lesson = hcCourse.lessons[spec.index];
    if (!lesson) continue;
    const lessonQuiz = getLessonQuiz(hcCourse, lesson);
    seededAttempts.push(
      buildSeededAttempt({
        id: `qa-hc-${lesson.id}-2026418`,
        userId: ALUMNI_USER_ID,
        quiz: lessonQuiz,
        courseId: hcCourse.id,
        missIndex: spec.missIndex,
        submittedAt: spec.submittedAt,
      }),
    );
  }

  for (const att of seededAttempts) {
    if (!state.quizAttempts.some((existing) => existing.id === att.id)) {
      state.quizAttempts.push(att);
    }
  }

  if (!state.certificates.some((c) => c.id === ALUMNI_CERT_ID)) {
    const cert: Certificate = {
      id: ALUMNI_CERT_ID,
      userId: ALUMNI_USER_ID,
      memberNumber: ALUMNI_MEMBER_NUMBER,
      recipientName,
      recipientEmail: email,
      courseId: hcCourse.id,
      courseTitle: hcCourse.title,
      track: hcCourse.track,
      quizScorePercent: 95,
      issuedAt: '2026-11-24T16:30:00.000Z',
      status: 'active',
    };
    state.certificates.unshift(cert);
  }

  return true;
}

export function createInitialDatabaseState(): DatabaseState {
  const state: DatabaseState = {
    users: [],
    usedMemberNumbers: [],
    staffAccounts: [],
    adminCredential: structuredClone(DEFAULT_ADMIN_CREDENTIAL),
    passwordResets: [],
    courses: structuredClone(SEED_COURSES),
    quizzes: structuredClone(SEED_QUIZZES),
    enrollments: [],
    codingSubmissions: [],
    quizAttempts: [],
    quizLocks: [],
    flashcardReviews: [],
    certificates: structuredClone(SEED_CERTIFICATES),
    announcements: structuredClone(SEED_ANNOUNCEMENTS),
    contactSubmissions: [],
    auditLogs: [],
  };
  ensureGraduatedMemberSeed(state);
  return state;
}
