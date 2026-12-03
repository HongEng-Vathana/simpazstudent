import React, { useEffect, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Database,
  LogOut,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type {
  AuthStatusResponse,
  StudentAccountSummary,
} from '../services/backendApi';
import { SchoolSettings } from '../types/tuition';
import {
  getDisplayCenterName,
  getTranslations,
  Language,
} from '../utils/i18n';

interface SettingsPageProps {
  lang: Language;
  username: string;
  authStatus: AuthStatusResponse | null;
  studentAccounts: StudentAccountSummary[];
  settings: SchoolSettings;
  lastSyncedAt: string | null;
  onSaveSettings: (newSettings: SchoolSettings) => void;
  onImportExcel: () => void;
  onRefreshFromBackend: () => Promise<void>;
  onDeleteStudentAccount: (user: StudentAccountSummary) => void;
  onSignOut: () => Promise<void>;
}

const POSTGRES_SCHEMA_SNIPPET = `-- PostgreSQL Schema (server/db/schema.sql)
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(64) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(16) NOT NULL CHECK (role IN ('admin', 'student')),
  student_id VARCHAR(64),
  phone VARCHAR(32) NOT NULL DEFAULT '',
  telegram_username VARCHAR(64) NOT NULL DEFAULT '',
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS students (
  student_id VARCHAR(64) PRIMARY KEY,
  student_name VARCHAR(120) NOT NULL,
  gender VARCHAR(16) NOT NULL,
  phone VARCHAR(32) NOT NULL DEFAULT '',
  class_group VARCHAR(80) NOT NULL,
  monthly_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  registration_date VARCHAR(32) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'Active',
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS payments (
  payment_id VARCHAR(64) PRIMARY KEY,
  student_id VARCHAR(64) NOT NULL REFERENCES students(student_id),
  student_name VARCHAR(120) NOT NULL,
  month VARCHAR(8) NOT NULL,
  year INTEGER NOT NULL,
  amount_paid NUMERIC(12, 2) NOT NULL,
  payment_date VARCHAR(32) NOT NULL,
  payment_method VARCHAR(32) NOT NULL,
  notes TEXT NOT NULL DEFAULT ''
);`;

export const SettingsPage: React.FC<SettingsPageProps> = ({
  lang,
  username,
  authStatus,
  studentAccounts,
  settings,
  lastSyncedAt,
  onSaveSettings,
  onImportExcel,
  onRefreshFromBackend,
  onDeleteStudentAccount,
  onSignOut,
}) => {
  const t = getTranslations(lang);
  const [schoolName, setSchoolName] = useState(() =>
    getDisplayCenterName(settings.schoolName, lang)
  );
  const [currency, setCurrency] = useState(settings.currency);
  const [academicYear, setAcademicYear] = useState(settings.academicYear);
  const [defaultMonthlyFee, setDefaultMonthlyFee] = useState(
    settings.defaultMonthlyFee
  );
  const [showSchema, setShowSchema] = useState(false);
  const [copiedSchema, setCopiedSchema] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    setSchoolName(getDisplayCenterName(settings.schoolName, lang));
    setCurrency(settings.currency);
    setAcademicYear(settings.academicYear);
    setDefaultMonthlyFee(settings.defaultMonthlyFee);
  }, [settings, lang]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      schoolName: schoolName.trim() || t.centerName,
      currency,
      academicYear,
      defaultMonthlyFee: Number(defaultMonthlyFee) || 0,
    });
  };

  const handleCopySchema = async () => {
    await navigator.clipboard.writeText(POSTGRES_SCHEMA_SNIPPET);
    setCopiedSchema(true);
    setTimeout(() => setCopiedSchema(false), 2000);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {lang === 'km'
            ? 'ការកំណត់ប្រព័ន្ធ និងគណនី'
            : 'System & Account Settings'}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {lang === 'km'
            ? 'គ្រប់គ្រងការកំណត់មជ្ឈមណ្ឌល គណនីសិស្ស និងការភ្ជាប់មូលដ្ឋានទិន្នន័យ Node.js / PostgreSQL'
            : 'Manage center preferences, registered student accounts, and Node.js / PostgreSQL configuration'}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {getDisplayCenterName(settings.schoolName, lang)}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {t.settings.account}:{' '}
                <strong className="text-slate-700">{username}</strong> (
                {t.portal.roleAdmin})
                {lastSyncedAt
                  ? ` · ${t.settings.lastSynced}: ${lastSyncedAt}`
                  : ''}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {lang === 'km' ? 'មូលដ្ឋានទិន្នន័យ៖' : 'Database Engine:'}{' '}
                <span className="font-medium text-slate-800">
                  {authStatus?.databaseMode === 'postgresql'
                    ? 'PostgreSQL (pg)'
                    : 'Node.js API Storage'}
                </span>
                {' · '}
                Telegram Bot:{' '}
                <span className="font-medium text-slate-800">
                  {authStatus?.telegramConfigured
                    ? `@${authStatus.telegramBotUsername}`
                    : lang === 'km'
                    ? 'មិនទាន់កំណត់'
                    : 'Configure TELEGRAM_BOT_TOKEN & TELEGRAM_BOT_USERNAME in Secrets'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                setIsRefreshing(true);
                try {
                  await onRefreshFromBackend();
                } finally {
                  setIsRefreshing(false);
                }
              }}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
              />
              {t.settings.reloadData}
            </button>
            <button
              type="button"
              onClick={onImportExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Upload className="h-3.5 w-3.5 text-emerald-600" />
              {t.students.importBtn}
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/60 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-100/70 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              {t.common.signOut}
            </button>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {lang === 'km'
              ? 'ការកំណត់មជ្ឈមណ្ឌល និងថ្លៃសិក្សា'
              : 'Center & Tuition Configuration'}
          </h2>
          <p className="text-xs text-slate-500">
            {lang === 'km'
              ? 'រក្សាទុកការកំណត់លំនាំដើមទៅក្នុងមូលដ្ឋានទិន្នន័យ Backend API'
              : 'Persisted through the Node.js backend API'}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.schoolName}
            </label>
            <input
              type="text"
              required
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.currency}
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            >
              <option value="USD">USD ($)</option>
              <option value="KHR">KHR (៛)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="THB">THB (฿)</option>
              <option value="SGD">SGD (S$)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.defaultYear}
            </label>
            <input
              type="number"
              min={2020}
              max={2040}
              required
              value={academicYear}
              onChange={(e) =>
                setAcademicYear(parseInt(e.target.value, 10) || 2026)
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.defaultFee}
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              required
              value={defaultMonthlyFee}
              onChange={(e) =>
                setDefaultMonthlyFee(parseFloat(e.target.value) || 0)
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
          >
            <Save className="h-4 w-4" />
            {t.common.save}
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Users className="h-4 w-4 text-blue-600" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {lang === 'km'
                  ? 'គណនីសិស្សដែលបានចុះឈ្មោះតាម Telegram'
                  : 'Registered Student Login Accounts'}
              </h2>
              <p className="text-xs text-slate-500">
                {lang === 'km'
                  ? 'សិស្សដែលបានផ្ទៀងផ្ទាត់លេខទូរស័ព្ទតាម Telegram QR Code'
                  : 'Students verified via Telegram QR phone verification'}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-700">
            {studentAccounts.length}
          </span>
        </div>

        {studentAccounts.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            {lang === 'km'
              ? 'មិនទាន់មានគណនីសិស្សចុះឈ្មោះនៅឡើយទេ។'
              : 'No student login accounts created yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-5 py-3 font-semibold">
                    {t.portal.usernameLabel}
                  </th>
                  <th className="px-5 py-3 font-semibold">
                    {t.students.colId}
                  </th>
                  <th className="px-5 py-3 font-semibold">
                    {t.students.colPhone}
                  </th>
                  <th className="px-5 py-3 font-semibold">Telegram</th>
                  <th className="px-5 py-3 text-right font-semibold">
                    {t.common.actions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {studentAccounts.map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {u.username}
                    </td>
                    <td className="px-5 py-3 font-mono text-slate-700">
                      {u.studentId || '—'}
                    </td>
                    <td className="px-5 py-3 tabular-nums text-slate-700">
                      {u.phone || '—'}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {u.telegramUsername || 'Verified'}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteStudentAccount(u)}
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSchema((v) => !v)}
          className="flex w-full items-center justify-between px-6 py-4 text-left hover:bg-slate-50/60 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Code2 className="h-4 w-4 text-slate-600" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                PostgreSQL Schema (server/db/schema.sql)
              </h2>
              <p className="text-xs text-slate-500">
                {lang === 'km'
                  ? 'រចនាសម្ព័ន្ធតារាង PostgreSQL សម្រាប់ Node.js API (កំណត់ PGHOST, PGUSER, PGPASSWORD, PGDATABASE ក្នុង Secrets)'
                  : 'Relational PostgreSQL tables auto-initialized when PGHOST, PGUSER, PGPASSWORD, and PGDATABASE are configured'}
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-blue-600">
            {showSchema ? t.settings.hideScript : t.settings.viewScript}
          </span>
        </button>

        {showSchema && (
          <div className="border-t border-slate-100 bg-slate-950 p-4 text-slate-100">
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono text-xs text-slate-400">
                server/db/schema.sql
              </span>
              <button
                type="button"
                onClick={handleCopySchema}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
              >
                {copiedSchema ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    {t.settings.copied}
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    {t.settings.copyCode}
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-slate-200">
              {POSTGRES_SCHEMA_SNIPPET}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
