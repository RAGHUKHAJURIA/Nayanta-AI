import { BaseQueue } from '@/queues/baseQueue';
import { QueueNames } from '@/queues/queueNames';

export interface DraftingPayload {
  applicationId: string;
  schemeId: string;
  userId: string;
  eligibilityScore: number;
}

export class DraftingQueue extends BaseQueue<DraftingPayload> {
  constructor() {
    super(QueueNames.DRAFTING);
  }
}

export const draftingQueue = new DraftingQueue();
