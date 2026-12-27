import type { Lesson } from './types.ts';

export const SUPPLEMENTAL_LESSONS_BY_COURSE: Record<string, Lesson[]> = {
  'course-hc-fundamentals': [
    {
      id: 'les-hc-4',
      title: 'Clinical Communication & SBAR Structured Handoffs',
      durationMinutes: 50,
      summary: 'Using SBAR, teach-back, and active listening to prevent transition errors in clinical and school health settings.',
      contentSections: [
        {
          heading: 'SBAR Framework Across Care Transitions',
          body: 'Communication failures are a leading contributor to sentinel adverse events in hospitals. SBAR standardizes high-stakes clinical reporting into four concise blocks: Situation (who you are calling about and the immediate problem), Background (pertinent history, allergies, medications, and baseline vitals), Assessment (vital sign trends, physical observations, and clinician impression), and Recommendation (exact action requested and urgency).',
          keyTakeaway: 'Always pair Background facts with current Assessment vitals and a clear Recommendation when escalating care.',
          source: 'The Joint Commission & Agency for Healthcare Research and Quality (AHRQ) TeamSTEPPS',
        },
        {
          heading: 'Teach-Back Method & Health Literacy',
          body: 'Roughly one-third of U.S. adults face difficulty interpreting complex medical instructions. Using the AHRQ Teach-Back method ("I want to make sure I explained this medication schedule clearly—could you walk me through how you will take it at home?") confirms comprehension without blaming the patient.',
          source: 'AHRQ Health Literacy Universal Precautions Toolkit',
        },
      ],
    },
    {
      id: 'les-hc-5',
      title: 'Chain of Infection & OSHA Bloodborne Pathogens Safety',
      durationMinutes: 55,
      summary: 'Breaking the six links of infection transmission and applying OSHA Standard Precautions and PPE donning/doffing.',
      contentSections: [
        {
          heading: 'Breaking the Six-Link Chain of Infection',
          body: 'Every healthcare-associated infection follows six sequential links: Infectious Agent, Reservoir, Portal of Exit, Mode of Transmission (contact, droplet, airborne, vector), Portal of Entry, and Susceptible Host. Hand hygiene, surface disinfection, isolation precautions, and immunization interrupt transmission before a vulnerable patient is exposed.',
          keyTakeaway: 'Alcohol-based hand rub or soap-and-water handwashing breaks both direct and indirect contact transmission.',
          source: 'Centers for Disease Control and Prevention (CDC) — Principles of Epidemiology',
        },
        {
          heading: 'OSHA Standard 1910.1030 & PPE Sequencing',
          body: 'OSHA Bloodborne Pathogens regulations mandate engineering controls (safety-engineered sharps, sharps containers), Hepatitis B vaccination access for exposed workers, and safe PPE removal (doffing gloves and gown first before removing eye protection and mask) to avoid self-contamination.',
          source: 'U.S. Occupational Safety and Health Administration (OSHA) 29 CFR 1910.1030',
        },
      ],
    },
    {
      id: 'les-hc-6',
      title: 'Clinical Triage & Emergency Red-Flag Recognition',
      durationMinutes: 50,
      summary: 'Differentiating ESI acuity levels and recognizing stroke (BE-FAST), sepsis, and anaphylaxis emergencies.',
      contentSections: [
        {
          heading: 'Emergency Severity Index (ESI) Triage Logic',
          body: 'Emergency departments prioritize care by life-threat acuity rather than arrival order. ESI Level 1 requires immediate life-saving intervention (cardiac arrest, severe respiratory distress); Level 2 covers high-risk instability, chest pain, or stroke symptoms; Levels 3–5 estimate anticipated diagnostic and treatment resources.',
          keyTakeaway: 'Triage evaluates airway, breathing, circulation, and neurological stability before administrative intake.',
          source: 'AHRQ Emergency Severity Index (ESI) Implementation Handbook',
        },
        {
          heading: 'Recognizing Stroke (BE-FAST) & Sepsis Warning Signs',
          body: 'Time-critical emergencies demand rapid escalation: Balance loss, Eyes/vision changes, Facial droop, Arm weakness, and Speech slurring trigger immediate stroke activation (Time to call 911). Rising heart rate, fever or hypothermia, tachypnea, and confusion point toward possible sepsis.',
          source: 'American Stroke Association & Surviving Sepsis Campaign Guidelines',
        },
      ],
    },
    {
      id: 'les-hc-7',
      title: 'Electronic Health Records (EHR) & Clinical Documentation',
      durationMinutes: 45,
      summary: 'Charting objective SOAP notes, avoiding copy-forward pitfalls, and maintaining audit-compliant clinical records.',
      contentSections: [
        {
          heading: 'SOAP Note Architecture',
          body: 'Clinicians structure progress notes using SOAP: Subjective (patient’s reported symptoms in their own words), Objective (measurable vitals, physical exam findings, lab values), Assessment (clinical synthesis and differential diagnosis), and Plan (diagnostics, therapies, education, follow-up).',
          keyTakeaway: 'Keep Subjective patient quotes strictly distinct from Objective measured findings.',
          source: 'NIH National Library of Medicine (StatPearls — SOAP Notes)',
        },
        {
          heading: 'EHR Integrity & Audit Logs',
          body: 'Under the HITECH Act and HIPAA Security Rule, every EHR view, edit, and timestamp is permanently logged. Accurate late entries must be labeled as addenda rather than altering historical notes.',
          source: 'Office of the National Coordinator for Health Information Technology (ONC)',
        },
      ],
    },
    {
      id: 'les-hc-8',
      title: 'Pharmacology Foundations & Safe Medication Administration',
      durationMinutes: 55,
      summary: 'Applying the Rights of Medication Administration, generic vs. brand nomenclature, and clinical dosage math.',
      contentSections: [
        {
          heading: 'The Rights of Safe Medication Verification',
          body: 'Clinical safety checks verify Right Patient (using two independent identifiers such as full name and date of birth), Right Drug, Right Dose, Right Route, Right Time, Right Documentation, and Right Indication/Response. Bar-code medication administration (BCMA) pairs human verification with electronic cross-checks.',
          keyTakeaway: 'Always verify two independent patient identifiers before administering any medication or collecting specimens.',
          source: 'Institute for Safe Medication Practices (ISMP) & The Joint Commission',
        },
        {
          heading: 'Clinical Unit Conversions & Metric Precision',
          body: 'Healthcare dosage calculations standardize around metric units (1 gram = 1,000 milligrams; 1 milligram = 1,000 micrograms; 1 liter = 1,000 milliliters). Using leading zeros (0.5 mg, never .5 mg) and avoiding trailing zeros (5 mg, never 5.0 mg) prevents ten-fold dosing errors.',
          source: 'ISMP List of Error-Prone Abbreviations, Symbols, and Dose Designations',
        },
      ],
    },
    {
      id: 'les-hc-9',
      title: 'Epidemiology, Public Health Metrics & Disease Surveillance',
      durationMinutes: 50,
      summary: 'Interpreting incidence vs. prevalence, herd immunity thresholds, and outbreak investigation curves.',
      contentSections: [
        {
          heading: 'Incidence vs. Prevalence & Mortality Rates',
          body: 'Incidence measures the rate of newly diagnosed cases over a defined time window (reflecting acute transmission risk), whereas prevalence measures total existing cases in a population at a point in time (reflecting overall disease burden).',
          keyTakeaway: 'Incidence tracks new cases; prevalence tracks total active burden in a population.',
          source: 'CDC Principles of Epidemiology in Public Health Practice',
        },
        {
          heading: 'Social Determinants of Health (SDOH)',
          body: 'Healthy People 2030 categorizes non-medical drivers of health outcomes into five domains: healthcare access and quality, neighborhood and built environment, social and community context, economic stability, and education access.',
          source: 'U.S. Department of Health and Human Services — Healthy People 2030',
        },
      ],
    },
    {
      id: 'les-hc-10',
      title: 'Preventive Screening, Immunization & Chronic Care Models',
      durationMinutes: 45,
      summary: 'Distinguishing primary, secondary, and tertiary prevention across lifespan clinical guidelines.',
      contentSections: [
        {
          heading: 'Primary, Secondary & Tertiary Prevention',
          body: 'Primary prevention stops disease before it starts (vaccines, clean water, seatbelt laws, tobacco cessation). Secondary prevention detects asymptomatic early disease via screening (blood pressure checks, mammograms, lipid panels). Tertiary prevention slows complications and restores function after established illness (cardiac rehabilitation, physical therapy).',
          keyTakeaway: 'Secondary prevention identifies disease early through validated screening before severe symptoms appear.',
          source: 'U.S. Preventive Services Task Force (USPSTF) & CDC',
        },
      ],
    },
    {
      id: 'les-hc-11',
      title: 'Pediatric, Geriatric & Lifespan Care Considerations',
      durationMinutes: 50,
      summary: 'Adjusting normal vital baselines, communication styles, and fall/safety risk assessments across age groups.',
      contentSections: [
        {
          heading: 'Age-Specific Vital Sign Baselines',
          body: 'Pediatric physiology runs faster baseline heart and respiratory rates (newborns breathe 30–60 times/min and beat 100–160 bpm) with lower normal systolic blood pressure than adults. Geriatric care monitors polypharmacy risks, orthostatic hypotension, hydration, and atypical infection presentation (such as sudden confusion without fever).',
          keyTakeaway: 'Normal vital ranges differ sharply between infants, children, and adults—always evaluate against age-adjusted baselines.',
          source: 'American Academy of Pediatrics (AAP) & National Institute on Aging (NIH)',
        },
      ],
    },
    {
      id: 'les-hc-12',
      title: 'Diagnostic Laboratories, Imaging & Specimen Integrity',
      durationMinutes: 50,
      summary: 'Understanding CBC, BMP metabolic panels, X-ray vs. CT vs. MRI vs. ultrasound, and chain-of-custody labeling.',
      contentSections: [
        {
          heading: 'Interpreting Foundational Blood Panels & Imaging Modalities',
          body: 'Complete Blood Counts (CBC) assess red blood cells/hemoglobin (oxygen capacity), white blood cells (infection/immune activity), and platelets (clotting). Basic Metabolic Panels (BMP) track electrolytes (sodium, potassium), kidney filtration (BUN/creatinine), and glucose. For imaging, ultrasound and MRI avoid ionizing radiation, whereas X-rays and CT scans use controlled radiation for rapid bone or trauma visualization.',
          keyTakeaway: 'MRI uses strong magnetic fields and radio waves with zero ionizing radiation, requiring strict metallic screening.',
          source: 'NIH MedlinePlus Medical Encyclopedia & Radiological Society of North America (RSNA)',
        },
      ],
    },
    {
      id: 'les-hc-13',
      title: 'Nutrition Science, Hydration & Metabolic Health',
      durationMinutes: 45,
      summary: 'Applying USDA Dietary Guidelines, macronutrient roles, fluid/electrolyte balance, and clinical nutrition therapy.',
      contentSections: [
        {
          heading: 'Evidence-Based Clinical Nutrition Principles',
          body: 'Balanced cellular metabolism depends on macronutrients (carbohydrates for immediate ATP fuel, amino acids/proteins for tissue repair and enzymes, unsaturated lipids for cell membranes and fat-soluble vitamins A/D/E/K) alongside electrolytes like sodium and potassium that regulate nerve conduction and fluid balance.',
          keyTakeaway: 'Sodium and potassium gradients across cell membranes drive nerve action potentials and cardiac rhythm.',
          source: 'USDA & HHS Dietary Guidelines for Americans and NIH Office of Dietary Supplements',
        },
      ],
    },
    {
      id: 'les-hc-14',
      title: 'Behavioral Health, Trauma-Informed Care & Crisis Support',
      durationMinutes: 50,
      summary: 'Recognizing depression/anxiety red flags, de-escalation techniques, and U.S. 988 Suicide & Crisis Lifeline protocols.',
      contentSections: [
        {
          heading: 'Trauma-Informed Communication & Crisis Referral',
          body: 'SAMHSA’s trauma-informed framework rests on safety, trustworthiness, peer support, collaboration, and empowerment. Clinicians and school health teams screen objectively using validated tools like PHQ-9 and GAD-7 and connect individuals in acute emotional distress immediately with trained support via the U.S. 988 Suicide & Crisis Lifeline.',
          keyTakeaway: 'Validating distress calmly and escalating immediately to licensed crisis professionals saves lives.',
          source: 'Substance Abuse and Mental Health Services Administration (SAMHSA) & NIMH',
        },
      ],
    },
    {
      id: 'les-hc-15',
      title: 'Healthcare Economics, Insurance Billing & Value-Based Care',
      durationMinutes: 50,
      summary: 'Understanding deductibles, copays, ICD-10/CPT coding, Medicare/Medicaid, and outcome-driven reimbursement.',
      contentSections: [
        {
          heading: 'Insurance Cost-Sharing & Medical Coding',
          body: 'Health plans share costs via premiums (monthly fee), deductibles (amount paid before coverage starts), copayments (flat visit fee), and coinsurance (percentage split up to an out-of-pocket maximum). Providers submit standardized ICD-10 diagnosis codes and CPT procedure codes to document medical necessity.',
          keyTakeaway: 'Value-based care rewards verified patient outcomes and readmission reductions rather than procedure volume alone.',
          source: 'Centers for Medicare & Medicaid Services (CMS) & Healthcare.gov Glossary',
        },
      ],
    },
    {
      id: 'les-hc-16',
      title: 'Patient Safety Culture, Root Cause Analysis & Error Prevention',
      durationMinutes: 50,
      summary: 'Applying Just Culture, the Swiss Cheese safety model, and Root Cause Analysis (RCA) to system improvement.',
      contentSections: [
        {
          heading: 'Reason’s Swiss Cheese Model & Non-Punitive Reporting',
          body: 'James Reason’s Swiss Cheese model demonstrates that clinical errors rarely come from one person’s mistake; instead, multiple defensive layers (checklists, bar-coding, staffing ratios, double-checks) align holes simultaneously. Root Cause Analysis asks "how did the system allow this?" rather than blaming individuals in good-faith reporting.',
          keyTakeaway: 'Designing forcing functions and checklists prevents predictable human slips from harming patients.',
          source: 'Institute for Healthcare Improvement (IHI) & AHRQ Patient Safety Network',
        },
      ],
    },
    {
      id: 'les-hc-17',
      title: 'Health Informatics, Telehealth & Wearable Biosensors',
      durationMinutes: 45,
      summary: 'Evaluating remote patient monitoring, HL7 FHIR interoperability standards, and clinical decision support.',
      contentSections: [
        {
          heading: 'Interoperability & Telemedicine Standards',
          body: 'Modern care connects outpatient clinics, pharmacies, and home pulse-oximeters through HL7 FHIR APIs while keeping HIPAA encryption, identity verification, and cross-state licensure compliance intact.',
          keyTakeaway: 'Digital health tools supplement—but never replace—rigorous clinical assessment and privacy safeguards.',
          source: 'ONC HealthIT.gov & American Telemedicine Association',
        },
      ],
    },
    {
      id: 'les-hc-18',
      title: 'Global Health Systems & Community Preparedness',
      durationMinutes: 45,
      summary: 'Comparing single-payer, social health insurance, and mixed models alongside emergency preparedness workflows.',
      contentSections: [
        {
          heading: 'Comparative Care Financing & Surge Readiness',
          body: 'WHO evaluates health systems on access, financial protection, quality, and equity. Regardless of funding model, hospitals rehearse Incident Command System (HICS) protocols for mass-casualty surges, supply-chain shortages, and infectious disease containment.',
          keyTakeaway: 'Clear Incident Command roles ensure coordinated triage, staffing, and supplies during community emergencies.',
          source: 'World Health Organization (WHO) & FEMA Hospital Incident Command System',
        },
      ],
    },
    {
      id: 'les-hc-19',
      title: 'Allied Health Careers, Licensure & Clinical Readiness Portfolios',
      durationMinutes: 50,
      summary: 'Mapping educational milestones, certifications (CNA, EMT, RN, PA, MD/DO), and shadowing ethics.',
      contentSections: [
        {
          heading: 'Navigating Clinical Training & Certification Pathways',
          body: 'Students entering healthcare can gain early clinical experience through CNA, EMT-Basic, Medical Assistant, or Phlebotomy credentials while completing pre-requisite biology, chemistry, and anatomy coursework toward BSN/RN, PA-C, PharmD, DPT, MPH, or MD/DO degrees.',
          keyTakeaway: 'Observe scope-of-practice laws strictly at every career stage—never perform skills beyond your credentialed role.',
          source: 'U.S. Bureau of Labor Statistics (BLS) Occupational Outlook Handbook',
        },
      ],
    },
    {
      id: 'les-hc-20',
      title: 'Clinical Synthesis Case Study & Comprehensive Assessment Prep',
      durationMinutes: 60,
      summary: 'Integrating vital signs, SBAR, AHA blood pressure staging, HIPAA, and bioethics across a realistic patient scenario.',
      contentSections: [
        {
          heading: 'End-to-End Case Synthesis for Career Readiness & Quiz Mastery',
          body: 'Suppose a 64-year-old patient arrives with BP 146/92 mmHg (AHA Stage 2 Hypertension), HR 108 bpm (tachycardia), temp 38.4 °C (fever), and SpO2 93%. Applying your full curriculum: stabilize and escalate via SBAR, apply Standard Precautions, respect Informed Consent and Autonomy, protect PHI under HIPAA, and interpret serial trends—giving you direct fluency for your randomized 20-question assessment.',
          keyTakeaway: 'Synthesize vital baselines, safety precautions, documentation, and bioethics before attempting your proctored quiz.',
          source: 'AHA Guidelines, HHS HIPAA, AMA Code of Ethics & AHRQ Patient Safety Compendium',
        },
      ],
    },
  ],
  'course-hc-anatomy': [
    {
      id: 'les-hca-4',
      title: 'Cellular Biology, Organelles & Homeostatic Feedback Loops',
      durationMinutes: 50,
      summary: 'Comparing negative vs. positive feedback loops and key eukaryotic organelle functions.',
      contentSections: [
        {
          heading: 'Negative vs. Positive Feedback Homeostasis',
          body: 'Living systems maintain internal stability (homeostasis) primarily through negative feedback loops—such as insulin secretion lowering elevated blood glucose or sweating cooling core temperature—where a response counteracts the original deviation. Positive feedback amplifies a change toward a decisive endpoint, as seen in oxytocin-driven uterine contractions or platelet clotting cascades.',
          keyTakeaway: 'Negative feedback stabilizes physiological variables like glucose and temperature around a normal setpoint.',
          source: 'OpenStax Anatomy and Physiology 2e — Homeostasis',
        },
      ],
    },
    {
      id: 'les-hca-5',
      title: 'Histology: The Four Primary Tissue Families',
      durationMinutes: 50,
      summary: 'Classifying epithelial, connective, muscle (skeletal, cardiac, smooth), and nervous tissues.',
      contentSections: [
        {
          heading: 'Structure-to-Function Tissue Architecture',
          body: 'Epithelial tissue lines surfaces and glands for protection and absorption; connective tissue (bone, cartilage, tendons, blood, adipose) binds and supports structures; muscle tissue generates force (voluntary striated skeletal, involuntary striated branching cardiac with intercalated discs, involuntary non-striated smooth muscle); and nervous tissue conducts electrical signals via neurons and supportive glia.',
          keyTakeaway: 'Only cardiac muscle contains intercalated discs uniting involuntary striated fibers into a synchronized heart pump.',
          source: 'OpenStax Anatomy and Physiology 2e — Tissue Level of Organization',
        },
      ],
    },
    {
      id: 'les-hca-6',
      title: 'Integumentary System & Wound Healing Terminology',
      durationMinutes: 45,
      summary: 'Epidermis, dermis, hypodermis layers, thermoregulation, and dermatological word roots.',
      contentSections: [
        {
          heading: 'Skin Layers & Protective Physiology',
          body: 'The avascular stratified squamous epidermis resists abrasion and UV radiation (via melanin), the vascular dermis houses sweat glands, hair follicles, collagen, and sensory receptors, and the subcutaneous hypodermis insulates and stores energy. Roots include dermat/o (skin), melan/o (dark pigment), and hidr/o (sweat).',
          keyTakeaway: 'Because the epidermis is avascular, superficial abrasions may not bleed until reaching the vascular dermis.',
          source: 'NIH SEER Training Modules — Integumentary System',
        },
      ],
    },
    {
      id: 'les-hca-7',
      title: 'Skeletal System: Axial vs. Appendicular & Bone Remodeling',
      durationMinutes: 55,
      summary: 'Identifying major bones, joints, osteoblast/osteoclast balance, and orthopedic terminology.',
      contentSections: [
        {
          heading: 'Skeletal Organization & Mineral Homeostasis',
          body: 'The 206 adult bones divide into the axial skeleton (skull, vertebral column, thoracic ribcage) and appendicular skeleton (pectoral/pelvic girdles and limbs). Osteoblasts build new bone matrix while osteoclasts resorb bone to release calcium. Key terms: oste/o (bone), arthr/o (joint), chondr/o (cartilage), -malacia (softening), and fracture classification.',
          keyTakeaway: 'Osteoblasts build bone matrix whereas osteoclasts break down bone to balance serum calcium.',
          source: 'OpenStax Anatomy and Physiology 2e — Bone Tissue',
        },
      ],
    },
    {
      id: 'les-hca-8',
      title: 'Muscular System Mechanics & Neuromuscular Junctions',
      durationMinutes: 50,
      summary: 'Sliding filament theory (actin/myosin), acetylcholine excitation, and musculoskeletal roots.',
      contentSections: [
        {
          heading: 'Sarcomere Contraction & Antagonistic Pairs',
          body: 'Motor neurons release acetylcholine (ACh) at the neuromuscular junction, triggering calcium release from the sarcoplasmic reticulum so myosin heads pull actin filaments across the sarcomere using ATP. Muscles pull via antagonistic pairs (e.g., biceps flexion vs. triceps extension). Key roots: my/o (muscle), tendin/o (tendon), -trophy (nourishment/growth).',
          keyTakeaway: 'ATP is required both to power myosin cross-bridge cycling and to detach myosin so muscle fibers relax.',
          source: 'OpenStax Anatomy and Physiology 2e — Muscle Tissue',
        },
      ],
    },
    {
      id: 'les-hca-9',
      title: 'Central & Peripheral Nervous System Physiology',
      durationMinutes: 60,
      summary: 'Neuronal action potentials, brain lobes, cranial nerves, and sympathetic vs. parasympathetic balance.',
      contentSections: [
        {
          heading: 'Autonomic Divisions & Functional Brain Lobes',
          body: 'The Central Nervous System (brain and spinal cord) integrates information across frontal (executive function/motor), parietal (somatosensory), temporal (auditory/memory), and occipital (visual) lobes. The autonomic nervous system balances sympathetic ("fight-or-flight" tachycardia, bronchodilation) and parasympathetic ("rest-and-digest" digestion, slower heart rate) responses.',
          keyTakeaway: 'Sympathetic activation raises heart rate and dilates airways; parasympathetic activation restores resting digestion.',
          source: 'NIH NINDS Brain Basics & OpenStax Anatomy and Physiology 2e',
        },
      ],
    },
    {
      id: 'les-hca-10',
      title: 'Endocrine Signaling & Hormonal Regulation',
      durationMinutes: 50,
      summary: 'Hypothalamic-pituitary axis, insulin/glucagon glycemic control, thyroid hormones, and endocrine roots.',
      contentSections: [
        {
          heading: 'Pancreatic & Thyroid Homeostasis',
          body: 'Endocrine glands secrete blood-borne hormones directly into capillaries. Pancreatic beta cells release insulin to promote cellular glucose uptake when blood sugar rises; alpha cells release glucagon during fasting. The thyroid controls basal metabolic rate via T3 and T4 regulated by pituitary TSH.',
          keyTakeaway: 'Insulin lowers blood glucose by enabling cellular uptake; glucagon raises blood glucose from hepatic glycogen.',
          source: 'NIH National Institute of Diabetes and Digestive and Kidney Diseases (NIDDK)',
        },
      ],
    },
    {
      id: 'les-hca-11',
      title: 'Hematology & Immune System Defense',
      durationMinutes: 50,
      summary: 'Red cells, five leukocyte classes, clotting cascade, ABO blood compatibility, and lymphatic defense.',
      contentSections: [
        {
          heading: 'Blood Components & Adaptive vs. Innate Immunity',
          body: 'Whole blood comprises ~55% plasma and ~45% formed elements (erythrocytes, leukocytes, thrombocytes/platelets). Innate defenses (skin, neutrophils, macrophages, inflammation) react rapidly and broadly, whereas adaptive B-lymphocytes (antibodies) and T-lymphocytes mount targeted immunological memory.',
          keyTakeaway: 'B cells secrete antigen-specific antibodies while cytotoxic T cells eliminate virus-infected cells.',
          source: 'NIH NHLBI & National Institute of Allergy and Infectious Diseases (NIAID)',
        },
      ],
    },
    {
      id: 'les-hca-12',
      title: 'Digestive System Anatomy & Nutrient Absorption',
      durationMinutes: 50,
      summary: 'Tracing mechanical/chemical digestion, liver bile production, small intestinal villi, and GI terminology.',
      contentSections: [
        {
          heading: 'GI Tract Organization & Accessory Organs',
          body: 'Food passes sequentially through mouth (amylase), esophagus, stomach (HCl and pepsin), small intestine (duodenum, jejunum, ileum—site of most enzymatic digestion and villous absorption), and large intestine (water and vitamin K absorption). The liver produces bile (stored in the gallbladder) to emulsify fats, while the pancreas secretes bicarbonate and digestive enzymes.',
          keyTakeaway: 'Most nutrient absorption occurs across high-surface-area villi and microvilli in the small intestine.',
          source: 'NIH NIDDK — Your Digestive System & How It Works',
        },
      ],
    },
    {
      id: 'les-hca-13',
      title: 'Renal Physiology, Fluid Balance & Acid-Base Control',
      durationMinutes: 55,
      summary: 'Nephron filtration, reabsorption, secretion, blood pH (7.35–7.45), and urological terminology.',
      contentSections: [
        {
          heading: 'Nephron Filtration & Arterial pH Stability',
          body: 'Each kidney contains roughly one million nephrons performing glomerular filtration, tubular reabsorption (reclaiming water, glucose, electrolytes), and tubular secretion. Normal human blood pH sits tightly between 7.35 and 7.45, maintained jointly by bicarbonate buffering, respiratory CO2 control, and renal hydrogen/bicarbonate regulation.',
          keyTakeaway: 'Nephrons filter plasma at the glomerulus while selectively reabsorbing essential glucose, water, and electrolytes.',
          source: 'OpenStax Anatomy and Physiology 2e — Urinary System',
        },
      ],
    },
    {
      id: 'les-hca-14',
      title: 'Special Senses: Vision, Hearing & Vestibular Equilibrium',
      durationMinutes: 45,
      summary: 'Retinal rods/cones, cochlear hair cells, semicircular canal balance, and ophthalmology/ENT terminology.',
      contentSections: [
        {
          heading: 'Sensory Transduction Pathways',
          body: 'In the eye, the cornea and lens focus light onto retinal rods (dim light) and cones (color/sharpness). In the ear, sound waves vibrate the tympanic membrane and ossicles (malleus, incus, stapes) into the fluid-filled cochlea, while semicircular canals detect rotational equilibrium.',
          keyTakeaway: 'Ophthalm/o refers to the eye, ot/o to the ear, and presby- to age-related sensory changes.',
          source: 'NIH National Eye Institute (NEI) & NIDCD',
        },
      ],
    },
    {
      id: 'les-hca-15',
      title: 'Clinical Prefixes: Rates, Locations & Quantifiers',
      durationMinutes: 45,
      summary: 'Rapidly decoding directional, numerical, and abnormal-state prefixes used in chart notes.',
      contentSections: [
        {
          heading: 'High-Frequency Clinical Prefixes',
          body: 'Master opposing clinical prefixes: brady- (slow) vs. tachy- (fast); hypo- (below/deficient) vs. hyper- (excessive/above); dys- (painful/abnormal) vs. eu- (normal); peri- (around), endo- (within), epi- (above/upon), sub- (under), inter- (between), and intra- (inside).',
          keyTakeaway: 'Changing one prefix transforms meaning completely: bradycardia (slow heart) vs. tachycardia (fast heart).',
          source: 'NIH U.S. National Library of Medicine — Word Roots & Prefixes',
        },
      ],
    },
    {
      id: 'les-hca-16',
      title: 'Diagnostic & Surgical Suffixes Across Specialties',
      durationMinutes: 45,
      summary: 'Distinguishing -ectomy, -otomy, -ostomy, -scopy, -graphy, -gram, -itis, -megaly, and -pathy.',
      contentSections: [
        {
          heading: 'Precision Among Procedural Suffixes',
          body: 'Surgical suffixes carry strict differences: -ectomy means complete removal (appendectomy), -otomy means cutting into an organ (thoracotomy), and -ostomy creates a permanent or temporary opening (tracheostomy). Diagnostic suffixes separate -graphy (recording process), -gram (final record/image), and -scopy (direct visual inspection).',
          keyTakeaway: 'Never confuse -otomy (incision), -ostomy (surgical opening), and -ectomy (surgical removal).',
          source: 'OpenStax & NIH MedlinePlus Medical Terminology Reference',
        },
      ],
    },
    {
      id: 'les-hca-17',
      title: 'Clinical Abbreviations & Joint Commission Do-Not-Use Rules',
      durationMinutes: 45,
      summary: 'Interpreting PRN, BID, NPO, STAT, IV/IM routes while eliminating unsafe handwritten abbreviations.',
      contentSections: [
        {
          heading: 'Standardized Notation vs. Prohibited Shorthand',
          body: 'Clinicians routinely read safe scheduling codes such as STAT (immediately), PRN (as needed), and NPO (nothing by mouth before anesthesia). However, The Joint Commission prohibits ambiguous abbreviations like "U" (write "units"), "IU", "QD/QOD" (write "daily"), and trailing zeros.',
          keyTakeaway: 'Writing "units" instead of "U" eliminates fatal misreading of "U" as a zero (e.g., 4U misread as 40).',
          source: 'The Joint Commission Official "Do Not Use" List',
        },
      ],
    },
    {
      id: 'les-hca-18',
      title: 'Pathophysiology Case Correlations Across Organ Systems',
      durationMinutes: 55,
      summary: 'Connecting heart failure, COPD, diabetes, and renal insufficiency to anatomical word parts and vitals.',
      contentSections: [
        {
          heading: 'Integrated Organ-System Pathology',
          body: 'System failure cascades across organs: left-sided heart failure backs pressure into pulmonary capillaries causing dyspnea and pulmonary edema; uncontrolled hyperglycemia damages microvascular nephrons (nephropathy) and retinal vessels (retinopathy).',
          keyTakeaway: 'Organ systems are tightly coupled—cardiovascular, pulmonary, and renal decline reinforce one another.',
          source: 'NIH NHLBI & NIDDK Clinical Pathophysiology Overviews',
        },
      ],
    },
    {
      id: 'les-hca-19',
      title: 'Pre-Health Anatomy Lab Readiness & Career Applications',
      durationMinutes: 45,
      summary: 'Applying anatomical fluency across nursing, EMS, physical therapy, radiology, and surgical technology.',
      contentSections: [
        {
          heading: 'Real-World Career Transfer',
          body: 'Whether positioning a trauma patient in radiology using coronal/axial planes, palpating radial/carotid pulses in EMS, or dictating operative summaries as a medical scribe, accurate anatomical terminology keeps clinical teams aligned in seconds.',
          keyTakeaway: 'Anatomical precision prevents wrong-site procedures and accelerates multidisciplinary clinical charting.',
          source: 'U.S. Bureau of Labor Statistics (BLS) & Commission on Accreditation of Allied Health Education Programs',
        },
      ],
    },
    {
      id: 'les-hca-20',
      title: 'Comprehensive Anatomy & Terminology Capstone Synthesis',
      durationMinutes: 60,
      summary: 'Full review of planes, cardiac valve sequence, alveolar diffusion, and suffix-first medical translation.',
      contentSections: [
        {
          heading: 'Final Assessment Readiness Blueprint',
          body: 'Review the complete deoxygenated-to-oxygenated blood path (SVC/IVC -> Right Atrium -> Tricuspid -> Right Ventricle -> Pulmonary Valve -> Lungs -> Pulmonary Veins -> Left Atrium -> Mitral -> Left Ventricle -> Aortic Valve -> Aorta), three anatomical planes, negative feedback, and backward suffix-prefix-root word decoding ahead of your randomized quiz.',
          keyTakeaway: 'Trace heart valves and decode clinical compound words suffix-first to excel on your verified assessment.',
          source: 'OpenStax Anatomy and Physiology 2e & NIH NHLBI',
        },
      ],
    },
  ],
  'course-biz-entrepreneurship': [
    {
      id: 'les-biz-4',
      title: 'Competitive Strategy & Porter’s Five Forces Analysis',
      durationMinutes: 50,
      summary: 'Evaluating industry profitability through rivalry, new entrants, substitutes, and buyer/supplier power.',
      contentSections: [
        {
          heading: 'Evaluating Structural Industry Attractiveness',
          body: 'Michael Porter’s Five Forces framework evaluates long-run industry profitability across five structural pressures: competitive rivalry among existing firms, threat of new entrants (barriers to entry), threat of substitute products, bargaining power of buyers, and bargaining power of suppliers.',
          keyTakeaway: 'Sustainable ventures build defensible switching costs, network effects, or proprietary capability rather than competing purely on price.',
          source: 'Harvard Business Review — Michael Porter (The Five Competitive Forces)',
        },
      ],
    },
    {
      id: 'les-biz-5',
      title: 'Business Models, Revenue Architecture & Pricing Strategy',
      durationMinutes: 50,
      summary: 'Comparing SaaS subscriptions, marketplaces, freemium, B2B contracts, and value-based pricing.',
      contentSections: [
        {
          heading: 'Cost-Plus vs. Value-Based Pricing',
          body: 'Pricing solely on cost-plus markup leaves margin unrealized or ignores willingness to pay. Value-based pricing anchors price to the measurable economic or time value delivered to the customer segment, validated through customer interviews and pilot conversion data.',
          keyTakeaway: 'Align recurring pricing metrics directly with the measurable value your customer receives.',
          source: 'Harvard Business Review — Pricing Strategy & SBA Business Model Planning',
        },
      ],
    },
    {
      id: 'les-biz-6',
      title: 'Product Discovery, Design Thinking & Rapid Prototyping',
      durationMinutes: 50,
      summary: 'Running Empathize -> Define -> Ideate -> Prototype -> Test cycles to de-risk venture assumptions.',
      contentSections: [
        {
          heading: 'Iterating with Low-Fidelity Prototypes',
          body: 'Before engineering full production software or manufacturing inventory, product teams test clickable wireframes or manual "Wizard-of-Oz" service workflows to verify user comprehension and task completion rates.',
          keyTakeaway: 'Testing inexpensive prototypes early eliminates months of wasted build effort.',
          source: 'Stanford d.school Design Thinking Bootcamp & Lean Startup',
        },
      ],
    },
    {
      id: 'les-biz-7',
      title: 'Go-To-Market (GTM) Channels & B2B vs. B2C Sales Motion',
      durationMinutes: 50,
      summary: 'Matching customer acquisition channels, pilot proposals, and consultative discovery to buyer complexity.',
      contentSections: [
        {
          heading: 'Tailoring Sales Motions to Deal Complexity',
          body: 'Consumer products (B2C) rely on self-serve clarity, search/content marketing, and rapid onboarding; institutional or school buyers (B2B/B2E) involve multi-stakeholder evaluation, procurement security reviews, and measurable pilot outcomes.',
          keyTakeaway: 'Match sales complexity to annual contract size—enterprise pilots demand dedicated ROI proof and compliance readiness.',
          source: 'U.S. Small Business Administration (SBA) & Harvard Business School',
        },
      ],
    },
    {
      id: 'les-biz-8',
      title: 'Digital Marketing Ethics, FTC Compliance & Brand Trust',
      durationMinutes: 45,
      summary: 'Following U.S. FTC endorsement rules, CAN-SPAM consent standards, and honest claim substantiation.',
      contentSections: [
        {
          heading: 'Truth-in-Advertising & Disclosure Laws',
          body: 'In the United States, the Federal Trade Commission (FTC) requires material disclosures for paid endorsements, prohibits fabricated reviews or hidden subscription fees ("dark patterns"), and mandates substantiated objective claims. Email marketing must comply with CAN-SPAM clear opt-out rights.',
          keyTakeaway: 'Transparent disclosures and genuine user consent build durable brand credibility and avoid federal penalties.',
          source: 'U.S. Federal Trade Commission (FTC) Business Guidance & CAN-SPAM Act Compliance',
        },
      ],
    },
    {
      id: 'les-biz-9',
      title: 'Marketing Analytics: Cohorts, Conversion Rates & Attribution',
      durationMinutes: 50,
      summary: 'Avoiding vanity metrics by tracking cohort retention curves, funnel conversion, and CAC payback.',
      contentSections: [
        {
          heading: 'Actionable Cohort Analysis vs. Vanity Metrics',
          body: 'Cumulative total pageviews look flattering even when retention collapses. Cohort analysis groups sign-ups by acquisition week to reveal whether product improvements actually keep Month-2 and Month-3 users engaged.',
          keyTakeaway: 'Track cohort retention and payback period rather than raw cumulative sign-up totals.',
          source: 'Corporate Finance Institute (CFI) & Lean Analytics',
        },
      ],
    },
    {
      id: 'les-biz-10',
      title: 'Legal Entities, Contracts & Intellectual Property Basics',
      durationMinutes: 55,
      summary: 'Distinguishing Sole Proprietorship, LLC, C-Corp, NDAs, Copyrights, Trademarks, and Patents in the U.S.',
      contentSections: [
        {
          heading: 'Entity Choice & U.S. Intellectual Property Pillars',
          body: 'Sole proprietorships expose personal assets to business liability, whereas LLCs and Corporations create distinct legal liability shields. Under U.S. IP law (USPTO and U.S. Copyright Office), Copyrights protect original authored expression/code, Trademarks protect brand names and logos in commerce, Patents protect novel inventions, and Trade Secrets protect confidential formulas/processes.',
          keyTakeaway: 'Forming an LLC or Corporation separates personal assets from legitimate business liabilities.',
          source: 'U.S. Small Business Administration (SBA) & U.S. Patent and Trademark Office (USPTO)',
        },
      ],
    },
    {
      id: 'les-biz-11',
      title: 'Venture Financing: Bootstrapping, Grants, Angels & VC',
      durationMinutes: 50,
      summary: 'Comparing non-dilutive customer revenue/grants against equity dilution, valuation, and cap tables.',
      contentSections: [
        {
          heading: 'Dilutive Equity vs. Non-Dilutive Capital',
          body: 'Bootstrapping funds growth directly from customer revenue, preserving 100% founder ownership. Non-dilutive federal SBIR/STTR grants and competitions fund R&D without taking equity, whereas Angel investors and Venture Capital firms exchange capital for preferred equity and governance expectations.',
          keyTakeaway: 'Customer revenue is the lowest-cost, non-dilutive validation of any venture.',
          source: 'SBA Funding Programs & National Venture Capital Association (NVCA) Primer',
        },
      ],
    },
    {
      id: 'les-biz-12',
      title: 'Negotiation Strategy & Principled Agreement Design',
      durationMinutes: 45,
      summary: 'Preparing BATNA, ZOPA, and interest-based bargaining for vendor, school, and client agreements.',
      contentSections: [
        {
          heading: 'BATNA & Separating Interests from Positions',
          body: 'Harvard’s Program on Negotiation defines BATNA (Best Alternative to a Negotiated Agreement) as your true walk-away benchmark. Focusing on underlying interests—shared timelines, risk reduction, clarity—creates mutually durable agreements rather than adversarial compromises.',
          keyTakeaway: 'Always clarify your BATNA before entering pricing, partnership, or employment negotiations.',
          source: 'Harvard Law School Program on Negotiation (Getting to Yes)',
        },
      ],
    },
    {
      id: 'les-biz-13',
      title: 'Customer Success, Retention Loops & NPS Feedback',
      durationMinutes: 45,
      summary: 'Reducing churn via structured onboarding, support SLA metrics, and actionable qualitative loops.',
      contentSections: [
        {
          heading: 'Why Reducing Churn Multiplies LTV',
          body: 'Acquiring new customers typically costs multiples more than retaining satisfied users. Onboarding milestones that guide new members to quick early wins directly increase 90-day retention and organic referrals.',
          keyTakeaway: 'High retention compounds growth sustainably without escalating acquisition spend.',
          source: 'Harvard Business Review — Customer Retention Economics',
        },
      ],
    },
    {
      id: 'les-biz-14',
      title: 'Operations & Supply Chain Resilience for Growing Ventures',
      durationMinutes: 50,
      summary: 'Managing vendor redundancy, quality assurance, fulfillment lead times, and bottleneck throughput.',
      contentSections: [
        {
          heading: 'De-Risking Single-Point Supply Failures',
          body: 'Relying on a single unvetted vendor creates acute operational vulnerability. Disciplined ventures maintain backup suppliers, clear written SLA tolerances, and safety inventory buffers matched to lead-time variance.',
          keyTakeaway: 'Identify the single slowest bottleneck in your delivery chain before scaling marketing demand.',
          source: 'MIT Sloan Management Review — Supply Chain Resilience',
        },
      ],
    },
    {
      id: 'les-biz-15',
      title: 'Data Privacy, Security & Consumer Trust in Digital Commerce',
      durationMinutes: 45,
      summary: 'Honoring data minimization, breach notification duties, and U.S. consumer privacy expectations.',
      contentSections: [
        {
          heading: 'Privacy-by-Design in Modern Ventures',
          body: 'Modern U.S. state privacy laws and FTC enforcement penalize deceptive privacy notices and careless handling of customer PII. Collect only necessary fields, protect credentials with strong cryptography, and make data export/deletion straightforward.',
          keyTakeaway: 'Minimizing collected personal data reduces both legal exposure and cybersecurity breach impact.',
          source: 'FTC Privacy and Data Security Update & NIST Privacy Framework',
        },
      ],
    },
    {
      id: 'les-biz-16',
      title: 'Social Entrepreneurship & Double/Triple Bottom Line Metrics',
      durationMinutes: 45,
      summary: 'Balancing financial sustainability with measurable educational, community, or environmental impact.',
      contentSections: [
        {
          heading: 'Sustaining Mission Through Sound Unit Economics',
          body: 'Mission-driven businesses still require disciplined revenue, cost control, and cash reserves to survive and serve beneficiaries over years. Tracking concrete outcome metrics prevents mission drift.',
          keyTakeaway: 'Durable social impact depends on financially sound operations and audited outcome tracking.',
          source: 'Stanford Social Innovation Review',
        },
      ],
    },
    {
      id: 'les-biz-17',
      title: 'Pitching, Executive Storytelling & Board Communication',
      durationMinutes: 50,
      summary: 'Structuring concise 10-slide venture decks backed by primary market evidence and unit economics.',
      contentSections: [
        {
          heading: 'Evidence-First Executive Presentations',
          body: 'Clear executive decks answer problem severity, customer evidence, solution demo, bottom-up TAM/SAM/SOM, GTM traction, unit economics (CAC/LTV), competitive edge, and operational risks without unverified hype.',
          keyTakeaway: 'Lead with verified customer evidence and concrete unit economics rather than sweeping adjectives.',
          source: 'Harvard Business Review — Persuasive Pitch Design',
        },
      ],
    },
    {
      id: 'les-biz-18',
      title: 'Crisis Management & Reputational Stewardship',
      durationMinutes: 45,
      summary: 'Responding transparently, taking ownership, and issuing verified corrective steps during disruptions.',
      contentSections: [
        {
          heading: 'Accountable Crisis Response Protocol',
          body: 'When outages, defects, or compliance errors happen, stakeholders trust organizations that verify facts rapidly, communicate clearly without spin, remedy affected users fairly, and document systemic safeguards.',
          keyTakeaway: 'Speed, factual accuracy, and visible remediation preserve long-term institutional trust.',
          source: 'Public Relations Society of America (PRSA) & Harvard Business Review',
        },
      ],
    },
    {
      id: 'les-biz-19',
      title: 'Career Pathways in Marketing, Product & Venture Strategy',
      durationMinutes: 45,
      summary: 'Preparing portfolios for Product Management, Growth Marketing, Consulting, and Business Analysis roles.',
      contentSections: [
        {
          heading: 'Building Proof-of-Work Portfolios',
          body: 'Employers hiring associate product managers, marketing analysts, and founders value documented teardown analyses, real discovery interview syntheses, cohort spreadsheets, and measurable project outcomes over generic resumes.',
          keyTakeaway: 'Concrete case studies showing problem framing, numbers, and execution separate top early-career candidates.',
          source: 'U.S. Bureau of Labor Statistics (BLS) — Management & Marketing Occupations',
        },
      ],
    },
    {
      id: 'les-biz-20',
      title: 'Venture Design Capstone & Assessment Synthesis',
      durationMinutes: 60,
      summary: 'Integrating customer discovery, TAM/SAM/SOM, AARRR funnels, CAC/LTV math, and FTC compliance.',
      contentSections: [
        {
          heading: 'Comprehensive Venture Synthesis',
          body: 'Review every core concept ahead of your 20-question assessment: unbiased past-behavior interviews, bottom-up SOM math, fixing activation/retention before paid acquisition, verifying LTV > CAC with healthy payback, and upholding FTC disclosure and IP rules.',
          keyTakeaway: 'Validated demand plus healthy unit economics and ethical compliance form the bedrock of durable ventures.',
          source: 'SBA, NSF I-Corps, FTC & Corporate Finance Institute',
        },
      ],
    },
  ],
  'course-biz-finance': [
    {
      id: 'les-bizm-4',
      title: 'Contribution Margin & Pricing Strategy Mechanics',
      durationMinutes: 50,
      summary: 'Analyzing variable cost per unit, contribution margin ratio, and ethical tiered pricing models.',
      contentSections: [
        {
          heading: 'Contribution Margin vs. Gross Revenue',
          body: 'Unit Contribution Margin equals Selling Price minus Variable Cost per Unit (such as materials, payment processing fees, or per-unit fulfillment). Unlike vanity top-line revenue, contribution margin reveals how much each additional sale actually contributes toward covering fixed overhead and generating operating profit.',
          keyTakeaway: 'Price discounts cut directly out of contribution margin—requiring sharp increases in unit volume just to stay even.',
          source: 'Harvard Business School Financial Accounting & SBA Pricing Guides',
        },
      ],
    },
    {
      id: 'les-bizm-5',
      title: 'Business Financing: Bootstrapping, Debt, Grants & Equity',
      durationMinutes: 50,
      summary: 'Comparing dilution, loan interest covenants, SBA financing, and revenue-funded bootstrapping.',
      contentSections: [
        {
          heading: 'Matching Capital Type to Business Stage',
          body: 'Bootstrapping funds growth directly from customer revenue and preserves 100% ownership. Bank or SBA loans require predictable cash flows to service fixed principal and interest payments without equity dilution, whereas equity investment trades permanent ownership shares for high-risk growth capital.',
          keyTakeaway: 'Avoid giving away permanent equity or taking high-interest debt to fund unvalidated expenses.',
          source: 'U.S. Small Business Administration (SBA) — Fund Your Business',
        },
      ],
    },
    {
      id: 'les-bizm-6',
      title: 'Commercial Contracts, Scope Agreements & Risk Clauses',
      durationMinutes: 45,
      summary: 'Reading Statement of Work milestones, IP ownership clauses, payment net terms, and liability caps.',
      contentSections: [
        {
          heading: 'Essential Terms in U.S. Business Contracts',
          body: 'Clear written agreements specify deliverables, acceptance criteria, Net-15 or Net-30 invoice payment terms, intellectual property assignment, confidentiality/NDA scope, and termination procedures. Written clarity prevents costly disputes before projects begin.',
          keyTakeaway: 'Never start client work or vendor commitments without written scope, payment schedule, and IP ownership terms.',
          source: 'SBA Business Legal Guides & Uniform Commercial Code (UCC) Overview',
        },
      ],
    },
    {
      id: 'les-bizm-7',
      title: 'Balance Sheets & Accounting Equation Mastery (A = L + E)',
      durationMinutes: 50,
      summary: 'Reading Assets, Liabilities, and Equity snapshots and verifying liquidity and solvency ratios.',
      contentSections: [
        {
          heading: 'The Accounting Equation & Working Capital',
          body: 'Unlike the multi-period Income Statement, the Balance Sheet is a snapshot at one exact date showing Assets = Liabilities + Owners’ Equity. Current Ratio (Current Assets ÷ Current Liabilities) measures short-term ability to cover obligations due within 12 months.',
          keyTakeaway: 'Working capital (Current Assets − Current Liabilities) signals whether day-to-day obligations can be met comfortably.',
          source: 'U.S. Securities and Exchange Commission (SEC) — Beginners’ Guide to Financial Statements',
        },
      ],
    },
    {
      id: 'les-bizm-8',
      title: 'Budgeting, Cash Runway & Variance Analysis',
      durationMinutes: 50,
      summary: 'Calculating monthly net burn rate, runway months, and comparing actuals vs. budget forecasts.',
      contentSections: [
        {
          heading: 'Zero-Based Budgeting & Burn-Rate Math',
          body: 'Cash Runway equals Current Cash Reserve ÷ Net Monthly Burn (Monthly Cash Outflows − Monthly Cash Inflows). Variance analysis investigates why actual expenses or revenues diverged from budget early enough to adjust hiring or spending.',
          keyTakeaway: 'Monitor net cash burn weekly during growth phases to preserve safe runway well before reserves dip.',
          source: 'Corporate Finance Institute (CFI) & SBA Budgeting Guides',
        },
      ],
    },
    {
      id: 'les-bizm-9',
      title: 'Time Value of Money, NPV & Discounted Cash Flow Basics',
      durationMinutes: 55,
      summary: 'Why a dollar today outweighs a dollar next year using compounding, discounting, and opportunity cost.',
      contentSections: [
        {
          heading: 'Present Value, Opportunity Cost & Project Selection',
          body: 'Money available today can earn risk-adjusted returns immediately, making future cash flows worth less in present terms (PV = FV ÷ (1 + r)^t). Managers compare competing capital projects using Net Present Value (NPV) and choose initiatives with positive risk-adjusted NPV.',
          keyTakeaway: 'Compare investments on risk-adjusted Present Value rather than raw undiscounted future dollar promises.',
          source: 'U.S. SEC Investor.gov & Corporate Finance Institute (CFI)',
        },
      ],
    },
    {
      id: 'les-bizm-10',
      title: 'Personal Credit Scores, APR, Loans & Debt Traps',
      durationMinutes: 50,
      summary: 'Understanding FICO factors, APR vs. APY, amortization schedules, and avoiding high-interest debt.',
      contentSections: [
        {
          heading: 'How Credit Scores & Amortization Work',
          body: 'FICO credit scores weigh payment history (35%), credit utilization ratio (30%), length of credit history (15%), new credit inquiries (10%), and credit mix (10%). Keeping revolving utilization low and paying balances in full avoids steep 20%+ APR compounding.',
          keyTakeaway: 'Payment history and low credit utilization make up 65% of standard credit scoring.',
          source: 'Consumer Financial Protection Bureau (CFPB) & Investor.gov',
        },
      ],
    },
    {
      id: 'les-bizm-11',
      title: 'Taxes, Payroll Fundamentals & U.S. Business Filing Basics',
      durationMinutes: 50,
      summary: 'Distinguishing W-2 employees vs. 1099 contractors, FICA withholding, and GAAP tax-ready bookkeeping.',
      contentSections: [
        {
          heading: 'Payroll Compliance & Worker Classification',
          body: 'Under IRS and U.S. Department of Labor standards, businesses must accurately classify W-2 employees (where the firm controls how, when, and where work is done and withholds payroll taxes) versus independent 1099 contractors, and keep clean receipt/ledger records.',
          keyTakeaway: 'Misclassifying employees as 1099 contractors creates severe federal and state back-tax liabilities.',
          source: 'Internal Revenue Service (IRS) Small Business Tax Center & U.S. Department of Labor',
        },
      ],
    },
    {
      id: 'les-bizm-12',
      title: 'Investing Fundamentals: Diversification, Index Funds & Risk',
      durationMinutes: 50,
      summary: 'Evaluating risk-return tradeoffs, asset allocation, compound ETF growth, and fee drag.',
      contentSections: [
        {
          heading: 'Diversification & Expense Ratio Impact',
          body: 'Spreading capital across broad low-cost index funds reduces single-company unsystematic risk. Under SEC Investor.gov analyses, paying 1.0% vs. 0.05% in annual fund fees compounds into tens of thousands of dollars lost over multi-decade horizons.',
          keyTakeaway: 'Broad diversification, early compounding, and low expense ratios maximize long-term investment efficiency.',
          source: 'U.S. SEC Investor.gov — Saving and Investing Guide',
        },
      ],
    },
    {
      id: 'les-bizm-13',
      title: 'Strategic Goal Setting: OKRs, KPIs & Balanced Scorecards',
      durationMinutes: 45,
      summary: 'Linking ambitious qualitative Objectives to measurable Key Results without gaming metrics.',
      contentSections: [
        {
          heading: 'Writing Measurable Leading & Lagging KPIs',
          body: 'Lagging indicators (annual revenue, churn rate) tell you what already happened; leading indicators (weekly lesson completions, qualified pipeline calls) let managers intervene early. Pair efficiency KPIs with quality guardrails so teams never sacrifice accuracy for speed.',
          keyTakeaway: 'Balance leading activity metrics with quality guardrails to prevent short-term gaming.',
          source: 'Harvard Business Review — Balanced Scorecard & OKR Design',
        },
      ],
    },
    {
      id: 'les-bizm-14',
      title: 'Project Management: Agile Sprints, Waterfall & Critical Path',
      durationMinutes: 50,
      summary: 'Choosing iterative Agile sprints vs. sequential Waterfall plans and managing scope creep.',
      contentSections: [
        {
          heading: 'Matching Methodology to Uncertainty',
          body: 'Waterfall schedules sequential phases suited to predictable physical construction or regulated compliance, while Agile breaks uncertain software and educational projects into 1–2 week sprints with regular stakeholder demos and retrospectives.',
          keyTakeaway: 'Protect project deadlines against unapproved "scope creep" using explicit change-control reviews.',
          source: 'Project Management Institute (PMI) PMBOK Guide',
        },
      ],
    },
    {
      id: 'les-bizm-15',
      title: 'Organizational Culture, Hiring Ethics & Inclusive Teams',
      durationMinutes: 45,
      summary: 'Conducting structured rubric interviews and building fair, EEOC-aligned workplace practices.',
      contentSections: [
        {
          heading: 'Structured Rubrics Reduce Hiring Bias',
          body: 'Using standardized behavioral interview questions scored against pre-defined rubrics improves predictive hiring fairness and upholds U.S. Equal Employment Opportunity Commission (EEOC) non-discrimination standards.',
          keyTakeaway: 'Consistent job-related rubrics outperform unstructured interviews in both fairness and team performance.',
          source: 'U.S. Equal Employment Opportunity Commission (EEOC) & Google re:Work Research',
        },
      ],
    },
    {
      id: 'les-bizm-16',
      title: 'Conflict Resolution & Cross-Functional Alignment',
      durationMinutes: 45,
      summary: 'Handling team disagreements constructively using Thomas-Kilmann modes and clear decision rights.',
      contentSections: [
        {
          heading: 'Resolving Functional Tradeoffs Constructively',
          body: 'Sales wants customization, Engineering wants stability, Finance wants predictability. Effective managers frame disagreements around shared organizational goals, assign clear RAPID/RACI decision ownership, and separate ideas from personal ego.',
          keyTakeaway: 'Clarifying who Decides vs. who Consults eliminates circular cross-team delays.',
          source: 'Harvard Business Review — Decision Rights & Conflict Resolution',
        },
      ],
    },
    {
      id: 'les-bizm-17',
      title: 'Internal Controls, Fraud Prevention & Governance Audits',
      durationMinutes: 50,
      summary: 'Applying COSO segregation of duties, dual approvals, and transparent financial audit trails.',
      contentSections: [
        {
          heading: 'Why Segregation of Duties Matters',
          body: 'No single person should authorize expenses, execute payments, and reconcile bank statements alone. Separating custody, authorization, and verification prevents errors and insider fraud across startups, nonprofits, and enterprises alike.',
          keyTakeaway: 'Dual review and separation of payment authorization from reconciliation protect organizational funds.',
          source: 'COSO Internal Control Framework & Association of Certified Fraud Examiners (ACFE)',
        },
      ],
    },
    {
      id: 'les-bizm-18',
      title: 'Business Ethics, Fiduciary Duty & Whistleblower Protections',
      durationMinutes: 45,
      summary: 'Navigating conflicts of interest, transparent reporting, and ethical decision frameworks.',
      contentSections: [
        {
          heading: 'Managing Conflicts of Interest Transparently',
          body: 'Leaders owe fiduciary honesty to stakeholders: disclosing conflicts of interest early, honoring contractual privacy promises, and safeguarding ethical reporting channels without retaliation.',
          keyTakeaway: 'Disclose potential conflicts of interest upfront and recuse yourself from affected decisions.',
          source: 'Ethics & Compliance Initiative (ECI) & U.S. Sarbanes-Oxley Governance Principles',
        },
      ],
    },
    {
      id: 'les-bizm-19',
      title: 'Careers in Corporate Finance, Accounting & Operations',
      durationMinutes: 45,
      summary: 'Exploring FP&A Analyst, CPA Accounting, Investment Management, and Chief-of-Staff tracks.',
      contentSections: [
        {
          heading: 'Essential Skills for Finance & Management Roles',
          body: 'Financial Planning & Analysis (FP&A), Audit/CPA, and Operations leaders rely daily on GAAP fluency, spreadsheet modeling, clean variance communication, and cross-functional empathy.',
          keyTakeaway: 'Strong spreadsheet modeling paired with concise executive storytelling sets top finance analysts apart.',
          source: 'U.S. Bureau of Labor Statistics (BLS) — Financial & Business Operations Occupations',
        },
      ],
    },
    {
      id: 'les-bizm-20',
      title: 'Financial Management Capstone & Assessment Synthesis',
      durationMinutes: 60,
      summary: 'Final integration of GAAP vs. cash flow, break-even math, compounding, COSO controls, and SBI leadership.',
      contentSections: [
        {
          heading: 'Capstone Review Ahead of Your Proctored Quiz',
          body: 'Confirm mastery of Gross Margin = (Rev − COGS)/Rev, Break-Even Units = Fixed Costs / (Price − Variable Cost), accrual vs. operating cash flow, compound interest formulas, psychological safety, and SBI feedback delivery.',
          keyTakeaway: 'Master both quantitative margin/cash formulas and principled team accountability before testing.',
          source: 'FASB/SEC, SBA, CCL & Harvard Business School',
        },
      ],
    },
  ],
  'course-cs-python': [
    {
      id: 'les-csp-4',
      title: 'Strings, Slices, Lists & Tuples: Mutability in Python',
      durationMinutes: 50,
      summary: 'Understanding indexing, slicing, mutable list methods vs. immutable tuples and strings.',
      contentSections: [
        {
          heading: 'Mutable Lists vs. Immutable Tuples & Strings',
          body: 'In Python, `list` objects (`[10, 20]`) can be modified in place (`.append()`, `.pop()`, sorting), whereas `str` and `tuple` objects are immutable—methods like `.upper()` return a brand-new string rather than mutating the original. Aliased list references (`b = a`) share the same underlying object unless copied explicitly (`a.copy()`).',
          keyTakeaway: 'Use `.copy()` or `list(a)` before mutating a list passed into a function when callers expect immutability.',
          source: 'Python Software Foundation — Data Structures Documentation',
        },
      ],
    },
    {
      id: 'les-csp-5',
      title: 'Dictionaries, Sets & O(1) Frequency Counting Patterns',
      durationMinutes: 55,
      summary: 'Using hash-based sets and dictionaries for deduplication, `.get()` defaults, and fast lookups.',
      contentSections: [
        {
          heading: 'Hash Tables & Avoiding O(n²) Nested Loops',
          body: 'Checking `if x in my_list` performs an O(n) linear scan every iteration; converting a collection to a `set` or `dict` cuts membership testing to O(1) average time. Using `counts[key] = counts.get(key, 0) + 1` builds clean histograms without `KeyError` crashes.',
          keyTakeaway: 'Prefer `set` or `dict` lookups inside loops to transform O(n²) bottlenecks into O(n) algorithms.',
          source: 'Python TimeComplexity Reference & MIT OpenCourseWare 6.006',
        },
      ],
    },
    {
      id: 'les-csp-6',
      title: 'Boolean Logic, Truthiness & Short-Circuit Evaluation',
      durationMinutes: 45,
      summary: 'Applying De Morgan’s laws, `and`/`or`/`not` precedence, and safe short-circuit guards.',
      contentSections: [
        {
          heading: 'De Morgan’s Laws & Safe Compound Conditions',
          body: 'Python evaluates `and` and `or` left-to-right and short-circuits immediately once the outcome is certain. Writing `if scores and sum(scores) > 0:` safely skips dividing or summing empty lists. De Morgan’s laws (`not (A and B) == (not A) or (not B)`) simplify complex branch conditions.',
          keyTakeaway: 'Always place null/empty checks on the left side of `and` to benefit from short-circuit safety.',
          source: 'Python Language Reference — Boolean Operations',
        },
      ],
    },
    {
      id: 'les-csp-7',
      title: 'Loops, Comprehensions & Off-by-One Prevention',
      durationMinutes: 50,
      summary: 'Comparing `for`/`while` loops, `enumerate()`, `zip()`, and readable list comprehensions.',
      contentSections: [
        {
          heading: 'Pythonic Iteration with `enumerate` and `zip`',
          body: 'Python’s `range(start, stop)` includes `start` and excludes `stop`, preventing fencepost errors. Prefer `for idx, val in enumerate(items):` over manual index counters and use list comprehensions (`[x * 2 for x in nums if x > 0]`) when transforming sequences clearly.',
          keyTakeaway: '`range(0, n)` iterates `0` through `n - 1`—exclusive of the upper bound.',
          source: 'PEP 8 & Python Built-in Functions Documentation',
        },
      ],
    },
    {
      id: 'les-csp-8',
      title: 'Recursion, Base Cases & Call Stack Frames',
      durationMinutes: 55,
      summary: 'Tracing recursive tree/math calls, preventing stack overflow, and comparing iterative equivalents.',
      contentSections: [
        {
          heading: 'Two Mandatory Rules of Every Recursive Function',
          body: 'Every valid recursive algorithm requires: (1) at least one terminating base case that returns directly without recursing, and (2) a recursive step that strictly shrinks input toward the base case. Without a reachable base case, Python raises `RecursionError` once the call stack limit is exceeded.',
          keyTakeaway: 'Verify the terminating base case first whenever reading or writing recursive functions.',
          source: 'MIT 6.0001 Introduction to Computer Science and Programming in Python',
        },
      ],
    },
    {
      id: 'les-csp-9',
      title: 'Searching & Sorting Algorithms (Binary Search & Merge Sort)',
      durationMinutes: 60,
      summary: 'Implementing O(log n) Binary Search and comparing O(n log n) Merge Sort vs. O(n²) Bubble/Insertion Sort.',
      contentSections: [
        {
          heading: 'Divide-and-Conquer Efficiency',
          body: 'Binary Search inspects the midpoint of a sorted array (`mid = (low + high) // 2`), discarding half the search space every comparison—locating an element among 1,000,000 sorted records in at most ~20 steps. Divide-and-conquer Merge Sort splits arrays recursively and merges sorted halves in guaranteed O(n log n) worst-case time.',
          keyTakeaway: 'Binary Search only works reliably when the underlying collection is already sorted.',
          source: 'CLRS Introduction to Algorithms & MIT OpenCourseWare 6.006',
        },
      ],
    },
    {
      id: 'les-csp-10',
      title: 'Exceptions, Defensive Validation & Unit Testing (`pytest`/`unittest`)',
      durationMinutes: 55,
      summary: 'Handling `ValueError`/`TypeError` explicitly and writing automated unit tests for edge cases.',
      contentSections: [
        {
          heading: 'Specific Exception Handling & Automated Test Suites',
          body: 'Never swallow bugs with bare `except:` blocks; catch specific exceptions (`except ValueError:`) and validate inputs at boundaries. Automated unit tests verify normal inputs, boundary values (0, empty list, negative values), and expected error handling before deploying updates.',
          keyTakeaway: 'Catch specific exception types and write automated tests covering boundary and malformed inputs.',
          source: 'Python Software Foundation — `unittest` & `pytest` Best Practices',
        },
      ],
    },
    {
      id: 'les-csp-11',
      title: 'Object-Oriented Programming (Classes, Methods & Encapsulation)',
      durationMinutes: 55,
      summary: 'Modeling state and behavior cleanly using Python classes, `__init__`, invariants, and composition.',
      contentSections: [
        {
          heading: 'Designing Cohesive Classes',
          body: 'Object-Oriented Programming groups related state attributes and invariant-enforcing methods inside cohesive classes (`class StudentRecord:`). Favor composition ("has-a") over deep inheritance hierarchies to keep code modular and easy to refactor.',
          keyTakeaway: 'Methods protect class invariants so external callers cannot corrupt internal state directly.',
          source: 'Python Official Tutorial — Classes & Clean Architecture Principles',
        },
      ],
    },
    {
      id: 'les-csp-12',
      title: 'File I/O, JSON Serialization & Context Managers (`with`)',
      durationMinutes: 45,
      summary: 'Safely reading/writing UTF-8 files with `with open(...)` and parsing structured JSON records.',
      contentSections: [
        {
          heading: 'Resource Cleanup & Safe Path Handling',
          body: 'Using `with open(path, "r", encoding="utf-8") as f:` guarantees file descriptors close automatically even when exceptions occur. Validate resolved file paths against an allowed base directory to prevent directory traversal attacks (`../`).',
          keyTakeaway: 'Always use context managers (`with`) for files and validate path boundaries on user-influenced filenames.',
          source: 'Python `pathlib` / `json` Docs & OWASP Path Traversal Prevention',
        },
      ],
    },
    {
      id: 'les-csp-13',
      title: 'Relational Databases, SQL Basics & Parameterized Queries',
      durationMinutes: 55,
      summary: 'Designing normalized tables, primary/foreign keys, and preventing SQL Injection via bound parameters.',
      contentSections: [
        {
          heading: 'Normalized Schemas & Parameterized SQL',
          body: 'Relational databases enforce integrity via primary keys, foreign keys, and ACID transactions. Never concatenate untrusted strings into SQL queries (`f"SELECT * FROM users WHERE email = \'{x}\'"`); always pass bound parameters (`cursor.execute("SELECT ... WHERE email = ?", (email,))`) to neutralize SQL Injection.',
          keyTakeaway: 'Parameterized queries separate SQL syntax from user data, completely preventing SQL Injection.',
          source: 'OWASP SQL Injection Prevention Cheat Sheet & PostgreSQL Docs',
        },
      ],
    },
    {
      id: 'les-csp-14',
      title: 'Git Version Control, Branching & Code Review Hygiene',
      durationMinutes: 45,
      summary: 'Using feature branches, atomic commits, pull requests, and merge conflict resolution in teams.',
      contentSections: [
        {
          heading: 'Collaborative Workflows Without Breaking Production',
          body: 'Engineering teams keep `main` deployable by developing features on isolated branches, committing small logical units with clear messages, running automated linters/tests, and reviewing diffs via Pull Requests before merging.',
          keyTakeaway: 'Never commit API keys, secrets, or unreviewed large dumps into Git version history.',
          source: 'Pro Git (Chacon & Straub) & GitHub Engineering Workflow Guides',
        },
      ],
    },
    {
      id: 'les-csp-15',
      title: 'Cybersecurity Foundations: Hashing, Salts & Least Privilege',
      durationMinutes: 55,
      summary: 'Distinguishing encryption vs. salted hashing (`scrypt`), HTTPS TLS, and Role-Based Access Control.',
      contentSections: [
        {
          heading: 'Protecting Credentials & Enforcing Authorization',
          body: 'Passwords must never be stored in plaintext or reversible encryption—use memory-hard slow hashing (`scrypt`, `Argon2id`) with unique per-user random salts to defeat rainbow-table and brute-force attacks. Enforcing Role-Based Access Control (RBAC) server-side ensures standard students cannot invoke admin routes.',
          keyTakeaway: 'Salted slow hashes protect passwords; server-side RBAC enforces every privileged API endpoint.',
          source: 'NIST SP 800-63B Digital Identity Guidelines & OWASP Authentication Cheat Sheet',
        },
      ],
    },
    {
      id: 'les-csp-16',
      title: 'APIs, Data Pipelines & Clean Logging (No Secrets in Logs)',
      durationMinutes: 45,
      summary: 'Consuming structured APIs with timeouts/retries, rate limiting, and audit trails without credential leaks.',
      contentSections: [
        {
          heading: 'Resilient Client & Server Integration',
          body: 'Production services enforce timeouts, validate JSON payload types before trusting fields, implement per-IP/user rate limiting against abuse, and strip Authorization headers or passwords from logs.',
          keyTakeaway: 'Validate schema, bounds, and permissions on every external input crossing a trust boundary.',
          source: 'OWASP API Security Top 10 & 12-Factor App Principles',
        },
      ],
    },
    {
      id: 'les-csp-17',
      title: 'Data Science & Computing Ethics: Bias, Fairness & Attribution',
      durationMinutes: 45,
      summary: 'Evaluating training-data bias, algorithmic transparency, open-source licenses, and AI integrity.',
      contentSections: [
        {
          heading: 'Ethical Engineering & Accountability',
          body: 'ACM’s Code of Ethics obligates software engineers to avoid harm, audit skewed datasets for disparate error rates across groups, respect privacy and licensing terms, and be honest about system limitations.',
          keyTakeaway: 'Biased or unverified input data produces biased software outputs—always validate fairness and edge cases.',
          source: 'ACM Code of Ethics and Professional Conduct',
        },
      ],
    },
    {
      id: 'les-csp-18',
      title: 'Performance Profiling, Concurrency Intuition & Clean Code',
      durationMinutes: 45,
      summary: 'Measuring runtime bottlenecks before optimizing and contrasting I/O-bound async vs. CPU-bound tasks.',
      contentSections: [
        {
          heading: 'Measure Before Optimizing',
          body: 'Premature micro-optimization wastes engineering time while real slowdowns usually come from O(n²) loops or repeated unindexed network/disk reads. Profile bottlenecks objectively first, then simplify algorithms or batch I/O cleanly.',
          keyTakeaway: 'Fixing algorithmic Big-O complexity outweighs low-level syntax tweaks by orders of magnitude.',
          source: 'MIT Missing Semester & Python `cProfile` Documentation',
        },
      ],
    },
    {
      id: 'les-csp-19',
      title: 'Technical Interviews, Debugging & CS Career Portfolios',
      durationMinutes: 50,
      summary: 'Using UMPIRE problem-solving, systematic debugging, and clear technical communication.',
      contentSections: [
        {
          heading: 'Structured Engineering Problem Solving',
          body: 'Before coding an unfamiliar challenge, clarify constraints and edge cases, trace a small example by hand, choose appropriate data structures (dict/set vs. list), analyze time/space complexity, and test boundary inputs systematically.',
          keyTakeaway: 'Clarifying constraints and edge cases before coding prevents 80% of logical interview bugs.',
          source: 'ACM / IEEE Computing Curricula & BLS Software Developer Career Guide',
        },
      ],
    },
    {
      id: 'les-csp-20',
      title: 'Official Python Capstone Coding Exam (Admin-Graded)',
      durationMinutes: 60,
      summary:
        'Complete the proctored, career-ready Python Coding Exam below. Your solution is submitted for official LifeVika Admin grading before your certificate unlocks.',
      contentSections: [
        {
          heading: 'Capstone Exam Specifications & Grading Rubric',
          body: 'To earn your verified Computer Science certificate, you must pass both the randomized 20-question assessment AND this Applied Python Coding Exam graded by a LifeVika Administrator or authorized grader. Write clean, defensive Python implementing clinical/student record screening with empty-input safety, threshold classification, and dictionary summary reporting.',
          keyTakeaway: 'Your Python Coding Exam submission is reviewed by a LifeVika Admin—include clear logic, edge-case guards, and architecture notes.',
          source: 'LifeVika Computer Science Assessment Standard & PEP 8',
        },
      ],
      codingExercise: {
        id: 'code-exam-python',
        title: 'Official Python Capstone Coding Exam (Admin-Graded)',
        language: 'python',
        isExam: true,
        prompt:
          'Write `summarize_assessments(records)` that accepts a list of `(student_id, score)` tuples, guards empty input, ignores invalid scores outside `0..100`, computes the rounded pass rate, and returns a dictionary `{ "total_valid": int, "passed": int, "pass_rate": float, "status": "Pass" | "Review" }` where `"Pass"` requires `pass_rate >= 70.0`.',
        steps: [
          'Guard `if not records:` immediately and return `{"total_valid": 0, "passed": 0, "pass_rate": 0.0, "status": "Review"}`.',
          'Filter `valid_scores` to numeric entries (`isinstance(score, (int, float))`) strictly inside `0 <= score <= 100`.',
          'Guard `if not valid_scores:` cleanly so all-invalid inputs never raise `ZeroDivisionError`.',
          'Count `passed = sum(1 for s in valid_scores if s >= 70)` and compute `pass_rate = round((passed / len(valid_scores)) * 100, 1)`.',
          'Set `status = "Pass" if pass_rate >= 70.0 else "Review"` and return the 4-key dictionary.',
          'Run code, write brief edge-case notes for the grader, and submit your exam.',
        ],
        exampleInputOutput:
          'summarize_assessments([("101", 88), ("102", 74), ("103", 120)]) -> {"total_valid": 2, "passed": 2, "pass_rate": 100.0, "status": "Pass"}',
        starterCode: `def summarize_assessments(records):
    # Step 1: Guard empty records
    if not records:
        return {"total_valid": 0, "passed": 0, "pass_rate": 0.0, "status": "Review"}
    # Step 2: Filter numeric scores within 0 <= score <= 100
    # Step 3: Guard empty valid_scores, compute pass_rate & status (>= 70.0)
    return {"total_valid": 0, "passed": 0, "pass_rate": 0.0, "status": "Review"}`,
        validationKeywords: ['def summarize_assessments', 'if not', '>= 70', 'return'],
        sampleSolution: `def summarize_assessments(records):
    if not records:
        return {"total_valid": 0, "passed": 0, "pass_rate": 0.0, "status": "Review"}
    valid_scores = [score for _, score in records if isinstance(score, (int, float)) and 0 <= score <= 100]
    if not valid_scores:
        return {"total_valid": 0, "passed": 0, "pass_rate": 0.0, "status": "Review"}
    passed = sum(1 for s in valid_scores if s >= 70)
    pass_rate = round((passed / len(valid_scores)) * 100, 1)
    status = "Pass" if pass_rate >= 70.0 else "Review"
    return {"total_valid": len(valid_scores), "passed": passed, "pass_rate": pass_rate, "status": status}`,
        hint: 'Validate `0 <= score <= 100`, guard when `valid_scores` is empty to prevent ZeroDivisionError, count `score >= 70`, and return `"Pass"` when `pass_rate >= 70.0`.',
        rubricCriteria: [
          'Guards empty input list and all-invalid records without ZeroDivisionError',
          'Filters scores strictly within 0..100 range cleanly',
          'Computes accurate passed count, pass_rate, and "Pass"/"Review" classification (>= 70)',
          'Follows readable PEP 8 naming and structured return dictionary',
        ],
      },
    },
  ],
  'course-cs-web': [
    {
      id: 'les-csw-4',
      title: 'Accessible Forms, Labels, Validation & Focus States',
      durationMinutes: 50,
      summary: 'Connecting `<label for>`, `aria-describedby`, native constraint attributes, and visible `:focus-visible` outlines.',
      contentSections: [
        {
          heading: 'WCAG 2.2 Form Engineering',
          body: 'Every form input needs an explicit `<label htmlFor="...">` so screen readers announce field purpose and clicking the label focuses the input. Never rely on placeholder text alone (it disappears once typing begins and often fails 4.5:1 contrast). Preserve clear `:focus-visible` keyboard focus rings on every interactive element.',
          keyTakeaway: 'Accessible forms pair explicit `<label>` bindings with inline, descriptive `role="alert"` error feedback.',
          source: 'W3C WAI Web Accessibility Tutorials — Forms & MDN Web Docs',
        },
      ],
    },
    {
      id: 'les-csw-5',
      title: 'Responsive CSS Architecture, Grid & Mobile-First Media Queries',
      durationMinutes: 55,
      summary: 'Designing fluid CSS Grid / Flexbox layouts across 375px mobile, 768px tablet, and 1280px+ desktop.',
      contentSections: [
        {
          heading: 'Fluid Breakpoints Without Horizontal Overflow',
          body: 'Mobile-first stylesheets define single-column defaults cleanly and layer multi-column CSS Grid rules (`grid-template-columns: repeat(auto-fit, minmax(260px, 1fr))`) for wider screens while clamping media with `max-width: 100%` so layouts never overflow horizontally.',
          keyTakeaway: 'Design flexible containers using CSS Grid/Flexbox rather than brittle fixed pixel widths.',
          source: 'MDN Web Docs — Responsive Design & CSS Grid Layout',
        },
      ],
    },
    {
      id: 'les-csw-6',
      title: 'Typography Systems, Contrast Ratios & Dark-Mode Tokens',
      durationMinutes: 45,
      summary: 'Designing readable type scales (`rem`), line-height, and WCAG AA dark/light theme CSS variables.',
      contentSections: [
        {
          heading: 'Readable Contrast in Both Light & Dark Themes',
          body: 'Good dark mode avoids blinding pure-black/pure-white glare in favor of layered deep navy surfaces (`#071120`, `#0E1C33`) paired with high-contrast slate text (`>= 4.5:1` contrast) and desaturated gold accents (`#E8C56E`). CSS custom properties keep theme tokens consistent across components.',
          keyTakeaway: 'Verify text-to-background contrast meets >= 4.5:1 across both light and dark modes.',
          source: 'W3C WCAG 2.2 Contrast (Minimum) & Material / Web Design Systems',
        },
      ],
    },
    {
      id: 'les-csw-7',
      title: 'JavaScript Closures, Scope, Event Loop & Async/Await',
      durationMinutes: 60,
      summary: 'Understanding lexical scope, `const`/`let` vs. `var`, Promises, and clean `try/catch` around `fetch`.',
      contentSections: [
        {
          heading: 'Mastering `async/await` & Error Handling',
          body: 'Note that `fetch()` only rejects on network failures—HTTP 401, 404, or 500 responses still resolve with `response.ok === false`. Production frontend code always checks `if (!res.ok)` and parses server error JSON cleanly inside `try/catch/finally` blocks.',
          keyTakeaway: 'Always check `response.ok` after `fetch()` rather than assuming non-2xx errors automatically throw.',
          source: 'MDN Web Docs — Using the Fetch API & ECMAScript Promises',
        },
      ],
    },
    {
      id: 'les-csw-8',
      title: 'DOM Events, Delegation & Preventing Memory Leaks',
      durationMinutes: 50,
      summary: 'Handling event bubbling, `preventDefault()`, keyboard navigation, and cleanup on component unmount.',
      contentSections: [
        {
          heading: 'Clean Event Listeners & Cleanup Hooks',
          body: 'Attaching window-level listeners (`popstate`, `keydown`, `blur`) without removing them on unmount leaks memory and triggers duplicate callbacks. Returning cleanup handlers (`removeEventListener`) keeps single-page applications crisp and leak-free.',
          keyTakeaway: 'Always remove global event listeners and clear timers when components unmount.',
          source: 'MDN Web Docs — EventTarget.addEventListener() & React Effects Guide',
        },
      ],
    },
    {
      id: 'les-csw-9',
      title: 'Component Architecture & Unidirectional Data Flow in React',
      durationMinutes: 55,
      summary: 'Designing pure functional components, lifted state, typed props, and derived state without duplication.',
      contentSections: [
        {
          heading: 'Single Source of Truth in UI State',
          body: 'Derive computed totals (like lesson progress percentage) during render instead of storing redundant copies in state that can drift out of sync. Keep sensitive session tokens in React memory rather than `localStorage` where XSS scripts could read them.',
          keyTakeaway: 'Derive calculated values from source state during render to eliminate stale-state bugs.',
          source: 'React Official Documentation — Choosing the State Structure & OWASP HTML5 Security',
        },
      ],
    },
    {
      id: 'les-csw-10',
      title: 'TypeScript Type Safety Across Full-Stack Contracts',
      durationMinutes: 50,
      summary: 'Eliminating runtime `undefined` crashes using strict interfaces, discriminated unions, and API response types.',
      contentSections: [
        {
          heading: 'Catching Contract Mismatches at Compile Time',
          body: 'Sharing strict TypeScript interfaces between API responses and React components prevents missing-property bugs, enforces exhaustive enum handling (`healthcare | business | computer-science`), and catches subtle typos during `tsc --noEmit` before users ever hit a page.',
          keyTakeaway: 'Strict TypeScript unions turn entire categories of invalid runtime states into compile-time errors.',
          source: 'TypeScript Handbook — Narrowing & Everyday Types',
        },
      ],
    },
    {
      id: 'les-csw-11',
      title: 'Web Security Deep Dive: XSS, CSRF, CSP & Safe URL Handling',
      durationMinutes: 60,
      summary: 'Defending browsers against `innerHTML` injection, `javascript:` URLs, clickjacking, and untrusted inputs.',
      contentSections: [
        {
          heading: 'Client-Side Injection & URL Validation',
          body: 'Never inject untrusted HTML with `.innerHTML` or React `dangerouslySetInnerHTML`, and always validate dynamic link URLs so attackers cannot smuggle `javascript:` payloads into `<a href>`. Pair client validation with strict server-side input sanitization.',
          keyTakeaway: 'Use text bindings (`textContent` / JSX) and enforce `https://` protocol allowlists on user links.',
          source: 'OWASP Cross-Site Scripting & DOM-Based XSS Prevention Cheat Sheets',
        },
      ],
    },
    {
      id: 'les-csw-12',
      title: 'Server-Side API Design with Node.js, Express & Rate Limiting',
      durationMinutes: 55,
      summary: 'Building authenticated Express endpoints, input bounds checks, structured error codes, and brute-force defense.',
      contentSections: [
        {
          heading: 'Trust Boundaries & Server-Side Authorization',
          body: 'Client UI buttons can easily be bypassed via curl or dev tools. Every protected Express route must verify signed Bearer session tokens (`requireAuth`), verify resource ownership (`req.authUser.id`), enforce RBAC roles (`admin` / `staff`), and apply rate limits on login and submission endpoints.',
          keyTakeaway: 'Authorization and grading decisions must always be enforced on the server—never only in browser UI.',
          source: 'OWASP Broken Object Level Authorization (BOLA) & Express Security Best Practices',
        },
      ],
    },
    {
      id: 'les-csw-13',
      title: 'Browser Performance, Core Web Vitals & Asset Optimization',
      durationMinutes: 45,
      summary: 'Optimizing Largest Contentful Paint (LCP), Cumulative Layout Shift (CLS), and bundle splitting.',
      contentSections: [
        {
          heading: 'Eliminating Layout Shift & Blocking Renders',
          body: 'Reserve explicit dimensions (`width`/`height` or Tailwind sizing) for logos and cards so content does not jump (low CLS). Avoid unnecessary third-party trackers and oversized unoptimized images to keep load times fast on school Chromebooks and mobile networks.',
          keyTakeaway: 'Explicit media dimensions and lean bundles keep Core Web Vitals green even on low-power school laptops.',
          source: 'web.dev / Google Core Web Vitals Guidelines',
        },
      ],
    },
    {
      id: 'les-csw-14',
      title: 'SEO, Semantic Metadata, OpenGraph & Schema.org Structured Data',
      durationMinutes: 45,
      summary: 'Configuring `<title>`, `<meta name="description">`, OpenGraph cards, and JSON-LD EducationalOrganization schema.',
      contentSections: [
        {
          heading: 'Structured Discovery Without Keyword Stuffing',
          body: 'Clear `<title>` tags, concise meta descriptions, semantic `<h1>`–`<h3>` hierarchies, and valid JSON-LD `EducationalOrganization` markup help search engines and assistive technologies understand page intent accurately.',
          keyTakeaway: 'One clear `<h1>` per page plus logical heading hierarchy supports both SEO and screen readers.',
          source: 'Google Search Central SEO Starter Guide & Schema.org',
        },
      ],
    },
    {
      id: 'les-csw-15',
      title: 'Browser Storage Tradeoffs & Session Security Architecture',
      durationMinutes: 45,
      summary: 'Why Bearer tokens belong in JS memory rather than `localStorage` and how preferences (`theme`) stay safe.',
      contentSections: [
        {
          heading: 'Separating Non-Sensitive Preferences from Session Credentials',
          body: 'Storing harmless UI settings like light/dark theme in `localStorage` improves user comfort, whereas authentication Bearer tokens should stay strictly in React memory so persisted browser storage leaks cannot expose active accounts.',
          keyTakeaway: 'Keep authentication tokens in memory; reserve `localStorage` strictly for non-sensitive UI preferences.',
          source: 'OWASP HTML5 Security Cheat Sheet',
        },
      ],
    },
    {
      id: 'les-csw-16',
      title: 'Automated Testing, End-to-End Verification & CI Readiness',
      durationMinutes: 50,
      summary: 'Verifying type checks (`tsc`), linting, API integration contracts, and accessibility regressions before shipping.',
      contentSections: [
        {
          heading: 'Layered Verification Pyramids',
          body: 'Combine static type checking (`tsc --noEmit`), ESLint syntax/import checks, isolated server API integration assertions (testing auth, edge cases, and RBAC rejection), and production builds (`vite build`) before publishing updates.',
          keyTakeaway: 'Verify both happy paths and negative security/authorization assertions in automated tests.',
          source: 'Martin Fowler Practical Test Pyramid & Vite Production Build Docs',
        },
      ],
    },
    {
      id: 'les-csw-17',
      title: 'Progressive Enhancement, Print Stylesheets & PDF Generation',
      durationMinutes: 45,
      summary: 'Using `@media print` cleanly, generating client PDFs with `jsPDF`, and honoring `prefers-reduced-motion`.',
      contentSections: [
        {
          heading: 'Inclusive Motion & Print/PDF Engineering',
          body: 'Respecting `@media (prefers-reduced-motion: reduce)` prevents vestibular discomfort, while scoped `@media print` rules let platforms protect proprietary quiz sheets while still rendering crisp, high-resolution printable certificates.',
          keyTakeaway: 'Honoring user OS preferences (`prefers-reduced-motion`, dark mode) elevates real-world usability.',
          source: 'MDN Web Docs — CSS Media Features & WCAG 2.2 Animation Guidelines',
        },
      ],
    },
    {
      id: 'les-csw-18',
      title: 'Full-Stack Deployment, Environment Variables & Operational Logs',
      durationMinutes: 50,
      summary: 'Managing server-only secrets (`process.env`), health endpoints, atomic file/DB writes, and graceful errors.',
      contentSections: [
        {
          heading: 'Keeping Secrets Strictly Server-Side',
          body: 'Variables prefixed with `VITE_` are compiled into public browser JavaScript—never store API keys, session secrets, or admin passcodes with a client prefix. Atomic write-then-rename (`fs.writeFileSync` + `fs.renameSync`) protects JSON/file stores from partial corruption.',
          keyTakeaway: 'Secrets stay strictly in server-side `process.env`, never in `VITE_*` browser bundles.',
          source: 'Vite Env Variables & Modes Documentation & Twelve-Factor App',
        },
      ],
    },
    {
      id: 'les-csw-19',
      title: 'Web Engineering Career Readiness & Portfolio Case Studies',
      durationMinutes: 45,
      summary: 'Preparing full-stack architecture explanations, accessibility audits, and security reviews for technical teams.',
      contentSections: [
        {
          heading: 'Explaining Tradeoffs Like a Senior Engineer',
          body: 'Engineering teams hire developers who can articulate why semantic HTML improves accessibility, how XSS and BOLA are blocked, and how client state coordinates cleanly with server validation.',
          keyTakeaway: 'Document concrete architectural decisions—accessibility, security, and performance—in every project portfolio.',
          source: 'BLS Web Developers and Digital Designers Outlook & W3C WAI',
        },
      ],
    },
    {
      id: 'les-csw-20',
      title: 'Official Web Engineering Capstone Coding Exam (Admin-Graded)',
      durationMinutes: 60,
      summary:
        'Complete the official Web Development Coding Exam below. An administrator grades your submission before unlocking your Computer Science certificate.',
      contentSections: [
        {
          heading: 'Web Engineering Capstone Exam & Grading Criteria',
          body: 'Your final Web Development Coding Exam tests clean JavaScript data filtering, immutable updates, defensive division-by-zero safety, and edge-case precision. Once submitted, your code enters the LifeVika Administrator Grading Queue; once approved as Passed alongside all 20 lessons and the 20-question assessment, your verified certificate unlocks.',
          keyTakeaway: 'Write clear, defensive JavaScript covering zero/negative totals, clamping `0..100`, and accurate percentage rounding.',
          source: 'LifeVika Computer Science Assessment Standard & ECMA-262',
        },
      ],
      codingExercise: {
        id: 'code-exam-web',
        title: 'Official Web Engineering Capstone Coding Exam (Admin-Graded)',
        language: 'javascript',
        isExam: true,
        prompt:
          'Implement BOTH `calcProgress(completed, total)` (returns rounded integer percentage `0..100`, clamping negatives to `0` and `completed > total` to `100`, returning `0` when `total <= 0`) AND `summarizeCourseCohort(learners)` (filters valid learners with `total > 0`, counts learners at `100%`, and returns `{ count, completedCount, averagePct }`).',
        steps: [
          'In `calcProgress(completed, total)`: return `0` if `typeof total !== "number" || total <= 0`.',
          'Clamp `safeCompleted = Math.max(0, Math.min(total, Number(completed) || 0))` and return `Math.round((safeCompleted / total) * 100)`.',
          'In `summarizeCourseCohort(learners)`: guard empty/non-array input returning `{ count: 0, completedCount: 0, averagePct: 0 }`.',
          'Filter `valid` learners with `total > 0`, map percentages with `calcProgress`, count `p === 100`, and average with `.reduce(...)`.',
          'Click "Run Code" to test all 5 assertions live, add grader notes, and submit.',
        ],
        exampleInputOutput:
          'calcProgress(15, 10) => 100 | summarizeCourseCohort([{completed:20,total:20},{completed:10,total:20}]) => {count:2, completedCount:1, averagePct:75}',
        starterCode: `function calcProgress(completed, total) {
  // Step 1-2: Guard total <= 0, clamp completed 0..total, round percentage
  return 0;
}

function summarizeCourseCohort(learners) {
  // Step 3-4: Filter valid learners (total > 0), map calcProgress, return { count, completedCount, averagePct }
  return { count: 0, completedCount: 0, averagePct: 0 };
}`,
        validationKeywords: ['function calcProgress', 'function summarizeCourseCohort', 'Math.round', 'return'],
        sampleSolution: `function calcProgress(completed, total) {
  if (typeof total !== 'number' || total <= 0) return 0;
  const safeCompleted = Math.max(0, Math.min(total, Number(completed) || 0));
  return Math.round((safeCompleted / total) * 100);
}

function summarizeCourseCohort(learners) {
  if (!Array.isArray(learners) || learners.length === 0) {
    return { count: 0, completedCount: 0, averagePct: 0 };
  }
  const valid = learners.filter((l) => l && typeof l.total === 'number' && l.total > 0);
  if (valid.length === 0) return { count: 0, completedCount: 0, averagePct: 0 };
  const pcts = valid.map((l) => calcProgress(l.completed, l.total));
  const completedCount = pcts.filter((p) => p === 100).length;
  const averagePct = Math.round(pcts.reduce((acc, p) => acc + p, 0) / pcts.length);
  return { count: valid.length, completedCount, averagePct };
}`,
        hint: 'Clamp `completed` between `0` and `total`, return `0` when `total <= 0`, and filter valid cohort entries before mapping `calcProgress` and averaging.',
        rubricCriteria: [
          'Safely handles total <= 0, negative completed values, and completed > total clamping',
          'Uses non-mutating array transforms (.filter, .map, .reduce) cleanly',
          'Handles empty or malformed cohort arrays without NaN or runtime crashes',
          'Produces accurate rounded percentages and completedCount == 100%',
        ],
      },
    },
  ],
};
