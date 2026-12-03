import type { NextFunction, Request, Response } from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import { verifyAuthToken, type SessionPayload } from '../security/crypto.ts';

if (
  !getApps().length &&
  firebaseConfig?.projectId &&
  firebaseConfig.projectId !== 'remixed-project-id'
) {
  initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

export interface AuthenticatedRequest extends Request {
  auth?: SessionPayload;
}

export async function verifyGoogleAdminIdToken(
  idToken: string
): Promise<{ email: string; uid: string } | null> {
  if (!getApps().length) return null;
  try {
    const decoded = await getAuth().verifyIdToken(idToken);
    if (!decoded.email || decoded.email_verified !== true) return null;
    const allowedAdminEmail = (
      process.env.ADMIN_GOOGLE_EMAIL || 'hongeng132@gmail.com'
    )
      .trim()
      .toLowerCase();
    if (decoded.email.toLowerCase() !== allowedAdminEmail) return null;
    return { email: decoded.email, uid: decoded.uid };
  } catch {
    return null;
  }
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing access token' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session' });
    return;
  }
  req.auth = payload;
  next();
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.auth || req.auth.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden: Admin access required' });
    return;
  }
  next();
}
