import { Router } from 'express';
import { getRepository, probeRepository } from '../db/repository.ts';
import {
  requireAdmin,
  requireAuth,
  verifyGoogleAdminIdToken,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import {
  hashPassword,
  normalizePhone,
  signAuthToken,
  verifyPassword,
} from '../security/crypto.ts';
import {
  getTelegramBotUsername,
  isTelegramConfigured,
} from '../services/telegramBot.ts';

export const authRouter = Router();

authRouter.get('/status', async (_req, res) => {
  try {
    const { repo, adminClaimed, postgresError } = await probeRepository();
    const adminEnvConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
    res.json({
      adminClaimed: adminClaimed || adminEnvConfigured,
      adminEnvConfigured,
      telegramConfigured: isTelegramConfigured(),
      telegramBotUsername: getTelegramBotUsername(),
      databaseMode: repo.mode,
      postgresError,
    });
  } catch (err) {
    console.error(
      'Auth status error:',
      err instanceof Error ? err.message : 'Unknown error'
    );
    res.status(503).json({ error: 'Failed to load authentication status.' });
  }
});

authRouter.post('/admin/claim', async (req, res) => {
  try {
    if (process.env.ADMIN_PASSCODE?.trim()) {
      res.status(403).json({
        error: 'Admin passcode is already configured in server secrets.',
      });
      return;
    }
    const repo = getRepository();
    const alreadyClaimed = await repo.hasAdminUser();
    if (alreadyClaimed) {
      res.status(409).json({ error: 'Admin account has already been set up.' });
      return;
    }

    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');

    if (username.length < 3 || username.length > 40) {
      res
        .status(400)
        .json({ error: 'Admin username must be between 3 and 40 characters.' });
      return;
    }
    if (password.length < 6) {
      res
        .status(400)
        .json({ error: 'Admin password must be at least 6 characters.' });
      return;
    }

    const user = await repo.createUser({
      username,
      passwordHash: hashPassword(password),
      role: 'admin',
      studentId: null,
      phone: '',
      telegramChatId: '',
      telegramUsername: '',
      phoneVerified: true,
    });

    const token = signAuthToken({
      userId: user.id,
      username: user.username,
      role: 'admin',
      studentId: null,
    });

    res.status(201).json({
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        studentId: null,
        phone: '',
        phoneVerified: true,
      },
    });
  } catch (err) {
    console.error('Admin claim error:', err);
    res.status(500).json({ error: 'Failed to initialize admin account.' });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');

    if (!username || !password) {
      res
        .status(400)
        .json({ error: 'Username and password are both required.' });
      return;
    }

    const envAdminPass = process.env.ADMIN_PASSCODE?.trim();
    const envAdminUser = (process.env.ADMIN_USERNAME || 'admin').trim();

    if (
      envAdminPass &&
      username.toLowerCase() === envAdminUser.toLowerCase() &&
      password === envAdminPass
    ) {
      const token = signAuthToken({
        userId: 0,
        username: envAdminUser,
        role: 'admin',
        studentId: null,
      });
      res.json({
        token,
        user: {
          id: 0,
          username: envAdminUser,
          role: 'admin',
          studentId: null,
          phone: '',
          phoneVerified: true,
        },
      });
      return;
    }

    const repo = getRepository();
    const user = await repo.findUserByUsername(username);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = signAuthToken({
      userId: user.id,
      username: user.username,
      role: user.role,
      studentId: user.studentId,
    });

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        studentId: user.studentId,
        phone: user.phone,
        telegramUsername: user.telegramUsername,
        phoneVerified: user.phoneVerified,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Sign-in failed. Please try again.' });
  }
});

authRouter.post('/google-admin', async (req, res) => {
  try {
    const idToken = String(req.body?.idToken || '').trim();
    if (!idToken) {
      res.status(400).json({ error: 'Missing Google ID token.' });
      return;
    }
    const verified = await verifyGoogleAdminIdToken(idToken);
    if (!verified) {
      res.status(403).json({
        error:
          'Google account is not authorized as an administrator for this center.',
      });
      return;
    }
    const token = signAuthToken({
      userId: 0,
      username: verified.email,
      role: 'admin',
      studentId: null,
    });
    res.json({
      token,
      user: {
        id: 0,
        username: verified.email,
        role: 'admin',
        studentId: null,
        phone: '',
        phoneVerified: true,
      },
    });
  } catch (err) {
    console.error('Google admin sign-in error:', err);
    res.status(500).json({ error: 'Failed to verify Google Admin session.' });
  }
});

