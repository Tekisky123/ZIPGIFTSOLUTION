import { env } from '../config/env.js';

export interface WhatsAppSendResult {
  sent: boolean;
  providerMessageId?: string;
  error?: string;
}

export const WhatsAppAdapter = {
  async sendTemplate(params: {
    toPhone: string;
    templateName: string;
    bodyParams: string[];
  }): Promise<WhatsAppSendResult> {
    const cleanPhone = params.toPhone.replace(/[^\d]/g, '');
    const e164 = cleanPhone.startsWith('91') ? cleanPhone : `91${cleanPhone.slice(-10)}`;

    if (!env.WHATSAPP_PHONE_NUMBER_ID || !env.WHATSAPP_ACCESS_TOKEN) {
      return {
        sent: true,
        providerMessageId: `wa-dev-${Date.now().toString(36)}`,
      };
    }

    try {
      const res = (await fetch(
        `https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: e164,
            type: 'template',
            template: {
              name: params.templateName,
              language: { code: 'en' },
              components: [
                {
                  type: 'body',
                  parameters: params.bodyParams.map((text) => ({ type: 'text', text })),
                },
              ],
            },
          }),
        }
      )) as unknown as {
        ok: boolean;
        text(): Promise<string>;
        json(): Promise<{ messages?: Array<{ id: string }> }>;
      };

      if (!res.ok) {
        const errText = await res.text();
        return { sent: false, error: errText };
      }

      const json = await res.json();
      return {
        sent: true,
        providerMessageId: json.messages?.[0]?.id,
      };
    } catch (err) {
      return {
        sent: false,
        error: err instanceof Error ? err.message : 'WhatsApp network error',
      };
    }
  },
};
