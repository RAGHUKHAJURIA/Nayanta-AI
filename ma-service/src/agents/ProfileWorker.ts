import { Job } from 'bullmq';
import { z } from 'zod';
import { BaseWorker } from '@/queues/baseWorker';
import { profileQueue } from '@/queues/queues/ProfileQueue';
import { db } from '@/db/firestoreInit';
import { QueueNames } from '@/queues/queueNames';
import { UserProfile } from '@/types';

// ─── Zod schema matching UserProfile ─────────────────────────────────────────
const UserProfileSchema = z.object({
  id:            z.string().min(1),
  name:          z.string().min(1),
  age:           z.coerce.number().int().min(0).max(150),
  income:        z.coerce.number().min(0),
  category:      z.enum(['SC', 'ST', 'OBC', 'General']),
  state:         z.string().min(1),
  district:      z.string().min(1),
  cohort:        z.enum(['Student', 'SMB', 'NGO', 'Orphanage']),
  registrations: z.array(z.string()).default([]),
  createdAt:     z.coerce.date(),
});

interface ProfileJobPayload {
  userId:      string;
  profileData: UserProfile;
}

export class ProfileWorker extends BaseWorker<ProfileJobPayload> {
  constructor() {
    super(QueueNames.PROFILE, 5);
  }

  async process(job: Job<ProfileJobPayload>): Promise<{ success: boolean; userId: string }> {
    const { userId, profileData } = job.data;

    // ── Validate ──────────────────────────────────────────────────────────
    const parsed = UserProfileSchema.parse(profileData);

    // ── Normalize ─────────────────────────────────────────────────────────
    const normalized: UserProfile = {
      ...parsed,
      name:     parsed.name.trim(),
      state:    parsed.state.trim(),
      district: parsed.district.trim(),
    };

    // ── Write to Firestore ────────────────────────────────────────────────
    await db.collection('users').doc(userId).set(normalized, { merge: true });

    // ── Audit record ──────────────────────────────────────────────────────
    await db.collection('audit_trail').doc(job.id ?? userId).set({
      jobId:     job.id,
      queueName: QueueNames.PROFILE,
      action:    'profile_upserted',
      userId,
      timestamp: Date.now(),
    });

    return { success: true, userId };
  }
}

export const profileWorker = new ProfileWorker();

// Register worker with its queue instance (ensures it's consuming jobs)
void profileQueue;
