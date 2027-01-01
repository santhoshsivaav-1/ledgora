import nodemailer from 'nodemailer';
import type { AppEnv } from '../env.ts';

export interface Attachment {
  filename: string;
  /** The file's text (a CSV report); sent as is by SMTP and base64 through Resend. */
  content: string;
  contentType?: string;
}
export interface Message {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: Attachment[];
}
export interface Sms {
  to: string;
  text: string;
}
export type OutboxItem = (({ kind: 'mail' } & Message) | ({ kind: 'sms' } & Sms)) & { at: string };

/** Everything sent in development and tests, newest last. Production keeps nothing (no secrets in memory). */
const outbox: OutboxItem[] = [];
export const getOutbox = () => outbox;
export const clearOutbox = () => void (outbox.length = 0);
const keep = (item: OutboxItem, env: AppEnv) => {
  if (env.NODE_ENV === 'production') return;
  outbox.push(item);
  if (outbox.length > 100) outbox.shift();
};

/** Addresses we invent for phone-only accounts can not receive mail. */
export const isRealEmail = (email: string) => !email.endsWith('.invalid');

export interface MailResult {
  ok: boolean;
  error?: string;
}

/**
 * Sends an e-mail and returns whether delivery succeeded (for schedulers/outbox retry).
 */
export async function sendMailResult(env: AppEnv, msg: Message): Promise<MailResult> {
  if (!isRealEmail(msg.to)) return { ok: true };
  const shown = msg.attachments?.length
    ? {
        ...msg,
        attachments: msg.attachments.map((a) => ({
          filename: a.filename,
          content: `(${a.content.length} characters)`,
        })),
      }
    : msg;
  keep({ kind: 'mail', at: new Date().toISOString(), ...shown }, env);
  try {
    if (env.RESEND_API_KEY) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(15_000),
        headers: {
          authorization: `Bearer ${env.RESEND_API_KEY}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          from: env.MAIL_FROM,
          to: [msg.to],
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
          ...(msg.attachments?.length
            ? {
                attachments: msg.attachments.map((a) => ({
                  filename: a.filename,
                  content: Buffer.from(a.content, 'utf8').toString('base64'),
                })),
              }
            : {}),
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        console.error('[mail] Resend refused the message', res.status, errText);
        return { ok: false, error: `Resend HTTP ${res.status}` };
      }
    } else if (env.SMTP_URL && env.NODE_ENV !== 'test') {
      await nodemailer.createTransport(env.SMTP_URL).sendMail({ from: env.MAIL_FROM, ...msg });
    } else if (env.NODE_ENV === 'development') {
      console.log(`[mail] to ${msg.to}: ${msg.subject}\n${msg.text}`);
    }
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[mail] could not deliver', message);
    return { ok: false, error: message };
  }
}

/**
 * Sends an e-mail: Resend when RESEND_API_KEY is set, else SMTP_URL (Mailpit in development), else only the dev outbox.
 * A delivery failure is logged, never thrown: a broken mail provider must not break sign-up.
 */
export async function sendMail(env: AppEnv, msg: Message) {
  await sendMailResult(env, msg);
}

/** One-time codes and alerts by SMS through MSG91. Without MSG91_AUTH_KEY the text goes to the dev outbox and log. */
export async function sendSms(env: AppEnv, sms: Sms, otp?: string) {
  keep({ kind: 'sms', at: new Date().toISOString(), ...sms }, env);
  try {
    if (env.MSG91_AUTH_KEY && otp) {
      const url = new URL('https://control.msg91.com/api/v5/otp');
      url.searchParams.set('template_id', env.MSG91_TEMPLATE_ID ?? '');
      url.searchParams.set('mobile', sms.to.replace(/^\+/, ''));
      url.searchParams.set('otp', otp);
      const res = await fetch(url, {
        method: 'POST',
        signal: AbortSignal.timeout(10_000),
        headers: { authkey: env.MSG91_AUTH_KEY, 'content-type': 'application/json' },
        body: '{}',
      });
      if (!res.ok) console.error('[sms] MSG91 refused the message', res.status);
    } else if (env.NODE_ENV === 'development') {
      console.log(`[sms] to ${sms.to}: ${sms.text}`);
    }
  } catch (err) {
    console.error('[sms] could not deliver', err instanceof Error ? err.message : err);
  }
}
