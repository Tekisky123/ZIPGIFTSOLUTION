import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { calculateGstLine } from '@gso/shared';
import { createApp } from '../app.js';

describe('Phase 1 API Foundation & Shared GST Engine', () => {
  const app = createApp();

  it('GET /api/v1/healthz returns service status ok and request-id header', async () => {
    const res = await request(app).get('/api/v1/healthz');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.service).toBe('giftsolutiononline-api');
    expect(res.body.data.status).toBe('ok');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('GET /api/v1/unknown returns standardized 404 JSON error', async () => {
    const res = await request(app).get('/api/v1/unknown');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('calculates intra-state (Maharashtra) tax-inclusive GST into CGST + SGST accurately', () => {
    const line = calculateGstLine({
      unitPrice: 1180,
      quantity: 1,
      gstRatePercent: 18,
      isTaxInclusive: true,
      originStateCode: '27',
      destinationStateCode: '27',
    });

    expect(line.isIntraState).toBe(true);
    expect(line.taxableAmount).toBe(1000);
    expect(line.cgstAmount).toBe(90);
    expect(line.sgstAmount).toBe(90);
    expect(line.igstAmount).toBe(0);
    expect(line.lineTotal).toBe(1180);
  });

  it('calculates inter-state GST into IGST accurately', () => {
    const line = calculateGstLine({
      unitPrice: 1000,
      quantity: 2,
      discountAmount: 200,
      gstRatePercent: 18,
      isTaxInclusive: false,
      originStateCode: '27',
      destinationStateCode: '29',
    });

    expect(line.isIntraState).toBe(false);
    expect(line.taxableAmount).toBe(1800);
    expect(line.cgstAmount).toBe(0);
    expect(line.sgstAmount).toBe(0);
    expect(line.igstAmount).toBe(324);
    expect(line.lineTotal).toBe(2124);
  });
});
