import { BaseQueue } from '@/queues/baseQueue';
import { QueueNames } from '@/queues/queueNames';
import { UserProfile } from '@/types';

export interface ProfilePayload {
  userId: string;
  profileData: UserProfile;
}

export class ProfileQueue extends BaseQueue<ProfilePayload> {
  constructor() {
    super(QueueNames.PROFILE);
  }
}

export const profileQueue = new ProfileQueue();
