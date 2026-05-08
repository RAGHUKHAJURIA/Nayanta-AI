import { BaseQueue } from '@/queues/baseQueue';
import { QueueNames } from '@/queues/queueNames';

export interface CSRPayload {
  ngoId: string;
  ngoProfileText: string;
  mandateIds: string[];
}

export class CSRQueue extends BaseQueue<CSRPayload> {
  constructor() {
    super(QueueNames.CSR);
  }
}

export const csrQueue = new CSRQueue();
