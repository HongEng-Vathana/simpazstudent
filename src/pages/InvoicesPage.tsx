import React, { useEffect, useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  MONTHS,
  MonthShort,
  Payment,
  SchoolSettings,
  Student,
} from '../types/tuition';
import { InvoiceSheet } from '../components/InvoiceSheet';
import { downloadStudentInvoicePDF } from '../utils/invoicePdf';
import { getMonthFullLabel, getTranslations, Language } from '../utils/i18n';

interface InvoicesPageProps {
  lang: Language;
  students: Student[];
  payments: Payment[];
  settings: SchoolSettings;
  selectedYear: number;
  availableYears: number[];
}

export const InvoicesPage: React.FC<InvoicesPageProps> = ({
  lang,
  students,
  payments,
  settings,
  selectedYear,
  availableYears,
}) => {
  const t = getTranslations(lang);
  const [studentId, setStudentId] = useState<string>(
    students[0]?.studentId || ''
  );
  const [mode, setMode] = useState<'month' | 'year'>('month');
  const [month, setMonth] = useState<MonthShort>(MONTHS[new Date().getMonth()]);
  const [year, setYear] = useState<number>(selectedYear);
  const [selectedPaymentId, setSelectedPaymentId] = useState<string>('ALL');
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    if (!studentId && students.length > 0) {
      setStudentId(students[0].studentId);
    }
  }, [students, studentId]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.studentId === studentId) || null,
    [students, studentId]
  );

  const monthPayments = useMemo(() => {
    if (!selectedStudent) return [];
    return payments.filter(
      (p) =>
        p.studentId === selectedStudent.studentId &&
        p.month === month &&
        Number(p.year) === Number(year)
    );
  }, [payments, selectedStudent, month, year]);

  const focusedPayment = useMemo(() => {
    if (selectedPaymentId === 'ALL') return null;
    return monthPayments.find((p) => p.paymentId === selectedPaymentId) || null;
  }, [monthPayments, selectedPaymentId]);

  const handleDownloadPdf = async () => {
    if (!selectedStudent) return;
    setIsDownloading(true);
    try {
      await downloadStudentInvoicePDF({
        lang,
        student: selectedStudent,
        payments,
        settings,
        year,
        mode,
        month,
        focusedPayment,
      });
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t.invoices.title}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{t.invoices.subtitle}</p>
        </div>

        {selectedStudent && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4" />
              {t.invoices.printInvoice}
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {isDownloading ? t.common.generatingPdf : t.common.downloadPdf}
            </button>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            {t.invoices.selectStudent}
          </label>
          <select
            value={studentId}
            onChange={(e) => {
              setStudentId(e.target.value);
              setSelectedPaymentId('ALL');
            }}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {students.length === 0 ? (
              <option value="">{t.invoices.noStudents}</option>
            ) : (
              students.map((s) => (
                <option key={s.studentId} value={s.studentId}>
                  {s.studentName} ({s.studentId})
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            {t.invoices.formatLabel}
          </label>
          <select
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as 'month' | 'year');
              setSelectedPaymentId('ALL');
            }}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            <option value="month">{t.invoices.formatMonth}</option>
            <option value="year">{t.invoices.formatYear}</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            {t.invoices.academicYear}
          </label>
          <select
            value={year}
            onChange={(e) => {
              setYear(parseInt(e.target.value, 10));
              setSelectedPaymentId('ALL');
            }}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        {mode === 'month' && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.invoices.monthReceipt}
            </label>
            <div className="flex gap-2">
              <select
                value={month}
                onChange={(e) => {
                  setMonth(e.target.value as MonthShort);
                  setSelectedPaymentId('ALL');
                }}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {getMonthFullLabel(m, lang)}
                  </option>
                ))}
              </select>
              {monthPayments.length > 1 && (
                <select
                  value={selectedPaymentId}
                  onChange={(e) => setSelectedPaymentId(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-900"
                >
                  <option value="ALL">
                    {t.invoices.allReceipts} ({monthPayments.length})
                  </option>
                  {monthPayments.map((p) => (
                    <option key={p.paymentId} value={p.paymentId}>
                      {p.paymentId}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        )}
      </div>

      {selectedStudent ? (
        <InvoiceSheet
          lang={lang}
          student={selectedStudent}
          payments={payments}
          settings={settings}
          year={year}
          mode={mode}
          month={month}
          focusedPayment={focusedPayment}
        />
      ) : (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white py-12 text-center text-sm text-slate-500">
          {t.invoices.emptyPrompt}
        </div>
      )}
    </div>
  );
};
