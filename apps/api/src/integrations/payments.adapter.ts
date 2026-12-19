import crypto from 'node:crypto';
import { env } from '../config/env.js';

export function verifyHmacSha256(rawBody: string, signatureHeader: string | undefined, secret: string): boolean {
  if (!signatureHeader || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const sigBuf = Buffer.from(signatureHeader);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function buildUpiIntentUri(params: {
  orderNumber: string;
  amount: number;
  vpa?: string;
}): string {
  const pa = encodeURIComponent(params.vpa ?? env.UPI_VPA);
  const pn = encodeURIComponent('GiftSolutionOnline');
  const tr = encodeURIComponent(params.orderNumber);
  const am = params.amount.toFixed(2);
  return `upi://pay?pa=${pa}&pn=${pn}&tr=${tr}&am=${am}&cu=INR`;
}

export const PaymentGatewayAdapter = {
  async createGatewayOrder(params: {
    gateway: 'RAZORPAY' | 'CASHFREE' | 'UPI_DIRECT';
    orderNumber: string;
    amountInRupees: number;
    customerPhone?: string | null;
    customerEmail?: string | null;
  }) {
    if (params.gateway === 'UPI_DIRECT') {
      return {
        gatewayOrderId: `UPI-${params.orderNumber}`,
        upiUri: buildUpiIntentUri({
          orderNumber: params.orderNumber,
          amount: params.amountInRupees,
        }),
      };
    }

    if (params.gateway === 'RAZORPAY' && env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) {
      const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
      const res = (await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${auth}`,
        },
        body: JSON.stringify({
          amount: Math.round(params.amountInRupees * 100),
          currency: 'INR',
          receipt: params.orderNumber,
        }),
      })) as unknown as { ok: boolean; json(): Promise<{ id: string }> };
      if (res.ok) {
        const data = await res.json();
        return { gatewayOrderId: data.id, keyId: env.RAZORPAY_KEY_ID };
      }
    }

    return {
      gatewayOrderId: `${params.gateway}_${params.orderNumber}`,
      mode: 'sandbox_ready',
    };
  },
};
