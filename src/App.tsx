import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  CreditCard,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  ConfirmationState,
  MonthShort,
  NavigationPage,
  Payment,
  PaymentMethod,
  SchoolSettings,
  Student,
} from './types/tuition';
import './lib/firebase';
import {
  AuthStatusResponse,
  AuthUser,
  StudentAccountSummary,
  createPaymentApi,
  createPaymentsBatchApi,
  createStudentApi,
  createStudentsBatchApi,
  deleteStudentAccountApi,
  deleteStudentApi,
  fetchAuthStatus,
  fetchTuitionBootstrap,
  listStudentAccountsApi,
  saveSettingsApi,
  setBackendToken,
  updateStudentApi,
} from './services/backendApi';
import { logout as firebaseLogout } from './services/googleAuth';
import {
  generateNextStudentId,
  getAvailableYears,
} from './utils/calculations';
import {
  getDisplayCenterName,
  getTranslations,
  Language,
} from './utils/i18n';
import { AuthPortalView } from './components/AuthPortalView';
import { ConfirmationModal } from './components/ConfirmationModal';
import { StudentFormModal } from './components/StudentFormModal';
import { RecordPaymentModal } from './components/RecordPaymentModal';
import { StudentHistoryDrawer } from './components/StudentHistoryDrawer';
import { ExcelImportModal } from './components/ExcelImportModal';
import { StudentInvoiceModal } from './components/StudentInvoiceModal';
import { LanguageToggle } from './components/LanguageToggle';
import { APP_LOGO_PATH } from './utils/invoicePdf';
import { DashboardPage } from './pages/DashboardPage';
import { StudentsPage } from './pages/StudentsPage';
import { MonthlyPaymentsPage } from './pages/MonthlyPaymentsPage';
import { PaymentHistoryPage } from './pages/PaymentHistoryPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { StudentPortalPage } from './pages/StudentPortalPage';

