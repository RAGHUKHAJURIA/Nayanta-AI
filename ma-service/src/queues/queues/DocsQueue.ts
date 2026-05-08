import { BaseQueue } from '@/queues/baseQueue';
import { QueueNames } from '@/queues/queueNames';

export interface DocsPayload {
  applicationId: string;
  schemeId: string;
  documents: Array<{ name: string; url: string; mimeType: string }>;
}

export class DocsQueue extends BaseQueue<DocsPayload> {
  constructor() {
    super(QueueNames.DOCS);
  }
}

export const docsQueue = new DocsQueue();
