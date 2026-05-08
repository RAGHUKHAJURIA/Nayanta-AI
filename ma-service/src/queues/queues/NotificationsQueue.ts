import { BaseQueue } from '@/queues/baseQueue';
import { QueueNames } from '@/queues/queueNames';

export interface NotificationsPayload {
  userId: string;
  channel: 'whatsapp' | 'sms' | 'call';
  message: string;
  to: string;
}

export class NotificationsQueue extends BaseQueue<NotificationsPayload> {
  constructor() {
    super(QueueNames.NOTIFICATIONS);
  }
}

export const notificationsQueue = new NotificationsQueue();
