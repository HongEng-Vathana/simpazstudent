import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit2,
  History,
  Plus,
  Receipt,
  Search,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { Student, StudentStatus } from '../types/tuition';
import { formatCurrency } from '../utils/calculations';
import { getTranslations, Language } from '../utils/i18n';

interface StudentsPageProps {
  lang: Language;
  students: Student[];
  currency: string;
  onAddStudent: () => void;
  onImportExcel: () => void;
  onEditStudent: (student: Student) => void;
  onDeleteStudent: (student: Student) => void;
  onViewHistory: (student: Student) => void;
  onOpenInvoice: (student: Student) => void;
}

const PAGE_SIZE = 10;

export const StudentsPage: React.FC<StudentsPageProps> = ({
  lang,
  students,
  currency,
  onAddStudent,
  onImportExcel,
  onEditStudent,
  onDeleteStudent,
  onViewHistory,
  onOpenInvoice,
}) => {
  const t = getTranslations(lang);
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | StudentStatus>('ALL');
  const [page, setPage] = useState(1);

  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) {
      if (s.classGroup) set.add(s.classGroup);
    }
    return Array.from(set).sort();
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'ALL' && s.classGroup !== classFilter) return false;
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (q) {
        const matchesName = s.studentName.toLowerCase().includes(q);
        const matchesId = s.studentId.toLowerCase().includes(q);
        const matchesPhone = s.phone.toLowerCase().includes(q);
        if (!matchesName && !matchesId && !matchesPhone) return false;
      }
      return true;
    });
  }, [students, searchQuery, classFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedStudents = filteredStudents.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const translateGender = (g: string) => {
    if (g === 'Female') return t.common.female;
    if (g === 'Other') return t.common.other;
    return t.common.male;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t.students.title}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{t.students.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onImportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="h-4 w-4 text-slate-500" />
            {t.students.importBtn}
          </button>
          <button
            type="button"
            onClick={onAddStudent}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            {t.students.addBtn}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder={t.students.searchPlaceholder}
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

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['ALL', 'Active', 'Inactive'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status === 'ALL'
                  ? t.students.allStatus
                  : status === 'Active'
                  ? t.common.active
                  : t.common.inactive}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">{t.students.colId}</th>
                <th className="px-4 py-3">{t.students.colName}</th>
                <th className="px-4 py-3">{t.students.colClass}</th>
                <th className="px-4 py-3">{t.students.colPhone}</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  {t.students.colFee}
                </th>
                <th className="px-4 py-3 whitespace-nowrap">
                  {t.students.colRegistered}
                </th>
                <th className="px-4 py-3">{t.common.status}</th>
                <th className="px-4 py-3 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedStudents.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-sm text-slate-500"
                  >
                    {students.length === 0
                      ? t.students.emptyNone
                      : t.students.emptyFiltered}
                  </td>
                </tr>
              ) : (
                paginatedStudents.map((student) => (
                  <tr
                    key={student.studentId}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-medium text-slate-700 whitespace-nowrap">
                      {student.studentId}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {student.studentName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {translateGender(student.gender)}
                        {student.notes ? ` · ${student.notes}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                      {student.classGroup}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-600 whitespace-nowrap">
                      {student.phone || '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums text-slate-900 whitespace-nowrap">
                      {formatCurrency(student.monthlyFee, currency)}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-600 whitespace-nowrap">
                      {student.registrationDate}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {student.status === 'Active' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t.common.active}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600">
                          <XCircle className="h-3.5 w-3.5" />
                          {t.common.inactive}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(student)}
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50/60 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100/70 transition-colors"
                          title={t.invoices.title}
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          {t.students.invoiceBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => onViewHistory(student)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                          title={t.students.historyBtn}
                        >
                          <History className="h-3.5 w-3.5" />
                          {t.students.historyBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditStudent(student)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600 transition-colors"
                          aria-label={`Edit ${student.studentName}`}
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteStudent(student)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
                          aria-label={`Delete ${student.studentName}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {filteredStudents.length > 0 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              {t.common.showingOf
                .replace('{start}', String((safePage - 1) * PAGE_SIZE + 1))
                .replace(
                  '{end}',
                  String(Math.min(safePage * PAGE_SIZE, filteredStudents.length))
                )
                .replace('{total}', String(filteredStudents.length))}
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
