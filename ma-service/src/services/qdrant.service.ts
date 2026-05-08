import { QdrantClient } from '@qdrant/js-client-rest';

export interface QdrantPoint {
  id: string;
  vector: number[];
  payload: Record<string, unknown>;
}

export interface QdrantSearchResult {
  id: string;
  score: number;
  payload: Record<string, unknown>;
}

export class QdrantService {
  private readonly client: QdrantClient;

  constructor() {
    this.client = new QdrantClient({
      url: process.env.QDRANT_URL ?? 'http://localhost:6333',
      apiKey: process.env.QDRANT_API_KEY,
    });
  }

  // ── ensureCollection ────────────────────────────────────────────────────────
  async ensureCollection(name: string, vectorSize: number): Promise<void> {
    const exists = await this.collectionExists(name);
    if (exists) return;

    await this.client.createCollection(name, {
      vectors: {
        size: vectorSize,
        distance: 'Cosine',
      },
    });
    console.log(`[Qdrant] Created collection: ${name} (dim=${vectorSize})`);
  }

  // ── upsertPoints ────────────────────────────────────────────────────────────
  async upsertPoints(
    collection: string,
    points: QdrantPoint[],
  ): Promise<void> {
    await this.client.upsert(collection, {
      wait: true,
      points: points.map(p => ({
        id: p.id,
        vector: p.vector,
        payload: p.payload,
      })),
    });
  }

  // ── search ──────────────────────────────────────────────────────────────────
  async search(
    collection: string,
    vector: number[],
    topK: number,
    filter?: Record<string, unknown>,
  ): Promise<QdrantSearchResult[]> {
    const results = await this.client.search(collection, {
      vector,
      limit: topK,
      with_payload: true,
      ...(filter ? { filter } : {}),
    });

    return results.map(r => ({
      id: String(r.id),
      score: r.score,
      payload: (r.payload ?? {}) as Record<string, unknown>,
    }));
  }

  // ── deleteCollection ────────────────────────────────────────────────────────
  async deleteCollection(name: string): Promise<void> {
    await this.client.deleteCollection(name);
    console.log(`[Qdrant] Deleted collection: ${name}`);
  }

  // ── collectionExists ────────────────────────────────────────────────────────
  async collectionExists(name: string): Promise<boolean> {
    try {
      const collections = await this.client.getCollections();
      return collections.collections.some(c => c.name === name);
    } catch {
      return false;
    }
  }
}

export const qdrantService = new QdrantService();