authRouter.post('/register-student', async (req, res) => {
  try {
    const verificationToken = String(req.body?.verificationToken || '').trim();
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const fullName = String(req.body?.fullName || '').trim();
    const classGroup = String(req.body?.classGroup || 'General').trim();
    const genderRaw = String(req.body?.gender || 'Male').trim();
    const gender =
      genderRaw === 'Female' || genderRaw === 'Other' ? genderRaw : 'Male';

    if (!verificationToken) {
      res.status(400).json({
        error: 'Please scan the Telegram QR code to verify your phone first.',
      });
      return;
    }
    if (!/^[a-zA-Z0-9_.-]{3,40}$/.test(username)) {
      res.status(400).json({
        error:
          'Username must be 3–40 characters using letters, numbers, dots, underscores, or hyphens.',
      });
      return;
    }
    if (password.length < 6) {
      res
        .status(400)
        .json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const repo = getRepository();
    const tg = await repo.getTelegramVerification(verificationToken);
    if (!tg || !tg.verified || tg.consumed) {
      res.status(400).json({
        error:
          'Telegram phone verification is incomplete or already used. Please verify via QR code.',
      });
      return;
    }
    if (new Date(tg.expiresAt).getTime() <= Date.now()) {
      res.status(400).json({
        error: 'Telegram verification expired. Please generate a new QR code.',
      });
      return;
    }

    const existingUser = await repo.findUserByUsername(username);
    if (existingUser) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    // Link to an existing student record matching the verified phone, or create a new student record
    const existingStudent = await repo.findStudentByPhone(tg.phone);
    let linkedStudentId: string;

    if (existingStudent) {
      linkedStudentId = existingStudent.studentId;
    } else {
      const allStudents = await repo.listStudents();
      let maxNum = 0;
      for (const s of allStudents) {
        const m = s.studentId.match(/(\d+)$/);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxNum) maxNum = n;
        }
      }
      linkedStudentId = `STU-${String(maxNum + 1).padStart(4, '0')}`;
      const settings = await repo.getSettings();
      await repo.createStudent({
        studentId: linkedStudentId,
        studentName: fullName || tg.firstName || username,
        gender,
        phone: tg.phone || normalizePhone(tg.phone),
        classGroup: classGroup || 'General',
        monthlyFee: settings.defaultMonthlyFee,
        registrationDate: new Date().toISOString().slice(0, 10),
        status: 'Active',
        notes: tg.telegramUsername
          ? `Registered via Telegram (${tg.telegramUsername})`
          : 'Registered via Telegram QR verification',
      });
    }

    const createdUser = await repo.createUser({
      username,
      passwordHash: hashPassword(password),
      role: 'student',
      studentId: linkedStudentId,
      phone: tg.phone,
      telegramChatId: tg.telegramChatId,
      telegramUsername: tg.telegramUsername,
      phoneVerified: true,
    });

    await repo.consumeTelegramVerification(verificationToken);

    const token = signAuthToken({
      userId: createdUser.id,
      username: createdUser.username,
      role: 'student',
      studentId: linkedStudentId,
    });

    res.status(201).json({
      token,
      user: {
        id: createdUser.id,
        username: createdUser.username,
        role: 'student',
        studentId: linkedStudentId,
        phone: createdUser.phone,
        telegramUsername: createdUser.telegramUsername,
        phoneVerified: true,
      },
    });
  } catch (err) {
    console.error('Student registration error:', err);
    res.status(500).json({ error: 'Failed to create student account.' });
  }
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.auth) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (req.auth.userId === 0 && req.auth.role === 'admin') {
      res.json({
        user: {
          id: 0,
          username: req.auth.username,
          role: 'admin',
          studentId: null,
          phone: '',
          phoneVerified: true,
        },
      });
      return;
    }
    const repo = getRepository();
    const user = await repo.findUserById(req.auth.userId);
    if (!user) {
      res.status(401).json({ error: 'Session user no longer exists.' });
      return;
    }
    res.json({
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        studentId: user.studentId,
        phone: user.phone,
        telegramUsername: user.telegramUsername,
        phoneVerified: user.phoneVerified,
      },
    });
  } catch (err) {
    console.error('Get current user error:', err);
    res.status(500).json({ error: 'Failed to fetch current user.' });
  }
});

authRouter.get(
  '/student-accounts',
  requireAuth,
  requireAdmin,
  async (_req, res) => {
    try {
      const repo = getRepository();
      const users = await repo.listStudentUsers();
      res.json({ users });
    } catch (err) {
      console.error('List student accounts error:', err);
      res.status(500).json({ error: 'Failed to list student accounts.' });
    }
  }
);

authRouter.delete(
  '/student-accounts/:id',
  requireAuth,
  requireAdmin,
  async (req, res) => {
    try {
      const id = parseInt(String(req.params.id), 10);
      if (Number.isNaN(id)) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }
      const repo = getRepository();
      const deleted = await repo.deleteStudentUser(id);
      if (!deleted) {
        res.status(404).json({ error: 'Student user account not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete student account error:', err);
      res.status(500).json({ error: 'Failed to delete student account.' });
    }
  }
);
