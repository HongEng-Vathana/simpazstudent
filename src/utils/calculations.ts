import {
  MONTHS,
  MonthCellSummary,
  MonthPaymentStatus,
  MonthShort,
  MonthlySummaryRow,
  Payment,
  Student,
  StudentYearSummary,
} from '../types/tuition';

export function formatCurrency(amount: number, currencyCode = 'USD'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: currencyCode === 'KHR' ? 0 : 2,
      maximumFractionDigits: currencyCode === 'KHR' ? 0 : 2,
    }).format(safeAmount);
  } catch {
    return `${currencyCode} ${safeAmount.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
}

export function normalizeMonth(raw: string): MonthShort {
  const trimmed = (raw || '').trim();
  const matched = MONTHS.find(
    (m) => m.toLowerCase() === trimmed.slice(0, 3).toLowerCase()
  );
  if (matched) return matched;
  const num = parseInt(trimmed, 10);
  if (!Number.isNaN(num) && num >= 1 && num <= 12) {
    return MONTHS[num - 1];
  }
  return 'Jan';
}

export function generateNextStudentId(students: Student[]): string {
  const existingIds = new Set(students.map((s) => s.studentId.trim().toUpperCase()));
  let maxNum = 0;
  for (const s of students) {
    const match = s.studentId.match(/(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  }
  let candidateNum = maxNum + 1;
  let candidate = `STU-${String(candidateNum).padStart(4, '0')}`;
  while (existingIds.has(candidate.toUpperCase())) {
    candidateNum += 1;
    candidate = `STU-${String(candidateNum).padStart(4, '0')}`;
  }
  return candidate;
}

export function generateNextPaymentId(payments: Payment[]): string {
  const existingIds = new Set(payments.map((p) => p.paymentId.trim().toUpperCase()));
  const today = new Date();
  const datePart = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(
    2,
    '0'
  )}${String(today.getDate()).padStart(2, '0')}`;

  let seq = payments.length + 1;
  let candidate = `PAY-${datePart}-${String(seq).padStart(4, '0')}`;
  while (existingIds.has(candidate.toUpperCase())) {
    seq += 1;
    candidate = `PAY-${datePart}-${String(seq).padStart(4, '0')}`;
  }
  return candidate;
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }
  return trimmed;
}

export function getMonthPaymentStatus(paid: number, expected: number): MonthPaymentStatus {
  if (expected <= 0) {
    return paid > 0 ? 'Paid' : 'Unpaid';
  }
  if (paid >= expected) return 'Paid';
  if (paid > 0) return 'Partial';
  return 'Unpaid';
}

export function computeStudentYearSummary(
  student: Student,
  payments: Payment[],
  year: number
): StudentYearSummary {
  const studentPayments = payments.filter(
    (p) => p.studentId === student.studentId && Number(p.year) === Number(year)
  );

  const monthlyCells = {} as Record<MonthShort, MonthCellSummary>;
  let totalPaid = 0;
  let paidMonthsCount = 0;
  let partialMonthsCount = 0;
  let unpaidMonthsCount = 0;

  const expectedPerMonth = Math.max(0, Number(student.monthlyFee) || 0);

  MONTHS.forEach((month, monthIndex) => {
    const transactions = studentPayments.filter((p) => p.month === month);
    const paid = transactions.reduce(
      (sum, t) => sum + (Number(t.amountPaid) || 0),
      0
    );
    const remaining = Math.max(0, expectedPerMonth - paid);
    const status = getMonthPaymentStatus(paid, expectedPerMonth);

    if (status === 'Paid') paidMonthsCount += 1;
    else if (status === 'Partial') partialMonthsCount += 1;
    else unpaidMonthsCount += 1;

    totalPaid += paid;

    monthlyCells[month] = {
      month,
      monthIndex,
      paid,
      expected: expectedPerMonth,
      remaining,
      status,
      transactions,
    };
  });

  const totalExpected = expectedPerMonth * 12;
  const balance = Math.max(0, totalExpected - totalPaid);

  return {
    student,
    year,
    monthlyCells,
    totalPaid,
    totalExpected,
    balance,
    paidMonthsCount,
    partialMonthsCount,
    unpaidMonthsCount,
  };
}

export function buildAllMonthlySummaryRows(
  students: Student[],
  payments: Payment[],
  activeYear: number
): MonthlySummaryRow[] {
  const yearsSet = new Set<number>([activeYear]);
  for (const p of payments) {
    if (p.year && Number.isFinite(p.year)) {
      yearsSet.add(Number(p.year));
    }
  }
  const years = Array.from(yearsSet).sort((a, b) => a - b);

  const rows: MonthlySummaryRow[] = [];
  for (const year of years) {
    for (const student of students) {
      const summary = computeStudentYearSummary(student, payments, year);
      const monthsRecord = {} as Record<MonthShort, number>;
      for (const m of MONTHS) {
        monthsRecord[m] = summary.monthlyCells[m].paid;
      }
      rows.push({
        studentId: student.studentId,
        studentName: student.studentName,
        year,
        months: monthsRecord,
        totalPaid: summary.totalPaid,
        totalExpected: summary.totalExpected,
        balance: summary.balance,
      });
    }
  }
  return rows;
}

export function getAvailableYears(
  payments: Payment[],
  settingsYear: number
): number[] {
  const currentYear = new Date().getFullYear();
  const years = new Set<number>([
    currentYear - 1,
    currentYear,
    currentYear + 1,
    settingsYear,
  ]);
  for (const p of payments) {
    if (p.year > 2000 && p.year < 2100) {
      years.add(p.year);
    }
  }
  return Array.from(years).sort((a, b) => b - a);
}
