import { env } from '../config/env.js';

export const ShiprocketAdapter = {
  verifyWebhookToken(headerToken: string | undefined): boolean {
    if (!headerToken) return false;
    return headerToken === env.SHIPROCKET_WEBHOOK_TOKEN;
  },

  async createShipment(params: {
    orderNumber: string;
    courierName?: string;
    awbCode?: string;
  }) {
    const awb = params.awbCode ?? `AWB${Date.now().toString().slice(-10)}`;
    const courier = params.courierName ?? 'Delhivery Surface';
    return {
      providerOrderId: `SR-${params.orderNumber}`,
      awbCode: awb,
      courierName: courier,
      trackingUrl: `https://shiprocket.co/tracking/${awb}`,
    };
  },
};
