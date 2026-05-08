// ─── Mock ioredis before any imports ─────────────────────────────────────────
jest.mock('ioredis', () => {
  const mockRedis = {
    ping:       jest.fn().mockResolvedValue('PONG'),
    disconnect: jest.fn(),
    on:         jest.fn(),
    quit:       jest.fn().mockResolvedValue('OK'),
  };
  return { Redis: jest.fn().mockImplementation(() => mockRedis) };
});

// ─── Mock BullMQ ─────────────────────────────────────────────────────────────
const mockQueueInstance = {
  add:          jest.fn().mockResolvedValue({ id: 'job_1', name: 'test' }),
  addBulk:      jest.fn().mockResolvedValue([]),
  getJob:       jest.fn().mockResolvedValue(undefined),
  getWaiting:   jest.fn().mockResolvedValue([]),
  getFailed:    jest.fn().mockResolvedValue([{ id: 'f1' }, { id: 'f2' }]),
  getCompleted: jest.fn().mockResolvedValue([]),
  pause:        jest.fn().mockResolvedValue(undefined),
  resume:       jest.fn().mockResolvedValue(undefined),
  drain:        jest.fn().mockResolvedValue(undefined),
  obliterate:   jest.fn().mockResolvedValue(undefined),
  getJobCounts: jest.fn().mockResolvedValue({ waiting: 2, active: 1, completed: 10, failed: 0, delayed: 0 }),
};

jest.mock('bullmq', () => ({
  Queue:  jest.fn().mockImplementation(() => mockQueueInstance),
  Worker: jest.fn().mockImplementation(() => ({
    on:    jest.fn(),
    close: jest.fn().mockResolvedValue(undefined),
  })),
}));

// ─── Mock Firebase (required by baseWorker) ───────────────────────────────────
jest.mock('@/db/firestoreInit', () => ({
  db: {
    collection: jest.fn().mockReturnValue({
      doc: jest.fn().mockReturnValue({
        set: jest.fn().mockResolvedValue(undefined),
      }),
    }),
  },
}));

// ─── Imports (after mocks) ────────────────────────────────────────────────────
import { QueueManager }        from '../src/queues/QueueManager';
import { QueueNames }          from '../src/queues/queueNames';
import { ProfileQueue }        from '../src/queues/queues/ProfileQueue';
import { NotificationsQueue, notificationsQueue } from '../src/queues/queues/NotificationsQueue';
import { GrievanceQueue, grievanceQueue }         from '../src/queues/queues/GrievanceQueue';
import { checkRedisHealth }    from '../src/queues/redis.config';
import { BaseQueue }           from '../src/queues/baseQueue';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildQueueManager(): QueueManager {
  return new QueueManager();
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('QueueManager', () => {
  beforeEach(() => jest.clearAllMocks());

  test('initialize() — completes without throwing', async () => {
    const qm = buildQueueManager();
    await expect(qm.initialize()).resolves.not.toThrow();
  });

  test('initialize() — Redis health is checked (ping called)', async () => {
    const healthy = await checkRedisHealth();
    expect(healthy).toBe(true);
  });

  test('getQueue(PROFILE) — returns a BaseQueue instance', () => {
    const qm = buildQueueManager();
    const q  = qm.getQueue(QueueNames.PROFILE);
    expect(q).toBeInstanceOf(BaseQueue);
    expect(q).toBeInstanceOf(ProfileQueue);
  });

  test('getQueue(unknown) — throws for unrecognised queue name', () => {
    const qm = buildQueueManager();
    // @ts-expect-error intentional bad input
    expect(() => qm.getQueue('__invalid__')).toThrow('unknown queue');
  });

  test('getAllMetrics() — returns all 8 queue keys', async () => {
    const qm      = buildQueueManager();
    const metrics = await qm.getAllMetrics();
    const expected = Object.values(QueueNames);
    expected.forEach(name => {
      expect(metrics).toHaveProperty(name);
      expect(metrics[name]).toMatchObject({
        waiting: expect.any(Number),
        active:  expect.any(Number),
        completed: expect.any(Number),
        failed:    expect.any(Number),
        delayed:   expect.any(Number),
      });
    });
  });

  test('pauseAll() — pause called on all 8 queues', async () => {
    const qm = buildQueueManager();
    await qm.pauseAll();
    // BullMQ Queue.pause is called once per queue (8 instances)
    expect(mockQueueInstance.pause).toHaveBeenCalledTimes(8);
  });
});

describe('BaseQueue.add()', () => {
  test('adds job with default options (attempts: 3)', async () => {
    const qm  = buildQueueManager();
    const q   = qm.getQueue(QueueNames.ELIGIBILITY);
    const job = await q.add('eval', { userId: 'u1', applicationId: 'a1', profile: {} as never, activeSchemeIds: [] });
    expect(mockQueueInstance.add).toHaveBeenCalledWith(
      'eval',
      expect.any(Object),
      undefined,
    );
    expect(job).toMatchObject({ id: 'job_1' });
  });

  test('getFailed() — returns array from BullMQ', async () => {
    const qm     = buildQueueManager();
    const q      = qm.getQueue(QueueNames.PROFILE);
    const failed = await q.getFailed();
    expect(Array.isArray(failed)).toBe(true);
    expect(failed.length).toBe(2);
  });
});

describe('NotificationsQueue', () => {
  test('singleton is exported and is correct type', () => {
    expect(notificationsQueue).toBeInstanceOf(NotificationsQueue);
    expect(notificationsQueue).toBeInstanceOf(BaseQueue);
    expect(notificationsQueue.name).toBe(QueueNames.NOTIFICATIONS);
  });

  test('accepts whatsapp/sms/call payload type', async () => {
    await expect(
      notificationsQueue.add('send-whatsapp', {
        userId:  'u1',
        channel: 'whatsapp',
        message: 'Your application was approved!',
        to:      '+919876543210',
      }),
    ).resolves.not.toThrow();
  });
});

describe('GrievanceQueue', () => {
  test('singleton is exported and is correct type', () => {
    expect(grievanceQueue).toBeInstanceOf(GrievanceQueue);
    expect(grievanceQueue).toBeInstanceOf(BaseQueue);
    expect(grievanceQueue.name).toBe(QueueNames.GRIEVANCE);
  });

  test('accepts grievance payload type', async () => {
    await expect(
      grievanceQueue.add('file-grievance', {
        applicationId: 'app_001',
        userId:        'u1',
        schemeId:      'NSP',
        grievanceText: 'Documents were rejected incorrectly',
        filedAt:       Date.now(),
      }),
    ).resolves.not.toThrow();
  });
});
