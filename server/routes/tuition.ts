import { Router } from 'express';
import { MONTHS, type MonthShort, type PaymentMethod } from '../../src/types/tuition.ts';
import { getRepository } from '../db/repository.ts';
import {
  requireAdmin,
  requireAuth,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';

export const tuitionRouter = Router();

const VALID_METHODS = new Set<PaymentMethod>(['Cash', 'Bank Transfer', 'ABA']);
const VALID_MONTHS = new Set<MonthShort>(MONTHS);

function makeNextStudentId(existingIds: string[]): string {
  let maxNum = 0;
  for (const id of existingIds) {
    const m = id.match(/(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `STU-${String(maxNum + 1).padStart(4, '0')}`;
}

function makeNextPaymentId(existingIds: string[]): string {
  let maxNum = 0;
  for (const id of existingIds) {
    const m = id.match(/(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `PAY-${String(maxNum + 1).padStart(5, '0')}`;
}

tuitionRouter.get(
  '/bootstrap',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const repo = getRepository();
      const settings = await repo.getSettings();

      if (req.auth?.role === 'admin') {
        const [students, payments] = await Promise.all([
          repo.listStudents(),
          repo.listPayments(),
        ]);
        res.json({
          students,
          payments,
          settings,
          databaseMode: repo.mode,
        });
        return;
      }

      const sid = req.auth?.studentId;
      if (!sid) {
        res.json({
          students: [],
          payments: [],
          settings,
          databaseMode: repo.mode,
        });
        return;
      }

      const [student, payments] = await Promise.all([
        repo.getStudentById(sid),
        repo.listPayments(sid),
      ]);
      res.json({
        students: student ? [student] : [],
        payments,
        settings,
        databaseMode: repo.mode,
      });
    } catch (err) {
      console.error('Bootstrap error:', err);
      res.status(500).json({ error: 'Failed to load tuition data.' });
    }
  }
);

tuitionRouter.get(
  '/students',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const repo = getRepository();
      if (req.auth?.role === 'admin') {
        const students = await repo.listStudents();
        res.json({ students });
        return;
      }
      const sid = req.auth?.studentId;
      const student = sid ? await repo.getStudentById(sid) : null;
      res.json({ students: student ? [student] : [] });
    } catch (err) {
      console.error('List students error:', err);
      res.status(500).json({ error: 'Failed to load students.' });
    }
  }
);

tuitionRouter.post(
  '/students',
  requireAuth,
  requireAdmin,
  async (req, res) => {
    try {
      const repo = getRepository();
      const existing = await repo.listStudents();
      const requestedId = String(req.body?.studentId || '').trim();
      const studentId =
        requestedId &&
        !existing.some(
          (s) => s.studentId.toUpperCase() === requestedId.toUpperCase()
        )
          ? requestedId
          : makeNextStudentId(existing.map((s) => s.studentId));

      const studentName = String(req.body?.studentName || '').trim();
      const classGroup = String(req.body?.classGroup || '').trim();
      if (!studentName || !classGroup) {
        res
          .status(400)
          .json({ error: 'Student name and class group are required.' });
        return;
      }

      const genderRaw = String(req.body?.gender || 'Male');
      const gender =
        genderRaw === 'Female' || genderRaw === 'Other' ? genderRaw : 'Male';
      const statusRaw = String(req.body?.status || 'Active');
      const status = statusRaw === 'Inactive' ? 'Inactive' : 'Active';
      const monthlyFee = Math.max(0, Number(req.body?.monthlyFee) || 0);

      const created = await repo.createStudent({
        studentId,
        studentName,
        gender,
        phone: String(req.body?.phone || '').trim(),
        classGroup,
        monthlyFee,
        registrationDate:
          String(req.body?.registrationDate || '').trim() ||
          new Date().toISOString().slice(0, 10),
        status,
        notes: String(req.body?.notes || '').trim(),
      });
      res.status(201).json({ student: created });
    } catch (err) {
      console.error('Create student error:', err);
      res.status(500).json({ error: 'Failed to save student record.' });
    }
  }
);

tuitionRouter.post(
  '/students/batch',
  requireAuth,
  requireAdmin,
  async (req, res) => {
    try {
      const items = Array.isArray(req.body?.students) ? req.body.students : [];
      const repo = getRepository();
      const sanitized = items
        .filter((s: Record<string, unknown>) => s && s.studentId && s.studentName)
        .map((s: Record<string, unknown>) => ({
          studentId: String(s.studentId).trim(),
          studentName: String(s.studentName).trim(),
          gender: (s.gender === 'Female' || s.gender === 'Other'
            ? s.gender
            : 'Male') as 'Male' | 'Female' | 'Other',
          phone: String(s.phone || '').trim(),
          classGroup: String(s.classGroup || 'General').trim(),
          monthlyFee: Math.max(0, Number(s.monthlyFee) || 0),
          registrationDate:
            String(s.registrationDate || '').trim() ||
            new Date().toISOString().slice(0, 10),
          status: (s.status === 'Inactive' ? 'Inactive' : 'Active') as
            | 'Active'
            | 'Inactive',
          notes: String(s.notes || '').trim(),
        }));
      const added = await repo.createStudentsBatch(sanitized);
      res.status(201).json({ students: added });
    } catch (err) {
      console.error('Batch create students error:', err);
      res.status(500).json({ error: 'Failed to batch import students.' });
    }
  }
);

tuitionRouter.put(
  '/students/:studentId',
  requireAuth,
  requireAdmin,
  async (req, res) => {
    try {
      const studentId = String(req.params.studentId || '').trim();
      const studentName = String(req.body?.studentName || '').trim();
      const classGroup = String(req.body?.classGroup || '').trim();
      if (!studentId || !studentName || !classGroup) {
        res.status(400).json({
          error: 'Student ID, student name, and class group are required.',
        });
        return;
      }

      const genderRaw = String(req.body?.gender || 'Male');
      const gender =
        genderRaw === 'Female' || genderRaw === 'Other' ? genderRaw : 'Male';
      const statusRaw = String(req.body?.status || 'Active');
      const status = statusRaw === 'Inactive' ? 'Inactive' : 'Active';

      const repo = getRepository();
      const updated = await repo.updateStudent({
        studentId,
        studentName,
        gender,
        phone: String(req.body?.phone || '').trim(),
        classGroup,
        monthlyFee: Math.max(0, Number(req.body?.monthlyFee) || 0),
        registrationDate:
          String(req.body?.registrationDate || '').trim() ||
          new Date().toISOString().slice(0, 10),
        status,
        notes: String(req.body?.notes || '').trim(),
      });
      if (!updated) {
        res.status(404).json({ error: 'Student not found.' });
        return;
      }
      res.json({ student: updated });
    } catch (err) {
      console.error('Update student error:', err);
      res.status(500).json({ error: 'Failed to update student record.' });
    }
  }
);

tuitionRouter.delete(
  '/students/:studentId',
  requireAuth,
  requireAdmin,
  async (req, res) => {
    try {
      const studentId = String(req.params.studentId || '').trim();
      const repo = getRepository();
      const deleted = await repo.deleteStudent(studentId);
      if (!deleted) {
        res.status(404).json({ error: 'Student not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete student error:', err);
      res.status(409).json({
        error:
          'Cannot delete a student who has recorded payment transactions. Set status to Inactive instead to preserve financial records.',
      });
    }
  }
);

tuitionRouter.get(
  '/payments',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const repo = getRepository();
      if (req.auth?.role === 'admin') {
        const payments = await repo.listPayments();
        res.json({ payments });
        return;
      }
      const sid = req.auth?.studentId;
      const payments = sid ? await repo.listPayments(sid) : [];
      res.json({ payments });
    } catch (err) {
      console.error('List payments error:', err);
      res.status(500).json({ error: 'Failed to load payment records.' });
    }
  }
);

tuitionRouter.post(
  '/payments',
  requireAuth,
  requireAdmin,
  async (req, res) => {
    try {
      const studentId = String(req.body?.studentId || '').trim();
      const month = String(req.body?.month || '') as MonthShort;
      const year = parseInt(String(req.body?.year || ''), 10);
      const amountPaid = Number(req.body?.amountPaid);
      const paymentDate =
        String(req.body?.paymentDate || '').trim() ||
        new Date().toISOString().slice(0, 10);
      const paymentMethod = String(
        req.body?.paymentMethod || 'Cash'
      ) as PaymentMethod;

      if (!studentId || !VALID_MONTHS.has(month)) {
        res.status(400).json({ error: 'Valid student ID and month are required.' });
        return;
      }
      if (!Number.isFinite(year) || year < 2000 || year > 2100) {
        res.status(400).json({ error: 'Valid academic year is required.' });
        return;
      }
      if (!Number.isFinite(amountPaid) || amountPaid <= 0) {
        res
          .status(400)
          .json({ error: 'Amount paid must be greater than zero.' });
        return;
      }
      if (!VALID_METHODS.has(paymentMethod)) {
        res.status(400).json({ error: 'Invalid payment method.' });
        return;
      }

      const repo = getRepository();
      const student = await repo.getStudentById(studentId);
      if (!student) {
        res.status(404).json({ error: 'Student not found.' });
        return;
      }

      const existingPayments = await repo.listPayments();
      const paymentId = makeNextPaymentId(
        existingPayments.map((p) => p.paymentId)
      );

      const created = await repo.createPayment({
        paymentId,
        studentId: student.studentId,
        studentName: student.studentName,
        month,
        year,
        amountPaid: Number(amountPaid.toFixed(2)),
        paymentDate,
        paymentMethod,
        notes: String(req.body?.notes || '').trim(),
      });

      res.status(201).json({ payment: created });
    } catch (err) {
      console.error('Create payment error:', err);
      res.status(500).json({ error: 'Failed to record payment transaction.' });
    }
  }
);

tuitionRouter.post(
  '/payments/batch',
  requireAuth,
  requireAdmin,
  async (req, res) => {
    try {
      const items = Array.isArray(req.body?.payments) ? req.body.payments : [];
      const repo = getRepository();
      const sanitized = items
        .filter(
          (p: Record<string, unknown>) =>
            p &&
            p.paymentId &&
            p.studentId &&
            VALID_MONTHS.has(String(p.month) as MonthShort) &&
            Number(p.amountPaid) > 0
        )
        .map((p: Record<string, unknown>) => ({
          paymentId: String(p.paymentId).trim(),
          studentId: String(p.studentId).trim(),
          studentName: String(p.studentName || '').trim(),
          month: String(p.month) as MonthShort,
          year: Number(p.year) || new Date().getFullYear(),
          amountPaid: Number(Number(p.amountPaid).toFixed(2)),
          paymentDate:
            String(p.paymentDate || '').trim() ||
            new Date().toISOString().slice(0, 10),
          paymentMethod: (VALID_METHODS.has(
            String(p.paymentMethod) as PaymentMethod
          )
            ? String(p.paymentMethod)
            : 'Cash') as PaymentMethod,
          notes: String(p.notes || '').trim(),
        }));

      const added = await repo.createPaymentsBatch(sanitized);
      res.status(201).json({ payments: added });
    } catch (err) {
      console.error('Batch create payments error:', err);
      res.status(500).json({ error: 'Failed to batch import payments.' });
    }
  }
);

tuitionRouter.get('/settings', requireAuth, async (_req, res) => {
  try {
    const repo = getRepository();
    const settings = await repo.getSettings();
    res.json({ settings });
  } catch (err) {
    console.error('Get settings error:', err);
    res.status(500).json({ error: 'Failed to load settings.' });
  }
});

tuitionRouter.put(
  '/settings',
  requireAuth,
  requireAdmin,
  async (req, res) => {
    try {
      const schoolName = String(req.body?.schoolName || '').trim();
      const currency = String(req.body?.currency || 'USD').trim();
      const academicYear =
        parseInt(String(req.body?.academicYear || ''), 10) ||
        new Date().getFullYear();
      const defaultMonthlyFee = Math.max(
        0,
        Number(req.body?.defaultMonthlyFee) || 0
      );

      if (!schoolName) {
        res.status(400).json({ error: 'Center name is required.' });
        return;
      }

      const repo = getRepository();
      const saved = await repo.saveSettings({
        schoolName,
        currency,
        academicYear,
        defaultMonthlyFee,
      });
      res.json({ settings: saved });
    } catch (err) {
      console.error('Save settings error:', err);
      res.status(500).json({ error: 'Failed to save settings.' });
    }
  }
);
