import React, { useMemo } from 'react';
import { CreditCard, Receipt, X } from 'lucide-react';
import { MONTHS, MonthShort, Payment, Student } from '../types/tuition';
import { computeStudentYearSummary, formatCurrency } from '../utils/calculations';
import { getMonthShortLabel, getTranslations, Language } from '../utils/i18n';

interface StudentHistoryDrawerProps {
  lang: Language;
  student: Student | null;
  payments: Payment[];
  selectedYear: number;
  currency: string;
  onClose: () => void;
  onRecordPayment: (studentId: string, month?: MonthShort) => void;
  onOpenInvoice: (student: Student, focusedPayment?: Payment) => void;
}

export const StudentHistoryDrawer: React.FC<StudentHistoryDrawerProps> = ({
  lang,
  student,
  payments,
  selectedYear,
  currency,
  onClose,
  onRecordPayment,
  onOpenInvoice,
}) => {
  const t = getTranslations(lang);

  const summary = useMemo(() => {
    if (!student) return null;
    return computeStudentYearSummary(student, payments, selectedYear);
  }, [student, payments, selectedYear]);

  const studentAllPayments = useMemo(() => {
    if (!student) return [];
    return payments
      .filter((p) => p.studentId === student.studentId)
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  }, [student, payments]);

  if (!student || !summary) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl border-l border-slate-200">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-medium text-slate-700">
                {student.studentId}
              </span>
              <span aria-hidden="true">·</span>
              <span>{student.classGroup}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  student.status === 'Active'
                    ? 'font-medium text-emerald-700'
                    : 'font-medium text-red-600'
                }
              >
                {student.status === 'Active'
                  ? t.common.active
                  : t.common.inactive}
              </span>
            </div>
            <h2 className="mt-1 text-xl font-bold text-slate-900">
              {student.studentName}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {t.modals.drawerMonthlyTuition}:{' '}
              {formatCurrency(student.monthlyFee, currency)}
              {student.phone ? ` · ${t.students.colPhone}: ${student.phone}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenInvoice(student)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100/70 transition-colors whitespace-nowrap shrink-0"
            >
              <Receipt className="h-3.5 w-3.5" />
              {t.students.invoiceBtn}
            </button>
            <button
              type="button"
              onClick={() => onRecordPayment(student.studentId)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <CreditCard className="h-3.5 w-3.5" />
              {t.common.recordPayment}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
              aria-label={t.common.close}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs text-slate-500">
                {t.reports.expected} ({selectedYear})
              </p>
              <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">
                {formatCurrency(summary.totalExpected, currency)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-emerald-50/50 p-4">
              <p className="text-xs text-emerald-700">
                {t.modals.drawerTotalCollected}
              </p>
              <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">
                {formatCurrency(summary.totalPaid, currency)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-red-50/40 p-4">
              <p className="text-xs text-red-700">
                {t.modals.drawerOutstanding}
              </p>
              <p className="mt-1 text-lg font-bold tabular-nums text-red-700">
                {formatCurrency(summary.balance, currency)}
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              {selectedYear} {t.modals.drawerMonthlyStatus}
            </h3>
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
              {MONTHS.map((m) => {
                const cell = summary.monthlyCells[m];
                const toneClass =
                  cell.status === 'Paid'
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-50'
                    : cell.status === 'Partial'
                    ? 'border-orange-200 bg-orange-50/70 text-orange-800 hover:bg-orange-50'
                    : 'border-red-200 bg-red-50/50 text-red-700 hover:bg-red-50';
                const statusLabel =
                  cell.status === 'Paid'
                    ? t.common.paid
                    : cell.status === 'Partial'
                    ? t.common.partial
                    : t.common.unpaid;

                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onRecordPayment(student.studentId, m)}
                    className={`rounded-lg border p-3 text-left transition-colors ${toneClass}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold">
                        {getMonthShortLabel(m, lang)}
                      </span>
                      <span className="text-[11px] font-medium truncate">
                        {statusLabel}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold tabular-nums">
                      {formatCurrency(cell.paid, currency)}
                    </p>
                    {cell.remaining > 0 && (
                      <p className="text-[11px] opacity-80 tabular-nums">
                        {t.monthly.due}: {formatCurrency(cell.remaining, currency)}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              {t.modals.drawerAllTransactions} ({studentAllPayments.length})
            </h3>
            {studentAllPayments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
                {t.modals.drawerNoTransactions}
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">
                        {t.history.colPaymentId}
                      </th>
                      <th className="px-3.5 py-2.5 font-semibold">
                        {t.history.colPeriod}
                      </th>
                      <th className="px-3.5 py-2.5 font-semibold">
                        {t.history.colDate}
                      </th>
                      <th className="px-3.5 py-2.5 font-semibold">
                        {t.history.colMethod}
                      </th>
                      <th className="px-3.5 py-2.5 font-semibold text-right">
                        {t.invoices.amount}
                      </th>
                      <th className="px-3.5 py-2.5 font-semibold text-right">
                        {t.history.colInvoice}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {studentAllPayments.map((p) => (
                      <tr key={p.paymentId} className="hover:bg-slate-50/70">
                        <td className="px-3.5 py-2.5 font-mono text-slate-600">
                          {p.paymentId}
                        </td>
                        <td className="px-3.5 py-2.5 font-medium text-slate-900">
                          {getMonthShortLabel(p.month, lang)} {p.year}
                        </td>
                        <td className="px-3.5 py-2.5 tabular-nums text-slate-600">
                          {p.paymentDate}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-700">
                          {p.paymentMethod}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums text-emerald-700">
                          {formatCurrency(p.amountPaid, currency)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => onOpenInvoice(student, p)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-700"
                          >
                            <Receipt className="h-3 w-3" />
                            {t.students.invoiceBtn}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
