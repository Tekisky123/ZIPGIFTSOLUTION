import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma, Prisma } from '@gso/database';
import { NotificationsService } from '../modules/notifications/notifications.service.js';

describe('Phase 11: WhatsApp Notifications & Celebration Reminder Scheduler', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('sends order dispatch WhatsApp + SMS templates and persists NotificationLogs', async () => {
    vi.spyOn(prisma.order, 'findUnique').mockResolvedValueOnce({
      id: 'ord-wa-1',
      orderNumber: 'GSO-WA-01',
      grandTotal: new Prisma.Decimal(1499),
      guestPhone: '+919876543210',
      customer: { fullName: 'Priya', phone: '+919876543210' },
      shipments: [{ courierName: 'BlueDart', awbCode: 'AWB12345' }],
    } as never);

    const logSpy = vi
      .spyOn(prisma.notificationLog, 'create')
      .mockResolvedValueOnce({
        id: 'nlog-wa-1',
        channel: 'WHATSAPP',
        status: 'SENT',
        templateName: 'dispatch_notification',
      } as never)
      .mockResolvedValueOnce({
        id: 'nlog-sms-1',
        channel: 'SMS',
        status: 'SENT',
        templateName: 'dispatch_notification',
      } as never);

    const log = await NotificationsService.sendOrderEvent('ord-wa-1', 'DISPATCHED');
    expect(log?.status).toBe('SENT');
    expect(log?.channels).toHaveLength(2);
    expect(log?.trackingUrl).toContain('GSO-WA-01');
    expect(logSpy).toHaveBeenCalledTimes(2);
  });

  it('triggers upcoming birthday/anniversary reminders once per year without duplicates', async () => {
    const today = new Date(2026, 11, 12); // Dec 12, 2026
    vi.spyOn(prisma.reminderEvent, 'findMany').mockResolvedValueOnce([
      {
        id: 'rem-due',
        eventType: 'BIRTHDAY',
        personName: 'Sneha',
        eventDate: new Date(1996, 11, 14), // Dec 14 -> 2 days away (<= 3)
        remindDaysBefore: 3,
        lastNotifiedYear: null,
        customer: { id: 'cust-1', fullName: 'Rahul', phone: '+919876543210' },
      },
      {
        id: 'rem-far',
        eventType: 'ANNIVERSARY',
        personName: 'Parents',
        eventDate: new Date(1990, 11, 25), // 13 days away (> 3)
        remindDaysBefore: 3,
        lastNotifiedYear: null,
        customer: { id: 'cust-1', fullName: 'Rahul', phone: '+919876543210' },
      },
    ] as never);

    vi.spyOn(prisma.notificationLog, 'create').mockResolvedValue({} as never);
    const updateSpy = vi.spyOn(prisma.reminderEvent, 'update').mockResolvedValue({} as never);

    const summary = await NotificationsService.processUpcomingReminders(today);
    expect(summary.checked).toBe(2);
    expect(summary.sentCount).toBe(1);
    expect(updateSpy).toHaveBeenCalledWith({
      where: { id: 'rem-due' },
      data: { lastNotifiedYear: 2026 },
    });
  });
});
