import { BaseQueue } from '@/queues/baseQueue';
import { QueueNames } from '@/queues/queueNames';

export interface StatusPayload {
  applicationId: string;
  fromState: string;
  toState: string;
  userId: string;
  reason?: string;
}

export class StatusQueue extends BaseQueue<StatusPayload> {
  constructor() {
    super(QueueNames.STATUS);
  }
}

export const statusQueue = new StatusQueue();
