import { BaseQueue } from '@/queues/baseQueue';
import { QueueNames } from '@/queues/queueNames';

export interface GrievancePayload {
  applicationId: string;
  userId: string;
  schemeId: string;
  grievanceText: string;
  filedAt: number;
}

export class GrievanceQueue extends BaseQueue<GrievancePayload> {
  constructor() {
    super(QueueNames.GRIEVANCE);
  }
}

export const grievanceQueue = new GrievanceQueue();
