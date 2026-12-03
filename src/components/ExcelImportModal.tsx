import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import {
  FULL_MONTH_NAMES,
  Gender,
  MONTHS,
  MonthShort,
  Payment,
  PaymentMethod,
  SchoolSettings,
  Student,
  StudentStatus,
} from '../types/tuition';
import { formatCurrency, normalizeMonth } from '../utils/calculations';
import { getTranslations, Language } from '../utils/i18n';

interface ExcelImportModalProps {
  lang: Language;
  isOpen: boolean;
  existingStudents: Student[];
  existingPayments: Payment[];
  settings: SchoolSettings;
  selectedYear: number;
  onClose: () => void;
  onImportConfirm: (payload: {
    studentsToAdd: Student[];
    paymentsToAdd: Payment[];
  }) => Promise<void>;
}

interface ParsedPreview {
  studentsToAdd: Student[];
  paymentsToAdd: Payment[];
  skippedDuplicates: number;
  detectedSheets: string[];
}

function normalizeHeader(h: unknown): string {
  return String(h || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function findColumnValue(
  row: Record<string, unknown>,
  aliases: string[]
): string {
  const entries = Object.entries(row);
  for (const alias of aliases) {
    const found = entries.find(([key]) => normalizeHeader(key) === alias);
    if (found && found[1] !== undefined && found[1] !== null) {
      const val = String(found[1]).trim();
      if (val !== '') return val;
    }
  }
  return '';
}

function parseNumber(raw: unknown, fallback = 0): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const cleaned = String(raw || '').replace(/[^0-9.-]/g, '');
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseGender(raw: string): Gender {
  const lower = raw.trim().toLowerCase();
  if (lower.startsWith('f')) return 'Female';
  if (lower.startsWith('o')) return 'Other';
  return 'Male';
}

function parseStatus(raw: string): StudentStatus {
  const lower = raw.trim().toLowerCase();
  if (lower === 'inactive' || lower === 'stopped' || lower === 'no') {
    return 'Inactive';
  }
  return 'Active';
}

function parsePaymentMethod(raw: string): PaymentMethod {
  const lower = raw.trim().toLowerCase();
  if (lower.includes('aba')) return 'ABA';
  if (lower.includes('bank') || lower.includes('transfer')) return 'Bank Transfer';
  return 'Cash';
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  lang,
  isOpen,
  existingStudents,
  existingPayments,
  settings,
  selectedYear,
  onClose,
  onImportConfirm,
}) => {
  const t = getTranslations(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [selectedSheetName, setSelectedSheetName] = useState<string>('');
  const [importYear, setImportYear] = useState<number>(selectedYear);
  const [defaultMethod, setDefaultMethod] = useState<PaymentMethod>('Cash');
  const [parseError, setParseError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const preview: ParsedPreview | null = useMemo(() => {
    if (!workbook) return null;

    const existingStudentIds = new Set(
      existingStudents.map((s) => s.studentId.trim().toUpperCase())
    );
    const existingStudentNames = new Set(
      existingStudents.map((s) => s.studentName.trim().toLowerCase())
    );
    const existingPaymentIds = new Set(
      existingPayments.map((p) => p.paymentId.trim().toUpperCase())
    );

    let studentCounter = existingStudents.length + 1;
    const nextStuId = () => {
      let id = `STU-${String(studentCounter).padStart(4, '0')}`;
      while (existingStudentIds.has(id.toUpperCase())) {
        studentCounter += 1;
        id = `STU-${String(studentCounter).padStart(4, '0')}`;
      }
      existingStudentIds.add(id.toUpperCase());
      return id;
    };

    let payCounter = existingPayments.length + 1;
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const nextPayId = () => {
      let id = `PAY-${dateStamp}-${String(payCounter).padStart(4, '0')}`;
      while (existingPaymentIds.has(id.toUpperCase())) {
        payCounter += 1;
        id = `PAY-${dateStamp}-${String(payCounter).padStart(4, '0')}`;
      }
      existingPaymentIds.add(id.toUpperCase());
      return id;
    };

    const studentsToAdd: Student[] = [];
    const paymentsToAdd: Payment[] = [];
    let skippedDuplicates = 0;

    const sheetNames = workbook.SheetNames;
    const targetSheet =
      selectedSheetName && sheetNames.includes(selectedSheetName)
        ? selectedSheetName
        : sheetNames[0];

    const hasStructuredPaymentsTab = sheetNames.some(
      (n) => normalizeHeader(n) === 'payments'
    );
    const hasStructuredStudentsTab = sheetNames.some(
      (n) => normalizeHeader(n) === 'students'
    );

    const sheetToRead =
      hasStructuredStudentsTab && !selectedSheetName
        ? sheetNames.find((n) => normalizeHeader(n) === 'students') || targetSheet
        : targetSheet;

    const ws = workbook.Sheets[sheetToRead];
    if (!ws) return null;

    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
      defval: '',
    });

    const todayIso = new Date().toISOString().slice(0, 10);
    const nameToStudentId = new Map<string, string>();
    for (const s of existingStudents) {
      nameToStudentId.set(s.studentName.trim().toLowerCase(), s.studentId);
    }

    for (const row of rows) {
      const studentName = findColumnValue(row, [
        'studentname',
        'name',
        'fullname',
        'student',
        'khmername',
        'englishname',
      ]);
      if (!studentName) continue;

      const rawId = findColumnValue(row, ['studentid', 'id', 'code', 'no']);
      const normalizedRawId = rawId.trim().toUpperCase();
      const normalizedName = studentName.trim().toLowerCase();

      let assignedStudentId = '';
      if (rawId && existingStudentIds.has(normalizedRawId)) {
        assignedStudentId = rawId.trim();
        skippedDuplicates += 1;
      } else if (!rawId && existingStudentNames.has(normalizedName)) {
        assignedStudentId = nameToStudentId.get(normalizedName) || '';
        skippedDuplicates += 1;
      } else {
        assignedStudentId =
          rawId && !existingStudentIds.has(normalizedRawId)
            ? rawId.trim()
            : nextStuId();
        existingStudentIds.add(assignedStudentId.toUpperCase());
        existingStudentNames.add(normalizedName);
        nameToStudentId.set(normalizedName, assignedStudentId);

        const gender = parseGender(findColumnValue(row, ['gender', 'sex']));
        const phone = findColumnValue(row, [
          'phone',
          'phonenumber',
          'tel',
          'contact',
          'mobile',
        ]);
        const classGroup =
          findColumnValue(row, ['class', 'classgroup', 'group', 'grade', 'room']) ||
          'General';
        const feeRaw = findColumnValue(row, [
          'monthlyfee',
          'fee',
          'tuition',
          'tuitionfee',
          'amount',
        ]);
        const monthlyFee = feeRaw
          ? parseNumber(feeRaw, settings.defaultMonthlyFee)
          : settings.defaultMonthlyFee;
        const registrationDate =
          findColumnValue(row, ['registrationdate', 'regdate', 'date', 'enrolled']) ||
          todayIso;
        const status = parseStatus(findColumnValue(row, ['status', 'state']));
        const notes = findColumnValue(row, ['notes', 'note', 'remark', 'remarks']);

        studentsToAdd.push({
          studentId: assignedStudentId,
          studentName,
          gender,
          phone,
          classGroup,
          monthlyFee,
          registrationDate,
          status,
          notes,
        });
      }

      if (assignedStudentId) {
        MONTHS.forEach((m, idx) => {
          const fullLower = FULL_MONTH_NAMES[idx].toLowerCase();
          const shortLower = m.toLowerCase();
          const val = findColumnValue(row, [shortLower, fullLower]);
          if (val) {
            const paidAmount = parseNumber(val, 0);
            if (paidAmount > 0) {
              paymentsToAdd.push({
                paymentId: nextPayId(),
                studentId: assignedStudentId,
                studentName,
                month: m as MonthShort,
                year: importYear,
                amountPaid: paidAmount,
                paymentDate: todayIso,
                paymentMethod: defaultMethod,
                notes: `Imported from ${fileName}`,
              });
            }
          }
        });
      }
    }

    if (hasStructuredPaymentsTab) {
      const paySheetName = sheetNames.find(
        (n) => normalizeHeader(n) === 'payments'
      );
      if (paySheetName && paySheetName !== sheetToRead) {
        const payWs = workbook.Sheets[paySheetName];
        const payRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(payWs, {
          defval: '',
        });
        for (const pRow of payRows) {
          const stuName = findColumnValue(pRow, ['studentname', 'name']);
          const stuId =
            findColumnValue(pRow, ['studentid', 'id']) ||
            (stuName ? nameToStudentId.get(stuName.toLowerCase()) || '' : '');
          const amountPaid = parseNumber(
            findColumnValue(pRow, ['amountpaid', 'amount', 'paid']),
            0
          );
          if (!stuId || amountPaid <= 0) continue;

          const rawPayId = findColumnValue(pRow, ['paymentid', 'receipt']);
          if (rawPayId && existingPaymentIds.has(rawPayId.toUpperCase())) {
            continue;
          }
          const paymentId = rawPayId ? rawPayId : nextPayId();
          existingPaymentIds.add(paymentId.toUpperCase());

          paymentsToAdd.push({
            paymentId,
            studentId: stuId,
            studentName: stuName || stuId,
            month: normalizeMonth(findColumnValue(pRow, ['month']) || 'Jan'),
            year: parseNumber(findColumnValue(pRow, ['year']), importYear),
            amountPaid,
            paymentDate:
              findColumnValue(pRow, ['paymentdate', 'date']) || todayIso,
            paymentMethod: parsePaymentMethod(
              findColumnValue(pRow, ['paymentmethod', 'method']) || defaultMethod
            ),
            notes:
              findColumnValue(pRow, ['notes', 'note']) ||
              `Imported from ${fileName}`,
          });
        }
      }
    }

    return {
      studentsToAdd,
      paymentsToAdd,
      skippedDuplicates,
      detectedSheets: sheetNames,
    };
  }, [
    workbook,
    selectedSheetName,
    existingStudents,
    existingPayments,
    settings.defaultMonthlyFee,
    importYear,
    defaultMethod,
    fileName,
  ]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    setFileName(file.name);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      if (!wb.SheetNames || wb.SheetNames.length === 0) {
        setParseError('No worksheets were found inside this file.');
        setWorkbook(null);
        return;
      }
      setWorkbook(wb);
      setSelectedSheetName(wb.SheetNames[0]);
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : 'Could not read this Excel or CSV file.'
      );
      setWorkbook(null);
    }
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        StudentID: 'STU-0001',
        StudentName: 'Sokha Chan',
        Gender: 'Female',
        Phone: '012 345 678',
        Class: 'Grade 10A',
        MonthlyFee: settings.defaultMonthlyFee,
        RegistrationDate: new Date().toISOString().slice(0, 10),
        Status: 'Active',
        Notes: '',
        Jan: settings.defaultMonthlyFee,
        Feb: settings.defaultMonthlyFee,
        Mar: 0,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students');
    XLSX.writeFile(wb, 'tuitionledger-import-template.xlsx');
  };

  const handleConfirmImport = async () => {
    if (!preview) return;
    setIsImporting(true);
    try {
      await onImportConfirm({
        studentsToAdd: preview.studentsToAdd,
        paymentsToAdd: preview.paymentsToAdd,
      });
      setWorkbook(null);
      setFileName('');
      onClose();
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t.modals.importTitle}
              </h2>
              <p className="text-xs text-slate-500">{t.modals.importSub}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label={t.common.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <Upload className="mx-auto h-8 w-8 text-blue-600" />
            <p className="mt-2 text-sm font-medium text-slate-900">
              {fileName ? fileName : t.modals.importDropLabel}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {t.modals.importDropSub}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors"
              >
                {fileName ? t.modals.chooseAnother : t.modals.chooseFile}
              </button>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                {t.modals.downloadTemplate}
              </button>
            </div>
          </div>

          {parseError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {workbook && preview && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.modals.worksheetTab}
                  </label>
                  <select
                    value={selectedSheetName}
                    onChange={(e) => setSelectedSheetName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {preview.detectedSheets.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.modals.importYearLabel}
                  </label>
                  <input
                    type="number"
                    min={2020}
                    max={2040}
                    value={importYear}
                    onChange={(e) =>
                      setImportYear(parseInt(e.target.value, 10) || selectedYear)
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.modals.defaultMethodLabel}
                  </label>
                  <select
                    value={defaultMethod}
                    onChange={(e) =>
                      setDefaultMethod(e.target.value as PaymentMethod)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Cash">{t.common.cash}</option>
                    <option value="Bank Transfer">{t.common.bankTransfer}</option>
                    <option value="ABA">{t.common.aba}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <span className="text-slate-500 block">
                    {t.modals.newStudentsFound}
                  </span>
                  <span className="mt-1 block text-lg font-bold tabular-nums text-slate-900">
                    {preview.studentsToAdd.length}
                  </span>
                </div>
                <div className="rounded-lg border border-slate-200 bg-emerald-50/50 p-3">
                  <span className="text-emerald-700 block">
                    {t.modals.paymentsFound}
                  </span>
                  <span className="mt-1 block text-lg font-bold tabular-nums text-emerald-700">
                    {preview.paymentsToAdd.length}
                  </span>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <span className="text-slate-500 block">
                    {t.modals.matchedExisting}
                  </span>
                  <span className="mt-1 block text-lg font-bold tabular-nums text-slate-700">
                    {preview.skippedDuplicates}
                  </span>
                </div>
              </div>

              {preview.studentsToAdd.length > 0 && (
                <div className="overflow-hidden rounded-lg border border-slate-200">
                  <div className="bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 border-b border-slate-200">
                    {t.modals.previewHeader.replace(
                      '{count}',
                      String(Math.min(5, preview.studentsToAdd.length))
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-100 text-slate-500">
                        <tr>
                          <th className="px-3 py-2">{t.students.colId}</th>
                          <th className="px-3 py-2">{t.students.colName}</th>
                          <th className="px-3 py-2">{t.students.colClass}</th>
                          <th className="px-3 py-2 text-right">
                            {t.students.colFee}
                          </th>
                          <th className="px-3 py-2">{t.common.status}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {preview.studentsToAdd.slice(0, 5).map((s) => (
                          <tr key={s.studentId}>
                            <td className="px-3 py-2 font-mono text-slate-600">
                              {s.studentId}
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              {s.studentName}
                            </td>
                            <td className="px-3 py-2 text-slate-600">
                              {s.classGroup}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-slate-800">
                              {formatCurrency(s.monthlyFee, settings.currency)}
                            </td>
                            <td className="px-3 py-2 text-emerald-700">
                              {s.status === 'Active'
                                ? t.common.active
                                : t.common.inactive}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {preview.studentsToAdd.length === 0 &&
                preview.paymentsToAdd.length === 0 && (
                  <div className="rounded-lg border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-800">
                    {t.modals.noNewDetected}
                  </div>
                )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isImporting}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            {t.common.cancel}
          </button>
          <button
            type="button"
            disabled={
              isImporting ||
              !preview ||
              (preview.studentsToAdd.length === 0 &&
                preview.paymentsToAdd.length === 0)
            }
            onClick={handleConfirmImport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {isImporting
              ? t.modals.importingBtn
              : t.modals.importBtnCount
                  .replace(
                    '{students}',
                    String(preview?.studentsToAdd.length || 0)
                  )
                  .replace(
                    '{payments}',
                    String(preview?.paymentsToAdd.length || 0)
                  )}
          </button>
        </div>
      </div>
    </div>
  );
};
