import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool, type PoolConfig } from 'pg';
import type { Payment, SchoolSettings, Student } from '../../src/types/tuition.ts';
import { normalizePhone } from '../security/crypto.ts';
import type {
  DbUser,
  PaymentInput,
  PublicUser,
  StudentInput,
  TelegramVerificationRecord,
} from './types.ts';

export interface TuitionRepository {
  readonly mode: 'postgresql' | 'local';
  hasAdminUser(): Promise<boolean>;
  findUserByUsername(username: string): Promise<DbUser | null>;
  findUserById(id: number): Promise<DbUser | null>;
  listStudentUsers(): Promise<PublicUser[]>;
  deleteStudentUser(id: number): Promise<boolean>;
  createUser(input: {
    username: string;
    passwordHash: string;
    role: 'admin' | 'student';
    studentId: string | null;
    phone: string;
    telegramChatId: string;
    telegramUsername: string;
    phoneVerified: boolean;
  }): Promise<DbUser>;

  createTelegramVerification(
    token: string,
    expiresAtIso: string
  ): Promise<TelegramVerificationRecord>;
  getTelegramVerification(
    token: string
  ): Promise<TelegramVerificationRecord | null>;
  markTelegramVerified(input: {
    token: string;
    phone: string;
    telegramChatId: string;
    telegramUsername: string;
    firstName: string;
  }): Promise<TelegramVerificationRecord | null>;
  consumeTelegramVerification(token: string): Promise<void>;

  listStudents(): Promise<Student[]>;
  getStudentById(studentId: string): Promise<Student | null>;
  findStudentByPhone(phone: string): Promise<Student | null>;
  createStudent(student: StudentInput): Promise<Student>;
  createStudentsBatch(studentsList: StudentInput[]): Promise<Student[]>;
  updateStudent(student: StudentInput): Promise<Student | null>;
  deleteStudent(studentId: string): Promise<boolean>;

  listPayments(studentIdFilter?: string): Promise<Payment[]>;
  createPayment(payment: PaymentInput): Promise<Payment>;
  createPaymentsBatch(paymentsList: PaymentInput[]): Promise<Payment[]>;

  getSettings(): Promise<SchoolSettings>;
  saveSettings(settings: SchoolSettings): Promise<SchoolSettings>;
}

const DEFAULT_SETTINGS: SchoolSettings = {
  schoolName: 'Professional AI Training And Software Development Center',
  currency: 'USD',
  academicYear: new Date().getFullYear(),
  defaultMonthlyFee: 50,
};

function toPublicUser(u: DbUser): PublicUser {
  return {
    id: u.id,
    username: u.username,
    role: u.role,
    studentId: u.studentId,
    phone: u.phone,
    telegramUsername: u.telegramUsername,
    phoneVerified: u.phoneVerified,
    createdAt: u.createdAt,
  };
}

function isLocalHostname(host: string): boolean {
  const h = host.trim().toLowerCase();
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h.startsWith('/')
  );
}

function isPostgresConfigured(): boolean {
  if (process.env.DATABASE_URL?.trim()) {
    return true;
  }
  const pgHost = process.env.PGHOST?.trim() || '';
  if (pgHost.startsWith('postgres://') || pgHost.startsWith('postgresql://')) {
    return true;
  }
  return Boolean(
    pgHost &&
      process.env.PGUSER?.trim() &&
      process.env.PGDATABASE?.trim()
  );
}

