import { jsPDF } from 'jspdf';
import type { Certificate } from '../types';

function getHeaderTitleParts(track: Certificate['track']): { lead: string; accent: string } {
  if (track === 'healthcare') return { lead: 'Healthcare', accent: 'Studies' };
  if (track === 'business') return { lead: 'Business', accent: 'Studies' };
  return { lead: 'Computer', accent: 'Science' };
}

async function loadLogoImage(): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('timeout')), 2500);
      img.onload = () => {
        window.clearTimeout(timer);
        resolve();
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('load failed'));
      };
      img.src = '/assets/aistudio/heurama_logo_dark.png';
    });
    return img;
  } catch {
    return null;
  }
}

function traceNotchedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arc(x + w, y, r, Math.PI, Math.PI / 2, true);
  ctx.lineTo(x + w, y + h - r);
  ctx.arc(x + w, y + h, r, -Math.PI / 2, Math.PI, true);
  ctx.lineTo(x + r, y + h);
  ctx.arc(x, y + h, r, 0, -Math.PI / 2, true);
  ctx.lineTo(x, y + r);
  ctx.arc(x, y, r, Math.PI / 2, 0, true);
  ctx.closePath();
}

function drawLaurelWreath(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  cx: number,
  cy: number,
  radius: number,
  count: number,
  leafScale = 1,
): void {
  const leafGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  leafGrad.addColorStop(0, '#F6DF8F');
  leafGrad.addColorStop(0.55, '#BA8C31');
  leafGrad.addColorStop(1, '#7C5716');

  // Stem arc
  ctx.save();
  ctx.strokeStyle = '#9C7122';
  ctx.lineWidth = 4.5 * leafScale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (side === 'left') {
    ctx.arc(cx, cy, radius, (124 * Math.PI) / 180, (232 * Math.PI) / 180);
  } else {
    ctx.arc(cx, cy, radius, (56 * Math.PI) / 180, (-52 * Math.PI) / 180, true);
  }
  ctx.stroke();

  // Leaves
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const angleDeg = side === 'left' ? 128 + t * 98 : 52 - t * 98;
    const rad = (angleDeg * Math.PI) / 180;
    const bx = cx + Math.cos(rad) * radius;
    const by = cy + Math.sin(rad) * radius;
    const s = (0.72 + Math.sin(t * Math.PI) * 0.34) * leafScale * 2;
    const tangent = side === 'left' ? angleDeg - 90 : angleDeg + 90;

    for (const offset of [-32, 34]) {
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(((tangent + offset) * Math.PI) / 180);
      ctx.scale(s, s);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(8, -8, 18, -4, 26, 0);
      ctx.bezierCurveTo(18, 5, 8, 8, 0, 0);
      ctx.closePath();
      ctx.fillStyle = leafGrad;
      ctx.fill();
      ctx.strokeStyle = '#7D5817';
      ctx.lineWidth = 0.6;
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  const usedCount = lines.join(' ').split(/\s+/).filter(Boolean).length;
  const tail = words.slice(usedCount).join(' ');
  if (tail) {
    lines.push(tail);
  }
  return lines.slice(0, maxLines);
}

function drawGoldRule(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number, width: number): void {
  const grad = ctx.createLinearGradient(x1, y, x2, y);
  grad.addColorStop(0, 'rgba(184, 139, 49, 0)');
  grad.addColorStop(0.18, 'rgba(215, 178, 87, 1)');
  grad.addColorStop(0.5, 'rgba(242, 215, 128, 1)');
  grad.addColorStop(0.82, 'rgba(215, 178, 87, 1)');
  grad.addColorStop(1, 'rgba(184, 139, 49, 0)');
  ctx.save();
  ctx.strokeStyle = grad;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

function traceScallopedCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  teeth: number,
): void {
  const step = (Math.PI * 2) / teeth;
  ctx.beginPath();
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
    if (i === 0) ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(x2, y2, x3, y3);
  }
  ctx.closePath();
}

