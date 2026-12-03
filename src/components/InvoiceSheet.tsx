import React from 'react';
import {
  MONTHS,
  MonthShort,
  Payment,
  SchoolSettings,
  Student,
} from '../types/tuition';
import { computeStudentYearSummary, formatCurrency } from '../utils/calculations';
import {
  getDisplayCenterName,
  getMonthFullLabel,
  getMonthShortLabel,
  getTranslations,
  Language,
} from '../utils/i18n';
import { APP_LOGO_PATH } from '../utils/invoicePdf';

interface InvoiceSheetProps {
  lang: Language;
  student: Student;
  payments: Payment[];
  settings: SchoolSettings;
  year: number;
  mode: 'month' | 'year';
  month?: MonthShort;
  focusedPayment?: Payment | null;
}

export const InvoiceSheet: React.FC<InvoiceSheetProps> = ({
  lang,
  student,
  payments,
  settings,
  year,
  mode,
  month = MONTHS[new Date().getMonth()],
  focusedPayment = null,
}) => {
  const t = getTranslations(lang);
  const yearSummary = computeStudentYearSummary(student, payments, year);
  const monthCell = yearSummary.monthlyCells[month];
  const fullMonthName = getMonthFullLabel(month, lang);
  const invoiceNo = focusedPayment
    ? focusedPayment.paymentId
    : `INV-${student.studentId}-${year}${mode === 'month' ? `-${month}` : ''}`;

  const txRows = focusedPayment ? [focusedPayment] : monthCell.transactions;

  const translateStatus = (s: string) => {
    if (s === 'Paid') return t.common.paid;
    if (s === 'Partial') return t.common.partial;
    if (s === 'Unpaid') return t.common.unpaid;
    if (s === 'Active') return t.common.active;
    if (s === 'Inactive') return t.common.inactive;
    return s;
  };

  return (
    <div
      id="printable-student-invoice"
      className="mx-auto w-full max-w-3xl rounded-xl border border-slate-200 bg-white p-6 sm:p-10 text-slate-900 shadow-xs"
    >
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4 shrink-0">
          <img
            src={APP_LOGO_PATH}
            alt="Simpaz logo"
            className="h-11 w-auto object-contain"
          />
        </div>
        <div className="sm:text-right">
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            {getDisplayCenterName(settings.schoolName, lang)}
          </h2>
          <p className="text-xs text-slate-500">
            {t.invoices.academicYear} {year} · {t.setup.currency}:{' '}
            {settings.currency}
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-blue-600">
            {t.invoices.sheetTitle}
          </h1>
          <p className="mt-0.5 text-sm font-medium text-slate-700">
            {mode === 'month'
              ? `${t.invoices.sheetSubMonth} — ${fullMonthName} ${year}`
              : `${t.invoices.sheetSubYear} — ${year}`}
          </p>
        </div>
        <div className="text-xs text-slate-600 sm:text-right space-y-0.5">
          <p>
            {t.invoices.invoiceNo}:{' '}
            <span className="font-mono font-semibold text-slate-900">
              {invoiceNo}
            </span>
          </p>
          <p className="tabular-nums">
            {t.invoices.issueDate}:{' '}
            {focusedPayment?.paymentDate ||
              new Date().toISOString().slice(0, 10)}
          </p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-3 text-sm">
        <div>
          <span className="text-xs text-slate-500 block">
            {t.invoices.studentName}
          </span>
          <span className="mt-0.5 font-semibold text-slate-900 block">
            {student.studentName}
          </span>
        </div>
        <div>
          <span className="text-xs text-slate-500 block">
            {t.invoices.studentId}
          </span>
          <span className="mt-0.5 font-mono font-semibold text-slate-900 block">
            {student.studentId}
          </span>
        </div>
        <div>
          <span className="text-xs text-slate-500 block">
            {t.invoices.classGroup}
          </span>
          <span className="mt-0.5 font-semibold text-slate-900 block">
            {student.classGroup}
          </span>
        </div>
        <div>
          <span className="text-xs text-slate-500 block">
            {t.invoices.phone}
          </span>
          <span className="mt-0.5 tabular-nums text-slate-800 block">
            {student.phone || '—'}
          </span>
        </div>
        <div>
          <span className="text-xs text-slate-500 block">
            {t.invoices.monthlyFee}
          </span>
          <span className="mt-0.5 font-semibold tabular-nums text-slate-900 block">
            {formatCurrency(student.monthlyFee, settings.currency)}
          </span>
        </div>
        <div>
          <span className="text-xs text-slate-500 block">
            {t.common.status}
          </span>
          <span className="mt-0.5 font-medium text-slate-800 block">
            {translateStatus(
              mode === 'month' ? monthCell.status : student.status
            )}
          </span>
        </div>
      </div>

      <div className="mt-6 overflow-hidden rounded-xl border border-slate-200">
        {mode === 'month' ? (
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-200 bg-blue-50/70 text-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">
                  {t.invoices.paymentId}
                </th>
                <th className="px-4 py-3 font-semibold">{t.invoices.period}</th>
                <th className="px-4 py-3 font-semibold">{t.invoices.method}</th>
                <th className="px-4 py-3 font-semibold">{t.invoices.date}</th>
                <th className="px-4 py-3 text-right font-semibold">
                  {t.invoices.amount}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {txRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    {t.invoices.noPaymentForMonth}{' '}
                    {formatCurrency(monthCell.expected, settings.currency)}
                  </td>
                </tr>
              ) : (
                txRows.map((tx) => (
                  <tr key={tx.paymentId}>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {tx.paymentId}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {getMonthShortLabel(tx.month, lang)} {tx.year}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {tx.paymentMethod}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-600">
                      {tx.paymentDate}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                      {formatCurrency(tx.amountPaid, settings.currency)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-blue-50/70 text-slate-800">
              <tr>
                <th className="px-4 py-2.5 font-semibold">
                  {t.invoices.monthCol}
                </th>
                <th className="px-4 py-2.5 text-right font-semibold">
                  {t.invoices.expectedCol}
                </th>
                <th className="px-4 py-2.5 text-right font-semibold">
                  {t.invoices.paidCol}
                </th>
                <th className="px-4 py-2.5 text-right font-semibold">
                  {t.invoices.balanceCol}
                </th>
                <th className="px-4 py-2.5 text-right font-semibold">
                  {t.common.status}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {MONTHS.map((m) => {
                const cell = yearSummary.monthlyCells[m];
                return (
                  <tr key={m}>
                    <td className="px-4 py-2 font-medium text-slate-900">
                      {getMonthFullLabel(m, lang)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-slate-600">
                      {formatCurrency(cell.expected, settings.currency)}
                    </td>
                    <td className="px-4 py-2 text-right font-medium tabular-nums text-emerald-700">
                      {formatCurrency(cell.paid, settings.currency)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-red-600">
                      {formatCurrency(cell.remaining, settings.currency)}
                    </td>
                    <td className="px-4 py-2 text-right font-medium">
                      {translateStatus(cell.status)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className="mt-6 flex justify-end">
        <div className="w-full max-w-xs space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-600">
              {mode === 'month'
                ? t.invoices.monthlyFee
                : t.invoices.yearlyTuition}
            </span>
            <span className="font-semibold tabular-nums text-slate-900">
              {formatCurrency(
                mode === 'month'
                  ? monthCell.expected
                  : yearSummary.totalExpected,
                settings.currency
              )}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">{t.invoices.totalPaid}</span>
            <span className="font-bold tabular-nums text-emerald-700">
              {formatCurrency(
                mode === 'month' ? monthCell.paid : yearSummary.totalPaid,
                settings.currency
              )}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 pt-2">
            <span className="font-medium text-slate-800">
              {t.invoices.balanceDue}
            </span>
            <span
              className={`font-bold tabular-nums ${
                (mode === 'month'
                  ? monthCell.remaining
                  : yearSummary.balance) > 0
                  ? 'text-red-600'
                  : 'text-emerald-700'
              }`}
            >
              {formatCurrency(
                mode === 'month' ? monthCell.remaining : yearSummary.balance,
                settings.currency
              )}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-12 grid grid-cols-2 gap-8 pt-6 text-center text-xs text-slate-600">
        <div>
          <div className="mx-auto mb-2 h-10 w-44 border-b border-slate-300" />
          <p className="font-medium">{t.invoices.payerSig}</p>
        </div>
        <div>
          <div className="mx-auto mb-2 h-10 w-44 border-b border-slate-300" />
          <p className="font-medium">{t.invoices.cashierSig}</p>
        </div>
      </div>

      <p className="mt-8 text-center text-xs text-slate-400">
        {t.invoices.thankYou} · {getDisplayCenterName(settings.schoolName, lang)}
      </p>
    </div>
  );
};
