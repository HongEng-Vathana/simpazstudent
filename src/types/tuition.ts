export type NavigationPage =
  | 'dashboard'
  | 'students'
  | 'monthly-payments'
  | 'payment-history'
  | 'invoices'
  | 'reports'
  | 'settings';

export type StudentStatus = 'Active' | 'Inactive';
export type Gender = 'Male' | 'Female' | 'Other';
export type PaymentMethod = 'Cash' | 'Bank Transfer' | 'ABA';
export type MonthPaymentStatus = 'Paid' | 'Partial' | 'Unpaid';

export const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const FULL_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export type MonthShort = (typeof MONTHS)[number];

export interface Student {
  studentId: string;
  studentName: string;
  gender: Gender;
  phone: string;
  classGroup: string;
  monthlyFee: number;
  registrationDate: string;
  status: StudentStatus;
  notes: string;
  rowNumber?: number;
}

export interface Payment {
  paymentId: string;
  studentId: string;
  studentName: string;
  month: MonthShort;
  year: number;
  amountPaid: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  notes: string;
  rowNumber?: number;
}

export interface MonthlySummaryRow {
  studentId: string;
  studentName: string;
  year: number;
  months: Record<MonthShort, number>;
  totalPaid: number;
  totalExpected: number;
  balance: number;
}

export interface SchoolSettings {
  schoolName: string;
  currency: string;
  academicYear: number;
  defaultMonthlyFee: number;
}

export interface MonthCellSummary {
  month: MonthShort;
  monthIndex: number;
  paid: number;
  expected: number;
  remaining: number;
  status: MonthPaymentStatus;
  transactions: Payment[];
}

export interface StudentYearSummary {
  student: Student;
  year: number;
  monthlyCells: Record<MonthShort, MonthCellSummary>;
  totalPaid: number;
  totalExpected: number;
  balance: number;
  paidMonthsCount: number;
  partialMonthsCount: number;
  unpaidMonthsCount: number;
}

export interface GoogleSpreadsheetFile {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface ConfirmationState {
  isOpen: boolean;
  title: string;
  message: string;
  details?: string[];
  confirmLabel: string;
  variant: 'primary' | 'danger';
  onConfirm: () => Promise<void> | void;
}
