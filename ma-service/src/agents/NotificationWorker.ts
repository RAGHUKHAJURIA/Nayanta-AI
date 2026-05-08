import { Job } from 'bullmq';
import { BaseWorker } from '@/queues/baseWorker';
import { QueueNames } from '@/queues/queueNames';
import { whatsAppService } from '@/integrations/whatsapp.service';
import { exotelService } from '@/integrations/exotel.service';
import { db } from '@/db/firestoreInit';

interface NotificationJobPayload {
  userId:  string;
  channel: 'whatsapp' | 'sms' | 'call';
  message: string;
  to:      string;
}

export class NotificationWorker extends BaseWorker<NotificationJobPayload> {
  constructor() {
    super(QueueNames.NOTIFICATIONS, 10);
  }

  async process(
    job: Job<NotificationJobPayload>,
  ): Promise<{ delivered: boolean; channel: string }> {
    const { channel, message, to, userId } = job.data;
    let deliveryResult: Record<string, unknown> = {};

    if (channel === 'whatsapp' || channel === 'sms') {
      const result = await whatsAppService.sendMessage(to, message);
      deliveryResult = result;
    } else if (channel === 'call') {
      const result = await exotelService.scheduleCall(
        to,
        process.env.EXOTEL_CALLER_ID ?? to,
        message,
      );
      deliveryResult = result;
    }

    // ── Log delivery to Firestore ─────────────────────────────────────────
    await db
      .collection('notifications')
      .doc(job.id ?? `notif_${Date.now()}`)
      .set({
        jobId:         job.id,
        userId,
        channel,
        to,
        message,
        deliveryResult,
        deliveredAt:   Date.now(),
      });

    return { delivered: true, channel };
  }
}

export const notificationWorker = new NotificationWorker();
