import { BaseQueue } from '@/queues/baseQueue';
import { QueueNames } from '@/queues/queueNames';
import { UserProfile } from '@/types';

export interface EligibilityPayload {
  userId: string;
  applicationId: string;
  profile: UserProfile;
  activeSchemeIds: string[];
}

export class EligibilityQueue extends BaseQueue<EligibilityPayload> {
  constructor() {
    super(QueueNames.ELIGIBILITY);
  }
}

export const eligibilityQueue = new EligibilityQueue();