function buildPostgresPoolConfig(): PoolConfig {
  const rawHost = process.env.PGHOST?.trim() || '';
  const connUrl =
    process.env.DATABASE_URL?.trim() ||
    (rawHost.startsWith('postgres://') || rawHost.startsWith('postgresql://')
      ? rawHost
      : '');
  const pgSslFlag = process.env.PGSSL?.trim().toLowerCase();

  if (connUrl) {
    let parsedHost = '';
    let sslDisabledInUrl = false;
    try {
      const u = new URL(connUrl);
      parsedHost = u.hostname;
      sslDisabledInUrl = u.searchParams.get('sslmode') === 'disable';
    } catch {
      // Fallback to pg's own URL parser
    }
    const useSsl =
      pgSslFlag === 'false' || sslDisabledInUrl
        ? false
        : pgSslFlag === 'true' || (parsedHost ? !isLocalHostname(parsedHost) : true);

    return {
      connectionString: connUrl,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
      max: 10,
      connectionTimeoutMillis: 10000,
    };
  }

  let host = rawHost
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '');
  let port = Number(process.env.PGPORT?.trim() || 5432);

  // Handle accidental host:port in PGHOST
  const colonIdx = host.lastIndexOf(':');
  if (colonIdx > 0 && !host.includes('[')) {
    const maybePort = Number(host.slice(colonIdx + 1));
    if (Number.isFinite(maybePort) && maybePort > 0) {
      host = host.slice(0, colonIdx);
      if (!process.env.PGPORT?.trim()) {
        port = maybePort;
      }
    }
  }

  const useSsl =
    pgSslFlag === 'false'
      ? false
      : pgSslFlag === 'true' || !isLocalHostname(host);

  return {
    host,
    port,
    user: process.env.PGUSER?.trim(),
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE?.trim(),
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    max: 10,
    connectionTimeoutMillis: 10000,
  };
}

function resolveSchemaSqlPath(): string {
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const localSchema = path.join(moduleDir, 'schema.sql');
  if (fs.existsSync(localSchema)) {
    return localSchema;
  }
  return path.resolve(process.cwd(), 'server', 'db', 'schema.sql');
}

export function formatDatabaseError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message.toLowerCase() : '';

  if (code === '28P01' || code === '28000') {
    return 'PostgreSQL authentication failed. Check PGUSER and PGPASSWORD.';
  }
  if (code === '3D000') {
    return 'PostgreSQL database does not exist. Check PGDATABASE.';
  }
  if (msg.includes('ssl') || msg.includes('pg_hba.conf')) {
    return 'PostgreSQL requires SSL encryption. Set PGSSL=true in Secrets.';
  }
  if (
    code === 'ENOTFOUND' ||
    code === 'ECONNREFUSED' ||
    code === 'ETIMEDOUT' ||
    code === 'EAI_AGAIN'
  ) {
    return `Could not reach PostgreSQL server (${code}). Check PGHOST and PGPORT.`;
  }
  return code
    ? `PostgreSQL connection failed (${code}).`
    : 'PostgreSQL connection failed.';
}

class PostgresRepository implements TuitionRepository {
  readonly mode = 'postgresql' as const;
  private pool: Pool;
  private schemaReadyPromise: Promise<void> | null = null;

  constructor() {
    this.pool = new Pool(buildPostgresPoolConfig());
    this.pool.on('error', (err) => {
      console.error('PostgreSQL pool error:', err.message);
    });
  }

  private async ensureSchema(): Promise<void> {
    if (!this.schemaReadyPromise) {
      this.schemaReadyPromise = (async () => {
        const schemaPath = resolveSchemaSqlPath();
        const sqlText = fs.readFileSync(schemaPath, 'utf8');
        const statements = sqlText
          .split(/;\s*(?:\r?\n|$)/)
          .map((s) =>
            s
              .split(/\r?\n/)
              .filter((line) => !line.trim().startsWith('--'))
              .join('\n')
              .trim()
          )
          .filter(Boolean);

        for (const stmt of statements) {
          await this.pool.query(stmt);
        }

        await this.pool.query(
          `INSERT INTO settings (id, school_name, currency, academic_year, default_monthly_fee)
           VALUES (1, $1, $2, $3, $4)
           ON CONFLICT (id) DO NOTHING`,
          [
            DEFAULT_SETTINGS.schoolName,
            DEFAULT_SETTINGS.currency,
            DEFAULT_SETTINGS.academicYear,
            DEFAULT_SETTINGS.defaultMonthlyFee,
          ]
        );
      })().catch((err) => {
        this.schemaReadyPromise = null;
        throw err;
      });
    }
    return this.schemaReadyPromise;
  }

