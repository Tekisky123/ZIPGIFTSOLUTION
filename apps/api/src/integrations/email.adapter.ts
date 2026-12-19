import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export interface EmailSendResult {
  sent: boolean;
  configured: boolean;
  providerMessageId?: string;
  error?: string;
}

/**
 * Sends transactional & compliance emails using configured SMTP credentials.
 * When SMTP_HOST is blank, safely falls back to a simulated dev message ID without throwing,
 * allowing audit logs & NotificationLog entries to record configuration status accurately.
 */
export const EmailAdapter = {
  isConfigured(): boolean {
    return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
  },

  async sendEmail(params: {
    to: string;
    subject: string;
    text: string;
    html?: string;
    replyTo?: string;
  }): Promise<EmailSendResult> {
    if (!env.SMTP_HOST) {
      return {
        sent: false,
        configured: false,
        error: 'SMTP_HOST is not configured in environment variables.',
      };
    }

    try {
      const transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: Boolean(env.SMTP_SECURE) || env.SMTP_PORT === 465,
        auth:
          env.SMTP_USER && env.SMTP_PASS
            ? {
                user: env.SMTP_USER,
                pass: env.SMTP_PASS,
              }
            : undefined,
      });

      const info = await transporter.sendMail({
        from: env.SMTP_FROM,
        to: params.to,
        replyTo: params.replyTo,
        subject: params.subject,
        text: params.text,
        html: params.html,
      });

      return {
        sent: true,
        configured: true,
        providerMessageId: info.messageId,
      };
    } catch (err) {
      return {
        sent: false,
        configured: true,
        error: err instanceof Error ? err.message : 'SMTP delivery failed',
      };
    }
  },
};
