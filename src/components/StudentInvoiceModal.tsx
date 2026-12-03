import React, { useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import {
  MONTHS,
  MonthShort,
  Payment,
  SchoolSettings,
  Student,
} from '../types/tuition';
import { getMonthShortLabel, getTranslations, Language } from '../utils/i18n';
import { downloadStudentInvoicePDF } from '../utils/invoicePdf';
import { InvoiceSheet } from './InvoiceSheet';

interface StudentInvoiceModalProps {
  lang: Language;
  isOpen: boolean;
  student: Student | null;
  payments: Payment[];
  settings: SchoolSettings;
  year: number;
  initialMode?: 'month' | 'year';
  initialMonth?: MonthShort;
  focusedPayment?: Payment | null;
  onClose: () => void;
}

export const StudentInvoiceModal: React.FC<StudentInvoiceModalProps> = ({
  lang,
  isOpen,
  student,
  payments,
  settings,
  year,
  initialMode = 'month',
  initialMonth = MONTHS[new Date().getMonth()],
  focusedPayment = null,
  onClose,
}) => {
  const t = getTranslations(lang);
  const [mode, setMode] = useState<'month' | 'year'>(initialMode);
  const [month, setMonth] = useState<MonthShort>(initialMonth);
  const [isDownloading, setIsDownloading] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      setMode(focusedPayment ? 'month' : initialMode);
      setMonth(focusedPayment ? focusedPayment.month : initialMonth);
    }
  }, [isOpen, initialMode, initialMonth, focusedPayment]);

  if (!isOpen || !student) return null;

  const handleDownloadPdf = async () => {
    setIsDownloading(true);
    try {
      await downloadStudentInvoicePDF({
        lang,
        student,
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 bg-slate-100 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5 rounded-t-xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-sm font-semibold text-slate-900">
              {t.invoices.title} — {student.studentName}
            </h2>
            {!focusedPayment && (
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setMode('month')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    mode === 'month'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.invoices.formatMonth}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('year')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    mode === 'year'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.invoices.formatYear}
                </button>
              </div>
            )}
            {mode === 'month' && !focusedPayment && (
              <select
                value={month}
                onChange={(e) => setMonth(e.target.value as MonthShort)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
              >
                {MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {getMonthShortLabel(m, lang)} {year}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Printer className="h-3.5 w-3.5" />
              {t.common.print}
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 transition-colors disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              {isDownloading ? t.common.generatingPdf : t.common.downloadPdf}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label={t.common.close}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <InvoiceSheet
            lang={lang}
            student={student}
            payments={payments}
            settings={settings}
            year={focusedPayment ? focusedPayment.year : year}
            mode={mode}
            month={month}
            focusedPayment={focusedPayment}
          />
        </div>
      </div>
    </div>
  );
};
