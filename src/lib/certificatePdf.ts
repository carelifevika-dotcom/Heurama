import { jsPDF } from 'jspdf';
import { TRACK_LABELS, type Certificate } from '../types';

async function loadLogoPngDataUrl(): Promise<{ dataUrl: string; aspect: number } | null> {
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
    const w = img.naturalWidth || 642;
    const h = img.naturalHeight || 102;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return { dataUrl: canvas.toDataURL('image/png'), aspect: w / h };
  } catch {
    return null;
  }
}

export async function downloadCertificatePdf(cert: Certificate): Promise<void> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'letter',
  });

  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const logoAsset = await loadLogoPngDataUrl();
  const isLessonCert = cert.certificateScope === 'lesson' && Boolean(cert.lessonTitle);

  // Warm museum alabaster canvas
  doc.setFillColor(250, 249, 247);
  doc.rect(0, 0, width, height, 'F');

  // Outer obsidian architectural border
  doc.setDrawColor(17, 18, 20);
  doc.setLineWidth(12);
  doc.rect(22, 22, width - 44, height - 44);

  // Inner champagne hairline frame
  doc.setDrawColor(186, 152, 98);
  doc.setLineWidth(1.25);
  doc.rect(38, 38, width - 76, height - 76);

  // Subtle corner hairline ticks inside content frame
  doc.setDrawColor(186, 152, 98);
  doc.setLineWidth(0.9);
  doc.line(54, 148, 72, 148);
  doc.line(54, 148, 54, 166);
  doc.line(width - 54, 148, width - 72, 148);
  doc.line(width - 54, 148, width - 54, 166);
  doc.line(54, height - 54, 72, height - 54);
  doc.line(54, height - 54, 54, height - 72);
  doc.line(width - 54, height - 54, width - 72, height - 54);
  doc.line(width - 54, height - 54, width - 54, height - 72);

  // Top obsidian band
  doc.setFillColor(17, 18, 20);
  doc.rect(39, 39, width - 78, 92, 'F');

  // Subtle champagne hairline rule beneath header
  doc.setFillColor(212, 180, 131);
  doc.rect(39, 130, width - 78, 2, 'F');

  // Official transparent Heurama wordmark in header
  if (logoAsset) {
    try {
      const logoHeight = 22;
      const logoWidth = logoHeight * logoAsset.aspect;
      doc.addImage(logoAsset.dataUrl, 'PNG', 68, 64, logoWidth, logoHeight);
    } catch {
      doc.setTextColor(244, 243, 239);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.text('HEURAMA', 68, 84);
    }
  } else {
    doc.setTextColor(244, 243, 239);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.text('HEURAMA', 68, 84);
  }

  doc.setTextColor(212, 180, 131);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('KNOWLEDGE BEYOND BOUNDARIES', 68, 102);

  doc.setTextColor(212, 180, 131);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const scopeLabel = isLessonCert ? 'Lesson Certificate' : 'Course Certificate';
  doc.text(`${TRACK_LABELS[cert.track] || cert.track}  ·  ${scopeLabel}`, width - 68, 80, {
    align: 'right',
  });

  doc.setTextColor(214, 211, 205);
  doc.setFontSize(9.5);
  doc.text(`Certificate ID: ${cert.id}`, width - 68, 97, { align: 'right' });

  // Centerpiece heading
  doc.setTextColor(140, 106, 54);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('VERIFIED', width / 2, 178, { align: 'center' });

  doc.setTextColor(17, 18, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.text(
    isLessonCert ? 'Certificate of Lesson Completion' : 'Certificate of Completion',
    width / 2,
    214,
    { align: 'center' },
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(92, 95, 102);
  doc.text('This confirms that', width / 2, 250, { align: 'center' });

  // Recipient Name
  const nameFontSize = cert.recipientName.length > 28 ? 25 : 32;
  doc.setTextColor(17, 18, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(nameFontSize);
  doc.text(cert.recipientName, width / 2, 294, { align: 'center', maxWidth: width - 160 });

  // Fine horizontal rule
  doc.setDrawColor(186, 152, 98);
  doc.setLineWidth(1.2);
  doc.line(width / 2 - 170, 310, width / 2 + 170, 310);

  doc.setTextColor(92, 95, 102);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.text(
    isLessonCert
      ? 'has completed the following independent lesson and its required assessment:'
      : 'has completed all required coursework and assessments for:',
    width / 2,
    342,
    { align: 'center' },
  );

  // Lesson or Course Title
  const primaryTitle = isLessonCert ? cert.lessonTitle! : cert.courseTitle;
  doc.setTextColor(17, 18, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19.5);
  const titleLines = doc.splitTextToSize(primaryTitle, width - 160);
  doc.text(titleLines, width / 2, 376, { align: 'center' });

  const descY = titleLines.length > 1 ? 422 : 406;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(92, 95, 102);
  const descText = isLessonCert
    ? `Part of the ${cert.courseTitle} series on Heurama.`
    : cert.track === 'computer-science'
      ? 'Having completed all 20 independent Heurama lessons, lesson assessments, the course assessment, and submitted coding requirements.'
      : 'Having completed all 20 independent Heurama lessons, lesson assessments, and the course assessment.';
  doc.text(descText, width / 2, descY, { align: 'center', maxWidth: width - 200 });

  const issuedDate = new Date(cert.issuedAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // Bottom 3-column signature / date / verified seal block
  doc.setDrawColor(212, 208, 200);
  doc.setLineWidth(0.75);
  doc.line(84, 488, 270, 488);
  doc.line(width - 270, 488, width - 84, 488);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(17, 18, 20);
  doc.text(issuedDate, 177, 506, { align: 'center' });
  doc.text('Heurama', width - 177, 506, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(113, 113, 122);
  doc.text('Date Issued', 177, 520, { align: 'center' });
  doc.text('Issuing Platform', width - 177, 520, { align: 'center' });

  // Clean center Verified seal
  doc.setDrawColor(186, 152, 98);
  doc.setLineWidth(1.5);
  doc.circle(width / 2, 496, 26);
  doc.setDrawColor(17, 18, 20);
  doc.setLineWidth(0.8);
  doc.circle(width / 2, 496, 21.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(17, 18, 20);
  doc.text('VERIFIED', width / 2, 499, { align: 'center' });

  // Honest non-accredited & no-liability notice (no verification URL, no scores)
  doc.setFontSize(7.6);
  doc.setTextColor(120, 120, 128);
  doc.text(
    'Independent, non-accredited educational certificate provided "as is." Not affiliated with any school, university, government body, or licensing agency. Heurama assumes no responsibility or liability for reliance on this document.',
    width / 2,
    height - 56,
    { align: 'center', maxWidth: width - 150 },
  );

  doc.save(`Heurama-Certificate-${cert.id}.pdf`);
}
