import { Job } from 'bullmq';
import { BaseWorker } from '@/queues/baseWorker';
import { QueueNames } from '@/queues/queueNames';
import { cpgramsService } from '@/integrations/cpgrams.service';
import { stateMachine } from '@/db/stateMachine';
import { whatsAppService } from '@/integrations/whatsapp.service';
import { db } from '@/db/firestoreInit';
import { ApplicationState } from '@/types';

interface GrievanceJobPayload {
  applicationId: string;
  userId:        string;
  schemeId:      string;
  grievanceText: string;
  filedAt:       number;
}

export class GrievanceWorker extends BaseWorker<GrievanceJobPayload> {
  constructor() {
    super(QueueNames.GRIEVANCE, 3);
  }

  async process(
    job: Job<GrievanceJobPayload>,
  ): Promise<{ grievanceId: string; status: string }> {
    const { applicationId, userId, schemeId, grievanceText } = job.data;

    // ── File grievance with CPGRAMS ───────────────────────────────────────
    const currentState = await stateMachine.getCurrentState(applicationId).catch(() => 'TRACKING' as ApplicationState);

    // Determine ministry from Firestore or default
    const appSnap  = await db.collection('applications').doc(applicationId).get();
    const ministry = appSnap.data()?.ministry ?? 'Ministry of Social Justice';

    const { grievanceId, status } = await cpgramsService.fileGrievance({
      userId,
      applicationId,
      schemeId,
      grievanceText,
      ministry,
    });

    // ── Write audit record ────────────────────────────────────────────────
    await db.collection('audit_trail').doc(grievanceId).set({
      grievanceId,
      applicationId,
      userId,
      schemeId,
      grievanceText,
      status,
      filedAt:   job.data.filedAt,
      createdAt: Date.now(),
    });

    // ── Transition application state → GRIEVANCE_FILED ───────────────────
    try {
      await stateMachine.transition(
        applicationId,
        currentState,
        'GRIEVANCE_FILED',
        `CPGRAMS grievance filed: ${grievanceId}`,
      );
    } catch (err) {
      console.warn(`[GrievanceWorker] State transition failed (may already be GRIEVANCE_FILED): ${(err as Error).message}`);
    }

    // ── Send WhatsApp with grievance ID ───────────────────────────────────
    await whatsAppService
      .sendMessage(
        userId,
        `📋 Your grievance has been filed with CPGRAMS.\n\n` +
        `Grievance ID: *${grievanceId}*\nApplication: ${applicationId}\n\n` +
        `Expected resolution: 30 days. Track at cpgrams.gov.in`,
      )
      .catch(err => console.error('[GrievanceWorker] WhatsApp notification failed:', err));

    return { grievanceId, status };
  }
}

export const grievanceWorker = new GrievanceWorker();
