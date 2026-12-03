import jsPDF from 'jspdf';
import { MONTHS, MonthShort, Payment, SchoolSettings, Student } from '../types/tuition';
import { computeStudentYearSummary, formatCurrency } from './calculations';
import {
  getDisplayCenterName,
  getMonthFullLabel,
  getMonthShortLabel,
  getTranslations,
  Language,
} from './i18n';

export const APP_LOGO_PATH = '/assets/aistudio/image_196106ae.png';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export interface InvoiceExportParams {
  lang: Language;
  student: Student;
  payments: Payment[];
  settings: SchoolSettings;
  year: number;
  mode: 'month' | 'year';
  month?: MonthShort;
  focusedPayment?: Payment | null;
}

export async function downloadStudentInvoicePDF({
  lang,
  student,
  payments,
  settings,
  year,
  mode,
  month,
  focusedPayment,
}: InvoiceExportParams): Promise<void> {
  const t = getTranslations(lang);

  if (typeof document !== 'undefined' && 'fonts' in document) {
    await document.fonts.ready;
  }

  const width = 1240;
  const height = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  const margin = 84;
  const contentWidth = width - margin * 2;
  let y = 80;

  const logo = await loadImage(APP_LOGO_PATH);
  if (logo) {
    const targetH = 68;
    const targetW = (logo.width / logo.height) * targetH;
    ctx.drawImage(logo, margin, y, targetW, targetH);
  }

  const centerName = getDisplayCenterName(settings.schoolName, lang);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 24px "Plus Jakarta Sans", "Noto Sans Khmer", sans-serif';
  const maxHeaderW = contentWidth - 250;
  const words = centerName.split(' ');
  const headerLines: string[] = [];
  let currentLine = '';
  for (const w of words) {
    const testLine = currentLine ? `${currentLine} ${w}` : w;
    if (ctx.measureText(testLine).width > maxHeaderW && currentLine) {
      headerLines.push(currentLine);
      currentLine = w;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) headerLines.push(currentLine);

  const displayLines = headerLines.slice(0, 2);
  displayLines.forEach((line, idx) => {
    ctx.fillText(line, width - margin, y + 26 + idx * 30);
  });

  ctx.fillStyle = '#64748B';
  ctx.font = '500 19px "DM Sans", "Noto Sans Khmer", sans-serif';
  ctx.fillText(
    `${t.invoices.academicYear} ${year}`,
    width - margin,
    y + 26 + displayLines.length * 30 + 6
  );

  y += Math.max(108, 40 + displayLines.length * 30 + 34);

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(margin, y);
  ctx.lineTo(width - margin, y);
  ctx.stroke();

  y += 54;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#2563EB';
  ctx.font = '700 34px "Noto Sans Khmer", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(t.invoices.sheetTitle, margin, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = '600 22px "Plus Jakarta Sans", "Noto Sans Khmer", sans-serif';
  const invoiceNo = focusedPayment
    ? focusedPayment.paymentId
    : `INV-${student.studentId}-${year}${mode === 'month' && month ? `-${month}` : ''}`;
  ctx.fillText(`${t.invoices.invoiceNo}: ${invoiceNo}`, width - margin, y - 4);

  y += 38;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = '500 20px "DM Sans", "Noto Sans Khmer", sans-serif';
  const subtitle =
    mode === 'month' && month
      ? `${t.invoices.sheetSubMonth} — ${getMonthFullLabel(month, lang)} ${year}`
      : `${t.invoices.sheetSubYear} — ${year}`;
  ctx.fillText(subtitle, margin, y);

  ctx.textAlign = 'right';
  ctx.fillText(
    `${t.invoices.issueDate}: ${
      focusedPayment?.paymentDate || new Date().toISOString().slice(0, 10)
    }`,
    width - margin,
    y
  );

  y += 44;

  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.fillRect(margin, y, contentWidth, 146);
  ctx.strokeRect(margin, y, contentWidth, 146);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = '500 18px "DM Sans", "Noto Sans Khmer", sans-serif';
  ctx.fillText(t.invoices.studentName, margin + 28, y + 36);
  ctx.fillText(t.invoices.studentId, margin + 440, y + 36);
  ctx.fillText(t.invoices.classGroup, margin + 780, y + 36);

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 24px "Plus Jakarta Sans", "Noto Sans Khmer", sans-serif';
  ctx.fillText(student.studentName, margin + 28, y + 72);
  ctx.fillText(student.studentId, margin + 440, y + 72);
  ctx.fillText(student.classGroup, margin + 780, y + 72);

  ctx.fillStyle = '#64748B';
  ctx.font = '500 18px "DM Sans", "Noto Sans Khmer", sans-serif';
  ctx.fillText(
    `${t.invoices.phone}: ${student.phone || '—'}`,
    margin + 28,
    y + 116
  );
  ctx.fillText(
    `${t.invoices.monthlyFee}: ${formatCurrency(
      student.monthlyFee,
      settings.currency
    )}`,
    margin + 440,
    y + 116
  );

  y += 190;

  const yearSummary = computeStudentYearSummary(student, payments, year);

  ctx.fillStyle = '#EFF6FF';
  ctx.fillRect(margin, y, contentWidth, 54);
  ctx.strokeStyle = '#BFDBFE';
  ctx.strokeRect(margin, y, contentWidth, 54);

  ctx.fillStyle = '#1E3A8A';
  ctx.font = '700 19px "DM Sans", "Noto Sans Khmer", sans-serif';
  ctx.textAlign = 'left';

  if (mode === 'month' && month) {
    const cell = yearSummary.monthlyCells[month];
    const txList = focusedPayment ? [focusedPayment] : cell.transactions;

    ctx.fillText(t.invoices.paymentId, margin + 20, y + 34);
    ctx.fillText(t.invoices.period, margin + 320, y + 34);
    ctx.fillText(t.invoices.method, margin + 520, y + 34);
    ctx.fillText(t.invoices.date, margin + 720, y + 34);
    ctx.textAlign = 'right';
    ctx.fillText(t.invoices.amount, width - margin - 20, y + 34);

    y += 54;

    if (txList.length === 0) {
      ctx.fillStyle = '#64748B';
      ctx.font = '500 20px "DM Sans", "Noto Sans Khmer", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `${t.invoices.noPaymentForMonth} ${formatCurrency(
          cell.expected,
          settings.currency
        )}`,
        width / 2,
        y + 52
      );
      y += 90;
    } else {
      for (const tx of txList) {
        ctx.strokeStyle = '#E2E8F0';
        ctx.strokeRect(margin, y, contentWidth, 54);
        ctx.fillStyle = '#0F172A';
        ctx.font = '500 19px "JetBrains Mono", "DM Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(tx.paymentId, margin + 20, y + 34);
        ctx.font = '500 19px "DM Sans", "Noto Sans Khmer", sans-serif';
        ctx.fillText(
          `${getMonthShortLabel(tx.month, lang)} ${tx.year}`,
          margin + 320,
          y + 34
        );
        ctx.fillText(tx.paymentMethod, margin + 520, y + 34);
        ctx.fillText(tx.paymentDate, margin + 720, y + 34);
        ctx.textAlign = 'right';
        ctx.font = '700 20px "DM Sans", sans-serif';
        ctx.fillText(
          formatCurrency(tx.amountPaid, settings.currency),
          width - margin - 20,
          y + 34
        );
        y += 54;
      }
    }

    y += 36;

    const boxX = width - margin - 460;
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#E2E8F0';
    ctx.fillRect(boxX, y, 460, 170);
    ctx.strokeRect(boxX, y, 460, 170);

    const drawTotalLine = (
      label: string,
      value: string,
      offsetY: number,
      color = '#0F172A',
      bold = false
    ) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#475569';
      ctx.font = `${bold ? '700' : '500'} 20px "DM Sans", "Noto Sans Khmer", sans-serif`;
      ctx.fillText(label, boxX + 24, y + offsetY);
      ctx.textAlign = 'right';
      ctx.fillStyle = color;
      ctx.font = `700 22px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(value, width - margin - 24, y + offsetY);
    };

    drawTotalLine(
      `${t.invoices.monthlyFee}:`,
      formatCurrency(cell.expected, settings.currency),
      44
    );
    drawTotalLine(
      `${t.invoices.totalPaid}:`,
      formatCurrency(cell.paid, settings.currency),
      92,
      '#15803D',
      true
    );
    drawTotalLine(
      `${t.invoices.balanceDue}:`,
      formatCurrency(cell.remaining, settings.currency),
      140,
      cell.remaining > 0 ? '#DC2626' : '#15803D',
      true
    );
    y += 220;
  } else {
    ctx.fillText(t.invoices.monthCol, margin + 20, y + 34);
    ctx.textAlign = 'right';
    ctx.fillText(t.invoices.expectedCol, margin + 480, y + 34);
    ctx.fillText(t.invoices.paidCol, margin + 720, y + 34);
    ctx.fillText(t.invoices.balanceCol, margin + 910, y + 34);
    ctx.fillText(t.common.status, width - margin - 20, y + 34);
    y += 54;

    for (const m of MONTHS) {
      const cell = yearSummary.monthlyCells[m];
      const statusLabel =
        cell.status === 'Paid'
          ? t.common.paid
          : cell.status === 'Partial'
          ? t.common.partial
          : t.common.unpaid;

      ctx.strokeStyle = '#E2E8F0';
      ctx.strokeRect(margin, y, contentWidth, 46);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0F172A';
      ctx.font = '600 18px "DM Sans", "Noto Sans Khmer", sans-serif';
      ctx.fillText(getMonthFullLabel(m, lang), margin + 20, y + 30);
      ctx.textAlign = 'right';
      ctx.font = '500 18px "DM Sans", sans-serif';
      ctx.fillText(
        formatCurrency(cell.expected, settings.currency),
        margin + 480,
        y + 30
      );
      ctx.fillStyle = cell.paid > 0 ? '#15803D' : '#64748B';
      ctx.fillText(
        formatCurrency(cell.paid, settings.currency),
        margin + 720,
        y + 30
      );
      ctx.fillStyle = cell.remaining > 0 ? '#DC2626' : '#15803D';
      ctx.fillText(
        formatCurrency(cell.remaining, settings.currency),
        margin + 910,
        y + 30
      );
      ctx.font = '500 18px "DM Sans", "Noto Sans Khmer", sans-serif';
      ctx.fillText(statusLabel, width - margin - 20, y + 30);
      y += 46;
    }

    y += 30;
    const boxX = width - margin - 460;
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#E2E8F0';
    ctx.fillRect(boxX, y, 460, 165);
    ctx.strokeRect(boxX, y, 460, 165);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = '500 19px "DM Sans", "Noto Sans Khmer", sans-serif';
    ctx.fillText(`${t.invoices.yearlyTuition}:`, boxX + 20, y + 42);
    ctx.fillText(`${t.invoices.totalPaid}:`, boxX + 20, y + 88);
    ctx.fillText(`${t.invoices.balanceDue}:`, boxX + 20, y + 134);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      formatCurrency(yearSummary.totalExpected, settings.currency),
      width - margin - 20,
      y + 42
    );
    ctx.fillStyle = '#15803D';
    ctx.fillText(
      formatCurrency(yearSummary.totalPaid, settings.currency),
      width - margin - 20,
      y + 88
    );
    ctx.fillStyle = yearSummary.balance > 0 ? '#DC2626' : '#15803D';
    ctx.fillText(
      formatCurrency(yearSummary.balance, settings.currency),
      width - margin - 20,
      y + 134
    );
    y += 200;
  }

  const sigY = Math.max(y + 40, height - 200);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(margin + 40, sigY);
  ctx.lineTo(margin + 320, sigY);
  ctx.moveTo(width - margin - 320, sigY);
  ctx.lineTo(width - margin - 40, sigY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#475569';
  ctx.font = '500 18px "DM Sans", "Noto Sans Khmer", sans-serif';
  ctx.fillText(t.invoices.payerSig, margin + 180, sigY + 32);
  ctx.fillText(t.invoices.cashierSig, width - margin - 180, sigY + 32);

  ctx.fillStyle = '#64748B';
  ctx.font = '500 17px "Noto Sans Khmer", "DM Sans", sans-serif';
  ctx.fillText(
    `${t.invoices.thankYou} · ${centerName}`,
    width / 2,
    height - 70
  );

  const imgData = canvas.toDataURL('image/png');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  pdf.addImage(imgData, 'PNG', 0, 0, 210, 297);
  pdf.save(`student-invoice-${student.studentId}-${year}-${lang}.pdf`);
}
