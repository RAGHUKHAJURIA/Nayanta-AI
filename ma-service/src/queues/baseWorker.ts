import { Worker, Job } from 'bullmq';
import { redisConnection } from '@/queues/redis.config';
import { db } from '@/db/firestoreInit';

export abstract class BaseWorker<T> {
  protected readonly worker: Worker<T>;
  private running = true;

  constructor(queueName: string, concurrency: number = 5) {
    this.worker = new Worker<T>(
      queueName,
      async (job: Job<T>) => this.process(job),
      { connection: redisConnection, concurrency },
    );

    // ── Event handlers ─────────────────────────────────────────────────────
    this.worker.on('completed', (job: Job<T>) => {
      console.log(`[${queueName}] Job ${job.id} completed`);
    });

    this.worker.on('failed', async (job: Job<T> | undefined, error: Error) => {
      const jobId = job?.id ?? 'unknown';
      console.error(`[${queueName}] Job ${jobId} failed: ${error.message}`);

      try {
        await db.collection('audit_trail').doc(jobId).set({
          jobId,
          queueName,
          error:      error.message,
          failedAt:   Date.now(),
          attempts:   job?.attemptsMade ?? 0,
        });
      } catch (auditErr) {
        console.error(`[${queueName}] Failed to write audit record for job ${jobId}:`, auditErr);
      }
    });

    this.worker.on('stalled', (jobId: string) => {
      console.warn(`[${queueName}] Job ${jobId} stalled`);
    });

    this.worker.on('progress', (job: Job<T>, progress: number | object) => {
      console.log(`[${queueName}] Job ${job.id} progress: ${progress}%`);
    });
  }

  abstract process(job: Job<T>): Promise<unknown>;

  async close(): Promise<void> {
    this.running = false;
    await this.worker.close();
  }

  isRunning(): boolean {
    return this.running;
  }
}
