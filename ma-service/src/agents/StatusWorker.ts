import { Job } from 'bullmq';
import { BaseWorker } from '@/queues/baseWorker';
import { QueueNames } from '@/queues/queueNames';
import { stateMachine } from '@/db/stateMachine';
import { grievanceQueue } from '@/queues/queues/GrievanceQueue';
import { whatsAppService } from '@/integrations/whatsapp.service';
import { db } from '@/db/firestoreInit';
import { ApplicationState } from '@/types';

interface StatusJobPayload {
  applicationId: string;
  fromState:     string;
  toState:       string;
  userId:        string;
  reason?:       string;
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export class StatusWorker extends BaseWorker<StatusJobPayload> {
  constructor() {
    super(QueueNames.STATUS, 5);
  }

  async process(job: Job<StatusJobPayload>): Promise<{ applicationId: string; newState: string }> {
    const { applicationId, fromState, toState, userId, reason } = job.data;

    // ── Perform the state transition ──────────────────────────────────────
    const app = await stateMachine.transition(
      applicationId,
      fromState as ApplicationState,
      toState   as ApplicationState,
      reason,
    );

    // ── Auto-grievance after 30+ days in TRACKING ─────────────────────────
    if (toState === 'TRACKING') {
      const history  = app.history ?? [];
      const trackEntry = [...history].reverse().find(h => h.to === 'TRACKING');
      if (trackEntry) {
        const entryTime  = new Date(trackEntry.timestamp).getTime();
        const staleDays  = Date.now() - entryTime;
        if (staleDays >= THIRTY_DAYS_MS) {
          const snap = await db.collection('applications').doc(applicationId).get();
          const data  = snap.data() ?? {};
          await grievanceQueue.add('auto-grievance', {
            applicationId,
            userId,
            schemeId:     data.schemeId ?? '',
            grievanceText:'Application has been in TRACKING state for more than 30 days without resolution.',
            filedAt:      Date.now(),
          });
          console.log(`[StatusWorker] Auto-grievance queued for application ${applicationId}`);
        }
      }
    }

    // ── Deadline reminder on RENEWAL_DUE ─────────────────────────────────
    if (toState === 'RENEWAL_DUE' && userId) {
      await whatsAppService
        .sendDeadlineReminder(userId, applicationId, 30, app.schemeId ?? 'your scheme')
        .catch(err => console.error('[StatusWorker] Deadline reminder failed:', err));
    }

    return { applicationId, newState: toState };
  }
}

export const statusWorker = new StatusWorker();
