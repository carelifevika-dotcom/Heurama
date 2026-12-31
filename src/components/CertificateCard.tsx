import { Download, Printer } from 'lucide-react';
import { useId, useState } from 'react';
import { downloadCertificatePdf } from '../lib/certificatePdf';
import type { Certificate } from '../types';
import { HEURAMA_LOGO_DARK_PATH } from './Navbar';

interface CertificateCardProps {
  cert: Certificate;
  isPrintingThis?: boolean;
  onStartPrint?: (certId: string) => void;
}

function getHeaderTitleParts(track: Certificate['track']): { lead: string; accent: string } {
  if (track === 'healthcare') return { lead: 'Healthcare', accent: 'Studies' };
  if (track === 'business') return { lead: 'Business', accent: 'Studies' };
  return { lead: 'Computer', accent: 'Science' };
}

function buildNotchedRectPath(x: number, y: number, w: number, h: number, r: number): string {
  return [
    `M ${x + r} ${y}`,
    `L ${x + w - r} ${y}`,
    `A ${r} ${r} 0 0 0 ${x + w} ${y + r}`,
    `L ${x + w} ${y + h - r}`,
    `A ${r} ${r} 0 0 0 ${x + w - r} ${y + h}`,
    `L ${x + r} ${y + h}`,
    `A ${r} ${r} 0 0 0 ${x} ${y + h - r}`,
    `L ${x} ${y + r}`,
    `A ${r} ${r} 0 0 0 ${x + r} ${y}`,
    'Z',
  ].join(' ');
}

function buildScallopedCirclePath(cx: number, cy: number, rOuter: number, rInner: number, teeth: number): string {
  const pts: string[] = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i += 1) {
    const a1 = i * step;
    const a2 = a1 + step * 0.5;
    const a3 = (i + 1) * step;
    const x1 = cx + Math.cos(a1) * rInner;
    const y1 = cy + Math.sin(a1) * rInner;
    const x2 = cx + Math.cos(a2) * rOuter;
    const y2 = cy + Math.sin(a2) * rOuter;
    const x3 = cx + Math.cos(a3) * rInner;
    const y3 = cy + Math.sin(a3) * rInner;
    if (i === 0) pts.push(`M ${x1.toFixed(1)} ${y1.toFixed(1)}`);
    pts.push(`Q ${x2.toFixed(1)} ${y2.toFixed(1)} ${x3.toFixed(1)} ${y3.toFixed(1)}`);
  }
  pts.push('Z');
  return pts.join(' ');
}

interface LaurelLeaf {
  tx: number;
  ty: number;
  rot: number;
  scale: number;
}

function generateWreathLeaves(side: 'left' | 'right', cx: number, cy: number, radius: number): LaurelLeaf[] {
  const leaves: LaurelLeaf[] = [];
  const count = 9;
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const angleDeg = side === 'left' ? 128 + t * 98 : 52 - t * 98;
    const rad = (angleDeg * Math.PI) / 180;
    const bx = cx + Math.cos(rad) * radius;
    const by = cy + Math.sin(rad) * radius;
    const scale = 0.72 + Math.sin(t * Math.PI) * 0.34;
    const tangent = side === 'left' ? angleDeg - 90 : angleDeg + 90;
    leaves.push({ tx: bx, ty: by, rot: tangent - 32, scale });
    leaves.push({ tx: bx, ty: by, rot: tangent + 34, scale: scale * 0.92 });
  }
  return leaves;
}

const LEFT_WREATH_LEAVES = generateWreathLeaves('left', 268, 336, 98);
const RIGHT_WREATH_LEAVES = generateWreathLeaves('right', 832, 336, 98);
const LEFT_SEAL_LEAVES = generateWreathLeaves('left', 550, 706, 29);
const RIGHT_SEAL_LEAVES = generateWreathLeaves('right', 550, 706, 29);
const SEAL_PATH = buildScallopedCirclePath(550, 706, 51, 44, 28);
const OUTER_FRAME_PATH = buildNotchedRectPath(19, 19, 1062, 812, 20);
const INNER_FRAME_PATH = buildNotchedRectPath(28, 28, 1044, 794, 15);
const PARCHMENT_CLIP_PATH = buildNotchedRectPath(30, 30, 1040, 790, 14);

function wrapSvgLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  const usedWords = lines.join(' ').split(/\s+/).filter(Boolean).length;
  const remaining = words.slice(usedWords).join(' ');
  if (remaining) {
    lines.push(remaining.length > maxChars + 8 ? `${remaining.slice(0, maxChars + 5)}...` : remaining);
  }
  return lines.slice(0, maxLines);
}

export function CertificateCard({ cert, isPrintingThis = false, onStartPrint }: CertificateCardProps) {
  const [downloading, setDownloading] = useState(false);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const isLessonCert = cert.certificateScope === 'lesson' && Boolean(cert.lessonTitle);
  const headerParts = getHeaderTitleParts(cert.track);
  const eyebrow = isLessonCert ? 'LESSON CERTIFICATE' : 'COURSE CERTIFICATE';

  const issuedDate = new Date(cert.issuedAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const bodyText = isLessonCert
    ? `for successfully completing the independent lesson “${cert.lessonTitle}” within the ${cert.courseTitle} course on Heurama, recognizing dedication to self-directed learning.`
    : `for successfully completing all 20 independent lessons and required assessments in the ${cert.courseTitle} course on Heurama, recognizing dedication to self-directed learning.`;

  const bodyLines = wrapSvgLines(bodyText, 82, 3);
  const recipientFontSize =
    cert.recipientName.length > 34 ? 36 : cert.recipientName.length > 26 ? 42 : 50;

  const isRevoked = cert.status !== 'active';

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadCertificatePdf(cert);
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    if (onStartPrint) {
      onStartPrint(cert.id);
      return;
    }
    document.body.classList.add('printing-certificate');
    const cleanup = () => {
      document.body.classList.remove('printing-certificate');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(cleanup, 1200);
    }, 60);
  };

  const p = (id: string) => `${uid}-${id}`;

  return (
    <div
      className={`overflow-hidden rounded-xl border border-[#C8A14B]/40 bg-[#071A33] shadow-lg ${
        isPrintingThis ? 'print-certificate-only' : 'no-print'
      }`}
    >
      {/* Ornate Heurama Diploma — 11:8.5 Letter Landscape */}
      <div className="relative w-full aspect-[11/8.5] bg-[#071A33]">
        <svg
          viewBox="0 0 1100 850"
          className="block h-full w-full select-none"
          role="img"
          aria-label={`Heurama ${isLessonCert ? 'Lesson' : 'Course'} Certificate for ${cert.recipientName}, Certificate ID ${cert.id}`}
        >
          <defs>
            <linearGradient id={p('navyBg')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#06162C" />
              <stop offset="50%" stopColor="#0B2344" />
              <stop offset="100%" stopColor="#051326" />
            </linearGradient>

            <linearGradient id={p('navyHeader')} x1="0%" y1="0%" x2="100%" y2="35%">
              <stop offset="0%" stopColor="#06172F" />
              <stop offset="50%" stopColor="#0D294F" />
              <stop offset="100%" stopColor="#071B36" />
            </linearGradient>

            <linearGradient id={p('goldFrame')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F5DC89" />
              <stop offset="28%" stopColor="#B88B31" />
              <stop offset="54%" stopColor="#F4DA84" />
              <stop offset="78%" stopColor="#8E671E" />
              <stop offset="100%" stopColor="#E6C262" />
            </linearGradient>

            <linearGradient id={p('goldRibbon')} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#9E7324" />
              <stop offset="24%" stopColor="#F0D075" />
              <stop offset="48%" stopColor="#C49635" />
              <stop offset="72%" stopColor="#F9E5A3" />
              <stop offset="100%" stopColor="#A67A27" />
            </linearGradient>

            <linearGradient id={p('goldTitle')} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#F3DA86" />
              <stop offset="46%" stopColor="#C99B3B" />
              <stop offset="75%" stopColor="#9E7221" />
              <stop offset="100%" stopColor="#6D4B11" />
            </linearGradient>

            <linearGradient id={p('goldLeaf')} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F6DF8F" />
              <stop offset="55%" stopColor="#BA8C31" />
              <stop offset="100%" stopColor="#7C5716" />
            </linearGradient>

            <linearGradient id={p('goldRule')} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#B88B31" stopOpacity="0" />
              <stop offset="18%" stopColor="#D7B257" stopOpacity="1" />
              <stop offset="50%" stopColor="#F2D780" stopOpacity="1" />
              <stop offset="82%" stopColor="#D7B257" stopOpacity="1" />
              <stop offset="100%" stopColor="#B88B31" stopOpacity="0" />
            </linearGradient>

            <radialGradient id={p('parchment')} cx="50%" cy="46%" r="65%">
              <stop offset="0%" stopColor="#FDF9F1" />
              <stop offset="68%" stopColor="#F5EDDC" />
              <stop offset="100%" stopColor="#EAE0CB" />
            </radialGradient>

            <radialGradient id={p('sealGold')} cx="35%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#FBE79F" />
              <stop offset="52%" stopColor="#CC9F3E" />
              <stop offset="100%" stopColor="#7C5817" />
            </radialGradient>

            <clipPath id={p('innerClip')}>
              <path d={PARCHMENT_CLIP_PATH} />
            </clipPath>

            <filter id={p('softShadow')} x="-10%" y="-10%" width="120%" height="120%">
              <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#1A1205" floodOpacity="0.24" />
            </filter>
          </defs>

          {/* Outer Midnight Navy Canvas */}
          <rect width="1100" height="850" fill={`url(#${p('navyBg')})`} />

          {/* Parchment Interior clipped to notched frame */}
          <g clipPath={`url(#${p('innerClip')})`}>
            <rect x="28" y="28" width="1044" height="794" fill={`url(#${p('parchment')})`} />

            {/* Subtle Parchment Linear Micro-Texture */}
            <g opacity="0.03" stroke="#7A5D28" strokeWidth="1">
              {Array.from({ length: 42 }).map((_, i) => (
                <line key={i} x1="30" y1={240 + i * 14} x2="1070" y2={240 + i * 14} />
              ))}
            </g>

            {/* Faint Academic Heurama Monogram Watermark (clean replacement for badge) */}
            <g opacity="0.055" transform="translate(550 458)">
              <circle cx="0" cy="0" r="142" fill="none" stroke="#8C6A36" strokeWidth="3" />
              <circle cx="0" cy="0" r="126" fill="none" stroke="#8C6A36" strokeWidth="1.2" strokeDasharray="5 5" />
              <path
                d="M -46 -62 L -46 62 M 46 -62 L 46 62 M -46 0 L 46 0"
                stroke="#8C6A36"
                strokeWidth="18"
                strokeLinecap="square"
              />
              <path d="M 0 -92 L 10 -78 L 0 -64 L -10 -78 Z" fill="#8C6A36" />
              <path d="M 0 64 L 10 78 L 0 92 L -10 78 Z" fill="#8C6A36" />
            </g>

            {/* Top Curved Deep Navy Banner */}
            <path d="M 28 28 L 1072 28 L 1072 222 Q 550 282 28 222 Z" fill={`url(#${p('navyHeader')})`} />

            {/* Subtle satin fold wave inside top-right navy banner */}
            <path
              d="M 730 248 Q 890 198 1072 108 L 1072 222 Q 920 238 730 248 Z"
              fill="#11325E"
              opacity="0.45"
            />
            <path
              d="M 815 242 Q 950 212 1072 162 L 1072 222 Q 945 236 815 242 Z"
              fill="#071930"
              opacity="0.55"
            />

            {/* Gold Trim along bottom arch of navy header */}
            <path
              d="M 28 222 Q 550 282 1072 222"
              fill="none"
              stroke={`url(#${p('goldFrame')})`}
              strokeWidth="4"
            />
            <path
              d="M 775 246 Q 948 214 1072 164"
              fill="none"
              stroke={`url(#${p('goldFrame')})`}
              strokeWidth="2.5"
            />

            {/* Layered Gold Satin Ribbons sweeping across top-left corner */}
            <path
              d="M 218 28 L 266 28 Q 130 142 28 272 L 28 226 Q 112 122 218 28 Z"
              fill={`url(#${p('goldRibbon')})`}
              opacity="0.92"
              filter={`url(#${p('softShadow')})`}
            />
            <path
              d="M 110 28 L 182 28 Q 92 108 28 190 L 28 134 Q 72 80 110 28 Z"
              fill="#06172F"
              opacity="0.72"
            />
            <path
              d="M 122 28 L 154 28 Q 84 96 28 168 L 28 144 Q 76 86 122 28 Z"
              fill={`url(#${p('goldFrame')})`}
              opacity="0.92"
            />
            <path
              d="M 28 258 Q 132 134 268 28"
              fill="none"
              stroke="#FFF0B8"
              strokeWidth="1.2"
              opacity="0.65"
            />

            {/* Brand Header Flanking Rules + Official Heurama Wordmark */}
            <line x1="316" y1="68" x2="412" y2="68" stroke={`url(#${p('goldRule')})`} strokeWidth="1.6" />
            <image
              href={HEURAMA_LOGO_DARK_PATH}
              x="426"
              y="51"
              width="248"
              height="34"
              preserveAspectRatio="xMidYMid meet"
            />
            <line x1="688" y1="68" x2="784" y2="68" stroke={`url(#${p('goldRule')})`} strokeWidth="1.6" />

            {/* Header Track Title (replaces Behind the Badge) */}
            <text
              x="550"
              y="148"
              textAnchor="middle"
              style={{
                fontFamily: "'Cormorant Garamond', Georgia, serif",
                fontSize: '60px',
                fontStyle: 'italic',
                fontWeight: 700,
              }}
            >
              <tspan fill="#FAF6EC">{headerParts.lead} </tspan>
              <tspan fill={`url(#${p('goldRibbon')})`}>{headerParts.accent}</tspan>
            </text>

            {/* Header Eyebrow (replaces SERVICE OPPORTUNITY) */}
            <text
              x="550"
              y="194"
              textAnchor="middle"
              fill="#F2ECE0"
              style={{
                fontFamily: "'Cinzel', Georgia, serif",
                fontSize: '18.5px',
                fontWeight: 600,
                letterSpacing: '0.28em',
              }}
            >
              {eyebrow}
            </text>

            {/* Left Golden Laurel Wreath */}
            <g>
              <path
                d="M 272 414 Q 178 380 186 284 Q 194 260 212 246"
                fill="none"
                stroke="#9C7122"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              {LEFT_WREATH_LEAVES.map((leaf, idx) => (
                <path
                  key={`l-${idx}`}
                  d="M 0 0 C 8 -8 18 -4 26 0 C 18 5 8 8 0 0 Z"
                  fill={`url(#${p('goldLeaf')})`}
                  stroke="#7D5817"
                  strokeWidth="0.6"
                  transform={`translate(${leaf.tx.toFixed(1)} ${leaf.ty.toFixed(1)}) rotate(${leaf.rot.toFixed(1)}) scale(${leaf.scale.toFixed(2)})`}
                />
              ))}
            </g>

            {/* Right Golden Laurel Wreath */}
            <g>
              <path
                d="M 828 414 Q 922 380 914 284 Q 906 260 888 246"
                fill="none"
                stroke="#9C7122"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              {RIGHT_WREATH_LEAVES.map((leaf, idx) => (
                <path
                  key={`r-${idx}`}
                  d="M 0 0 C 8 -8 18 -4 26 0 C 18 5 8 8 0 0 Z"
                  fill={`url(#${p('goldLeaf')})`}
                  stroke="#7D5817"
                  strokeWidth="0.6"
                  transform={`translate(${leaf.tx.toFixed(1)} ${leaf.ty.toFixed(1)}) rotate(${leaf.rot.toFixed(1)}) scale(${leaf.scale.toFixed(2)})`}
                />
              ))}
            </g>

            {/* Sculpted Metallic Gold CERTIFICATE Title */}
            <text
              x="550"
              y="352"
              textAnchor="middle"
              fill={`url(#${p('goldTitle')})`}
              filter={`url(#${p('softShadow')})`}
              style={{
                fontFamily: "'Cinzel', Georgia, serif",
                fontSize: '68px',
                fontWeight: 700,
                letterSpacing: '0.07em',
              }}
            >
              CERTIFICATE
            </text>

            {/* Curved Navy Ribbon Banner: OF COMPLETION */}
            <g filter={`url(#${p('softShadow')})`}>
              {/* Left & Right Swallowtail Folds */}
              <path
                d="M 282 372 L 324 385 L 312 436 L 266 420 L 292 400 Z"
                fill="#041122"
                stroke={`url(#${p('goldFrame')})`}
                strokeWidth="1.5"
              />
              <path
                d="M 818 372 L 776 385 L 788 436 L 834 420 L 808 400 Z"
                fill="#041122"
                stroke={`url(#${p('goldFrame')})`}
                strokeWidth="1.5"
              />
              {/* Main Curved Banner */}
              <path
                d="M 304 374 Q 550 404 796 374 L 784 430 Q 550 460 316 430 Z"
                fill={`url(#${p('navyHeader')})`}
                stroke={`url(#${p('goldFrame')})`}
                strokeWidth="2.4"
              />
              <path
                d="M 311 380 Q 550 409 789 380 L 780 424 Q 550 453 320 424 Z"
                fill="none"
                stroke="#F2D780"
                strokeWidth="0.7"
                opacity="0.55"
              />
              <text
                x="550"
                y="424"
                textAnchor="middle"
                fill={`url(#${p('goldRibbon')})`}
                style={{
                  fontFamily: "'Cinzel', Georgia, serif",
                  fontSize: '23px',
                  fontWeight: 600,
                  letterSpacing: '0.26em',
                }}
              >
                OF COMPLETION
              </text>
            </g>

            {/* Diamond Divider + PRESENTED TO */}
            <line x1="395" y1="468" x2="534" y2="468" stroke={`url(#${p('goldRule')})`} strokeWidth="1.4" />
            <polygon points="550,462 556,468 550,474 544,468" fill="#B88B31" />
            <line x1="566" y1="468" x2="705" y2="468" stroke={`url(#${p('goldRule')})`} strokeWidth="1.4" />

            <line x1="330" y1="496" x2="438" y2="496" stroke={`url(#${p('goldRule')})`} strokeWidth="1.2" />
            <text
              x="550"
              y="501"
              textAnchor="middle"
              fill="#0B203C"
              style={{
                fontFamily: "'Cinzel', Georgia, serif",
                fontSize: '16px',
                fontWeight: 700,
                letterSpacing: '0.24em',
              }}
            >
              PRESENTED TO
            </text>
            <line x1="662" y1="496" x2="770" y2="496" stroke={`url(#${p('goldRule')})`} strokeWidth="1.2" />

            {/* Recipient Name */}
            <text
              x="550"
              y="554"
              textAnchor="middle"
              fill="#081C38"
              style={{
                fontFamily: "'Cormorant Garamond', Georgia, serif",
                fontSize: `${recipientFontSize}px`,
                fontWeight: 700,
                letterSpacing: '0.01em',
              }}
            >
              {cert.recipientName}
            </text>

            {/* Name Underline */}
            <line x1="185" y1="572" x2="915" y2="572" stroke={`url(#${p('goldRule')})`} strokeWidth="2.2" />

            {/* Italic Serif Body Description */}
            <text
              x="550"
              y="598"
              textAnchor="middle"
              fill="#0F2442"
              style={{
                fontFamily: "'Cormorant Garamond', Georgia, serif",
                fontSize: '19.5px',
                fontStyle: 'italic',
                fontWeight: 600,
              }}
            >
              {bodyLines.map((line, i) => (
                <tspan key={i} x="550" dy={i === 0 ? '0' : '22'}>
                  {line}
                </tspan>
              ))}
            </text>

            {/* Bottom Left Signature Block */}
            <line x1="94" y1="718" x2="424" y2="718" stroke={`url(#${p('goldRule')})`} strokeWidth="2" />
            <text
              x="259"
              y="742"
              textAnchor="middle"
              fill="#091E3B"
              style={{
                fontFamily: "'Cinzel', Georgia, serif",
                fontSize: '18px',
                fontWeight: 700,
                letterSpacing: '0.2em',
              }}
            >
              HEURAMA
            </text>
            <text
              x="259"
              y="760"
              textAnchor="middle"
              fill="#8D6B2E"
              style={{
                fontFamily: "'DM Sans', system-ui, sans-serif",
                fontSize: '9px',
                fontWeight: 600,
                letterSpacing: '0.2em',
              }}
            >
              KNOWLEDGE BEYOND BOUNDARIES
            </text>

            {/* Safe-Zone Certificate ID (Bottom Left, unmistakable & well inside border) */}
            <rect
              x="114"
              y="771"
              width="290"
              height="24"
              rx="3"
              fill="#091E3B"
              fillOpacity="0.06"
              stroke="#B88B31"
              strokeWidth="0.9"
            />
            <text
              x="259"
              y="787"
              textAnchor="middle"
              fill="#081C38"
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: '11.5px',
                fontWeight: 600,
                letterSpacing: '0.06em',
              }}
            >
              ID: {cert.id}
            </text>

            {/* Bottom Right Date Block */}
            <line x1="676" y1="718" x2="1006" y2="718" stroke={`url(#${p('goldRule')})`} strokeWidth="2" />
            <text
              x="841"
              y="742"
              textAnchor="middle"
              fill="#091E3B"
              style={{
                fontFamily: "'Cinzel', Georgia, serif",
                fontSize: '15.5px',
                fontWeight: 700,
                letterSpacing: '0.06em',
              }}
            >
              {issuedDate}
            </text>
            <text
              x="841"
              y="760"
              textAnchor="middle"
              fill="#8D6B2E"
              style={{
                fontFamily: "'DM Sans', system-ui, sans-serif",
                fontSize: '9px',
                fontWeight: 600,
                letterSpacing: '0.22em',
              }}
            >
              DATE ISSUED
            </text>

            {/* Safe-Zone Status (Bottom Right) */}
            <rect
              x="746"
              y="771"
              width="190"
              height="24"
              rx="3"
              fill={isRevoked ? '#9F1239' : '#091E3B'}
              fillOpacity="0.07"
              stroke={isRevoked ? '#BE123C' : '#B88B31'}
              strokeWidth="0.9"
            />
            <text
              x="841"
              y="787"
              textAnchor="middle"
              fill={isRevoked ? '#9F1239' : '#6E5118'}
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: '11px',
                fontWeight: 600,
                letterSpacing: '0.14em',
              }}
            >
              {isRevoked ? 'STATUS: REVOKED' : 'STATUS: VERIFIED'}
            </text>

            {/* Center Rosette Seal + Swallowtail Ribbons (tucked well inside frame) */}
            <g filter={`url(#${p('softShadow')})`}>
              {/* Left ribbon tail */}
              <path
                d="M 544 736 L 516 792 L 502 778 L 484 786 L 510 732 Z"
                fill={`url(#${p('navyHeader')})`}
                stroke={`url(#${p('goldFrame')})`}
                strokeWidth="2"
              />
              {/* Right ribbon tail */}
              <path
                d="M 556 736 L 584 792 L 598 778 L 616 786 L 590 732 Z"
                fill={`url(#${p('navyHeader')})`}
                stroke={`url(#${p('goldFrame')})`}
                strokeWidth="2"
              />
              {/* Scalloped gold rosette */}
              <path d={SEAL_PATH} fill={`url(#${p('sealGold')})`} stroke="#7B5614" strokeWidth="1" />
              <circle cx="550" cy="706" r="39" fill={`url(#${p('navyHeader')})`} stroke="#F2D780" strokeWidth="1.5" />
              <circle cx="550" cy="706" r="34" fill="none" stroke="#B88B31" strokeWidth="0.8" opacity="0.8" />
              {/* Mini inner laurel wreath */}
              <g>
                {LEFT_SEAL_LEAVES.filter((_, i) => i % 2 === 0).map((leaf, idx) => (
                  <path
                    key={`sl-${idx}`}
                    d="M 0 0 C 3 -3 7 -1 10 0 C 7 2 3 3 0 0 Z"
                    fill="#E9C66A"
                    transform={`translate(${leaf.tx.toFixed(1)} ${leaf.ty.toFixed(1)}) rotate(${leaf.rot.toFixed(1)}) scale(0.75)`}
                  />
                ))}
                {RIGHT_SEAL_LEAVES.filter((_, i) => i % 2 === 0).map((leaf, idx) => (
                  <path
                    key={`sr-${idx}`}
                    d="M 0 0 C 3 -3 7 -1 10 0 C 7 2 3 3 0 0 Z"
                    fill="#E9C66A"
                    transform={`translate(${leaf.tx.toFixed(1)} ${leaf.ty.toFixed(1)}) rotate(${leaf.rot.toFixed(1)}) scale(0.75)`}
                  />
                ))}
              </g>
              {/* Clean Academic Heurama "H" Emblem inside seal */}
              <path
                d="M 539 690 L 539 722 M 561 690 L 561 722 M 539 706 L 561 706"
                stroke={`url(#${p('goldRibbon')})`}
                strokeWidth="5"
                strokeLinecap="square"
              />
              <polygon points="550,679 554,685 550,691 546,685" fill="#F6DF90" />
            </g>

            {/* Non-Accredited Disclaimer inside safe inner border */}
            <text
              x="550"
              y="810"
              textAnchor="middle"
              fill="#5D5548"
              style={{
                fontFamily: "'DM Sans', system-ui, sans-serif",
                fontSize: '8.5px',
                fontWeight: 500,
              }}
            >
              Independent, non-accredited educational certificate provided “as is.” Heurama assumes no responsibility or liability for reliance on this document.
            </text>
          </g>

          {/* Double Metallic Gold Filigree Border with Concave Notched Corners */}
          <path d={OUTER_FRAME_PATH} fill="none" stroke={`url(#${p('goldFrame')})`} strokeWidth="3.6" />
          <path d={INNER_FRAME_PATH} fill="none" stroke={`url(#${p('goldFrame')})`} strokeWidth="1.5" />
        </svg>
      </div>

      {/* Action Footer (Hidden during print) */}
      {cert.status === 'active' && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-[#C8A14B]/30 bg-[#0A1D36] px-5 py-3.5">
          <p className="font-mono text-[11px] text-[#E8D5A8]">
            Certificate ID: <span className="font-semibold text-white">{cert.id}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-[#D4B483]/50 bg-white/5 px-4 text-xs font-medium text-[#FAF6EC] transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5 text-[#D4B483]" aria-hidden="true" />
              Print Certificate
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex h-9 items-center gap-2 rounded-full bg-[#D4B483] px-4 text-xs font-semibold text-[#071A33] transition-colors hover:bg-[#E7CA94] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {downloading ? 'Preparing PDF...' : 'Download PDF'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
