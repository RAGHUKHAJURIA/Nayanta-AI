import { checkRedisHealth } from '@/queues/redis.config';
import { QueueNames } from '@/queues/queueNames';
import { BaseQueue, QueueMetrics } from '@/queues/baseQueue';
import { ProfileQueue,       profileQueue }       from '@/queues/queues/ProfileQueue';
import { EligibilityQueue,   eligibilityQueue }   from '@/queues/queues/EligibilityQueue';
import { DocsQueue,          docsQueue }          from '@/queues/queues/DocsQueue';
import { DraftingQueue,      draftingQueue }      from '@/queues/queues/DraftingQueue';
import { StatusQueue,        statusQueue }        from '@/queues/queues/StatusQueue';
import { CSRQueue,           csrQueue }           from '@/queues/queues/CSRQueue';
import { NotificationsQueue, notificationsQueue } from '@/queues/queues/NotificationsQueue';
import { GrievanceQueue,     grievanceQueue }     from '@/queues/queues/GrievanceQueue';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyQueue = BaseQueue<any>;

export class QueueManager {
  // Typed map from queue name → queue instance
  private readonly queues: Map<string, AnyQueue> = new Map<string, AnyQueue>([
    [QueueNames.PROFILE,       profileQueue       as AnyQueue],
    [QueueNames.ELIGIBILITY,   eligibilityQueue   as AnyQueue],
    [QueueNames.DOCS,          docsQueue          as AnyQueue],
    [QueueNames.DRAFTING,      draftingQueue      as AnyQueue],
    [QueueNames.STATUS,        statusQueue        as AnyQueue],
    [QueueNames.CSR,           csrQueue           as AnyQueue],
    [QueueNames.NOTIFICATIONS, notificationsQueue as AnyQueue],
    [QueueNames.GRIEVANCE,     grievanceQueue     as AnyQueue],
  ]);

  async initialize(): Promise<void> {
    const healthy = await checkRedisHealth();
    if (!healthy) {
      console.warn('[QueueManager] Redis health check returned false — queues may not be available');
    }

    for (const [name] of this.queues) {
      console.log(`[QueueManager] ✓ Queue ready: ${name}`);
    }
  }

  getQueue(name: QueueNames): AnyQueue {
    const q = this.queues.get(name);
    if (!q) throw new Error(`QueueManager: unknown queue "${name}"`);
    return q;
  }

  async getAllMetrics(): Promise<Record<string, QueueMetrics>> {
    const result: Record<string, QueueMetrics> = {};
    await Promise.all(
      Array.from(this.queues.entries()).map(async ([name, q]) => {
        result[name] = await q.getMetrics();
      }),
    );
    return result;
  }

  async pauseAll(): Promise<void> {
    await Promise.all(Array.from(this.queues.values()).map(q => q.pause()));
  }

  async resumeAll(): Promise<void> {
    await Promise.all(Array.from(this.queues.values()).map(q => q.resume()));
  }

  // closeAll is a no-op at queue level (workers own their close lifecycle),
  // but exposed for controlled shutdown hooks.
  async closeAll(): Promise<void> {
    console.log('[QueueManager] closeAll called — workers should be closed by their owners');
  }
}

export const queueManager = new QueueManager();
