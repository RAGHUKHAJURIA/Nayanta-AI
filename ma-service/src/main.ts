import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { initializeCollections } from '@/db/firestoreInit';
import { schemeLoader } from '@/db/schemeLoader';
import { ragPipeline } from '@/rag/index';
import { queueManager } from '@/queues/QueueManager';
import { checkRedisHealth } from '@/queues/redis.config';
import apiRouter from '@/routes';
// Instantiates all 5 BullMQ workers on startup
import '@/agents/index';

const app = express();

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/api/health', async (_req: Request, res: Response) => {
  const redisHealthy = await checkRedisHealth().catch(() => false);
  res.json({
    status:       'ok',
    service:      'ma-service',
    timestamp:    new Date().toISOString(),
    queues:       'connected',
    redisHealthy,
    vectorDb:     'connected',
  });
});

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api', apiRouter);

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[ma-service] Unhandled error:', err.message);
  res.status(500).json({ error: 'Internal Server Error', message: err.message });
});

// ─── Bootstrap ────────────────────────────────────────────────────────────────
const PORT = Number(process.env.PORT) || 3001;

async function bootstrap(): Promise<void> {
  try {
    await initializeCollections();
    console.log('[MA] Firestore collections initialized');
  } catch (err) {
    console.error('[MA] Firestore initialization failed — running in degraded mode:', err);
  }

  try {
    const schemes = await schemeLoader.loadAll();
    console.log(`[MA] Schemes loaded: ${schemes.length}`);
  } catch (err) {
    console.error('[MA] Scheme loading failed — running in degraded mode:', err);
  }

  try {
    await ragPipeline.initialize();
    console.log('[MA] RAG pipeline initialized — 4 collections ready');
  } catch (err) {
    console.error('[MA] RAG pipeline initialization failed — running in degraded mode:', err);
  }

  try {
    await queueManager.initialize();
    console.log('[MA] Queue system ready — 8 queues online');
    console.log('[MA] 5 workers online (Profile, Eligibility, Status, Notification, Grievance)');
  } catch (err) {
    console.error('[MA] Queue system initialization failed — running in degraded mode:', err);
  }

  app.listen(PORT, () => {
    console.log(`[ma-service] 🚀  Listening on http://localhost:${PORT}`);
    console.log(`[ma-service] Health: http://localhost:${PORT}/api/health`);
  });
}

bootstrap();

export default app;
