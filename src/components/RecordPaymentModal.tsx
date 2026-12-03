import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  MONTHS,
  MonthShort,
  Payment,
  PaymentMethod,
  Student,
} from '../types/tuition';
import { formatCurrency } from '../utils/calculations';
import { getMonthFullLabel, getTranslations, Language } from '../utils/i18n';

interface RecordPaymentModalProps {
  lang: Language;
  isOpen: boolean;
  students: Student[];
  payments: Payment[];
  currency: string;
  initialStudentId?: string;
  initialMonth?: MonthShort;
  initialYear: number;
  onClose: () => void;
  onSubmit: (payload: {
    studentId: string;
    studentName: string;
    month: MonthShort;
    year: number;
    amountPaid: number;
    paymentDate: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }) => Promise<void>;
}

export const RecordPaymentModal: React.FC<RecordPaymentModalProps> = ({
  lang,
  isOpen,
  students,
  payments,
  currency,
  initialStudentId,
  initialMonth,
  initialYear,
  onClose,
  onSubmit,
}) => {
  const t = getTranslations(lang);
  const [studentId, setStudentId] = useState(initialStudentId || '');
  const [month, setMonth] = useState<MonthShort>(initialMonth || 'Jan');
  const [year, setYear] = useState<number>(initialYear);
  const [amountPaid, setAmountPaid] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedStudent = useMemo(
    () => students.find((s) => s.studentId === studentId) || null,
    [students, studentId]
  );

  const existingMonthPayments = useMemo(() => {
    if (!studentId) return [];
    return payments.filter(
      (p) =>
        p.studentId === studentId &&
        p.month === month &&
        Number(p.year) === Number(year)
    );
  }, [payments, studentId, month, year]);

  const alreadyPaid = useMemo(
    () =>
      existingMonthPayments.reduce(
        (sum, p) => sum + (Number(p.amountPaid) || 0),
        0
      ),
    [existingMonthPayments]
  );

  const expectedFee = selectedStudent?.monthlyFee || 0;
  const remainingBalance = Math.max(0, expectedFee - alreadyPaid);

  useEffect(() => {
    if (!isOpen) return;
    const defaultStuId =
      initialStudentId ||
      students.find((s) => s.status === 'Active')?.studentId ||
      students[0]?.studentId ||
      '';
    setStudentId(defaultStuId);
    setMonth(initialMonth || MONTHS[new Date().getMonth()]);
    setYear(initialYear);
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setPaymentMethod('Cash');
    setNotes('');
    setError(null);
  }, [isOpen, initialStudentId, initialMonth, initialYear, students]);

  useEffect(() => {
    if (!isOpen || !selectedStudent) return;
    const paidForSelected = payments
      .filter(
        (p) =>
          p.studentId === selectedStudent.studentId &&
          p.month === month &&
          Number(p.year) === Number(year)
      )
      .reduce((sum, p) => sum + (Number(p.amountPaid) || 0), 0);
    const rem = Math.max(0, selectedStudent.monthlyFee - paidForSelected);
    setAmountPaid(rem > 0 ? String(rem) : String(selectedStudent.monthlyFee));
  }, [isOpen, selectedStudent, month, year, payments]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent) {
      setError('Please select a student.');
      return;
    }
    const parsedAmount = parseFloat(amountPaid);
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Amount paid must be greater than zero.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit({
        studentId: selectedStudent.studentId,
        studentName: selectedStudent.studentName,
        month,
        year,
        amountPaid: parsedAmount,
        paymentDate,
        paymentMethod,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save payment.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {t.modals.recordPaymentTitle}
            </h2>
            <p className="text-xs text-slate-500">{t.modals.recordPaymentSub}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
            aria-label={t.common.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.modals.studentReq}
            </label>
            <select
              required
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            >
              <option value="">{t.modals.selectStudentOption}</option>
              {students.map((s) => (
                <option key={s.studentId} value={s.studentId}>
                  {s.studentName} ({s.studentId} · {s.classGroup})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.modals.monthReq}
              </label>
              <select
                value={month}
                onChange={(e) => setMonth(e.target.value as MonthShort)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              >
                {MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {getMonthFullLabel(m, lang)} ({m})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.modals.yearReq}
              </label>
              <input
                type="number"
                required
                min={2020}
                max={2040}
                value={year}
                onChange={(e) =>
                  setYear(parseInt(e.target.value, 10) || initialYear)
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>

          {selectedStudent && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="text-slate-500 block">
                    {t.students.colFee}
                  </span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {formatCurrency(expectedFee, currency)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">
                    {t.modals.alreadyPaid}
                  </span>
                  <span className="font-semibold tabular-nums text-emerald-700">
                    {formatCurrency(alreadyPaid, currency)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">
                    {t.modals.remaining}
                  </span>
                  <span className="font-semibold tabular-nums text-orange-700">
                    {formatCurrency(remainingBalance, currency)}
                  </span>
                </div>
              </div>
              {existingMonthPayments.length > 0 && (
                <div className="border-t border-slate-200 pt-2">
                  <p className="font-medium text-slate-600 mb-1">
                    {t.modals.priorPayments} {getMonthFullLabel(month, lang)} {year}:
                  </p>
                  <div className="space-y-1 max-h-20 overflow-y-auto">
                    {existingMonthPayments.map((p) => (
                      <div
                        key={p.paymentId}
                        className="flex items-center justify-between text-[11px] text-slate-600"
                      >
                        <span className="font-mono">
                          {p.paymentDate} · {p.paymentMethod}
                        </span>
                        <span className="font-medium tabular-nums text-slate-900">
                          {formatCurrency(p.amountPaid, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.modals.amountPaidReq}
              </label>
              <input
                type="number"
                required
                min={0.01}
                step="0.01"
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.modals.paymentDateReq}
              </label>
              <input
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.modals.paymentMethodReq}
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethod)
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              >
                <option value="Cash">{t.common.cash}</option>
                <option value="Bank Transfer">{t.common.bankTransfer}</option>
                <option value="ABA">{t.common.aba}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.common.notes}
            </label>
            <input
              type="text"
              placeholder={t.modals.paymentNotesPlaceholder}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !selectedStudent}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors disabled:opacity-60"
            >
              {isSubmitting ? t.modals.savingToSheets : t.common.recordPayment}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
