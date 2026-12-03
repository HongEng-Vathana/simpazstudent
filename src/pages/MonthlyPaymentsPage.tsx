import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Search,
} from 'lucide-react';
import { MONTHS, MonthShort, Payment, Student } from '../types/tuition';
import { computeStudentYearSummary, formatCurrency } from '../utils/calculations';
import { getMonthShortLabel, getTranslations, Language } from '../utils/i18n';

interface MonthlyPaymentsPageProps {
  lang: Language;
  students: Student[];
  payments: Payment[];
  selectedYear: number;
  currency: string;
  onSelectCell: (studentId: string, month: MonthShort) => void;
  onViewStudentHistory: (student: Student) => void;
  onRecordPayment: () => void;
}

const PAGE_SIZE = 15;

export const MonthlyPaymentsPage: React.FC<MonthlyPaymentsPageProps> = ({
  lang,
  students,
  payments,
  selectedYear,
  currency,
  onSelectCell,
  onViewStudentHistory,
  onRecordPayment,
}) => {
  const t = getTranslations(lang);
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'Active' | 'ALL' | 'Inactive'>(
    'Active'
  );
  const [paymentStateFilter, setPaymentStateFilter] = useState<
    'ALL' | 'UNPAID' | 'PARTIAL' | 'PAID_ALL'
  >('ALL');
  const [page, setPage] = useState(1);

  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) {
      if (s.classGroup) set.add(s.classGroup);
    }
    return Array.from(set).sort();
  }, [students]);

  const summaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students
      .filter((s) => {
        if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
        if (classFilter !== 'ALL' && s.classGroup !== classFilter) return false;
        if (q) {
          const hit =
            s.studentName.toLowerCase().includes(q) ||
            s.studentId.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .map((s) => computeStudentYearSummary(s, payments, selectedYear))
      .filter((summary) => {
        if (paymentStateFilter === 'UNPAID') return summary.unpaidMonthsCount > 0;
        if (paymentStateFilter === 'PARTIAL')
          return summary.partialMonthsCount > 0;
        if (paymentStateFilter === 'PAID_ALL')
          return (
            summary.unpaidMonthsCount === 0 && summary.partialMonthsCount === 0
          );
        return true;
      });
  }, [
    students,
    payments,
    selectedYear,
    searchQuery,
    classFilter,
    statusFilter,
    paymentStateFilter,
  ]);

  const columnTotals = useMemo(() => {
    const totals: Record<MonthShort, number> = {
      Jan: 0,
      Feb: 0,
      Mar: 0,
      Apr: 0,
      May: 0,
      Jun: 0,
      Jul: 0,
      Aug: 0,
      Sep: 0,
      Oct: 0,
      Nov: 0,
      Dec: 0,
    };
    let grandTotal = 0;
    for (const row of summaries) {
      for (const m of MONTHS) {
        totals[m] += row.monthlyCells[m].paid;
      }
      grandTotal += row.totalPaid;
    }
    return { totals, grandTotal };
  }, [summaries]);

  const totalPages = Math.max(1, Math.ceil(summaries.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = summaries.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t.monthly.title} — {selectedYear}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{t.monthly.subtitle}</p>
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
              placeholder={t.monthly.searchPlaceholder}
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
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by class"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">{t.common.allClasses}</option>
              {uniqueClasses.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'Active' | 'ALL' | 'Inactive');
                setPage(1);
              }}
              aria-label="Filter by student status"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="Active">{t.monthly.activeStudents}</option>
              <option value="ALL">{t.monthly.allStudents}</option>
              <option value="Inactive">{t.monthly.inactiveStudents}</option>
            </select>

            <select
              value={paymentStateFilter}
              onChange={(e) => {
                setPaymentStateFilter(
                  e.target.value as 'ALL' | 'UNPAID' | 'PARTIAL' | 'PAID_ALL'
                );
                setPage(1);
              }}
              aria-label="Filter by payment status"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">{t.monthly.allPaymentStates}</option>
              <option value="UNPAID">{t.monthly.hasUnpaid}</option>
              <option value="PARTIAL">{t.monthly.hasPartial}</option>
              <option value="PAID_ALL">{t.monthly.paidAll}</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 border-t border-slate-100 pt-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            <strong className="font-medium text-emerald-700">
              {t.common.paid}
            </strong>{' '}
            — {t.monthly.legendPaid}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-orange-600" />
            <strong className="font-medium text-orange-700">
              {t.common.partial}
            </strong>{' '}
            — {t.monthly.legendPartial}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 text-red-600" />
            <strong className="font-medium text-red-700">
              {t.common.unpaid}
            </strong>{' '}
            — {t.monthly.legendUnpaid}
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
              <tr>
                <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 min-w-[200px] border-r border-slate-200">
                  {t.monthly.colStudentName}
                </th>
                {MONTHS.map((m) => (
                  <th
                    key={m}
                    className="px-2.5 py-3 text-center min-w-[78px]"
                  >
                    {getMonthShortLabel(m, lang)}
                  </th>
                ))}
                <th className="px-4 py-3 text-right min-w-[115px] border-l border-slate-200">
                  {t.monthly.colTotal}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={14}
                    className="px-4 py-12 text-center text-sm text-slate-500"
                  >
                    {t.monthly.empty}
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row) => (
                  <tr
                    key={row.student.studentId}
                    className="hover:bg-slate-50/50 transition-colors"
                  >
                    <td className="sticky left-0 z-10 bg-white px-4 py-2.5 border-r border-slate-200">
                      <button
                        type="button"
                        onClick={() => onViewStudentHistory(row.student)}
                        className="text-left group"
                      >
                        <div className="font-semibold text-slate-900 group-hover:text-blue-600 transition-colors">
                          {row.student.studentName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          <span className="font-mono">
                            {row.student.studentId}
                          </span>{' '}
                          · {row.student.classGroup} ·{' '}
                          <span className="tabular-nums">
                            {formatCurrency(row.student.monthlyFee, currency)}
                          </span>
                        </div>
                      </button>
                    </td>

                    {MONTHS.map((m) => {
                      const cell = row.monthlyCells[m];
                      const cellTone =
                        cell.status === 'Paid'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/80'
                          : cell.status === 'Partial'
                          ? 'bg-orange-50 text-orange-800 border-orange-200 hover:bg-orange-100/80'
                          : 'bg-red-50/60 text-red-700 border-red-200/80 hover:bg-red-100/70';

                      return (
                        <td key={m} className="px-1.5 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => onSelectCell(row.student.studentId, m)}
                            className={`w-full rounded-md border px-1.5 py-1.5 transition-colors ${cellTone}`}
                          >
                            <div className="font-semibold tabular-nums leading-tight">
                              {cell.paid > 0
                                ? formatCurrency(cell.paid, currency)
                                : t.common.unpaid}
                            </div>
                            <div className="mt-0.5 text-[10px] opacity-85 leading-tight">
                              {cell.status === 'Paid'
                                ? t.common.paid
                                : cell.status === 'Partial'
                                ? `${t.monthly.due} ${formatCurrency(
                                    cell.remaining,
                                    currency
                                  )}`
                                : formatCurrency(cell.expected, currency)}
                            </div>
                          </button>
                        </td>
                      );
                    })}

                    <td className="px-4 py-2.5 text-right border-l border-slate-200 whitespace-nowrap">
                      <div className="font-bold tabular-nums text-slate-900">
                        {formatCurrency(row.totalPaid, currency)}
                      </div>
                      <div
                        className={`text-[11px] tabular-nums ${
                          row.balance > 0 ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {row.balance > 0
                          ? `${t.monthly.bal}: ${formatCurrency(
                              row.balance,
                              currency
                            )}`
                          : t.monthly.settled}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {summaries.length > 0 && (
              <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <tr>
                  <td className="sticky left-0 z-10 bg-slate-50 px-4 py-3 border-r border-slate-200">
                    {t.monthly.filteredTotals} ({summaries.length}{' '}
                    {t.common.studentsCount})
                  </td>
                  {MONTHS.map((m) => (
                    <td
                      key={m}
                      className="px-2 py-3 text-center tabular-nums text-slate-800"
                    >
                      {formatCurrency(columnTotals.totals[m], currency)}
                    </td>
                  ))}
                  <td className="px-4 py-3 text-right tabular-nums text-blue-700 border-l border-slate-200">
                    {formatCurrency(columnTotals.grandTotal, currency)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {summaries.length > 0 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              {t.common.showingOf
                .replace('{start}', String((safePage - 1) * PAGE_SIZE + 1))
                .replace(
                  '{end}',
                  String(Math.min(safePage * PAGE_SIZE, summaries.length))
                )
                .replace('{total}', String(summaries.length))}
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
