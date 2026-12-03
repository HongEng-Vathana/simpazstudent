import type {
  Gender,
  MonthShort,
  PaymentMethod,
  SchoolSettings,
  StudentStatus,
} from '../../src/types/tuition.ts';

export type UserRole = 'admin' | 'student';

export interface DbUser {
  id: number;
  username: string;
  passwordHash: string;
  role: UserRole;
  studentId: string | null;
  phone: string;
  telegramChatId: string;
  telegramUsername: string;
  phoneVerified: boolean;
  createdAt: string;
}

export interface PublicUser {
  id: number;
  username: string;
  role: UserRole;
  studentId: string | null;
  phone: string;
  telegramUsername: string;
  phoneVerified: boolean;
  createdAt: string;
}

export interface TelegramVerificationRecord {
  token: string;
  phone: string;
  telegramChatId: string;
  telegramUsername: string;
  firstName: string;
  verified: boolean;
  consumed: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface StudentInput {
  studentId: string;
  studentName: string;
  gender: Gender;
  phone: string;
  classGroup: string;
  monthlyFee: number;
  registrationDate: string;
  status: StudentStatus;
  notes: string;
}

export interface PaymentInput {
  paymentId: string;
  studentId: string;
  studentName: string;
  month: MonthShort;
  year: number;
  amountPaid: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  notes: string;
}

export type SettingsRecord = SchoolSettings;
