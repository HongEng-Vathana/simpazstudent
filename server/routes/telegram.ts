import { Router } from 'express';
import { getRepository } from '../db/repository.ts';
import {
  createTelegramQrSession,
  isTelegramConfigured,
  pollTelegramUpdatesOnce,
  processTelegramUpdate,
  type TelegramUpdate,
} from '../services/telegramBot.ts';

export const telegramRouter = Router();

telegramRouter.post('/session', async (_req, res) => {
  try {
    const session = await createTelegramQrSession();
    res.status(201).json(session);
  } catch (err) {
    console.error('Create Telegram session error:', err);
    res
      .status(500)
      .json({ error: 'Failed to generate Telegram verification QR code.' });
  }
});

telegramRouter.get('/session/:token', async (req, res) => {
  try {
    const token = String(req.params.token || '').trim();
    if (!token) {
      res.status(400).json({ error: 'Missing verification token.' });
      return;
    }

    if (isTelegramConfigured()) {
      await pollTelegramUpdatesOnce();
    }

    const repo = getRepository();
    const rec = await repo.getTelegramVerification(token);
    if (!rec) {
      res.status(404).json({ status: 'not_found' });
      return;
    }
    if (rec.consumed) {
      res.json({ status: 'consumed' });
      return;
    }
    if (new Date(rec.expiresAt).getTime() <= Date.now()) {
      res.json({ status: 'expired' });
      return;
    }
    if (rec.verified) {
      res.json({
        status: 'verified',
        phone: rec.phone,
        telegramUsername: rec.telegramUsername,
        firstName: rec.firstName,
      });
      return;
    }
    res.json({ status: 'pending' });
  } catch (err) {
    console.error('Check Telegram verification error:', err);
    res.status(500).json({ error: 'Failed to check Telegram status.' });
  }
});

telegramRouter.post('/webhook', async (req, res) => {
  try {
    const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
    if (expectedSecret) {
      const provided = String(
        req.headers['x-telegram-bot-api-secret-token'] || ''
      );
      if (provided !== expectedSecret) {
        res.status(403).json({ error: 'Invalid webhook secret token.' });
        return;
      }
    }
    const update = req.body as TelegramUpdate;
    if (update && typeof update.update_id === 'number') {
      await processTelegramUpdate(update);
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Telegram webhook error:', err);
    res.status(200).json({ ok: false });
  }
});
