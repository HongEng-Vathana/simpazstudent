import QRCode from 'qrcode';
import { getRepository } from '../db/repository.ts';
import {
  formatPhoneDisplay,
  generateVerificationToken,
  normalizePhone,
} from '../security/crypto.ts';

interface TelegramMessage {
  message_id?: number;
  text?: string;
  chat?: { id?: number | string };
  from?: {
    id?: number | string;
    username?: string;
    first_name?: string;
    last_name?: string;
  };
  contact?: {
    phone_number?: string;
    user_id?: number | string;
    first_name?: string;
    last_name?: string;
  };
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
}

const chatPendingTokens = new Map<string, string>();
let lastUpdateOffset = 0;

export function getTelegramBotUsername(): string {
  return (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '').trim();
}

export function isTelegramConfigured(): boolean {
  return Boolean(
    process.env.TELEGRAM_BOT_TOKEN?.trim() && getTelegramBotUsername()
  );
}

let webhookCleared = false;

async function callTelegramApi(
  method: string,
  payload: Record<string, unknown>
): Promise<unknown> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (res.status === 409 && method === 'getUpdates' && !webhookCleared) {
    webhookCleared = true;
    await fetch(`https://api.telegram.org/bot${token}/deleteWebhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ drop_pending_updates: false }),
    }).catch(() => {});
    const retryRes = await fetch(
      `https://api.telegram.org/bot${token}/${method}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    if (!retryRes.ok) return null;
    const retryData = (await retryRes.json()) as {
      ok?: boolean;
      result?: unknown;
    };
    return retryData.ok ? retryData.result : null;
  }
  if (!res.ok) return null;
  const data = (await res.json()) as { ok?: boolean; result?: unknown };
  return data.ok ? data.result : null;
}

export async function createTelegramQrSession(): Promise<{
  token: string;
  botUsername: string;
  telegramUrl: string;
  qrDataUrl: string;
  expiresAt: string;
  configured: boolean;
}> {
  const repo = getRepository();
  const token = generateVerificationToken();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await repo.createTelegramVerification(token, expiresAt);

  const botUsername = getTelegramBotUsername();
  const configured = isTelegramConfigured();
  const telegramUrl = botUsername
    ? `https://t.me/${botUsername}?start=${token}`
    : `tg://resolve?domain=BotFather`;

  const qrDataUrl = await QRCode.toDataURL(telegramUrl, {
    width: 260,
    margin: 2,
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });

  return {
    token,
    botUsername,
    telegramUrl,
    qrDataUrl,
    expiresAt,
    configured,
  };
}

export async function processTelegramUpdate(
  update: TelegramUpdate
): Promise<void> {
  const msg = update.message;
  if (!msg || !msg.chat?.id) return;
  const chatId = String(msg.chat.id);
  const fromId = msg.from?.id ? String(msg.from.id) : '';
  const username = msg.from?.username ? `@${msg.from.username}` : '';
  const firstName = [msg.from?.first_name, msg.from?.last_name]
    .filter(Boolean)
    .join(' ')
    .trim();

  if (typeof msg.text === 'string' && msg.text.startsWith('/start')) {
    const parts = msg.text.trim().split(/\s+/);
    const startParam = parts[1] || '';
    if (startParam.startsWith('tg_')) {
      const repo = getRepository();
      const rec = await repo.getTelegramVerification(startParam);
      if (rec && !rec.consumed && new Date(rec.expiresAt).getTime() > Date.now()) {
        chatPendingTokens.set(chatId, startParam);
        await callTelegramApi('sendMessage', {
          chat_id: chatId,
          text:
            'សូមស្វាគមន៍មកកាន់ មជ្ឈមណ្ឌលបណ្ដុះបណ្តាលជំនាញ AI និងសរសេរកម្មវិធីកុំព្យូទ័រ!\n\n' +
            'Please tap the button below to verify your Telegram phone number for student registration.\n' +
            'សូមចុចប៊ូតុងខាងក្រោម ដើម្បីផ្ទៀងផ្ទាត់លេខទូរស័ព្ទ Telegram របស់អ្នក។',
          reply_markup: {
            keyboard: [
              [
                {
                  text: '📱 Share My Phone Number / បញ្ជាក់លេខទូរស័ព្ទ',
                  request_contact: true,
                },
              ],
            ],
            one_time_keyboard: true,
            resize_keyboard: true,
          },
        });
      } else {
        await callTelegramApi('sendMessage', {
          chat_id: chatId,
          text:
            'This QR verification link has expired or was already used. Please generate a new QR code on the registration screen.',
        });
      }
      return;
    }
  }

  if (msg.contact && msg.contact.phone_number) {
    // Critical check: ensure the contact card belongs to the sender themselves
    const contactOwnerId = msg.contact.user_id
      ? String(msg.contact.user_id)
      : '';
    if (!contactOwnerId || contactOwnerId !== fromId) {
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: 'Please share your own Telegram phone number using the verification button.',
      });
      return;
    }

    const pendingToken = chatPendingTokens.get(chatId);
    if (!pendingToken) {
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: 'No active verification session found. Please scan the registration QR code again.',
      });
      return;
    }

    const normalized = normalizePhone(msg.contact.phone_number);
    const displayPhone = formatPhoneDisplay(normalized || msg.contact.phone_number);
    const repo = getRepository();
    const updated = await repo.markTelegramVerified({
      token: pendingToken,
      phone: displayPhone,
      telegramChatId: chatId,
      telegramUsername: username,
      firstName,
    });

    if (updated) {
      chatPendingTokens.delete(chatId);
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text:
          `✅ Phone verified: ${displayPhone}\n` +
          'You can now return to the registration page to create your username and password.\n' +
          'បានផ្ទៀងផ្ទាត់លេខទូរស័ព្ទរួចរាល់! សូមត្រឡប់ទៅទំព័រចុះឈ្មោះវិញ។',
        reply_markup: { remove_keyboard: true },
      });
    }
  }
}

export async function pollTelegramUpdatesOnce(): Promise<void> {
  if (!isTelegramConfigured()) return;
  try {
    const updates = (await callTelegramApi('getUpdates', {
      offset: lastUpdateOffset + 1,
      timeout: 0,
      allowed_updates: ['message'],
    })) as TelegramUpdate[] | null;

    if (!Array.isArray(updates) || updates.length === 0) return;
    for (const upd of updates) {
      if (typeof upd.update_id === 'number' && upd.update_id > lastUpdateOffset) {
        lastUpdateOffset = upd.update_id;
      }
      await processTelegramUpdate(upd);
    }
  } catch (err) {
    console.error('Telegram polling error:', err);
  }
}
