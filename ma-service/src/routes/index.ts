import { Router, Request, Response } from 'express';
import { queueManager } from '@/queues/QueueManager';
import { QueueNames } from '@/queues/queueNames';
import { stateMachine } from '@/db/stateMachine';
import { checkRedisHealth } from '@/queues/redis.config';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

// ─── Existing queue management routes ────────────────────────────────────────

// GET /api/queues/metrics
router.get('/queues/metrics', async (_req: Request, res: Response) => {
  try {
    const metrics = await queueManager.getAllMetrics();
    res.json(metrics);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch queue metrics', message: (err as Error).message });
  }
});

// POST /api/queues/pause
router.post('/queues/pause', async (_req: Request, res: Response) => {
  try {
    await queueManager.pauseAll();
    res.json({ status: 'paused' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to pause queues', message: (err as Error).message });
  }
});

// POST /api/queues/resume
router.post('/queues/resume', async (_req: Request, res: Response) => {
  try {
    await queueManager.resumeAll();
    res.json({ status: 'resumed' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to resume queues', message: (err as Error).message });
  }
});

// ─── Profile ──────────────────────────────────────────────────────────────────

// POST /api/profile/submit
router.post('/profile/submit', async (req: Request, res: Response) => {
  try {
    const { userId, profileData } = req.body as { userId: string; profileData: unknown };
    if (!userId || !profileData) {
      res.status(400).json({ error: 'userId and profileData are required' });
      return;
    }
    const queue = queueManager.getQueue(QueueNames.PROFILE);
    const job   = await queue.add('profile-submit', { userId, profileData });
    res.json({ jobId: job.id, status: 'queued' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to queue profile job', message: (err as Error).message });
  }
});

// ─── Eligibility ──────────────────────────────────────────────────────────────

// POST /api/eligibility/check
router.post('/eligibility/check', async (req: Request, res: Response) => {
  try {
    const { userId, applicationId, profile, activeSchemeIds = [] } = req.body as {
      userId: string; applicationId?: string; profile: unknown; activeSchemeIds?: string[];
    };
    if (!userId || !profile) {
      res.status(400).json({ error: 'userId and profile are required' });
      return;
    }
    const appId = applicationId ?? `app_${uuidv4()}`;
    const queue  = queueManager.getQueue(QueueNames.ELIGIBILITY);
    const job    = await queue.add('eligibility-check', { userId, applicationId: appId, profile, activeSchemeIds });
    res.json({ jobId: job.id, applicationId: appId, status: 'queued' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to queue eligibility job', message: (err as Error).message });
  }
});

// ─── Documents ────────────────────────────────────────────────────────────────

// POST /api/documents/validate
router.post('/documents/validate', async (req: Request, res: Response) => {
  try {
    const { userId, applicationId, documentUrl, documentType } = req.body as {
      userId: string; applicationId: string; documentUrl: string; documentType: string;
    };
    if (!userId || !applicationId || !documentUrl || !documentType) {
      res.status(400).json({ error: 'userId, applicationId, documentUrl, documentType are required' });
      return;
    }
    const queue = queueManager.getQueue(QueueNames.DOCS);
    const job   = await queue.add('document-validate', { userId, applicationId, documentUrl, documentType });
    res.json({ jobId: job.id, status: 'queued' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to queue document validation job', message: (err as Error).message });
  }
});

// ─── Notifications ────────────────────────────────────────────────────────────

// POST /api/notify/whatsapp
router.post('/notify/whatsapp', async (req: Request, res: Response) => {
  try {
    const { userId, to, message } = req.body as { userId: string; to: string; message: string };
    if (!userId || !to || !message) {
      res.status(400).json({ error: 'userId, to, and message are required' });
      return;
    }
    const queue = queueManager.getQueue(QueueNames.NOTIFICATIONS);
    const job   = await queue.add('notify-whatsapp', { userId, to, message, channel: 'whatsapp' });
    res.json({ jobId: job.id, status: 'queued' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to queue notification', message: (err as Error).message });
  }
});

// ─── Grievance ────────────────────────────────────────────────────────────────

// POST /api/grievance/file
router.post('/grievance/file', async (req: Request, res: Response) => {
  try {
    const { userId, applicationId, schemeId, grievanceText } = req.body as {
      userId: string; applicationId: string; schemeId: string; grievanceText: string;
    };
    if (!userId || !applicationId || !schemeId || !grievanceText) {
      res.status(400).json({ error: 'userId, applicationId, schemeId, grievanceText are required' });
      return;
    }
    const queue = queueManager.getQueue(QueueNames.GRIEVANCE);
    const job   = await queue.add('grievance-file', { userId, applicationId, schemeId, grievanceText, filedAt: Date.now() });
    res.json({ jobId: job.id, status: 'queued' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to queue grievance job', message: (err as Error).message });
  }
});

// ─── Application tracking ─────────────────────────────────────────────────────

// GET /api/track/:applicationId
router.get('/track/:applicationId', async (req: Request, res: Response) => {
  try {
    const { applicationId } = req.params;
    const [currentState, history] = await Promise.all([
      stateMachine.getCurrentState(applicationId),
      stateMachine.getHistory(applicationId),
    ]);
    res.json({ applicationId, currentState, history });
  } catch (err) {
    res.status(404).json({ error: 'Application not found', message: (err as Error).message });
  }
});

// ─── Health check ─────────────────────────────────────────────────────────────

// GET /api/health
router.get('/health', async (_req: Request, res: Response) => {
  try {
    const redisHealthy = await checkRedisHealth();
    res.json({
      status:     'ok',
      service:    'ma-service',
      timestamp:  new Date().toISOString(),
      workers:    5,
      queues:     8,
      redisHealthy,
      collections: 7,
    });
  } catch (err) {
    res.status(500).json({ status: 'degraded', error: (err as Error).message });
  }
});

export default router;
