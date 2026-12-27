/**
 * Portfolio templates — six distinct, modern looks. No gradients, no
 * glass, no blobs anywhere: solid colours, big type, real layout.
 * The default is Editorial; the viewer picks any of the six and the
 * choice sticks in localStorage and in the ?template= link.
 */

export type TemplateId = 'editorial' | 'ink' | 'paper' | 'mono' | 'pop' | 'swiss';

export interface PortfolioTheme {
  id: TemplateId;
  name: string;
  blurb: string;
  page: string;
  ink: string;
  muted: string;
  accent: string;
  onAccent: string;
  band: string;
  onBand: string;
  bandMuted: string;
  card: string;
  cardBorder: string;
  line: string;
  /** Display face: 'sans' = Roboto Black, 'serif' = Fraunces, 'mono' = JetBrains Mono. */
  display: 'sans' | 'serif' | 'mono';
  /** Certificate presentation: editorial rows, or chunky cards for Pop. */
  certStyle: 'rows' | 'cards';
  /** Square corners everywhere (brutalist) vs soft buttons. */
  square: boolean;
}

export const TEMPLATES: Record<TemplateId, PortfolioTheme> = {
  editorial: {
    id: 'editorial',
    name: 'Editorial',
    blurb: 'Cream paper, giant type, orange accent',
    page: '#F5F0E6',
    ink: '#161513',
    muted: 'rgba(22,21,19,0.62)',
    accent: '#FF4D00',
    onAccent: '#FFFFFF',
    band: '#161513',
    onBand: '#F5F0E6',
    bandMuted: 'rgba(245,240,230,0.62)',
    card: '#FFFDF6',
    cardBorder: '#161513',
    line: 'rgba(22,21,19,0.16)',
    display: 'sans',
    certStyle: 'rows',
    square: false,
  },
  ink: {
    id: 'ink',
    name: 'Ink',
    blurb: 'All black, white type, lime accent',
    page: '#0A0A0A',
    ink: '#F5F5F0',
    muted: 'rgba(245,245,240,0.6)',
    accent: '#D7FF3E',
    onAccent: '#0A0A0A',
    band: '#D7FF3E',
    onBand: '#0A0A0A',
    bandMuted: 'rgba(10,10,10,0.62)',
    card: '#111111',
    cardBorder: 'rgba(245,245,240,0.28)',
    line: 'rgba(245,245,240,0.18)',
    display: 'sans',
    certStyle: 'rows',
    square: true,
  },
  paper: {
    id: 'paper',
    name: 'Paper',
    blurb: 'Classic serif, hairline rules, deep green',
    page: '#FFFFFF',
    ink: '#1A1A1A',
    muted: 'rgba(26,26,26,0.6)',
    accent: '#0B6B4A',
    onAccent: '#FFFFFF',
    band: '#1A1A1A',
    onBand: '#FFFFFF',
    bandMuted: 'rgba(255,255,255,0.6)',
    card: '#FFFFFF',
    cardBorder: 'rgba(26,26,26,0.22)',
    line: 'rgba(26,26,26,0.15)',
    display: 'serif',
    certStyle: 'rows',
    square: true,
  },
  mono: {
    id: 'mono',
    name: 'Mono',
    blurb: 'Spec sheet — monospace, grey, black',
    page: '#E9E9E6',
    ink: '#111111',
    muted: 'rgba(17,17,17,0.6)',
    accent: '#111111',
    onAccent: '#E9E9E6',
    band: '#111111',
    onBand: '#E9E9E6',
    bandMuted: 'rgba(233,233,230,0.6)',
    card: '#E9E9E6',
    cardBorder: '#111111',
    line: 'rgba(17,17,17,0.28)',
    display: 'mono',
    certStyle: 'rows',
    square: true,
  },
  pop: {
    id: 'pop',
    name: 'Pop',
    blurb: 'Yellow, cobalt, chunky colour blocks',
    page: '#FFC800',
    ink: '#111111',
    muted: 'rgba(17,17,17,0.65)',
    accent: '#2547F4',
    onAccent: '#FFFFFF',
    band: '#111111',
    onBand: '#FFFFFF',
    bandMuted: 'rgba(255,255,255,0.62)',
    card: '#FFFFFF',
    cardBorder: '#111111',
    line: '#111111',
    display: 'sans',
    certStyle: 'cards',
    square: false,
  },
  swiss: {
    id: 'swiss',
    name: 'Swiss',
    blurb: 'White, whitespace, one violet accent',
    page: '#FFFFFF',
    ink: '#111111',
    muted: 'rgba(17,17,17,0.55)',
    accent: '#5B21F5',
    onAccent: '#FFFFFF',
    band: '#111111',
    onBand: '#FFFFFF',
    bandMuted: 'rgba(255,255,255,0.6)',
    card: '#FFFFFF',
    cardBorder: 'rgba(17,17,17,0.16)',
    line: 'rgba(17,17,17,0.12)',
    display: 'sans',
    certStyle: 'rows',
    square: true,
  },
};

export const TEMPLATE_IDS = Object.keys(TEMPLATES) as TemplateId[];
export const TEMPLATE_STORAGE_KEY = 'lifevika-portfolio-template';

/** The template the owner explicitly picked, or null if they never picked one. */
export function readSavedTemplate(): TemplateId | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.localStorage.getItem(TEMPLATE_STORAGE_KEY);
    if (saved && (TEMPLATE_IDS as readonly string[]).includes(saved)) {
      return saved as TemplateId;
    }
  } catch {
    // Private mode etc. — treat as never picked.
  }
  return null;
}

/** Template to render: ?template= link first, then the saved pick, then Editorial. */
export function readInitialTemplate(): TemplateId {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('template');
    if (param && (TEMPLATE_IDS as readonly string[]).includes(param)) {
      return param as TemplateId;
    }
    const saved = readSavedTemplate();
    if (saved) return saved;
  }
  return 'editorial';
}

export function saveTemplate(id: TemplateId): void {
  try {
    window.localStorage.setItem(TEMPLATE_STORAGE_KEY, id);
  } catch {
    // Private mode etc. — the choice just won't stick.
  }
}

/** Shareable portfolio link that opens with this template. */
export function portfolioUrl(memberNumber: string, templateId: TemplateId): string {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://life-vika.vercel.app';
  return `${origin}/portfolio/${encodeURIComponent(memberNumber)}?template=${templateId}`;
}
