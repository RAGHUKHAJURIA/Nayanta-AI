import { db } from '@/db/firestoreInit';
import { whatsAppService } from '@/integrations/whatsapp.service';
import { statusQueue } from '@/queues/queues/StatusQueue';
import { ApplicationState, Application } from '@/types';

// ─── All 13 states ────────────────────────────────────────────────────────────
export const STATES = {
  PENDING:          'PENDING',
  MATCHED:          'MATCHED',
  DOCS_PENDING:     'DOCS_PENDING',
  VALIDATING:       'VALIDATING',
  DRAFTING:         'DRAFTING',
  REVIEW:           'REVIEW',
  SUBMITTED:        'SUBMITTED',
  TRACKING:         'TRACKING',
  GRIEVANCE_FILED:  'GRIEVANCE_FILED',
  RECEIVED:         'RECEIVED',
  RENEWAL_DUE:      'RENEWAL_DUE',
  REJECTED:         'REJECTED',
} as const;

// ─── Transition map ───────────────────────────────────────────────────────────
export const TRANSITIONS: Record<ApplicationState, ApplicationState[]> = {
  PENDING:         ['MATCHED',    'REJECTED'],
  MATCHED:         ['DOCS_PENDING', 'REJECTED'],
  DOCS_PENDING:    ['VALIDATING', 'REJECTED'],
  VALIDATING:      ['DRAFTING',   'DOCS_PENDING', 'REJECTED'],
  DRAFTING:        ['REVIEW',     'REJECTED'],
  REVIEW:          ['SUBMITTED',  'DRAFTING', 'REJECTED'],
  SUBMITTED:       ['TRACKING',   'REJECTED'],
  TRACKING:        ['RECEIVED',   'GRIEVANCE_FILED', 'RENEWAL_DUE', 'REJECTED'],
  GRIEVANCE_FILED: ['TRACKING',   'REJECTED'],
  RECEIVED:        ['RENEWAL_DUE'],
  RENEWAL_DUE:     ['PENDING'],
  REJECTED:        [],
};

export class StateMachine {
  // ── canTransition ─────────────────────────────────────────────────────────
  canTransition(from: ApplicationState, to: ApplicationState): boolean {
    return (TRANSITIONS[from] ?? []).includes(to);
  }

  // ── transition ───────────────────────────────────────────────────────────
  async transition(
    applicationId: string,
    from: ApplicationState,
    to: ApplicationState,
    reason?: string,
  ): Promise<Application> {
    if (!this.canTransition(from, to)) {
      throw new Error(
        `[StateMachine] Invalid transition ${from} → ${to} for application ${applicationId}`,
      );
    }

    const ref        = db.collection('applications').doc(applicationId);
    const snap       = await ref.get();
    const now        = new Date();
    const historyEntry = { fromState: from, toState: to, timestamp: now, reason: reason ?? '' };

    if (!snap.exists) {
      // Create minimal skeleton if not present
      await ref.set({
        id:        applicationId,
        state:     to,
        updatedAt: now,
        history:   [historyEntry],
      });
    } else {
      await ref.update({
        state:     to,
        updatedAt: now,
        history:   [...(snap.data()?.history ?? []), historyEntry],
      });
    }

    const updated = await ref.get();
    const app     = { id: applicationId, ...updated.data() } as Application;

    // ── Dispatch WhatsApp notification (fire-and-forget, non-blocking) ───
    const userId = app.userId;
    if (userId) {
      whatsAppService
        .sendStatusUpdate(userId, applicationId, to, app.schemeId ?? '')
        .catch(err => console.error('[StateMachine] WhatsApp notification failed:', err));
    }

    // ── Dispatch StatusQueue job ─────────────────────────────────────────
    await statusQueue
      .add('state-transition', {
        applicationId,
        fromState: from,
        toState:   to,
        userId:    userId ?? '',
        reason,
      })
      .catch(err => console.error('[StateMachine] StatusQueue dispatch failed:', err));

    return app;
  }

  // ── getCurrentState ───────────────────────────────────────────────────────
  async getCurrentState(applicationId: string): Promise<ApplicationState> {
    const snap = await db.collection('applications').doc(applicationId).get();
    if (!snap.exists) {
      throw new Error(`[StateMachine] Application ${applicationId} not found`);
    }
    return snap.data()!.state as ApplicationState;
  }

  // ── getHistory ────────────────────────────────────────────────────────────
  async getHistory(applicationId: string): Promise<Application['history']> {
    const snap = await db.collection('applications').doc(applicationId).get();
    if (!snap.exists) {
      throw new Error(`[StateMachine] Application ${applicationId} not found`);
    }
    return (snap.data()?.history ?? []) as Application['history'];
  }
}

export const stateMachine = new StateMachine();
