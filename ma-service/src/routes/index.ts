import { Router, Request, Response } from 'express';
import { queueManager } from '@/queues/QueueManager';

const router = Router();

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

export default router;
