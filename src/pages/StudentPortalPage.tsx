import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Phone,
  Printer,
  Receipt,
  Wallet,
} from 'lucide-react';
import { InvoiceSheet } from '../components/InvoiceSheet';
import type { AuthUser } from '../services/backendApi';
import {
  MONTHS,
  MonthShort,
  Payment,
  SchoolSettings,
  Student,
} from '../types/tuition';
import {
  computeStudentYearSummary,
  formatCurrency,
} from '../utils/calculations';
import {
  getDisplayCenterName,
  getMonthFullLabel,
  getMonthShortLabel,
  getTranslations,
  Language,
} from '../utils/i18n';
import { downloadStudentInvoicePDF } from '../utils/invoicePdf';

interface StudentPortalPageProps {
  lang: Language;
  authUser: AuthUser;
  student: Student | null;
  payments: Payment[];
  settings: SchoolSettings;
  selectedYear: number;
}

export const StudentPortalPage: React.FC<StudentPortalPageProps> = ({
  lang,
  authUser,
  student,
  payments,
  settings,
  selectedYear,
}) => {
  const t = getTranslations(lang);
  const centerName = getDisplayCenterName(settings.schoolName, lang);
  const [subTab, setSubTab] = useState<'overview' | 'invoices'>('overview');
  const [invoiceMode, setInvoiceMode] = useState<'month' | 'year'>('year');
  const [selectedMonth, setSelectedMonth] = useState<MonthShort>(
    MONTHS[new Date().getMonth()]
  );
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const summary = useMemo(() => {
    if (!student) return null;
    return computeStudentYearSummary(student, payments, selectedYear);
  }, [student, payments, selectedYear]);

  const yearPayments = useMemo(
    () =>
      payments
        .filter((p) => Number(p.year) === Number(selectedYear))
        .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate)),
    [payments, selectedYear]
  );

  if (!student || !summary) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        {t.studentPortal.noProfileLinked}
      </div>
    );
  }

  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    try {
      await downloadStudentInvoicePDF({
        lang,
        student,
        payments,
        settings,
        year: selectedYear,
        mode: invoiceMode,
        month: selectedMonth,
      });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-blue-600">
              {t.welcomeShort} · {centerName}
            </p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
              {student.studentName}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span className="font-mono rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-800">
                {t.studentPortal.studentIdLabel}: {student.studentId}
              </span>
              <span>
                {t.studentPortal.classLabel}:{' '}
                <strong className="text-slate-900">{student.classGroup}</strong>
              </span>
              {authUser.phoneVerified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700">
                  <Phone className="h-3 w-3" />
                  {authUser.phone || student.phone} ·{' '}
                  {t.studentPortal.verifiedPhone}
                </span>
              )}
            </div>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setSubTab('overview')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                subTab === 'overview'
                  ? 'bg-white text-blue-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Wallet className="h-3.5 w-3.5" />
              {t.studentPortal.tabOverview}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('invoices')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                subTab === 'invoices'
                  ? 'bg-white text-blue-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Receipt className="h-3.5 w-3.5" />
              {t.studentPortal.tabInvoices}
            </button>
          </div>
        </div>
      </div>

      {subTab === 'overview' ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <span className="text-xs font-medium text-slate-500">
                {t.invoices.yearlyTuition} ({selectedYear})
              </span>
              <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                {formatCurrency(summary.totalExpected, settings.currency)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {formatCurrency(student.monthlyFee, settings.currency)} /{' '}
                {t.invoices.monthCol}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <span className="text-xs font-medium text-slate-500">
                {t.invoices.totalPaid}
              </span>
              <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">
                {formatCurrency(summary.totalPaid, settings.currency)}
              </p>
              <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                {summary.paidMonthsCount}/12 {t.common.paid}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <span className="text-xs font-medium text-slate-500">
                {t.invoices.balanceDue}
              </span>
              <p
                className={`mt-2 text-2xl font-bold tabular-nums ${
                  summary.balance > 0 ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {formatCurrency(summary.balance, settings.currency)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary.unpaidMonthsCount + summary.partialMonthsCount}{' '}
                {t.dashboard.monthsPending}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900 mb-4">
              {t.studentPortal.myCalendarTitle} ({selectedYear})
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {MONTHS.map((m) => {
                const cell = summary.monthlyCells[m];
                const badgeStyle =
                  cell.status === 'Paid'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : cell.status === 'Partial'
                    ? 'bg-orange-50 text-orange-700 border-orange-200'
                    : 'bg-red-50 text-red-700 border-red-200';
                const statusLabel =
                  cell.status === 'Paid'
                    ? t.common.paid
                    : cell.status === 'Partial'
                    ? t.common.partial
                    : t.common.unpaid;
                return (
                  <div
                    key={m}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-slate-800">
                        {getMonthShortLabel(m, lang)}
                      </span>
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${badgeStyle}`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                    <p className="text-sm font-bold tabular-nums text-slate-900">
                      {formatCurrency(cell.paid, settings.currency)}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {t.monthly.bal}:{' '}
                      {formatCurrency(cell.remaining, settings.currency)}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {t.studentPortal.myHistoryTitle} ({selectedYear})
              </h2>
            </div>
            {yearPayments.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {t.history.emptyNone}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">{t.history.colPaymentId}</th>
                      <th className="px-5 py-3">{t.history.colPeriod}</th>
                      <th className="px-5 py-3">{t.history.colMethod}</th>
                      <th className="px-5 py-3">{t.history.colDate}</th>
                      <th className="px-5 py-3 text-right">
                        {t.history.colAmount}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {yearPayments.map((p) => (
                      <tr key={p.paymentId}>
                        <td className="px-5 py-3 font-mono text-xs text-slate-700">
                          {p.paymentId}
                        </td>
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {getMonthShortLabel(p.month, lang)} {p.year}
                        </td>
                        <td className="px-5 py-3 text-slate-700">
                          {p.paymentMethod}
                        </td>
                        <td className="px-5 py-3 tabular-nums text-slate-600">
                          {p.paymentDate}
                        </td>
                        <td className="px-5 py-3 text-right font-semibold tabular-nums text-emerald-700">
                          {formatCurrency(p.amountPaid, settings.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setInvoiceMode('year')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  invoiceMode === 'year'
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t.invoices.formatYear}
              </button>
              <button
                type="button"
                onClick={() => setInvoiceMode('month')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  invoiceMode === 'month'
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t.invoices.formatMonth}
              </button>
              {invoiceMode === 'month' && (
                <select
                  value={selectedMonth}
                  onChange={(e) =>
                    setSelectedMonth(e.target.value as MonthShort)
                  }
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
                >
                  {MONTHS.map((m) => (
                    <option key={m} value={m}>
                      {getMonthFullLabel(m, lang)}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                {t.common.print}
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isDownloadingPdf}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                {isDownloadingPdf
                  ? t.common.generatingPdf
                  : t.common.downloadPdf}
              </button>
            </div>
          </div>

          <InvoiceSheet
            lang={lang}
            student={student}
            payments={payments}
            settings={settings}
            year={selectedYear}
            mode={invoiceMode}
            month={selectedMonth}
          />
        </div>
      )}
    </div>
  );
};
