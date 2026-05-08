import { Queue, Job, JobsOptions } from 'bullmq';
import { redisConnection } from '@/queues/redis.config';

const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 1000 },
  removeOnComplete: { count: 100 },
  removeOnFail:     { count: 50 },
};

export interface QueueMetrics {
  waiting:   number;
  active:    number;
  completed: number;
  failed:    number;
  delayed:   number;
}

export abstract class BaseQueue<T> {
  protected readonly queue: Queue<T>;
  readonly name: string;

  constructor(queueName: string) {
    this.name = queueName;
    this.queue = new Queue<T>(queueName, {
      connection:      redisConnection,
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    });
  }

  async add(jobName: string, data: T, opts?: JobsOptions): Promise<Job<T>> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this.queue.add(jobName as any, data as any, opts) as unknown as Promise<Job<T>>;
  }

  async addBulk(
    jobs: Array<{ name: string; data: T; opts?: JobsOptions }>,
  ): Promise<Job<T>[]> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this.queue.addBulk(jobs as any) as unknown as Promise<Job<T>[]>;
  }

  async getJob(jobId: string): Promise<Job<T> | undefined> {
    return this.queue.getJob(jobId);
  }

  async getWaiting(): Promise<Job<T>[]> {
    return this.queue.getWaiting();
  }

  async getFailed(): Promise<Job<T>[]> {
    return this.queue.getFailed();
  }

  async getCompleted(): Promise<Job<T>[]> {
    return this.queue.getCompleted();
  }

  async pause(): Promise<void> {
    return this.queue.pause();
  }

  async resume(): Promise<void> {
    return this.queue.resume();
  }

  async obliterate(): Promise<void> {
    await this.queue.drain();
    await this.queue.obliterate({ force: true });
  }

  async getMetrics(): Promise<QueueMetrics> {
    const counts = await this.queue.getJobCounts(
      'waiting', 'active', 'completed', 'failed', 'delayed',
    );
    return {
      waiting:   counts.waiting   ?? 0,
      active:    counts.active    ?? 0,
      completed: counts.completed ?? 0,
      failed:    counts.failed    ?? 0,
      delayed:   counts.delayed   ?? 0,
    };
  }
}
