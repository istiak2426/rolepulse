import { jsPDF } from 'jspdf';

function isHeadingLine(line: string): boolean {
  const t = line.trim();
  if (!t || t.length > 64) return false;
  if (t.startsWith('-') || t.startsWith('•')) return false;
  return (
    /^[A-Z][A-Z\s&/().'-]{3,}$/.test(t) ||
    /^(HOW I WORK|TOOLKIT|PROBLEMS I'VE SOLVED|PROFESSIONAL SUMMARY|CORE COMPETENCIES|PROFESSIONAL EXPERIENCE|WORK EXPERIENCE|EXPERIENCE|EDUCATION|SELECTED PROJECTS|SKILLS|ACHIEVEMENTS)/i.test(t)
  );
}

function buildTailoredPdfDoc(params: {
  content: string;
  docTitle?: string;
}): jsPDF {
  const { content, docTitle } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  if (docTitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(docTitle, margin, y);
    y += 14;
  }

  const rawLines = content.replace(/\r\n/g, '\n').split('\n');

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i].trimEnd();
    const trimmed = raw.trim();

    if (!trimmed) {
      y += 7;
      continue;
    }

    if (i === 0 && !docTitle) {
      ensureSpace(22);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(15, 23, 42);
      doc.text(trimmed, margin, y);
      y += 19;
      continue;
    }

    if (isHeadingLine(trimmed)) {
      ensureSpace(24);
      y += 4;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(29, 78, 216);
      doc.text(trimmed, margin, y);
      y += 4;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.75);
      doc.line(margin, y, pageWidth - margin, y);
      y += 12;
      continue;
    }

    const isSubjectLine = /^Subject:/i.test(trimmed);
    const isRoleLine =
      isSubjectLine ||
      (trimmed.includes(' | ') &&
        (trimmed.includes('202') || trimmed.includes('Present') || trimmed.includes('Dhaka')));

    doc.setFont('helvetica', isRoleLine ? 'bold' : 'normal');
    doc.setFontSize(isSubjectLine ? 10 : isRoleLine ? 9.8 : 9.4);
    doc.setTextColor(isRoleLine ? 15 : 30, isRoleLine ? 23 : 41, isRoleLine ? 42 : 59);

    const wrapped = doc.splitTextToSize(trimmed, maxWidth);
    for (const part of wrapped) {
      ensureSpace(13);
      doc.text(part, margin, y);
      y += 12.6;
    }
  }

  return doc;
}

export function downloadTailoredPdf(params: {
  filename: string;
  content: string;
  docTitle?: string;
}): void {
  const { filename, content, docTitle } = params;
  if (!content.trim()) return;
  const doc = buildTailoredPdfDoc({ content, docTitle });
  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export function generateTailoredPdfBase64(params: {
  content: string;
  docTitle?: string;
}): string {
  const doc = buildTailoredPdfDoc(params);
  const dataUri = doc.output('datauristring');
  const commaIdx = dataUri.indexOf(',');
  return commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : '';
}