const LANGUAGE_STORAGE_KEY = 'tuitionledger_lang';

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return saved === 'km' ? 'km' : 'en';
  });
  const t = getTranslations(lang);

  const handleLanguageChange = (nextLang: Language) => {
    setLang(nextLang);
    localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLang);
  };

  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authLoadError, setAuthLoadError] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [studentAccounts, setStudentAccounts] = useState<
    StudentAccountSummary[]
  >([]);

  const [students, setStudents] = useState<Student[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [settings, setSettings] = useState<SchoolSettings>({
    schoolName: 'Professional AI Training And Software Development Center',
    currency: 'USD',
    academicYear: new Date().getFullYear(),
    defaultMonthlyFee: 50,
  });
  const [selectedYear, setSelectedYear] = useState<number>(
    new Date().getFullYear()
  );

  const [activePage, setActivePage] = useState<NavigationPage>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentModalStudentId, setPaymentModalStudentId] = useState<
    string | undefined
  >(undefined);
  const [paymentModalMonth, setPaymentModalMonth] = useState<
    MonthShort | undefined
  >(undefined);
  const [historyDrawerStudent, setHistoryDrawerStudent] =
    useState<Student | null>(null);
  const [confirmation, setConfirmation] = useState<ConfirmationState | null>(
    null
  );
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [invoiceModalState, setInvoiceModalState] = useState<{
    isOpen: boolean;
    student: Student | null;
    focusedPayment: Payment | null;
    mode: 'month' | 'year';
  }>({
    isOpen: false,
    student: null,
    focusedPayment: null,
    mode: 'month',
  });

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    setAuthLoadError(null);
    try {
      const status = await fetchAuthStatus();
      setAuthStatus(status);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not reach backend server.';
      setAuthLoadError(msg);
      setErrorMessage(msg);
    }
  }, []);

  useEffect(() => {
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  const loadBackendData = useCallback(async (currentUser: AuthUser) => {
    setIsLoadingData(true);
    setErrorMessage(null);
    try {
      const data = await fetchTuitionBootstrap();
      setStudents(data.students);
      setPayments(data.payments);
      setSettings(data.settings);
      setSelectedYear(data.settings.academicYear);
      setLastSyncedAt(new Date().toLocaleTimeString());

      if (currentUser.role === 'admin') {
        const accountsRes = await listStudentAccountsApi();
        setStudentAccounts(accountsRes.users);
      } else {
        setStudentAccounts([]);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to load tuition records.'
      );
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  const handleAuthSuccess = useCallback(
    async (user: AuthUser) => {
      setAuthUser(user);
      setActivePage('dashboard');
      await loadBackendData(user);
    },
    [loadBackendData]
  );

  const handleSignOut = async () => {
    setBackendToken(null);
    await firebaseLogout().catch(() => {});
    setAuthUser(null);
    setStudents([]);
    setPayments([]);
    setStudentAccounts([]);
    setErrorMessage(null);
  };

  const handleRefresh = async () => {
    if (!authUser) return;
    await loadBackendData(authUser);
    showToast(
      lang === 'km'
        ? 'បានធ្វើសមកាលកម្មទិន្នន័យថ្មីៗរួចរាល់។'
        : 'Synced latest records from server.'
    );
  };

  const handleSaveStudent = async (studentData: Student, isEdit: boolean) => {
    if (!isEdit) {
      setIsSyncing(true);
      try {
        const res = await createStudentApi(studentData);
        setStudents((prev) => [...prev, res.student]);
        setLastSyncedAt(new Date().toLocaleTimeString());
        showToast(
          `Added ${res.student.studentName} (${res.student.studentId}).`
        );
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to add student.'
        );
      } finally {
        setIsSyncing(false);
      }
      return;
    }

    setConfirmation({
      isOpen: true,
      title:
        lang === 'km'
          ? 'ធ្វើបច្ចុប្បន្នភាពព័ត៌មានសិស្ស?'
          : 'Update Student Record?',
      message:
        lang === 'km'
          ? `បញ្ជាក់ការកែប្រែ "${studentData.studentName}" (${studentData.studentId})។`
          : `Confirm updating "${studentData.studentName}" (${studentData.studentId}).`,
      details: [
        `${t.students.colClass}: ${studentData.classGroup}`,
        `${t.students.colFee}: ${studentData.monthlyFee} ${settings.currency}`,
        `${t.common.status}: ${studentData.status}`,
      ],
      confirmLabel: lang === 'km' ? 'បញ្ជាក់ការកែប្រែ' : 'Confirm Update',
      variant: 'primary',
      onConfirm: async () => {
        setIsSyncing(true);
        try {
          const res = await updateStudentApi(studentData);
          setStudents((prev) =>
            prev.map((s) =>
              s.studentId === res.student.studentId ? res.student : s
            )
          );
          setLastSyncedAt(new Date().toLocaleTimeString());
          showToast(`Updated ${res.student.studentName}.`);
        } catch (err) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Failed to update student.'
          );
        } finally {
          setIsSyncing(false);
        }
      },
    });
  };

  const handleDeleteStudent = (student: Student) => {
    setConfirmation({
      isOpen: true,
      title: lang === 'km' ? 'លុបសិស្សចេញពីបញ្ជី?' : 'Delete Student Record?',
      message:
        lang === 'km'
          ? `តើអ្នកប្រាកដជាចង់លុប "${student.studentName}" (${student.studentId}) ឬទេ?`
          : `Are you sure you want to delete "${student.studentName}" (${student.studentId})?`,
      confirmLabel: lang === 'km' ? 'លុបសិស្ស' : 'Delete Student',
      variant: 'danger',
      onConfirm: async () => {
        setIsSyncing(true);
        try {
          await deleteStudentApi(student.studentId);
          setStudents((prev) =>
            prev.filter((s) => s.studentId !== student.studentId)
          );
          setLastSyncedAt(new Date().toLocaleTimeString());
          showToast(`Deleted ${student.studentName}.`);
        } catch (err) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Failed to delete student.'
          );
        } finally {
          setIsSyncing(false);
        }
      },
    });
  };

  const handleRecordPayment = async (payload: {
    studentId: string;
    studentName: string;
    month: MonthShort;
    year: number;
    amountPaid: number;
    paymentDate: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }) => {
    setIsSyncing(true);
    try {
      const res = await createPaymentApi(payload);
      setPayments((prev) => [res.payment, ...prev]);
      setLastSyncedAt(new Date().toLocaleTimeString());
      showToast(
        `Recorded ${res.payment.paymentId} for ${res.payment.studentName} (${res.payment.month} ${res.payment.year}).`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to record payment.';
      setErrorMessage(msg);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveSettingsWithConfirm = (newSettings: SchoolSettings) => {
    setConfirmation({
      isOpen: true,
      title: lang === 'km' ? 'រក្សាទុកការកំណត់?' : 'Save Center Settings?',
      message:
        lang === 'km'
          ? 'ការកំណត់ថ្មីនឹងត្រូវរក្សាទុកក្នុងប្រព័ន្ធ។'
          : 'Confirm saving the updated center tuition preferences.',
      details: [
        `${t.settings.schoolName}: ${newSettings.schoolName}`,
        `${t.settings.currency}: ${newSettings.currency}`,
        `${t.settings.defaultYear}: ${newSettings.academicYear}`,
        `${t.settings.defaultFee}: ${newSettings.defaultMonthlyFee}`,
      ],
      confirmLabel: lang === 'km' ? 'រក្សាទុក' : 'Save Settings',
      variant: 'primary',
      onConfirm: async () => {
        setIsSyncing(true);
        try {
          const res = await saveSettingsApi(newSettings);
          setSettings(res.settings);
          setSelectedYear(res.settings.academicYear);
          setLastSyncedAt(new Date().toLocaleTimeString());
          showToast(
            lang === 'km' ? 'បានរក្សាទុកការកំណត់។' : 'Settings saved.'
          );
        } catch (err) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Failed to save settings.'
          );
        } finally {
          setIsSyncing(false);
        }
      },
    });
  };

  const handleDeleteStudentAccount = (account: StudentAccountSummary) => {
    setConfirmation({
      isOpen: true,
      title: lang === 'km' ? 'លុបគណនីចូលរបស់សិស្ស?' : 'Delete Student Login?',
      message:
        lang === 'km'
          ? `លុបគណនី "${account.username}"? ប្រវត្តិការបង់ប្រាក់របស់សិស្សនៅរក្សាទុកដដែល។`
          : `Revoke login access for "${account.username}"? Tuition and payment records are preserved.`,
      confirmLabel: lang === 'km' ? 'លុបគណនី' : 'Remove Account',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteStudentAccountApi(account.id);
          setStudentAccounts((prev) => prev.filter((u) => u.id !== account.id));
          showToast(`Removed login account ${account.username}.`);
        } catch (err) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Failed to remove student account.'
          );
        }
      },
    });
  };

  const handleBatchImport = async (payload: {
    studentsToAdd: Student[];
    paymentsToAdd: Payment[];
  }) => {
    setIsSyncing(true);
    try {
      const stuRes = await createStudentsBatchApi(payload.studentsToAdd);
      const payRes = await createPaymentsBatchApi(payload.paymentsToAdd);
      setStudents((prev) => [...prev, ...stuRes.students]);
      setPayments((prev) => [...payRes.payments, ...prev]);
      setLastSyncedAt(new Date().toLocaleTimeString());
      showToast(
        `Imported ${stuRes.students.length} students and ${payRes.payments.length} payments.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to import Excel data.'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const existingClasses = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) {
      if (s.classGroup) set.add(s.classGroup);
    }
    return Array.from(set).sort();
  }, [students]);

  const availableYears = useMemo(
    () => getAvailableYears(payments, settings.academicYear),
    [payments, settings.academicYear]
  );

  const nextStudentId = useMemo(
    () => generateNextStudentId(students),
    [students]
  );

  const openRecordPayment = (studentId?: string, month?: MonthShort) => {
    setPaymentModalStudentId(studentId);
    setPaymentModalMonth(month);
    setPaymentModalOpen(true);
  };

  const navItems: Array<{
    id: NavigationPage;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'students', label: t.nav.students, icon: Users },
    { id: 'monthly-payments', label: t.nav.monthlyPayments, icon: CalendarDays },
    { id: 'payment-history', label: t.nav.paymentHistory, icon: History },
    { id: 'invoices', label: t.nav.invoices, icon: Receipt },
    { id: 'reports', label: t.nav.reports, icon: BarChart3 },
    {
      id: 'settings',
      label: lang === 'km' ? 'ការកំណត់ប្រព័ន្ធ' : 'System Settings',
      icon: Settings,
    },
  ];

  if (!authStatus) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        {authLoadError ? (
          <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm space-y-4">
            <img
              src={APP_LOGO_PATH}
              alt="Simpaz logo"
              className="mx-auto h-9 w-auto object-contain"
            />
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-900">
                {lang === 'km'
                  ? 'មិនអាចភ្ជាប់ទៅប្រព័ន្ធ Backend បានទេ'
                  : 'Backend Connection Error'}
              </h2>
              <p className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                {authLoadError}
              </p>
            </div>
            <button
              type="button"
              onClick={refreshAuthStatus}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {lang === 'km' ? 'ព្យាយាមម្ដងទៀត' : 'Retry Connection'}
            </button>
          </div>
        ) : (
          <div className="text-sm text-slate-500">{t.common.loadingSession}</div>
        )}
      </div>
    );
  }

  if (!authUser) {
    return (
      <AuthPortalView
        lang={lang}
        onChangeLang={handleLanguageChange}
        authStatus={authStatus}
        onAuthSuccess={handleAuthSuccess}
        onRefreshStatus={refreshAuthStatus}
      />
    );
  }

  const displayCenterName = getDisplayCenterName(settings.schoolName, lang);

  // Student Role Portal View
  if (authUser.role === 'student') {
    const linkedStudent =
      students.find((s) => s.studentId === authUser.studentId) ||
      students[0] ||
      null;

    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={APP_LOGO_PATH}
              alt="Simpaz logo"
              className="h-8 w-auto object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-slate-900">
                {displayCenterName}
              </p>
              <p className="text-[11px] text-slate-500">
                {t.studentPortal.welcome}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggle lang={lang} onChange={handleLanguageChange} />
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium tabular-nums text-slate-700"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {t.common.year} {y}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.common.signOut}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {isLoadingData ? (
            <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
          ) : (
            <StudentPortalPage
              lang={lang}
              authUser={authUser}
              student={linkedStudent}
              payments={payments}
              settings={settings}
              selectedYear={selectedYear}
            />
          )}
        </main>
      </div>
    );
  }

  // Admin Role Full Dashboard View
  return (
    <div className="min-h-screen bg-slate-50 flex">
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex min-h-16 items-center gap-2.5 border-b border-slate-200 px-4 py-3">
          <img
            src={APP_LOGO_PATH}
            alt="Simpaz logo"
            className="h-7 w-auto object-contain shrink-0"
          />
          <span className="line-clamp-2 text-xs font-bold leading-snug tracking-tight text-slate-900">
            {displayCenterName}
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-600'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-blue-600' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-blue-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              {authUser.username}
            </span>
            <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
              {t.portal.roleAdmin}
            </span>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-red-600 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{t.common.signOut}</span>
          </button>
        </div>
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col bg-white border-r border-slate-200">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={APP_LOGO_PATH}
                  alt="Simpaz logo"
                  className="h-7 w-auto object-contain shrink-0"
                />
                <span className="line-clamp-2 text-xs font-bold leading-snug text-slate-900">
                  {displayCenterName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label={t.common.close}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActivePage(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-blue-50 text-blue-600'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 truncate">
              <span className="hidden sm:inline font-medium text-slate-700">
                {t.tuitionManagement}
              </span>
              <span className="hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {navItems.find((n) => n.id === activePage)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggle lang={lang} onChange={handleLanguageChange} />

            <label className="sr-only" htmlFor="global-academic-year">
              {t.setup.academicYear}
            </label>
            <select
              id="global-academic-year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium tabular-nums text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {t.common.year} {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isLoadingData || isSyncing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              title={t.common.sync}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  isLoadingData || isSyncing ? 'animate-spin text-blue-600' : ''
                }`}
              />
              <span className="hidden sm:inline">
                {isSyncing ? t.common.syncing : t.common.sync}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openRecordPayment()}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <CreditCard className="h-3.5 w-3.5" />
              {t.common.recordPayment}
            </button>
          </div>
        </header>

        {errorMessage && (
          <div className="mx-4 mt-4 sm:mx-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-center justify-between gap-3 text-sm text-red-700">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="rounded p-1 hover:bg-red-100"
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {toastMessage && (
          <div className="fixed bottom-5 right-5 z-40 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 shadow-lg flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-emerald-600" />
            <span>{toastMessage}</span>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {isLoadingData ? (
            <div className="space-y-4">
              <div className="h-8 w-64 rounded-lg bg-slate-200/70 animate-pulse" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-28 rounded-xl border border-slate-200 bg-white animate-pulse"
                  />
                ))}
              </div>
              <div className="h-72 rounded-xl border border-slate-200 bg-white animate-pulse" />
            </div>
          ) : (
            <>
              {activePage === 'dashboard' && (
                <DashboardPage
                  lang={lang}
                  students={students}
                  payments={payments}
                  settings={settings}
                  selectedYear={selectedYear}
                  onNavigate={(p) => setActivePage(p)}
                  onOpenRecordPayment={openRecordPayment}
                />
              )}

              {activePage === 'students' && (
                <StudentsPage
                  lang={lang}
                  students={students}
                  currency={settings.currency}
                  onAddStudent={() => {
                    setEditingStudent(null);
                    setStudentModalOpen(true);
                  }}
                  onImportExcel={() => setImportModalOpen(true)}
                  onEditStudent={(stu) => {
                    setEditingStudent(stu);
                    setStudentModalOpen(true);
                  }}
                  onDeleteStudent={handleDeleteStudent}
                  onViewHistory={(stu) => setHistoryDrawerStudent(stu)}
                  onOpenInvoice={(stu) =>
                    setInvoiceModalState({
                      isOpen: true,
                      student: stu,
                      focusedPayment: null,
                      mode: 'year',
                    })
                  }
                />
              )}

              {activePage === 'monthly-payments' && (
                <MonthlyPaymentsPage
                  lang={lang}
                  students={students}
                  payments={payments}
                  selectedYear={selectedYear}
                  currency={settings.currency}
                  onSelectCell={(studentId, month) =>
                    openRecordPayment(studentId, month)
                  }
                  onViewStudentHistory={(stu) => setHistoryDrawerStudent(stu)}
                  onRecordPayment={() => openRecordPayment()}
                />
              )}

              {activePage === 'payment-history' && (
                <PaymentHistoryPage
                  lang={lang}
                  payments={payments}
                  students={students}
                  selectedYear={selectedYear}
                  availableYears={availableYears}
                  currency={settings.currency}
                  onRecordPayment={() => openRecordPayment()}
                  onOpenInvoice={(payment) => {
                    const stu =
                      students.find((s) => s.studentId === payment.studentId) ||
                      {
                        studentId: payment.studentId,
                        studentName: payment.studentName,
                        gender: 'Male',
                        phone: '',
                        classGroup: 'General',
                        monthlyFee: settings.defaultMonthlyFee,
                        registrationDate: payment.paymentDate,
                        status: 'Active',
                        notes: '',
                      };
                    setInvoiceModalState({
                      isOpen: true,
                      student: stu,
                      focusedPayment: payment,
                      mode: 'month',
                    });
                  }}
                />
              )}

              {activePage === 'invoices' && (
                <InvoicesPage
                  lang={lang}
                  students={students}
                  payments={payments}
                  settings={settings}
                  selectedYear={selectedYear}
                  availableYears={availableYears}
                />
              )}

              {activePage === 'reports' && (
                <ReportsPage
                  lang={lang}
                  students={students}
                  payments={payments}
                  settings={settings}
                  selectedYear={selectedYear}
                  availableYears={availableYears}
                />
              )}

              {activePage === 'settings' && (
                <SettingsPage
                  lang={lang}
                  username={authUser.username}
                  authStatus={authStatus}
                  studentAccounts={studentAccounts}
                  settings={settings}
                  lastSyncedAt={lastSyncedAt}
                  onSaveSettings={handleSaveSettingsWithConfirm}
                  onImportExcel={() => setImportModalOpen(true)}
                  onRefreshFromBackend={handleRefresh}
                  onDeleteStudentAccount={handleDeleteStudentAccount}
                  onSignOut={handleSignOut}
                />
              )}
            </>
          )}
        </main>
      </div>

      <StudentFormModal
        lang={lang}
        isOpen={studentModalOpen}
        editingStudent={editingStudent}
        nextStudentId={nextStudentId}
        defaultMonthlyFee={settings.defaultMonthlyFee}
        existingClasses={existingClasses}
        onClose={() => {
          setStudentModalOpen(false);
          setEditingStudent(null);
        }}
        onSubmit={handleSaveStudent}
      />

      <RecordPaymentModal
        lang={lang}
        isOpen={paymentModalOpen}
        students={students}
        payments={payments}
        currency={settings.currency}
        initialStudentId={paymentModalStudentId}
        initialMonth={paymentModalMonth}
        initialYear={selectedYear}
        onClose={() => setPaymentModalOpen(false)}
        onSubmit={handleRecordPayment}
      />

      <StudentHistoryDrawer
        lang={lang}
        student={historyDrawerStudent}
        payments={payments}
        selectedYear={selectedYear}
        currency={settings.currency}
        onClose={() => setHistoryDrawerStudent(null)}
        onRecordPayment={(stuId, month) => {
          openRecordPayment(stuId, month);
        }}
        onOpenInvoice={(stu, focusedPayment) =>
          setInvoiceModalState({
            isOpen: true,
            student: stu,
            focusedPayment: focusedPayment || null,
            mode: focusedPayment ? 'month' : 'year',
          })
        }
      />

      <ConfirmationModal
        lang={lang}
        state={confirmation}
        onClose={() => setConfirmation(null)}
      />

      <ExcelImportModal
        lang={lang}
        isOpen={importModalOpen}
        existingStudents={students}
        existingPayments={payments}
        settings={settings}
        selectedYear={selectedYear}
        onClose={() => setImportModalOpen(false)}
        onImportConfirm={handleBatchImport}
      />

      <StudentInvoiceModal
        lang={lang}
        isOpen={invoiceModalState.isOpen}
        student={invoiceModalState.student}
        payments={payments}
        settings={settings}
        year={selectedYear}
        initialMode={invoiceModalState.mode}
        focusedPayment={invoiceModalState.focusedPayment}
        onClose={() =>
          setInvoiceModalState({
            isOpen: false,
            student: null,
            focusedPayment: null,
            mode: 'month',
          })
        }
      />
    </div>
  );
}
