import { db } from '@/db/firestoreInit';
import { Scheme } from '@/types';

/**
 * In-memory cache for Firestore schemes.
 * Populated on first call to loadAll(); subsequent calls return from cache.
 */
export class SchemeLoader {
  private cache: Map<string, Scheme> = new Map();
  private loaded = false;

  /** Load all schemes from Firestore, populating the in-memory cache. */
  async loadAll(): Promise<Scheme[]> {
    if (this.loaded) {
      return Array.from(this.cache.values());
    }
    await this.refreshCache();
    return Array.from(this.cache.values());
  }

  /** Return a single scheme by id from cache (undefined if not found). */
  getById(id: string): Scheme | undefined {
    return this.cache.get(id);
  }

  /** Batch-return schemes by ids, silently skipping cache misses. */
  getByIds(ids: string[]): Scheme[] {
    return ids
      .map(id => this.cache.get(id))
      .filter((s): s is Scheme => s !== undefined);
  }

  /** Force a full reload from Firestore, replacing the existing cache. */
  async refreshCache(): Promise<void> {
    const snapshot = await db.collection('schemes').get();
    this.cache.clear();
    snapshot.forEach(doc => {
      const scheme = doc.data() as Scheme;
      this.cache.set(scheme.id, scheme);
    });
    this.loaded = true;
    console.log(`[SchemeLoader] Cache refreshed — ${this.cache.size} schemes loaded`);
  }
}

/** Singleton instance shared across the service. */
export const schemeLoader = new SchemeLoader();