  async hasAdminUser(): Promise<boolean> {
    await this.ensureSchema();
    const res = await this.pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM users WHERE role = 'admin'`
    );
    return Number(res.rows[0]?.count || '0') > 0;
  }

  async findUserByUsername(username: string): Promise<DbUser | null> {
    await this.ensureSchema();
    const res = await this.pool.query(
      `SELECT id, username, password_hash, role, student_id, phone, telegram_chat_id, telegram_username, phone_verified, created_at
       FROM users WHERE LOWER(username) = LOWER($1) LIMIT 1`,
      [username.trim()]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: Number(row.id),
      username: String(row.username),
      passwordHash: String(row.password_hash),
      role: row.role === 'admin' ? 'admin' : 'student',
      studentId: row.student_id ? String(row.student_id) : null,
      phone: String(row.phone || ''),
      telegramChatId: String(row.telegram_chat_id || ''),
      telegramUsername: String(row.telegram_username || ''),
      phoneVerified: Boolean(row.phone_verified),
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  async findUserById(id: number): Promise<DbUser | null> {
    await this.ensureSchema();
    const res = await this.pool.query(
      `SELECT id, username, password_hash, role, student_id, phone, telegram_chat_id, telegram_username, phone_verified, created_at
       FROM users WHERE id = $1 LIMIT 1`,
      [id]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: Number(row.id),
      username: String(row.username),
      passwordHash: String(row.password_hash),
      role: row.role === 'admin' ? 'admin' : 'student',
      studentId: row.student_id ? String(row.student_id) : null,
      phone: String(row.phone || ''),
      telegramChatId: String(row.telegram_chat_id || ''),
      telegramUsername: String(row.telegram_username || ''),
      phoneVerified: Boolean(row.phone_verified),
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  async listStudentUsers(): Promise<PublicUser[]> {
    await this.ensureSchema();
    const res = await this.pool.query(
      `SELECT id, username, role, student_id, phone, telegram_username, phone_verified, created_at
       FROM users WHERE role = 'student' ORDER BY created_at DESC`
    );
    return res.rows.map((row) => ({
      id: Number(row.id),
      username: String(row.username),
      role: 'student',
      studentId: row.student_id ? String(row.student_id) : null,
      phone: String(row.phone || ''),
      telegramUsername: String(row.telegram_username || ''),
      phoneVerified: Boolean(row.phone_verified),
      createdAt: new Date(row.created_at).toISOString(),
    }));
  }

  async deleteStudentUser(id: number): Promise<boolean> {
    await this.ensureSchema();
    const res = await this.pool.query(
      `DELETE FROM users WHERE id = $1 AND role = 'student'`,
      [id]
    );
    return (res.rowCount || 0) > 0;
  }

  async createUser(input: {
    username: string;
    passwordHash: string;
    role: 'admin' | 'student';
    studentId: string | null;
    phone: string;
    telegramChatId: string;
    telegramUsername: string;
    phoneVerified: boolean;
  }): Promise<DbUser> {
    await this.ensureSchema();
    const res = await this.pool.query(
      `INSERT INTO users (username, password_hash, role, student_id, phone, telegram_chat_id, telegram_username, phone_verified)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, username, password_hash, role, student_id, phone, telegram_chat_id, telegram_username, phone_verified, created_at`,
      [
        input.username.trim(),
        input.passwordHash,
        input.role,
        input.studentId,
        input.phone,
        input.telegramChatId,
        input.telegramUsername,
        input.phoneVerified,
      ]
    );
    const row = res.rows[0];
    return {
      id: Number(row.id),
      username: String(row.username),
      passwordHash: String(row.password_hash),
      role: row.role === 'admin' ? 'admin' : 'student',
      studentId: row.student_id ? String(row.student_id) : null,
      phone: String(row.phone || ''),
      telegramChatId: String(row.telegram_chat_id || ''),
      telegramUsername: String(row.telegram_username || ''),
      phoneVerified: Boolean(row.phone_verified),
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  async createTelegramVerification(
    token: string,
    expiresAtIso: string
  ): Promise<TelegramVerificationRecord> {
    await this.ensureSchema();
    const res = await this.pool.query(
      `INSERT INTO telegram_verifications (token, expires_at)
       VALUES ($1, $2)
       RETURNING token, phone, telegram_chat_id, telegram_username, first_name, verified, consumed, expires_at, created_at`,
      [token, expiresAtIso]
    );
    const row = res.rows[0];
    return {
      token: String(row.token),
      phone: String(row.phone || ''),
      telegramChatId: String(row.telegram_chat_id || ''),
      telegramUsername: String(row.telegram_username || ''),
      firstName: String(row.first_name || ''),
      verified: Boolean(row.verified),
      consumed: Boolean(row.consumed),
      expiresAt: new Date(row.expires_at).toISOString(),
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  async getTelegramVerification(
    token: string
  ): Promise<TelegramVerificationRecord | null> {
    await this.ensureSchema();
    const res = await this.pool.query(
      `SELECT token, phone, telegram_chat_id, telegram_username, first_name, verified, consumed, expires_at, created_at
       FROM telegram_verifications WHERE token = $1 LIMIT 1`,
      [token]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      token: String(row.token),
      phone: String(row.phone || ''),
      telegramChatId: String(row.telegram_chat_id || ''),
      telegramUsername: String(row.telegram_username || ''),
      firstName: String(row.first_name || ''),
      verified: Boolean(row.verified),
      consumed: Boolean(row.consumed),
      expiresAt: new Date(row.expires_at).toISOString(),
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  async markTelegramVerified(input: {
    token: string;
    phone: string;
    telegramChatId: string;
    telegramUsername: string;
    firstName: string;
  }): Promise<TelegramVerificationRecord | null> {
    await this.ensureSchema();
    const res = await this.pool.query(
      `UPDATE telegram_verifications
       SET phone = $2, telegram_chat_id = $3, telegram_username = $4, first_name = $5, verified = TRUE
       WHERE token = $1 AND consumed = FALSE AND expires_at > NOW()
       RETURNING token, phone, telegram_chat_id, telegram_username, first_name, verified, consumed, expires_at, created_at`,
      [
        input.token,
        input.phone,
        input.telegramChatId,
        input.telegramUsername,
        input.firstName,
      ]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      token: String(row.token),
      phone: String(row.phone || ''),
      telegramChatId: String(row.telegram_chat_id || ''),
      telegramUsername: String(row.telegram_username || ''),
      firstName: String(row.first_name || ''),
      verified: Boolean(row.verified),
      consumed: Boolean(row.consumed),
      expiresAt: new Date(row.expires_at).toISOString(),
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  async consumeTelegramVerification(token: string): Promise<void> {
    await this.ensureSchema();
    await this.pool.query(
      `UPDATE telegram_verifications SET consumed = TRUE WHERE token = $1`,
      [token]
    );
  }

  async listStudents(): Promise<Student[]> {
    await this.ensureSchema();
    const res = await this.pool.query(
      `SELECT student_id, student_name, gender, phone, class_group, monthly_fee, registration_date, status, notes
       FROM students ORDER BY student_id ASC`
    );
    return res.rows.map((row) => ({
      studentId: String(row.student_id),
      studentName: String(row.student_name),
      gender: row.gender,
      phone: String(row.phone || ''),
      classGroup: String(row.class_group),
      monthlyFee: Number(row.monthly_fee),
      registrationDate: String(row.registration_date),
      status: row.status,
      notes: String(row.notes || ''),
    }));
  }

  async getStudentById(studentId: string): Promise<Student | null> {
    await this.ensureSchema();
    const res = await this.pool.query(
      `SELECT student_id, student_name, gender, phone, class_group, monthly_fee, registration_date, status, notes
       FROM students WHERE student_id = $1 LIMIT 1`,
      [studentId]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      studentId: String(row.student_id),
      studentName: String(row.student_name),
      gender: row.gender,
      phone: String(row.phone || ''),
      classGroup: String(row.class_group),
      monthlyFee: Number(row.monthly_fee),
      registrationDate: String(row.registration_date),
      status: row.status,
      notes: String(row.notes || ''),
    };
  }

  async findStudentByPhone(phone: string): Promise<Student | null> {
    const target = normalizePhone(phone);
    if (!target) return null;
    const all = await this.listStudents();
    return all.find((s) => normalizePhone(s.phone) === target) || null;
  }

  async createStudent(student: StudentInput): Promise<Student> {
    await this.ensureSchema();
    await this.pool.query(
      `INSERT INTO students (student_id, student_name, gender, phone, class_group, monthly_fee, registration_date, status, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        student.studentId,
        student.studentName,
        student.gender,
        student.phone,
        student.classGroup,
        student.monthlyFee,
        student.registrationDate,
        student.status,
        student.notes,
      ]
    );
    return { ...student };
  }

  async createStudentsBatch(studentsList: StudentInput[]): Promise<Student[]> {
    const created: Student[] = [];
    for (const s of studentsList) {
      await this.ensureSchema();
      await this.pool.query(
        `INSERT INTO students (student_id, student_name, gender, phone, class_group, monthly_fee, registration_date, status, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (student_id) DO NOTHING`,
        [
          s.studentId,
          s.studentName,
          s.gender,
          s.phone,
          s.classGroup,
          s.monthlyFee,
          s.registrationDate,
          s.status,
          s.notes,
        ]
      );
      created.push({ ...s });
    }
    return created;
  }

  async updateStudent(student: StudentInput): Promise<Student | null> {
    await this.ensureSchema();
    const res = await this.pool.query(
      `UPDATE students
       SET student_name = $2, gender = $3, phone = $4, class_group = $5, monthly_fee = $6, registration_date = $7, status = $8, notes = $9, updated_at = NOW()
       WHERE student_id = $1`,
      [
        student.studentId,
        student.studentName,
        student.gender,
        student.phone,
        student.classGroup,
        student.monthlyFee,
        student.registrationDate,
        student.status,
        student.notes,
      ]
    );
    if ((res.rowCount || 0) === 0) return null;
    return { ...student };
  }

  async deleteStudent(studentId: string): Promise<boolean> {
    await this.ensureSchema();
    const res = await this.pool.query(
      `DELETE FROM students WHERE student_id = $1`,
      [studentId]
    );
    return (res.rowCount || 0) > 0;
  }

  async listPayments(studentIdFilter?: string): Promise<Payment[]> {
    await this.ensureSchema();
    const res = studentIdFilter
      ? await this.pool.query(
          `SELECT payment_id, student_id, student_name, month, year, amount_paid, payment_date, payment_method, notes
           FROM payments WHERE student_id = $1 ORDER BY payment_date DESC, payment_id DESC`,
          [studentIdFilter]
        )
      : await this.pool.query(
          `SELECT payment_id, student_id, student_name, month, year, amount_paid, payment_date, payment_method, notes
           FROM payments ORDER BY payment_date DESC, payment_id DESC`
        );
    return res.rows.map((row) => ({
      paymentId: String(row.payment_id),
      studentId: String(row.student_id),
      studentName: String(row.student_name),
      month: row.month,
      year: Number(row.year),
      amountPaid: Number(row.amount_paid),
      paymentDate: String(row.payment_date),
      paymentMethod: row.payment_method,
      notes: String(row.notes || ''),
    }));
  }

  async createPayment(payment: PaymentInput): Promise<Payment> {
    await this.ensureSchema();
    await this.pool.query(
      `INSERT INTO payments (payment_id, student_id, student_name, month, year, amount_paid, payment_date, payment_method, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        payment.paymentId,
        payment.studentId,
        payment.studentName,
        payment.month,
        payment.year,
        payment.amountPaid,
        payment.paymentDate,
        payment.paymentMethod,
        payment.notes,
      ]
    );
    return { ...payment };
  }

  async createPaymentsBatch(paymentsList: PaymentInput[]): Promise<Payment[]> {
    const created: Payment[] = [];
    for (const p of paymentsList) {
      await this.ensureSchema();
      await this.pool.query(
        `INSERT INTO payments (payment_id, student_id, student_name, month, year, amount_paid, payment_date, payment_method, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (payment_id) DO NOTHING`,
        [
          p.paymentId,
          p.studentId,
          p.studentName,
          p.month,
          p.year,
          p.amountPaid,
          p.paymentDate,
          p.paymentMethod,
          p.notes,
        ]
      );
      created.push({ ...p });
    }
    return created;
  }

  async getSettings(): Promise<SchoolSettings> {
    await this.ensureSchema();
    const res = await this.pool.query(
      `SELECT school_name, currency, academic_year, default_monthly_fee FROM settings WHERE id = 1 LIMIT 1`
    );
    const row = res.rows[0];
    if (!row) return { ...DEFAULT_SETTINGS };
    return {
      schoolName: String(row.school_name),
      currency: String(row.currency),
      academicYear: Number(row.academic_year),
      defaultMonthlyFee: Number(row.default_monthly_fee),
    };
  }

  async saveSettings(settings: SchoolSettings): Promise<SchoolSettings> {
    await this.ensureSchema();
    await this.pool.query(
      `INSERT INTO settings (id, school_name, currency, academic_year, default_monthly_fee, updated_at)
       VALUES (1, $1, $2, $3, $4, NOW())
       ON CONFLICT (id) DO UPDATE
       SET school_name = EXCLUDED.school_name,
           currency = EXCLUDED.currency,
           academic_year = EXCLUDED.academic_year,
           default_monthly_fee = EXCLUDED.default_monthly_fee,
           updated_at = NOW()`,
      [
        settings.schoolName,
        settings.currency,
        settings.academicYear,
        settings.defaultMonthlyFee,
      ]
    );
    return { ...settings };
  }
}

interface LocalDbData {
  nextUserId: number;
  users: DbUser[];
  telegramVerifications: TelegramVerificationRecord[];
  students: Student[];
  payments: Payment[];
  settings: SchoolSettings;
}

class FileStoreRepository implements TuitionRepository {
  readonly mode = 'local' as const;
  private filePath: string;

  constructor() {
    this.filePath = path.resolve(process.cwd(), '.data', 'tuition-db.json');
  }

  private readStore(): LocalDbData {
    try {
      if (!fs.existsSync(this.filePath)) {
        return {
          nextUserId: 1,
          users: [],
          telegramVerifications: [],
          students: [],
          payments: [],
          settings: { ...DEFAULT_SETTINGS },
        };
      }
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LocalDbData>;
      return {
        nextUserId: parsed.nextUserId || 1,
        users: Array.isArray(parsed.users) ? parsed.users : [],
        telegramVerifications: Array.isArray(parsed.telegramVerifications)
          ? parsed.telegramVerifications
          : [],
        students: Array.isArray(parsed.students) ? parsed.students : [],
        payments: Array.isArray(parsed.payments) ? parsed.payments : [],
        settings: parsed.settings || { ...DEFAULT_SETTINGS },
      };
    } catch {
      return {
        nextUserId: 1,
        users: [],
        telegramVerifications: [],
        students: [],
        payments: [],
        settings: { ...DEFAULT_SETTINGS },
      };
    }
  }

  private writeStore(data: LocalDbData): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  async hasAdminUser(): Promise<boolean> {
    return this.readStore().users.some((u) => u.role === 'admin');
  }

  async findUserByUsername(username: string): Promise<DbUser | null> {
    const target = username.trim().toLowerCase();
    return (
      this.readStore().users.find(
        (u) => u.username.toLowerCase() === target
      ) || null
    );
  }

  async findUserById(id: number): Promise<DbUser | null> {
    return this.readStore().users.find((u) => u.id === id) || null;
  }

  async listStudentUsers(): Promise<PublicUser[]> {
    return this.readStore()
      .users.filter((u) => u.role === 'student')
      .map(toPublicUser);
  }

  async deleteStudentUser(id: number): Promise<boolean> {
    const store = this.readStore();
    const before = store.users.length;
    store.users = store.users.filter(
      (u) => !(u.id === id && u.role === 'student')
    );
    if (store.users.length === before) return false;
    this.writeStore(store);
    return true;
  }

  async createUser(input: {
    username: string;
    passwordHash: string;
    role: 'admin' | 'student';
    studentId: string | null;
    phone: string;
    telegramChatId: string;
    telegramUsername: string;
    phoneVerified: boolean;
  }): Promise<DbUser> {
    const store = this.readStore();
    if (
      store.users.some(
        (u) => u.username.toLowerCase() === input.username.trim().toLowerCase()
      )
    ) {
      throw new Error('Username already exists.');
    }
    const user: DbUser = {
      id: store.nextUserId++,
      username: input.username.trim(),
      passwordHash: input.passwordHash,
      role: input.role,
      studentId: input.studentId,
      phone: input.phone,
      telegramChatId: input.telegramChatId,
      telegramUsername: input.telegramUsername,
      phoneVerified: input.phoneVerified,
      createdAt: new Date().toISOString(),
    };
    store.users.push(user);
    this.writeStore(store);
    return user;
  }

  async createTelegramVerification(
    token: string,
    expiresAtIso: string
  ): Promise<TelegramVerificationRecord> {
    const store = this.readStore();
    const rec: TelegramVerificationRecord = {
      token,
      phone: '',
      telegramChatId: '',
      telegramUsername: '',
      firstName: '',
      verified: false,
      consumed: false,
      expiresAt: expiresAtIso,
      createdAt: new Date().toISOString(),
    };
    store.telegramVerifications = store.telegramVerifications.filter(
      (v) => new Date(v.expiresAt).getTime() > Date.now()
    );
    store.telegramVerifications.push(rec);
    this.writeStore(store);
    return rec;
  }

  async getTelegramVerification(
    token: string
  ): Promise<TelegramVerificationRecord | null> {
    return (
      this.readStore().telegramVerifications.find((v) => v.token === token) ||
      null
    );
  }

  async markTelegramVerified(input: {
    token: string;
    phone: string;
    telegramChatId: string;
    telegramUsername: string;
    firstName: string;
  }): Promise<TelegramVerificationRecord | null> {
    const store = this.readStore();
    const idx = store.telegramVerifications.findIndex(
      (v) =>
        v.token === input.token &&
        !v.consumed &&
        new Date(v.expiresAt).getTime() > Date.now()
    );
    if (idx === -1) return null;
    store.telegramVerifications[idx] = {
      ...store.telegramVerifications[idx],
      phone: input.phone,
      telegramChatId: input.telegramChatId,
      telegramUsername: input.telegramUsername,
      firstName: input.firstName,
      verified: true,
    };
    this.writeStore(store);
    return store.telegramVerifications[idx];
  }

  async consumeTelegramVerification(token: string): Promise<void> {
    const store = this.readStore();
    const idx = store.telegramVerifications.findIndex((v) => v.token === token);
    if (idx !== -1) {
      store.telegramVerifications[idx].consumed = true;
      this.writeStore(store);
    }
  }

  async listStudents(): Promise<Student[]> {
    return [...this.readStore().students].sort((a, b) =>
      a.studentId.localeCompare(b.studentId)
    );
  }

  async getStudentById(studentId: string): Promise<Student | null> {
    return (
      this.readStore().students.find((s) => s.studentId === studentId) || null
    );
  }

  async findStudentByPhone(phone: string): Promise<Student | null> {
    const target = normalizePhone(phone);
    if (!target) return null;
    return (
      this.readStore().students.find(
        (s) => normalizePhone(s.phone) === target
      ) || null
    );
  }

  async createStudent(student: StudentInput): Promise<Student> {
    const store = this.readStore();
    if (store.students.some((s) => s.studentId === student.studentId)) {
      throw new Error('Duplicate Student ID.');
    }
    const created: Student = { ...student };
    store.students.push(created);
    this.writeStore(store);
    return created;
  }

  async createStudentsBatch(studentsList: StudentInput[]): Promise<Student[]> {
    const store = this.readStore();
    const existingIds = new Set(store.students.map((s) => s.studentId));
    const added: Student[] = [];
    for (const s of studentsList) {
      if (!existingIds.has(s.studentId)) {
        existingIds.add(s.studentId);
        const item: Student = { ...s };
        store.students.push(item);
        added.push(item);
      }
    }
    this.writeStore(store);
    return added;
  }

  async updateStudent(student: StudentInput): Promise<Student | null> {
    const store = this.readStore();
    const idx = store.students.findIndex(
      (s) => s.studentId === student.studentId
    );
    if (idx === -1) return null;
    store.students[idx] = { ...student };
    this.writeStore(store);
    return store.students[idx];
  }

  async deleteStudent(studentId: string): Promise<boolean> {
    const store = this.readStore();
    const before = store.students.length;
    store.students = store.students.filter((s) => s.studentId !== studentId);
    if (store.students.length === before) return false;
    this.writeStore(store);
    return true;
  }

  async listPayments(studentIdFilter?: string): Promise<Payment[]> {
    const list = this.readStore().payments;
    const filtered = studentIdFilter
      ? list.filter((p) => p.studentId === studentIdFilter)
      : list;
    return [...filtered].sort((a, b) =>
      b.paymentDate.localeCompare(a.paymentDate)
    );
  }

  async createPayment(payment: PaymentInput): Promise<Payment> {
    const store = this.readStore();
    if (store.payments.some((p) => p.paymentId === payment.paymentId)) {
      throw new Error('Duplicate Payment ID.');
    }
    const created: Payment = { ...payment };
    store.payments.push(created);
    this.writeStore(store);
    return created;
  }

  async createPaymentsBatch(paymentsList: PaymentInput[]): Promise<Payment[]> {
    const store = this.readStore();
    const existingIds = new Set(store.payments.map((p) => p.paymentId));
    const added: Payment[] = [];
    for (const p of paymentsList) {
      if (!existingIds.has(p.paymentId)) {
        existingIds.add(p.paymentId);
        const item: Payment = { ...p };
        store.payments.push(item);
        added.push(item);
      }
    }
    this.writeStore(store);
    return added;
  }

  async getSettings(): Promise<SchoolSettings> {
    return { ...this.readStore().settings };
  }

  async saveSettings(settings: SchoolSettings): Promise<SchoolSettings> {
    const store = this.readStore();
    store.settings = { ...settings };
    this.writeStore(store);
    return store.settings;
  }
}

let pgRepoInstance: PostgresRepository | null = null;
let fileRepoInstance: FileStoreRepository | null = null;
let activeRepo: TuitionRepository | null = null;

function getFileRepo(): FileStoreRepository {
  if (!fileRepoInstance) {
    fileRepoInstance = new FileStoreRepository();
  }
  return fileRepoInstance;
}

export async function probeRepository(): Promise<{
  repo: TuitionRepository;
  adminClaimed: boolean;
  postgresError: string | null;
}> {
  if (!isPostgresConfigured()) {
    const repo = getFileRepo();
    activeRepo = repo;
    const adminClaimed = await repo.hasAdminUser();
    return { repo, adminClaimed, postgresError: null };
  }

  try {
    if (!pgRepoInstance) {
      pgRepoInstance = new PostgresRepository();
    }
    const adminClaimed = await pgRepoInstance.hasAdminUser();
    activeRepo = pgRepoInstance;
    return { repo: pgRepoInstance, adminClaimed, postgresError: null };
  } catch (err) {
    const formatted = formatDatabaseError(err);
    console.warn(
      'PostgreSQL unreachable, falling back to Node.js API file store:',
      formatted
    );
    const repo = getFileRepo();
    activeRepo = repo;
    const adminClaimed = await repo.hasAdminUser();
    return { repo, adminClaimed, postgresError: formatted };
  }
}

export function getRepository(): TuitionRepository {
  if (activeRepo) {
    return activeRepo;
  }
  if (isPostgresConfigured()) {
    if (!pgRepoInstance) {
      pgRepoInstance = new PostgresRepository();
    }
    activeRepo = pgRepoInstance;
  } else {
    activeRepo = getFileRepo();
  }
  return activeRepo;
}
