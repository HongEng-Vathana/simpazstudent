import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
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
  getMonthPaymentStatus,
} from '../utils/calculations';
import {
  MonthlyReportRow,
  exportMonthlyReportToPDF,
  exportMonthlyReportToSpreadsheet,
  exportYearlyReportToPDF,
  exportYearlyReportToSpreadsheet,
} from '../utils/exports';
import {
  getMonthFullLabel,
  getMonthShortLabel,
  getTranslations,
  Language,
} from '../utils/i18n';

interface ReportsPageProps {
  lang: Language;
  students: Student[];
  payments: Payment[];
  settings: SchoolSettings;
  selectedYear: number;
  availableYears: number[];
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  lang,
  students,
  payments,
  settings,
  selectedYear,
  availableYears,
}) => {
  const t = getTranslations(lang);
  const [reportTab, setReportTab] = useState<'monthly' | 'yearly'>('monthly');
  const [reportMonth, setReportMonth] = useState<MonthShort>(
    MONTHS[new Date().getMonth()]
  );
  const [reportYear, setReportYear] = useState<number>(selectedYear);
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [includeInactive, setIncludeInactive] = useState(false);

  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) {
      if (s.classGroup) set.add(s.classGroup);
    }
    return Array.from(set).sort();
  }, [students]);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (!includeInactive && s.status !== 'Active') return false;
      if (classFilter !== 'ALL' && s.classGroup !== classFilter) return false;
      return true;
    });
  }, [students, includeInactive, classFilter]);

  const monthlyRows: MonthlyReportRow[] = useMemo(() => {
    return filteredStudents.map((s) => {
      const paidAmount = payments
        .filter(
          (p) =>
            p.studentId === s.studentId &&
            p.month === reportMonth &&
            Number(p.year) === Number(reportYear)
        )
        .reduce((sum, p) => sum + (Number(p.amountPaid) || 0), 0);
      const unpaidAmount = Math.max(0, s.monthlyFee - paidAmount);
      const status = getMonthPaymentStatus(paidAmount, s.monthlyFee);
      return {
        studentId: s.studentId,
        studentName: s.studentName,
        classGroup: s.classGroup,
        monthlyFee: s.monthlyFee,
        paidAmount,
        unpaidAmount,
        status,
      };
    });
  }, [filteredStudents, payments, reportMonth, reportYear]);

  const monthlyTotals = useMemo(() => {
    const expected = monthlyRows.reduce((s, r) => s + r.monthlyFee, 0);
    const collected = monthlyRows.reduce((s, r) => s + r.paidAmount, 0);
    const unpaid = monthlyRows.reduce((s, r) => s + r.unpaidAmount, 0);
    const paidCount = monthlyRows.filter((r) => r.status === 'Paid').length;
    return { expected, collected, unpaid, paidCount };
  }, [monthlyRows]);

  const yearlySummaries = useMemo(
    () =>
      filteredStudents.map((s) =>
        computeStudentYearSummary(s, payments, reportYear)
      ),
    [filteredStudents, payments, reportYear]
  );

  const yearlyTotals = useMemo(() => {
    const expected = yearlySummaries.reduce((s, r) => s + r.totalExpected, 0);
    const collected = yearlySummaries.reduce((s, r) => s + r.totalPaid, 0);
    const balance = yearlySummaries.reduce((s, r) => s + r.balance, 0);
    return { expected, collected, balance };
  }, [yearlySummaries]);

  const handleExportPDF = () => {
    if (reportTab === 'monthly') {
      exportMonthlyReportToPDF(monthlyRows, reportMonth, reportYear, settings);
    } else {
      exportYearlyReportToPDF(filteredStudents, payments, reportYear, settings);
    }
  };

  const handleExportExcel = () => {
    if (reportTab === 'monthly') {
      exportMonthlyReportToSpreadsheet(
        monthlyRows,
        reportMonth,
        reportYear,
        settings,
        'xlsx'
      );
    } else {
      exportYearlyReportToSpreadsheet(
        filteredStudents,
        payments,
        reportYear,
        settings,
        'xlsx'
      );
    }
  };

  const handleExportCSV = () => {
    if (reportTab === 'monthly') {
      exportMonthlyReportToSpreadsheet(
        monthlyRows,
        reportMonth,
        reportYear,
        settings,
        'csv'
      );
    } else {
      exportYearlyReportToSpreadsheet(
        filteredStudents,
        payments,
        reportYear,
        settings,
        'csv'
      );
    }
  };

  const fullMonthName = getMonthFullLabel(reportMonth, lang);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t.reports.title}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{t.reports.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportPDF}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="h-4 w-4 text-red-600" />
            {t.reports.exportPdf}
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            {t.reports.exportExcel}
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            {t.reports.exportCsv}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
          <button
            type="button"
            onClick={() => setReportTab('monthly')}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              reportTab === 'monthly'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.reports.monthlyTab}
          </button>
          <button
            type="button"
            onClick={() => setReportTab('yearly')}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              reportTab === 'yearly'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.reports.yearlyTab}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {reportTab === 'monthly' && (
            <select
              value={reportMonth}
              onChange={(e) => setReportMonth(e.target.value as MonthShort)}
              aria-label="Report month"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              {MONTHS.map((m) => (
                <option key={m} value={m}>
                  {getMonthFullLabel(m, lang)}
                </option>
              ))}
            </select>
          )}

          <select
            value={reportYear}
            onChange={(e) => setReportYear(parseInt(e.target.value, 10))}
            aria-label="Report year"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="Filter report by class"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">{t.common.allClasses}</option>
            {uniqueClasses.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer px-2">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            {t.reports.includeInactive}
          </label>
        </div>
      </div>

      {reportTab === 'monthly' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">
              {fullMonthName} {reportYear} ({t.reports.expected})
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
              {formatCurrency(monthlyTotals.expected, settings.currency)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{t.reports.monthlyRevenue}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700">
              {formatCurrency(monthlyTotals.collected, settings.currency)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{t.reports.monthlyUnpaid}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-red-600">
              {formatCurrency(monthlyTotals.unpaid, settings.currency)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">
              {t.reports.studentsFullyPaid}
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-blue-600">
              {monthlyTotals.paidCount} / {monthlyRows.length}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">
              {t.reports.yearlyExpected} ({reportYear})
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
              {formatCurrency(yearlyTotals.expected, settings.currency)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{t.reports.yearlyPayments}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700">
              {formatCurrency(yearlyTotals.collected, settings.currency)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{t.reports.yearlyBalance}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-red-600">
              {formatCurrency(yearlyTotals.balance, settings.currency)}
            </p>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          {reportTab === 'monthly' ? (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">{t.students.colId}</th>
                  <th className="px-4 py-3">{t.students.colName}</th>
                  <th className="px-4 py-3">{t.students.colClass}</th>
                  <th className="px-4 py-3 text-right">{t.students.colFee}</th>
                  <th className="px-4 py-3 text-right">
                    {t.reports.paidAmount}
                  </th>
                  <th className="px-4 py-3 text-right">
                    {t.reports.unpaidAmount}
                  </th>
                  <th className="px-4 py-3">{t.common.status}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-12 text-center text-sm text-slate-500"
                    >
                      {t.reports.empty}
                    </td>
                  </tr>
                ) : (
                  monthlyRows.map((row) => (
                    <tr key={row.studentId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        {row.studentId}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {row.studentName}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {row.classGroup}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                        {formatCurrency(row.monthlyFee, settings.currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-700">
                        {formatCurrency(row.paidAmount, settings.currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums text-red-600">
                        {formatCurrency(row.unpaidAmount, settings.currency)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {row.status === 'Paid' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {t.common.paid}
                          </span>
                        ) : row.status === 'Partial' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-700">
                            <Clock className="h-3.5 w-3.5" />
                            {t.common.partial}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600">
                            <AlertCircle className="h-3.5 w-3.5" />
                            {t.common.unpaid}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 min-w-[180px] border-r border-slate-200">
                    {t.history.colStudent}
                  </th>
                  {MONTHS.map((m) => (
                    <th key={m} className="px-2.5 py-3 text-right min-w-[68px]">
                      {getMonthShortLabel(m, lang)}
                    </th>
                  ))}
                  <th className="px-3 py-3 text-right border-l border-slate-200">
                    {t.invoices.expectedCol}
                  </th>
                  <th className="px-3 py-3 text-right">
                    {t.invoices.totalPaid}
                  </th>
                  <th className="px-3 py-3 text-right">
                    {t.invoices.balanceCol}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {yearlySummaries.length === 0 ? (
                  <tr>
                    <td
                      colSpan={16}
                      className="px-4 py-12 text-center text-sm text-slate-500"
                    >
                      {t.reports.empty}
                    </td>
                  </tr>
                ) : (
                  yearlySummaries.map((s) => (
                    <tr
                      key={s.student.studentId}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="sticky left-0 z-10 bg-white px-4 py-2.5 border-r border-slate-200">
                        <div className="font-medium text-slate-900">
                          {s.student.studentName}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {s.student.studentId} · {s.student.classGroup}
                        </div>
                      </td>
                      {MONTHS.map((m) => {
                        const cell = s.monthlyCells[m];
                        return (
                          <td
                            key={m}
                            className={`px-2.5 py-2.5 text-right tabular-nums ${
                              cell.status === 'Paid'
                                ? 'text-emerald-700 font-medium'
                                : cell.status === 'Partial'
                                ? 'text-orange-700 font-medium'
                                : 'text-slate-400'
                            }`}
                          >
                            {cell.paid > 0
                              ? formatCurrency(cell.paid, settings.currency)
                              : '—'}
                          </td>
                        );
                      })}
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 border-l border-slate-200">
                        {formatCurrency(s.totalExpected, settings.currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-emerald-700">
                        {formatCurrency(s.totalPaid, settings.currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-red-600">
                        {formatCurrency(s.balance, settings.currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
