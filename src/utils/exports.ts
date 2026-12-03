import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  FULL_MONTH_NAMES,
  MONTHS,
  MonthShort,
  SchoolSettings,
  Student,
} from '../types/tuition';
import { computeStudentYearSummary, formatCurrency } from './calculations';

export interface MonthlyReportRow {
  studentId: string;
  studentName: string;
  classGroup: string;
  monthlyFee: number;
  paidAmount: number;
  unpaidAmount: number;
  status: string;
}

export function exportMonthlyReportToPDF(
  rows: MonthlyReportRow[],
  month: MonthShort,
  year: number,
  settings: SchoolSettings
) {
  const monthIdx = MONTHS.indexOf(month);
  const fullMonth = FULL_MONTH_NAMES[monthIdx] || month;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(settings.schoolName, 14, 18);

  doc.setFontSize(11);
  doc.setTextColor(71, 85, 105);
  doc.text(`Monthly Tuition Report — ${fullMonth} ${year}`, 14, 25);

  const totalExpected = rows.reduce((s, r) => s + r.monthlyFee, 0);
  const totalPaid = rows.reduce((s, r) => s + r.paidAmount, 0);
  const totalUnpaid = rows.reduce((s, r) => s + r.unpaidAmount, 0);

  doc.setFontSize(9);
  doc.text(
    `Students: ${rows.length}   |   Expected: ${formatCurrency(totalExpected, settings.currency)}   |   Collected: ${formatCurrency(totalPaid, settings.currency)}   |   Outstanding: ${formatCurrency(totalUnpaid, settings.currency)}`,
    14,
    32
  );

  autoTable(doc, {
    startY: 37,
    head: [
      [
        'Student ID',
        'Student Name',
        'Class',
        'Monthly Fee',
        'Paid Amount',
        'Unpaid Amount',
        'Status',
      ],
    ],
    body: rows.map((r) => [
      r.studentId,
      r.studentName,
      r.classGroup,
      formatCurrency(r.monthlyFee, settings.currency),
      formatCurrency(r.paidAmount, settings.currency),
      formatCurrency(r.unpaidAmount, settings.currency),
      r.status,
    ]),
    foot: [
      [
        '',
        'TOTAL',
        '',
        formatCurrency(totalExpected, settings.currency),
        formatCurrency(totalPaid, settings.currency),
        formatCurrency(totalUnpaid, settings.currency),
        '',
      ],
    ],
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
  });

  doc.save(`monthly-tuition-report-${month}-${year}.pdf`);
}

export function exportMonthlyReportToSpreadsheet(
  rows: MonthlyReportRow[],
  month: MonthShort,
  year: number,
  settings: SchoolSettings,
  format: 'xlsx' | 'csv'
) {
  const sheetRows = rows.map((r) => ({
    'Student ID': r.studentId,
    'Student Name': r.studentName,
    Class: r.classGroup,
    Month: month,
    Year: year,
    [`Monthly Fee (${settings.currency})`]: r.monthlyFee,
    [`Paid Amount (${settings.currency})`]: r.paidAmount,
    [`Unpaid Amount (${settings.currency})`]: r.unpaidAmount,
    Status: r.status,
  }));

  const worksheet = XLSX.utils.json_to_sheet(sheetRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, `${month} ${year}`);

  if (format === 'csv') {
    XLSX.writeFile(workbook, `monthly-tuition-report-${month}-${year}.csv`, {
      bookType: 'csv',
    });
  } else {
    XLSX.writeFile(workbook, `monthly-tuition-report-${month}-${year}.xlsx`, {
      bookType: 'xlsx',
    });
  }
}

export function exportYearlyReportToPDF(
  students: Student[],
  payments: Parameters<typeof computeStudentYearSummary>[1],
  year: number,
  settings: SchoolSettings
) {
  const summaries = students.map((s) =>
    computeStudentYearSummary(s, payments, year)
  );
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(settings.schoolName, 14, 16);

  doc.setFontSize(11);
  doc.setTextColor(71, 85, 105);
  doc.text(`Yearly Tuition Report — Academic Year ${year}`, 14, 22);

  const totalExpected = summaries.reduce((s, x) => s + x.totalExpected, 0);
  const totalPaid = summaries.reduce((s, x) => s + x.totalPaid, 0);
  const totalBalance = summaries.reduce((s, x) => s + x.balance, 0);

  doc.setFontSize(9);
  doc.text(
    `Students: ${summaries.length}   |   Expected: ${formatCurrency(totalExpected, settings.currency)}   |   Collected: ${formatCurrency(totalPaid, settings.currency)}   |   Outstanding: ${formatCurrency(totalBalance, settings.currency)}`,
    14,
    28
  );

  autoTable(doc, {
    startY: 32,
    head: [
      [
        'ID',
        'Student Name',
        ...MONTHS,
        'Expected',
        'Paid',
        'Balance',
      ],
    ],
    body: summaries.map((s) => [
      s.student.studentId,
      s.student.studentName,
      ...MONTHS.map((m) => s.monthlyCells[m].paid.toFixed(0)),
      formatCurrency(s.totalExpected, settings.currency),
      formatCurrency(s.totalPaid, settings.currency),
      formatCurrency(s.balance, settings.currency),
    ]),
    foot: [
      [
        '',
        'TOTAL',
        ...MONTHS.map((m) =>
          summaries
            .reduce((sum, s) => sum + s.monthlyCells[m].paid, 0)
            .toFixed(0)
        ),
        formatCurrency(totalExpected, settings.currency),
        formatCurrency(totalPaid, settings.currency),
        formatCurrency(totalBalance, settings.currency),
      ],
    ],
    styles: { fontSize: 7, cellPadding: 1.8 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
  });

  doc.save(`yearly-tuition-report-${year}.pdf`);
}

export function exportYearlyReportToSpreadsheet(
  students: Student[],
  payments: Parameters<typeof computeStudentYearSummary>[1],
  year: number,
  settings: SchoolSettings,
  format: 'xlsx' | 'csv'
) {
  const summaries = students.map((s) =>
    computeStudentYearSummary(s, payments, year)
  );

  const sheetRows = summaries.map((s) => {
    const row: Record<string, string | number> = {
      'Student ID': s.student.studentId,
      'Student Name': s.student.studentName,
      Class: s.student.classGroup,
      Status: s.student.status,
      Year: year,
    };
    for (const m of MONTHS) {
      row[m] = s.monthlyCells[m].paid;
    }
    row[`Yearly Expected (${settings.currency})`] = s.totalExpected;
    row[`Total Paid (${settings.currency})`] = s.totalPaid;
    row[`Outstanding Balance (${settings.currency})`] = s.balance;
    return row;
  });

  const worksheet = XLSX.utils.json_to_sheet(sheetRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, `Yearly ${year}`);

  if (format === 'csv') {
    XLSX.writeFile(workbook, `yearly-tuition-report-${year}.csv`, {
      bookType: 'csv',
    });
  } else {
    XLSX.writeFile(workbook, `yearly-tuition-report-${year}.xlsx`, {
      bookType: 'xlsx',
    });
  }
}
