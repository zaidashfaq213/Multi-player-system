import 'server-only';
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '@/server/config/env';
import { logger } from '@/server/http/logger';
import type { RenderedEmail } from './templates';

/**
 * Sends transactional email through the client-provided SMTP service (R10.3). In development
 * (`MAIL_TRANSPORT=console`) the message — including any action link — is printed to the
 * server log so flows can be exercised without an email account.
 */
function createTransport(): Transporter | null {
  if (env.MAIL_TRANSPORT !== 'smtp') return null;
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT ?? 587,
    secure: env.SMTP_SECURE,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    pool: true,
    maxConnections: 3,
  });
}

const globalForMail = globalThis as unknown as { __clubMailer?: Transporter | null };
const transporter =
  globalForMail.__clubMailer !== undefined
    ? globalForMail.__clubMailer
    : (globalForMail.__clubMailer = createTransport());

export async function deliverEmail(to: string, email: RenderedEmail): Promise<void> {
  if (!transporter) {
    logger.info(`[console-mail] to=${to} subject="${email.subject}"\n${email.text}`);
    return;
  }
  await transporter.sendMail({
    from: env.MAIL_FROM,
    to,
    subject: email.subject,
    text: email.text,
    html: email.html,
  });
}

/** Fire-and-forget: never block a request on SMTP latency. The user can always request a resend. */
export function sendEmail(to: string, email: RenderedEmail): void {
  void deliverEmail(to, email).catch((err: Error) =>
    logger.error('email send failed', { to, subject: email.subject, error: err.message }),
  );
}