async function renderCertificateCanvas(cert: Certificate): Promise<HTMLCanvasElement> {
  // 2x high-DPI coordinate space matching CertificateCard (1100 x 850 -> 2200 x 1700)
  const W = 2200;
  const H = 1700;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to initialize certificate canvas.');

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => window.setTimeout(resolve, 1800)),
      ]);
    } catch {
      // Proceed with fallback fonts
    }
  }

  const logoImg = await loadLogoImage();
  const isLessonCert = cert.certificateScope === 'lesson' && Boolean(cert.lessonTitle);
  const headerParts = getHeaderTitleParts(cert.track);
  const eyebrow = isLessonCert ? 'LESSON CERTIFICATE' : 'COURSE CERTIFICATE';
  const issuedDate = new Date(cert.issuedAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const isRevoked = cert.status !== 'active';

  // Gradients
  const navyBg = ctx.createLinearGradient(0, 0, W, H);
  navyBg.addColorStop(0, '#06162C');
  navyBg.addColorStop(0.5, '#0B2344');
  navyBg.addColorStop(1, '#051326');

  const navyHeader = ctx.createLinearGradient(0, 0, W, 600);
  navyHeader.addColorStop(0, '#06172F');
  navyHeader.addColorStop(0.5, '#0D294F');
  navyHeader.addColorStop(1, '#071B36');

  const goldFrame = ctx.createLinearGradient(0, 0, W, H);
  goldFrame.addColorStop(0, '#F5DC89');
  goldFrame.addColorStop(0.28, '#B88B31');
  goldFrame.addColorStop(0.54, '#F4DA84');
  goldFrame.addColorStop(0.78, '#8E671E');
  goldFrame.addColorStop(1, '#E6C262');

  const goldRibbon = ctx.createLinearGradient(0, 560, 560, 0);
  goldRibbon.addColorStop(0, '#9E7324');
  goldRibbon.addColorStop(0.24, '#F0D075');
  goldRibbon.addColorStop(0.48, '#C49635');
  goldRibbon.addColorStop(0.72, '#F9E5A3');
  goldRibbon.addColorStop(1, '#A67A27');

  // 1. Outer midnight navy canvas
  ctx.fillStyle = navyBg;
  ctx.fillRect(0, 0, W, H);

  // 2. Parchment interior clipped to inner notched frame
  ctx.save();
  traceNotchedRect(ctx, 60, 60, 2080, 1580, 28);
  ctx.clip();

  const parchment = ctx.createRadialGradient(1100, 780, 80, 1100, 780, 1430);
  parchment.addColorStop(0, '#FDF9F1');
  parchment.addColorStop(0.68, '#F5EDDC');
  parchment.addColorStop(1, '#EAE0CB');
  ctx.fillStyle = parchment;
  ctx.fillRect(56, 56, 2088, 1588);

  // Subtle parchment lines
  ctx.strokeStyle = 'rgba(122, 93, 40, 0.035)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 42; i += 1) {
    const ly = 480 + i * 28;
    ctx.beginPath();
    ctx.moveTo(60, ly);
    ctx.lineTo(2140, ly);
    ctx.stroke();
  }

  // Faint geometric Heurama H monogram watermark
  ctx.save();
  ctx.translate(1100, 916);
  ctx.globalAlpha = 0.055;
  ctx.strokeStyle = '#8C6A36';
  ctx.fillStyle = '#8C6A36';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, 284, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([10, 10]);
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 252, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 36;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(-92, -124);
  ctx.lineTo(-92, 124);
  ctx.moveTo(92, -124);
  ctx.lineTo(92, 124);
  ctx.moveTo(-92, 0);
  ctx.lineTo(92, 0);
  ctx.stroke();
  ctx.restore();

  // Top curved navy header banner
  ctx.beginPath();
  ctx.moveTo(56, 56);
  ctx.lineTo(2144, 56);
  ctx.lineTo(2144, 444);
  ctx.quadraticCurveTo(1100, 564, 56, 444);
  ctx.closePath();
  ctx.fillStyle = navyHeader;
  ctx.fill();

  // Subtle satin fold waves on top-right
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = '#11325E';
  ctx.beginPath();
  ctx.moveTo(1460, 496);
  ctx.quadraticCurveTo(1780, 396, 2144, 216);
  ctx.lineTo(2144, 444);
  ctx.quadraticCurveTo(1840, 476, 1460, 496);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#071930';
  ctx.beginPath();
  ctx.moveTo(1630, 484);
  ctx.quadraticCurveTo(1900, 424, 2144, 324);
  ctx.lineTo(2144, 444);
  ctx.quadraticCurveTo(1890, 472, 1630, 484);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Gold edge trim along arch
  ctx.strokeStyle = goldFrame;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(56, 444);
  ctx.quadraticCurveTo(1100, 564, 2144, 444);
  ctx.stroke();

  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(1550, 492);
  ctx.quadraticCurveTo(1896, 428, 2144, 328);
  ctx.stroke();

  // Layered gold satin ribbons top-left
  ctx.save();
  ctx.shadowColor = 'rgba(10, 10, 10, 0.35)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = goldRibbon;
  ctx.beginPath();
  ctx.moveTo(436, 56);
  ctx.lineTo(532, 56);
  ctx.quadraticCurveTo(260, 284, 56, 544);
  ctx.lineTo(56, 452);
  ctx.quadraticCurveTo(224, 244, 436, 56);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = '#06172F';
  ctx.beginPath();
  ctx.moveTo(220, 56);
  ctx.lineTo(364, 56);
  ctx.quadraticCurveTo(184, 216, 56, 380);
  ctx.lineTo(56, 268);
  ctx.quadraticCurveTo(144, 160, 220, 56);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = goldFrame;
  ctx.beginPath();
  ctx.moveTo(244, 56);
  ctx.lineTo(308, 56);
  ctx.quadraticCurveTo(168, 192, 56, 336);
  ctx.lineTo(56, 288);
  ctx.quadraticCurveTo(152, 172, 244, 56);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 240, 184, 0.65)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(56, 516);
  ctx.quadraticCurveTo(264, 268, 536, 56);
  ctx.stroke();

  // Official Heurama wordmark flanked by gold rules
  drawGoldRule(ctx, 632, 824, 136, 3);
  drawGoldRule(ctx, 1376, 1568, 136, 3);
  if (logoImg) {
    const aspect = (logoImg.naturalWidth || 642) / (logoImg.naturalHeight || 102);
    const lh = 58;
    const lw = Math.min(490, lh * aspect);
    ctx.drawImage(logoImg, 1100 - lw / 2, 136 - lh / 2, lw, lh);
  } else {
    ctx.fillStyle = '#F7F3EA';
    ctx.font = "600 58px 'Cinzel', Georgia, serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('H E U R A M A', 1100, 138);
  }

  // Header Track Title (ivory + gold italic serif)
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.font = "italic 700 120px 'Cormorant Garamond', Georgia, serif";
  const leadTxt = `${headerParts.lead} `;
  const accentTxt = headerParts.accent;
  const totalTitleW = ctx.measureText(leadTxt).width + ctx.measureText(accentTxt).width;
  const startX = 1100 - totalTitleW / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FAF6EC';
  ctx.fillText(leadTxt, startX, 296);
  const accentGrad = ctx.createLinearGradient(0, 220, 0, 310);
  accentGrad.addColorStop(0, '#F8E39A');
  accentGrad.addColorStop(0.55, '#D8AE4D');
  accentGrad.addColorStop(1, '#A97C28');
  ctx.fillStyle = accentGrad;
  ctx.fillText(accentTxt, startX + ctx.measureText(leadTxt).width, 296);
  ctx.restore();

  // Header eyebrow
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F2ECE0';
  ctx.font = "600 37px 'Cinzel', Georgia, serif";
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '10px';
  }
  ctx.fillText(eyebrow, 1100, 388);
  ctx.restore();

  // Laurel Wreaths flanking CERTIFICATE
  drawLaurelWreath(ctx, 'left', 536, 672, 196, 9, 1);
  drawLaurelWreath(ctx, 'right', 1664, 672, 196, 9, 1);

  // CERTIFICATE title (metallic gold gradient)
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(26, 18, 5, 0.25)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;
  const titleGrad = ctx.createLinearGradient(0, 608, 0, 712);
  titleGrad.addColorStop(0, '#F3DA86');
  titleGrad.addColorStop(0.46, '#C99B3B');
  titleGrad.addColorStop(0.75, '#9E7221');
  titleGrad.addColorStop(1, '#6D4B11');
  ctx.fillStyle = titleGrad;
  ctx.font = "700 136px 'Cinzel', Georgia, serif";
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '8px';
  }
  ctx.fillText('CERTIFICATE', 1100, 704);
  ctx.restore();

  // Curved navy ribbon banner: OF COMPLETION
  ctx.save();
  ctx.shadowColor = 'rgba(10, 12, 16, 0.28)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#041122';
  ctx.strokeStyle = goldFrame;
  ctx.lineWidth = 3;
  // Left swallowtail
  ctx.beginPath();
  ctx.moveTo(564, 744);
  ctx.lineTo(648, 770);
  ctx.lineTo(624, 872);
  ctx.lineTo(532, 840);
  ctx.lineTo(584, 800);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Right swallowtail
  ctx.beginPath();
  ctx.moveTo(1636, 744);
  ctx.lineTo(1552, 770);
  ctx.lineTo(1576, 872);
  ctx.lineTo(1668, 840);
  ctx.lineTo(1616, 800);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Main banner
  ctx.fillStyle = navyHeader;
  ctx.lineWidth = 4.8;
  ctx.beginPath();
  ctx.moveTo(608, 748);
  ctx.quadraticCurveTo(1100, 808, 1592, 748);
  ctx.lineTo(1568, 860);
  ctx.quadraticCurveTo(1100, 920, 632, 860);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  const subRibbonGrad = ctx.createLinearGradient(0, 800, 0, 860);
  subRibbonGrad.addColorStop(0, '#FBE59D');
  subRibbonGrad.addColorStop(1, '#CFA03D');
  ctx.fillStyle = subRibbonGrad;
  ctx.font = "600 46px 'Cinzel', Georgia, serif";
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '12px';
  }
  ctx.fillText('OF COMPLETION', 1100, 848);
  ctx.restore();

  // Diamond divider + PRESENTED TO
  drawGoldRule(ctx, 790, 1068, 936, 2.8);
  drawGoldRule(ctx, 1132, 1410, 936, 2.8);
  ctx.fillStyle = '#B88B31';
  ctx.beginPath();
  ctx.moveTo(1100, 924);
  ctx.lineTo(1112, 936);
  ctx.lineTo(1100, 948);
  ctx.lineTo(1088, 936);
  ctx.closePath();
  ctx.fill();

  drawGoldRule(ctx, 660, 876, 992, 2.4);
  drawGoldRule(ctx, 1324, 1540, 992, 2.4);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0B203C';
  ctx.font = "700 32px 'Cinzel', Georgia, serif";
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '8px';
  }
  ctx.fillText('PRESENTED TO', 1100, 1002);
  ctx.restore();

  // Recipient Name
  const nameSize = cert.recipientName.length > 34 ? 72 : cert.recipientName.length > 26 ? 84 : 100;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#081C38';
  ctx.font = `700 ${nameSize}px 'Cormorant Garamond', Georgia, serif`;
  ctx.fillText(cert.recipientName, 1100, 1108, 1560);
  ctx.restore();

  // Name underline
  drawGoldRule(ctx, 370, 1830, 1144, 4.4);

  // Body description
  const bodyText = isLessonCert
    ? `for successfully completing the independent lesson “${cert.lessonTitle}” within the ${cert.courseTitle} course on Heurama, recognizing dedication to self-directed learning.`
    : `for successfully completing all 20 independent lessons and required assessments in the ${cert.courseTitle} course on Heurama, recognizing dedication to self-directed learning.`;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F2442';
  ctx.font = "italic 600 39px 'Cormorant Garamond', Georgia, serif";
  const lines = wrapLines(ctx, bodyText, 1620, 3);
  lines.forEach((line, idx) => {
    ctx.fillText(line, 1100, 1196 + idx * 44, 1700);
  });
  ctx.restore();

  // Bottom Left Signature Block
  drawGoldRule(ctx, 188, 848, 1436, 4);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#091E3B';
  ctx.font = "700 36px 'Cinzel', Georgia, serif";
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '7px';
  }
  ctx.fillText('HEURAMA', 518, 1484);
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '4px';
  }
  ctx.fillStyle = '#8D6B2E';
  ctx.font = "600 18px 'DM Sans', sans-serif";
  ctx.fillText('KNOWLEDGE BEYOND BOUNDARIES', 518, 1520);
  ctx.restore();

  // Safe-zone Certificate ID Box (Bottom Left)
  ctx.save();
  ctx.fillStyle = 'rgba(9, 30, 59, 0.06)';
  ctx.strokeStyle = '#B88B31';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(228, 1542, 580, 48, 6);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#081C38';
  ctx.font = "600 23px 'JetBrains Mono', monospace";
  ctx.fillText(`ID: ${cert.id}`, 518, 1574);
  ctx.restore();

  // Bottom Right Date Block
  drawGoldRule(ctx, 1352, 2012, 1436, 4);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#091E3B';
  ctx.font = "700 31px 'Cinzel', Georgia, serif";
  ctx.fillText(issuedDate, 1682, 1484);
  ctx.fillStyle = '#8D6B2E';
  ctx.font = "600 18px 'DM Sans', sans-serif";
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '4px';
  }
  ctx.fillText('DATE ISSUED', 1682, 1520);
  ctx.restore();

  // Safe-zone Status Box (Bottom Right)
  ctx.save();
  ctx.fillStyle = isRevoked ? 'rgba(159, 18, 57, 0.07)' : 'rgba(9, 30, 59, 0.07)';
  ctx.strokeStyle = isRevoked ? '#BE123C' : '#B88B31';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(1492, 1542, 380, 48, 6);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = isRevoked ? '#9F1239' : '#6E5118';
  ctx.font = "600 22px 'JetBrains Mono', monospace";
  ctx.fillText(isRevoked ? 'STATUS: REVOKED' : 'STATUS: VERIFIED', 1682, 1574);
  ctx.restore();

  // Center Rosette Seal + Swallowtail Ribbons (cleanly inside bottom frame!)
  ctx.save();
  ctx.shadowColor = 'rgba(10, 10, 15, 0.28)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = navyHeader;
  ctx.strokeStyle = goldFrame;
  ctx.lineWidth = 4;
  // Left ribbon tail
  ctx.beginPath();
  ctx.moveTo(1088, 1472);
  ctx.lineTo(1032, 1584);
  ctx.lineTo(1004, 1556);
  ctx.lineTo(968, 1572);
  ctx.lineTo(1020, 1464);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Right ribbon tail
  ctx.beginPath();
  ctx.moveTo(1112, 1472);
  ctx.lineTo(1168, 1584);
  ctx.lineTo(1196, 1556);
  ctx.lineTo(1232, 1572);
  ctx.lineTo(1180, 1464);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Scalloped gold rosette
  const sealGold = ctx.createRadialGradient(1070, 1380, 10, 1100, 1412, 108);
  sealGold.addColorStop(0, '#FBE79F');
  sealGold.addColorStop(0.52, '#CC9F3E');
  sealGold.addColorStop(1, '#7C5817');
  traceScallopedCircle(ctx, 1100, 1412, 102, 88, 28);
  ctx.fillStyle = sealGold;
  ctx.fill();
  ctx.strokeStyle = '#7B5614';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Inner navy seal circle
  ctx.beginPath();
  ctx.arc(1100, 1412, 78, 0, Math.PI * 2);
  ctx.fillStyle = navyHeader;
  ctx.fill();
  ctx.strokeStyle = '#F2D780';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(1100, 1412, 68, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(184, 139, 49, 0.8)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Mini H crest inside seal
  ctx.save();
  ctx.strokeStyle = '#F3D67B';
  ctx.lineWidth = 10;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(1078, 1382);
  ctx.lineTo(1078, 1444);
  ctx.moveTo(1122, 1382);
  ctx.lineTo(1122, 1444);
  ctx.moveTo(1078, 1413);
  ctx.lineTo(1122, 1413);
  ctx.stroke();
  ctx.fillStyle = '#F6DF90';
  ctx.beginPath();
  ctx.moveTo(1100, 1358);
  ctx.lineTo(1108, 1370);
  ctx.lineTo(1100, 1382);
  ctx.lineTo(1092, 1370);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Non-accredited disclaimer safely inside inner border
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#5D5548';
  ctx.font = "500 17px 'DM Sans', sans-serif";
  ctx.fillText(
    'Independent, non-accredited educational certificate provided “as is.” Heurama assumes no responsibility or liability for reliance on this document.',
    1100,
    1620,
    1940,
  );
  ctx.restore();

  ctx.restore(); // end parchment clip

  // Double metallic gold border with concave notched corners
  ctx.save();
  traceNotchedRect(ctx, 38, 38, 2124, 1624, 40);
  ctx.strokeStyle = goldFrame;
  ctx.lineWidth = 7.2;
  ctx.stroke();

  traceNotchedRect(ctx, 56, 56, 2088, 1588, 30);
  ctx.strokeStyle = goldFrame;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  return canvas;
}

export async function downloadCertificatePdf(cert: Certificate): Promise<void> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'letter',
  });

  const width = doc.internal.pageSize.getWidth(); // 792
  const height = doc.internal.pageSize.getHeight(); // 612

  // Safe white print margin so non-borderless printers never clip the Certificate ID or gold border
  const margin = 14;
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, width, height, 'F');

  const canvas = await renderCertificateCanvas(cert);
  const dataUrl = canvas.toDataURL('image/png');
  doc.addImage(dataUrl, 'PNG', margin, margin, width - margin * 2, height - margin * 2, undefined, 'FAST');

  doc.save(`Heurama-Certificate-${cert.id}.pdf`);
}
