import type {
  MonthShort,
  Payment,
  PaymentMethod,
  SchoolSettings,
  Student,
} from '../types/tuition';

export type UserRole = 'admin' | 'student';

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  studentId: string | null;
  phone: string;
  telegramUsername?: string;
  phoneVerified: boolean;
}

export interface AuthStatusResponse {
  adminClaimed: boolean;
  adminEnvConfigured: boolean;
  telegramConfigured: boolean;
  telegramBotUsername: string;
  databaseMode: 'postgresql' | 'local';
  postgresError?: string | null;
}

export interface TelegramQrSessionResponse {
  token: string;
  botUsername: string;
  telegramUrl: string;
  qrDataUrl: string;
  expiresAt: string;
  configured: boolean;
}

export interface TelegramSessionStatusResponse {
  status: 'pending' | 'verified' | 'expired' | 'consumed' | 'not_found';
  phone?: string;
  telegramUsername?: string;
  firstName?: string;
}

export interface StudentAccountSummary {
  id: number;
  username: string;
  role: 'student';
  studentId: string | null;
  phone: string;
  telegramUsername: string;
  phoneVerified: boolean;
  createdAt: string;
}

// Keep session token strictly in memory (never in localStorage or sessionStorage)
let inMemoryToken: string | null = null;

export function setBackendToken(token: string | null): void {
  inMemoryToken = token;
}

export function getBackendToken(): string | null {
  return inMemoryToken;
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  const res = await fetch(path, {
    ...options,
    headers,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function fetchAuthStatus(): Promise<AuthStatusResponse> {
  return apiFetch<AuthStatusResponse>('/api/auth/status');
}

export async function claimInitialAdmin(
  username: string,
  password: string
): Promise<{ token: string; user: AuthUser }> {
  const res = await apiFetch<{ token: string; user: AuthUser }>(
    '/api/auth/admin/claim',
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }
  );
  setBackendToken(res.token);
  return res;
}

export async function loginWithPassword(
  username: string,
  password: string
): Promise<{ token: string; user: AuthUser }> {
  const res = await apiFetch<{ token: string; user: AuthUser }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }
  );
  setBackendToken(res.token);
  return res;
}

export async function loginGoogleAdmin(
  idToken: string
): Promise<{ token: string; user: AuthUser }> {
  const res = await apiFetch<{ token: string; user: AuthUser }>(
    '/api/auth/google-admin',
    {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    }
  );
  setBackendToken(res.token);
  return res;
}

export async function registerStudentAccount(payload: {
  verificationToken: string;
  username: string;
  password: string;
  fullName: string;
  classGroup: string;
  gender: 'Male' | 'Female' | 'Other';
}): Promise<{ token: string; user: AuthUser }> {
  const res = await apiFetch<{ token: string; user: AuthUser }>(
    '/api/auth/register-student',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  setBackendToken(res.token);
  return res;
}

export function createTelegramQrSession(): Promise<TelegramQrSessionResponse> {
  return apiFetch<TelegramQrSessionResponse>('/api/telegram/session', {
    method: 'POST',
  });
}

export function checkTelegramQrStatus(
  token: string
): Promise<TelegramSessionStatusResponse> {
  return apiFetch<TelegramSessionStatusResponse>(
    `/api/telegram/session/${encodeURIComponent(token)}`
  );
}

export function fetchTuitionBootstrap(): Promise<{
  students: Student[];
  payments: Payment[];
  settings: SchoolSettings;
  databaseMode: 'postgresql' | 'local';
}> {
  return apiFetch('/api/bootstrap');
}

export function createStudentApi(
  student: Omit<Student, 'rowNumber'>
): Promise<{ student: Student }> {
  return apiFetch('/api/students', {
    method: 'POST',
    body: JSON.stringify(student),
  });
}

export function createStudentsBatchApi(
  students: Student[]
): Promise<{ students: Student[] }> {
  return apiFetch('/api/students/batch', {
    method: 'POST',
    body: JSON.stringify({ students }),
  });
}

export function updateStudentApi(
  student: Student
): Promise<{ student: Student }> {
  return apiFetch(`/api/students/${encodeURIComponent(student.studentId)}`, {
    method: 'PUT',
    body: JSON.stringify(student),
  });
}

export function deleteStudentApi(studentId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/students/${encodeURIComponent(studentId)}`, {
    method: 'DELETE',
  });
}

export function createPaymentApi(payload: {
  studentId: string;
  studentName: string;
  month: MonthShort;
  year: number;
  amountPaid: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  notes: string;
}): Promise<{ payment: Payment }> {
  return apiFetch('/api/payments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createPaymentsBatchApi(
  payments: Payment[]
): Promise<{ payments: Payment[] }> {
  return apiFetch('/api/payments/batch', {
    method: 'POST',
    body: JSON.stringify({ payments }),
  });
}

export function saveSettingsApi(
  settings: SchoolSettings
): Promise<{ settings: SchoolSettings }> {
  return apiFetch('/api/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}

export function listStudentAccountsApi(): Promise<{
  users: StudentAccountSummary[];
}> {
  return apiFetch('/api/auth/student-accounts');
}

export function deleteStudentAccountApi(id: number): Promise<{ ok: boolean }> {
  return apiFetch(`/api/auth/student-accounts/${id}`, {
    method: 'DELETE',
  });
}
