import { env } from '../config/env.js';

export interface SmsSendResult {
  sent: boolean;
  providerMessageId?: string;
  error?: string;
}

/**
 * Transactional SMS dispatch adapter for Indian mobile numbers (Fast2SMS-compatible gateway hook
 * with deterministic local fallback when SMS_API_KEY is unset).
 */
export const SmsAdapter = {
  async sendSms(params: { toPhone: string; message: string }): Promise<SmsSendResult> {
    const cleanDigits = params.toPhone.replace(/[^\d]/g, '').slice(-10);
    if (cleanDigits.length < 10) {
      return { sent: false, error: 'Invalid 10-digit Indian mobile number for SMS' };
    }

    if (!env.SMS_API_KEY) {
      return {
        sent: true,
        providerMessageId: `sms-dev-${Date.now().toString(36)}`,
      };
    }

    try {
      const res = (await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: env.SMS_API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'q',
          sender_id: env.SMS_SENDER_ID,
          message: params.message,
          language: 'english',
          numbers: cleanDigits,
        }),
      })) as unknown as {
        ok: boolean;
        text(): Promise<string>;
        json(): Promise<{ request_id?: string; return?: boolean }>;
      };

      if (!res.ok) {
        const errText = await res.text();
        return { sent: false, error: errText };
      }

      const json = await res.json();
      return {
        sent: Boolean(json.return ?? true),
        providerMessageId: json.request_id,
      };
    } catch (err) {
      return {
        sent: false,
        error: err instanceof Error ? err.message : 'SMS gateway network error',
      };
    }
  },
};
