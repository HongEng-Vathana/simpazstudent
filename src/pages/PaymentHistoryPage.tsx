import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Receipt,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  MONTHS,
  MonthShort,
  Payment,
  PaymentMethod,
  Student,
} from '../types/tuition';
import { formatCurrency } from '../utils/calculations';
import { getMonthShortLabel, getTranslations, Language } from '../utils/i18n';

interface PaymentHistoryPageProps {
  lang: Language;
  payments: Payment[];
  students: Student[];
  selectedYear: number;
  availableYears: number[];
  currency: string;
  onRecordPayment: () => void;
  onOpenInvoice: (payment: Payment) => void;
}

const PAGE_SIZE = 15;

export const PaymentHistoryPage: React.FC<PaymentHistoryPageProps> = ({
  lang,
  payments,
  students,
  selectedYear,
  availableYears,
  currency,
  onRecordPayment,
  onOpenInvoice,
}) => {
  const t = getTranslations(lang);
  const [searchQuery, setSearchQuery] = useState('');
  const [yearFilter, setYearFilter] = useState<string>(String(selectedYear));
  const [monthFilter, setMonthFilter] = useState<'ALL' | MonthShort>('ALL');
  const [methodFilter, setMethodFilter] = useState<'ALL' | PaymentMethod>('ALL');
  const [page, setPage] = useState(1);

  const studentMap = useMemo(() => {
    const map = new Map<string, Student>();
    for (const s of students) {
      map.set(s.studentId, s);
    }
    return map;
  }, [students]);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...payments]
      .filter((p) => {
        if (yearFilter !== 'ALL' && Number(p.year) !== Number(yearFilter))
          return false;
        if (monthFilter !== 'ALL' && p.month !== monthFilter) return false;
        if (methodFilter !== 'ALL' && p.paymentMethod !== methodFilter)
          return false;
        if (q) {
          const hit =
            p.paymentId.toLowerCase().includes(q) ||
            p.studentId.toLowerCase().includes(q) ||
            p.studentName.toLowerCase().includes(q) ||
            p.notes.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dateCmp = b.paymentDate.localeCompare(a.paymentDate);
        if (dateCmp !== 0) return dateCmp;
        return (b.rowNumber || 0) - (a.rowNumber || 0);
      });
  }, [payments, yearFilter, monthFilter, methodFilter, searchQuery]);

  const totalFilteredAmount = useMemo(
    () =>
      filteredPayments.reduce(
        (sum, p) => sum + (Number(p.amountPaid) || 0),
        0
      ),
    [filteredPayments]
  );

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = filteredPayments.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t.history.title}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{t.history.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onRecordPayment}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <CreditCard className="h-4 w-4" />
          {t.common.recordPayment}
        </button>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder={t.history.searchPlaceholder}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={yearFilter}
              onChange={(e) => {
                setYearFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by year"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">{t.common.allYears}</option>
              {availableYears.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>

            <select
              value={monthFilter}
              onChange={(e) => {
                setMonthFilter(e.target.value as 'ALL' | MonthShort);
                setPage(1);
              }}
              aria-label="Filter by month"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">{t.common.allMonths}</option>
              {MONTHS.map((m) => (
                <option key={m} value={m}>
                  {getMonthShortLabel(m, lang)}
                </option>
              ))}
            </select>

            <select
              value={methodFilter}
              onChange={(e) => {
                setMethodFilter(e.target.value as 'ALL' | PaymentMethod);
                setPage(1);
              }}
              aria-label="Filter by payment method"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">{t.common.allMethods}</option>
              <option value="Cash">{t.common.cash}</option>
              <option value="Bank Transfer">{t.common.bankTransfer}</option>
              <option value="ABA">{t.common.aba}</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5 text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
            {t.history.auditNotice}
          </span>
          <span className="font-medium text-slate-700">
            {t.history.filteredTotal}{' '}
            <strong className="tabular-nums text-emerald-700">
              {formatCurrency(totalFilteredAmount, currency)}
            </strong>{' '}
            ({filteredPayments.length} {t.history.transactions})
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">
                  {t.history.colPaymentId}
                </th>
                <th className="px-4 py-3 whitespace-nowrap">
                  {t.history.colDate}
                </th>
                <th className="px-4 py-3">{t.history.colStudent}</th>
                <th className="px-4 py-3 whitespace-nowrap">
                  {t.history.colPeriod}
                </th>
                <th className="px-4 py-3 whitespace-nowrap">
                  {t.history.colMethod}
                </th>
                <th className="px-4 py-3">{t.common.notes}</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  {t.history.colAmount}
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  {t.history.colInvoice}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-sm text-slate-500"
                  >
                    {payments.length === 0
                      ? t.history.emptyNone
                      : t.history.emptyFiltered}
                  </td>
                </tr>
              ) : (
                paginatedRows.map((p) => {
                  const stu = studentMap.get(p.studentId);
                  return (
                    <tr
                      key={p.paymentId}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-medium text-slate-700 whitespace-nowrap">
                        {p.paymentId}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600 whitespace-nowrap">
                        {p.paymentDate}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {p.studentName}
                        </div>
                        <div className="text-xs text-slate-500">
                          <span className="font-mono">{p.studentId}</span>
                          {stu ? ` · ${stu.classGroup}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">
                        {getMonthShortLabel(p.month, lang)} {p.year}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {p.paymentMethod}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 max-w-xs truncate">
                        {p.notes || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-700 whitespace-nowrap">
                        {formatCurrency(p.amountPaid, currency)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50/60 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100/70 transition-colors"
                          title={t.invoices.title}
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          {t.students.invoiceBtn}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {filteredPayments.length > 0 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              {t.common.showingOf
                .replace('{start}', String((safePage - 1) * PAGE_SIZE + 1))
                .replace(
                  '{end}',
                  String(Math.min(safePage * PAGE_SIZE, filteredPayments.length))
                )
                .replace('{total}', String(filteredPayments.length))}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                {t.common.prev}
              </button>
              <span className="px-2 tabular-nums">
                {t.common.pageOf
                  .replace('{page}', String(safePage))
                  .replace('{total}', String(totalPages))}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                {t.common.next}
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
